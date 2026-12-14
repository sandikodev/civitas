<script lang="ts">
	import { verifyAuditChain } from '$lib/domain/audit';
	import { computeTrialBalanceNet, formatIdr } from '$lib/domain/ledger';
	import { buildOcdsJson } from '$lib/domain/simulation';
	import type { CityWorld } from '$lib/domain/types';
	import type { WasmWorldResponse } from '$lib/domain/wasm-bridge';

	interface Props {
		world: CityWorld;
		wasmSnapshot?: WasmWorldResponse | null;
		tab: 'audit' | 'ledger' | 'ocds';
		onTabChange: (t: 'audit' | 'ledger' | 'ocds') => void;
		onClose: () => void;
		onTamperTest: () => void;
		onReset: () => void;
	}

	let { world, wasmSnapshot = null, tab, onTabChange, onClose, onTamperTest, onReset }: Props = $props();

	let chainStatus = $derived(verifyAuditChain(world.auditEvents));
	let trial = $derived(computeTrialBalanceNet(world.ledgerEntries));
</script>

<div class="drawer-backdrop" role="presentation" onclick={onClose}>
	<div
		class="drawer"
		role="dialog"
		aria-modal="true"
		aria-label="System telemetry drawer"
		tabindex="-1"
		onclick={(e) => e.stopPropagation()}
		onkeydown={(e) => e.key === 'Escape' && onClose()}
	>
		<div class="drawer-head">
			<div class="tabs">
				<button class:active={tab === 'audit'} onclick={() => onTabChange('audit')}>
					Audit Chain ({world.auditEvents.length})
				</button>
				<button class:active={tab === 'ledger'} onclick={() => onTabChange('ledger')}>
					Ledger ({world.ledgerEntries.length})
				</button>
				<button class:active={tab === 'ocds'} onclick={() => onTabChange('ocds')}>
					OCDS 1.1
				</button>
			</div>
			<button class="close-btn" onclick={onClose} aria-label="Close">&times;</button>
		</div>

		<div class="drawer-body">
			{#if tab === 'audit'}
				<div class="status-bar">
					<span class:ok={chainStatus.valid} class:bad={!chainStatus.valid}>
						{chainStatus.valid ? 'SHA-256 Chain Intact' : chainStatus.error}
						{#if wasmSnapshot}
							&middot; <strong style="color:#38bdf8;">Rust WASM ({wasmSnapshot.audit_count} events)</strong>
						{/if}
					</span>
					<div style="display:flex; gap:0.4rem;">
						<button class="btn-warn" onclick={onTamperTest}>Tamper #1</button>
						<button class="btn-muted" onclick={onReset}>Reset City</button>
					</div>
				</div>
				<div class="log-list">
					{#each [...world.auditEvents].reverse() as ev}
						<div class="log-row">
							<span class="mono seq">#{ev.seqNo}</span>
							<span class="ev-type">{ev.eventType}</span>
							<span class="mono res">{ev.resourceId}</span>
							<span class="outcome {ev.outcome}">{ev.reasonCode}</span>
							<span class="mono hash">{ev.eventHash.slice(0, 12)}</span>
						</div>
					{/each}
				</div>
			{:else if tab === 'ledger'}
				<div class="status-bar">
					<span class="ok">Debits {formatIdr(trial.totalDebits)} == Credits {formatIdr(trial.totalCredits)}</span>
					<span class="mono">Net: {trial.net} IDR</span>
				</div>
				<div class="log-list">
					{#each [...world.ledgerEntries].reverse() as je}
						<div class="log-row">
							<span class="mono seq">{je.id}</span>
							<span class="ev-type">{je.description}</span>
							<span class="mono res">{je.debitAccount} / {je.creditAccount}</span>
							<span class="mono">{formatIdr(je.amountIdr)}</span>
						</div>
					{/each}
				</div>
			{:else}
				<pre class="ocds-pre">{JSON.stringify(buildOcdsJson(world), null, 2)}</pre>
			{/if}
		</div>
	</div>
</div>

<style>
	.drawer-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(4, 7, 12, 0.58);
		z-index: 50;
		display: flex;
		justify-content: center;
		align-items: flex-end;
	}
	.drawer {
		width: min(860px, 100%);
		max-height: 68dvh;
		background: #0c121c;
		border: 1px solid rgba(148, 163, 184, 0.22);
		border-bottom: none;
		border-radius: 12px 12px 0 0;
		display: flex;
		flex-direction: column;
	}
	.drawer-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 0.65rem 1rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.15);
	}
	.tabs {
		display: flex;
		gap: 0.35rem;
	}
	.tabs button {
		background: transparent;
		border: 1px solid transparent;
		color: #94a3b8;
		padding: 0.35rem 0.7rem;
		border-radius: 6px;
		font-size: 0.8rem;
		font-weight: 600;
		cursor: pointer;
	}
	.tabs button.active {
		background: rgba(245, 158, 11, 0.14);
		border-color: rgba(245, 158, 11, 0.4);
		color: #fbbf24;
	}
	.close-btn {
		background: transparent;
		border: none;
		color: #94a3b8;
		font-size: 1.3rem;
		cursor: pointer;
	}
	.drawer-body {
		padding: 0.85rem 1rem;
		overflow-y: auto;
	}
	.status-bar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem;
		padding-bottom: 0.65rem;
		margin-bottom: 0.65rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.12);
		font-size: 0.8rem;
	}
	.ok {
		color: #4ade80;
		font-weight: 700;
	}
	.bad {
		color: #f87171;
		font-weight: 700;
	}
	.btn-warn {
		background: rgba(239, 68, 68, 0.15);
		border: 1px solid rgba(239, 68, 68, 0.4);
		color: #fca5a5;
		border-radius: 6px;
		padding: 0.28rem 0.6rem;
		font-size: 0.75rem;
		cursor: pointer;
	}
	.btn-muted {
		background: #162030;
		border: 1px solid rgba(148, 163, 184, 0.25);
		color: #e2e8f0;
		border-radius: 6px;
		padding: 0.28rem 0.6rem;
		font-size: 0.75rem;
		cursor: pointer;
	}
	.log-list {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
	.log-row {
		display: grid;
		grid-template-columns: 52px 1.2fr 92px 1.4fr 88px;
		gap: 0.5rem;
		align-items: center;
		font-size: 0.78rem;
		padding: 0.4rem 0.5rem;
		background: #080d14;
		border-radius: 6px;
	}
	@media (max-width: 640px) {
		.log-row {
			grid-template-columns: 44px 1fr;
		}
		.hash,
		.res {
			display: none;
		}
	}
	.seq {
		color: #64748b;
	}
	.ev-type {
		font-weight: 600;
		color: #f1f5f9;
	}
	.res {
		color: #93c5fd;
	}
	.outcome {
		font-family: var(--mono);
		font-size: 0.72rem;
	}
	.outcome.Allow {
		color: #4ade80;
	}
	.outcome.OnHoldTriggered {
		color: #fbbf24;
	}
	.outcome.Deny,
	.outcome.RequireHumanApproval {
		color: #f87171;
	}
	.hash {
		color: #64748b;
		text-align: right;
	}
	.ocds-pre {
		margin: 0;
		background: #080d14;
		padding: 0.75rem;
		border-radius: 6px;
		font-family: var(--mono);
		font-size: 0.75rem;
		color: #bae6fd;
		overflow-x: auto;
	}
</style>
