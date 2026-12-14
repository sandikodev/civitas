<script lang="ts">
	import { BLUEPRINT_CATALOG, STAGE_METADATA } from '$lib/domain/catalog';
	import { formatIdr } from '$lib/domain/ledger';
	import type { BlueprintKind, CityWorld, CivicProject, MapLens } from '$lib/domain/types';

	interface Props {
		world: CityWorld;
		lens: MapLens;
		selected: { gx: number; gy: number };
		activeBlueprint: BlueprintKind;
		onClose: () => void;
		onBuild: (gx: number, gy: number) => void;
		onAdvance: (projectId: string) => void;
		onCastVote: (projectId: string) => void;
		onResolveDilemma: (projectId: string, uphold: boolean, qty?: number) => void;
		onDropPin: (gx: number, gy: number, note: string) => void;
	}

	let {
		world,
		lens,
		selected,
		activeBlueprint,
		onClose,
		onBuild,
		onAdvance,
		onCastVote,
		onResolveDilemma,
		onDropPin
	}: Props = $props();

	let project = $derived<CivicProject | undefined>(
		world.projects.find((p) => p.gridX === selected.gx && p.gridY === selected.gy)
	);
	let terrain = $derived(world.terrain[selected.gy][selected.gx]);
	let pin = $derived(world.publicPins.find((p) => p.gridX === selected.gx && p.gridY === selected.gy));

	let pinNote = $state('');
	let holdQty = $state(48);

	$effect(() => {
		if (project?.verifiedQty) {
			holdQty = project.verifiedQty;
		}
	});
</script>

<aside class="sheet" aria-label="Selected parcel controls">
	<div class="sheet-head">
		<div>
			<div class="loc">{project ? project.category : `${terrain[0].toUpperCase()}${terrain.slice(1)} parcel`}</div>
			<h2>{project ? project.title : 'Empty District Parcel'}</h2>
		</div>
		<button class="close-btn" onclick={onClose} aria-label="Close">&times;</button>
	</div>

	{#if project}
		{@const meta = STAGE_METADATA[project.state]}
		<div class="progress-wrap">
			<div class="progress-top">
				<span>{meta.label}</span>
				<span class="mono">{formatIdr(project.settledAmountIdr ?? project.contractAmountIdr ?? project.estimatedBudgetIdr)}</span>
			</div>
			<div class="track">
				<div class="fill" class:hold={project.state === 'OnHold' || !!project.dilemma} style="width: {Math.round(meta.fraction * 100)}%"></div>
			</div>
		</div>

		{#if lens === 'public'}
			<p class="muted">Public View shows approved municipal spend and status without staff PII.</p>
		{:else if project.dilemma}
			<div class="dilemma-box">
				<strong>{project.dilemma.headline}</strong>
				<p>{project.dilemma.detail}</p>

				{#if project.dilemma.kind === 'inflated_invoice'}
					<label class="qty-field">
						<span>Adjust to Verified Units (max {project.verifiedQty}):</span>
						<input type="number" min="1" max={project.orderedQty} bind:value={holdQty} />
					</label>
					<div class="dilemma-actions">
						<button class="btn-ok" onclick={() => onResolveDilemma(project!.id, false, holdQty)}>
							Match &amp; Release ({holdQty} units)
						</button>
					</div>
				{:else}
					<div class="dilemma-actions">
						<button class="btn-ok" onclick={() => onResolveDilemma(project!.id, true)}>
							Enforce Safeguard
						</button>
						<button class="btn-risk" onclick={() => onResolveDilemma(project!.id, false)}>
							Bypass Rule (Test)
						</button>
					</div>
				{/if}
			</div>
		{:else if project.state !== 'Completed'}
			{#if (project.state === 'Proposed' || project.state === 'UnderReview') && project.votes.length < project.requiredApprovals}
				<button class="btn-secondary" onclick={() => onCastVote(project!.id)}>
					Council Sign-off ({project.votes.length}/{project.requiredApprovals})
				</button>
			{:else}
				<button class="btn-primary" onclick={() => onAdvance(project!.id)}>
					{meta.actionLabel}
				</button>
			{/if}
		{/if}
	{:else}
		{#if pin}
			<p class="pin-note">Citizen Note: "{pin.note}"</p>
		{/if}

		{#if lens === 'public'}
			<div class="pin-row">
				<input bind:value={pinNote} placeholder="Note an issue here (0 PII)..." />
				<button
					class="btn-primary"
					onclick={() => {
						onDropPin(selected.gx, selected.gy, pinNote);
						pinNote = '';
					}}
				>
					Pin Need
				</button>
			</div>
		{:else if terrain === 'grass' || terrain === 'park' || (terrain === 'canal' && activeBlueprint === 'bridge')}
			<button class="btn-primary" onclick={() => onBuild(selected.gx, selected.gy)}>
				Build {BLUEPRINT_CATALOG[activeBlueprint].label} ({formatIdr(BLUEPRINT_CATALOG[activeBlueprint].costIdr)})
			</button>
		{:else}
			<p class="muted">Select a parcel adjacent to a road to zone new municipal works.</p>
		{/if}
	{/if}
</aside>

<style>
	.sheet {
		position: fixed;
		right: 0.85rem;
		bottom: 4.5rem;
		width: 320px;
		background: rgba(11, 18, 28, 0.94);
		backdrop-filter: blur(12px);
		border: 1px solid rgba(148, 163, 184, 0.22);
		border-radius: 10px;
		padding: 0.85rem 0.95rem;
		z-index: 30;
		box-shadow: 0 16px 36px rgba(0, 0, 0, 0.5);
	}
	@media (max-width: 767px) {
		.sheet {
			left: 0.5rem;
			right: 0.5rem;
			width: auto;
			bottom: 4.25rem;
		}
	}
	.sheet-head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		margin-bottom: 0.65rem;
	}
	.loc {
		font-size: 0.68rem;
		color: #94a3b8;
	}
	h2 {
		margin: 0.1rem 0 0;
		font-size: 1rem;
		font-weight: 700;
	}
	.close-btn {
		background: transparent;
		border: none;
		color: #94a3b8;
		font-size: 1.25rem;
		line-height: 1;
		cursor: pointer;
	}
	.progress-wrap {
		margin-bottom: 0.75rem;
	}
	.progress-top {
		display: flex;
		justify-content: space-between;
		font-size: 0.78rem;
		color: #cbd5e1;
		margin-bottom: 0.3rem;
	}
	.track {
		height: 6px;
		background: #080d14;
		border-radius: 999px;
		overflow: hidden;
	}
	.fill {
		height: 100%;
		background: #22c55e;
		transition: width 0.25s ease;
	}
	.fill.hold {
		background: #f59e0b;
	}
	.dilemma-box {
		background: rgba(245, 158, 11, 0.08);
		border: 1px solid rgba(245, 158, 11, 0.35);
		border-radius: 8px;
		padding: 0.6rem;
		font-size: 0.78rem;
	}
	.dilemma-box p {
		margin: 0.3rem 0 0.55rem;
		color: #fde68a;
	}
	.qty-field {
		display: block;
		margin-bottom: 0.55rem;
		color: #cbd5e1;
	}
	input {
		width: 100%;
		margin-top: 0.25rem;
		background: #080d14;
		border: 1px solid rgba(148, 163, 184, 0.25);
		color: #f8fafc;
		border-radius: 6px;
		padding: 0.4rem 0.5rem;
		font-size: 0.8rem;
	}
	.dilemma-actions {
		display: flex;
		gap: 0.4rem;
	}
	button {
		font-family: var(--sans);
		font-weight: 700;
		font-size: 0.8rem;
		border-radius: 7px;
		padding: 0.52rem 0.75rem;
		cursor: pointer;
	}
	.btn-primary,
	.btn-ok {
		width: 100%;
		border: none;
		background: #f59e0b;
		color: #090d14;
	}
	.btn-ok {
		background: #22c55e;
	}
	.btn-risk {
		background: rgba(239, 68, 68, 0.16);
		border: 1px solid rgba(239, 68, 68, 0.4);
		color: #fca5a5;
		flex-shrink: 0;
	}
	.btn-secondary {
		width: 100%;
		border: 1px solid #38bdf8;
		background: rgba(56, 189, 248, 0.14);
		color: #bae6fd;
	}
	.muted,
	.pin-note {
		font-size: 0.78rem;
		color: #94a3b8;
		margin: 0 0 0.5rem;
	}
	.pin-row {
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
	}
</style>
