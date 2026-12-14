<script lang="ts">
	import type { CityWorld } from '$lib/domain/types';
	import WindowFrame from '../WindowFrame.svelte';

	interface Props {
		world: CityWorld;
		selected: { gx: number; gy: number } | null;
		onDropPin: (gx: number, gy: number, note: string) => void;
	}

	let { world, selected, onDropPin }: Props = $props();

	let note = $state('');
	let submitted = $state(false);

	let tilePins = $derived(
		selected
			? world.publicPins.filter((p) => p.gridX === selected!.gx && p.gridY === selected!.gy)
			: []
	);
	let canSubmit = $derived(selected !== null && note.trim().length > 0);

	function submit() {
		if (!selected || !canSubmit) return;
		onDropPin(selected.gx, selected.gy, note.trim());
		note = '';
		submitted = true;
	}
</script>

<WindowFrame
	id="pin"
	title="Community Pin Composer"
	subtitle={selected ? `Parcel (${selected.gx}, ${selected.gy})` : 'Select a parcel first'}
>
	<p class="zero-pii">
		Zero-PII resident report. Describe the infrastructure need only — no names, phone numbers,
		addresses, or identifying detail.
	</p>

	{#if !selected}
		<p class="muted">Select a parcel on the map, then reopen this composer to pin a need there.</p>
	{:else}
		<label class="field">
			<span>Need on parcel ({selected.gx}, {selected.gy})</span>
			<textarea
				bind:value={note}
				rows="3"
				maxlength="280"
				placeholder="e.g. Streetlight out near the canal bend…"
				oninput={() => (submitted = false)}
			></textarea>
		</label>

		{#if submitted}
			<p class="status ok" role="status">Pin recorded (0 PII). Thank you.</p>
		{/if}

		<button type="button" class="btn-primary" disabled={!canSubmit} onclick={submit}>
			Pin Need
		</button>

		{#if tilePins.length > 0}
			<div class="section-label">Pins on this parcel</div>
			{#each tilePins as pin (pin.id)}
				<p class="existing-pin">“{pin.note}” <span class="mono">{pin.createdAt}</span></p>
			{/each}
		{/if}
	{/if}
</WindowFrame>

<style>
	.zero-pii {
		margin: 0 0 0.65rem;
		font-size: 0.78rem;
		color: #a8b8cc;
	}
	.muted {
		margin: 0;
		font-size: 0.78rem;
		color: #a8b8cc;
	}
	.field {
		display: block;
		margin-bottom: 0.6rem;
		font-size: 0.76rem;
		font-weight: 600;
		color: #cbd5e1;
	}
	.field textarea {
		width: 100%;
		margin-top: 0.3rem;
		background: #060b12;
		border: 1px solid rgba(148, 163, 184, 0.28);
		border-radius: 7px;
		padding: 0.5rem 0.6rem;
		color: #f8fafc;
		font-family: var(--sans);
		font-size: 0.8rem;
		line-height: 1.45;
		resize: vertical;
	}
	.field textarea:focus-visible {
		outline: 2px solid #38bdf8;
		outline-offset: 1px;
	}
	.status.ok {
		margin: 0 0 0.55rem;
		font-size: 0.76rem;
		color: #4ade80;
	}
	.btn-primary {
		width: 100%;
		font-family: var(--sans);
		font-weight: 700;
		font-size: 0.8rem;
		border: none;
		border-radius: 7px;
		padding: 0.55rem 0.8rem;
		background: #f59e0b;
		color: #090d14;
		cursor: pointer;
	}
	.btn-primary:disabled {
		background: #1e293b;
		color: #64748b;
		cursor: not-allowed;
	}
	.section-label {
		font-size: 0.68rem;
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: #94a3b8;
		margin: 0.75rem 0 0.3rem;
	}
	.existing-pin {
		margin: 0 0 0.4rem;
		padding: 0.45rem 0;
		border-bottom: 1px solid rgba(148, 163, 184, 0.14);
		font-size: 0.78rem;
		color: #e2e8f0;
	}
	.existing-pin span {
		color: #94a3b8;
		font-size: 0.68rem;
		white-space: nowrap;
	}
</style>
