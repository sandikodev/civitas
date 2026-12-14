<script lang="ts">
	import { onMount } from 'svelte';
	import type { Snippet } from 'svelte';
	import { windowManager } from './windowManager.svelte';
	import type { SheetStop, WindowId } from './windowManager.svelte';

	interface Props {
		id: WindowId;
		title: string;
		subtitle?: string;
		children: Snippet;
	}

	let { id, title, subtitle, children }: Props = $props();

	/** Mobile 3-stop bottom-sheet heights (spec §3): peek / half / full. */
	const SHEET_HEIGHT_CSS: Record<SheetStop, string> = {
		peek: '28dvh',
		half: '50dvh',
		full: '88dvh'
	};

	let win = $derived(windowManager.win(id));
	let layout = $derived(windowManager.layout(id));
	let bp = $derived(windowManager.bp);
	let isMobile = $derived(bp === 'mobile');
	let isDesktop = $derived(bp === 'desktop');

	let frameStyle = $derived.by(() => {
		const z = `z-index:${windowManager.zIndex(id)};`;
		if (isMobile) {
			const h = win.collapsed ? '44px' : SHEET_HEIGHT_CSS[win.sheet];
			return `left:0;right:0;bottom:0;top:auto;width:100%;height:${h};${z}`;
		}
		return `left:${layout.x}px;top:${layout.y}px;width:${layout.w}px;height:${layout.h}px;${z}`;
	});

	// Keep the manager's viewport (and therefore breakpoint/layout) in sync.
	onMount(() => {
		const sync = () => windowManager.setViewport(window.innerWidth, window.innerHeight);
		sync();
		window.addEventListener('resize', sync);
		return () => window.removeEventListener('resize', sync);
	});

	// --- Desktop title-bar drag (strictly the 32px title bar; body never drags) ---
	let dragging = false;
	let dragOffsetX = 0;
	let dragOffsetY = 0;
	// --- Mobile sheet swipe ---
	let sheetStartY: number | null = null;
	let sheetSwipedAt = 0;
	// --- Desktop resize handle ---
	let resizing = false;
	let resizeStartX = 0;
	let resizeStartY = 0;
	let resizeStartW = 0;
	let resizeStartH = 0;

	function onTitlePointerDown(e: PointerEvent) {
		windowManager.focus(id);
		if (e.button !== 0 && e.pointerType === 'mouse') return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		if (isMobile) {
			sheetStartY = e.clientY;
			return;
		}
		if (!isDesktop) return;
		const w = windowManager.win(id);
		dragging = true;
		dragOffsetX = e.clientX - w.x;
		dragOffsetY = e.clientY - w.y;
	}

	function onTitlePointerMove(e: PointerEvent) {
		if (isMobile) {
			if (sheetStartY === null) return;
			const dy = e.clientY - sheetStartY;
			if (dy <= -42) {
				windowManager.stepSheet(id, 1);
				sheetStartY = e.clientY;
				sheetSwipedAt = Date.now();
			} else if (dy >= 42) {
				windowManager.stepSheet(id, -1);
				sheetStartY = e.clientY;
				sheetSwipedAt = Date.now();
			}
			return;
		}
		if (!dragging || !isDesktop) return;
		windowManager.dragTo(id, e.clientX - dragOffsetX, e.clientY - dragOffsetY);
	}

	function onTitlePointerUp(e: PointerEvent) {
		if (isMobile) {
			if (sheetStartY !== null && Math.abs(e.clientY - sheetStartY) > 42) {
				windowManager.stepSheet(id, e.clientY < sheetStartY ? 1 : -1);
				sheetSwipedAt = Date.now();
			}
			sheetStartY = null;
		}
		if (dragging) {
			dragging = false;
			windowManager.endInteraction();
		}
	}

	function onSheetHandleClick() {
		// A swipe already stepped the sheet on pointer-up; don't double-step on click.
		if (Date.now() - sheetSwipedAt < 350) return;
		windowManager.stepSheet(id, win.sheet === 'full' ? -1 : 1);
	}

	function onResizePointerDown(e: PointerEvent) {
		if (!isDesktop || (e.button !== 0 && e.pointerType === 'mouse')) return;
		e.stopPropagation();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		const w = windowManager.win(id);
		resizing = true;
		resizeStartX = e.clientX;
		resizeStartY = e.clientY;
		resizeStartW = w.w;
		resizeStartH = w.h;
	}

	function onResizePointerMove(e: PointerEvent) {
		if (!resizing) return;
		windowManager.resizeTo(
			id,
			resizeStartW + (e.clientX - resizeStartX),
			resizeStartH + (e.clientY - resizeStartY)
		);
	}

	function onResizePointerUp() {
		if (!resizing) return;
		resizing = false;
		windowManager.endInteraction();
	}
</script>

{#if win.open}
	<div
		class="window-frame"
		class:mobile={isMobile}
		class:collapsed={win.collapsed}
		class:pinned={win.pinned}
		role="dialog"
		aria-modal="false"
		aria-label={title}
		tabindex="-1"
		style={frameStyle}
		onpointerdown={() => windowManager.focus(id)}
	>
		{#if isMobile}
			<button
				type="button"
				class="sheet-handle"
				aria-label="Resize sheet: peek, half, full"
				title="Swipe or tap to resize"
				onclick={onSheetHandleClick}
			>
				<span class="sheet-pill" aria-hidden="true"></span>
			</button>
		{/if}

		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="titlebar"
			onpointerdown={onTitlePointerDown}
			onpointermove={onTitlePointerMove}
			onpointerup={onTitlePointerUp}
			onpointercancel={onTitlePointerUp}
			ondblclick={() => windowManager.toggleCollapse(id)}
			title="Drag to move"
		>
			<div class="title-text">
				<span class="title">{title}</span>
				{#if subtitle}
					<span class="subtitle">{subtitle}</span>
				{/if}
			</div>
			<div class="titlebar-actions">
				<button
					type="button"
					class="tb-btn"
					aria-label={win.collapsed ? 'Expand window' : 'Collapse window'}
					aria-expanded={!win.collapsed}
					title="Collapse"
					onpointerdown={(e) => e.stopPropagation()}
					onclick={(e) => {
						e.stopPropagation();
						windowManager.toggleCollapse(id);
					}}
				>
					{win.collapsed ? '▸' : '▾'}
				</button>
				<button
					type="button"
					class="tb-btn"
					class:active={win.pinned}
					aria-label={win.pinned ? 'Unpin window' : 'Pin window'}
					aria-pressed={win.pinned}
					title="Pin"
					onpointerdown={(e) => e.stopPropagation()}
					onclick={(e) => {
						e.stopPropagation();
						windowManager.togglePin(id);
					}}
				>
					📌
				</button>
				<button
					type="button"
					class="tb-btn"
					aria-label="Close window"
					title="Close"
					onpointerdown={(e) => e.stopPropagation()}
					onclick={(e) => {
						e.stopPropagation();
						windowManager.close(id);
					}}
				>
					&times;
				</button>
			</div>
		</div>

		{#if !win.collapsed}
			<div class="window-body">
				{@render children()}
			</div>
		{/if}

		{#if isDesktop && !win.collapsed}
			<div
				class="resize-handle"
				aria-hidden="true"
				onpointerdown={onResizePointerDown}
				onpointermove={onResizePointerMove}
				onpointerup={onResizePointerUp}
				onpointercancel={onResizePointerUp}
			></div>
		{/if}
	</div>
{/if}

<style>
	.window-frame {
		position: fixed;
		display: flex;
		flex-direction: column;
		min-width: 0;
		background: #0c121b;
		border: 1px solid rgba(148, 163, 184, 0.22);
		border-radius: 10px;
		box-shadow: 0 18px 44px rgba(2, 6, 12, 0.62);
		color: #f1f5f9;
		overflow: hidden;
		font-family: var(--sans);
	}
	.window-frame.mobile {
		border-radius: 14px 14px 0 0;
		border-bottom: none;
	}
	.window-frame.pinned {
		border-color: rgba(245, 158, 11, 0.55);
	}
	.sheet-handle {
		flex: 0 0 auto;
		display: flex;
		align-items: center;
		justify-content: center;
		height: 14px;
		min-height: 14px;
		padding: 3px 0 1px;
		background: transparent;
		border: none;
		cursor: pointer;
		touch-action: none;
	}
	.sheet-pill {
		display: block;
		width: 44px;
		height: 5px;
		border-radius: 999px;
		background: #94a3b8;
	}
	/* Strictly 32px: this bar alone is the desktop/tablet drag handle. */
	.titlebar {
		flex: 0 0 32px;
		height: 32px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0 0.35rem 0 0.7rem;
		background: #0e1622;
		border-bottom: 1px solid rgba(148, 163, 184, 0.22);
		cursor: grab;
		touch-action: none;
		user-select: none;
	}
	.titlebar:active {
		cursor: grabbing;
	}
	.window-frame.mobile .titlebar {
		cursor: default;
	}
	.title-text {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
	}
	.title {
		font-size: 0.8rem;
		font-weight: 700;
		letter-spacing: 0.02em;
		color: #f1f5f9;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.subtitle {
		font-size: 0.68rem;
		color: #a8b8cc;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.titlebar-actions {
		display: flex;
		align-items: center;
		gap: 0.2rem;
		flex: 0 0 auto;
	}
	.tb-btn {
		width: 26px;
		height: 26px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		background: transparent;
		border: 1px solid transparent;
		border-radius: 6px;
		color: #cbd5e1;
		font-size: 0.85rem;
		line-height: 1;
		cursor: pointer;
	}
	.tb-btn:hover {
		background: rgba(148, 163, 184, 0.16);
		border-color: rgba(148, 163, 184, 0.3);
		color: #ffffff;
	}
	.tb-btn.active {
		background: rgba(245, 158, 11, 0.18);
		border-color: rgba(245, 158, 11, 0.55);
		color: #fbbf24;
	}
	.tb-btn:focus-visible {
		outline: 2px solid #38bdf8;
		outline-offset: 1px;
	}
	.window-body {
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
		overflow-x: hidden;
		padding: 0.75rem 0.85rem;
		font-size: 0.82rem;
		line-height: 1.45;
		color: #e2e8f0;
	}
	.resize-handle {
		position: absolute;
		right: 0;
		bottom: 0;
		width: 18px;
		height: 18px;
		cursor: nwse-resize;
		touch-action: none;
		background:
			linear-gradient(135deg, transparent 50%, rgba(148, 163, 184, 0.55) 50%, rgba(148, 163, 184, 0.55) 58%, transparent 58%),
			linear-gradient(135deg, transparent 66%, rgba(148, 163, 184, 0.55) 66%, rgba(148, 163, 184, 0.55) 74%, transparent 74%);
	}
</style>
