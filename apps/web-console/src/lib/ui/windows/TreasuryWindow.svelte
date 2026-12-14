<script lang="ts">
	import { computePoolAvailable, computeTrialBalanceNet, formatIdr } from '$lib/domain/ledger';
	import type { CityWorld } from '$lib/domain/types';
	import WindowFrame from '../WindowFrame.svelte';

	interface Props {
		world: CityWorld;
	}

	let { world }: Props = $props();

	let trial = $derived(computeTrialBalanceNet(world.ledgerEntries));
	let journal = $derived([...world.ledgerEntries].reverse());
</script>

<WindowFrame id="treasury" title="Municipal Treasury & Ledger" subtitle="Read-only · exact integer IDR">
	<div class="section-label">Budget pools</div>
	{#each world.budgetPools as pool (pool.code)}
		{@const available = computePoolAvailable(pool)}
		{@const usedPct = pool.ceilingIdr > 0 ? Math.min(100, Math.round(((pool.reservedIdr + pool.disbursedIdr) / pool.ceilingIdr) * 100)) : 0}
		<article class="pool-row">
			<header>
				<span class="mono code">{pool.code}</span>
				<span class="pool-name">{pool.name}</span>
			</header>
			<div class="pool-bar" aria-hidden="true">
				<div class="pool-fill" style="width:{usedPct}%"></div>
			</div>
			<dl class="pool-figures mono">
				<div><dt>Ceiling</dt><dd>{formatIdr(pool.ceilingIdr)}</dd></div>
				<div><dt>Reserved</dt><dd>{formatIdr(pool.reservedIdr)}</dd></div>
				<div><dt>Disbursed</dt><dd>{formatIdr(pool.disbursedIdr)}</dd></div>
				<div><dt>Available</dt><dd class="available">{formatIdr(available)}</dd></div>
			</dl>
		</article>
	{/each}

	<div class="section-label">Trial balance</div>
	<div class="trial-line mono">
		<span class:ok={trial.net === 0} class:bad={trial.net !== 0}>
			Debits {formatIdr(trial.totalDebits)} == Credits {formatIdr(trial.totalCredits)}
		</span>
		<strong>Net = {trial.net} IDR</strong>
	</div>

	<div class="section-label">Ledger journal</div>
	{#if journal.length === 0}
		<p class="muted">No journal entries posted yet.</p>
	{:else}
		<div class="journal">
			{#each journal as je (je.id)}
				<div class="journal-row">
					<span class="mono seq">{je.id}</span>
					<span class="desc">
						{je.description}
						<small class="mono">{je.debitAccount} / {je.creditAccount} · {je.projectId}</small>
					</span>
					<span class="mono amount">{formatIdr(je.amountIdr)}</span>
				</div>
			{/each}
		</div>
	{/if}
</WindowFrame>

<style>
	.section-label {
		font-size: 0.68rem;
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: #94a3b8;
		margin: 0.7rem 0 0.35rem;
	}
	.section-label:first-child {
		margin-top: 0;
	}
	.pool-row {
		padding: 0.55rem 0;
		border-bottom: 1px solid rgba(148, 163, 184, 0.16);
	}
	.pool-row header {
		display: flex;
		align-items: baseline;
		gap: 0.6rem;
		flex-wrap: wrap;
	}
	.code {
		font-size: 0.76rem;
		font-weight: 700;
		color: #f1f5f9;
	}
	.pool-name {
		font-size: 0.74rem;
		color: #a8b8cc;
	}
	.pool-bar {
		height: 5px;
		background: #060b12;
		border-radius: 999px;
		overflow: hidden;
		margin: 0.45rem 0 0.4rem;
	}
	.pool-fill {
		height: 100%;
		background: #38bdf8;
	}
	.pool-figures {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 0.5rem;
		margin: 0;
		font-size: 0.72rem;
	}
	.pool-figures dt {
		color: #94a3b8;
		font-size: 0.64rem;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.pool-figures dd {
		margin: 0.1rem 0 0;
		color: #e2e8f0;
	}
	.pool-figures .available {
		color: #4ade80;
		font-weight: 700;
	}
	.trial-line {
		display: flex;
		justify-content: space-between;
		gap: 0.6rem;
		flex-wrap: wrap;
		padding: 0.5rem 0;
		border-bottom: 1px solid rgba(148, 163, 184, 0.16);
		font-size: 0.74rem;
	}
	.trial-line .ok {
		color: #4ade80;
	}
	.trial-line .bad {
		color: #f87171;
	}
	.trial-line strong {
		color: #f8fafc;
	}
	.muted {
		margin: 0;
		font-size: 0.78rem;
		color: #a8b8cc;
	}
	.journal {
		display: flex;
		flex-direction: column;
	}
	.journal-row {
		display: grid;
		grid-template-columns: 64px 1fr auto;
		gap: 0.6rem;
		align-items: baseline;
		padding: 0.42rem 0;
		border-bottom: 1px solid rgba(148, 163, 184, 0.1);
		font-size: 0.76rem;
	}
	.seq {
		color: #8ea2ba;
		font-size: 0.72rem;
	}
	.desc {
		color: #e2e8f0;
	}
	.desc small {
		display: block;
		color: #94a3b8;
		font-size: 0.66rem;
		margin-top: 0.08rem;
	}
	.amount {
		color: #f1f5f9;
		white-space: nowrap;
	}
	@media (max-width: 520px) {
		.pool-figures {
			grid-template-columns: repeat(2, 1fr);
		}
		.journal-row {
			grid-template-columns: 58px 1fr;
		}
		.amount {
			grid-column: 2;
		}
	}
</style>
