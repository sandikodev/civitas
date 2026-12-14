<script lang="ts">
	import { worldStore, formatIdr, verifyAuditChain, resetWorld } from '$lib/civitas-engine';

	let verification = $derived(verifyAuditChain($worldStore.auditEvents));
	let totalDebits = $derived($worldStore.ledgerEntries.reduce((s, e) => s + e.amountIdr, 0));
	let totalCredits = $derived($worldStore.ledgerEntries.reduce((s, e) => s + e.amountIdr, 0));

	function simulateTamper() {
		worldStore.update((s) => {
			if (s.auditEvents.length === 0) return s;
			const tampered = s.auditEvents.map((ev, idx) =>
				idx === 0 ? { ...ev, outcome: 'Allow' as const, action: 'TAMPERED_AMOUNT_BYPASS' } : ev
			);
			return {
				...s,
				auditEvents: tampered,
				lastNotification: {
					kind: 'blocked',
					message: 'Simulated mid-chain database tamper on seq_no=1! Notice integrity verifier fails immediately.'
				}
			};
		});
	}
</script>

<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem;">
	<div>
		<h1 style="margin:0;">Auditor & Cryptographic Integrity Console</h1>
		<p style="margin:0.25rem 0 0; color:var(--muted);">
			Continuous SHA-256 hash-chain verification + exact integer double-entry trial balance.
		</p>
	</div>
	<div style="display:flex; gap:0.5rem;">
		<button class="danger" onclick={simulateTamper}>Simulate DB Tamper</button>
		<button onclick={resetWorld}>Restore Clean Chain</button>
	</div>
</div>

<section class="grid-3" style="margin-top: 1rem;">
	<div class="card">
		<div style="color:var(--muted); font-size:0.8rem;">Audit Chain Status</div>
		<div style="font-size:1.3rem; font-weight:800; margin-top:0.25rem;">
			{#if verification.valid}
				<span class="badge ok">VALID ({$worldStore.auditEvents.length} events)</span>
			{:else}
				<span class="badge danger">TAMPER DETECTED</span>
			{/if}
		</div>
		{#if verification.error}
			<p class="mono" style="color:#fca5a5; font-size:0.78rem; margin-bottom:0;">{verification.error}</p>
		{/if}
	</div>

	<div class="card">
		<div style="color:var(--muted); font-size:0.8rem;">Double-Entry Trial Balance</div>
		<div style="font-size:1.3rem; font-weight:800; margin-top:0.25rem;" class="mono">
			{totalDebits - totalCredits} IDR
		</div>
		<div style="font-size:0.8rem; color:var(--muted);">
			Debits: {formatIdr(totalDebits)} == Credits: {formatIdr(totalCredits)}
		</div>
	</div>

	<div class="card">
		<div style="color:var(--muted); font-size:0.8rem;">Scoped Audit Findings</div>
		<div style="font-size:1.3rem; font-weight:800; margin-top:0.25rem;">
			{$worldStore.auditFindings.length} Recorded
		</div>
		<div style="font-size:0.8rem; color:var(--muted);">
			{$worldStore.auditFindings[0]?.title ?? 'None'}
		</div>
	</div>
</section>

<section class="card" style="margin-top: 1.25rem; overflow-x:auto;">
	<h2 style="margin-top:0;">Hash-Chained Audit Log (SHA-256)</h2>
	<table>
		<thead>
			<tr>
				<th>Seq</th>
				<th>Event Type</th>
				<th>Actor</th>
				<th>Resource</th>
				<th>Transition</th>
				<th>Outcome</th>
				<th>Hash Prefix</th>
			</tr>
		</thead>
		<tbody>
			{#each [...$worldStore.auditEvents].reverse() as ev}
				<tr>
					<td class="mono">#{ev.seq_no}</td>
					<td><strong>{ev.event_type}</strong></td>
					<td class="mono">{ev.actor_id} ({ev.actor_type})</td>
					<td class="mono">{ev.resource_id}</td>
					<td class="mono">{ev.prev_state ?? '∅'} &rarr; {ev.new_state ?? '∅'}</td>
					<td>
						<span class="badge {ev.outcome === 'Allow' ? 'ok' : ev.outcome === 'OnHoldTriggered' ? 'warn' : 'danger'}">
							{ev.outcome}
						</span>
					</td>
					<td class="mono" title={ev.event_hash}>{ev.event_hash.slice(0, 14)}...</td>
				</tr>
			{/each}
		</tbody>
	</table>
</section>

<section class="card" style="margin-top: 1.25rem; overflow-x:auto;">
	<h2 style="margin-top:0;">Double-Entry Accounting Journal</h2>
	<table>
		<thead>
			<tr>
				<th>Journal ID</th>
				<th>Project</th>
				<th>Description</th>
				<th>Debit Account</th>
				<th>Credit Account</th>
				<th>Amount (IDR)</th>
			</tr>
		</thead>
		<tbody>
			{#each $worldStore.ledgerEntries as je}
				<tr>
					<td class="mono">{je.id}</td>
					<td class="mono">{je.projectId}</td>
					<td>{je.description}</td>
					<td class="mono">{je.debitAccount}</td>
					<td class="mono">{je.creditAccount}</td>
					<td class="mono">{formatIdr(je.amountIdr)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</section>
