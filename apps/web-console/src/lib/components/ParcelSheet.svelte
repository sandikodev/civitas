<script lang="ts">
	import { formatIdr } from '$lib/domain/ledger';
	import type {
		BlueprintKind,
		CityWorld,
		CivicProject,
		MapLens
	} from '$lib/domain/types';
	import { BLUEPRINT_CATALOG } from '$lib/domain/world';

	interface Props {
		world: CityWorld;
		lens: MapLens;
		selected: { gx: number; gy: number };
		activeBlueprint: BlueprintKind;
		onClose: () => void;
		onBuild: (gx: number, gy: number) => void;
		onAdvance: (projectId: string) => void;
		onCastVote: (projectId: string) => void;
		onResolveHold: (projectId: string, qty: number, amount: number) => void;
		onProbe: (projectId: string, kind: 'self_approve' | 'coi_vendor' | 'fake_invoice' | 'ai_autopay') => void;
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
		onResolveHold,
		onProbe,
		onDropPin
	}: Props = $props();

	let project = $derived<CivicProject | undefined>(
		world.projects.find((p) => p.gridX === selected.gx && p.gridY === selected.gy)
	);
	let terrain = $derived(world.terrain[selected.gy][selected.gx]);
	let pin = $derived(world.publicPins.find((p) => p.gridX === selected.gx && p.gridY === selected.gy));

	let holdQty = $state(48);
	let holdAmt = $state(232_000_000);
	let pinNote = $state('');
	let showProbes = $state(false);

	$effect(() => {
		if (project?.verifiedQty) {
			holdQty = project.verifiedQty;
			holdAmt = Math.round(((project.contractAmountIdr ?? project.estimatedBudgetIdr) * project.verifiedQty) / project.orderedQty);
		}
	});

	const PIPELINE_STEPS = ['Plan', 'Fund', 'Contract', 'Verify', 'Paid'];
	function stageIndex(state: CivicProject['state']): number {
		if (state === 'Proposed' || state === 'UnderReview') return 0;
		if (state === 'Approved' || state === 'Funded') return 1;
		if (state === 'Procurement' || state === 'Contracted' || state === 'InProgress') return 2;
		if (state === 'Verification' || state === 'OnHold' || state === 'InvoiceMatched') return 3;
		return 4;
	}

	function nextButtonLabel(state: CivicProject['state']): string {
		switch (state) {
			case 'Proposed':
			case 'UnderReview':
				return 'Finalize Budget Review';
			case 'Approved':
				return 'Reserve Treasury Funds';
			case 'Funded':
				return 'Select Verified Vendor';
			case 'Procurement':
				return 'Sign Contract';
			case 'Contracted':
				return 'Record Field Delivery';
			case 'InProgress':
				return 'Run Independent Verification';
			case 'Verification':
				return 'Submit 3-Way Match Invoice';
			case 'InvoiceMatched':
			case 'PaymentAuthorized':
				return 'Authorize & Settle Payment';
			default:
				return 'Settled';
		}
	}
</script>

<aside class="inspector" aria-label="Parcel inspector">
	<div class="insp-head">
		<div>
			<div class="coord">PARCEL ({selected.gx}, {selected.gy}) &middot; {terrain.toUpperCase()}</div>
			<h2>{project ? project.title : 'Open District Parcel'}</h2>
		</div>
		<button class="close-btn" onclick={onClose} aria-label="Close inspector">&times;</button>
	</div>

	{#if project}
		<div class="stepper">
			{#each PIPELINE_STEPS as step, idx}
				<div class="step" class:done={stageIndex(project.state) > idx} class:curr={stageIndex(project.state) === idx}>
					<span class="dot"></span>
					<span>{step}</span>
				</div>
			{/each}
		</div>

		<div class="kv-rows">
			<div><span>State</span><strong>{project.state}</strong></div>
			<div><span>Estimate</span><strong class="mono">{formatIdr(project.estimatedBudgetIdr)}</strong></div>
			{#if project.contractAmountIdr}
				<div><span>Contract</span><strong class="mono">{formatIdr(project.contractAmountIdr)}</strong></div>
			{/if}
			{#if project.settledAmountIdr}
				<div><span>Settled</span><strong class="mono">{formatIdr(project.settledAmountIdr)}</strong></div>
			{/if}
			{#if lens !== 'public' && project.vendorCode}
				<div><span>Contractor</span><strong class="mono">{project.vendorCode}</strong></div>
			{/if}
		</div>

		{#if lens === 'public'}
			<p class="hint">
				Public View hides internal actor IDs and COI records while exposing full fiscal numbers.
			</p>
		{:else if project.state === 'OnHold' && project.reviewCase}
			<div class="alert-hold">
				<strong>3-Way Match Halted Payout</strong>
				<p>{project.reviewCase.summary}</p>
				<div class="hold-inputs">
					<label>
						<span>Accepted Qty (max {project.verifiedQty})</span>
						<input type="number" bind:value={holdQty} />
					</label>
					<label>
						<span>Adjusted IDR</span>
						<input type="number" bind:value={holdAmt} />
					</label>
				</div>
				<button class="act-primary" onclick={() => onResolveHold(project!.id, holdQty, holdAmt)}>
					Release Adjusted Invoice
				</button>
			</div>
		{:else if project.state !== 'Completed'}
			{#if (project.state === 'Proposed' || project.state === 'UnderReview') && project.deliberationMode === 'MultiSigQuorum'}
				<div class="quorum-row">
					<span>Quorum: {project.votes.length}/{project.requiredApprovals} human votes</span>
					<button class="act-secondary" onclick={() => onCastVote(project!.id)}>Cast Quorum Vote</button>
				</div>
			{/if}
			<button class="act-primary" onclick={() => onAdvance(project!.id)}>
				{nextButtonLabel(project.state)}
			</button>
		{/if}

		{#if lens !== 'public'}
			<div class="probe-wrap">
				<button class="probe-toggle" onclick={() => (showProbes = !showProbes)}>
					{showProbes ? 'Hide Guardrail Probes' : 'Probe Governance Guardrails'}
				</button>
				{#if showProbes}
					<div class="probe-grid">
						<button onclick={() => onProbe(project!.id, 'self_approve')}>Self-Approve (SoD)</button>
						<button onclick={() => onProbe(project!.id, 'coi_vendor')}>COI Vendor</button>
						<button onclick={() => onProbe(project!.id, 'ai_autopay')}>AI Auto-Pay</button>
						<button onclick={() => onProbe(project!.id, 'fake_invoice')}>Inflated Invoice</button>
					</div>
				{/if}
			</div>
		{/if}
	{:else}
		{#if pin}
			<div class="pin-box">
				<div class="coord">CITIZEN FIELD REPORT</div>
				<p style="margin:0.25rem 0 0;">{pin.note}</p>
			</div>
		{/if}

		{#if lens === 'public'}
			<div class="pin-form">
				<input bind:value={pinNote} placeholder="Report drainage/road issue here (0 PII)..." />
				<button
					class="act-primary"
					onclick={() => {
						onDropPin(selected.gx, selected.gy, pinNote);
						pinNote = '';
					}}
				>
					Drop Public Need Pin
				</button>
			</div>
		{:else if terrain === 'grass' || terrain === 'park'}
			<div class="build-confirm">
				<p class="hint">
					Blueprint: <strong>{BLUEPRINT_CATALOG[activeBlueprint].label}</strong>
					({formatIdr(BLUEPRINT_CATALOG[activeBlueprint].costIdr)})
				</p>
				<button class="act-primary" onclick={() => onBuild(selected.gx, selected.gy)}>
					Propose Construction Here
				</button>
			</div>
		{:else}
			<p class="hint">Infrastructure right-of-way ({terrain}). Select open grass parcels to construct new projects.</p>
		{/if}
	{/if}
</aside>

<style>
	.inspector {
		position: fixed;
		right: 1rem;
		bottom: 4.5rem;
		width: 340px;
		max-height: calc(100dvh - 8.5rem);
		overflow-y: auto;
		background: rgba(12, 18, 28, 0.94);
		backdrop-filter: blur(12px);
		border: 1px solid rgba(148, 163, 184, 0.22);
		border-radius: 10px;
		padding: 0.95rem 1rem;
		z-index: 30;
		box-shadow: 0 18px 40px rgba(0, 0, 0, 0.55);
	}
	@media (max-width: 767px) {
		.inspector {
			left: 0.5rem;
			right: 0.5rem;
			width: auto;
			bottom: 4.25rem;
			max-height: 46dvh;
		}
	}
	.insp-head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 0.5rem;
		margin-bottom: 0.75rem;
	}
	.coord {
		font-family: var(--mono);
		font-size: 0.7rem;
		color: #94a3b8;
		letter-spacing: 0.05em;
	}
	h2 {
		margin: 0.15rem 0 0;
		font-size: 1.05rem;
		font-weight: 700;
		color: #f8fafc;
	}
	.close-btn {
		background: transparent;
		border: 1px solid rgba(148, 163, 184, 0.25);
		color: #cbd5e1;
		width: 28px;
		height: 28px;
		border-radius: 6px;
		cursor: pointer;
		font-size: 1.1rem;
		line-height: 1;
	}
	.stepper {
		display: flex;
		justify-content: space-between;
		gap: 0.25rem;
		margin-bottom: 0.8rem;
		padding-bottom: 0.65rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.15);
	}
	.step {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.2rem;
		font-size: 0.68rem;
		color: #64748b;
	}
	.step .dot {
		width: 8px;
		height: 8px;
		border-radius: 999px;
		background: #334155;
	}
	.step.done {
		color: #86efac;
	}
	.step.done .dot {
		background: #22c55e;
	}
	.step.curr {
		color: #fcd34d;
		font-weight: 600;
	}
	.step.curr .dot {
		background: #f59e0b;
		box-shadow: 0 0 8px #f59e0b;
	}
	.kv-rows {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		font-size: 0.82rem;
		margin-bottom: 0.85rem;
	}
	.kv-rows > div {
		display: flex;
		justify-content: space-between;
	}
	.kv-rows span {
		color: #94a3b8;
	}
	.kv-rows strong {
		color: #f1f5f9;
	}
	.act-primary {
		width: 100%;
		padding: 0.58rem 0.85rem;
		border-radius: 7px;
		border: none;
		background: #f59e0b;
		color: #090d14;
		font-weight: 700;
		font-size: 0.85rem;
		cursor: pointer;
	}
	.act-primary:hover {
		background: #fbbf24;
	}
	.act-secondary {
		padding: 0.4rem 0.65rem;
		border-radius: 6px;
		border: 1px solid #38bdf8;
		background: rgba(56, 189, 248, 0.12);
		color: #bae6fd;
		font-size: 0.78rem;
		font-weight: 600;
		cursor: pointer;
	}
	.quorum-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 0.78rem;
		color: #bae6fd;
		margin-bottom: 0.5rem;
	}
	.alert-hold {
		background: rgba(245, 158, 11, 0.08);
		border: 1px solid rgba(245, 158, 11, 0.4);
		border-radius: 8px;
		padding: 0.65rem;
		font-size: 0.8rem;
	}
	.alert-hold p {
		margin: 0.3rem 0 0.6rem;
		color: #fde68a;
	}
	.hold-inputs {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
		margin-bottom: 0.6rem;
	}
	.hold-inputs span {
		display: block;
		font-size: 0.68rem;
		color: #cbd5e1;
		margin-bottom: 0.2rem;
	}
	input {
		width: 100%;
		background: #080d14;
		border: 1px solid rgba(148, 163, 184, 0.25);
		color: #f8fafc;
		border-radius: 6px;
		padding: 0.4rem 0.5rem;
		font-size: 0.8rem;
	}
	.probe-wrap {
		margin-top: 0.75rem;
		padding-top: 0.65rem;
		border-top: 1px solid rgba(148, 163, 184, 0.14);
	}
	.probe-toggle {
		width: 100%;
		background: transparent;
		border: 1px solid rgba(148, 163, 184, 0.2);
		color: #94a3b8;
		border-radius: 6px;
		padding: 0.38rem;
		font-size: 0.75rem;
		cursor: pointer;
	}
	.probe-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.4rem;
		margin-top: 0.5rem;
	}
	.probe-grid button {
		background: rgba(239, 68, 68, 0.12);
		border: 1px solid rgba(239, 68, 68, 0.35);
		color: #fca5a5;
		border-radius: 6px;
		padding: 0.38rem;
		font-size: 0.73rem;
		cursor: pointer;
	}
	.hint {
		font-size: 0.8rem;
		color: #94a3b8;
		margin: 0.25rem 0 0.65rem;
	}
	.pin-box {
		background: rgba(56, 189, 248, 0.08);
		border: 1px solid rgba(56, 189, 248, 0.3);
		border-radius: 7px;
		padding: 0.6rem;
		margin-bottom: 0.65rem;
		font-size: 0.82rem;
	}
	.pin-form {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
</style>
