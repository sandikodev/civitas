import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { BlueprintKind } from '$lib/domain/types';
import { LAYER_WORLD, setLayerDeep } from './layers';

/** One parcel is 4 meters wide. */
export const TILE_SIZE = 4;

export type ModelKind = BlueprintKind | 'council_hall' | 'inspection_drone';

export const MODEL_KINDS: ModelKind[] = [
	'water',
	'clinic',
	'lighting',
	'drainage',
	'school',
	'bridge',
	'sanitation',
	'road',
	'council_hall',
	'inspection_drone'
];

/** Nominal full-height (meters) of each model; used for pick colliders and walkability. */
export const MODEL_HEIGHT: Record<ModelKind, number> = {
	water: 2.9,
	clinic: 3.3,
	lighting: 3.9,
	drainage: 0.25,
	school: 4.4,
	bridge: 1.5,
	sanitation: 2.3,
	road: 0.15,
	council_hall: 5.2,
	inspection_drone: 0.5
};

/** Footprint (meters, longest side) the GLB is fit to so it sits inside one parcel. */
const MODEL_FOOTPRINT: Record<ModelKind, number> = {
	water: 3.1,
	clinic: 3.1,
	lighting: 3.1,
	drainage: 3.1,
	school: 3.1,
	bridge: 3.9,
	sanitation: 3.1,
	road: 3.3,
	council_hall: 3.5,
	inspection_drone: 1.1
};

/** Half-size (meters) of the solid collision/pick footprint of a project. */
export const PROJECT_HALF_FOOTPRINT = 1.5;
export const COUNCIL_HALL_HALF_FOOTPRINT = 1.75;

export function gridToWorld(gx: number, gy: number, mapSize: number): { x: number; z: number } {
	return {
		x: (gx - mapSize / 2 + 0.5) * TILE_SIZE,
		z: (gy - mapSize / 2 + 0.5) * TILE_SIZE
	};
}

/** World meters -> fractional tile coordinates (tile centers are at gx + 0.5). */
export function worldToGridFloat(x: number, z: number, mapSize: number): { gx: number; gy: number } {
	return { gx: x / TILE_SIZE + mapSize / 2, gy: z / TILE_SIZE + mapSize / 2 };
}

export function worldToTile(x: number, z: number, mapSize: number): { gx: number; gy: number } {
	const g = worldToGridFloat(x, z, mapSize);
	return { gx: Math.floor(g.gx), gy: Math.floor(g.gy) };
}

// ---------------------------------------------------------------------------------------------
// ModelInstance: a placeholder Group that holds the procedural fallback immediately and is
// swapped for the loaded GLB (if one exists) without the caller having to do anything.
// ---------------------------------------------------------------------------------------------

export class ModelInstance extends THREE.Group {
	readonly kind: ModelKind;
	/** Objects that should spin every frame (drone rotors). */
	spinners: THREE.Object3D[] = [];
	/** True once the GLB (not the fallback) is displayed. */
	fromGlb = false;
	private readonly layer: number;
	private content: THREE.Object3D | null = null;

	constructor(kind: ModelKind, layer: number) {
		super();
		this.kind = kind;
		this.layer = layer;
		this.name = `model:${kind}`;
	}

	setContent(next: THREE.Object3D, fromGlb: boolean): void {
		if (this.content) this.remove(this.content);
		this.content = next;
		this.fromGlb = fromGlb;
		setLayerDeep(next, this.layer);
		next.traverse((o) => {
			if ((o as THREE.Mesh).isMesh) {
				o.castShadow = true;
				o.receiveShadow = true;
			}
		});
		this.add(next);
		const spin: THREE.Object3D[] = [];
		next.traverse((o) => {
			if (o.userData.spin) spin.push(o);
		});
		this.spinners = spin;
	}
}

// ---------------------------------------------------------------------------------------------
// Procedural fallback builder (shared, cached geometries/materials; disposed by the library).
// ---------------------------------------------------------------------------------------------

class FallbackBuilder {
	private geoms = new Map<string, THREE.BufferGeometry>();
	private mats = new Map<string, THREE.Material>();

	mat(color: number, opts: { emissive?: number; emissiveIntensity?: number; roughness?: number; metalness?: number; opacity?: number } = {}): THREE.MeshStandardMaterial {
		const key = `${color}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? ''}|${opts.roughness ?? ''}|${opts.metalness ?? ''}|${opts.opacity ?? ''}`;
		let m = this.mats.get(key) as THREE.MeshStandardMaterial | undefined;
		if (!m) {
			m = new THREE.MeshStandardMaterial({
				color,
				roughness: opts.roughness ?? 0.82,
				metalness: opts.metalness ?? 0.05,
				emissive: opts.emissive ?? 0x000000,
				emissiveIntensity: opts.emissiveIntensity ?? 1,
				transparent: opts.opacity !== undefined && opts.opacity < 1,
				opacity: opts.opacity ?? 1
			});
			this.mats.set(key, m);
		}
		return m;
	}

	private geo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
		let g = this.geoms.get(key);
		if (!g) {
			g = make();
			this.geoms.set(key, g);
		}
		return g;
	}

	box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
		const m = new THREE.Mesh(this.geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), mat);
		m.position.set(x, y + h / 2, z);
		return m;
	}

	cyl(rt: number, rb: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0, seg = 16): THREE.Mesh {
		const m = new THREE.Mesh(this.geo(`c${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), mat);
		m.position.set(x, y + h / 2, z);
		return m;
	}

	sphere(r: number, mat: THREE.Material, x = 0, y = 0, z = 0, half = false): THREE.Mesh {
		const m = new THREE.Mesh(
			this.geo(`s${r},${half}`, () =>
				half
					? new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)
					: new THREE.SphereGeometry(r, 16, 12)
			),
			mat
		);
		m.position.set(x, y + (half ? 0 : r), z);
		return m;
	}

	/** Gable prism: triangle cross-section in XY (width w, height h), extruded along Z (depth d). */
	prism(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
		const g = this.geo(`p${w},${h},${d}`, () => {
			const s = new THREE.Shape();
			s.moveTo(-w / 2, 0);
			s.lineTo(w / 2, 0);
			s.lineTo(0, h);
			s.closePath();
			const e = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
			e.translate(0, 0, -d / 2);
			return e;
		});
		const m = new THREE.Mesh(g, mat);
		m.position.set(x, y, z);
		return m;
	}

	build(kind: ModelKind): THREE.Group {
		const g = new THREE.Group();
		switch (kind) {
			case 'water':
				this.water(g);
				break;
			case 'clinic':
				this.clinic(g);
				break;
			case 'lighting':
				this.lighting(g);
				break;
			case 'drainage':
				this.drainage(g);
				break;
			case 'school':
				this.school(g);
				break;
			case 'bridge':
				this.bridge(g);
				break;
			case 'sanitation':
				this.sanitation(g);
				break;
			case 'road':
				this.road(g);
				break;
			case 'council_hall':
				this.councilHall(g);
				break;
			case 'inspection_drone':
				this.drone(g);
				break;
		}
		return g;
	}

	// Water Plant: twin tanks, low pump house, canal intake pipe, tap stand.
	private water(g: THREE.Group): void {
		const steel = this.mat(0x9db4c4, { metalness: 0.45, roughness: 0.4 });
		const dome = this.mat(0x5c7c94, { metalness: 0.5, roughness: 0.35 });
		const concrete = this.mat(0xb9bdc2);
		const pipe = this.mat(0x2b6cb0, { metalness: 0.3, roughness: 0.45 });
		g.add(this.cyl(0.8, 0.8, 2.3, steel, -0.8, 0, -0.55, 24));
		g.add(this.sphere(0.8, dome, -0.8, 2.3, -0.55, true));
		g.add(this.cyl(0.8, 0.8, 2.3, steel, 0.8, 0, -0.55, 24));
		g.add(this.sphere(0.8, dome, 0.8, 2.3, -0.55, true));
		g.add(this.box(2.8, 0.9, 0.9, concrete, 0, 0, 1.0));
		g.add(this.box(2.9, 0.1, 1.0, this.mat(0x6b7280), 0, 0.9, 1.0));
		const intake = this.cyl(0.14, 0.14, 2.6, pipe, 0, 0.35, 0.2, 12);
		intake.rotation.x = Math.PI / 2;
		intake.position.set(0, 0.45, -0.1);
		g.add(intake);
		g.add(this.cyl(0.05, 0.05, 0.9, pipe, 1.2, 0, 1.6, 8));
		g.add(this.box(0.28, 0.1, 0.28, this.mat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.4 }), 1.2, 0.9, 1.6));
	}

	// Health Post: gabled clinic with a red cross.
	private clinic(g: THREE.Group): void {
		const wall = this.mat(0xf1f5f9);
		const roof = this.mat(0x9a3412);
		const red = this.mat(0xdc2626, { emissive: 0x7f1d1d, emissiveIntensity: 0.35 });
		const glass = this.mat(0x7dd3fc, { metalness: 0.3, roughness: 0.2 });
		g.add(this.box(2.7, 1.9, 2.1, wall, 0, 0.1, 0));
		g.add(this.box(2.9, 0.1, 2.3, this.mat(0x94a3b8), 0, 0, 0));
		g.add(this.prism(3.0, 1.0, 2.4, roof, 0, 2.0, 0));
		g.add(this.box(0.9, 1.2, 0.05, this.mat(0x0f766e), 0, 0.1, 1.07));
		g.add(this.box(0.6, 0.5, 0.05, glass, -0.95, 0.9, 1.07));
		g.add(this.box(0.6, 0.5, 0.05, glass, 0.95, 0.9, 1.07));
		g.add(this.box(0.7, 0.2, 0.06, red, 0, 2.05, 1.08));
		g.add(this.box(0.2, 0.7, 0.06, red, 0, 1.8, 1.08));
	}

	// Solar Lamps: four slim poles with panels and warm heads.
	private lighting(g: THREE.Group): void {
		const pole = this.mat(0x475569, { metalness: 0.6, roughness: 0.4 });
		const panel = this.mat(0x1e3a8a, { metalness: 0.5, roughness: 0.25 });
		const lamp = this.mat(0xfde68a, { emissive: 0xfbbf24, emissiveIntensity: 1.2 });
		for (const [x, z] of [
			[-1.2, -1.2],
			[1.2, -1.2],
			[-1.2, 1.2],
			[1.2, 1.2]
		] as const) {
			g.add(this.cyl(0.06, 0.08, 3.4, pole, x, 0, z, 10));
			g.add(this.box(0.55, 0.05, 0.4, panel, x, 3.45, z));
			const head = this.box(0.3, 0.12, 0.3, lamp, x, 3.28, z);
			head.userData.lampHead = true;
			g.add(head);
			g.add(this.box(0.3, 0.1, 0.3, this.mat(0x334155), x, 0, z));
		}
	}

	// Culvert: concrete slab with a recessed drainage grate.
	private drainage(g: THREE.Group): void {
		const slab = this.mat(0x9ca3af);
		const dark = this.mat(0x111827);
		const bar = this.mat(0x4b5563, { metalness: 0.7, roughness: 0.4 });
		g.add(this.box(3.0, 0.12, 3.0, slab, 0, 0, 0));
		g.add(this.box(2.2, 0.04, 1.2, dark, 0, 0.08, 0));
		for (let i = -4; i <= 4; i++) g.add(this.box(0.06, 0.06, 1.2, bar, i * 0.25, 0.1, 0));
		g.add(this.box(0.3, 0.25, 0.3, slab, -1.2, 0.0, 1.2));
	}

	// School Wing: two-storey block with a window grid, roof slab and a flag.
	private school(g: THREE.Group): void {
		const wall = this.mat(0xfcd9a8);
		const trim = this.mat(0xb45309);
		const win = this.mat(0x38bdf8, { metalness: 0.3, roughness: 0.25 });
		g.add(this.box(3.0, 2.9, 1.7, wall, 0, 0, -0.1));
		g.add(this.box(3.2, 0.18, 1.9, trim, 0, 2.9, -0.1));
		for (const y of [0.5, 1.8]) {
			for (let i = -2; i <= 2; i++) {
				g.add(this.box(0.38, 0.5, 0.05, win, i * 0.55, y, 0.76));
			}
		}
		g.add(this.box(0.6, 0.9, 0.06, this.mat(0x7c2d12), 0, 0, 0.77));
		g.add(this.cyl(0.03, 0.03, 1.3, this.mat(0xe5e7eb), 1.3, 3.08, 0.5, 8));
		g.add(this.box(0.5, 0.16, 0.02, this.mat(0xdc2626, { emissive: 0x7f1d1d, emissiveIntensity: 0.3 }), 1.55, 4.11, 0.5));
		g.add(this.box(0.5, 0.16, 0.02, this.mat(0xf8fafc), 1.55, 3.95, 0.5));
	}

	// Span Bridge: raised walkable deck + piers + railings. Spans the full tile along Z.
	private bridge(g: THREE.Group): void {
		const deck = this.mat(0x8b7d6b);
		const rail = this.mat(0xf59e0b, { metalness: 0.3 });
		const pier = this.mat(0x6b7280);
		g.add(this.box(2.2, 0.22, 3.9, deck, 0, 0.18, 0));
		for (const z of [-1.6, 1.6]) {
			for (const x of [-0.8, 0.8]) g.add(this.box(0.35, 0.9, 0.35, pier, x, -0.55, z));
		}
		for (const x of [-1.05, 1.05]) {
			g.add(this.box(0.08, 0.08, 3.9, rail, x, 1.0, 0));
			g.add(this.box(0.08, 0.08, 3.9, rail, x, 0.62, 0));
			for (let i = -3; i <= 3; i++) g.add(this.box(0.07, 0.8, 0.07, rail, x, 0.4, i * 0.6));
		}
	}

	// Waste Bay: three-sided concrete bay, covered, with green and grey bins.
	private sanitation(g: THREE.Group): void {
		const wall = this.mat(0xa8a29e);
		const green = this.mat(0x15803d);
		const grey = this.mat(0x57534e);
		const roof = this.mat(0x1f2937);
		g.add(this.box(3.0, 0.1, 2.6, this.mat(0x78716c), 0, 0, 0));
		g.add(this.box(3.0, 1.5, 0.18, wall, 0, 0.1, -1.2));
		g.add(this.box(0.18, 1.5, 2.4, wall, -1.4, 0.1, 0));
		g.add(this.box(0.18, 1.5, 2.4, wall, 1.4, 0.1, 0));
		g.add(this.box(0.9, 0.95, 0.8, green, -0.8, 0.1, -0.5));
		g.add(this.box(0.9, 0.95, 0.8, grey, 0.2, 0.1, -0.5));
		g.add(this.box(0.7, 0.7, 0.7, this.mat(0xca8a04), 1.0, 0.1, 0.5));
		g.add(this.box(0.5, 0.65, 0.5, green, -0.9, 0.1, 0.6));
		g.add(this.box(3.2, 0.1, 2.8, roof, 0, 1.75, -0.05));
		for (const [x, z] of [
			[-1.45, 1.2],
			[1.45, 1.2]
		] as const) {
			g.add(this.cyl(0.05, 0.05, 1.7, roof, x, 0.05, z, 8));
		}
	}

	// Paved Lot: asphalt slab with parking bays and cones.
	private road(g: THREE.Group): void {
		const asphalt = this.mat(0x374151);
		const line = this.mat(0xf8fafc);
		g.add(this.box(3.3, 0.1, 3.3, asphalt, 0, 0, 0));
		for (let i = -1; i <= 1; i++) g.add(this.box(0.08, 0.02, 1.2, line, i * 0.9 - 0.45, 0.1, -0.9));
		g.add(this.box(2.7, 0.02, 0.08, line, 0, 0.1, 0.1));
		const cone = new THREE.Mesh(this.geo('cone', () => new THREE.ConeGeometry(0.14, 0.38, 10)), this.mat(0xf97316));
		cone.position.set(1.2, 0.29, 1.2);
		g.add(cone);
		const cone2 = cone.clone();
		cone2.position.set(-1.2, 0.29, 1.2);
		g.add(cone2);
	}

	// Council Hall: stepped plinth, columns, pediment, double door, small cupola and flag.
	private councilHall(g: THREE.Group): void {
		const stone = this.mat(0xe7e0d2);
		const dark = this.mat(0xcfc6b4);
		const roof = this.mat(0x7f1d1d);
		const gold = this.mat(0xd4a017, { metalness: 0.7, roughness: 0.3, emissive: 0x6b4e00, emissiveIntensity: 0.25 });
		const door = this.mat(0x4a2c17);
		g.add(this.box(3.5, 0.2, 3.1, dark, 0, 0, 0));
		g.add(this.box(3.2, 0.2, 2.8, stone, 0, 0.2, -0.05));
		g.add(this.box(2.9, 2.7, 2.0, stone, 0, 0.4, -0.35));
		for (const x of [-1.2, -0.4, 0.4, 1.2]) g.add(this.cyl(0.12, 0.13, 2.7, stone, x, 0.4, 1.0, 12));
		g.add(this.box(3.1, 0.25, 0.7, dark, 0, 3.1, 0.95));
		g.add(this.prism(3.3, 0.8, 0.8, roof, 0, 3.35, 0.95));
		g.add(this.box(3.1, 0.2, 2.3, roof, 0, 3.1, -0.35));
		const doorMesh = this.box(0.9, 1.5, 0.08, door, 0, 0.4, 0.68);
		doorMesh.userData.isDoor = true;
		g.add(doorMesh);
		g.add(this.box(0.06, 0.1, 0.1, gold, 0.28, 1.1, 0.74));
		g.add(this.box(0.06, 0.1, 0.1, gold, -0.28, 1.1, 0.74));
		g.add(this.box(0.9, 0.12, 0.1, gold, 0, 2.05, 0.75));
		g.add(this.cyl(0.45, 0.55, 0.5, stone, 0, 3.3, -0.35, 16));
		g.add(this.sphere(0.45, gold, 0, 3.8, -0.35, true));
		g.add(this.cyl(0.025, 0.025, 1.0, this.mat(0xe5e7eb), 0, 4.2, -0.35, 6));
		g.add(this.box(0.5, 0.3, 0.02, this.mat(0xdc2626, { emissive: 0x7f1d1d, emissiveIntensity: 0.3 }), 0.27, 4.9, -0.35));
	}

	// Inspection Drone: quadcopter with 4 spinning rotors, camera ball and LEDs.
	private drone(g: THREE.Group): void {
		const body = this.mat(0x1f2937, { metalness: 0.5, roughness: 0.35 });
		const arm = this.mat(0x374151, { metalness: 0.4 });
		const rotor = this.mat(0x93c5fd, { opacity: 0.45, roughness: 0.2 });
		g.add(this.box(0.34, 0.1, 0.34, body, 0, 0.12, 0));
		g.add(this.sphere(0.08, this.mat(0x0ea5e9, { emissive: 0x0284c7, emissiveIntensity: 0.9 }), 0, 0.02, 0.1));
		const led = (c: number, x: number) => this.sphere(0.03, this.mat(c, { emissive: c, emissiveIntensity: 1.4 }), x, 0.17, 0.17);
		g.add(led(0x22c55e, 0.12), led(0xef4444, -0.12));
		for (const sx of [-1, 1]) {
			for (const sz of [-1, 1]) {
				const a = this.box(0.34, 0.03, 0.04, arm, sx * 0.2, 0.15, sz * 0.2);
				a.rotation.y = Math.atan2(sz, sx) * -1;
				g.add(a);
				const r = this.cyl(0.19, 0.19, 0.015, rotor, sx * 0.36, 0.2, sz * 0.36, 20);
				r.userData.spin = (sx * sz > 0 ? 1 : -1) * 40;
				g.add(r);
				g.add(this.cyl(0.03, 0.03, 0.06, arm, sx * 0.36, 0.15, sz * 0.36, 8));
			}
		}
	}

	dispose(): void {
		for (const g of this.geoms.values()) g.dispose();
		for (const m of this.mats.values()) m.dispose();
		this.geoms.clear();
		this.mats.clear();
	}
}

// ---------------------------------------------------------------------------------------------
// AssetLibrary
// ---------------------------------------------------------------------------------------------

type LoadStatus = 'idle' | 'loading' | 'ready' | 'missing';

export class AssetLibrary {
	private readonly fallback = new FallbackBuilder();
	private readonly loader = new GLTFLoader();
	private readonly baseUrl: string;
	private readonly status = new Map<ModelKind, LoadStatus>();
	private readonly templates = new Map<ModelKind, THREE.Object3D>();
	private readonly instances = new Map<ModelKind, Set<ModelInstance>>();
	private disposed = false;

	constructor(baseUrl = '/models/') {
		this.baseUrl = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
	}

	/** Kick off background loads for every kind (fallbacks keep working in the meantime). */
	preload(kinds: ModelKind[] = MODEL_KINDS): void {
		for (const k of kinds) this.ensureLoading(k);
	}

	loadStatus(kind: ModelKind): LoadStatus {
		return this.status.get(kind) ?? 'idle';
	}

	/** Returns immediately with the procedural silhouette; swaps in the GLB when it arrives. */
	instantiate(kind: ModelKind, layer: number = LAYER_WORLD): ModelInstance {
		const inst = new ModelInstance(kind, layer);
		const tpl = this.templates.get(kind);
		if (tpl) inst.setContent(tpl.clone(true), true);
		else inst.setContent(this.fallback.build(kind), false);
		let set = this.instances.get(kind);
		if (!set) {
			set = new Set();
			this.instances.set(kind, set);
		}
		set.add(inst);
		this.ensureLoading(kind);
		return inst;
	}

	release(inst: ModelInstance): void {
		this.instances.get(inst.kind)?.delete(inst);
		inst.removeFromParent();
	}

	private ensureLoading(kind: ModelKind): void {
		if (this.disposed || (this.status.get(kind) ?? 'idle') !== 'idle') return;
		this.status.set(kind, 'loading');
		this.loader
			.loadAsync(`${this.baseUrl}${kind}.glb`)
			.then((gltf) => {
				if (this.disposed) return;
				const tpl = this.normalize(kind, gltf.scene);
				this.templates.set(kind, tpl);
				this.status.set(kind, 'ready');
				for (const inst of this.instances.get(kind) ?? []) inst.setContent(tpl.clone(true), true);
			})
			.catch(() => {
				// Missing or unparsable GLB: procedural fallback stays. Never retry.
				this.status.set(kind, 'missing');
			});
	}

	/** Center on X/Z, sit on y=0, fit the footprint into one parcel. */
	private normalize(kind: ModelKind, scene: THREE.Object3D): THREE.Object3D {
		const box = new THREE.Box3().setFromObject(scene);
		const size = box.getSize(new THREE.Vector3());
		const center = box.getCenter(new THREE.Vector3());
		const longest = Math.max(size.x, size.z, 1e-3);
		const s = MODEL_FOOTPRINT[kind] / longest;
		const inner = new THREE.Group();
		scene.position.set(-center.x, -box.min.y, -center.z);
		inner.add(scene);
		inner.scale.setScalar(s);
		const outer = new THREE.Group();
		outer.add(inner);
		return outer;
	}

	dispose(): void {
		this.disposed = true;
		for (const tpl of this.templates.values()) {
			tpl.traverse((o) => {
				const m = o as THREE.Mesh;
				if (m.isMesh) {
					m.geometry.dispose();
					const mats = Array.isArray(m.material) ? m.material : [m.material];
					for (const mm of mats) {
						for (const val of Object.values(mm)) {
							if (val && typeof val === 'object' && 'isTexture' in val && (val as THREE.Texture).isTexture) {
								(val as THREE.Texture).dispose();
							}
						}
						mm.dispose();
					}
				}
			});
		}
		this.templates.clear();
		this.instances.clear();
		this.fallback.dispose();
	}
}
