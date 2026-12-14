<script lang="ts">
	import { onMount } from 'svelte';
	import * as THREE from 'three';
	import type { BlueprintKind, CityWorld, MapLens } from '$lib/domain/types';
	import { AssetLibrary } from '$lib/three/assets';
	import { AtmospherePipeline, type TimeOfDayPreset } from '$lib/three/atmosphere';
	import { ProceduralAudioEngine } from '$lib/three/audio';
	import {
		LAYER_GOV_OVERLAY,
		LAYER_PINS,
		LAYER_STREET_DETAIL,
		LAYER_WORLD
	} from '$lib/three/layers';
	import { CitizenRig, GovernorRig, type CameraPose } from '$lib/three/rigs';
	import { WorldGraph, type PickTarget } from '$lib/three/worldGraph';

	export interface StreetTarget {
		kind: 'parcel' | 'council_hall';
		gx: number;
		gy: number;
		label: string;
	}

	interface Props {
		world: CityWorld;
		lens: MapLens;
		cameraMode: 'iso' | 'street';
		paused?: boolean;
		lookSensitivity?: number;
		reduceMotion?: boolean;
		timeOfDay?: TimeOfDayPreset;
		soundOn?: boolean;
		selectedTile: { gx: number; gy: number } | null;
		activeBlueprint: BlueprintKind;
		onSelectTile: (gx: number, gy: number) => void;
		onStreetTargetChange?: (t: StreetTarget | null) => void;
		onInspectParcel?: (gx: number, gy: number) => void;
		onPlayerPoseChange?: (x: number, y: number, yaw: number) => void;
		onPointerLockChange?: (locked: boolean) => void;
		onWebGLFallback?: (reason: string) => void;
	}

	let {
		world,
		lens,
		cameraMode,
		paused = false,
		lookSensitivity = 1,
		reduceMotion = false,
		timeOfDay = 'golden',
		soundOn = false,
		selectedTile,
		activeBlueprint,
		onSelectTile,
		onStreetTargetChange,
		onInspectParcel,
		onPlayerPoseChange,
		onPointerLockChange,
		onWebGLFallback
	}: Props = $props();

	let containerEl: HTMLDivElement;
	let canvasEl: HTMLCanvasElement;

	// Live engine instances (imperative, outside Svelte proxy graph)
	let renderer: THREE.WebGLRenderer | null = null;
	let scene: THREE.Scene | null = null;
	let assets: AssetLibrary | null = null;
	let worldGraph: WorldGraph | null = null;
	let governor: GovernorRig | null = null;
	let citizen: CitizenRig | null = null;
	let transitionCamera: THREE.PerspectiveCamera | null = null;
	let sceneFog: THREE.Fog | null = null;
	let atmosphere: AtmospherePipeline | null = null;
	let audioEngine: ProceduralAudioEngine | null = null;

	let currentMode: 'iso' | 'street' = 'iso';

	// Telescopic transition state between Iso and Street cameras
	let transition: {
		from: CameraPose;
		toMode: 'iso' | 'street';
		elapsed: number;
		duration: number;
	} | null = null;

	// Pointer & gesture tracking
	const activePointers = new Map<number, { x: number; y: number; pointerType: string }>();
	let pointerMoved = 0;
	let lastPinchDist = 0;
	let streetDragging = false;
	let streetLastX = 0;
	let streetLastY = 0;
	let isPointerLocked = false;

	// Deduplicated callbacks
	let lastStreetTargetKey = '';
	let lastStreetTarget: StreetTarget | null = null;
	let lastPoseX = Number.NaN;
	let lastPoseY = Number.NaN;
	let lastPoseYaw = Number.NaN;

	export function adjustZoom(factor: number): void {
		if (!governor) return;
		governor.adjustZoom(factor);
	}

	export function resetView(): void {
		const w = containerEl?.clientWidth || window.innerWidth || 1280;
		if (cameraMode === 'street') {
			citizen?.resetPose(world.mapSize);
			emitPlayerPose(true);
		} else {
			governor?.resetView(w, false);
		}
	}

	export function focusParcel(gx: number, gy: number): void {
		if (cameraMode === 'street') {
			citizen?.focusParcel(gx, gy, world);
			emitPlayerPose(true);
		} else {
			governor?.focusParcel(gx, gy, world.mapSize);
		}
	}

	export function setVirtualMove(dx: number, dz: number): void {
		citizen?.setMoveInput(dx, dz);
	}

	export function resumeWalk(): void {
		if (cameraMode === 'street' && !paused) {
			requestPointerLockSafe();
		}
	}

	function emitPlayerPose(force = false): void {
		if (!citizen || !onPlayerPoseChange) return;
		const pose = citizen.getGridPose(world.mapSize);
		if (
			force ||
			Math.abs(pose.x - lastPoseX) > 0.015 ||
			Math.abs(pose.y - lastPoseY) > 0.015 ||
			Math.abs(pose.yaw - lastPoseYaw) > 0.015
		) {
			lastPoseX = pose.x;
			lastPoseY = pose.y;
			lastPoseYaw = pose.yaw;
			onPlayerPoseChange(pose.x, pose.y, pose.yaw);
		}
	}

	function emitStreetTarget(target: PickTarget | null): void {
		const normalized: StreetTarget | null = target
			? { kind: target.kind, gx: target.gx, gy: target.gy, label: target.label }
			: null;
		const key = normalized
			? `${normalized.kind}:${normalized.gx},${normalized.gy}:${normalized.label}`
			: '';
		if (key !== lastStreetTargetKey) {
			lastStreetTargetKey = key;
			lastStreetTarget = normalized;
			onStreetTargetChange?.(normalized);
		}
	}

	function updateAtmosphere(
		activeLens: MapLens,
		mode: 'iso' | 'street',
		preset: TimeOfDayPreset = timeOfDay
	): void {
		if (atmosphere) {
			atmosphere.applyPreset(preset, activeLens, mode, worldGraph?.getLitWindowMaterial());
			return;
		}
		if (!scene) return;
		const skyHex = preset === 'night' ? 0x0b1526 : activeLens === 'audit' ? 0xb7cadc : 0xc8dff0;
		const bg = scene.background as THREE.Color | null;
		if (bg && bg.isColor) bg.setHex(skyHex);
		else scene.background = new THREE.Color(skyHex);
	}

	function isTypingElement(target: EventTarget | null): boolean {
		if (!(target instanceof HTMLElement)) return false;
		const tag = target.tagName;
		return (
			tag === 'INPUT' ||
			tag === 'TEXTAREA' ||
			tag === 'SELECT' ||
			target.isContentEditable
		);
	}

	function releasePointerLock(): void {
		if (typeof document !== 'undefined' && document.pointerLockElement === canvasEl) {
			try {
				document.exitPointerLock?.();
			} catch {
				// Ignore browser exit errors
			}
		}
	}

	function requestPointerLockSafe(): void {
		if (!canvasEl || typeof canvasEl.requestPointerLock !== 'function') return;
		try {
			const maybePromise = canvasEl.requestPointerLock() as unknown as Promise<void> | undefined;
			if (maybePromise && typeof maybePromise.catch === 'function') {
				maybePromise.catch(() => {
					// Headless Playwright or user gesture denied: drag-look fallback stays active
				});
			}
		} catch {
			// Ignore unsupported pointer lock
		}
	}

	// Reactive world/lens/selection synchronization
	$effect(() => {
		const w = world;
		const l = lens;
		const sel = selectedTile;
		const bp = activeBlueprint;
		const tod = timeOfDay;
		if (worldGraph) {
			worldGraph.sync(w, l, sel, bp);
		}
		updateAtmosphere(l, cameraMode, tod);
	});

	$effect(() => {
		const enabled = soundOn;
		audioEngine?.setMuted(!enabled);
	});

	// Reactive camera mode switch with smooth telescopic transition
	$effect(() => {
		const nextMode = cameraMode;
		if (nextMode === currentMode) return;

		if (governor && citizen && transitionCamera) {
			const fromPose =
				currentMode === 'iso' ? governor.getTransitionPose() : citizen.getTransitionPose();
			transition = {
				from: fromPose,
				toMode: nextMode,
				elapsed: 0,
				duration: 0.52
			};
		}

		currentMode = nextMode;
		updateAtmosphere(lens, nextMode);

		if (nextMode === 'iso') {
			releasePointerLock();
			citizen?.clearKeys();
			emitStreetTarget(null);
		} else {
			worldGraph?.setHoverTile(null);
			emitPlayerPose(true);
		}
	});

	onMount(() => {
		const width = Math.max(containerEl.clientWidth, 320);
		const height = Math.max(containerEl.clientHeight, 240);
		currentMode = cameraMode;

		// Verify WebGL2 support gracefully before creating Three.js renderer
		let glContext: WebGL2RenderingContext | null = null;
		try {
			glContext = canvasEl.getContext('webgl2', {
				antialias: true,
				alpha: false,
				preserveDrawingBuffer: true,
				powerPreference: 'high-performance'
			});
		} catch (err) {
			onWebGLFallback?.(
				err instanceof Error ? `WebGL2 init error: ${err.message}` : 'WebGL2 unavailable'
			);
			return;
		}

		if (!glContext) {
			onWebGLFallback?.('WebGL2 context unavailable on this device');
			return;
		}

		let localRenderer: THREE.WebGLRenderer;
		try {
			localRenderer = new THREE.WebGLRenderer({
				canvas: canvasEl,
				context: glContext,
				antialias: true,
				alpha: false,
				preserveDrawingBuffer: true,
				powerPreference: 'high-performance'
			});
		} catch (err) {
			onWebGLFallback?.(
				err instanceof Error ? `WebGLRenderer error: ${err.message}` : 'WebGLRenderer creation failed'
			);
			return;
		}

		const isMobile = window.innerWidth < 768;
		localRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
		localRenderer.setSize(width, height, false);
		localRenderer.shadowMap.enabled = true;
		localRenderer.shadowMap.type = THREE.PCFShadowMap;
		localRenderer.toneMapping = THREE.ACESFilmicToneMapping;
		localRenderer.toneMappingExposure = 1.06;
		localRenderer.outputColorSpace = THREE.SRGBColorSpace;
		renderer = localRenderer;

		// Single shared Scene Graph
		const localScene = new THREE.Scene();
		localScene.background = new THREE.Color(0xc8dff0);
		sceneFog = new THREE.Fog(0xc8dff0, 75, 195);
		localScene.fog = sceneFog;
		scene = localScene;

		// Hemisphere sky fill + tight-frustum directional sun shadow light
		const hemi = new THREE.HemisphereLight(0xdbeafe, 0x4f6448, 1.15);
		hemi.position.set(0, 32, 0);
		hemi.layers.enableAll();
		localScene.add(hemi);

		const sun = new THREE.DirectionalLight(0xfff6e5, 2.25);
		sun.position.set(18, 28, 14);
		sun.castShadow = true;
		const shadowRes = isMobile ? 1024 : 2048;
		sun.shadow.mapSize.set(shadowRes, shadowRes);
		sun.shadow.camera.near = 4;
		sun.shadow.camera.far = 72;
		sun.shadow.camera.left = -22;
		sun.shadow.camera.right = 22;
		sun.shadow.camera.top = 22;
		sun.shadow.camera.bottom = -22;
		sun.shadow.bias = -0.0005;
		sun.shadow.normalBias = 0.03;
		sun.layers.enableAll();
		localScene.add(sun);
		localScene.add(sun.target);

		// Asset library + incremental world graph
		const localAssets = new AssetLibrary('/models/');
		localAssets.preload();
		assets = localAssets;

		const localGraph = new WorldGraph(localScene, localAssets);
		localGraph.sync(world, lens, selectedTile, activeBlueprint);
		worldGraph = localGraph;

		// Both camera rigs + smooth transition perspective camera
		const localGov = new GovernorRig(width, height);
		const localCit = new CitizenRig(width, height);
		localCit.resetPose(world.mapSize);
		governor = localGov;
		citizen = localCit;

		const localTransCam = new THREE.PerspectiveCamera(45, width / height, 0.12, 200);
		localTransCam.layers.disableAll();
		localTransCam.layers.enable(LAYER_WORLD);
		localTransCam.layers.enable(LAYER_PINS);
		transitionCamera = localTransCam;

		const localAtmo = new AtmospherePipeline(
			localRenderer,
			localScene,
			hemi,
			sun,
			sceneFog,
			currentMode === 'iso' ? localGov.camera : localCit.camera,
			width,
			height
		);
		atmosphere = localAtmo;
		const localAudio = new ProceduralAudioEngine();
		localAudio.setMuted(!soundOn);
		audioEngine = localAudio;

		updateAtmosphere(lens, cameraMode, timeOfDay);
		if (cameraMode === 'street') {
			emitPlayerPose(true);
		}

		// ResizeObserver keeps canvas, cameras & post-processing composer matched to container
		const resizeObserver = new ResizeObserver(() => {
			if (!containerEl || !renderer) return;
			const rw = Math.max(containerEl.clientWidth, 1);
			const rh = Math.max(containerEl.clientHeight, 240);
			const mobile = window.innerWidth < 768;
			const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
			renderer.setPixelRatio(dpr);
			renderer.setSize(rw, rh, false);
			governor?.resize(rw, rh);
			citizen?.resize(rw, rh);
			atmosphere?.resize(rw, rh, dpr);
			if (transitionCamera) {
				transitionCamera.aspect = rw / rh;
				transitionCamera.updateProjectionMatrix();
			}
		});
		resizeObserver.observe(containerEl);

		// WebGL context loss handler: surface the fallback modal; three.js restores the
		// context itself, so no app-level restored listener/flag is needed.
		const onContextLost = (e: Event) => {
			e.preventDefault();
			onWebGLFallback?.('WebGL2 context lost');
		};
		canvasEl.addEventListener('webglcontextlost', onContextLost);

		// Pointer Lock listeners
		const onPointerLockUpdate = () => {
			const locked = document.pointerLockElement === canvasEl;
			isPointerLocked = locked;
			onPointerLockChange?.(locked);
		};
		const onMouseMoveLocked = (e: MouseEvent) => {
			if (!isPointerLocked || cameraMode !== 'street' || !citizen) return;
			citizen.applyLookDelta(e.movementX, e.movementY, 0.0024 * lookSensitivity);
			emitPlayerPose();
		};
		document.addEventListener('pointerlockchange', onPointerLockUpdate);
		document.addEventListener('mousemove', onMouseMoveLocked);

		// Keyboard controls for both rigs
		const onKeyDown = (e: KeyboardEvent) => {
			if (paused || isTypingElement(e.target)) return;

			if (cameraMode === 'iso') {
				if (e.code === 'KeyQ') {
					governor?.rotateStep(-1);
				} else if (e.code === 'KeyE') {
					governor?.rotateStep(1);
				} else if (e.key === '+' || e.key === '=') {
					governor?.adjustZoom(1.15);
				} else if (e.key === '-') {
					governor?.adjustZoom(0.87);
				}
				return;
			}

			// Street 3D keyboard actions
			if (
				(e.code === 'KeyF' || e.code === 'KeyE' || e.key === 'Enter') &&
				lastStreetTarget
			) {
				e.preventDefault();
				audioEngine?.playChime('inspect');
				if (onInspectParcel) {
					onInspectParcel(lastStreetTarget.gx, lastStreetTarget.gy);
				} else {
					onSelectTile(lastStreetTarget.gx, lastStreetTarget.gy);
				}
				return;
			}

			if (
				e.code === 'KeyW' ||
				e.code === 'KeyA' ||
				e.code === 'KeyS' ||
				e.code === 'KeyD' ||
				e.code === 'ArrowUp' ||
				e.code === 'ArrowDown' ||
				e.code === 'ArrowLeft' ||
				e.code === 'ArrowRight'
			) {
				if (e.code.startsWith('Arrow')) e.preventDefault();
				citizen?.setKey(e.code, true);
			}
		};

		const onKeyUp = (e: KeyboardEvent) => {
			citizen?.setKey(e.code, false);
		};

		const onWindowBlur = () => {
			citizen?.clearKeys();
		};

		window.addEventListener('keydown', onKeyDown);
		window.addEventListener('keyup', onKeyUp);
		window.addEventListener('blur', onWindowBlur);

		// Main animation loop via THREE.Timer + renderer.setAnimationLoop
		const timer = new THREE.Timer();
		timer.connect(document);

		const animate = () => {
			if (document.hidden || !renderer || !scene || !worldGraph || !governor || !citizen) {
				return;
			}

			timer.update();
			const dt = Math.min(timer.getDelta(), 0.1);
			const elapsed = timer.getElapsed();

			worldGraph.update(
				dt,
				elapsed,
				reduceMotion,
				cameraMode === 'street' ? citizen.camera.position : undefined
			);
			atmosphere?.updateSunAnchor(cameraMode, citizen.camera.position);

			if (cameraMode === 'iso') {
				governor.update(dt);
				audioEngine?.updateMovement(false, dt, false, 99, reduceMotion);
			} else {
				const moved = citizen.update(dt, world, reduceMotion);
				if (moved) emitPlayerPose();
				const hit = citizen.raycastCrosshair(worldGraph.getPickables(), world);
				emitStreetTarget(hit);
				const canalDist = worldGraph.getCanalDistanceTiles(
					citizen.camera.position.x,
					citizen.camera.position.z
				);
				audioEngine?.updateMovement(
					moved,
					dt,
					citizen.camera.position.y > 1.85,
					canalDist,
					reduceMotion
				);
			}

			let activeCamera: THREE.Camera = cameraMode === 'iso' ? governor.camera : citizen.camera;

			if (transition && transitionCamera) {
				transition.elapsed += dt;
				const rawT = Math.min(transition.elapsed / transition.duration, 1);
				// Smoothstep cubic easing
				const easeT = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

				const targetPose =
					transition.toMode === 'iso'
						? governor.getTransitionPose()
						: citizen.getTransitionPose();

				transitionCamera.position.lerpVectors(transition.from.position, targetPose.position, easeT);
				transitionCamera.quaternion.slerpQuaternions(
					transition.from.quaternion,
					targetPose.quaternion,
					easeT
				);
				transitionCamera.fov = THREE.MathUtils.lerp(transition.from.fov, targetPose.fov, easeT);
				transitionCamera.updateProjectionMatrix();

				// Switch mode-specific layers cleanly at transition midpoint
				const showStreet =
					(transition.toMode === 'street' && rawT >= 0.5) ||
					(transition.toMode === 'iso' && rawT < 0.5);
				transitionCamera.layers.disableAll();
				transitionCamera.layers.enable(LAYER_WORLD);
				transitionCamera.layers.enable(LAYER_PINS);
				transitionCamera.layers.enable(showStreet ? LAYER_STREET_DETAIL : LAYER_GOV_OVERLAY);

				activeCamera = transitionCamera;

				if (rawT >= 1) {
					transition = null;
				}
			}

			if (atmosphere) {
				atmosphere.render(activeCamera);
			} else {
				renderer.render(scene, activeCamera);
			}
		};

		localRenderer.setAnimationLoop(animate);

		return () => {
			localRenderer.setAnimationLoop(null);
			timer.dispose();
			resizeObserver.disconnect();
			releasePointerLock();

			canvasEl.removeEventListener('webglcontextlost', onContextLost);
			document.removeEventListener('pointerlockchange', onPointerLockUpdate);
			document.removeEventListener('mousemove', onMouseMoveLocked);
			window.removeEventListener('keydown', onKeyDown);
			window.removeEventListener('keyup', onKeyUp);
			window.removeEventListener('blur', onWindowBlur);

			localAtmo.dispose();
			localAudio.dispose();
			localGraph.dispose();
			localAssets.dispose();
			localRenderer.dispose();

			atmosphere = null;
			audioEngine = null;
			renderer = null;
			scene = null;
			assets = null;
			worldGraph = null;
			governor = null;
			citizen = null;
			transitionCamera = null;
			sceneFog = null;
		};
	});

	function onPointerDown(e: PointerEvent): void {
		if (!canvasEl) return;
		canvasEl.focus();

		if (cameraMode === 'street') {
			if (isPointerLocked) return;
			streetDragging = true;
			streetLastX = e.clientX;
			streetLastY = e.clientY;
			pointerMoved = 0;
			try {
				canvasEl.setPointerCapture(e.pointerId);
			} catch {
				// Ignore capture errors in synthetic events
			}
			return;
		}

		activePointers.set(e.pointerId, {
			x: e.clientX,
			y: e.clientY,
			pointerType: e.pointerType
		});
		if (activePointers.size === 1) {
			pointerMoved = 0;
		} else if (activePointers.size === 2) {
			const [a, b] = [...activePointers.values()];
			lastPinchDist = Math.hypot(a.x - b.x, a.y - b.y);
		}
		try {
			canvasEl.setPointerCapture(e.pointerId);
		} catch {
			// Ignore synthetic pointer capture error
		}
	}

	function onPointerMove(e: PointerEvent): void {
		if (!canvasEl) return;

		if (cameraMode === 'street') {
			if (!streetDragging || isPointerLocked || !citizen) return;
			const dx = e.clientX - streetLastX;
			const dy = e.clientY - streetLastY;
			streetLastX = e.clientX;
			streetLastY = e.clientY;
			pointerMoved += Math.hypot(dx, dy);
			citizen.applyLookDelta(dx, dy, 0.0042 * lookSensitivity);
			emitPlayerPose();
			return;
		}

		if (!governor || !worldGraph) return;
		const rect = canvasEl.getBoundingClientRect();
		const prev = activePointers.get(e.pointerId);

		if (activePointers.size === 1 && prev) {
			const dx = e.clientX - prev.x;
			const dy = e.clientY - prev.y;
			pointerMoved += Math.hypot(dx, dy);
			activePointers.set(e.pointerId, {
				x: e.clientX,
				y: e.clientY,
				pointerType: e.pointerType
			});
			governor.panByPixels(dx, dy, rect.height, world.mapSize);
		} else if (activePointers.size === 2 && prev) {
			activePointers.set(e.pointerId, {
				x: e.clientX,
				y: e.clientY,
				pointerType: e.pointerType
			});
			const [a, b] = [...activePointers.values()];
			const dist = Math.hypot(a.x - b.x, a.y - b.y);
			if (lastPinchDist > 4 && dist > 4) {
				governor.adjustZoom(dist / lastPinchDist);
			}
			lastPinchDist = dist;
		} else {
			// Hover highlight picking
			const hit = governor.pickAt(e.clientX, e.clientY, rect, worldGraph.getPickables(), world);
			worldGraph.setHoverTile(hit ? { gx: hit.gx, gy: hit.gy } : null);
		}
	}

	function onPointerUp(e: PointerEvent): void {
		if (cameraMode === 'street') {
			const wasClick = streetDragging && pointerMoved < 6;
			streetDragging = false;
			if (wasClick && e.pointerType === 'mouse' && !isPointerLocked) {
				requestPointerLockSafe();
			}
			return;
		}

		const wasSingle = activePointers.size === 1;
		activePointers.delete(e.pointerId);
		if (activePointers.size < 2) lastPinchDist = 0;

		if (wasSingle && pointerMoved < 7 && governor && worldGraph && canvasEl) {
			const rect = canvasEl.getBoundingClientRect();
			const hit = governor.pickAt(e.clientX, e.clientY, rect, worldGraph.getPickables(), world);
			if (hit) {
				onSelectTile(hit.gx, hit.gy);
			}
		}
	}

	function onPointerCancel(e: PointerEvent): void {
		streetDragging = false;
		activePointers.delete(e.pointerId);
		if (activePointers.size < 2) lastPinchDist = 0;
	}

	function onPointerLeave(): void {
		if (cameraMode === 'iso') {
			worldGraph?.setHoverTile(null);
		}
	}

	function onWheel(e: WheelEvent): void {
		if (cameraMode !== 'iso' || !governor) return;
		e.preventDefault();
		const factor = e.deltaY < 0 ? 1.12 : 0.89;
		governor.adjustZoom(factor);
	}
</script>

<div bind:this={containerEl} class="civitas-viewport">
	<canvas
		bind:this={canvasEl}
		class="viewport-canvas"
		class:street-mode={cameraMode === 'street'}
		tabindex="0"
		aria-label={cameraMode === 'street'
			? 'CIVITAS 3D Street View viewport'
			: 'CIVITAS 3D Governor Isometric viewport'}
		onpointerdown={onPointerDown}
		onpointermove={onPointerMove}
		onpointerup={onPointerUp}
		onpointercancel={onPointerCancel}
		onpointerleave={onPointerLeave}
		onwheel={onWheel}
	></canvas>
</div>

<style>
	.civitas-viewport {
		position: relative;
		width: 100%;
		height: 100%;
		overflow: hidden;
		background: #b7cadc;
	}

	.viewport-canvas {
		display: block;
		width: 100%;
		height: 100%;
		touch-action: none;
		outline: none;
		cursor: grab;
	}

	.viewport-canvas:active {
		cursor: grabbing;
	}

	.viewport-canvas.street-mode {
		cursor: crosshair;
	}
</style>
