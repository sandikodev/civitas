<script lang="ts">
	import { formatIdr } from '$lib/domain/ledger';
	import type { CityWorld, CivicProject } from '$lib/domain/types';
	import WindowFrame from '../WindowFrame.svelte';
	import { windowManager } from '../windowManager.svelte';

	interface Props {
		world: CityWorld;
		/** Focus the 3D camera on a project parcel (parent owns the camera rig). */
		onFocusProject?: (project: CivicProject) => void;
		/** Fallback selection hook used by Focus Camera when no camera callback is wired. */
		onSelectTile?: (gx: number, gy: number) => void;
	}

	let { world, onFocusProject, onSelectTile }: Props = $props();

	let cases = $derived(
		world.projects.filter((p) => p.state === 'OnHold' || p.dilemma !== undefined)
	);

	function focusCamera(project: CivicProject) {
		if (onFocusProject) {
			onFocusProject(project);
		} else {
			onSelectTile?.(project.gridX, project.gridY);
		}
		windowManager.open('parcel');
	}

	function openCourt(project: CivicProject) {
		if (project.dilemma && project.dilemma.kind !== 'inflated_invoice') {
			windowManager.openModal({ kind: 'dilemma_sod', projectId: project.id });
		} else {
			windowManager.openModal({ kind: 'dispute_court', projectId: project.id });
		}
	}

	function gapText(p: CivicProject): string {
		if (p.invoicedQty !== null && p.verifiedQty !== null) {
			const diff = p.invoicedQty - p.verifiedQty;
			if (diff > 0) return `Invoice exceeds verified delivery by ${diff} units`;
			if (diff < 0) return `Invoice below verified delivery by ${-diff} units`;
			return 'Quantities match';
		}
		return 'Awaiting invoice / verification figures';
	}
</script>

<WindowFrame id="cases" title="Review Cases & 3-Way Match" subtitle={`${cases.length} open`}>
	{#if cases.length === 0}
		<p class="muted">
			No OnHold projects and no unresolved dilemmas. Three-way discrepancies land here first —
			they never auto-pay and never pop a blocking modal mid-build.
		</p>
	{:else}
		{#each cases as project (project.id)}
			<article class="case-row">
				<header>
					<div>
						<strong>{project.title}</strong>
						<span class="mono id">{project.id}</span>
					</div>
					<span class="state-badge">{project.state}{project.dilemma ? ` · ${project.dilemma.kind}` : ''}</span>
				</header>

				{#if project.dilemma}
					<p class="headline">{project.dilemma.headline}</p>
				{/if}

				<dl class="match-grid">
					<div>
						<dt>Contract / PO</dt>
						<dd class="mono">{formatIdr(project.contractAmountIdr ?? project.estimatedBudgetIdr)}</dd>
						<dd class="qty">{project.orderedQty} units ordered</dd>
					</div>
					<div>
						<dt>Verified delivery</dt>
						<dd class="mono">{project.verifiedQty ?? '—'} units</dd>
						<dd class="qty">{project.deliveredQty ?? '—'} delivered</dd>
					</div>
					<div>
						<dt>Vendor invoice</dt>
						<dd class="mono">{formatIdr(project.invoicedAmountIdr)}</dd>
						<dd class="qty">{project.invoicedQty ?? '—'} units billed</dd>
					</div>
				</dl>
				<p class="gap">{gapText(project)}</p>

				<div class="actions">
					<button type="button" class="btn-secondary" onclick={() => focusCamera(project)}>
						Focus Camera
					</button>
					<button type="button" class="btn-primary" onclick={() => openCourt(project)}>
						Open Court
					</button>
				</div>
			</article>
		{/each}
	{/if}
</WindowFrame>

<style>
	.muted {
		font-size: 0.78rem;
		color: #a8b8cc;
		margin: 0;
	}
	.case-row {
		padding: 0.65rem 0;
		border-bottom: 1px solid rgba(148, 163, 184, 0.22);
	}
	.case-row:first-child {
		padding-top: 0;
	}
	.case-row header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 0.6rem;
	}
	.case-row strong {
		color: #f8fafc;
		font-size: 0.85rem;
	}
	.id {
		display: block;
		font-size: 0.66rem;
		color: #94a3b8;
	}
	.state-badge {
		flex: 0 0 auto;
		font-size: 0.68rem;
		font-weight: 700;
		color: #fbbf24;
		border: 1px solid rgba(251, 191, 36, 0.45);
		border-radius: 999px;
		padding: 0.12rem 0.5rem;
		white-space: nowrap;
	}
	.headline {
		margin: 0.35rem 0 0;
		font-size: 0.78rem;
		color: #fde68a;
	}
	.match-grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.65rem;
		margin: 0.55rem 0 0;
	}
	.match-grid dt {
		font-size: 0.64rem;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: #94a3b8;
	}
	.match-grid dd {
		margin: 0.12rem 0 0;
		font-size: 0.74rem;
		color: #f1f5f9;
	}
	.match-grid .qty {
		color: #a8b8cc;
		font-size: 0.68rem;
	}
	.gap {
		margin: 0.5rem 0 0;
		font-size: 0.74rem;
		color: #fbbf24;
	}
	.actions {
		display: flex;
		gap: 0.45rem;
		margin-top: 0.6rem;
	}
	button {
		font-family: var(--sans);
		font-weight: 700;
		font-size: 0.78rem;
		border-radius: 7px;
		padding: 0.48rem 0.75rem;
		cursor: pointer;
	}
	.btn-primary {
		flex: 1;
		border: none;
		background: #f59e0b;
		color: #090d14;
	}
	.btn-secondary {
		flex: 1;
		border: 1px solid rgba(56, 189, 248, 0.6);
		background: rgba(56, 189, 248, 0.12);
		color: #bae6fd;
	}
	@media (max-width: 480px) {
		.match-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
