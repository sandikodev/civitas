<script lang="ts">
	import { verifyAuditChain } from '$lib/domain/audit';
	import { formatIdr } from '$lib/domain/ledger';
	import { actorByRole } from '$lib/domain/catalog';
	import type { CityWorld } from '$lib/domain/types';
	import type { WasmWorldResponse } from '$lib/domain/wasm-bridge';
	import ModalDialog from '../ModalDialog.svelte';
	import { windowManager } from '../windowManager.svelte';
	import type { ModalRequest } from '../windowManager.svelte';

	type SimSpeed = 0 | 1 | 2;

	interface Props {
		world: CityWorld;
		wasmSnapshot?: WasmWorldResponse | null;
		simSpeed?: SimSpeed;
		lookSensitivity?: number;
		reduceMotion?: boolean;
		/**
		 * Parent wrapper around dispatchCityAction — the host invokes it and the
		 * parent dispatches `{ type: 'RESOLVE_DILEMMA', projectId, upholdRule, adjustedQty }`.
		 */
		onResolveDilemma: (projectId: string, upholdRule: boolean, adjustedQty?: number) => void;
		onTamperTest?: () => void;
		onReset?: () => void;
		/** Resume Walk: invoked from the click gesture so the parent can re-lock pointer. */
		onResumeWalk?: () => void;
		onSwitchToIso?: () => void;
		onSimSpeedChange?: (speed: SimSpeed) => void;
		onLookSensitivityChange?: (val: number) => void;
		onReduceMotionChange?: (val: boolean) => void;
		onOpenAudit?: () => void;
		onWebglFallback?: () => void;
	}

	let {
		world,
		wasmSnapshot = null,
		simSpeed = 1,
		lookSensitivity = 1,
		reduceMotion = false,
		onResolveDilemma,
		onTamperTest,
		onReset,
		onResumeWalk,
		onSwitchToIso,
		onSimSpeedChange,
		onLookSensitivityChange,
		onReduceMotionChange,
		onOpenAudit,
		onWebglFallback
	}: Props = $props();

	let modal = $derived<ModalRequest | null>(windowManager.activeModal);

	let courtProject = $derived(
		modal && (modal.kind === 'dispute_court' || modal.kind === 'dilemma_sod')
			? world.projects.find((p) => p.id === modal.projectId)
			: undefined
	);

	// Quantity adjustment inside Dispute Court, seeded from independent verification.
	let adjustedQty = $state(0);
	let syncedFor = '';
	$effect(() => {
		if (!modal || modal.kind !== 'dispute_court') {
			syncedFor = '';
			return;
		}
		const key = modal.projectId;
		if (syncedFor === key) return;
		syncedFor = key;
		const p = world.projects.find((pr) => pr.id === key);
		adjustedQty = p?.dilemma?.verifiedQty ?? p?.verifiedQty ?? p?.orderedQty ?? 0;
	});

	let verifiedMax = $derived(
		courtProject?.dilemma?.verifiedQty ?? courtProject?.verifiedQty ?? courtProject?.orderedQty ?? 0
	);
	let adjustedAmount = $derived.by(() => {
		if (!courtProject || courtProject.orderedQty === 0) return 0;
		const base = courtProject.contractAmountIdr ?? courtProject.estimatedBudgetIdr;
		return Math.round((base * adjustedQty) / courtProject.orderedQty);
	});
	let qtyValid = $derived(adjustedQty > 0 && adjustedQty <= verifiedMax);

	let chainStatus = $derived(verifyAuditChain(world.auditEvents));

	// Street-pause local settings (delegates to parent when wired).
	let localSpeed = $state<SimSpeed>(1);
	let currentSpeed = $derived(onSimSpeedChange ? simSpeed : localSpeed);

	function setSpeed(speed: SimSpeed) {
		if (onSimSpeedChange) onSimSpeedChange(speed);
		else localSpeed = speed;
	}

	function close() {
		windowManager.dismissModal();
	}

	function resolve(projectId: string, upholdRule: boolean, qty?: number) {
		onResolveDilemma(projectId, upholdRule, qty);
		close();
	}

	function titleFor(m: ModalRequest): string {
		switch (m.kind) {
			case 'dispute_court':
				return 'Dispute Court & Payment Confirm';
			case 'dilemma_sod':
				return 'Governance Dilemma & SoD Guard';
			case 'policy_denial':
				return 'Policy Denial Notice';
			case 'tamper_alert':
				return 'Audit Chain Tamper Alert';
			case 'confirm_destructive':
				return 'Destructive City Confirm';
			case 'street_pause':
				return 'Street 3D Pause & Settings';
			case 'webgl_fallback':
				return 'WASM / WebGL2 Recovery';
		}
	}

	function widthFor(m: ModalRequest): number {
		switch (m.kind) {
			case 'dispute_court':
				return 680;
			case 'dilemma_sod':
				return 460;
			case 'policy_denial':
				return 440;
			case 'tamper_alert':
				return 480;
			case 'confirm_destructive':
				return 400;
			case 'street_pause':
				return 420;
			case 'webgl_fallback':
				return 400;
		}
	}

	function confirmDestructive(action: 'tamper' | 'reset') {
		if (action === 'tamper') onTamperTest?.();
		else onReset?.();
		close();
	}
</script>

{#if modal}
	<ModalDialog title={titleFor(modal)} width={widthFor(modal)} onClose={close}>
		{#if modal.kind === 'dispute_court'}
			{#if courtProject}
				{@const p = courtProject}
				<p class="lede">
					Three-way match for <strong>{p.title}</strong> ({p.id}). Release only the independently
					verified quantity; the remainder stays held.
				</p>
				<div class="court-grid">
					<div class="court-col">
						<h3>Contract / PO</h3>
						<p class="mono big">{formatIdr(p.contractAmountIdr ?? p.estimatedBudgetIdr)}</p>
						<p>{p.orderedQty} units ordered</p>
						{#if p.vendorCode}
							<p class="mono dim">Vendor {p.vendorCode}</p>
						{/if}
					</div>
					<div class="court-col">
						<h3>Independent Verification</h3>
						<p class="mono big">{p.verifiedQty ?? '—'} units</p>
						<p>{p.deliveredQty ?? '—'} delivered</p>
						<p class="mono dim">Verifier {p.stageActors.verifier ?? '—'}</p>
					</div>
					<div class="court-col">
						<h3>Vendor Invoice</h3>
						<p class="mono big">{formatIdr(p.invoicedAmountIdr)}</p>
						<p>{p.invoicedQty ?? '—'} units billed</p>
						{#if p.invoicedQty !== null && p.verifiedQty !== null && p.invoicedQty > p.verifiedQty}
							<p class="over">Overbilled by {p.invoicedQty - p.verifiedQty} units</p>
						{/if}
					</div>
				</div>

				<label class="field">
					<span>Adjust to verified units (max {verifiedMax})</span>
					<input
						type="number"
						min="1"
						max={verifiedMax}
						bind:value={adjustedQty}
						aria-label="Adjusted quantity in verified units"
					/>
				</label>
				<p class="adjusted-line mono">
					Adjusted settlement: <strong>{formatIdr(adjustedAmount)}</strong> for {adjustedQty} units
				</p>
				<p class="signoff">
					SoD sign-off: Treasury Approver ({actorByRole('TreasuryApprover').id}) only — upstream
					actors from {p.id} cannot authorize this payout.
				</p>

				<div class="actions">
					<button type="button" class="btn-ghost" onclick={close}>Cancel</button>
					<button type="button" class="btn-muted" onclick={close}>Hold</button>
					<button
						type="button"
						class="btn-primary"
						disabled={!qtyValid}
						onclick={() => resolve(p.id, false, adjustedQty)}
					>
						Confirm Release ({adjustedQty} units)
					</button>
				</div>
			{:else}
				<p>Project {modal.projectId} was not found in the current world.</p>
				<div class="actions">
					<button type="button" class="btn-primary" onclick={close}>Acknowledge</button>
				</div>
			{/if}
		{:else if modal.kind === 'dilemma_sod'}
			{#if courtProject}
				{@const p = courtProject}
				<strong class="headline">{p.dilemma?.headline ?? 'Governance dilemma'}</strong>
				<p>{p.dilemma?.detail ?? `Resolve the separation-of-duties conflict on ${p.title} (${p.id}).`}</p>

				{#if p.dilemma?.kind === 'coi_bid'}
					<p class="signoff">
						Choosing the conflicted vendor is evaluated by PolicyEngine (SelectVendor) and denied
						with an audit event — the COI flag is never silently waived.
					</p>
					<div class="actions">
						<button type="button" class="btn-risk" onclick={() => resolve(p.id, false)}>
							Attempt Bypass -&gt; Deny Audit
						</button>
						<button type="button" class="btn-primary" onclick={() => resolve(p.id, true)}>
							Reject Conflicted Vendor
						</button>
					</div>
				{:else if p.dilemma?.kind === 'ai_override'}
					<p class="signoff">
						Agents cannot execute Class-3 settlement. Attempting auto-pay records a
						RequireHumanApproval audit event instead of releasing funds.
					</p>
					<div class="actions">
						<button type="button" class="btn-risk" onclick={() => resolve(p.id, false)}>
							Attempt Bypass -&gt; Deny Audit
						</button>
						<button type="button" class="btn-primary" onclick={() => resolve(p.id, true)}>
							Require Human Sign-off
						</button>
					</div>
				{:else}
					<div class="actions">
						<button type="button" class="btn-risk" onclick={() => resolve(p.id, false)}>
							Attempt Bypass -&gt; Deny Audit
						</button>
						<button type="button" class="btn-primary" onclick={() => resolve(p.id, true)}>
							Enforce Safeguard
						</button>
					</div>
				{/if}
			{:else}
				<p>Project {modal.projectId} was not found in the current world.</p>
				<div class="actions">
					<button type="button" class="btn-primary" onclick={close}>Acknowledge</button>
				</div>
			{/if}
		{:else if modal.kind === 'policy_denial'}
			<p class="reason-code mono">{modal.reasonCode}</p>
			<p>{modal.detail}</p>
			<p class="signoff">This denial has been recorded in the hash-chained audit log.</p>
			<div class="actions">
				<button type="button" class="btn-primary" onclick={close}>Acknowledge</button>
			</div>
		{:else if modal.kind === 'tamper_alert'}
			<p class="reason-code mono">
				{modal.error ?? chainStatus.error ?? 'Audit chain verification failed'}
			</p>
			<p>
				{#if wasmSnapshot}
					Rust WASM reports {wasmSnapshot.audit_count} events
					({wasmSnapshot.audit_valid ? 'valid' : 'INVALID'}); TypeScript mirror holds
					{world.auditEvents.length} events.
				{:else}
					The TypeScript mirror holds {world.auditEvents.length} events and failed SHA-256
					verification.
				{/if}
				The tamper badge stays armed in the HUD until a verified chain is restored.
			</p>
			<div class="actions">
				<button type="button" class="btn-ghost" onclick={close}>Acknowledge</button>
				<button
					type="button"
					class="btn-primary"
					onclick={() => {
						if (onOpenAudit) onOpenAudit();
						else windowManager.open('audit');
						close();
					}}
				>
					Open Audit Window
				</button>
			</div>
		{:else if modal.kind === 'confirm_destructive'}
			{#if modal.action === 'tamper'}
				<p>
					<strong>Tamper #1</strong> deliberately corrupts the first audit entry so you can watch
					SHA-256 verification fail. This is a demo break only — it never touches ledger balances.
				</p>
			{:else}
				<p>
					<strong>Reset City</strong> discards the current simulated world and rebuilds the seed
					city. This cannot be undone.
				</p>
			{/if}
			<div class="actions">
				<button type="button" class="btn-ghost" onclick={close}>Cancel</button>
				<button type="button" class="btn-danger" onclick={() => confirmDestructive(modal.action)}>
					Confirm
				</button>
			</div>
		{:else if modal.kind === 'street_pause'}
			<p>
				Pointer lock was released. Resuming re-locks the mouse from this click — closing this
				dialog never re-locks on its own. Simulation is paused while this modal is open.
			</p>
			<div class="stack-actions">
				<button
					type="button"
					class="btn-primary"
					onclick={() => {
						onResumeWalk?.();
						close();
					}}
				>
					Resume Walk
				</button>
				<button
					type="button"
					class="btn-secondary"
					onclick={() => {
						onSwitchToIso?.();
						close();
					}}
				>
					Switch to Governor Iso
				</button>
			</div>

			<div class="field-row">
				<span id="sim-speed-label">Sim Speed</span>
				<div class="speed-group" role="group" aria-labelledby="sim-speed-label">
					<button
						type="button"
						class="speed-btn"
						class:active={currentSpeed === 0}
						aria-pressed={currentSpeed === 0}
						onclick={() => setSpeed(0)}
					>
						0
					</button>
					<button
						type="button"
						class="speed-btn"
						class:active={currentSpeed === 1}
						aria-pressed={currentSpeed === 1}
						onclick={() => setSpeed(1)}
					>
						1x
					</button>
					<button
						type="button"
						class="speed-btn"
						class:active={currentSpeed === 2}
						aria-pressed={currentSpeed === 2}
						onclick={() => setSpeed(2)}
					>
						2x
					</button>
				</div>
			</div>

			<label class="field-row">
				<span>Look Sensitivity <span class="mono dim">{lookSensitivity.toFixed(1)}x</span></span>
				<input
					type="range"
					min="0.5"
					max="2"
					step="0.1"
					value={lookSensitivity}
					oninput={(e) => onLookSensitivityChange?.(Number((e.currentTarget as HTMLInputElement).value))}
				/>
			</label>

			<label class="field-row">
				<span>Reduce Motion</span>
				<input
					type="checkbox"
					checked={reduceMotion}
					onchange={(e) => onReduceMotionChange?.((e.currentTarget as HTMLInputElement).checked)}
				/>
			</label>

			<div class="danger-zone">
				<button
					type="button"
					class="btn-danger"
					onclick={() => {
						windowManager.openModal({ kind: 'confirm_destructive', action: 'reset' });
						close();
					}}
				>
					Reset City
				</button>
			</div>
		{:else if modal.kind === 'webgl_fallback'}
			<p class="reason-code mono">{modal.reason}</p>
			<p>
				The 3D renderer could not start. Switch explicitly to the Canvas2D renderer with the
				deterministic TypeScript fallback — the city never degrades silently.
			</p>
			<div class="actions">
				<button
					type="button"
					class="btn-primary"
					onclick={() => {
						onWebglFallback?.();
						close();
					}}
				>
					Use Canvas2D Fallback
				</button>
			</div>
		{/if}
	</ModalDialog>
{/if}

<style>
	.lede {
		margin: 0 0 0.7rem;
		color: #cbd5e1;
	}
	.court-grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.8rem;
		padding: 0.65rem 0;
		border-top: 1px solid rgba(148, 163, 184, 0.22);
		border-bottom: 1px solid rgba(148, 163, 184, 0.22);
		margin-bottom: 0.7rem;
	}
	.court-col h3 {
		margin: 0 0 0.3rem;
		font-size: 0.66rem;
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: #94a3b8;
	}
	.court-col p {
		margin: 0.15rem 0;
		font-size: 0.78rem;
		color: #e2e8f0;
	}
	.court-col .big {
		font-size: 0.92rem;
		font-weight: 700;
		color: #f8fafc;
	}
	.court-col .dim {
		color: #94a3b8;
		font-size: 0.7rem;
	}
	.court-col .over {
		color: #fbbf24;
		font-weight: 700;
	}
	.field {
		display: block;
		font-size: 0.78rem;
		font-weight: 600;
		color: #cbd5e1;
		margin-bottom: 0.45rem;
	}
	.field input[type='number'] {
		width: 150px;
		margin-left: 0.5rem;
		background: #060b12;
		border: 1px solid rgba(148, 163, 184, 0.3);
		border-radius: 7px;
		padding: 0.42rem 0.55rem;
		color: #f8fafc;
		font-family: var(--mono);
		font-size: 0.82rem;
	}
	.adjusted-line {
		margin: 0.2rem 0;
		font-size: 0.8rem;
		color: #cbd5e1;
	}
	.adjusted-line strong {
		color: #4ade80;
	}
	.signoff {
		font-size: 0.76rem;
		color: #a8b8cc;
		margin: 0.45rem 0 0.8rem;
	}
	.headline {
		color: #fbbf24;
		font-size: 0.9rem;
	}
	.reason-code {
		margin: 0 0 0.55rem;
		padding: 0.5rem 0.65rem;
		border: 1px solid rgba(248, 113, 113, 0.4);
		border-radius: 8px;
		background: rgba(239, 68, 68, 0.08);
		color: #fca5a5;
		font-size: 0.78rem;
		word-break: break-word;
	}
	.actions {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
		justify-content: flex-end;
		margin-top: 0.7rem;
	}
	.stack-actions {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		margin: 0.7rem 0 0.2rem;
	}
	.field-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.8rem;
		padding: 0.5rem 0;
		border-bottom: 1px solid rgba(148, 163, 184, 0.14);
		font-size: 0.8rem;
		font-weight: 600;
		color: #e2e8f0;
	}
	.field-row .dim {
		color: #94a3b8;
		font-weight: 400;
	}
	.speed-group {
		display: flex;
		gap: 0.3rem;
	}
	.speed-btn {
		min-width: 44px;
		min-height: 36px;
	}
	.field-row input[type='range'] {
		width: 150px;
		accent-color: #f59e0b;
	}
	.field-row input[type='checkbox'] {
		width: 20px;
		height: 20px;
		accent-color: #f59e0b;
	}
	.danger-zone {
		display: flex;
		justify-content: flex-start;
		margin-top: 0.85rem;
	}
	button {
		font-family: var(--sans);
		font-weight: 700;
		font-size: 0.8rem;
		border-radius: 7px;
		padding: 0.52rem 0.85rem;
		cursor: pointer;
	}
	.btn-primary {
		border: none;
		background: #f59e0b;
		color: #090d14;
	}
	.btn-primary:disabled {
		background: #1e293b;
		color: #64748b;
		cursor: not-allowed;
	}
	.btn-secondary {
		border: 1px solid rgba(56, 189, 248, 0.6);
		background: rgba(56, 189, 248, 0.12);
		color: #bae6fd;
	}
	.btn-ghost {
		border: 1px solid rgba(148, 163, 184, 0.35);
		background: transparent;
		color: #cbd5e1;
	}
	.btn-muted {
		border: 1px solid rgba(148, 163, 184, 0.35);
		background: #162030;
		color: #e2e8f0;
	}
	.btn-danger {
		border: 1px solid rgba(248, 113, 113, 0.55);
		background: rgba(239, 68, 68, 0.16);
		color: #fca5a5;
	}
	.btn-risk {
		border: 1px solid rgba(248, 113, 113, 0.55);
		background: rgba(239, 68, 68, 0.12);
		color: #fca5a5;
	}
	.speed-btn {
		border: 1px solid rgba(148, 163, 184, 0.35);
		background: #162030;
		color: #cbd5e1;
	}
	.speed-btn.active {
		background: #f59e0b;
		border-color: #f59e0b;
		color: #090d14;
	}
	@media (max-width: 640px) {
		.court-grid {
			grid-template-columns: 1fr;
		}
		.actions {
			flex-direction: column-reverse;
		}
		.actions button,
		.stack-actions button {
			width: 100%;
			min-height: 44px;
		}
		.field input[type='number'] {
			display: block;
			margin: 0.35rem 0 0;
			width: 100%;
			min-height: 44px;
		}
	}
</style>
