import * as THREE from 'three';
import type { CityWorld } from '$lib/domain/types';
import {
	gridToWorld,
	PROJECT_HALF_FOOTPRINT,
	TILE_SIZE,
	worldToGridFloat,
	worldToTile
} from './assets';
import {
	LAYER_GOV_OVERLAY,
	LAYER_PICK,
	LAYER_PINS,
	LAYER_STREET_DETAIL,
	LAYER_WORLD
} from './layers';
import { COUNCIL_HALL_GRID, type PickTarget } from './worldGraph';

const GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const CENTER_NDC = new THREE.Vector2(0, 0);

export const CITIZEN_EYE_HEIGHT = 1.68;
export const CITIZEN_MAX_PICK_DISTANCE = 10.5;
const PLAYER_RADIUS = 0.42;
const WALK_SPEED_MPS = 5.4;

export interface CameraPose {
	position: THREE.Vector3;
	quaternion: THREE.Quaternion;
	fov: number;
}

function buildFallbackParcelTarget(gx: number, gy: number, world: CityWorld): PickTarget | null {
	if (gx < 0 || gy < 0 || gx >= world.mapSize || gy >= world.mapSize) return null;
	if (gx === COUNCIL_HALL_GRID.gx && gy === COUNCIL_HALL_GRID.gy) {
		return { kind: 'council_hall', gx, gy, label: 'Council Hall' };
	}
	const project = world.projects.find((p) => p.gridX === gx && p.gridY === gy);
	if (project) {
		return {
			kind: 'parcel',
			gx,
			gy,
			label: project.title,
			projectId: project.id
		};
	}
	const terrain = world.terrain[gy]?.[gx] ?? 'grass';
	const suffix =
		terrain === 'canal'
			? 'Canal'
			: terrain === 'road'
				? 'Roadway'
				: terrain === 'park'
					? 'Civic Park'
					: 'Open Parcel';
	return {
		kind: 'parcel',
		gx,
		gy,
		label: `${suffix} (${gx}, ${gy})`
	};
}

// =============================================================================================
// GovernorRig — Orthographic isometric camera with pan, wheel/pinch zoom, Q/E 90° rotation,
// and height-aware raycaster picking on PICK colliders + ground plane fallback.
// =============================================================================================

export class GovernorRig {
	readonly camera: THREE.OrthographicCamera;

	private aspect = 16 / 9;
	private frustumHeight = 25;
	private targetFrustumHeight = 25;

	private readonly target = new THREE.Vector3(0, 0, 0);
	private readonly desiredTarget = new THREE.Vector3(0, 0, 0);

	private azimuth = Math.PI / 4;
	private targetAzimuth = Math.PI / 4;
	private readonly elevation = Math.atan(1 / Math.SQRT2); // Classic isometric ~35.264°
	private readonly orbitDistance = 46;

	private readonly raycaster = new THREE.Raycaster();
	private readonly ndc = new THREE.Vector2();
	private readonly tmpHit = new THREE.Vector3();
	private readonly tmpRight = new THREE.Vector3();
	private readonly tmpForward = new THREE.Vector3();

	constructor(width: number, height: number) {
		this.aspect = Math.max(width, 1) / Math.max(height, 1);
		this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 220);

		// Governor camera sees LAYER_WORLD + LAYER_GOV_OVERLAY + LAYER_PINS (never LAYER_STREET_DETAIL/PICK)
		this.camera.layers.disableAll();
		this.camera.layers.enable(LAYER_WORLD);
		this.camera.layers.enable(LAYER_GOV_OVERLAY);
		this.camera.layers.enable(LAYER_PINS);

		this.raycaster.layers.set(LAYER_PICK);

		this.resetView(width, true);
		this.applyTransform();
	}

	resize(width: number, height: number): void {
		this.aspect = Math.max(width, 1) / Math.max(height, 1);
		this.updateProjection();
	}

	private updateProjection(): void {
		const halfH = this.frustumHeight / 2;
		const halfW = halfH * this.aspect;
		this.camera.left = -halfW;
		this.camera.right = halfW;
		this.camera.top = halfH;
		this.camera.bottom = -halfH;
		this.camera.updateProjectionMatrix();
	}

	private applyTransform(): void {
		const horiz = this.orbitDistance * Math.cos(this.elevation);
		const vert = this.orbitDistance * Math.sin(this.elevation);
		this.camera.position.set(
			this.target.x + horiz * Math.sin(this.azimuth),
			this.target.y + vert,
			this.target.z + horiz * Math.cos(this.azimuth)
		);
		this.camera.lookAt(this.target);
		this.camera.updateMatrixWorld();
	}

	resetView(viewportWidth = 1280, immediate = false): void {
		const baseFrustum = viewportWidth < 640 ? 38 : viewportWidth <= 1120 ? 31 : 25;
		this.targetFrustumHeight = baseFrustum;
		this.desiredTarget.set(0, 0, 0);
		this.targetAzimuth = Math.PI / 4;
		if (immediate) {
			this.frustumHeight = baseFrustum;
			this.target.copy(this.desiredTarget);
			this.azimuth = this.targetAzimuth;
			this.updateProjection();
			this.applyTransform();
		}
	}

	/** Factor > 1 zooms IN (smaller frustum), factor < 1 zooms OUT (larger frustum). */
	adjustZoom(factor: number): void {
		if (factor <= 0) return;
		this.targetFrustumHeight = THREE.MathUtils.clamp(this.targetFrustumHeight / factor, 9.5, 56);
	}

	/** Rotate azimuth by +90° (E) or -90° (Q). */
	rotateStep(dir: -1 | 1): void {
		this.targetAzimuth += dir * (Math.PI / 2);
	}

	panByPixels(dx: number, dy: number, viewportHeight: number, mapSize = 8): void {
		const vh = Math.max(viewportHeight, 1);
		const worldPerPx = this.frustumHeight / vh;

		// Screen right projected on XZ plane
		this.tmpRight.set(Math.cos(this.azimuth), 0, -Math.sin(this.azimuth));
		// Screen up projected on XZ plane (accounts for isometric foreshortening)
		const sinElev = Math.max(0.35, Math.sin(this.elevation));
		this.tmpForward.set(-Math.sin(this.azimuth), 0, -Math.cos(this.azimuth));

		this.desiredTarget.addScaledVector(this.tmpRight, -dx * worldPerPx);
		this.desiredTarget.addScaledVector(this.tmpForward, (dy * worldPerPx) / sinElev);

		const limit = (mapSize * TILE_SIZE) / 2 + 4;
		this.desiredTarget.x = THREE.MathUtils.clamp(this.desiredTarget.x, -limit, limit);
		this.desiredTarget.z = THREE.MathUtils.clamp(this.desiredTarget.z, -limit, limit);
	}

	focusParcel(gx: number, gy: number, mapSize: number): void {
		const pos = gridToWorld(gx, gy, mapSize);
		this.desiredTarget.set(pos.x, 0, pos.z);
		if (this.targetFrustumHeight > 22) {
			this.targetFrustumHeight = 20;
		}
	}

	update(dt: number): void {
		const alpha = 1 - Math.exp(-Math.min(dt, 0.1) * 11);
		this.target.lerp(this.desiredTarget, alpha);
		this.frustumHeight = THREE.MathUtils.lerp(this.frustumHeight, this.targetFrustumHeight, alpha);
		this.azimuth = THREE.MathUtils.lerp(this.azimuth, this.targetAzimuth, alpha);
		this.updateProjection();
		this.applyTransform();
	}

	pickAt(
		clientX: number,
		clientY: number,
		rect: DOMRect,
		pickables: THREE.Object3D[],
		world: CityWorld
	): PickTarget | null {
		if (rect.width <= 0 || rect.height <= 0) return null;
		this.ndc.set(
			((clientX - rect.left) / rect.width) * 2 - 1,
			-((clientY - rect.top) / rect.height) * 2 + 1
		);
		this.raycaster.layers.set(LAYER_PICK);
		this.raycaster.setFromCamera(this.ndc, this.camera);

		// 1. Height-aware PICK colliders first (tall buildings intercept clicks accurately)
		const hits = this.raycaster.intersectObjects(pickables, false);
		if (hits.length > 0) {
			const payload = hits[0].object.userData.pick as PickTarget | undefined;
			if (payload) return payload;
		}

		// 2. Ground plane fallback for empty terrain tiles
		if (this.raycaster.ray.intersectPlane(GROUND_PLANE, this.tmpHit) !== null) {
			const { gx, gy } = worldToTile(this.tmpHit.x, this.tmpHit.z, world.mapSize);
			return buildFallbackParcelTarget(gx, gy, world);
		}
		return null;
	}

	getTransitionPose(): CameraPose {
		// Position closer along the iso view axis so a 28° perspective camera matches framing cleanly
		const dir = new THREE.Vector3().subVectors(this.camera.position, this.target).normalize();
		const dist = Math.max(18, this.frustumHeight * 1.45);
		const pos = this.target.clone().addScaledVector(dir, dist);
		return {
			position: pos,
			quaternion: this.camera.quaternion.clone(),
			fov: 32
		};
	}
}

// =============================================================================================
// CitizenRig — First-person PerspectiveCamera at 1.68m eye height, WASD/Arrows + virtual D-Pad,
// Pointer Lock + drag-look fallback, AABB collision (bridge walkable), 10.5m crosshair raycast.
// =============================================================================================

export class CitizenRig {
	readonly camera: THREE.PerspectiveCamera;

	private readonly pos = new THREE.Vector3(-2.0, CITIZEN_EYE_HEIGHT, -1.6);
	private currentEyeY = CITIZEN_EYE_HEIGHT;
	private stridePhase = 0;
	private velX = 0;
	private velZ = 0;
	private yaw = Math.PI - 0.12; // Three.js YXZ yaw: PI looks +Z (south toward bridge & water plant)
	private pitch = -0.04;

	private readonly keys = new Set<string>();
	private virtualDx = 0;
	private virtualDz = 0;

	private readonly raycaster = new THREE.Raycaster();
	private readonly tmpHit = new THREE.Vector3();
	private readonly tmpForward = new THREE.Vector3();
	private readonly tmpRight = new THREE.Vector3();

	constructor(width: number, height: number) {
		const aspect = Math.max(width, 1) / Math.max(height, 1);
		this.camera = new THREE.PerspectiveCamera(62, aspect, 0.12, 160);
		this.camera.rotation.order = 'YXZ';

		// Citizen camera sees LAYER_WORLD + LAYER_STREET_DETAIL + LAYER_PINS (never LAYER_GOV_OVERLAY/PICK)
		this.camera.layers.disableAll();
		this.camera.layers.enable(LAYER_WORLD);
		this.camera.layers.enable(LAYER_STREET_DETAIL);
		this.camera.layers.enable(LAYER_PINS);

		this.raycaster.layers.set(LAYER_PICK);
		this.raycaster.near = 0.1;
		this.raycaster.far = CITIZEN_MAX_PICK_DISTANCE;

		this.syncCamera();
	}

	resize(width: number, height: number): void {
		this.camera.aspect = Math.max(width, 1) / Math.max(height, 1);
		this.camera.updateProjectionMatrix();
	}

	resetPose(mapSize = 8): void {
		// Central road avenue (3.5, 3.6) facing south toward bridge, solar grid, and water plant
		const startX = (3.5 - mapSize / 2) * TILE_SIZE;
		const startZ = (3.6 - mapSize / 2) * TILE_SIZE;
		this.pos.set(startX, CITIZEN_EYE_HEIGHT, startZ);
		this.currentEyeY = CITIZEN_EYE_HEIGHT;
		this.yaw = Math.PI - 0.12;
		this.pitch = -0.04;
		this.syncCamera();
	}

	setKey(code: string, down: boolean): void {
		if (down) this.keys.add(code);
		else this.keys.delete(code);
	}

	clearKeys(): void {
		this.keys.clear();
		this.virtualDx = 0;
		this.virtualDz = 0;
		this.velX = 0;
		this.velZ = 0;
	}

	/**
	 * Virtual D-Pad input in camera-local XZ coordinates:
	 * dx: -1 left, +1 right; dz: -1 forward, +1 backward.
	 */
	setMoveInput(dx: number, dz: number): void {
		this.virtualDx = THREE.MathUtils.clamp(dx, -1, 1);
		this.virtualDz = THREE.MathUtils.clamp(dz, -1, 1);
	}

	applyLookDelta(deltaX: number, deltaY: number, sensitivity = 0.0028): void {
		this.yaw -= deltaX * sensitivity;
		this.pitch = THREE.MathUtils.clamp(this.pitch - deltaY * sensitivity, -1.25, 1.25);
		this.syncCamera();
	}

	/** Place citizen at a clear vantage facing the requested parcel. */
	focusParcel(gx: number, gy: number, world: CityWorld): void {
		const target = gridToWorld(gx, gy, world.mapSize);
		const candidates: Array<[number, number]> = [
			[0, 3.2],
			[0, -3.2],
			[3.2, 0],
			[-3.2, 0],
			[2.8, 2.8],
			[-2.8, 2.8]
		];
		for (const [ox, oz] of candidates) {
			const cx = target.x + ox;
			const cz = target.z + oz;
			if (!this.isBlocked(cx, cz, world)) {
				this.pos.x = cx;
				this.pos.z = cz;
				// Aim camera toward target center
				const dx = target.x - cx;
				const dz = target.z - cz;
				this.yaw = Math.atan2(-dx, -dz);
				this.pitch = -0.06;
				this.syncCamera();
				return;
			}
		}
	}

	update(dt: number, world: CityWorld, reduceMotion = false): boolean {
		const clampedDt = Math.min(dt, 0.05);

		let localX = this.virtualDx;
		let localZ = this.virtualDz;

		if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) localZ -= 1;
		if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) localZ += 1;
		if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) localX -= 1;
		if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) localX += 1;

		let moved = false;
		const len = Math.hypot(localX, localZ);
		let desiredVx = 0;
		let desiredVz = 0;
		if (len > 1e-4) {
			const scale = len > 1 ? 1 / len : 1;
			const sx = localX * scale;
			const sz = localZ * scale;

			// Forward along ground (-sin(yaw), 0, -cos(yaw)), Right along ground (cos(yaw), 0, -sin(yaw))
			this.tmpForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
			this.tmpRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

			desiredVx = (this.tmpRight.x * sx - this.tmpForward.x * sz) * WALK_SPEED_MPS;
			desiredVz = (this.tmpRight.z * sx - this.tmpForward.z * sz) * WALK_SPEED_MPS;
		}

		// Smooth gait inertia (rapid start, zero instant snapping)
		const accelAlpha = 1 - Math.exp(-clampedDt * 14);
		this.velX = THREE.MathUtils.lerp(this.velX, desiredVx, accelAlpha);
		this.velZ = THREE.MathUtils.lerp(this.velZ, desiredVz, accelAlpha);
		const actualSpeed = Math.hypot(this.velX, this.velZ);

		if (actualSpeed > 0.05) {
			const moveX = this.velX * clampedDt;
			const moveZ = this.velZ * clampedDt;

			// Axis-separated AABB sliding
			const nextX = this.pos.x + moveX;
			if (!this.isBlocked(nextX, this.pos.z, world)) {
				this.pos.x = nextX;
				moved = true;
			} else {
				this.velX = 0;
			}
			const nextZ = this.pos.z + moveZ;
			if (!this.isBlocked(this.pos.x, nextZ, world)) {
				this.pos.z = nextZ;
				moved = true;
			} else {
				this.velZ = 0;
			}
		}

		// Gently elevate camera on bridge + subtle walking stride head-bob
		const tile = worldToTile(this.pos.x, this.pos.z, world.mapSize);
		const onBridge = world.projects.some(
			(p) => p.blueprint === 'bridge' && p.gridX === tile.gx && p.gridY === tile.gy
		);
		const baseEyeY = onBridge ? CITIZEN_EYE_HEIGHT + 0.36 : CITIZEN_EYE_HEIGHT;
		const yAlpha = 1 - Math.exp(-clampedDt * 10);
		this.currentEyeY = THREE.MathUtils.lerp(this.currentEyeY, baseEyeY, yAlpha);

		if (moved && !reduceMotion) {
			this.stridePhase += actualSpeed * clampedDt * 1.9;
			this.pos.y = this.currentEyeY + Math.sin(this.stridePhase) * 0.036;
		} else {
			this.pos.y = this.currentEyeY;
		}

		this.syncCamera();
		return moved;
	}

	private isBlocked(wx: number, wz: number, world: CityWorld): boolean {
		const halfWorld = (world.mapSize * TILE_SIZE) / 2;
		const margin = PLAYER_RADIUS + 0.25;
		if (
			wx < -halfWorld + margin ||
			wx > halfWorld - margin ||
			wz < -halfWorld + margin ||
			wz > halfWorld - margin
		) {
			return true;
		}

		// Enterable hollow Council Hall at (4, 0): 4 perimeter walls + 1.4m South doorway + interior desk
		const ch = gridToWorld(COUNCIL_HALL_GRID.gx, COUNCIL_HALL_GRID.gy, world.mapSize);
		const wallHalf = 1.68;
		const wallPad = 0.16 + PLAYER_RADIUS;
		const dx = wx - ch.x;
		const dz = wz - ch.z;
		if (Math.abs(dx) < wallHalf + wallPad && Math.abs(dz) < wallHalf + wallPad) {
			// West & East walls
			if (Math.abs(dx + wallHalf) < wallPad || Math.abs(dx - wallHalf) < wallPad) return true;
			// North wall
			if (Math.abs(dz + wallHalf) < wallPad) return true;
			// South wall with 1.4m center doorway left clear (|dx| < 0.42 allows 0.42m radius walker)
			if (Math.abs(dz - wallHalf) < wallPad && Math.abs(dx) >= 0.42) return true;
			// Interior Governance Desk near North end
			if (Math.abs(dx) < 0.82 && Math.abs(dz + 0.62) < 0.48) return true;
		}

		// Project footprints AABB — EXCEPT bridge (walkable)
		const prjLimit = PROJECT_HALF_FOOTPRINT + PLAYER_RADIUS;
		for (const prj of world.projects) {
			if (prj.blueprint === 'bridge') continue;
			const c = gridToWorld(prj.gridX, prj.gridY, world.mapSize);
			if (Math.abs(wx - c.x) < prjLimit && Math.abs(wz - c.z) < prjLimit) {
				return true;
			}
		}

		// Non-bridged canal water tiles are not walkable
		const tile = worldToTile(wx, wz, world.mapSize);
		if (
			tile.gx >= 0 &&
			tile.gy >= 0 &&
			tile.gx < world.mapSize &&
			tile.gy < world.mapSize &&
			world.terrain[tile.gy]?.[tile.gx] === 'canal'
		) {
			const hasBridge = world.projects.some(
				(p) => p.blueprint === 'bridge' && p.gridX === tile.gx && p.gridY === tile.gy
			);
			if (!hasBridge) return true;
		}

		return false;
	}

	private syncCamera(): void {
		this.camera.position.copy(this.pos);
		this.camera.rotation.y = this.yaw;
		this.camera.rotation.x = this.pitch;
		this.camera.rotation.z = 0;
		this.camera.updateMatrixWorld();
	}

	/** Center-screen crosshair raycast returning nearest targeted parcel/council_hall within 10.5m. */
	raycastCrosshair(pickables: THREE.Object3D[], world: CityWorld): PickTarget | null {
		this.raycaster.layers.set(LAYER_PICK);
		this.raycaster.near = 0.1;
		this.raycaster.far = CITIZEN_MAX_PICK_DISTANCE;
		this.raycaster.setFromCamera(CENTER_NDC, this.camera);

		const hits = this.raycaster.intersectObjects(pickables, false);
		if (hits.length > 0 && hits[0].distance <= CITIZEN_MAX_PICK_DISTANCE) {
			const payload = hits[0].object.userData.pick as PickTarget | undefined;
			if (payload) return payload;
		}

		// Ground plane fallback within 10.5m for open parcels
		if (this.raycaster.ray.intersectPlane(GROUND_PLANE, this.tmpHit) !== null) {
			if (this.camera.position.distanceTo(this.tmpHit) <= CITIZEN_MAX_PICK_DISTANCE) {
				const { gx, gy } = worldToTile(this.tmpHit.x, this.tmpHit.z, world.mapSize);
				return buildFallbackParcelTarget(gx, gy, world);
			}
		}

		return null;
	}

	/** Tile-space pose for minimap/compass: x,y in [0, mapSize], yaw 0=+X east, PI/2=+Z south. */
	getGridPose(mapSize: number): { x: number; y: number; yaw: number } {
		const g = worldToGridFloat(this.pos.x, this.pos.z, mapSize);
		const fx = -Math.sin(this.yaw);
		const fz = -Math.cos(this.yaw);
		return {
			x: g.gx,
			y: g.gy,
			yaw: Math.atan2(fz, fx)
		};
	}

	getTransitionPose(): CameraPose {
		return {
			position: this.camera.position.clone(),
			quaternion: this.camera.quaternion.clone(),
			fov: this.camera.fov
		};
	}
}
