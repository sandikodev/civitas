<script lang="ts">
	import { verifyAuditChain } from '$lib/domain/audit';
	import type { CityWorld } from '$lib/domain/types';
	import type { WasmWorldResponse } from '$lib/domain/wasm-bridge';
	import WindowFrame from '../WindowFrame.svelte';
	import { windowManager } from '../windowManager.svelte';

	interface Props {
		world: CityWorld;
		wasmSnapshot?: WasmWorldResponse | null;
	}

	let { world, wasmSnapshot = null }: Props = $props();

	let chainStatus = $derived(verifyAuditChain(world.auditEvents));
	let tail = $derived([...world.auditEvents].reverse().slice(0, 40));
</script>

<WindowFrame
	id="audit"
	title="Audit Chain Inspector"
	subtitle={`SHA-256 chain · ${world.auditEvents.length} TS events`}
>
	<div class="status-line">
		<span class:ok={chainStatus.valid} class:bad={!chainStatus.valid}>
			{chainStatus.valid ? 'SHA-256 Chain Intact' : chainStatus.error ?? 'SHA-256 Chain Broken'}
		</span>
		<span class="mono counts">
			TypeScript mirror ({world.auditEvents.length} events)
			{#if wasmSnapshot}
				· <strong class="wasm-count">Rust WASM ({wasmSnapshot.audit_count} events)</strong>
				{wasmSnapshot.audit_valid ? '· valid' : '· INVALID'}
			{:else}
				· <strong class="wasm-count">Rust WASM: not loaded</strong> — TS deterministic fallback
			{/if}
		</span>
	</div>

	<div class="guarded-actions">
		<button
			type="button"
			class="btn-warn"
			onclick={() => windowManager.openModal({ kind: 'confirm_destructive', action: 'tamper' })}
		>
			Tamper #1
		</button>
		<button
			type="button"
			class="btn-muted"
			onclick={() => windowManager.openModal({ kind: 'confirm_destructive', action: 'reset' })}
		>
			Reset City
		</button>
	</div>
	<p class="note">Destructive demo actions are guarded by a confirm modal — never instant.</p>

	{#if tail.length === 0}
		<p class="note">No audit events yet.</p>
	{:else}
		<div class="log-list" aria-label="Audit event tail, newest first">
			{#each tail as ev (ev.seqNo)}
				<div class="log-row">
					<div class="log-head">
						<span class="mono seq">#{ev.seqNo}</span>
						<span class="ev-type">{ev.eventType}</span>
						<span class="mono hash">{ev.eventHash.slice(0, 12)}</span>
					</div>
					<div class="log-detail">
						<span class="mono res">{ev.resourceId}</span>
						<span class="outcome outcome-{ev.outcome}">{ev.reasonCode}</span>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</WindowFrame>

<style>
	.status-line {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		padding-bottom: 0.6rem;
		margin-bottom: 0.6rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.14);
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
	.counts {
		color: #a8b8cc;
		font-size: 0.72rem;
	}
	.wasm-count {
		color: #7dd3fc;
	}
	.guarded-actions {
		display: flex;
		gap: 0.45rem;
		flex-wrap: wrap;
	}
	.note {
		margin: 0.4rem 0 0.6rem;
		font-size: 0.72rem;
		color: #94a3b8;
	}
	button {
		font-family: var(--sans);
		font-weight: 700;
		font-size: 0.76rem;
		border-radius: 7px;
		padding: 0.42rem 0.75rem;
		cursor: pointer;
	}
	.btn-warn {
		background: rgba(239, 68, 68, 0.14);
		border: 1px solid rgba(239, 68, 68, 0.45);
		color: #fca5a5;
	}
	.btn-muted {
		background: #162030;
		border: 1px solid rgba(148, 163, 184, 0.3);
		color: #e2e8f0;
	}
	.log-list {
		display: flex;
		flex-direction: column;
	}
	.log-row {
		padding: 0.4rem 0;
		border-bottom: 1px solid rgba(148, 163, 184, 0.1);
		font-size: 0.74rem;
	}
	/* Head and detail are flex lines, so long event/reason tokens wrap instead of truncating. */
	.log-head,
	.log-detail {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		min-width: 0;
	}
	.log-detail {
		margin-top: 0.12rem;
	}
	.seq {
		flex: 0 0 auto;
		color: #8ea2ba;
	}
	.ev-type {
		flex: 1 1 auto;
		min-width: 0;
		font-weight: 600;
		color: #f1f5f9;
		overflow-wrap: anywhere;
	}
	.res {
		flex: 0 1 auto;
		min-width: 0;
		color: #93c5fd;
		overflow-wrap: anywhere;
	}
	.outcome {
		flex: 0 1 auto;
		min-width: 0;
		margin-left: auto;
		font-family: var(--mono);
		font-size: 0.68rem;
		line-height: 1.3;
		text-align: right;
		overflow-wrap: anywhere;
	}
	.outcome-Allow {
		color: #4ade80;
	}
	.outcome-OnHoldTriggered {
		color: #fbbf24;
	}
	.outcome-Deny,
	.outcome-RequireHumanApproval {
		color: #f87171;
	}
	.hash {
		flex: 0 0 auto;
		color: #8ea2ba;
		text-align: right;
	}
	@media (max-width: 560px) {
		.hash {
			display: none;
		}
	}
</style>
