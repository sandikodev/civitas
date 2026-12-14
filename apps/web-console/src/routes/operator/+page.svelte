<script lang="ts">
	import {
		worldStore,
		formatIdr,
		castVote,
		approveProjectReview,
		resolveHoldAndMatch,
		resolveChallengeCase,
		authorizeAndSettleMatched
	} from '$lib/civitas-engine';

	let voteRationale = $state('Verified field priority and community alignment.');
	let adjQty = $state(48);
	let adjAmount = $state(232_000_000);
	let chalRationale = $state('Engineering specification updated per monsoon standard.');

	let activeActor = $derived($worldStore.actors.find((a) => a.id === $worldStore.activeActorId)!);
</script>

<div>
	<h1 style="margin:0;">Operator Governance Console</h1>
	<p style="margin:0.25rem 0 1rem; color:var(--muted);">
		Operating as <span class="badge accent">{activeActor.label}</span> ({activeActor.role}). Try
		switching identities in the top bar to test Separation of Duties (SoD) and Class-3 AI blocks!
	</p>
</div>

<section class="grid-2">
	{#each $worldStore.projects.filter((p) => p.state !== 'Completed') as prj}
		<div class="card">
			<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.5rem;">
				<div>
					<span class="mono" style="color:var(--muted); font-size:0.78rem;">{prj.id} &middot; {prj.deliberationMode}</span>
					<h2 style="margin:0.15rem 0;">{prj.title}</h2>
				</div>
				<span class="badge {prj.state === 'OnHold' ? 'warn' : prj.state === 'InvoiceMatched' ? 'ok' : 'accent'}">
					{prj.state}
				</span>
			</div>
			<p style="color:var(--muted); font-size:0.85rem;">{prj.description}</p>

			<div class="meta-grid mono">
				<div>Budget: {formatIdr(prj.estimatedBudgetIdr)}</div>
				<div>Contract: {formatIdr(prj.contractAmountIdr)}</div>
				<div>Verified Qty: {prj.verifiedQty ?? '—'} / {prj.orderedQty}</div>
				<div>Invoiced Qty: {prj.invoicedQty ?? '—'}</div>
			</div>

			{#if prj.state === 'Proposed' || prj.state === 'UnderReview'}
				<div class="action-panel">
					<strong>Pluggable Governance Deliberation ({prj.votes.filter((v) => v.approve).length} yes votes):</strong>
					<ul style="margin:0.4rem 0; padding-left:1.25rem; font-size:0.82rem;">
						{#each prj.votes as v}
							<li><strong>{v.voterLabel}:</strong> {v.approve ? 'YES' : 'NO'} — {v.rationale}</li>
						{/each}
					</ul>
					<input bind:value={voteRationale} placeholder="Vote rationale..." style="margin-bottom:0.5rem;" />
					<div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
						<button onclick={() => castVote(prj.id, true, voteRationale)}>Cast YES Vote</button>
						<button class="primary" onclick={() => approveProjectReview(prj.id)}>
							Finalize Approval (BudgetAuthority)
						</button>
					</div>
				</div>
			{/if}

			{#if prj.state === 'OnHold' && prj.reviewCase}
				<div class="action-panel warn-box">
					<strong>3-Way Match Hold ({prj.reviewCase.reasonCodes.join(', ')})</strong>
					<p style="font-size:0.82rem; margin:0.35rem 0;">{prj.reviewCase.discrepancySummary}</p>
					<div class="grid-2" style="gap:0.5rem; margin:0.5rem 0;">
						<div>
							<label for="adj-qty" style="font-size:0.75rem;">Adjusted Invoice Qty (max {prj.verifiedQty})</label>
							<input id="adj-qty" type="number" bind:value={adjQty} />
						</div>
						<div>
							<label for="adj-amt" style="font-size:0.75rem;">Adjusted Invoice IDR</label>
							<input id="adj-amt" type="number" bind:value={adjAmount} />
						</div>
					</div>
					<button class="primary" onclick={() => resolveHoldAndMatch(prj.id, adjQty, adjAmount)}>
						Resolve Hold & Re-Run 3-Way Match (TreasuryApprover)
					</button>
				</div>
			{/if}

			{#if prj.state === 'InvoiceMatched'}
				<div class="action-panel ok-box">
					<strong>Ready for Human Payment Authorization & Double-Entry Settlement</strong>
					<p style="font-size:0.82rem; margin:0.35rem 0;">
						Matched invoice amount: <span class="mono">{formatIdr(prj.invoicedAmountIdr)}</span>
					</p>
					<button class="primary" onclick={() => authorizeAndSettleMatched(prj.id)}>
						Authorize & Settle Payment (TreasuryApprover)
					</button>
				</div>
			{/if}

			{#if prj.state === 'Verification'}
				<div class="action-panel">
					<strong>Verification Complete (50/50 units verified)</strong>
					<p style="font-size:0.82rem; margin:0.35rem 0;">
						Ready for invoice matching simulation in Auditor/Lab or switch to <span class="mono">PRJ-004</span> to resolve a live 3-Way Match discrepancy.
					</p>
				</div>
			{/if}

			{#if prj.challenges.length > 0}
				<div class="action-panel" style="margin-top:0.75rem;">
					<strong>Due-Process Challenges ({prj.challenges.length})</strong>
					{#each prj.challenges as ch}
						<div style="margin-top:0.4rem; font-size:0.82rem;">
							<span class="badge {ch.status === 'Open' ? 'warn' : 'ok'}">{ch.status}</span>
							<strong>{ch.challengerLabel}:</strong> {ch.reason} &rarr;
							<em>{ch.requestedCorrection}</em>
							{#if ch.status === 'Open'}
								<div style="display:flex; gap:0.5rem; margin-top:0.45rem;">
									<input bind:value={chalRationale} placeholder="Resolution rationale..." />
									<button onclick={() => resolveChallengeCase(prj.id, ch.id, true, chalRationale)}>
										Uphold Correction
									</button>
								</div>
							{/if}
						</div>
					{/each}
				</div>
			{/if}
		</div>
	{/each}
</section>

<style>
	.meta-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.35rem;
		font-size: 0.78rem;
		background: #0b111b;
		padding: 0.65rem;
		border-radius: 8px;
		border: 1px solid var(--border);
		margin-bottom: 0.75rem;
	}
	.action-panel {
		background: #0c1522;
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 0.75rem;
		font-size: 0.85rem;
	}
	.warn-box {
		border-color: rgba(234, 179, 8, 0.45);
		background: rgba(234, 179, 8, 0.06);
	}
	.ok-box {
		border-color: rgba(34, 197, 94, 0.45);
		background: rgba(34, 197, 94, 0.06);
	}
</style>
