<script lang="ts">
	import { SYSTEM_ACTORS, actorByRole } from '$lib/domain/catalog';
	import { formatIdr, formatIdrCompact } from '$lib/domain/ledger';
	import { POLICY_VERSION } from '$lib/domain/policy';
	import { computeCityMetrics } from '$lib/domain/simulation';
	import type { CityWorld, CivicProject, SimActor, StageActors } from '$lib/domain/types';
	import WindowFrame from '../WindowFrame.svelte';

	interface Props {
		world: CityWorld;
		/** Currently signed-in operator/actor, if the host tracks one. */
		activeActor?: SimActor;
		/** Project whose stage actors populate the SoD table; defaults to the first OnHold/dilemma project, else the first project. */
		selectedProject?: CivicProject | null;
	}

	let { world, activeActor, selectedProject = null }: Props = $props();

	let metrics = $derived(computeCityMetrics(world));
	let actor = $derived(activeActor ?? actorByRole('BudgetAuthority'));
	let sodProject = $derived(
		selectedProject ??
			world.projects.find((p) => p.state === 'OnHold' || p.dilemma) ??
			world.projects[0] ??
			null
	);

	interface SodRow {
		stage: string;
		role: string;
		stageKey: keyof StageActors;
		rule: string;
	}

	const SOD_ROWS: SodRow[] = [
		{ stage: 'Propose', role: 'Proposer', stageKey: 'proposer', rule: 'May not review own proposal' },
		{ stage: 'Council review', role: 'BudgetAuthority', stageKey: 'reviewer', rule: 'Must differ from proposer' },
		{ stage: 'Reserve budget', role: 'BudgetAuthority', stageKey: 'budgetApprover', rule: 'Checks pool remains solvent' },
		{ stage: 'Select vendor', role: 'ProcurementOfficer', stageKey: 'procurementSelector', rule: 'COI vendors are denied' },
		{ stage: 'Authorize contract', role: 'ContractingOfficer', stageKey: 'contractAuthorizer', rule: 'Must differ from selector' },
		{ stage: 'Submit delivery', role: 'DeliverySubmitter', stageKey: 'deliverySubmitter', rule: 'May not verify own delivery' },
		{ stage: 'Verify delivery', role: 'IndependentVerifier', stageKey: 'verifier', rule: 'Independent of submitter / proposer' },
		{ stage: 'Release payment', role: 'TreasuryApprover', stageKey: 'paymentApprover', rule: 'No upstream actor may settle own work' }
	];

	function actorLabelFor(row: SodRow): string {
		const id = sodProject?.stageActors[row.stageKey];
		if (id) {
			const known = SYSTEM_ACTORS.find((a) => a.id === id);
			return known ? `${known.label} · ${id}` : id;
		}
		const byRole = SYSTEM_ACTORS.find((a) => a.role === row.role);
		return byRole ? `${byRole.label} · —` : '—';
	}
</script>

<WindowFrame id="policy" title="District & Policy Overview" subtitle={POLICY_VERSION}>
	<dl class="rows">
		<div><dt>PolicyVersion</dt><dd class="mono">{POLICY_VERSION}</dd></div>
		<div>
			<dt>Active actor</dt>
			<dd>
				{actor.label}
				<span class="mono role">({actor.role})</span>
				{#if actor.isAgent}
					<span class="badge-agent">agent — never an authority</span>
				{/if}
			</dd>
		</div>
		<div><dt>Population</dt><dd class="mono">{metrics.population.toLocaleString()}</dd></div>
		<div><dt>Trust</dt><dd class="mono">{metrics.trust}%</dd></div>
		<div>
			<dt>Projects</dt>
			<dd class="mono">{metrics.completed}/{metrics.totalProjects} completed · {metrics.onHold} OnHold</dd>
		</div>
		<div><dt>Available funds</dt><dd class="mono">{formatIdr(metrics.available)}</dd></div>
		<div><dt>Pool ceiling</dt><dd class="mono">{formatIdrCompact(metrics.ceiling)}</dd></div>
		<div>
			<dt>Audit chain</dt>
			<dd class:ok={metrics.chainValid} class:bad={!metrics.chainValid}>
				{metrics.chainValid ? 'Intact' : metrics.chainError ?? 'Broken'}
			</dd>
		</div>
		<div><dt>Trial balance net</dt><dd class="mono">{metrics.trialNet} IDR</dd></div>
	</dl>

	<p class="note">
		Every mutation is evaluated by the deterministic PolicyEngine server-side. Model outputs
		are untrusted input and can never authorize a Class-3 action.
	</p>

	<div class="section-label">
		Separation of duties{#if sodProject} · {sodProject.id}{/if}
	</div>
	<table class="sod-table">
		<thead>
			<tr><th>Stage</th><th>Role</th><th>Actor</th><th>Rule</th></tr>
		</thead>
		<tbody>
			{#each SOD_ROWS as row (row.stageKey)}
				<tr>
					<td>{row.stage}</td>
					<td class="mono">{row.role}</td>
					<td class="mono actor-cell">{actorLabelFor(row)}</td>
					<td class="rule-cell">{row.rule}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</WindowFrame>

<style>
	.rows {
		margin: 0 0 0.65rem;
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
		flex: 0 0 auto;
	}
	.rows dd {
		margin: 0;
		text-align: right;
		color: #f1f5f9;
	}
	.role {
		color: #94a3b8;
		font-size: 0.72rem;
	}
	.badge-agent {
		display: inline-block;
		margin-left: 0.35rem;
		font-size: 0.64rem;
		font-weight: 700;
		color: #fbbf24;
		border: 1px solid rgba(251, 191, 36, 0.5);
		border-radius: 999px;
		padding: 0.05rem 0.4rem;
		white-space: nowrap;
	}
	.ok {
		color: #4ade80 !important;
	}
	.bad {
		color: #f87171 !important;
	}
	.note {
		margin: 0 0 0.2rem;
		font-size: 0.74rem;
		color: #a8b8cc;
	}
	.section-label {
		font-size: 0.68rem;
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: #94a3b8;
		margin: 0.65rem 0 0.35rem;
	}
	.sod-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.74rem;
	}
	.sod-table th {
		text-align: left;
		font-size: 0.64rem;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: #94a3b8;
		padding: 0.3rem 0.35rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.28);
	}
	.sod-table td {
		padding: 0.36rem 0.35rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.12);
		color: #e2e8f0;
		vertical-align: top;
	}
	.actor-cell {
		color: #93c5fd;
		font-size: 0.7rem;
	}
	.rule-cell {
		color: #a8b8cc;
	}
</style>
