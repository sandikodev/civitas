<script lang="ts">
	import CityCanvas from '$lib/components/CityCanvas.svelte';
	import ParcelSheet from '$lib/components/ParcelSheet.svelte';
	import SystemDrawer from '$lib/components/SystemDrawer.svelte';
	import { formatIdrCompact } from '$lib/domain/ledger';
	import type { BlueprintKind, CityWorld, MapLens } from '$lib/domain/types';
	import {
		actorByRole,
		advanceParcelStage,
		BLUEPRINT_CATALOG,
		castQuorumVote,
		computeCityMetrics,
		createInitialCity,
		dropPublicNeedPin,
		probeAdversarialAction,
		proposeParcel,
		resolveHoldProject,
		runAiPlannerStep
	} from '$lib/domain/world';

	let world = $state<CityWorld>(createInitialCity());
	let lens = $state<MapLens>('city');
	let activeBlueprint = $state<BlueprintKind>('lighting');
	let selectedTile = $state<{ gx: number; gy: number } | null>({ gx: 1, gy: 6 }); // Start focused on OnHold Water Plant
	let drawerTab = $state<'audit' | 'ledger' | 'ocds' | null>(null);
	let canvasRef: CityCanvas;

	let metrics = $derived(computeCityMetrics(world));

	const BLUEPRINT_KEYS = Object.keys(BLUEPRINT_CATALOG) as BlueprintKind[];

	function handleSelectTile(gx: number, gy: number) {
		selectedTile = { gx, gy };
	}

	function handleBuild(gx: number, gy: number) {
		world = proposeParcel(world, gx, gy, activeBlueprint);
	}

	function handleAdvance(projectId: string) {
		world = advanceParcelStage(world, projectId);
	}

	function handleVote(projectId: string) {
		world = castQuorumVote(world, projectId, actorByRole('IndependentVerifier'));
	}

	function handleResolveHold(projectId: string, qty: number, amt: number) {
		world = resolveHoldProject(world, projectId, qty, amt);
	}

	function handleProbe(
		projectId: string,
		kind: 'self_approve' | 'coi_vendor' | 'fake_invoice' | 'ai_autopay'
	) {
		world = probeAdversarialAction(world, projectId, kind);
	}

	function handleDropPin(gx: number, gy: number, note: string) {
		world = dropPublicNeedPin(world, gx, gy, 'Community', note);
	}

	function handleAiStep() {
		world = runAiPlannerStep(world);
	}

	function handleTamperTest() {
		if (world.auditEvents.length === 0) return;
		world = {
			...world,
			auditEvents: world.auditEvents.map((ev, idx) =>
				idx === 0 ? { ...ev, reasonCode: 'TAMPERED_BY_OPERATOR' } : ev
			)
		};
	}

	function handleReset() {
		world = createInitialCity();
		selectedTile = { gx: 1, gy: 6 };
	}
</script>

<div class="viewport">
	<CityCanvas
		bind:this={canvasRef}
		{world}
		{lens}
		selected={selectedTile}
		onSelectTile={handleSelectTile}
	/>

	<!-- Top Thin HUD Strip -->
	<header class="hud-top">
		<div class="hud-brand">
			<img src="/civitas-emblem.jpg" alt="CIVITAS" />
			<div>
				<span class="brand-title">CIVITAS CITY</span>
				<span class="sub mono">DIST-NUSANTARA</span>
			</div>
		</div>

		<div class="hud-stats mono">
			<div class="stat" title="Unencumbered municipal budget available">
				<span class="lbl">FUNDS</span>
				<span>{formatIdrCompact(metrics.available)}</span>
			</div>
			<div class="stat" title="Completed civic projects / total">
				<span class="lbl">BUILT</span>
				<span>{metrics.completed}/{metrics.totalProjects}</span>
			</div>
			<div class="stat" title="Projects currently held by 3-way match or review">
				<span class="lbl">HOLDS</span>
				<span class:warn-txt={metrics.onHold > 0}>{metrics.onHold}</span>
			</div>
			<div class="stat" title="Double-entry ledger net drift (must equal 0)">
				<span class="lbl">DR=CR</span>
				<span class:ok-txt={metrics.trialNet === 0}>{metrics.trialNet}</span>
			</div>
			<div class="stat hide-sm" title="Cryptographic audit chain status">
				<span class="lbl">SHA256</span>
				<span class:ok-txt={metrics.chainValid} class:bad-txt={!metrics.chainValid}>
					{metrics.chainValid ? 'OK' : 'TAMPER'}
				</span>
			</div>
		</div>

		<div class="hud-actions">
			<button onclick={() => (drawerTab = 'audit')}>Audit ({world.auditEvents.length})</button>
			<button onclick={() => (drawerTab = 'ledger')}>Ledger</button>
			<button class="hide-sm" onclick={() => (drawerTab = 'ocds')}>OCDS</button>
		</div>
	</header>

	<!-- Top-Left Map Lens Selector (City / Audit / Public) -->
	<div class="lens-bar" role="group" aria-label="Simulation map lens">
		<button class:active={lens === 'city'} onclick={() => (lens = 'city')}>City View</button>
		<button class:active={lens === 'audit'} onclick={() => (lens = 'audit')}>Budget &amp; Audit</button>
		<button class:active={lens === 'public'} onclick={() => (lens = 'public')}>Public View</button>
	</div>

	<!-- Top-Right Compact Zoom Controls -->
	<div class="zoom-bar">
		<button onclick={() => canvasRef?.adjustZoom(1.18)} title="Zoom in">+</button>
		<button onclick={() => canvasRef?.adjustZoom(0.85)} title="Zoom out">&minus;</button>
		<button onclick={() => canvasRef?.resetView()} title="Reset camera">Fit</button>
	</div>

	<!-- Contextual Selected Parcel / Building Inspector -->
	{#if selectedTile}
		<ParcelSheet
			{world}
			{lens}
			selected={selectedTile}
			{activeBlueprint}
			onClose={() => (selectedTile = null)}
			onBuild={handleBuild}
			onAdvance={handleAdvance}
			onCastVote={handleVote}
			onResolveHold={handleResolveHold}
			onProbe={handleProbe}
			onDropPin={handleDropPin}
		/>
	{/if}

	<!-- Bottom Build & AI Planner Dock -->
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
			<button class="ai-btn" onclick={handleAiStep} title="Dispatch AI Planner worker (Class 1-2 only)">
				Run AI Tick
			</button>
		{:else}
			<div class="public-banner">
				Public View active &mdash; tap any map tile to inspect public spend or drop a zero-PII resident report pin.
			</div>
		{/if}
	</footer>

	{#if drawerTab}
		<SystemDrawer
			{world}
			tab={drawerTab}
			onTabChange={(t) => (drawerTab = t)}
			onClose={() => (drawerTab = null)}
			onTamperTest={handleTamperTest}
			onReset={handleReset}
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
		height: 48px;
		padding: 0 0.85rem;
		background: var(--hud-bg);
		backdrop-filter: blur(10px);
		border-bottom: 1px solid var(--hud-border);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		z-index: 20;
	}
	.hud-brand {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		flex-shrink: 0;
	}
	.hud-brand img {
		width: 28px;
		height: 28px;
		border-radius: 6px;
		object-fit: cover;
	}
	.brand-title {
		font-weight: 700;
		font-size: 0.9rem;
		letter-spacing: 0.04em;
		display: block;
		line-height: 1.05;
	}
	.sub {
		font-size: 0.65rem;
		color: var(--muted);
		display: block;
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
		gap: 0.35rem;
	}
	.lbl {
		color: var(--muted);
		font-size: 0.68rem;
	}
	.ok-txt {
		color: var(--ok);
		font-weight: 700;
	}
	.warn-txt {
		color: var(--warn);
		font-weight: 700;
	}
	.bad-txt {
		color: var(--deny);
		font-weight: 700;
	}
	.hud-actions {
		display: flex;
		gap: 0.35rem;
		flex-shrink: 0;
	}
	.hud-actions button,
	.lens-bar button,
	.zoom-bar button {
		background: rgba(21, 32, 48, 0.9);
		border: 1px solid var(--hud-border);
		color: var(--ink);
		border-radius: 6px;
		padding: 0.32rem 0.6rem;
		font-family: var(--sans);
		font-size: 0.75rem;
		font-weight: 600;
		cursor: pointer;
	}
	.hud-actions button:hover,
	.lens-bar button:hover,
	.zoom-bar button:hover {
		border-color: var(--accent);
	}
	.lens-bar {
		position: fixed;
		top: 58px;
		left: 0.85rem;
		display: flex;
		gap: 0.3rem;
		z-index: 20;
	}
	.lens-bar button.active {
		background: var(--accent);
		color: #090d14;
		border-color: var(--accent);
	}
	.zoom-bar {
		position: fixed;
		top: 58px;
		right: 0.85rem;
		display: flex;
		gap: 0.25rem;
		z-index: 20;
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
		justify-content: space-between;
		gap: 0.65rem;
		z-index: 25;
	}
	.blueprint-strip {
		display: flex;
		align-items: center;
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
	.ai-btn:hover {
		background: #38bdf8;
	}
	.public-banner {
		font-size: 0.8rem;
		color: #bae6fd;
		padding: 0 0.4rem;
	}
	@media (max-width: 767px) {
		.sub,
		.hide-sm {
			display: none;
		}
		.hud-stats {
			gap: 0.55rem;
			font-size: 0.72rem;
		}
		.hud-actions button {
			padding: 0.28rem 0.45rem;
			font-size: 0.7rem;
		}
	}
</style>
