<script lang="ts">
	import { onMount } from 'svelte';
	import type { CityWorld, CivicProject } from '$lib/domain/types';
	import {
		findTargetedParcel,
		renderFirstPersonStreet,
		type PlayerPose
	} from '$lib/renderer/first_person';

	interface Props {
		world: CityWorld;
		reduceMotion?: boolean;
		onInteractTarget: (gx: number, gy: number) => void;
		onExitStreet: () => void;
	}

	let { world, reduceMotion = false, onInteractTarget, onExitStreet }: Props = $props();

	let canvas: HTMLCanvasElement;
	let pose = $state<PlayerPose>({ x: 3.5, y: 3.6, yaw: Math.PI / 2, pitch: 0 });
	let targeted = $state<{ gx: number; gy: number; project?: CivicProject } | null>(null);

	const keys = new Set<string>();
	let draggingLook = false;
	let lastX = 0;
	let lastY = 0;
	let touchMove = { fwd: 0, strafe: 0 };

	function tryStep(dx: number, dy: number): number {
		const nx = Math.max(0.3, Math.min(world.mapSize - 0.3, pose.x + dx));
		const ny = Math.max(0.3, Math.min(world.mapSize - 0.3, pose.y + dy));
		const tx = Math.floor(nx);
		const ty = Math.floor(ny);
		const blockedByPrj = world.projects.some(
			(p) =>
				p.gridX === tx &&
				p.gridY === ty &&
				p.blueprint !== 'bridge' &&
				p.state !== 'Proposed' &&
				p.state !== 'UnderReview'
		);
		if (blockedByPrj || (nx === pose.x && ny === pose.y)) return 0;
		const moved = Math.hypot(nx - pose.x, ny - pose.y);
		pose = { ...pose, x: nx, y: ny };
		return moved;
	}

	onMount(() => {
		let raf = 0;
		let prevMs = performance.now();
		let bobPhase = 0;
		let bobAmp = 0;
		// Last frame's true displaced distance (0 when a wall/project blocks the step).
		let movedDist = 0;
		const ctx = canvas.getContext('2d');

		const frame = (nowMs: number) => {
			if (document.hidden) {
				raf = 0;
				return;
			}
			const dt = Math.min(0.05, (nowMs - prevMs) / 1000);
			prevMs = nowMs;

			let fwd = touchMove.fwd;
			let strafe = touchMove.strafe;
			let turn = 0;
			if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
			if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
			if (keys.has('KeyD')) strafe += 1;
			if (keys.has('KeyA')) strafe -= 1;
			if (keys.has('ArrowRight') || keys.has('KeyE')) turn += 1;
			if (keys.has('ArrowLeft') || keys.has('KeyQ')) turn -= 1;

			if (turn !== 0) {
				pose = { ...pose, yaw: pose.yaw + turn * dt * 2.1 };
			}
			movedDist = 0;
			if (fwd !== 0 || strafe !== 0) {
				const speed = 2.4 * dt;
				const dx = (Math.cos(pose.yaw) * fwd - Math.sin(pose.yaw) * strafe) * speed;
				const dy = (Math.sin(pose.yaw) * fwd + Math.cos(pose.yaw) * strafe) * speed;
				movedDist = tryStep(dx, dy);
			}

			targeted = findTargetedParcel(world, pose);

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
				// Bob only while pixels are actually being traversed: a wall-blocked step
				// reports movedDist = 0, so the camera settles instead of walking in place.
				const walking = movedDist > 0.0001;
				const targetAmp = walking ? 1 : 0;
				bobAmp += (targetAmp - bobAmp) * Math.min(1, dt * 8);
				if (bobAmp > 0.01) {
					bobPhase += movedDist * 9.5;
				} else {
					bobAmp = 0;
				}
				const bob = reduceMotion
					? { x: 0, y: 0, roll: 0 }
					: {
							y: Math.sin(bobPhase) * 4.0 * bobAmp,
							x: Math.sin(bobPhase * 0.5) * 1.8 * bobAmp,
							roll: Math.sin(bobPhase * 0.5) * 0.003 * bobAmp
						};
				renderFirstPersonStreet(
					ctx,
					world,
					pose,
					rect.width,
					rect.height,
					reduceMotion ? 0 : nowMs / 1000,
					bob
				);
			}
			raf = requestAnimationFrame(frame);
		};

		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Tab' || e.key === 'Escape') {
				e.preventDefault();
				onExitStreet();
				return;
			}
			if ((e.code === 'KeyF' || e.key === 'Enter') && targeted) {
				e.preventDefault();
				onInteractTarget(targeted.gx, targeted.gy);
				return;
			}
			keys.add(e.code);
		};
		const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
		const onVisibility = () => {
			if (!document.hidden && raf === 0) {
				prevMs = performance.now();
				raf = requestAnimationFrame(frame);
			}
		};

		window.addEventListener('keydown', onKeyDown);
		window.addEventListener('keyup', onKeyUp);
		document.addEventListener('visibilitychange', onVisibility);
		raf = requestAnimationFrame(frame);
		return () => {
			cancelAnimationFrame(raf);
			window.removeEventListener('keydown', onKeyDown);
			window.removeEventListener('keyup', onKeyUp);
			document.removeEventListener('visibilitychange', onVisibility);
		};
	});

	function onPointerDown(e: PointerEvent) {
		draggingLook = true;
		lastX = e.clientX;
		lastY = e.clientY;
		canvas.setPointerCapture(e.pointerId);
	}

	function onPointerMove(e: PointerEvent) {
		if (!draggingLook) return;
		const dx = e.clientX - lastX;
		const dy = e.clientY - lastY;
		lastX = e.clientX;
		lastY = e.clientY;
		pose = {
			...pose,
			yaw: pose.yaw + dx * 0.006,
			pitch: Math.max(-140, Math.min(140, pose.pitch + dy * 0.65))
		};
	}
</script>

<div class="fp-shell">
	<canvas
		bind:this={canvas}
		class="fp-canvas"
		tabindex="0"
		aria-label="First-person citizen street view"
		onpointerdown={onPointerDown}
		onpointermove={onPointerMove}
		onpointerup={() => (draggingLook = false)}
		onpointercancel={() => (draggingLook = false)}
	></canvas>

	{#if targeted}
		<div class="reticle-prompt">
			<span>
				{#if targeted.project}
					<strong>{targeted.project.title}</strong> ({targeted.project.state})
				{:else}
					Open Parcel ({targeted.gx}, {targeted.gy})
				{/if}
			</span>
			<button onclick={() => onInteractTarget(targeted!.gx, targeted!.gy)}>
				Inspect<span class="key-hint"> [F]</span>
			</button>
		</div>
	{/if}

	<!-- Touch / Quick-Walk Controls for Mobile & Tablet -->
	<div class="walk-pad" aria-label="Movement controls">
		<button
			onpointerdown={() => (touchMove.fwd = 1)}
			onpointerup={() => (touchMove.fwd = 0)}
			onpointerleave={() => (touchMove.fwd = 0)}
		>
			&uarr;
		</button>
		<div class="walk-mid">
			<button
				onpointerdown={() => (touchMove.strafe = -1)}
				onpointerup={() => (touchMove.strafe = 0)}
				onpointerleave={() => (touchMove.strafe = 0)}
			>
				&larr;
			</button>
			<button
				onpointerdown={() => (touchMove.fwd = -1)}
				onpointerup={() => (touchMove.fwd = 0)}
				onpointerleave={() => (touchMove.fwd = 0)}
			>
				&darr;
			</button>
			<button
				onpointerdown={() => (touchMove.strafe = 1)}
				onpointerup={() => (touchMove.strafe = 0)}
				onpointerleave={() => (touchMove.strafe = 0)}
			>
				&rarr;
			</button>
		</div>
	</div>

	<div class="controls-tip mono">
		WASD Walk &middot; Drag Look &middot; F Inspect &middot; Tab Governor View
	</div>
</div>

<style>
	.fp-shell {
		position: relative;
		width: 100%;
		height: 100%;
	}
	.fp-canvas {
		width: 100%;
		height: 100%;
		display: block;
		touch-action: none;
		cursor: crosshair;
		outline: none;
	}
	.reticle-prompt {
		position: fixed;
		top: 56%;
		left: 50%;
		transform: translateX(-50%);
		background: rgba(9, 14, 22, 0.9);
		border: 1px solid rgba(245, 158, 11, 0.55);
		border-radius: 8px;
		padding: 0.4rem 0.75rem;
		display: flex;
		align-items: center;
		gap: 0.6rem;
		font-size: 0.8rem;
		z-index: 24;
	}
	.reticle-prompt button {
		background: #f59e0b;
		color: #090d14;
		border: none;
		border-radius: 5px;
		padding: 0.25rem 0.55rem;
		font-weight: 700;
		font-size: 0.75rem;
		cursor: pointer;
	}
	.key-hint {
		opacity: 0.75;
	}
	.walk-pad {
		position: fixed;
		left: 0.9rem;
		bottom: 4.75rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.25rem;
		z-index: 24;
	}
	.walk-mid {
		display: flex;
		gap: 0.25rem;
	}
	.walk-pad button {
		width: 38px;
		height: 38px;
		border-radius: 8px;
		background: rgba(15, 23, 36, 0.78);
		border: 1px solid rgba(148, 163, 184, 0.3);
		color: #f8fafc;
		font-weight: 700;
		cursor: pointer;
		touch-action: none;
	}
	.controls-tip {
		position: fixed;
		bottom: 4.8rem;
		left: 50%;
		transform: translateX(-50%);
		background: rgba(9, 14, 22, 0.72);
		padding: 0.25rem 0.65rem;
		border-radius: 5px;
		font-size: 0.68rem;
		color: #cbd5e1;
		z-index: 18;
	}
	@media (max-width: 767px) {
		.controls-tip {
			display: none;
		}
		/* Touch devices have no [F] key — show a plain tap label instead */
		.key-hint {
			display: none;
		}
	}
</style>
