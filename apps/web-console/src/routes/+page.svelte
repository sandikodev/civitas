<script lang="ts">
	import { onMount } from 'svelte';
	import CityCanvas from '$lib/components/CityCanvas.svelte';
	import FirstPersonCanvas from '$lib/components/FirstPersonCanvas.svelte';
	import ParcelSheet from '$lib/components/ParcelSheet.svelte';
	import SystemDrawer from '$lib/components/SystemDrawer.svelte';
	import { BLUEPRINT_CATALOG } from '$lib/domain/catalog';
	import { formatIdrCompact } from '$lib/domain/ledger';
	import { createInitialCity } from '$lib/domain/seed';
	import { computeCityMetrics, dispatchCityAction, type CityAction } from '$lib/domain/simulation';
	import type { BlueprintKind, CityWorld, MapLens } from '$lib/domain/types';
	import {
		bootRustWasmEngine,
		syncWasmResponseIntoWorld,
		type WasmRuntimeHandle,
		type WasmWorldResponse
	} from '$lib/domain/wasm-bridge';

	let world = $state<CityWorld>(createInitialCity());
	let lens = $state<MapLens>('city');
	let activeBlueprint = $state<BlueprintKind>('clinic');
	let selectedTile = $state<{ gx: number; gy: number } | null>(null);
	let drawerTab = $state<'audit' | 'ledger' | 'ocds' | null>(null);
	let simSpeed = $state<0 | 1 | 2>(1);
	let showHint = $state(true);
	let canvasRef = $state<CityCanvas | null>(null);

	let wasmEngine = $state<WasmRuntimeHandle | null>(null);
	let wasmSnapshot = $state<WasmWorldResponse | null>(null);
	const wasmIds = new Map<string, string>();

	let metrics = $derived(computeCityMetrics(world));
	const BLUEPRINT_KEYS = Object.keys(BLUEPRINT_CATALOG) as BlueprintKind[];

	onMount(async () => {
		const eng = await bootRustWasmEngine();
		if (eng) {
			wasmEngine = eng;
			const snap = eng.snapshot();
			wasmSnapshot = snap;
			world = syncWasmResponseIntoWorld(world, snap, wasmIds);
		}
	});

	$effect(() => {
		if (simSpeed === 0) return;
		const delay = simSpeed === 2 ? 750 : 1500;
		const timer = setInterval(() => {
			if (document.hidden) return;
			world = dispatchCityAction(world, { type: 'TICK_ECONOMY' });
		}, delay);
		return () => clearInterval(timer);
	});

	function dispatch(action: CityAction) {
		const prevCount = world.projects.length;
		world = dispatchCityAction(world, action);
		if (!wasmEngine) return;

		let resp: WasmWorldResponse | null = null;
		if (action.type === 'PROPOSE_PARCEL' && world.projects.length > prevCount) {
			const created = world.projects[world.projects.length - 1];
			resp = wasmEngine.propose(
				created.title,
				created.category,
				created.estimatedBudgetIdr,
				action.actor?.isAgent ?? false
			);
			const matched = resp.projects.find((wp) => wp.title === created.title);
			if (matched) wasmIds.set(created.id, matched.id);
		} else if (action.type === 'CAST_VOTE') {
			const uuid = wasmIds.get(action.projectId);
			if (uuid) resp = wasmEngine.castVote(uuid, action.voter?.role ?? 'IndependentVerifier');
		} else if (action.type === 'ADVANCE_PROJECT') {
			const uuid = wasmIds.get(action.projectId);
			if (uuid) resp = wasmEngine.advance(uuid, action.overrideActor?.role ?? null, false);
		} else if (action.type === 'RESOLVE_DILEMMA') {
			const uuid = wasmIds.get(action.projectId);
			const prj = world.projects.find((p) => p.id === action.projectId);
			if (uuid && prj) {
				if (prj.dilemma === undefined && action.adjustedQty) {
					resp = wasmEngine.resolveHold(
						uuid,
						action.adjustedQty,
						prj.invoicedAmountIdr ?? prj.estimatedBudgetIdr
					);
				} else if (!action.upholdRule) {
					resp = wasmEngine.advance(uuid, 'AgentBudget', true);
				}
			}
		} else if (action.type === 'DROP_PUBLIC_PIN') {
			resp = wasmEngine.submitPin(
				'Community',
				`Parcel(${action.gridX},${action.gridY})`,
				action.note
			);
		} else if (action.type === 'RUN_AI_PLANNER' && world.projects.length > prevCount) {
			const created = world.projects[world.projects.length - 1];
			resp = wasmEngine.propose(created.title, created.category, created.estimatedBudgetIdr, true);
			const matched = resp.projects.find((wp) => wp.title === created.title);
			if (matched) wasmIds.set(created.id, matched.id);
		} else if (action.type === 'RESET_WORLD') {
			wasmIds.clear();
			bootRustWasmEngine().then((fresh) => {
				if (fresh) {
					wasmEngine = fresh;
					wasmSnapshot = fresh.snapshot();
					world = syncWasmResponseIntoWorld(world, wasmSnapshot, wasmIds);
				}
			});
			return;
		}

		if (resp) {
			wasmSnapshot = resp;
		}
	}

	function selectTile(gx: number, gy: number) {
		selectedTile = { gx, gy };
		showHint = false;
	}
</script>

<div class="viewport">
	{#if lens === 'street'}
		<FirstPersonCanvas
			{world}
			onInteractTarget={selectTile}
			onExitStreet={() => (lens = 'city')}
		/>
	{:else}
		<CityCanvas
			bind:this={canvasRef}
			{world}
			{lens}
			selected={selectedTile}
			onSelectTile={selectTile}
		/>
	{/if}

	<header class="hud-top">
		<div class="hud-brand">
			<img src="/civitas-emblem.jpg" alt="CIVITAS" />
			<span class="brand-title">CIVITAS CITY</span>
			{#if wasmSnapshot}
				<span class="wasm-dot mono" title="Authoritative Rust WebAssembly Core Active">WASM</span>
			{/if}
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
				<span class="hide-sm">System </span>Log
			</button>
		</div>
	</header>

	{#if showHint && lens !== 'street'}
		<div class="mission-pill">
			<span>Tap a parcel near a road to build, inspect <strong>HOLD!</strong> Water Plant, or switch to <strong>Street 3D</strong>.</span>
			<button onclick={() => (showHint = false)} aria-label="Dismiss">&times;</button>
		</div>
	{/if}

	<div class="lens-row">
		<div class="lens-bar" role="group" aria-label="Telescopic dimension and map lens">
			<button class:active={lens === 'city'} onclick={() => (lens = 'city')}>City</button>
			<button class:active={lens === 'audit'} onclick={() => (lens = 'audit')}>Budget</button>
			<button class:active={lens === 'public'} onclick={() => (lens = 'public')}>Public</button>
			<button class:active={lens === 'street'} class="street-btn" onclick={() => (lens = 'street')}>
				Street 3D
			</button>
		</div>
		{#if lens !== 'street'}
			<div class="legend mono">
				<span><i class="sw blue"></i>Plan</span>
				<span><i class="sw amber"></i>Hold</span>
				<span><i class="sw green"></i>Built</span>
			</div>
		{/if}
	</div>

	{#if lens !== 'street'}
		<div class="zoom-bar">
			<button onclick={() => canvasRef?.adjustZoom(1.18)} aria-label="Zoom in">+</button>
			<button onclick={() => canvasRef?.adjustZoom(0.85)} aria-label="Zoom out">&minus;</button>
			<button onclick={() => canvasRef?.resetView()}>Fit</button>
		</div>
	{/if}

	{#if selectedTile}
		<ParcelSheet
			{world}
			lens={lens === 'street' ? 'city' : lens}
			selected={selectedTile}
			{activeBlueprint}
			onClose={() => (selectedTile = null)}
			onBuild={(gx, gy) => dispatch({ type: 'PROPOSE_PARCEL', gridX: gx, gridY: gy, blueprint: activeBlueprint })}
			onAdvance={(id) => dispatch({ type: 'ADVANCE_PROJECT', projectId: id })}
			onCastVote={(id) => dispatch({ type: 'CAST_VOTE', projectId: id })}
			onResolveDilemma={(id, uphold, qty) => dispatch({ type: 'RESOLVE_DILEMMA', projectId: id, upholdRule: uphold, adjustedQty: qty })}
			onDropPin={(gx, gy, note) => dispatch({ type: 'DROP_PUBLIC_PIN', gridX: gx, gridY: gy, note })}
		/>
	{/if}

	<footer class="hud-dock">
		{#if lens === 'public'}
			<div class="public-banner">
				Public Mode &mdash; click any tile to inspect spend or drop a zero-PII resident report pin.
			</div>
		{:else}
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
				onclick={() => dispatch({ type: 'RUN_AI_PLANNER' })}
				title="Let AI Planner propose one new project"
			>
				AI Plan
			</button>
		{/if}
	</footer>

	{#if drawerTab}
		<SystemDrawer
			{world}
			{wasmSnapshot}
			tab={drawerTab}
			onTabChange={(t) => (drawerTab = t)}
			onClose={() => (drawerTab = null)}
			onTamperTest={() => dispatch({ type: 'TAMPER_AUDIT_DEMO' })}
			onReset={() => {
				dispatch({ type: 'RESET_WORLD' });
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
		gap: 0.45rem;
		flex-shrink: 0;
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
		white-space: nowrap;
	}
	.wasm-dot {
		font-size: 0.62rem;
		padding: 0.1rem 0.35rem;
		border-radius: 4px;
		background: rgba(56, 189, 248, 0.14);
		border: 1px solid rgba(56, 189, 248, 0.4);
		color: #38bdf8;
	}
	.hud-stats {
		display: flex;
		align-items: center;
		gap: 0.85rem;
		font-size: 0.78rem;
	}
	.stat {
		display: flex;
		align-items: baseline;
		gap: 0.3rem;
		white-space: nowrap;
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
		flex-shrink: 0;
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
		white-space: nowrap;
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
	.lens-bar button.street-btn.active {
		background: #38bdf8;
		border-color: #38bdf8;
		color: #06101a;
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
		.wasm-dot,
		.zoom-bar,
		.mission-pill,
		.hide-sm {
			display: none;
		}
		.hud-stats {
			gap: 0.55rem;
			font-size: 0.72rem;
		}
		.hud-controls button {
			padding: 0.25rem 0.48rem;
			font-size: 0.72rem;
		}
	}
</style>
