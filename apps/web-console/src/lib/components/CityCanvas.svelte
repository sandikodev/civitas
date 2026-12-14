<script lang="ts">
	import { onMount } from 'svelte';
	import type { CityWorld, MapLens } from '$lib/domain/types';
	import { renderCityCanvas, screenToGrid, type Camera } from '$lib/renderer/isometric';

	interface Props {
		world: CityWorld;
		lens: MapLens;
		selected: { gx: number; gy: number } | null;
		onSelectTile: (gx: number, gy: number) => void;
		zoomDelta?: number;
	}

	let { world, lens, selected, onSelectTile }: Props = $props();

	let canvas: HTMLCanvasElement;
	let hovered = $state<{ gx: number; gy: number } | null>(null);
	let cam = $state<Camera>({ offsetX: 0, offsetY: -10, scale: 1 });

	let dragging = false;
	let pointerMoved = 0;
	let lastX = 0;
	let lastY = 0;

	export function adjustZoom(factor: number) {
		cam = { ...cam, scale: Math.max(0.55, Math.min(2.2, cam.scale * factor)) };
	}

	export function resetView() {
		cam = { offsetX: 0, offsetY: -10, scale: window.innerWidth < 640 ? 0.68 : 1 };
	}

	onMount(() => {
		if (window.innerWidth < 640) {
			cam.scale = 0.68;
		}
		let raf = 0;
		const ctx = canvas.getContext('2d');

		const frame = (nowMs: number) => {
			if (ctx) {
				const dpr = Math.min(window.devicePixelRatio || 1, 2);
				const rect = canvas.getBoundingClientRect();
				if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
					canvas.width = Math.round(rect.width * dpr);
					canvas.height = Math.round(rect.height * dpr);
				}
				ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
				renderCityCanvas(ctx, world, cam, rect.width, rect.height, lens, nowMs / 1000, hovered, selected);
			}
			raf = requestAnimationFrame(frame);
		};
		raf = requestAnimationFrame(frame);
		return () => cancelAnimationFrame(raf);
	});

	function onPointerDown(e: PointerEvent) {
		dragging = true;
		pointerMoved = 0;
		lastX = e.clientX;
		lastY = e.clientY;
		canvas.setPointerCapture(e.pointerId);
	}

	function onPointerMove(e: PointerEvent) {
		const rect = canvas.getBoundingClientRect();
		if (dragging) {
			const dx = e.clientX - lastX;
			const dy = e.clientY - lastY;
			pointerMoved += Math.hypot(dx, dy);
			lastX = e.clientX;
			lastY = e.clientY;
			cam = { ...cam, offsetX: cam.offsetX + dx, offsetY: cam.offsetY + dy };
		} else {
			hovered = screenToGrid(e.clientX - rect.left, e.clientY - rect.top, cam, rect.width, rect.height);
		}
	}

	function onPointerUp(e: PointerEvent) {
		if (!dragging) return;
		dragging = false;
		if (pointerMoved < 7) {
			const rect = canvas.getBoundingClientRect();
			const tile = screenToGrid(e.clientX - rect.left, e.clientY - rect.top, cam, rect.width, rect.height);
			if (tile) onSelectTile(tile.gx, tile.gy);
		}
	}

	function onWheel(e: WheelEvent) {
		e.preventDefault();
		const factor = e.deltaY < 0 ? 1.09 : 0.92;
		adjustZoom(factor);
	}
</script>

<canvas
	bind:this={canvas}
	class="city-canvas"
	onpointerdown={onPointerDown}
	onpointermove={onPointerMove}
	onpointerup={onPointerUp}
	onpointercancel={() => (dragging = false)}
	onwheel={onWheel}
></canvas>

<style>
	.city-canvas {
		width: 100%;
		height: 100%;
		display: block;
		touch-action: none;
		cursor: grab;
	}
	.city-canvas:active {
		cursor: grabbing;
	}
</style>
