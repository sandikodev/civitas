<script lang="ts">
	import { onMount } from 'svelte';
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		subtitle?: string;
		/** Panel width in px (clamped to the viewport). Blocking modals sit at z-index 900. */
		width?: number;
		/** Esc / scrim / close affordance. */
		onClose?: () => void;
		/** Alias for onClose, kept for hosts that think in Esc terms. */
		onEscape?: () => void;
		children: Snippet;
	}

	let { title, subtitle, width = 480, onClose, onEscape, children }: Props = $props();

	let dialogEl = $state<HTMLDivElement | null>(null);
	const requestClose = () => (onEscape ?? onClose)?.();

	function focusables(): HTMLElement[] {
		if (!dialogEl) return [];
		return [...dialogEl.querySelectorAll<HTMLElement>(
			'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
		)];
	}

	onMount(() => {
		// Move focus into the trap; the panel itself is the fallback target.
		const targets = focusables();
		(targets[0] ?? dialogEl)?.focus();
	});

	function onKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			requestClose();
			return;
		}
		if (e.key !== 'Tab') return;
		const targets = focusables();
		if (targets.length === 0) {
			e.preventDefault();
			dialogEl?.focus();
			return;
		}
		const first = targets[0];
		const last = targets[targets.length - 1];
		if (e.shiftKey && document.activeElement === first) {
			e.preventDefault();
			last.focus();
		} else if (!e.shiftKey && document.activeElement === last) {
			e.preventDefault();
			first.focus();
		}
	}
</script>

<div class="scrim">
	<button type="button" class="backdrop" aria-label="Dismiss dialog" onclick={requestClose}></button>
	<div
		bind:this={dialogEl}
		class="modal-panel"
		role="dialog"
		aria-modal="true"
		aria-label={title}
		tabindex="-1"
		style="width:min({width}px, calc(100vw - 1.5rem));"
		onkeydown={onKeydown}
	>
		<div class="modal-head">
			<div class="modal-titles">
				<h2>{title}</h2>
				{#if subtitle}
					<p>{subtitle}</p>
				{/if}
			</div>
			{#if onClose || onEscape}
				<button type="button" class="close-btn" aria-label="Close dialog" onclick={requestClose}>
					&times;
				</button>
			{/if}
		</div>
		<div class="modal-body">
			{@render children()}
		</div>
	</div>
</div>

<style>
	.scrim {
		position: fixed;
		inset: 0;
		z-index: 900;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0.75rem;
		background: rgba(3, 6, 11, 0.66);
		backdrop-filter: blur(3px);
		font-family: var(--sans);
	}
	.backdrop {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		padding: 0;
		background: transparent;
		border: none;
		cursor: pointer;
	}
	.modal-panel {
		position: relative;
	}
	.modal-panel {
		max-height: calc(100dvh - 1.5rem);
		display: flex;
		flex-direction: column;
		background: #0c121b;
		border: 1px solid rgba(148, 163, 184, 0.22);
		border-radius: 12px;
		box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
		color: #f1f5f9;
		outline: none;
		overflow: hidden;
	}
	.modal-head {
		flex: 0 0 auto;
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.8rem 1rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.22);
		background: #0e1622;
	}
	.modal-titles {
		min-width: 0;
	}
	.modal-titles h2 {
		margin: 0;
		font-size: 0.98rem;
		font-weight: 700;
		color: #f8fafc;
	}
	.modal-titles p {
		margin: 0.18rem 0 0;
		font-size: 0.74rem;
		color: #a8b8cc;
	}
	.close-btn {
		flex: 0 0 auto;
		width: 32px;
		height: 32px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		background: transparent;
		border: 1px solid transparent;
		border-radius: 7px;
		color: #cbd5e1;
		font-size: 1.15rem;
		line-height: 1;
		cursor: pointer;
	}
	.close-btn:hover {
		background: rgba(148, 163, 184, 0.16);
		color: #ffffff;
	}
	.modal-body {
		overflow-y: auto;
		padding: 0.9rem 1rem 1rem;
		font-size: 0.83rem;
		line-height: 1.5;
		color: #e2e8f0;
	}
	@media (max-width: 767px) {
		.scrim {
			align-items: flex-end;
			padding: 0;
		}
		.modal-panel {
			width: 100% !important;
			max-height: 92dvh;
			border-radius: 14px 14px 0 0;
			border-bottom: none;
		}
		.close-btn {
			width: 44px;
			height: 44px;
		}
	}
</style>
