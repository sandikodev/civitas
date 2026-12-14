import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { createInitialCity } from '../domain/seed';
import {
	AssetLibrary,
	gridToWorld,
	MODEL_KINDS,
	TILE_SIZE,
	worldToGridFloat,
	worldToTile
} from './assets';
import {
	LAYER_GOV_OVERLAY,
	LAYER_PICK,
	LAYER_PINS,
	LAYER_STREET_DETAIL,
	LAYER_WORLD,
	setLayerDeep
} from './layers';
import { CITIZEN_EYE_HEIGHT, CITIZEN_MAX_PICK_DISTANCE, CitizenRig, GovernorRig } from './rigs';
import { COUNCIL_HALL_GRID, WorldGraph, type PickTarget } from './worldGraph';

describe('CIVITAS Three.js Engine (layers, assets, rigs)', () => {
	test('exports exact layer constants and applies setLayerDeep recursively', () => {
		expect(LAYER_WORLD).toBe(0);
		expect(LAYER_GOV_OVERLAY).toBe(1);
		expect(LAYER_STREET_DETAIL).toBe(2);
		expect(LAYER_PICK).toBe(3);
		expect(LAYER_PINS).toBe(4);

		const parent = new THREE.Group();
		const child = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
		parent.add(child);
		setLayerDeep(parent, LAYER_PICK);
		expect(parent.layers.isEnabled(LAYER_PICK)).toBe(true);
		expect(parent.layers.isEnabled(LAYER_WORLD)).toBe(false);
		expect(child.layers.isEnabled(LAYER_PICK)).toBe(true);
		expect(child.layers.isEnabled(LAYER_WORLD)).toBe(false);
		child.geometry.dispose();
		(child.material as THREE.Material).dispose();
	});

	test('maps parcel coordinates at TILE_SIZE = 4m and builds procedural fallbacks for all 10 kinds', () => {
		expect(TILE_SIZE).toBe(4);
		const mapSize = 8;
		const c0 = gridToWorld(0, 0, mapSize);
		expect(c0).toEqual({ x: -14, z: -14 });
		const c4 = gridToWorld(4, 0, mapSize);
		expect(c4).toEqual({ x: 2, z: -14 });
		expect(worldToTile(c4.x, c4.z, mapSize)).toEqual({ gx: 4, gy: 0 });
		expect(worldToGridFloat(c4.x, c4.z, mapSize)).toEqual({ gx: 4.5, gy: 0.5 });

		const lib = new AssetLibrary('/models/');
		expect(MODEL_KINDS.length).toBe(10);
		for (const kind of MODEL_KINDS) {
			const inst = lib.instantiate(kind, LAYER_WORLD);
			expect(inst.children.length).toBeGreaterThan(0);
			if (kind === 'inspection_drone') {
				expect(inst.spinners.length).toBe(4);
			}
			lib.release(inst);
		}
		lib.dispose();
	});

	test('GovernorRig separates camera layers, rotates in 90-degree steps, and picks height-aware PICK colliders', () => {
		const world = createInitialCity();
		const gov = new GovernorRig(1280, 720);

		expect(gov.camera.layers.isEnabled(LAYER_WORLD)).toBe(true);
		expect(gov.camera.layers.isEnabled(LAYER_GOV_OVERLAY)).toBe(true);
		expect(gov.camera.layers.isEnabled(LAYER_PINS)).toBe(true);
		expect(gov.camera.layers.isEnabled(LAYER_STREET_DETAIL)).toBe(false);
		expect(gov.camera.layers.isEnabled(LAYER_PICK)).toBe(false);

		const posBefore = gov.camera.position.clone();
		gov.rotateStep(1);
		for (let i = 0; i < 60; i++) gov.update(0.05);
		expect(gov.camera.position.distanceTo(posBefore)).toBeGreaterThan(10);

		// Place a tall PICK collider at (4, 0) and focus on it
		gov.focusParcel(COUNCIL_HALL_GRID.gx, COUNCIL_HALL_GRID.gy, world.mapSize);
		for (let i = 0; i < 60; i++) gov.update(0.05);

		const chWorld = gridToWorld(COUNCIL_HALL_GRID.gx, COUNCIL_HALL_GRID.gy, world.mapSize);
		const pickMesh = new THREE.Mesh(
			new THREE.BoxGeometry(3.5, 5.2, 3.5),
			new THREE.MeshBasicMaterial({ visible: false })
		);
		pickMesh.position.set(chWorld.x, 2.6, chWorld.z);
		pickMesh.layers.set(LAYER_PICK);
		pickMesh.updateMatrixWorld();
		pickMesh.userData.pick = {
			kind: 'council_hall',
			gx: 4,
			gy: 0,
			label: 'Council Hall'
		} satisfies PickTarget;

		const rect = { left: 0, top: 0, width: 1280, height: 720 } as DOMRect;
		const hit = gov.pickAt(640, 360, rect, [pickMesh], world);
		expect(hit?.kind).toBe('council_hall');
		expect(hit?.gx).toBe(4);
		expect(hit?.gy).toBe(0);

		pickMesh.geometry.dispose();
		(pickMesh.material as THREE.Material).dispose();
	});

	test('CitizenRig walks at 1.68m eye height, collides with buildings except bridge, and raycasts within 10.5m', () => {
		const world = createInitialCity();
		const rig = new CitizenRig(1280, 720);
		rig.resetPose(world.mapSize);

		expect(rig.camera.position.y).toBeCloseTo(CITIZEN_EYE_HEIGHT, 2);
		expect(rig.camera.layers.isEnabled(LAYER_WORLD)).toBe(true);
		expect(rig.camera.layers.isEnabled(LAYER_STREET_DETAIL)).toBe(true);
		expect(rig.camera.layers.isEnabled(LAYER_PINS)).toBe(true);
		expect(rig.camera.layers.isEnabled(LAYER_GOV_OVERLAY)).toBe(false);
		expect(rig.camera.layers.isEnabled(LAYER_PICK)).toBe(false);

		// Walk south along road x=3 across Canal Span Bridge at (3, 5)
		// Spawn is at (3.5, 3.6); face due south (+Z) and walk across y=5 bridge
		rig.focusParcel(3, 5, world);
		const startPose = rig.getGridPose(world.mapSize);
		rig.setMoveInput(0, -1); // Forward
		for (let i = 0; i < 40; i++) rig.update(0.04, world);
		rig.setMoveInput(0, 0);
		const afterBridgePose = rig.getGridPose(world.mapSize);
		// Should have moved onto or across the bridge tile (3, 5) without being blocked
		expect(Math.hypot(afterBridgePose.x - startPose.x, afterBridgePose.y - startPose.y)).toBeGreaterThan(
			0.5
		);

		// Walk straight through the South doorway into hollow Council Hall at (4, 0),
		// stopping cleanly inside at the Governance Desk while West wall blocks penetration.
		rig.focusParcel(COUNCIL_HALL_GRID.gx, COUNCIL_HALL_GRID.gy, world);
		const chWorld = gridToWorld(COUNCIL_HALL_GRID.gx, COUNCIL_HALL_GRID.gy, world.mapSize);
		rig.setMoveInput(0, -1); // Forward straight through South doorway
		for (let i = 0; i < 80; i++) rig.update(0.04, world);
		rig.setMoveInput(0, 0);
		expect(rig.camera.position.z).toBeLessThan(chWorld.z + 1.4);
		expect(rig.camera.position.z).toBeGreaterThanOrEqual(chWorld.z - 0.5);

		// Strafe left against interior West wall -> wall collider holds citizen inside hall
		rig.setMoveInput(-1, 0);
		for (let i = 0; i < 40; i++) rig.update(0.04, world);
		rig.setMoveInput(0, 0);
		expect(rig.camera.position.x).toBeGreaterThan(chWorld.x - 1.68);

		// Aim directly at a nearby PICK collider (5m ahead) -> must hit within 10.5m
		const forward = new THREE.Vector3();
		rig.camera.getWorldDirection(forward);
		const nearBox = new THREE.Mesh(
			new THREE.BoxGeometry(2, 3, 2),
			new THREE.MeshBasicMaterial({ visible: false })
		);
		nearBox.position.copy(rig.camera.position).addScaledVector(forward, 5);
		nearBox.layers.set(LAYER_PICK);
		nearBox.updateMatrixWorld();
		nearBox.userData.pick = {
			kind: 'parcel',
			gx: 2,
			gy: 6,
			label: 'Clean Water Plant'
		} satisfies PickTarget;

		const nearHit = rig.raycastCrosshair([nearBox], world);
		expect(nearHit?.label).toBe('Clean Water Plant');

		// Move collider beyond 10.5m (e.g. 16m) and look up so ground isn't hit -> must return null
		rig.applyLookDelta(0, -400, 0.002); // Look upward into sky
		rig.camera.getWorldDirection(forward);
		nearBox.position.copy(rig.camera.position).addScaledVector(forward, CITIZEN_MAX_PICK_DISTANCE + 5);
		nearBox.updateMatrixWorld();
		const farHit = rig.raycastCrosshair([nearBox], world);
		expect(farHit).toBeNull();

		nearBox.geometry.dispose();
		(nearBox.material as THREE.Material).dispose();
	});

	test('WorldGraph incrementally syncs terrain, projects, Council Hall, drone, pins, and disposes cleanly', () => {
		const world = createInitialCity();
		const scene = new THREE.Scene();
		const lib = new AssetLibrary('/models/');
		const graph = new WorldGraph(scene, lib);

		graph.sync(world, 'city', { gx: 2, gy: 6 }, 'water');
		// Pickables = 2 Council Hall colliders (door + body) + 10 seeded projects
		expect(graph.getPickables().length).toBe(2 + world.projects.length);

		graph.setHoverTile({ gx: 4, gy: 0 });
		graph.update(0.016, 1.5);

		// Incremental patch: advance PRJ-004 from OnHold -> InvoiceMatched -> Completed
		const updated = {
			...world,
			projects: world.projects.map((p) =>
				p.id === 'PRJ-004' ? { ...p, state: 'InvoiceMatched' as const, dilemma: undefined } : p
			)
		};
		graph.sync(updated, 'audit', { gx: 2, gy: 6 }, 'water');
		graph.update(0.016, 2.0);
		expect(graph.getPickables().length).toBe(2 + updated.projects.length);

		graph.dispose();
		lib.dispose();
		expect(graph.getPickables().length).toBe(0);
	});
});
