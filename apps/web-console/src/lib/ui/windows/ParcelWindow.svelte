<script lang="ts">
	import { BLUEPRINT_CATALOG, STAGE_METADATA } from '$lib/domain/catalog';
	import { formatIdr } from '$lib/domain/ledger';
	import { toPublicViews } from '$lib/domain/simulation';
	import type { BlueprintKind, CityWorld, MapLens } from '$lib/domain/types';
	import WindowFrame from '../WindowFrame.svelte';
	import { windowManager } from '../windowManager.svelte';

	interface Props {
		world: CityWorld;
		lens: MapLens;
		selected: { gx: number; gy: number } | null;
		activeBlueprint?: BlueprintKind;
		onBuild?: (gx: number, gy: number) => void;
		onAdvance?: (projectId: string) => void;
		onCastVote?: (projectId: string) => void;
	}

	let { world, lens, selected, activeBlueprint = 'clinic', onBuild, onAdvance, onCastVote }: Props =
		$props();

	let project = $derived(
		selected ? world.projects.find((p) => p.gridX === selected.gx && p.gridY === selected.gy) : undefined
	);
	let terrain = $derived(
		selected ? world.terrain[selected.gy]?.[selected.gx] : undefined
	);
	let pin = $derived(
		selected
			? world.publicPins.find((p) => p.gridX === selected.gx && p.gridY === selected.gy)
			: undefined
	);
	let publicView = $derived(
		project ? toPublicViews(world).find((v) => v.projectId === project!.id) : undefined
	);
	let frameTitle = $derived(
		project ? project.title : selected ? 'Empty District Parcel' : 'Parcel Inspector'
	);
	let frameSubtitle = $derived(
		selected
			? `Parcel (${selected.gx}, ${selected.gy})${terrain ? ` · ${terrain}` : ''}`
			: 'Select a parcel on the map'
	);

	const ACTOR_STAGES: Array<{ key: string; label: string }> = [
		{ key: 'proposer', label: 'Proposer' },
		{ key: 'reviewer', label: 'Reviewer' },
		{ key: 'budgetApprover', label: 'Budget approver' },
		{ key: 'procurementSelector', label: 'Vendor selector' },
		{ key: 'contractAuthorizer', label: 'Contract authorizer' },
		{ key: 'deliverySubmitter', label: 'Delivery submitter' },
		{ key: 'verifier', label: 'Independent verifier' },
		{ key: 'paymentApprover', label: 'Payment approver' }
	];

	function openPinComposer() {
		windowManager.open('pin');
	}
</script>

<WindowFrame id="parcel" title={frameTitle} subtitle={frameSubtitle}>
	{#if !selected}
		<p class="muted">No parcel selected. Click a tile in Governor Iso, or use [F] / [E] in Street 3D.</p>
	{:else if project}
		{@const meta = STAGE_METADATA[project.state]}

		{#if lens === 'public'}
			<!-- Public lens: allowlisted PublicProjectView only — no actors, vendor, or dilemma detail. -->
			{#if publicView}
				<dl class="rows">
					<div><dt>Category</dt><dd>{publicView.category}</dd></div>
					<div><dt>Status</dt><dd>{publicView.state}</dd></div>
					<div>
						<dt>Estimated budget</dt>
						<dd class="mono">{formatIdr(publicView.estimatedBudgetIdr)}</dd>
					</div>
					<div>
						<dt>Contracted</dt>
						<dd class="mono">{formatIdr(publicView.contractedAmountIdr)}</dd>
					</div>
					<div>
						<dt>Settled (public spend)</dt>
						<dd class="mono">{formatIdr(publicView.settledAmountIdr)}</dd>
					</div>
					<div><dt>Updated</dt><dd class="mono">{publicView.updatedAt}</dd></div>
				</dl>
			{/if}
			<p class="muted">Public view shows approved municipal spend and status without staff PII.</p>
			<button type="button" class="btn-primary" onclick={openPinComposer}>Pin Need</button>
		{:else}
			<div class="progress-top">
				<span>{meta.label}</span>
				<span class="mono">
					{formatIdr(project.settledAmountIdr ?? project.contractAmountIdr ?? project.estimatedBudgetIdr)}
				</span>
			</div>
			<div class="track" aria-hidden="true">
				<div
					class="fill"
					class:hold={project.state === 'OnHold' || !!project.dilemma}
					style="width:{Math.round(meta.fraction * 100)}%"
				></div>
			</div>

			<dl class="rows">
				<div><dt>Project</dt><dd class="mono">{project.id}</dd></div>
				<div><dt>State</dt><dd>{project.state}</dd></div>
				<div><dt>Budget pool</dt><dd class="mono">{project.budgetPoolCode}</dd></div>
				<div>
					<dt>Contract / PO</dt>
					<dd class="mono">{formatIdr(project.contractAmountIdr)} · {project.orderedQty} units</dd>
				</div>
				<div>
					<dt>Delivery / verified</dt>
					<dd class="mono">
						{project.deliveredQty ?? '—'} delivered · {project.verifiedQty ?? '—'} verified
					</dd>
				</div>
				<div>
					<dt>Vendor invoice</dt>
					<dd class="mono">
						{formatIdr(project.invoicedAmountIdr)}
						{project.invoicedQty !== null ? ` · ${project.invoicedQty} units` : ''}
					</dd>
				</div>
				{#if project.vendorCode}
					<div><dt>Vendor</dt><dd class="mono">{project.vendorCode}</dd></div>
				{/if}
			</dl>

			{#if project.dilemma}
				<div class="flag-box">
					<strong>{project.dilemma.headline}</strong>
					<p>{project.dilemma.detail}</p>
				</div>
				{#if project.dilemma.kind === 'inflated_invoice'}
					<button
						type="button"
						class="btn-primary"
						onclick={() =>
							windowManager.openModal({ kind: 'dispute_court', projectId: project!.id })}
					>
						Open Dispute Court
					</button>
				{:else}
					<button
						type="button"
						class="btn-primary"
						onclick={() =>
							windowManager.openModal({ kind: 'dilemma_sod', projectId: project!.id })}
					>
						Resolve Dilemma
					</button>
				{/if}
			{:else if project.state === 'OnHold'}
				<button
					type="button"
					class="btn-primary"
					onclick={() => windowManager.openModal({ kind: 'dispute_court', projectId: project!.id })}
				>
					Open Dispute Court
				</button>
			{:else if project.state !== 'Completed'}
				{#if (project.state === 'Proposed' || project.state === 'UnderReview') && project.votes.length < project.requiredApprovals}
					{#if onCastVote}
						<button type="button" class="btn-secondary" onclick={() => onCastVote?.(project!.id)}>
							Council Sign-off ({project.votes.length}/{project.requiredApprovals})
						</button>
					{/if}
				{:else if onAdvance}
					<button type="button" class="btn-primary" onclick={() => onAdvance?.(project!.id)}>
						{meta.actionLabel}
					</button>
				{/if}
			{/if}

			<div class="section-label">Stage actors (separation of duties)</div>
			<dl class="rows compact">
				{#each ACTOR_STAGES as stage}
					{@const actorId = project.stageActors[stage.key as keyof typeof project.stageActors]}
					{#if actorId}
						<div><dt>{stage.label}</dt><dd class="mono">{actorId}</dd></div>
					{/if}
				{/each}
			</dl>
		{/if}
	{:else}
		{#if pin}
			<p class="pin-note">Citizen Note: “{pin.note}”</p>
		{/if}

		{#if lens === 'public'}
			<p class="muted">Report a need on this parcel — zero PII, no account needed.</p>
			<button type="button" class="btn-primary" onclick={openPinComposer}>Pin Need</button>
		{:else if terrain === 'grass' || terrain === 'park' || (terrain === 'canal' && activeBlueprint === 'bridge')}
			{#if onBuild}
				<button type="button" class="btn-primary" onclick={() => selected && onBuild?.(selected.gx, selected.gy)}>
					Build {BLUEPRINT_CATALOG[activeBlueprint].label} ({formatIdr(
						BLUEPRINT_CATALOG[activeBlueprint].costIdr
					)})
				</button>
			{:else}
				<p class="muted">
					Ready parcel for {BLUEPRINT_CATALOG[activeBlueprint].label}. Open the Blueprint
					Catalog to check eligibility.
				</p>
				<button type="button" class="btn-secondary" onclick={() => windowManager.open('catalog')}>
					Open Blueprint Catalog
				</button>
			{/if}
		{:else}
			<p class="muted">Select a parcel adjacent to a road to zone new municipal works.</p>
		{/if}
	{/if}
</WindowFrame>

<style>
	.muted,
	.pin-note {
		font-size: 0.78rem;
		color: #a8b8cc;
		margin: 0 0 0.6rem;
	}
	.progress-top {
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
		font-size: 0.78rem;
		color: #e2e8f0;
		margin-bottom: 0.3rem;
	}
	.track {
		height: 6px;
		background: #060b12;
		border-radius: 999px;
		overflow: hidden;
		margin-bottom: 0.7rem;
	}
	.fill {
		height: 100%;
		background: #4ade80;
	}
	.fill.hold {
		background: #fbbf24;
	}
	.rows {
		margin: 0 0 0.7rem;
	}
	.rows > div {
		display: flex;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.32rem 0;
		border-bottom: 1px solid rgba(148, 163, 184, 0.14);
		font-size: 0.78rem;
	}
	.rows dt {
		color: #a8b8cc;
	}
	.rows dd {
		margin: 0;
		text-align: right;
		color: #f1f5f9;
	}
	.rows.compact {
		margin-bottom: 0;
	}
	.flag-box {
		border-top: 1px solid rgba(251, 191, 36, 0.45);
		border-bottom: 1px solid rgba(251, 191, 36, 0.45);
		padding: 0.55rem 0;
		margin-bottom: 0.65rem;
		font-size: 0.78rem;
		color: #fde68a;
	}
	.flag-box p {
		margin: 0.25rem 0 0;
		color: #e2e8f0;
	}
	.section-label {
		font-size: 0.68rem;
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: #94a3b8;
		margin: 0.65rem 0 0.25rem;
	}
	button {
		font-family: var(--sans);
		font-weight: 700;
		font-size: 0.8rem;
		border-radius: 7px;
		padding: 0.52rem 0.75rem;
		cursor: pointer;
	}
	.btn-primary {
		width: 100%;
		border: none;
		background: #f59e0b;
		color: #090d14;
	}
	.btn-secondary {
		width: 100%;
		border: 1px solid rgba(56, 189, 248, 0.6);
		background: rgba(56, 189, 248, 0.12);
		color: #bae6fd;
	}
</style>
