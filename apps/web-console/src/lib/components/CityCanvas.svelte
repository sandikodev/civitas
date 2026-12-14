<script lang="ts">
	import { onMount } from 'svelte';
	import type { CityWorld, MapLens } from '$lib/domain/types';
	import {
		buildParcelIndex,
		clampCamera,
		renderCityCanvas,
		screenToGrid,
		type Camera
	} from '$lib/renderer/isometric';

	interface Props {
		world: CityWorld;
		lens: MapLens;
		selected: { gx: number; gy: number } | null;
		onSelectTile: (gx: number, gy: number) => void;
	}

	let { world, lens, selected, onSelectTile }: Props = $props();

	let canvas: HTMLCanvasElement;
	let hovered = $state<{ gx: number; gy: number } | null>(null);
	let cam = $state<Camera>({ offsetX: 0, offsetY: 16, scale: 1.2 });
	let prjMap = $derived(buildParcelIndex(world));

	const pointers = new Map<number, { x: number; y: number }>();
	let pointerMoved = 0;
	let lastPinchDist = 0;

	export function adjustZoom(factor: number) {
		cam = clampCamera({ ...cam, scale: cam.scale * factor });
	}

	export function resetView() {
		cam = {
			offsetX: 0,
			offsetY: 16,
			scale: window.innerWidth < 640 ? 0.78 : window.innerWidth < 1024 ? 1.0 : 1.22
		};
	}

	onMount(() => {
		resetView();

		let raf = 0;
		const ctx = canvas.getContext('2d');

		const frame = (nowMs: number) => {
			if (document.hidden) {
				raf = 0;
				return;
			}
			if (ctx) {
				const dpr = Math.min(window.devicePixelRatio || 1, 2);
				const rect = canvas.getBoundingClientRect();
				const tw = Math.round(rect.width * dpr);
				const th = Math.round(rect.height * dpr);
				if (canvas.width !== tw || canvas.height !== th) {
					canvas.width = tw;
					canvas.height = th;
				}
				ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
				renderCityCanvas(ctx, world, prjMap, cam, rect.width, rect.height, lens, nowMs / 1000, hovered, selected);
			}
			raf = requestAnimationFrame(frame);
		};

		const onVisibility = () => {
			if (!document.hidden && raf === 0) {
				raf = requestAnimationFrame(frame);
			}
		};

		document.addEventListener('visibilitychange', onVisibility);
		raf = requestAnimationFrame(frame);
		return () => {
			cancelAnimationFrame(raf);
			document.removeEventListener('visibilitychange', onVisibility);
		};
	});

	function onPointerDown(e: PointerEvent) {
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		if (pointers.size === 1) pointerMoved = 0;
		if (pointers.size === 2) {
			const [a, b] = [...pointers.values()];
			lastPinchDist = Math.hypot(a.x - b.x, a.y - b.y);
		}
		canvas.setPointerCapture(e.pointerId);
	}

	function onPointerMove(e: PointerEvent) {
		const rect = canvas.getBoundingClientRect();
		const prev = pointers.get(e.pointerId);
		if (pointers.size === 1 && prev) {
			const dx = e.clientX - prev.x;
			const dy = e.clientY - prev.y;
			pointerMoved += Math.hypot(dx, dy);
			pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
			cam = clampCamera({ ...cam, offsetX: cam.offsetX + dx, offsetY: cam.offsetY + dy });
		} else if (pointers.size === 2 && prev) {
			pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
			const [a, b] = [...pointers.values()];
			const dist = Math.hypot(a.x - b.x, a.y - b.y);
			if (lastPinchDist > 0) {
				const midX = (a.x + b.x) / 2 - rect.left - rect.width / 2 - cam.offsetX;
				const midY = (a.y + b.y) / 2 - rect.top - rect.height / 3 - cam.offsetY;
				const nextScale = Math.max(0.55, Math.min(2.2, cam.scale * (dist / lastPinchDist)));
				const ratio = nextScale / cam.scale;
				cam = clampCamera({
					scale: nextScale,
					offsetX: cam.offsetX - midX * (ratio - 1),
					offsetY: cam.offsetY - midY * (ratio - 1)
				});
			}
			lastPinchDist = dist;
		} else {
			hovered = screenToGrid(
				e.clientX - rect.left,
				e.clientY - rect.top,
				cam,
				rect.width,
				rect.height,
				world,
				prjMap
			);
		}
	}

	function onPointerUp(e: PointerEvent) {
		const wasSingle = pointers.size === 1;
		pointers.delete(e.pointerId);
		if (pointers.size < 2) lastPinchDist = 0;
		if (wasSingle && pointerMoved < 7) {
			const rect = canvas.getBoundingClientRect();
			const tile = screenToGrid(
				e.clientX - rect.left,
				e.clientY - rect.top,
				cam,
				rect.width,
				rect.height,
				world,
				prjMap
			);
			if (tile) onSelectTile(tile.gx, tile.gy);
		}
	}

	function onWheel(e: WheelEvent) {
		e.preventDefault();
		const rect = canvas.getBoundingClientRect();
		const mx = e.clientX - rect.left - rect.width / 2 - cam.offsetX;
		const my = e.clientY - rect.top - rect.height / 3 - cam.offsetY;
		const factor = e.deltaY < 0 ? 1.1 : 0.91;
		const nextScale = Math.max(0.55, Math.min(2.2, cam.scale * factor));
		const ratio = nextScale / cam.scale;
		cam = clampCamera({
			scale: nextScale,
			offsetX: cam.offsetX - mx * (ratio - 1),
			offsetY: cam.offsetY - my * (ratio - 1)
		});
	}

	function onKeyDown(e: KeyboardEvent) {
		const cur = selected ?? { gx: 3, gy: 3 };
		let nx = cur.gx;
		let ny = cur.gy;
		if (e.key === 'ArrowRight') nx++;
		else if (e.key === 'ArrowLeft') nx--;
		else if (e.key === 'ArrowDown') ny++;
		else if (e.key === 'ArrowUp') ny--;
		else return;
		e.preventDefault();
		if (nx >= 0 && ny >= 0 && nx < world.mapSize && ny < world.mapSize) {
			onSelectTile(nx, ny);
		}
	}
</script>

<canvas
	bind:this={canvas}
	class="city-canvas"
	tabindex="0"
	aria-label="Interactive CIVITAS isometric district map"
	onpointerdown={onPointerDown}
	onpointermove={onPointerMove}
	onpointerup={onPointerUp}
	onpointercancel={() => {
		pointers.clear();
		lastPinchDist = 0;
	}}
	onwheel={onWheel}
	onkeydown={onKeyDown}
></canvas>

<style>
	.city-canvas {
		width: 100%;
		height: 100%;
		display: block;
		touch-action: none;
		cursor: grab;
		outline: none;
	}
	.city-canvas:active {
		cursor: grabbing;
	}
</style>
