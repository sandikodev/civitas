<script lang="ts">
		import CityCanvas from '$lib/components/CityCanvas.svelte';
	import ParcelSheet from '$lib/components/ParcelSheet.svelte';
	import SystemDrawer from '$lib/components/SystemDrawer.svelte';
	import { BLUEPRINT_CATALOG } from '$lib/domain/catalog';
	import { formatIdrCompact } from '$lib/domain/ledger';
	import { createInitialCity } from '$lib/domain/seed';
	import { computeCityMetrics, dispatchCityAction } from '$lib/domain/simulation';
	import type { BlueprintKind, CityWorld, MapLens } from '$lib/domain/types';

	let world = $state<CityWorld>(createInitialCity());
	let lens = $state<MapLens>('city');
	let activeBlueprint = $state<BlueprintKind>('clinic');
	let selectedTile = $state<{ gx: number; gy: number } | null>(null);
	let drawerTab = $state<'audit' | 'ledger' | 'ocds' | null>(null);
	let simSpeed = $state<0 | 1 | 2>(1);
	let showHint = $state(true);
	let canvasRef: CityCanvas;

	let metrics = $derived(computeCityMetrics(world));
	const BLUEPRINT_KEYS = Object.keys(BLUEPRINT_CATALOG) as BlueprintKind[];

	$effect(() => {
		if (simSpeed === 0) return;
		const delay = simSpeed === 2 ? 750 : 1500;
		const timer = setInterval(() => {
			if (document.hidden) return;
			world = dispatchCityAction(world, { type: 'TICK_ECONOMY' });
		}, delay);
		return () => clearInterval(timer);
	});

	function selectTile(gx: number, gy: number) {
		selectedTile = { gx, gy };
		showHint = false;
	}
</script>

<div class="viewport">
	<CityCanvas
		bind:this={canvasRef}
		{world}
		{lens}
		selected={selectedTile}
		onSelectTile={selectTile}
	/>

	<header class="hud-top">
		<div class="hud-brand">
			<img src="/civitas-emblem.jpg" alt="CIVITAS" />
			<span class="brand-title">CIVITAS CITY</span>
		</div>

		<div class="hud-stats mono">
			<div class="stat" title="Municipal Funds Available">
				<span class="lbl">FUNDS</span>
				<span>{formatIdrCompact(metrics.available)}</span>
			</div>
			<div class="stat" title="District Residents">
				<span class="lbl">POP</span>
				<span>{metrics.population.toLocaleString()}</span>
			</div>
			<div class="stat" title="Citizen Trust Score">
				<span class="lbl">TRUST</span>
				<span class:ok-txt={metrics.trust >= 75} class:warn-txt={metrics.trust < 75}>{metrics.trust}%</span>
			</div>
		</div>

		<div class="hud-controls">
			<button
				class="speed-btn"
				onclick={() => (simSpeed = simSpeed === 0 ? 1 : simSpeed === 1 ? 2 : 0)}
				title="Simulation speed"
			>
				{simSpeed === 0 ? 'Paused' : simSpeed === 1 ? '1x' : '2x'}
			</button>
			<button
				class="sys-btn"
				class:bad-border={!metrics.chainValid}
				onclick={() => (drawerTab = 'audit')}
			>
				System Log
			</button>
		</div>
	</header>

	{#if showHint}
		<div class="mission-pill">
			<span>Tap any grass parcel beside a road to build, or click the flashing <strong>HOLD!</strong> Water Plant to audit it.</span>
			<button onclick={() => (showHint = false)} aria-label="Dismiss">&times;</button>
		</div>
	{/if}

	<div class="lens-row">
		<div class="lens-bar" role="group" aria-label="Map overlay">
			<button class:active={lens === 'city'} onclick={() => (lens = 'city')}>City</button>
			<button class:active={lens === 'audit'} onclick={() => (lens = 'audit')}>Budget</button>
			<button class:active={lens === 'public'} onclick={() => (lens = 'public')}>Public</button>
		</div>
		<div class="legend mono">
			<span><i class="sw blue"></i>Plan</span>
			<span><i class="sw amber"></i>Hold</span>
			<span><i class="sw green"></i>Built</span>
		</div>
	</div>

	<div class="zoom-bar">
		<button onclick={() => canvasRef?.adjustZoom(1.18)} aria-label="Zoom in">+</button>
		<button onclick={() => canvasRef?.adjustZoom(0.85)} aria-label="Zoom out">&minus;</button>
		<button onclick={() => canvasRef?.resetView()}>Fit</button>
	</div>

	{#if selectedTile}
		<ParcelSheet
			{world}
			{lens}
			selected={selectedTile}
			{activeBlueprint}
			onClose={() => (selectedTile = null)}
			onBuild={(gx, gy) => (world = dispatchCityAction(world, { type: 'PROPOSE_PARCEL', gridX: gx, gridY: gy, blueprint: activeBlueprint }))}
			onAdvance={(id) => (world = dispatchCityAction(world, { type: 'ADVANCE_PROJECT', projectId: id }))}
			onCastVote={(id) => (world = dispatchCityAction(world, { type: 'CAST_VOTE', projectId: id }))}
			onResolveDilemma={(id, uphold, qty) => (world = dispatchCityAction(world, { type: 'RESOLVE_DILEMMA', projectId: id, upholdRule: uphold, adjustedQty: qty }))}
			onDropPin={(gx, gy, note) => (world = dispatchCityAction(world, { type: 'DROP_PUBLIC_PIN', gridX: gx, gridY: gy, note }))}
		/>
	{/if}

	<footer class="hud-dock">
		{#if lens !== 'public'}
			<div class="blueprint-strip">
				{#each BLUEPRINT_KEYS as bp}
					<button
						class="bp-btn"
						class:active={activeBlueprint === bp}
						onclick={() => (activeBlueprint = bp)}
					>
						<span>{BLUEPRINT_CATALOG[bp].label}</span>
						<span class="bp-cost mono">{formatIdrCompact(BLUEPRINT_CATALOG[bp].costIdr)}</span>
					</button>
				{/each}
			</div>
			<button
				class="ai-btn"
				onclick={() => (world = dispatchCityAction(world, { type: 'RUN_AI_PLANNER' }))}
				title="Let AI Planner propose one new project"
			>
				AI Plan
			</button>
		{:else}
			<div class="public-banner">
				Public Mode &mdash; click any tile to inspect public spend or drop a zero-PII citizen report pin.
			</div>
		{/if}
	</footer>

	{#if drawerTab}
		<SystemDrawer
			{world}
			tab={drawerTab}
			onTabChange={(t) => (drawerTab = t)}
			onClose={() => (drawerTab = null)}
			onTamperTest={() => (world = dispatchCityAction(world, { type: 'TAMPER_AUDIT_DEMO' }))}
			onReset={() => {
				world = dispatchCityAction(world, { type: 'RESET_WORLD' });
				selectedTile = null;
			}}
		/>
	{/if}
</div>

<style>
	.viewport {
		position: relative;
		width: 100vw;
		height: 100dvh;
		overflow: hidden;
		user-select: none;
	}
	.hud-top {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		height: 46px;
		padding: 0 0.85rem;
		background: var(--hud-bg);
		backdrop-filter: blur(10px);
		border-bottom: 1px solid var(--hud-border);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.65rem;
		z-index: 20;
	}
	.hud-brand {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.hud-brand img {
		width: 26px;
		height: 26px;
		border-radius: 6px;
		object-fit: cover;
	}
	.brand-title {
		font-weight: 700;
		font-size: 0.88rem;
		letter-spacing: 0.04em;
	}
	.hud-stats {
		display: flex;
		align-items: center;
		gap: 1rem;
		font-size: 0.78rem;
	}
	.stat {
		display: flex;
		align-items: baseline;
		gap: 0.3rem;
	}
	.lbl {
		color: var(--muted);
		font-size: 0.66rem;
	}
	.ok-txt {
		color: var(--ok);
		font-weight: 700;
	}
	.warn-txt {
		color: var(--warn);
		font-weight: 700;
	}
	.hud-controls {
		display: flex;
		gap: 0.35rem;
	}
	.hud-controls button,
	.lens-bar button,
	.zoom-bar button {
		background: rgba(21, 32, 48, 0.92);
		border: 1px solid var(--hud-border);
		color: var(--ink);
		border-radius: 6px;
		padding: 0.3rem 0.6rem;
		font-family: var(--sans);
		font-size: 0.74rem;
		font-weight: 600;
		cursor: pointer;
	}
	.bad-border {
		border-color: var(--deny) !important;
		color: #fca5a5 !important;
	}
	.mission-pill {
		position: fixed;
		top: 56px;
		left: 50%;
		transform: translateX(-50%);
		background: rgba(15, 23, 36, 0.92);
		border: 1px solid rgba(245, 158, 11, 0.45);
		border-radius: 999px;
		padding: 0.35rem 0.85rem;
		font-size: 0.76rem;
		display: flex;
		align-items: center;
		gap: 0.6rem;
		z-index: 22;
		max-width: calc(100vw - 1.5rem);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.mission-pill button {
		background: transparent;
		border: none;
		color: var(--muted);
		font-size: 1rem;
		cursor: pointer;
	}
	.lens-row {
		position: fixed;
		top: 56px;
		left: 0.85rem;
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		z-index: 18;
	}
	.lens-bar {
		display: flex;
		gap: 0.28rem;
	}
	.lens-bar button.active {
		background: var(--accent);
		color: #090d14;
		border-color: var(--accent);
	}
	.legend {
		display: flex;
		gap: 0.6rem;
		font-size: 0.66rem;
		color: var(--muted);
		background: rgba(11, 18, 28, 0.72);
		padding: 0.2rem 0.5rem;
		border-radius: 5px;
		width: fit-content;
	}
	.sw {
		display: inline-block;
		width: 7px;
		height: 7px;
		border-radius: 2px;
		margin-right: 4px;
	}
	.sw.blue {
		background: #38bdf8;
	}
	.sw.amber {
		background: #f59e0b;
	}
	.sw.green {
		background: #22c55e;
	}
	.zoom-bar {
		position: fixed;
		top: 56px;
		right: 0.85rem;
		display: flex;
		gap: 0.25rem;
		z-index: 18;
	}
	.hud-dock {
		position: fixed;
		left: 0.75rem;
		right: 0.75rem;
		bottom: 0.75rem;
		height: 52px;
		padding: 0.35rem 0.5rem;
		background: var(--hud-bg);
		backdrop-filter: blur(10px);
		border: 1px solid var(--hud-border);
		border-radius: 10px;
		display: flex;
		align-items: center;
		gap: 0.55rem;
		z-index: 25;
	}
	.blueprint-strip {
		display: flex;
		gap: 0.35rem;
		overflow-x: auto;
		flex: 1;
		scrollbar-width: none;
	}
	.blueprint-strip::-webkit-scrollbar {
		display: none;
	}
	.bp-btn {
		flex-shrink: 0;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		background: rgba(15, 23, 36, 0.9);
		border: 1px solid rgba(148, 163, 184, 0.18);
		color: #e2e8f0;
		border-radius: 7px;
		padding: 0.28rem 0.6rem;
		font-family: var(--sans);
		font-size: 0.74rem;
		font-weight: 600;
		cursor: pointer;
	}
	.bp-btn.active {
		border-color: var(--accent);
		background: rgba(245, 158, 11, 0.16);
		color: #fde68a;
	}
	.bp-cost {
		font-size: 0.65rem;
		color: var(--muted);
	}
	.ai-btn {
		flex-shrink: 0;
		background: #0ea5e9;
		color: #06101a;
		border: none;
		border-radius: 7px;
		padding: 0.5rem 0.85rem;
		font-family: var(--sans);
		font-weight: 700;
		font-size: 0.78rem;
		cursor: pointer;
	}
	.public-banner {
		font-size: 0.78rem;
		color: #bae6fd;
		padding: 0 0.4rem;
	}
	@media (max-width: 767px) {
		.brand-title,
		.zoom-bar,
		.mission-pill {
			display: none;
		}
		.hud-stats {
			gap: 0.6rem;
			font-size: 0.72rem;
		}
		.hud-controls button {
			padding: 0.25rem 0.45rem;
			font-size: 0.7rem;
		}
	}
</style>
