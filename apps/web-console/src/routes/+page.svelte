<script lang="ts">
	import { onMount } from 'svelte';
	import CityCanvas from '$lib/components/CityCanvas.svelte';
	import CivitasViewport, { type StreetTarget } from '$lib/components/CivitasViewport.svelte';
	import type { TimeOfDayPreset } from '$lib/three/atmosphere';
	import FirstPersonCanvas from '$lib/components/FirstPersonCanvas.svelte';
	import { verifyAuditChain } from '$lib/domain/audit';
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
	import MinimapHud from '$lib/ui/MinimapHud.svelte';
	import ModalsHost from '$lib/ui/modals/ModalsHost.svelte';
	import { windowManager, type LensName } from '$lib/ui/windowManager.svelte';
	import AuditWindow from '$lib/ui/windows/AuditWindow.svelte';
	import CatalogWindow from '$lib/ui/windows/CatalogWindow.svelte';
	import OcdsWindow from '$lib/ui/windows/OcdsWindow.svelte';
	import ParcelWindow from '$lib/ui/windows/ParcelWindow.svelte';
	import PinComposerWindow from '$lib/ui/windows/PinComposerWindow.svelte';
	import PolicyOverviewWindow from '$lib/ui/windows/PolicyOverviewWindow.svelte';
	import ReviewCasesWindow from '$lib/ui/windows/ReviewCasesWindow.svelte';
	import TreasuryWindow from '$lib/ui/windows/TreasuryWindow.svelte';

	let world = $state<CityWorld>(createInitialCity());
	let lens = $state<Exclude<MapLens, 'street'>>('city');
	let cameraMode = $state<'iso' | 'street'>('iso');
	let useCanvas2dFallback = $state(false);
	let activeBlueprint = $state<BlueprintKind>('clinic');
	let selectedTile = $state<{ gx: number; gy: number } | null>(null);
	let simSpeed = $state<0 | 1 | 2>(1);
	let lookSensitivity = $state(1);
	let reduceMotion = $state(false);
	let timeOfDay = $state<TimeOfDayPreset>('golden');
	let soundOn = $state(false);
	let showHint = $state(true);

	function cycleTimeOfDay() {
		timeOfDay = timeOfDay === 'golden' ? 'noon' : timeOfDay === 'noon' ? 'night' : 'golden';
	}

	let streetTarget = $state<StreetTarget | null>(null);
	let playerPose = $state<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
	let toast = $state<{ text: string; tone: 'ok' | 'warn' | 'deny' } | null>(null);

	let viewportRef = $state<CivitasViewport | null>(null);
	let fallbackCanvasRef = $state<CityCanvas | null>(null);

	let wasmEngine = $state<WasmRuntimeHandle | null>(null);
	let wasmSnapshot = $state<WasmWorldResponse | null>(null);
	const wasmIds = new Map<string, string>();

	let metrics = $derived(computeCityMetrics(world));
	let chainStatus = $derived(verifyAuditChain(world.auditEvents));
	let holdCount = $derived(
		world.projects.filter((p) => p.state === 'OnHold' || p.dilemma !== undefined).length
	);
	let selectedProject = $derived(
		selectedTile
			? world.projects.find((p) => p.gridX === selectedTile!.gx && p.gridY === selectedTile!.gy) ?? null
			: null
	);
	let effectiveLens = $derived<MapLens>(cameraMode === 'street' ? 'street' : lens);
	const BLUEPRINT_KEYS = Object.keys(BLUEPRINT_CATALOG) as BlueprintKind[];

	let toastTimer: ReturnType<typeof setTimeout> | null = null;
	function pushToast(text: string, tone: 'ok' | 'warn' | 'deny' = 'ok') {
		toast = { text, tone };
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			toast = null;
		}, 5500);
	}

	onMount(() => {
		windowManager.setViewport(window.innerWidth, window.innerHeight);
		const params = new URLSearchParams(window.location.search);
		if (params.get('renderer') === 'canvas2d') {
			useCanvas2dFallback = true;
		}

		void bootRustWasmEngine().then((eng) => {
			if (eng) {
				wasmEngine = eng;
				const snap = eng.snapshot();
				wasmSnapshot = snap;
				world = syncWasmResponseIntoWorld(world, snap, wasmIds);
			}
		});
	});

	// Simulation tick pauses automatically whenever any blocking modal is active.
	$effect(() => {
		if (simSpeed === 0 || windowManager.isSimPaused) return;
		const delay = simSpeed === 2 ? 750 : 1500;
		const timer = setInterval(() => {
			if (document.hidden) return;
			const prevHolds = world.projects.filter((p) => p.state === 'OnHold' || p.dilemma).length;
			world = dispatchCityAction(world, { type: 'TICK_ECONOMY' });
			const nextHolds = world.projects.filter((p) => p.state === 'OnHold' || p.dilemma).length;
			if (nextHolds > prevHolds) {
				pushToast('New Hold / Governance review opened in Review Cases.', 'warn');
			}
		}, delay);
		return () => clearInterval(timer);
	});

	function dispatch(action: CityAction) {
		const prevCount = world.projects.length;
		const prevSignals = world.signals.length;
		world = dispatchCityAction(world, action);

		if (world.signals.length > prevSignals) {
			const sig = world.signals[world.signals.length - 1];
			if (sig.tone === 'deny') {
				windowManager.openModal({
					kind: 'policy_denial',
					reasonCode: 'POLICY_GUARD',
					detail: sig.text
				});
			} else {
				pushToast(sig.text, sig.tone);
			}
		}

		if (action.type === 'TAMPER_AUDIT_DEMO') {
			const check = verifyAuditChain(world.auditEvents);
			if (!check.valid) {
				windowManager.openModal({ kind: 'tamper_alert', error: check.error ?? undefined });
			}
		}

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
			void bootRustWasmEngine().then((fresh) => {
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
		windowManager.open('parcel');
	}

	function inspectStreetTile(gx: number, gy: number) {
		if (streetTarget?.kind === 'council_hall') {
			windowManager.open('policy');
			return;
		}
		selectTile(gx, gy);
	}

	function setLens(nextLens: Exclude<MapLens, 'street'>) {
		lens = nextLens;
		const wmLens: LensName = cameraMode === 'street' ? 'street' : nextLens;
		windowManager.applyLens(wmLens);
	}

	function setCameraMode(nextMode: 'iso' | 'street') {
		cameraMode = nextMode;
		streetTarget = null;
		const wmLens: LensName = nextMode === 'street' ? 'street' : lens;
		windowManager.applyLens(wmLens);
	}

	function onGlobalKeyDown(e: KeyboardEvent) {
		if (e.key === 'Tab' && cameraMode === 'street' && !windowManager.isSimPaused) {
			e.preventDefault();
			setCameraMode('iso');
			return;
		}
		if (e.key === 'Escape') {
			const result = windowManager.handleEscape();
			if (result.kind === 'none' && cameraMode === 'street') {
				windowManager.openModal({ kind: 'street_pause' });
			}
		}
	}

	function setPadMove(dx: number, dz: number) {
		viewportRef?.setVirtualMove(dx, dz);
	}
</script>

<svelte:window
	onresize={() => windowManager.setViewport(window.innerWidth, window.innerHeight)}
	onkeydown={onGlobalKeyDown}
/>

<div class="viewport">
	{#if !useCanvas2dFallback}
		<CivitasViewport
			bind:this={viewportRef}
			{world}
			lens={effectiveLens}
			{cameraMode}
			paused={windowManager.isSimPaused}
			{lookSensitivity}
			{reduceMotion}
			{timeOfDay}
			{soundOn}
			{selectedTile}
			{activeBlueprint}
			onSelectTile={selectTile}
			onInspectParcel={inspectStreetTile}
			onStreetTargetChange={(t) => (streetTarget = t)}
			onPlayerPoseChange={(x, y, yaw) => (playerPose = { x, y, yaw, pitch: 0 })}
			onWebGLFallback={(reason) => windowManager.openModal({ kind: 'webgl_fallback', reason })}
		/>
	{:else if cameraMode === 'street'}
		<FirstPersonCanvas
			{world}
			{reduceMotion}
			onInteractTarget={selectTile}
			onExitStreet={() => setCameraMode('iso')}
		/>
	{:else}
		<CityCanvas
			bind:this={fallbackCanvasRef}
			{world}
			{lens}
			selected={selectedTile}
			onSelectTile={selectTile}
		/>
	{/if}

	<header class="hud-top">
		<div class="hud-brand">
			<img src="/civitas-emblem.jpg" alt="CIVITAS" />
			<span class="brand-title">CIVITAS &middot; NUSANTARA.RS</span>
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
			<button
				type="button"
				class="stat-btn"
				onclick={() => windowManager.toggle('policy')}
				title="District & Policy Overview (SoD Matrix)"
			>
				<span class="lbl">TRUST</span>
				<span class:ok-txt={metrics.trust >= 75} class:warn-txt={metrics.trust < 75}>{metrics.trust}%</span>
			</button>
		</div>

		<div class="hud-controls">
			{#if holdCount > 0}
				<button
					type="button"
					class="hold-chip"
					class:active={windowManager.isOpen('cases')}
					onclick={() => windowManager.toggle('cases')}
					title="Open Review Cases & 3-Way Match Inbox"
				>
					Hold ({holdCount})
				</button>
			{/if}
			{#if lens !== 'public'}
				<button
					type="button"
					class="hide-sm"
					class:active={windowManager.isOpen('audit')}
					class:bad-border={!chainStatus.valid}
					onclick={() => windowManager.toggle('audit')}
				>
					Audit
				</button>
			{/if}
			<button
				type="button"
				class="hide-sm"
				class:active={windowManager.isOpen('treasury')}
				onclick={() => windowManager.toggle('treasury')}
			>
				Treasury
			</button>
			<button
				type="button"
				class="hide-sm"
				class:active={windowManager.isOpen('ocds')}
				onclick={() => windowManager.toggle('ocds')}
			>
				OCDS
			</button>
			<button
				type="button"
				class="speed-btn"
				onclick={() => (simSpeed = simSpeed === 0 ? 1 : simSpeed === 1 ? 2 : 0)}
				title="Simulation speed"
			>
				{windowManager.isSimPaused ? 'Court Pause' : simSpeed === 0 ? 'Paused' : simSpeed === 1 ? '1x' : '2x'}
			</button>
			<button
				type="button"
				class="sys-btn"
				class:bad-border={!chainStatus.valid}
				onclick={() => windowManager.toggle(lens === 'public' ? 'ocds' : 'audit')}
			>
				<span class="hide-sm">Inspector</span>
				<span class="show-sm">Log</span>
			</button>
		</div>
	</header>

	{#if toast}
		<div class="toast-stack" role="status" aria-live="polite">
			<div class="toast-card {toast.tone}">
				<span>{toast.text}</span>
				<button type="button" onclick={() => (toast = null)} aria-label="Dismiss">&times;</button>
			</div>
		</div>
	{/if}

	{#if showHint && cameraMode === 'iso'}
		<div class="mission-pill">
			<span>Inspect <strong>HOLD!</strong> Water Plant (60 billed vs 48 verified), block <em>Ordal</em> COI, or walk <strong>Street 3D</strong>.</span>
			<button type="button" onclick={() => (showHint = false)} aria-label="Dismiss">&times;</button>
		</div>
	{/if}

	<div class="lens-row">
		<div class="lens-groups">
			<div class="lens-bar" role="group" aria-label="Governance map lens">
				<button type="button" class:active={lens === 'city'} onclick={() => setLens('city')}>City</button>
				<button type="button" class:active={lens === 'audit'} onclick={() => setLens('audit')}>Budget</button>
				<button type="button" class:active={lens === 'public'} onclick={() => setLens('public')}>Public</button>
			</div>
			<div class="lens-bar" role="group" aria-label="Telescopic camera mode">
				<button type="button" class:active={cameraMode === 'iso'} onclick={() => setCameraMode('iso')}>
					Iso
				</button>
				<button
					type="button"
					class:active={cameraMode === 'street'}
					class="street-btn"
					onclick={() => setCameraMode('street')}
				>
					Street 3D
				</button>
			</div>
		</div>
		{#if cameraMode === 'iso'}
			<div class="legend mono">
				<span><i class="sw blue"></i>Plan</span>
				<span><i class="sw amber"></i>Hold</span>
				<span><i class="sw green"></i>Built</span>
			</div>
		{/if}
	</div>

	{#if cameraMode === 'iso'}
		<div class="zoom-bar">
			<button
				type="button"
				onclick={() => (useCanvas2dFallback ? fallbackCanvasRef?.adjustZoom(1.18) : viewportRef?.adjustZoom(1.18))}
				aria-label="Zoom in"
			>+</button>
			<button
				type="button"
				onclick={() => (useCanvas2dFallback ? fallbackCanvasRef?.adjustZoom(0.85) : viewportRef?.adjustZoom(0.85))}
				aria-label="Zoom out"
			>&minus;</button>
			<button
				type="button"
				onclick={() => (useCanvas2dFallback ? fallbackCanvasRef?.resetView() : viewportRef?.resetView())}
			>Fit</button>
			<button
				type="button"
				class="hide-sm"
				onclick={cycleTimeOfDay}
				title="Cycle Lighting & Atmospheric Sky (Golden Hour / Noon / Night)"
			>{timeOfDay === 'golden' ? 'Golden' : timeOfDay === 'noon' ? 'Noon' : 'Night'}</button>
			<button
				type="button"
				class="hide-sm"
				class:active={soundOn}
				onclick={() => (soundOn = !soundOn)}
				title="Toggle Procedural Spatial Audio"
			>{soundOn ? 'SFX On' : 'SFX'}</button>
			<button
				type="button"
				class="hide-sm"
				class:active={windowManager.isOpen('catalog')}
				onclick={() => windowManager.toggle('catalog')}
			>Rules</button>
		</div>
	{:else}
			<div class="street-hud-layer" aria-hidden={windowManager.isSimPaused}>
			<div class="reticle" class:locked={Boolean(streetTarget)} aria-hidden="true"></div>
			{#if streetTarget}
				<div class="street-prompt" role="status" aria-live="polite">
					<span class="street-prompt-label">{streetTarget.label}</span>
					<button
						type="button"
						class="inspect-btn"
						onclick={() => inspectStreetTile(streetTarget!.gx, streetTarget!.gy)}
					>
						Inspect [F]
					</button>
				</div>
			{/if}
			<div class="touch-pad" aria-label="Street movement pad">
				<button
					type="button"
					class="pad-up"
					onpointerdown={() => setPadMove(0, 1)}
					onpointerup={() => setPadMove(0, 0)}
					onpointercancel={() => setPadMove(0, 0)}
				>&uarr;</button>
				<div class="pad-row">
					<button
						type="button"
						onpointerdown={() => setPadMove(-1, 0)}
						onpointerup={() => setPadMove(0, 0)}
						onpointercancel={() => setPadMove(0, 0)}
					>&larr;</button>
					<button
						type="button"
						onpointerdown={() => setPadMove(0, -1)}
						onpointerup={() => setPadMove(0, 0)}
						onpointercancel={() => setPadMove(0, 0)}
					>&darr;</button>
					<button
						type="button"
						onpointerdown={() => setPadMove(1, 0)}
						onpointerup={() => setPadMove(0, 0)}
						onpointercancel={() => setPadMove(0, 0)}
					>&rarr;</button>
				</div>
			</div>
			<div class="street-tip mono">
				WASD Walk &middot; Click Lock / Drag Look &middot; F/E Inspect &middot; Esc Pause &middot; Tab Iso
			</div>
			<button
				type="button"
				class="street-catalog-btn"
				onclick={() => windowManager.toggle('catalog')}
			>
				Blueprint Rules
			</button>
		</div>
	{/if}

	<MinimapHud
		{world}
		{selectedTile}
		{playerPose}
		street={cameraMode === 'street'}
		onSelectTile={(gx, gy) => {
			selectTile(gx, gy);
			viewportRef?.focusParcel(gx, gy);
		}}
		onWaypointNote={(gx, gy) => pushToast(`Waypoint marked near parcel (${gx}, ${gy})`, 'ok')}
	/>

	{#if cameraMode === 'iso'}
		<footer class="hud-dock">
			{#if lens === 'public'}
				<div class="public-banner">
					Public Mode &mdash; click any 3D building to inspect verified municipal spend or drop a zero-PII pin.
				</div>
			{:else}
				<div class="blueprint-strip">
					{#each BLUEPRINT_KEYS as bp}
						<button
							type="button"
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
					type="button"
					class="ai-btn"
					onclick={() => dispatch({ type: 'RUN_AI_PLANNER' })}
					title="Let AI Planner propose one new project"
				>
					AI Plan
				</button>
			{/if}
		</footer>
	{/if}

	<!-- Non-blocking Draggable Floating Windows -->
	{#if windowManager.isOpen('parcel')}
		<ParcelWindow
			{world}
			lens={lens}
			selected={selectedTile}
			{activeBlueprint}
			onBuild={(gx, gy) => dispatch({ type: 'PROPOSE_PARCEL', gridX: gx, gridY: gy, blueprint: activeBlueprint })}
			onAdvance={(id) => dispatch({ type: 'ADVANCE_PROJECT', projectId: id })}
			onCastVote={(id) => dispatch({ type: 'CAST_VOTE', projectId: id })}
		/>
	{/if}

	{#if windowManager.isOpen('cases')}
		<ReviewCasesWindow
			{world}
			onFocusProject={(p) => {
				selectedTile = { gx: p.gridX, gy: p.gridY };
				viewportRef?.focusParcel(p.gridX, p.gridY);
			}}
			onSelectTile={selectTile}
		/>
	{/if}

	{#if windowManager.isOpen('audit') && lens !== 'public'}
		<AuditWindow {world} {wasmSnapshot} />
	{/if}

	{#if windowManager.isOpen('treasury')}
		<TreasuryWindow {world} />
	{/if}

	{#if windowManager.isOpen('policy')}
		<PolicyOverviewWindow {world} {selectedProject} />
	{/if}

	{#if windowManager.isOpen('catalog') && lens !== 'public'}
		<CatalogWindow
			{world}
			{selectedTile}
			{activeBlueprint}
			onSelectBlueprint={(bp) => (activeBlueprint = bp)}
			onBuild={(gx, gy, bp) => dispatch({ type: 'PROPOSE_PARCEL', gridX: gx, gridY: gy, blueprint: bp })}
		/>
	{/if}

	{#if windowManager.isOpen('ocds')}
		<OcdsWindow {world} />
	{/if}

	{#if windowManager.isOpen('pin')}
		<PinComposerWindow
			{world}
			selected={selectedTile}
			onDropPin={(gx, gy, note) => dispatch({ type: 'DROP_PUBLIC_PIN', gridX: gx, gridY: gy, note })}
		/>
	{/if}

	<!-- Strict 7 Blocking Modals -->
	<ModalsHost
		{world}
		{wasmSnapshot}
		{simSpeed}
		{lookSensitivity}
		{reduceMotion}
		onResolveDilemma={(projectId, upholdRule, adjustedQty) =>
			dispatch({ type: 'RESOLVE_DILEMMA', projectId, upholdRule, adjustedQty })}
		onTamperTest={() => dispatch({ type: 'TAMPER_AUDIT_DEMO' })}
		onReset={() => {
			dispatch({ type: 'RESET_WORLD' });
			selectedTile = null;
		}}
		onResumeWalk={() => viewportRef?.resumeWalk()}
		onSwitchToIso={() => setCameraMode('iso')}
		onSimSpeedChange={(s) => (simSpeed = s)}
		onLookSensitivityChange={(v) => (lookSensitivity = v)}
		onReduceMotionChange={(v) => (reduceMotion = v)}
		onOpenAudit={() => {
			if (lens === 'public') setLens('city');
			windowManager.open('audit');
		}}
		onWebglFallback={() => (useCanvas2dFallback = true)}
	/>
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
		gap: 0.65rem;
		z-index: 100;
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
	.stat,
	.stat-btn {
		display: flex;
		align-items: baseline;
		gap: 0.3rem;
		white-space: nowrap;
		background: transparent;
		border: none;
		color: inherit;
		font: inherit;
		padding: 0;
	}
	.stat-btn {
		cursor: pointer;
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
	.zoom-bar button,
	.street-catalog-btn {
		background: rgba(21, 32, 48, 0.92);
		border: 1px solid var(--hud-border);
		color: var(--ink);
		border-radius: 6px;
		padding: 0.3rem 0.58rem;
		font-family: var(--sans);
		font-size: 0.74rem;
		font-weight: 600;
		cursor: pointer;
		white-space: nowrap;
	}
	.hud-controls button.active {
		border-color: #38bdf8;
		color: #bae6fd;
		background: rgba(14, 165, 233, 0.18);
	}
	.hold-chip {
		border-color: rgba(245, 158, 11, 0.6) !important;
		color: #fde68a !important;
		background: rgba(245, 158, 11, 0.16) !important;
	}
	.bad-border {
		border-color: var(--deny) !important;
		color: #fca5a5 !important;
	}
	.toast-stack {
		position: fixed;
		top: 58px;
		right: 0.85rem;
		z-index: 400;
		max-width: min(360px, calc(100vw - 1.7rem));
	}
	.toast-card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.6rem;
		background: rgba(12, 18, 27, 0.94);
		border: 1px solid rgba(56, 189, 248, 0.45);
		color: #e2e8f0;
		padding: 0.5rem 0.75rem;
		border-radius: 8px;
		font-size: 0.78rem;
		box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
	}
	.toast-card.warn {
		border-color: rgba(245, 158, 11, 0.55);
		color: #fde68a;
	}
	.toast-card button {
		background: transparent;
		border: none;
		color: var(--muted);
		font-size: 1rem;
		cursor: pointer;
	}
	.mission-pill {
		position: fixed;
		top: 58px;
		left: 50%;
		transform: translateX(-50%);
		background: rgba(12, 18, 27, 0.92);
		border: 1px solid rgba(245, 158, 11, 0.45);
		border-radius: 999px;
		padding: 0.32rem 0.85rem;
		font-size: 0.75rem;
		display: flex;
		align-items: center;
		gap: 0.6rem;
		z-index: 100;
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
		top: 58px;
		left: 0.85rem;
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		z-index: 100;
	}
	.lens-groups {
		display: flex;
		gap: 0.45rem;
		flex-wrap: wrap;
	}
	.lens-bar {
		display: flex;
		gap: 0.25rem;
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
		top: 58px;
		right: 0.85rem;
		display: flex;
		gap: 0.25rem;
		z-index: 100;
	}
	.street-hud-layer {
		position: fixed;
		inset: 0;
		pointer-events: none;
		z-index: 100;
	}
	.reticle {
		position: fixed;
		left: 50%;
		top: 50%;
		width: 12px;
		height: 12px;
		transform: translate(-50%, -50%);
		border-radius: 50%;
		border: 2px solid rgba(255, 255, 255, 0.82);
		box-shadow: 0 0 0 2px rgba(2, 6, 12, 0.25), 0 0 10px rgba(0, 0, 0, 0.55);
		transition: width 140ms ease, height 140ms ease, border-color 140ms ease, box-shadow 140ms ease, background-color 140ms ease;
	}
	.reticle::before,
	.reticle::after {
		content: '';
		position: absolute;
		left: 50%;
		top: 50%;
		background: rgba(255, 255, 255, 0.75);
		transform: translate(-50%, -50%);
		transition: background-color 140ms ease, opacity 140ms ease;
	}
	.reticle::before {
		width: 14px;
		height: 1px;
	}
	.reticle::after {
		width: 1px;
		height: 14px;
	}
	.reticle.locked {
		width: 18px;
		height: 18px;
		border-color: #f59e0b;
		background: rgba(245, 158, 11, 0.12);
		box-shadow: 0 0 0 2px rgba(15, 23, 42, 0.35), 0 0 14px rgba(245, 158, 11, 0.35);
	}
	.reticle.locked::before,
	.reticle.locked::after {
		background: #fbbf24;
	}
	.street-prompt {
		position: fixed;
		left: 50%;
		top: 58%;
		transform: translateX(-50%);
		pointer-events: auto;
		display: flex;
		align-items: center;
		gap: 0.7rem;
		background: rgba(12, 18, 27, 0.94);
		border: 1px solid rgba(245, 158, 11, 0.62);
		padding: 0.46rem 0.82rem;
		border-radius: 10px;
		color: #f8fafc;
		font-size: 0.82rem;
		box-shadow: 0 10px 28px rgba(2, 6, 12, 0.45);
		backdrop-filter: blur(4px);
		animation: street-prompt-in 120ms ease-out;
	}
	.street-prompt-label {
		max-width: min(52vw, 420px);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.inspect-btn {
		background: var(--accent);
		color: #090d14;
		border: none;
		border-radius: 6px;
		padding: 0.3rem 0.62rem;
		font-weight: 700;
		cursor: pointer;
		white-space: nowrap;
	}
	.inspect-btn:hover {
		filter: brightness(1.06);
	}
	@keyframes street-prompt-in {
		from {
			opacity: 0;
			transform: translateX(-50%) translateY(4px);
		}
		to {
			opacity: 1;
			transform: translateX(-50%) translateY(0);
		}
	}
	.touch-pad {
		position: fixed;
		left: 14px;
		bottom: 18px;
		display: none;
		flex-direction: column;
		align-items: center;
		gap: 0.25rem;
		pointer-events: auto;
	}
	.pad-row {
		display: flex;
		gap: 0.25rem;
	}
	.touch-pad button {
		width: 44px;
		height: 44px;
		border-radius: 10px;
		border: 1px solid rgba(148, 163, 184, 0.3);
		background: rgba(12, 18, 27, 0.85);
		color: #f8fafc;
		font-size: 1rem;
		font-weight: 700;
	}
	.street-tip {
		position: fixed;
		left: 50%;
		bottom: 14px;
		transform: translateX(-50%);
		background: rgba(12, 18, 27, 0.82);
		color: #cbd5e1;
		padding: 0.24rem 0.65rem;
		border-radius: 6px;
		font-size: 0.68rem;
		white-space: nowrap;
	}
	.street-catalog-btn {
		position: fixed;
		right: 0.85rem;
		top: 58px;
		pointer-events: auto;
	}
	.hud-dock {
		position: fixed;
		left: 0.75rem;
		right: 12.5rem;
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
		z-index: 100;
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
	.show-sm {
		display: none;
	}
	@media (max-width: 1180px) {
		.mission-pill {
			display: none;
		}
	}
	@media (max-width: 1024px) {
		.hud-dock {
			right: 0.75rem;
		}
	}
	@media (max-width: 767px) {
		.brand-title,
		.wasm-dot,
		.zoom-bar,
		.street-tip,
		.hide-sm {
			display: none;
		}
		.stat .lbl,
		.stat-btn .lbl {
			display: none;
		}
		.show-sm {
			display: inline;
		}
		.touch-pad {
			display: flex;
		}
		.street-catalog-btn {
			top: 102px;
			left: 0.85rem;
			right: auto;
		}
		.hud-top {
			padding: 0 0.45rem;
			gap: 0.35rem;
		}
		.hud-stats {
			gap: 0.42rem;
			font-size: 0.68rem;
		}
		.hud-controls {
			gap: 0.25rem;
		}
		.hud-controls button {
			padding: 0.25rem 0.44rem;
			font-size: 0.7rem;
		}
		.hud-dock {
			right: 0.75rem;
		}
	}
</style>
