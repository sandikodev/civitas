<script lang="ts">
	import { buildOcdsJson } from '$lib/domain/simulation';
	import type { CityWorld } from '$lib/domain/types';
	import WindowFrame from '../WindowFrame.svelte';

	interface Props {
		world: CityWorld;
	}

	let { world }: Props = $props();

	let ocdsJson = $derived(JSON.stringify(buildOcdsJson(world), null, 2));
	let copied = $state(false);
	let copyFailed = $state(false);

	async function copyJson() {
		copied = false;
		copyFailed = false;
		try {
			await navigator.clipboard.writeText(ocdsJson);
			copied = true;
		} catch {
			copyFailed = true;
		}
	}
</script>

<WindowFrame id="ocds" title="OCDS 1.1 Public Exporter" subtitle="Open Contracting Data Standard 1.1">
	<div class="toolbar">
		<span class="note">Public projection only — no internal actors, votes, or audit detail.</span>
		<button type="button" class="btn-primary" onclick={copyJson} disabled={copied}>
			{copied ? 'Copied' : 'Copy'}
		</button>
	</div>
	{#if copied}
		<p class="status ok" role="status">OCDS JSON copied to clipboard.</p>
	{:else if copyFailed}
		<p class="status bad" role="status">Clipboard unavailable — select the JSON below and copy manually.</p>
	{/if}
	<pre class="ocds-pre" aria-label="OCDS 1.1 JSON">{ocdsJson}</pre>
</WindowFrame>

<style>
	.toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.7rem;
		padding-bottom: 0.6rem;
		margin-bottom: 0.6rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.16);
	}
	.note {
		font-size: 0.74rem;
		color: #a8b8cc;
	}
	.btn-primary {
		flex: 0 0 auto;
		font-family: var(--sans);
		font-weight: 700;
		font-size: 0.78rem;
		border: none;
		border-radius: 7px;
		padding: 0.48rem 0.85rem;
		background: #f59e0b;
		color: #090d14;
		cursor: pointer;
	}
	.btn-primary:disabled {
		background: rgba(74, 222, 128, 0.2);
		color: #4ade80;
		cursor: default;
	}
	.status {
		margin: 0 0 0.55rem;
		font-size: 0.74rem;
	}
	.status.ok {
		color: #4ade80;
	}
	.status.bad {
		color: #fbbf24;
	}
	.ocds-pre {
		margin: 0;
		background: #060b12;
		border: 1px solid rgba(148, 163, 184, 0.16);
		border-radius: 8px;
		padding: 0.75rem;
		font-family: var(--mono);
		font-size: 0.72rem;
		line-height: 1.5;
		color: #bae6fd;
		overflow: auto;
		white-space: pre;
	}
</style>
