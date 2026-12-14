import * as THREE from 'three';
import { STAGE_METADATA } from '$lib/domain/catalog';
import type {
	BlueprintKind,
	CityWorld,
	CivicProject,
	MapLens,
	ProjectState,
	TerrainKind,
	WalkerEntity
} from '$lib/domain/types';
import {
	AssetLibrary,
	COUNCIL_HALL_HALF_FOOTPRINT,
	gridToWorld,
	MODEL_HEIGHT,
	ModelInstance,
	PROJECT_HALF_FOOTPRINT,
	TILE_SIZE
} from './assets';
import {
	LAYER_GOV_OVERLAY,
	LAYER_PICK,
	LAYER_PINS,
	LAYER_STREET_DETAIL,
	LAYER_WORLD,
	setLayerDeep
} from './layers';
import { createPbrPalette, type PbrPalette } from './pbrMaterials';

export const COUNCIL_HALL_GRID = { gx: 4, gy: 0 } as const;

/** Canal sluice gate: regulates flow from the culvert discharge toward the water plant intake. */
export const SLUICE_GATE_GRID = { gx: 2, gy: 5 } as const;

/**
 * Canal hydraulics shared by the animated water surface and the sluice gate.
 * Upstream (east of the gate) is held calm; downstream runs faster with a weir foam line.
 */
export const CANAL_FLOW = {
	speed: 2.1,
	wavelength: 0.65,
	crossRipple: 0.9,
	upstreamAmplitude: 0.018,
	downstreamAmplitude: 0.052,
	blendMetres: 1.2,
	gateSwing: 0.6,
	gatePeriod: 0.9
} as const;

/** Wave amplitude at `x`: legacy mean when there is no gate, else a smooth upstream→downstream ramp. */
export function canalWaveAmplitude(x: number, gateX: number | null): number {
	const calm = CANAL_FLOW.upstreamAmplitude;
	const fast = CANAL_FLOW.downstreamAmplitude;
	if (gateX === null) return (calm + fast) / 2;
	const t = THREE.MathUtils.clamp((gateX - x) / CANAL_FLOW.blendMetres + 0.5, 0, 1);
	return calm + (fast - calm) * (t * t * (3 - 2 * t));
}

/** Vertical displacement of a canal vertex; `timeSec` is 0 while `reduceMotion` freezes the water. */
export function canalWaveHeight(x: number, z: number, timeSec: number, gateX: number | null): number {
	const phase =
		timeSec * CANAL_FLOW.speed + x * CANAL_FLOW.wavelength + z * CANAL_FLOW.crossRipple;
	return Math.sin(phase) * canalWaveAmplitude(x, gateX);
}

/** Handwheel trim angle on the sluice gate; rocks slowly, frozen at 0 when `reduceMotion` is on. */
export function canalSluiceWheelAngle(timeSec: number): number {
	return Math.sin(timeSec * CANAL_FLOW.gatePeriod) * CANAL_FLOW.gateSwing;
}

export interface PickTarget {
	kind: 'parcel' | 'council_hall';
	gx: number;
	gy: number;
	label: string;
	projectId?: string;
}

interface ProjectVisual {
	id: string;
	blueprint: BlueprintKind;
	gridX: number;
	gridY: number;
	state: ProjectState;
	hasDilemma: boolean;
	title: string;
	root: THREE.Group;
	model: ModelInstance;
	targetScaleY: number;
	currentScaleY: number;
	foundation: THREE.Group;
	scaffold: THREE.Group;
	holdBeacon: THREE.Group;
	payOkMarker: THREE.Group;
	auditRing: THREE.Mesh;
	workers: THREE.Group;
	citizenQueue: THREE.Group;
	pickMesh: THREE.Mesh;
}

interface PinVisual {
	id: string;
	gridX: number;
	gridY: number;
	root: THREE.Group;
	cap: THREE.Mesh;
}

interface WalkerVisual {
	id: string;
	kind: WalkerEntity['kind'];
	vehicleKind?: 'dump_truck' | 'patrol_sedan';
	root: THREE.Group;
	targetYaw: number;
	currentYaw: number;
	walkPhase: number;
	speed: number;
	currentSpeed: number;
	axis: 'x' | 'z';
	dir: 1 | -1;
	laneOffset: number;
	bodyGroup?: THREE.Group;
	leftLeg?: THREE.Group;
	rightLeg?: THREE.Group;
	leftArm?: THREE.Group;
	rightArm?: THREE.Group;
	frontAxle?: THREE.Group;
	backAxle?: THREE.Group;
	cabGroup?: THREE.Group;
	strobe?: THREE.Mesh;
	brakeMat?: THREE.MeshStandardMaterial;
}

const FLAT_BLUEPRINTS = new Set<BlueprintKind>(['drainage', 'road']);

function makeBadgeTexture(text: string, bg: string, border: string, fg: string): THREE.CanvasTexture {
	if (typeof document === 'undefined') {
		return new THREE.CanvasTexture(null as unknown as HTMLCanvasElement);
	}
	const canvas = document.createElement('canvas');
	canvas.width = text.length > 7 ? 384 : 256;
	canvas.height = 80;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		const r = 18;
		const x = 10;
		const y = 10;
		const w = canvas.width - 20;
		const h = canvas.height - 20;
		ctx.beginPath();
		ctx.moveTo(x + r, y);
		ctx.lineTo(x + w - r, y);
		ctx.quadraticCurveTo(x + w, y, x + w, y + r);
		ctx.lineTo(x + w, y + h - r);
		ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
		ctx.lineTo(x + r, y + h);
		ctx.quadraticCurveTo(x, y + h, x, y + h - r);
		ctx.lineTo(x, y + r);
		ctx.quadraticCurveTo(x, y, x + r, y);
		ctx.closePath();
		ctx.fillStyle = bg;
		ctx.fill();
		ctx.lineWidth = 5;
		ctx.strokeStyle = border;
		ctx.stroke();

		ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillStyle = fg;
		ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2, w - 24);
	}
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.needsUpdate = true;
	return tex;
}

function makeSquareRingGeometry(outer: number, inner: number): THREE.BufferGeometry {
	const shape = new THREE.Shape();
	const ho = outer / 2;
	shape.moveTo(-ho, -ho);
	shape.lineTo(ho, -ho);
	shape.lineTo(ho, ho);
	shape.lineTo(-ho, ho);
	shape.closePath();

	const hole = new THREE.Path();
	const hi = inner / 2;
	hole.moveTo(-hi, -hi);
	hole.lineTo(hi, -hi);
	hole.lineTo(hi, hi);
	hole.lineTo(-hi, hi);
	hole.closePath();
	shape.holes.push(hole);

	const geo = new THREE.ShapeGeometry(shape);
	geo.rotateX(-Math.PI / 2);
	return geo;
}

export class WorldGraph {
	private readonly scene: THREE.Scene;
	private readonly assets: AssetLibrary;

	private readonly root = new THREE.Group();
	private readonly terrainGroup = new THREE.Group();
	private readonly projectsGroup = new THREE.Group();
	private readonly landmarksGroup = new THREE.Group();
	private readonly pinsGroup = new THREE.Group();
	private readonly walkersGroup = new THREE.Group();
	private readonly overlayGroup = new THREE.Group();

	private readonly projects = new Map<string, ProjectVisual>();
	private readonly pins = new Map<string, PinVisual>();
	private readonly walkers = new Map<string, WalkerVisual>();
	private readonly pickables: THREE.Object3D[] = [];

	private readonly sharedGeoms: THREE.BufferGeometry[] = [];
	private readonly sharedMats: THREE.Material[] = [];
	private readonly sharedTextures: THREE.Texture[] = [];

	// Shared resources
	private readonly pickMat: THREE.MeshBasicMaterial;
	private readonly unitBoxGeo: THREE.BoxGeometry;
	private readonly holdTex: THREE.CanvasTexture;
	private readonly payOkTex: THREE.CanvasTexture;
	private readonly councilTex: THREE.CanvasTexture;
	private readonly auditRingGeo: THREE.BufferGeometry;

	// Animated elements
	private canalWaterMesh: THREE.Mesh | null = null;
	private canalBaseY: Float32Array | null = null;
	private sluiceGateX: number | null = null;
	private sluiceWheel: THREE.Group | null = null;
	private sluiceFoamMat: THREE.MeshBasicMaterial | null = null;
	private terrainSignature = '';
	private mapSize = 8;
	private readonly swayingTrees: Array<{ root: THREE.Group; phase: number }> = [];

	// Shared procedural PBR material pack
	private readonly pbr: PbrPalette;
	private readonly pbrMatSet: Set<THREE.Material>;

	// Council Hall
	private councilHallGroup: THREE.Group | null = null;

	// Inspection Drone
	private readonly droneRig = new THREE.Group();
	private readonly droneModel: ModelInstance;
	private readonly droneScanCone: THREE.Mesh;
	private droneTargets: THREE.Vector3[] = [];
	private dronePos = new THREE.Vector3(0, 4.6, 0);

	// Selection & Hover Rings
	private readonly selectionRing: THREE.Group;
	private readonly hoverRing: THREE.Group;
	private readonly hoverFillMat: THREE.MeshBasicMaterial;
	private hoverTile: { gx: number; gy: number } | null = null;
	private selectedTile: { gx: number; gy: number } | null = null;
	private activeLens: MapLens = 'city';

	constructor(scene: THREE.Scene, assets: AssetLibrary) {
		this.scene = scene;
		this.assets = assets;
		this.pbr = createPbrPalette();
		this.pbrMatSet = new Set<THREE.Material>([
			this.pbr.apronGrass,
			this.pbr.grassLight,
			this.pbr.grassDark,
			this.pbr.parkGrass,
			this.pbr.asphalt,
			this.pbr.dash,
			this.pbr.curb,
			this.pbr.plazaStone,
			this.pbr.canalBed,
			this.pbr.canalWall,
			this.pbr.canalWater,
			this.pbr.stuccoWall,
			this.pbr.stuccoTrim,
			this.pbr.terracotta,
			this.pbr.wood,
			this.pbr.steel,
			this.pbr.glass,
			this.pbr.litWindow,
			this.pbr.solarCell
		]);

		this.root.name = 'civitas-world-root';
		this.root.add(
			this.terrainGroup,
			this.projectsGroup,
			this.landmarksGroup,
			this.pinsGroup,
			this.walkersGroup,
			this.overlayGroup
		);
		this.scene.add(this.root);

		// Shared reusable primitives
		this.pickMat = this.trackMat(new THREE.MeshBasicMaterial({ visible: false }));
		this.unitBoxGeo = this.trackGeo(new THREE.BoxGeometry(1, 1, 1));
		this.auditRingGeo = this.trackGeo(makeSquareRingGeometry(TILE_SIZE - 0.16, TILE_SIZE - 0.42));

		this.holdTex = this.trackTex(makeBadgeTexture('HOLD!', '#1f1505', '#f59e0b', '#fef3c7'));
		this.payOkTex = this.trackTex(makeBadgeTexture('PAY OK', '#052e1c', '#10b981', '#d1fae5'));
		this.councilTex = this.trackTex(makeBadgeTexture('COUNCIL HALL', '#1c1917', '#d4a017', '#fef08a'));

		// Selection ring (gold)
		this.selectionRing = this.createTileHighlight(0xf59e0b, 0.2);
		this.selectionRing.visible = false;
		this.overlayGroup.add(this.selectionRing);

		// Hover ring (cyan)
		const hoverFillMat = this.trackMat(
			new THREE.MeshBasicMaterial({
				color: 0x38bdf8,
				transparent: true,
				opacity: 0.16,
				depthWrite: false
			})
		);
		this.hoverFillMat = hoverFillMat;
		this.hoverRing = this.createTileHighlight(0x38bdf8, 0.16, hoverFillMat);
		this.hoverRing.visible = false;
		this.overlayGroup.add(this.hoverRing);

		// Quadcopter Inspection Drone
		this.droneModel = this.assets.instantiate('inspection_drone', LAYER_WORLD);
		this.droneRig.add(this.droneModel);

		const coneGeo = this.trackGeo(new THREE.ConeGeometry(1.15, 2.6, 16, 1, true));
		coneGeo.translate(0, -1.3, 0);
		const coneMat = this.trackMat(
			new THREE.MeshBasicMaterial({
				color: 0x38bdf8,
				transparent: true,
				opacity: 0.14,
				side: THREE.DoubleSide,
				depthWrite: false
			})
		);
		this.droneScanCone = new THREE.Mesh(coneGeo, coneMat);
		this.droneScanCone.layers.set(LAYER_WORLD);
		this.droneRig.add(this.droneScanCone);
		this.droneRig.position.copy(this.dronePos);
		this.landmarksGroup.add(this.droneRig);
	}

	private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
		this.sharedGeoms.push(g);
		return g;
	}

	private trackMat<T extends THREE.Material>(m: T): T {
		this.sharedMats.push(m);
		return m;
	}

	private trackTex<T extends THREE.Texture>(t: T): T {
		this.sharedTextures.push(t);
		return t;
	}

	private createTileHighlight(
		color: number,
		fillOpacity: number,
		customFillMat?: THREE.MeshBasicMaterial
	): THREE.Group {
		const group = new THREE.Group();
		const frameGeo = this.trackGeo(makeSquareRingGeometry(TILE_SIZE - 0.08, TILE_SIZE - 0.28));
		const frameMat = this.trackMat(
			new THREE.MeshBasicMaterial({
				color,
				transparent: true,
				opacity: 0.92,
				depthWrite: false
			})
		);
		const frame = new THREE.Mesh(frameGeo, frameMat);
		frame.position.y = 0.06;
		group.add(frame);

		const fillGeo = this.trackGeo(new THREE.PlaneGeometry(TILE_SIZE - 0.28, TILE_SIZE - 0.28));
		fillGeo.rotateX(-Math.PI / 2);
		const fillMat =
			customFillMat ??
			this.trackMat(
				new THREE.MeshBasicMaterial({
					color,
					transparent: true,
					opacity: fillOpacity,
					depthWrite: false
				})
			);
		const fill = new THREE.Mesh(fillGeo, fillMat);
		fill.position.y = 0.05;
		group.add(fill);

		setLayerDeep(group, LAYER_GOV_OVERLAY);
		return group;
	}

	getLitWindowMaterial(): THREE.MeshStandardMaterial {
		return this.pbr.litWindow;
	}

	getMapSize(): number {
		return this.mapSize;
	}

	getPickables(): THREE.Object3D[] {
		return this.pickables;
	}

	setHoverTile(tile: { gx: number; gy: number } | null): void {
		this.hoverTile = tile;
		if (!tile || tile.gx < 0 || tile.gy < 0 || tile.gx >= this.mapSize || tile.gy >= this.mapSize) {
			this.hoverRing.visible = false;
			return;
		}
		const pos = gridToWorld(tile.gx, tile.gy, this.mapSize);
		this.hoverRing.position.set(pos.x, 0, pos.z);
		this.hoverRing.visible = true;
	}

	sync(
		world: CityWorld,
		lens: MapLens,
		selectedTile: { gx: number; gy: number } | null,
		activeBlueprint: BlueprintKind
	): void {
		this.mapSize = world.mapSize;
		this.activeLens = lens;
		this.selectedTile = selectedTile;

		const sig = `${world.mapSize}:${world.terrain.map((r) => r.join(',')).join('|')}`;
		if (sig !== this.terrainSignature) {
			this.terrainSignature = sig;
			this.rebuildTerrain(world);
			this.ensureCouncilHall(world.mapSize);
		}

		this.syncProjects(world, lens);
		this.syncPins(world);
		this.syncWalkers(world);
		this.syncDroneTargets(world);
		this.syncSelectionAndHover(world, selectedTile, activeBlueprint);
	}

	private rebuildTerrain(world: CityWorld): void {
		// Clear old terrain group (geometries/materials created specifically for terrain are disposed)
		this.disposeSubtree(this.terrainGroup);
		this.canalWaterMesh = null;
		this.canalBaseY = null;
		this.swayingTrees.length = 0;

		const n = world.mapSize;
		const totalSize = n * TILE_SIZE;

		const apronGeo = new THREE.PlaneGeometry(220, 220);
		apronGeo.rotateX(-Math.PI / 2);
		const apron = new THREE.Mesh(apronGeo, this.pbr.apronGrass);
		apron.position.y = -0.32;
		apron.receiveShadow = true;
		apron.layers.set(LAYER_WORLD);
		this.terrainGroup.add(apron);

		// District architectural base plinth
		const plinthGeo = new THREE.BoxGeometry(totalSize + 0.8, 0.36, totalSize + 0.8);
		const plinth = new THREE.Mesh(plinthGeo, this.pbr.curb);
		plinth.position.y = -0.24;
		plinth.receiveShadow = true;
		plinth.layers.set(LAYER_WORLD);
		this.terrainGroup.add(plinth);

		const tileGeo = new THREE.BoxGeometry(TILE_SIZE - 0.04, 0.12, TILE_SIZE - 0.04);
		const roadGeo = new THREE.BoxGeometry(TILE_SIZE, 0.14, TILE_SIZE);
		const grassLightMat = this.pbr.grassLight;
		const grassDarkMat = this.pbr.grassDark;
		const parkMat = this.pbr.parkGrass;
		const roadMat = this.pbr.asphalt;
		const dashMat = this.pbr.dash;
		const curbMat = this.pbr.curb;
		const canalBedMat = this.pbr.canalBed;
		const canalWallMat = this.pbr.canalWall;
		const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
		const leafMatA = new THREE.MeshStandardMaterial({ color: 0x2f6f3e, roughness: 0.84 });
		const leafMatB = new THREE.MeshStandardMaterial({ color: 0x3b8449, roughness: 0.84 });
		const benchMat = this.pbr.wood;
		const poleGeo = new THREE.CylinderGeometry(0.055, 0.075, 3.6, 8);
		const lampArmGeo = new THREE.BoxGeometry(0.65, 0.06, 0.08);
		const lampBulbGeo = new THREE.BoxGeometry(0.28, 0.07, 0.16);

		const trunkGeo = new THREE.CylinderGeometry(0.08, 0.12, 0.75, 8);
		const crownLowGeo = new THREE.ConeGeometry(0.65, 1.3, 8);
		const crownTopGeo = new THREE.ConeGeometry(0.45, 0.95, 8);
		const dashLongGeo = new THREE.BoxGeometry(0.7, 0.015, 0.1);
		const dashWideGeo = new THREE.BoxGeometry(0.1, 0.015, 0.7);
		const crosswalkGeo = new THREE.BoxGeometry(0.55, 0.015, 0.24);
		const canalBedGeo = new THREE.BoxGeometry(TILE_SIZE, 0.12, TILE_SIZE);
		const canalWallGeo = new THREE.BoxGeometry(TILE_SIZE, 0.64, 0.22);

		let canalRow = -1;

		for (let gy = 0; gy < n; gy++) {
			for (let gx = 0; gx < n; gx++) {
				const kind: TerrainKind = world.terrain[gy]?.[gx] ?? 'grass';
				const { x, z } = gridToWorld(gx, gy, n);

				if (kind === 'canal') {
					canalRow = gy;
					const bed = new THREE.Mesh(canalBedGeo, canalBedMat);
					bed.position.set(x, -0.68, z);
					bed.receiveShadow = true;
					bed.layers.set(LAYER_WORLD);
					this.terrainGroup.add(bed);

					const northWall = new THREE.Mesh(canalWallGeo, canalWallMat);
					northWall.position.set(x, -0.32, z - TILE_SIZE / 2 + 0.11);
					northWall.receiveShadow = true;
					northWall.castShadow = true;
					northWall.layers.set(LAYER_WORLD);
					this.terrainGroup.add(northWall);

					const southWall = new THREE.Mesh(canalWallGeo, canalWallMat);
					southWall.position.set(x, -0.32, z + TILE_SIZE / 2 - 0.11);
					southWall.receiveShadow = true;
					southWall.castShadow = true;
					southWall.layers.set(LAYER_WORLD);
					this.terrainGroup.add(southWall);
					continue;
				}

				if (kind === 'road') {
					const road = new THREE.Mesh(roadGeo, roadMat);
					road.position.set(x, -0.05, z);
					road.receiveShadow = true;
					road.layers.set(LAYER_WORLD);
					this.terrainGroup.add(road);

					const hasN = gy > 0 && world.terrain[gy - 1]?.[gx] === 'road';
					const hasS = gy < n - 1 && world.terrain[gy + 1]?.[gx] === 'road';
					const hasW = gx > 0 && world.terrain[gy]?.[gx - 1] === 'road';
					const hasE = gx < n - 1 && world.terrain[gy]?.[gx + 1] === 'road';
					const isIntersection = (hasN || hasS) && (hasW || hasE);

					if (isIntersection) {
						// Zebra crosswalk bars on the four edges
						for (let i = -1; i <= 1; i++) {
							const zbarN = new THREE.Mesh(crosswalkGeo, dashMat);
							zbarN.rotation.y = Math.PI / 2;
							zbarN.position.set(x + i * 0.72, 0.025, z - 1.55);
							zbarN.layers.set(LAYER_WORLD);
							this.terrainGroup.add(zbarN);

							const zbarS = new THREE.Mesh(crosswalkGeo, dashMat);
							zbarS.rotation.y = Math.PI / 2;
							zbarS.position.set(x + i * 0.72, 0.025, z + 1.55);
							zbarS.layers.set(LAYER_WORLD);
							this.terrainGroup.add(zbarS);

							const zbarW = new THREE.Mesh(crosswalkGeo, dashMat);
							zbarW.position.set(x - 1.55, 0.025, z + i * 0.72);
							zbarW.layers.set(LAYER_WORLD);
							this.terrainGroup.add(zbarW);

							const zbarE = new THREE.Mesh(crosswalkGeo, dashMat);
							zbarE.position.set(x + 1.55, 0.025, z + i * 0.72);
							zbarE.layers.set(LAYER_WORLD);
							this.terrainGroup.add(zbarE);
						}
					} else if (hasW || hasE) {
						for (const ox of [-1.0, 1.0]) {
							const d = new THREE.Mesh(dashLongGeo, dashMat);
							d.position.set(x + ox, 0.025, z);
							d.layers.set(LAYER_WORLD);
							this.terrainGroup.add(d);
						}
						// Subtle road curbs
						const curbN = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.07, 0.16), curbMat);
						curbN.position.set(x, 0.035, z - TILE_SIZE / 2 + 0.08);
						curbN.layers.set(LAYER_STREET_DETAIL);
						this.terrainGroup.add(curbN);
						const curbS = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.07, 0.16), curbMat);
						curbS.position.set(x, 0.035, z + TILE_SIZE / 2 - 0.08);
						curbS.layers.set(LAYER_STREET_DETAIL);
						this.terrainGroup.add(curbS);
					} else {
						for (const oz of [-1.0, 1.0]) {
							const d = new THREE.Mesh(dashWideGeo, dashMat);
							d.position.set(x, 0.025, z + oz);
							d.layers.set(LAYER_WORLD);
							this.terrainGroup.add(d);
						}
						const curbW = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, TILE_SIZE), curbMat);
						curbW.position.set(x - TILE_SIZE / 2 + 0.08, 0.035, z);
						curbW.layers.set(LAYER_STREET_DETAIL);
						this.terrainGroup.add(curbW);
						const curbE = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, TILE_SIZE), curbMat);
						curbE.position.set(x + TILE_SIZE / 2 - 0.08, 0.035, z);
						curbE.layers.set(LAYER_STREET_DETAIL);
						this.terrainGroup.add(curbE);
					}
					// Avenue streetlamp every 2 tiles for crisp night/golden hour realism
					if ((gx + gy) % 2 === 1 && !isIntersection) {
						const sideSign = hasW || hasE ? -1 : 1;
						const px = hasW || hasE ? x : x + TILE_SIZE / 2 - 0.25;
						const pz = hasW || hasE ? z - TILE_SIZE / 2 + 0.25 : z;
						const pole = new THREE.Mesh(poleGeo, this.pbr.steel);
						pole.position.set(px, 1.8, pz);
						pole.castShadow = true;
						pole.layers.set(LAYER_WORLD);
						const arm = new THREE.Mesh(lampArmGeo, this.pbr.steel);
						arm.position.set(px + (hasW || hasE ? 0 : -0.3 * sideSign), 3.55, pz + (hasW || hasE ? 0.3 : 0));
						arm.layers.set(LAYER_WORLD);
						const bulb = new THREE.Mesh(lampBulbGeo, this.pbr.litWindow);
						bulb.position.set(arm.position.x, 3.5, arm.position.z);
						bulb.layers.set(LAYER_WORLD);
						this.terrainGroup.add(pole, arm, bulb);
					}
					continue;
				}

				const mat = kind === 'park' ? parkMat : (gx + gy) % 2 === 0 ? grassLightMat : grassDarkMat;
				const tile = new THREE.Mesh(tileGeo, mat);
				tile.position.set(x, -0.06, z);
				tile.receiveShadow = true;
				tile.layers.set(LAYER_WORLD);
				this.terrainGroup.add(tile);

				if (kind === 'park') {
					const treeOffsets: Array<[number, number, number]> = [
						[-1.05, -0.95, 1.05],
						[1.0, -0.75, 0.92],
						[-0.85, 0.95, 0.85],
						[0.95, 0.9, 1.1]
					];
					for (const [ox, oz, scale] of treeOffsets) {
						const tree = new THREE.Group();
						const trunk = new THREE.Mesh(trunkGeo, trunkMat);
						trunk.position.y = 0.375;
						trunk.castShadow = true;
						trunk.receiveShadow = true;
						const c1 = new THREE.Mesh(crownLowGeo, leafMatA);
						c1.position.y = 1.25;
						c1.castShadow = true;
						c1.receiveShadow = true;
						const c2 = new THREE.Mesh(crownTopGeo, leafMatB);
						c2.position.y = 1.9;
						c2.castShadow = true;
						tree.add(trunk, c1, c2);
						tree.position.set(x + ox, 0, z + oz);
						tree.scale.setScalar(scale);
						setLayerDeep(tree, LAYER_WORLD);
						this.terrainGroup.add(tree);
						this.swayingTrees.push({ root: tree, phase: gx * 1.1 + gy * 0.7 + ox });
					}

					// Park bench visible in street view
					const bench = new THREE.Group();
					const seat = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.34), benchMat);
					seat.position.y = 0.38;
					const back = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.32, 0.06), benchMat);
					back.position.set(0, 0.56, -0.14);
					bench.add(seat, back);
					bench.position.set(x, 0, z + 0.15);
					setLayerDeep(bench, LAYER_STREET_DETAIL);
					this.terrainGroup.add(bench);
				}
			}
		}

		// Reflective PBR animated canal water surface + sluice gate weir
		this.sluiceGateX = null;
		this.sluiceWheel = null;
		this.sluiceFoamMat = null;
		if (canalRow >= 0) {
			const { z: canalZ } = gridToWorld(0, canalRow, n);
			const waterGeo = new THREE.PlaneGeometry(totalSize, TILE_SIZE - 0.44, 48, 8);
			waterGeo.rotateX(-Math.PI / 2);
			const posAttr = waterGeo.attributes.position as THREE.BufferAttribute;
			this.canalBaseY = new Float32Array(posAttr.count);
			for (let i = 0; i < posAttr.count; i++) {
				this.canalBaseY[i] = posAttr.getY(i);
			}
			const waterMesh = new THREE.Mesh(waterGeo, this.pbr.canalWater);
			waterMesh.position.set(0, -0.15, canalZ);
			waterMesh.receiveShadow = true;
			waterMesh.layers.set(LAYER_WORLD);
			this.canalWaterMesh = waterMesh;
			this.terrainGroup.add(waterMesh);

			// Physical sluice gate frame & handwheel at SLUICE_GATE_GRID
			const sg = gridToWorld(SLUICE_GATE_GRID.gx, SLUICE_GATE_GRID.gy, n);
			this.sluiceGateX = sg.x;
			const weirBeam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.95, TILE_SIZE - 0.2), this.pbr.steel);
			weirBeam.position.set(sg.x, 0.05, sg.z);
			weirBeam.castShadow = true;
			weirBeam.layers.set(LAYER_WORLD);
			this.terrainGroup.add(weirBeam);

			const wheelGroup = new THREE.Group();
			wheelGroup.position.set(sg.x, 0.78, sg.z + 1.15);
			const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 8, 16), this.pbr.terracotta);
			const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, 0.035), this.pbr.steel);
			wheelGroup.add(rim, spoke);
			setLayerDeep(wheelGroup, LAYER_WORLD);
			this.sluiceWheel = wheelGroup;
			this.terrainGroup.add(wheelGroup);

			const foamMat = new THREE.MeshBasicMaterial({
				color: 0xe0f2fe,
				transparent: true,
				opacity: 0.34,
				depthWrite: false
			});
			const foam = new THREE.Mesh(new THREE.PlaneGeometry(1.4, TILE_SIZE - 0.55), foamMat);
			foam.rotation.x = -Math.PI / 2;
			foam.position.set(sg.x - 0.72, -0.11, sg.z);
			foam.layers.set(LAYER_WORLD);
			this.sluiceFoamMat = foamMat;
			this.terrainGroup.add(foam);
		}

		this.buildPerimeterBackdrop(n, canalRow, totalSize, trunkMat, leafMatA);

		// Crisp parcel grid lines on GOV_OVERLAY only
		const gridPts: number[] = [];
		const half = totalSize / 2;
		for (let i = 0; i <= n; i++) {
			const p = -half + i * TILE_SIZE;
			gridPts.push(-half, 0.032, p, half, 0.032, p);
			gridPts.push(p, 0.032, -half, p, 0.032, half);
		}
		const gridGeo = new THREE.BufferGeometry();
		gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPts, 3));
		const gridMat = new THREE.LineBasicMaterial({
			color: 0xffffff,
			transparent: true,
			opacity: 0.15,
			depthWrite: false
		});
		const gridLines = new THREE.LineSegments(gridGeo, gridMat);
		gridLines.layers.set(LAYER_GOV_OVERLAY);
		this.terrainGroup.add(gridLines);
	}

	private buildPerimeterBackdrop(
		n: number,
		canalRow: number,
		totalSize: number,
		trunkMat: THREE.Material,
		leafMat: THREE.Material
	): void {
		const half = totalSize / 2;
		const extLen = 46;
		const roadPos = gridToWorld(3, 3, n);

		// Extend roads and canal smoothly out to +/-62m horizon (Street 3D sees a real city, never a floating board)
		const addRoadExt = (px: number, pz: number, horiz: boolean) => {
			const geo = new THREE.BoxGeometry(horiz ? extLen : TILE_SIZE, 0.14, horiz ? TILE_SIZE : extLen);
			const mesh = new THREE.Mesh(geo, this.pbr.asphalt);
			mesh.position.set(px, -0.05, pz);
			mesh.receiveShadow = true;
			mesh.layers.set(LAYER_STREET_DETAIL);
			this.terrainGroup.add(mesh);

			const dashGeo = new THREE.BoxGeometry(horiz ? extLen * 0.92 : 0.12, 0.015, horiz ? 0.12 : extLen * 0.92);
			const dash = new THREE.Mesh(dashGeo, this.pbr.dash);
			dash.position.set(px, 0.024, pz);
			dash.layers.set(LAYER_STREET_DETAIL);
			this.terrainGroup.add(dash);
		};
		addRoadExt(-half - extLen / 2, roadPos.z, true);
		addRoadExt(half + extLen / 2, roadPos.z, true);
		addRoadExt(roadPos.x, -half - extLen / 2, false);
		addRoadExt(roadPos.x, half + extLen / 2, false);

		if (canalRow >= 0) {
			const cz = gridToWorld(0, canalRow, n).z;
			for (const sx of [-half - extLen / 2, half + extLen / 2]) {
				const wExt = new THREE.Mesh(new THREE.PlaneGeometry(extLen, TILE_SIZE - 0.44), this.pbr.canalWater);
				wExt.rotation.x = -Math.PI / 2;
				wExt.position.set(sx, -0.15, cz);
				wExt.layers.set(LAYER_STREET_DETAIL);
				this.terrainGroup.add(wExt);
			}
		}

		// Instanced perimeter skyline towers + lit window bands + outer forest (zero draw-call bloat)
		const bldgSpecs: Array<{ x: number; z: number; w: number; d: number; h: number }> = [];
		const treeSpecs: Array<{ x: number; z: number; s: number }> = [];
		const canalZ = canalRow >= 0 ? gridToWorld(0, canalRow, n).z : 999;

		for (let ring = 0; ring < 72; ring++) {
			const ang = (ring / 72) * Math.PI * 2 + (ring % 3) * 0.08;
			const rad = 27 + ((ring * 17) % 34);
			const bx = Math.cos(ang) * rad;
			const bz = Math.sin(ang) * rad;
			if (Math.abs(bx - roadPos.x) < 3.4 || Math.abs(bz - roadPos.z) < 3.4 || Math.abs(bz - canalZ) < 3.4) {
				continue;
			}
			if (ring % 3 === 0) {
				treeSpecs.push({ x: bx, z: bz, s: 1.15 + ((ring * 7) % 5) * 0.16 });
			} else {
				const h = 4.5 + ((ring * 13) % 14);
				const w = 3.6 + (ring % 3) * 1.1;
				const d = 3.4 + ((ring + 1) % 3) * 1.1;
				bldgSpecs.push({ x: bx, z: bz, w, d, h });
			}
		}

		if (bldgSpecs.length > 0) {
			const boxGeo = new THREE.BoxGeometry(1, 1, 1);
			const towerMat = new THREE.MeshStandardMaterial({
				color: 0x475569,
				roughness: 0.82,
				metalness: 0.16
			});
			const glassCurtainMat = new THREE.MeshStandardMaterial({
				color: 0x1e3a5f,
				roughness: 0.22,
				metalness: 0.45,
				envMapIntensity: 0.85
			});
			const instBody = new THREE.InstancedMesh(boxGeo, towerMat, bldgSpecs.length);
			const instWin = new THREE.InstancedMesh(boxGeo, glassCurtainMat, bldgSpecs.length);
			const dummy = new THREE.Object3D();
			bldgSpecs.forEach((b, i) => {
				dummy.position.set(b.x, b.h / 2 - 0.3, b.z);
				dummy.scale.set(b.w, b.h, b.d);
				dummy.rotation.set(0, (i % 4) * (Math.PI / 2), 0);
				dummy.updateMatrix();
				instBody.setMatrixAt(i, dummy.matrix);

				dummy.position.set(b.x, b.h * 0.62 - 0.3, b.z);
				dummy.scale.set(b.w + 0.04, Math.max(0.45, b.h * 0.11), b.d + 0.04);
				dummy.updateMatrix();
				instWin.setMatrixAt(i, dummy.matrix);
			});
			instBody.receiveShadow = true;
			instBody.layers.set(LAYER_STREET_DETAIL);
			instWin.layers.set(LAYER_STREET_DETAIL);
			this.terrainGroup.add(instBody, instWin);
		}

		if (treeSpecs.length > 0) {
			const tTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.16, 1.4, 7), trunkMat, treeSpecs.length);
			const tCrown = new THREE.InstancedMesh(new THREE.ConeGeometry(1.0, 2.5, 7), leafMat, treeSpecs.length);
			const dummy = new THREE.Object3D();
			treeSpecs.forEach((t, i) => {
				dummy.position.set(t.x, 0.4 * t.s, t.z);
				dummy.scale.setScalar(t.s);
				dummy.updateMatrix();
				tTrunk.setMatrixAt(i, dummy.matrix);

				dummy.position.set(t.x, 1.9 * t.s, t.z);
				dummy.scale.setScalar(t.s);
				dummy.updateMatrix();
				tCrown.setMatrixAt(i, dummy.matrix);
			});
			tTrunk.layers.set(LAYER_STREET_DETAIL);
			tCrown.layers.set(LAYER_STREET_DETAIL);
			this.terrainGroup.add(tTrunk, tCrown);
		}
	}

	private ensureCouncilHall(mapSize: number): void {
		if (this.councilHallGroup) {
			const pos = gridToWorld(COUNCIL_HALL_GRID.gx, COUNCIL_HALL_GRID.gy, mapSize);
			this.councilHallGroup.position.set(pos.x, 0, pos.z);
			return;
		}

		const group = new THREE.Group();
		group.name = 'landmark:council_hall';
		const pos = gridToWorld(COUNCIL_HALL_GRID.gx, COUNCIL_HALL_GRID.gy, mapSize);
		group.position.set(pos.x, 0, pos.z);

		// Textured limestone plaza & continuous interior tiled floor + front portico steps
		const plaza = new THREE.Mesh(
			this.trackGeo(new THREE.BoxGeometry(TILE_SIZE - 0.1, 0.08, TILE_SIZE - 0.1)),
			this.pbr.plazaStone
		);
		plaza.position.y = 0.04;
		plaza.receiveShadow = true;
		plaza.layers.set(LAYER_WORLD);
		group.add(plaza);

		const step = new THREE.Mesh(
			this.trackGeo(new THREE.BoxGeometry(1.9, 0.09, 0.55)),
			this.pbr.stuccoTrim
		);
		step.position.set(0, 0.045, 1.82);
		step.receiveShadow = true;
		step.layers.set(LAYER_WORLD);
		group.add(step);

		// Hollow 4-wall neoclassical interior shell (open 1.4m South doorway at z = +1.68)
		const hWall = 2.75;
		const wallHalf = 1.68;
		const sideWallGeo = this.trackGeo(new THREE.BoxGeometry(0.18, hWall, 3.54));
		for (const sx of [-wallHalf, wallHalf]) {
			const w = new THREE.Mesh(sideWallGeo, this.pbr.stuccoWall);
			w.position.set(sx, 0.08 + hWall / 2, 0);
			w.castShadow = true;
			w.receiveShadow = true;
			w.layers.set(LAYER_WORLD);
			group.add(w);

			// Recessed reflective glass window bay
			const winGlass = new THREE.Mesh(
				this.trackGeo(new THREE.BoxGeometry(0.22, 1.2, 1.4)),
				this.pbr.glass
			);
			winGlass.position.set(sx, 1.55, 0);
			winGlass.layers.set(LAYER_WORLD);
			group.add(winGlass);
		}

		const northWall = new THREE.Mesh(
			this.trackGeo(new THREE.BoxGeometry(3.54, hWall, 0.18)),
			this.pbr.stuccoWall
		);
		northWall.position.set(0, 0.08 + hWall / 2, -wallHalf);
		northWall.castShadow = true;
		northWall.receiveShadow = true;
		northWall.layers.set(LAYER_WORLD);
		group.add(northWall);

		// South piers flanking the 1.4m doorway + transom lintel above doorway
		const pierGeo = this.trackGeo(new THREE.BoxGeometry(1.05, hWall, 0.18));
		for (const px of [-1.22, 1.22]) {
			const pier = new THREE.Mesh(pierGeo, this.pbr.stuccoWall);
			pier.position.set(px, 0.08 + hWall / 2, wallHalf);
			pier.castShadow = true;
			pier.receiveShadow = true;
			pier.layers.set(LAYER_WORLD);
			group.add(pier);
		}
		const lintel = new THREE.Mesh(
			this.trackGeo(new THREE.BoxGeometry(1.42, 0.65, 0.2)),
			this.pbr.stuccoTrim
		);
		lintel.position.set(0, 2.5, wallHalf);
		lintel.layers.set(LAYER_WORLD);
		group.add(lintel);

		// Swung-open heavy timber door leaf inviting players inside
		const doorLeaf = new THREE.Mesh(
			this.trackGeo(new THREE.BoxGeometry(0.68, 2.08, 0.07)),
			this.pbr.wood
		);
		doorLeaf.position.set(-0.68, 1.12, 1.38);
		doorLeaf.rotation.y = Math.PI * 0.42;
		doorLeaf.castShadow = true;
		doorLeaf.layers.set(LAYER_WORLD);
		group.add(doorLeaf);

		// 4 Portico front columns
		const colGeo = this.trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 2.75, 10));
		for (const cx of [-1.52, -0.82, 0.82, 1.52]) {
			const col = new THREE.Mesh(colGeo, this.pbr.stuccoTrim);
			col.position.set(cx, 1.45, 1.82);
			col.castShadow = true;
			col.layers.set(LAYER_WORLD);
			group.add(col);
		}

		// Pitched terracotta roof + cornice & flagpole
		const roof = new THREE.Mesh(
			this.trackGeo(new THREE.ConeGeometry(2.85, 1.35, 4)),
			this.pbr.terracotta
		);
		roof.rotation.y = Math.PI / 4;
		roof.position.set(0, 3.55, 0);
		roof.castShadow = true;
		roof.layers.set(LAYER_WORLD);
		group.add(roof);

		const pole = new THREE.Mesh(
			this.trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 6)),
			this.pbr.steel
		);
		pole.position.set(0, 4.5, 0);
		pole.layers.set(LAYER_WORLD);
		const flagMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 }));
		const flag = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.45, 0.25, 0.03)), flagMat);
		flag.position.set(0.24, 4.82, 0);
		flag.layers.set(LAYER_WORLD);
		group.add(pole, flag);

		// Interior Civic Governance Desk + glowing Ledger Terminal + BAST Dossier + Warm Ceiling Light
		const desk = new THREE.Mesh(
			this.trackGeo(new THREE.BoxGeometry(1.45, 0.78, 0.68)),
			this.pbr.wood
		);
		desk.position.set(0, 0.47, -0.62);
		desk.castShadow = true;
		desk.receiveShadow = true;
		desk.layers.set(LAYER_WORLD);
		group.add(desk);

		const monitorMat = this.trackMat(
			new THREE.MeshStandardMaterial({
				color: 0x0ea5e9,
				emissive: 0x38bdf8,
				emissiveIntensity: 1.45,
				roughness: 0.2
			})
		);
		const monitor = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.46, 0.3, 0.05)), monitorMat);
		monitor.position.set(-0.28, 1.04, -0.66);
		monitor.layers.set(LAYER_WORLD);
		const dossierMat = this.trackMat(
			new THREE.MeshStandardMaterial({
				color: 0xf59e0b,
				emissive: 0xd97706,
				emissiveIntensity: 0.45,
				roughness: 0.45
			})
		);
		const dossier = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.28, 0.05, 0.36)), dossierMat);
		dossier.position.set(0.32, 0.89, -0.56);
		dossier.rotation.y = 0.22;
		dossier.layers.set(LAYER_WORLD);
		group.add(monitor, dossier);

		const interiorLight = new THREE.PointLight(0xffdfb0, 2.8, 7.5, 1.6);
		interiorLight.position.set(0, 2.45, -0.1);
		interiorLight.layers.enable(LAYER_WORLD);
		group.add(interiorLight);

		// Grounded floating Civic Hall nameplate on PINS layer
		const labelMat = this.trackMat(
			new THREE.SpriteMaterial({
				map: this.councilTex,
				transparent: true,
				depthTest: true
			})
		);
		const labelSprite = new THREE.Sprite(labelMat);
		labelSprite.scale.set(2.8, 0.62, 1);
		labelSprite.position.set(0, MODEL_HEIGHT.council_hall + 0.35, 0);
		labelSprite.layers.set(LAYER_PINS);
		group.add(labelSprite);

		const pickPayload: PickTarget = {
			kind: 'council_hall',
			gx: COUNCIL_HALL_GRID.gx,
			gy: COUNCIL_HALL_GRID.gy,
			label: 'Council Hall'
		};

		// Interactable door PICK collider (protrudes slightly at entrance steps)
		const doorPick = new THREE.Mesh(this.unitBoxGeo, this.pickMat);
		doorPick.scale.set(1.7, 2.4, 0.9);
		doorPick.position.set(0, 1.2, 1.05);
		doorPick.layers.set(LAYER_PICK);
		doorPick.userData.pick = pickPayload;
		group.add(doorPick);

		// Main hall PICK collider for Iso clicks and Street target checks
		const bodyPick = new THREE.Mesh(this.unitBoxGeo, this.pickMat);
		bodyPick.scale.set(
			COUNCIL_HALL_HALF_FOOTPRINT * 2,
			MODEL_HEIGHT.council_hall,
			COUNCIL_HALL_HALF_FOOTPRINT * 2
		);
		bodyPick.position.set(0, MODEL_HEIGHT.council_hall / 2, 0);
		bodyPick.layers.set(LAYER_PICK);
		bodyPick.userData.pick = pickPayload;
		group.add(bodyPick);

		this.pickables.push(doorPick, bodyPick);
		this.councilHallGroup = group;
		this.landmarksGroup.add(group);
	}

	private syncProjects(world: CityWorld, lens: MapLens): void {
		const seenIds = new Set<string>();

		for (const prj of world.projects) {
			seenIds.add(prj.id);
			let vis = this.projects.get(prj.id);
			if (!vis || vis.blueprint !== prj.blueprint) {
				if (vis) this.removeProjectVisual(vis);
				vis = this.createProjectVisual(prj, world.mapSize);
				this.projects.set(prj.id, vis);
			}
			this.patchProjectVisual(vis, prj, world.mapSize, lens);
		}

		for (const [id, vis] of this.projects) {
			if (!seenIds.has(id)) {
				this.removeProjectVisual(vis);
				this.projects.delete(id);
			}
		}
	}

	private createProjectVisual(prj: CivicProject, mapSize: number): ProjectVisual {
		const root = new THREE.Group();
		root.name = `project:${prj.id}`;
		const pos = gridToWorld(prj.gridX, prj.gridY, mapSize);
		root.position.set(pos.x, 0, pos.z);

		const model = this.assets.instantiate(prj.blueprint, LAYER_WORLD);
		root.add(model);

		const foundation = this.buildFoundationPad();
		root.add(foundation);

		const scaffold = this.buildScaffold(prj.blueprint);
		root.add(scaffold);

		const holdBeacon = this.buildHoldBeacon();
		root.add(holdBeacon);

		const payOkMarker = this.buildPayOkMarker();
		root.add(payOkMarker);

		const workers = this.buildWorkersGroup();
		root.add(workers);

		const citizenQueue = this.buildCitizenQueue();
		root.add(citizenQueue);

		const auditMat = new THREE.MeshBasicMaterial({
			color: 0x10b981,
			transparent: true,
			opacity: 0.78,
			depthWrite: false
		});
		const auditRing = new THREE.Mesh(this.auditRingGeo, auditMat);
		auditRing.position.y = 0.045;
		auditRing.layers.set(LAYER_GOV_OVERLAY);
		root.add(auditRing);

		const pickMesh = new THREE.Mesh(this.unitBoxGeo, this.pickMat);
		pickMesh.layers.set(LAYER_PICK);
		root.add(pickMesh);
		this.pickables.push(pickMesh);

		this.projectsGroup.add(root);

		const initialFraction = this.computeTargetScaleY(prj);
		model.scale.set(1, initialFraction, 1);

		return {
			id: prj.id,
			blueprint: prj.blueprint,
			gridX: prj.gridX,
			gridY: prj.gridY,
			state: prj.state,
			hasDilemma: Boolean(prj.dilemma),
			title: prj.title,
			root,
			model,
			targetScaleY: initialFraction,
			currentScaleY: initialFraction,
			foundation,
			scaffold,
			holdBeacon,
			payOkMarker,
			auditRing,
			workers,
			citizenQueue,
			pickMesh
		};
	}

	private computeTargetScaleY(prj: CivicProject): number {
		const frac = STAGE_METADATA[prj.state]?.fraction ?? 0.5;
		if (FLAT_BLUEPRINTS.has(prj.blueprint)) {
			return Math.max(0.35, frac);
		}
		return Math.max(0.14, frac);
	}

	private patchProjectVisual(
		vis: ProjectVisual,
		prj: CivicProject,
		mapSize: number,
		lens: MapLens
	): void {
		if (vis.gridX !== prj.gridX || vis.gridY !== prj.gridY) {
			vis.gridX = prj.gridX;
			vis.gridY = prj.gridY;
			const pos = gridToWorld(prj.gridX, prj.gridY, mapSize);
			vis.root.position.set(pos.x, 0, pos.z);
		}

		vis.state = prj.state;
		vis.hasDilemma = Boolean(prj.dilemma);
		vis.title = prj.title;

		const frac = STAGE_METADATA[prj.state]?.fraction ?? 0.5;
		vis.targetScaleY = this.computeTargetScaleY(prj);

		// Foundation stakes visible during planning/early funding
		vis.foundation.visible = frac < 0.65 && prj.blueprint !== 'bridge';

		// Construction scaffolding visible while contracted or building
		vis.scaffold.visible =
			(prj.state === 'Contracted' || prj.state === 'InProgress') && !FLAT_BLUEPRINTS.has(prj.blueprint);

		// Amber HOLD! beacon on OnHold or active dilemma
		const nominalH = MODEL_HEIGHT[prj.blueprint] * Math.max(0.45, frac);
		const showHold = prj.state === 'OnHold' || Boolean(prj.dilemma);
		vis.holdBeacon.visible = showHold;
		vis.holdBeacon.position.y = nominalH + 0.65;

		// Green PAY OK marker on InvoiceMatched
		const showPayOk = prj.state === 'InvoiceMatched' && !showHold;
		vis.payOkMarker.visible = showPayOk;
		vis.payOkMarker.position.y = nominalH + 0.65;

		// Workers near InProgress sites
		vis.workers.visible = prj.state === 'InProgress';

		// Citizen queue near OnHold water plant
		vis.citizenQueue.visible = prj.blueprint === 'water' && prj.state === 'OnHold';

		// Audit lens ring (GOV_OVERLAY)
		vis.auditRing.visible = lens === 'audit';
		if (lens === 'audit') {
			const mat = vis.auditRing.material as THREE.MeshBasicMaterial;
			if (showHold) mat.color.setHex(0xf59e0b);
			else if (prj.state === 'Completed') mat.color.setHex(0x10b981);
			else if (prj.state === 'InvoiceMatched') mat.color.setHex(0x22c55e);
			else if (prj.state === 'InProgress' || prj.state === 'Verification') mat.color.setHex(0x38bdf8);
			else mat.color.setHex(0x94a3b8);
		}

		// Height-aware PICK collider
		const pickHeight = Math.max(1.25, MODEL_HEIGHT[prj.blueprint] * frac + 0.25);
		const width = prj.blueprint === 'bridge' ? 2.6 : PROJECT_HALF_FOOTPRINT * 2;
		const depth = prj.blueprint === 'bridge' ? TILE_SIZE - 0.1 : PROJECT_HALF_FOOTPRINT * 2;
		vis.pickMesh.scale.set(width, pickHeight, depth);
		vis.pickMesh.position.set(0, pickHeight / 2, 0);
		vis.pickMesh.userData.pick = {
			kind: 'parcel',
			gx: prj.gridX,
			gy: prj.gridY,
			label: prj.title,
			projectId: prj.id
		} satisfies PickTarget;
	}

	private removeProjectVisual(vis: ProjectVisual): void {
		const idx = this.pickables.indexOf(vis.pickMesh);
		if (idx >= 0) this.pickables.splice(idx, 1);
		this.assets.release(vis.model);
		(vis.auditRing.material as THREE.Material).dispose();
		vis.root.removeFromParent();
	}

	private buildFoundationPad(): THREE.Group {
		const g = new THREE.Group();
		const padGeo = this.trackGeo(new THREE.BoxGeometry(3.3, 0.08, 3.3));
		const padMat = this.trackMat(
			new THREE.MeshStandardMaterial({
				color: 0x3b82f6,
				transparent: true,
				opacity: 0.35,
				roughness: 0.7
			})
		);
		const pad = new THREE.Mesh(padGeo, padMat);
		pad.position.y = 0.04;
		g.add(pad);

		const stakeGeo = this.trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 6));
		const stakeMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 }));
		for (const sx of [-1.5, 1.5]) {
			for (const sz of [-1.5, 1.5]) {
				const s = new THREE.Mesh(stakeGeo, stakeMat);
				s.position.set(sx, 0.3, sz);
				g.add(s);
			}
		}
		setLayerDeep(g, LAYER_WORLD);
		return g;
	}

	private buildScaffold(blueprint: BlueprintKind): THREE.Group {
		const g = new THREE.Group();
		const h = Math.max(1.6, Math.min(3.4, MODEL_HEIGHT[blueprint] * 0.8));
		const poleGeo = this.trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 1, 6));
		const railGeo = this.trackGeo(new THREE.BoxGeometry(3.2, 0.04, 0.04));
		const mat = this.trackMat(
			new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.4, roughness: 0.55 })
		);
		for (const sx of [-1.58, 1.58]) {
			for (const sz of [-1.58, 1.58]) {
				const p = new THREE.Mesh(poleGeo, mat);
				p.scale.set(1, h, 1);
				p.position.set(sx, h / 2, sz);
				g.add(p);
			}
		}
		for (const y of [0.85, h * 0.85]) {
			const r1 = new THREE.Mesh(railGeo, mat);
			r1.position.set(0, y, 1.58);
			const r2 = new THREE.Mesh(railGeo, mat);
			r2.position.set(0, y, -1.58);
			g.add(r1, r2);
		}
		setLayerDeep(g, LAYER_WORLD);
		return g;
	}

	private buildHoldBeacon(): THREE.Group {
		const g = new THREE.Group();
		const diamondGeo = this.trackGeo(new THREE.OctahedronGeometry(0.32, 0));
		const diamondMat = this.trackMat(
			new THREE.MeshStandardMaterial({
				color: 0xf59e0b,
				emissive: 0xd97706,
				emissiveIntensity: 0.95,
				roughness: 0.3,
				metalness: 0.2
			})
		);
		const diamond = new THREE.Mesh(diamondGeo, diamondMat);
		diamond.name = 'beacon-diamond';
		diamond.position.y = 0.25;
		g.add(diamond);

		const beamGeo = this.trackGeo(new THREE.CylinderGeometry(0.07, 0.16, 1.1, 10, 1, true));
		const beamMat = this.trackMat(
			new THREE.MeshBasicMaterial({
				color: 0xf59e0b,
				transparent: true,
				opacity: 0.25,
				side: THREE.DoubleSide,
				depthWrite: false
			})
		);
		const beam = new THREE.Mesh(beamGeo, beamMat);
		beam.position.y = -0.3;
		g.add(beam);

		const spriteMat = this.trackMat(
			new THREE.SpriteMaterial({
				map: this.holdTex,
				transparent: true,
				depthTest: false
			})
		);
		const sprite = new THREE.Sprite(spriteMat);
		sprite.scale.set(1.75, 0.56, 1);
		sprite.position.y = 0.95;
		sprite.renderOrder = 20;
		g.add(sprite);

		setLayerDeep(g, LAYER_PINS);
		return g;
	}

	private buildPayOkMarker(): THREE.Group {
		const g = new THREE.Group();
		const gemGeo = this.trackGeo(new THREE.OctahedronGeometry(0.28, 0));
		const gemMat = this.trackMat(
			new THREE.MeshStandardMaterial({
				color: 0x10b981,
				emissive: 0x059669,
				emissiveIntensity: 0.9,
				roughness: 0.3,
				metalness: 0.2
			})
		);
		const gem = new THREE.Mesh(gemGeo, gemMat);
		gem.name = 'payok-gem';
		gem.position.y = 0.25;
		g.add(gem);

		const spriteMat = this.trackMat(
			new THREE.SpriteMaterial({
				map: this.payOkTex,
				transparent: true,
				depthTest: false
			})
		);
		const sprite = new THREE.Sprite(spriteMat);
		sprite.scale.set(1.8, 0.56, 1);
		sprite.position.y = 0.92;
		sprite.renderOrder = 19;
		g.add(sprite);

		setLayerDeep(g, LAYER_PINS);
		return g;
	}

	private buildWorkersGroup(): THREE.Group {
		const g = new THREE.Group();
		const legGeo = this.trackGeo(new THREE.CylinderGeometry(0.055, 0.05, 0.44, 7));
		const armGeo = this.trackGeo(new THREE.CylinderGeometry(0.045, 0.04, 0.38, 7));
		const torsoGeo = this.trackGeo(new THREE.CylinderGeometry(0.13, 0.12, 0.48, 8));
		const headGeo = this.trackGeo(new THREE.SphereGeometry(0.115, 10, 8));
		const hatGeo = this.trackGeo(new THREE.SphereGeometry(0.135, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2));
		const hammerHandleGeo = this.trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6));
		const hammerHeadGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.07, 0.08));
		const coneGeo = this.trackGeo(new THREE.ConeGeometry(0.13, 0.36, 10));

		const pantsMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 }));
		const vestMat = this.trackMat(
			new THREE.MeshStandardMaterial({
				color: 0xf97316,
				emissive: 0x7c2d12,
				emissiveIntensity: 0.25,
				roughness: 0.7
			})
		);
		const skinMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xd6a77a, roughness: 0.85 }));
		const hatMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 }));
		const metalMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.35 }));
		const coneMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 }));

		const spots: Array<[number, number, number]> = [
			[-1.55, 1.55, 0.4],
			[1.55, 1.45, -0.6],
			[1.62, -1.25, -2.2]
		];
		for (const [x, z, rotY] of spots) {
			const w = new THREE.Group();
			const legL = new THREE.Mesh(legGeo, pantsMat);
			legL.position.set(-0.07, 0.22, 0);
			const legR = new THREE.Mesh(legGeo, pantsMat);
			legR.position.set(0.07, 0.22, 0);

			const torsoPivot = new THREE.Group();
			torsoPivot.position.y = 0.46;
			const torso = new THREE.Mesh(torsoGeo, vestMat);
			torso.position.y = 0.24;
			const head = new THREE.Mesh(headGeo, skinMat);
			head.position.y = 0.62;
			const hat = new THREE.Mesh(hatGeo, hatMat);
			hat.position.y = 0.66;

			const armL = new THREE.Mesh(armGeo, vestMat);
			armL.position.set(-0.18, 0.28, 0.06);
			armL.rotation.x = -0.35;

			const armRPivot = new THREE.Group();
			armRPivot.position.set(0.18, 0.42, 0);
			const armRMesh = new THREE.Mesh(armGeo, vestMat);
			armRMesh.position.y = -0.18;
			const handle = new THREE.Mesh(hammerHandleGeo, hatMat);
			handle.rotation.x = Math.PI / 2;
			handle.position.set(0, -0.34, 0.14);
			const hHead = new THREE.Mesh(hammerHeadGeo, metalMat);
			hHead.position.set(0, -0.34, 0.3);
			armRPivot.add(armRMesh, handle, hHead);

			torsoPivot.add(torso, head, hat, armL, armRPivot);
			w.add(legL, legR, torsoPivot);
			w.position.set(x, 0, z);
			w.rotation.y = rotY;
			w.userData.workerPhase = x * 2.1 + z;
			w.userData.torsoPivot = torsoPivot;
			w.userData.hammerArm = armRPivot;
			g.add(w);
		}

		// Rotating miniature site crane over active builds
		const craneMastMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.3 }));
		const mast = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.16, 3.6, 0.16)), craneMastMat);
		mast.position.set(-1.35, 1.8, -1.35);
		const craneBoom = new THREE.Group();
		craneBoom.name = 'crane-boom';
		craneBoom.position.set(-1.35, 3.55, -1.35);
		const jib = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.8, 0.14, 0.16)), craneMastMat);
		jib.position.set(0.85, 0, 0);
		const cable = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 1.1, 6)), metalMat);
		cable.position.set(1.9, -0.58, 0);
		craneBoom.add(jib, cable);
		g.add(mast, craneBoom);
		g.userData.craneBoom = craneBoom;

		for (const [cx, cz] of [
			[-0.9, 1.72],
			[0.9, 1.72]
		] as const) {
			const c = new THREE.Mesh(coneGeo, coneMat);
			c.position.set(cx, 0.18, cz);
			g.add(c);
		}

		g.traverse((o) => {
			if ((o as THREE.Mesh).isMesh) {
				o.castShadow = true;
				o.receiveShadow = true;
			}
		});
		setLayerDeep(g, LAYER_WORLD);
		return g;
	}

	private buildCitizenQueue(): THREE.Group {
		const g = new THREE.Group();
		const legGeo = this.trackGeo(new THREE.CylinderGeometry(0.052, 0.048, 0.44, 7));
		const armGeo = this.trackGeo(new THREE.CylinderGeometry(0.042, 0.038, 0.36, 7));
		const torsoGeo = this.trackGeo(new THREE.CylinderGeometry(0.12, 0.11, 0.48, 8));
		const headGeo = this.trackGeo(new THREE.SphereGeometry(0.112, 10, 8));
		const canGeo = this.trackGeo(new THREE.BoxGeometry(0.22, 0.3, 0.16));

		const pantsMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 }));
		const skinMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xc9966b, roughness: 0.85 }));
		const shirtPalette = [0x3b82f6, 0x14b8a6, 0xe11d48, 0x8b5cf6, 0xd97706, 0x059669];
		const canBlue = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.45 }));
		const canYellow = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45 }));

		// Queue lined along the front sidewalk approaching the tap stand (+x = 1.2, +z = 1.6)
		for (let i = 0; i < 6; i++) {
			const c = new THREE.Group();
			const shirtMat = this.trackMat(
				new THREE.MeshStandardMaterial({
					color: shirtPalette[i % shirtPalette.length],
					roughness: 0.82
				})
			);
			const legL = new THREE.Mesh(legGeo, pantsMat);
			legL.position.set(-0.06, 0.22, 0);
			const legR = new THREE.Group();
			legR.position.set(0.06, 0.44, 0);
			const legRMesh = new THREE.Mesh(legGeo, pantsMat);
			legRMesh.position.y = -0.22;
			legR.add(legRMesh);

			const body = new THREE.Group();
			body.position.y = 0.44;
			const torso = new THREE.Mesh(torsoGeo, shirtMat);
			torso.position.y = 0.24;
			const head = new THREE.Mesh(headGeo, skinMat);
			head.position.y = 0.62;
			const armL = new THREE.Mesh(armGeo, shirtMat);
			armL.position.set(-0.16, 0.28, 0);
			const armR = new THREE.Mesh(armGeo, shirtMat);
			armR.position.set(0.16, 0.28, 0.08);
			armR.rotation.x = -0.35;
			body.add(torso, head, armL, armR);

			const jerrycan = new THREE.Mesh(canGeo, i % 2 === 0 ? canBlue : canYellow);
			jerrycan.position.set(0.22, 0.15, 0.08);
			c.add(legL, legR, body, jerrycan);

			const qx = 0.85 - i * 0.48;
			const qz = 1.72 + (i % 2 === 0 ? 0.06 : -0.04);
			c.position.set(qx, 0, qz);
			c.rotation.y = Math.PI / 2; // Facing the tap stand
			c.userData.queuePhase = i * 0.9;
			c.userData.head = head;
			c.userData.tapLeg = legR;
			c.userData.body = body;
			g.add(c);
		}

		g.traverse((o) => {
			if ((o as THREE.Mesh).isMesh) {
				o.castShadow = true;
				o.receiveShadow = true;
			}
		});
		setLayerDeep(g, LAYER_WORLD);
		return g;
	}

	private syncPins(world: CityWorld): void {
		const seen = new Set<string>();
		for (const pin of world.publicPins) {
			seen.add(pin.id);
			let vis = this.pins.get(pin.id);
			if (!vis) {
				vis = this.createPinVisual(pin.id, pin.gridX, pin.gridY, world.mapSize);
				this.pins.set(pin.id, vis);
			} else if (vis.gridX !== pin.gridX || vis.gridY !== pin.gridY) {
				vis.gridX = pin.gridX;
				vis.gridY = pin.gridY;
				const pos = gridToWorld(pin.gridX, pin.gridY, world.mapSize);
				vis.root.position.set(pos.x + 1.35, 0, pos.z + 1.35);
			}
		}
		for (const [id, vis] of this.pins) {
			if (!seen.has(id)) {
				vis.root.removeFromParent();
				this.pins.delete(id);
			}
		}
	}

	private createPinVisual(id: string, gx: number, gy: number, mapSize: number): PinVisual {
		const root = new THREE.Group();
		root.name = `pin:${id}`;
		const pos = gridToWorld(gx, gy, mapSize);
		root.position.set(pos.x + 1.35, 0, pos.z + 1.35);

		const poleGeo = this.trackGeo(new THREE.CylinderGeometry(0.035, 0.045, 2.2, 8));
		const poleMat = this.trackMat(
			new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.4, roughness: 0.45 })
		);
		const pole = new THREE.Mesh(poleGeo, poleMat);
		pole.position.y = 1.1;
		root.add(pole);

		const capGeo = this.trackGeo(new THREE.SphereGeometry(0.18, 12, 10));
		const capMat = this.trackMat(
			new THREE.MeshStandardMaterial({
				color: 0x06b6d4,
				emissive: 0x0891b2,
				emissiveIntensity: 0.95,
				roughness: 0.25
			})
		);
		const cap = new THREE.Mesh(capGeo, capMat);
		cap.position.y = 2.25;
		root.add(cap);

		const flagGeo = this.trackGeo(new THREE.BoxGeometry(0.55, 0.28, 0.04));
		const flagMat = this.trackMat(
			new THREE.MeshStandardMaterial({
				color: 0x22d3ee,
				emissive: 0x0e7490,
				emissiveIntensity: 0.45,
				roughness: 0.4
			})
		);
		const flag = new THREE.Mesh(flagGeo, flagMat);
		flag.position.set(0.3, 1.92, 0);
		root.add(flag);

		setLayerDeep(root, LAYER_PINS);
		this.pinsGroup.add(root);
		return { id, gridX: gx, gridY: gy, root, cap };
	}

	private syncWalkers(world: CityWorld): void {
		const seen = new Set<string>();
		const half = (world.mapSize / 2) * TILE_SIZE;

		for (let idx = 0; idx < world.walkers.length; idx++) {
			const w = world.walkers[idx];
			seen.add(w.id);
			const wx = w.x * TILE_SIZE - half;
			const wz = w.y * TILE_SIZE - half;
			const yaw = Math.atan2(w.dirX, w.dirY);

			let vis = this.walkers.get(w.id);
			if (!vis || vis.kind !== w.kind) {
				if (vis) vis.root.removeFromParent();
				vis = this.createWalkerVisual(w, wx, wz, yaw, idx);
				this.walkers.set(w.id, vis);
			} else {
				vis.targetYaw = yaw;
			}
		}

		for (const [id, vis] of this.walkers) {
			if (!seen.has(id)) {
				vis.root.removeFromParent();
				this.walkers.delete(id);
			}
		}
	}

	private createWalkerVisual(
		w: WalkerEntity,
		wx: number,
		wz: number,
		yaw: number,
		idx: number
	): WalkerVisual {
		const root = new THREE.Group();
		root.name = `walker:${w.id}`;
		root.position.set(wx, 0, wz);
		root.rotation.y = yaw;

		const horizontal = Math.abs(w.dirX) >= Math.abs(w.dirY);
		const axis: 'x' | 'z' = horizontal ? 'x' : 'z';
		const dir: 1 | -1 = (horizontal ? w.dirX : w.dirY) >= 0 ? 1 : -1;
		const laneOffset = ((idx % 3) - 1) * 0.55;

		if (w.kind === 'truck') {
			const isSedan = idx % 2 === 1;
			const chassis = new THREE.Group();
			const wheelMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.88 }));
			const lampMat = this.trackMat(
				new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfde047, emissiveIntensity: 1.6 })
			);
			const brakeMat = this.trackMat(
				new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: 0.7 })
			);

			let strobe: THREE.Mesh;
			if (isSedan) {
				// Municipal Patrol / Inspector Sedan with glossy PBR metallic paint & reflective cabin glass
				const bodyMat = this.trackMat(
					new THREE.MeshPhysicalMaterial({
						color: 0xf8fafc,
						roughness: 0.22,
						metalness: 0.35,
						clearcoat: 1.0,
						clearcoatRoughness: 0.12
					})
				);
				const stripeMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 }));
				const lower = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.84, 0.36, 1.72)), bodyMat);
				lower.position.set(0, 0.32, 0);
				const cabin = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.72, 0.34, 0.9)), this.pbr.glass);
				cabin.position.set(0, 0.65, -0.06);
				const roof = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.7, 0.06, 0.72)), bodyMat);
				roof.position.set(0, 0.84, -0.06);
				const stripe = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.86, 0.12, 1.5)), stripeMat);
				stripe.position.set(0, 0.34, 0);

				const hlGeo = this.trackGeo(new THREE.BoxGeometry(0.16, 0.08, 0.04));
				const hlL = new THREE.Mesh(hlGeo, lampMat);
				hlL.position.set(-0.26, 0.34, 0.87);
				const hlR = new THREE.Mesh(hlGeo, lampMat);
				hlR.position.set(0.26, 0.34, 0.87);
				const blL = new THREE.Mesh(hlGeo, brakeMat);
				blL.position.set(-0.26, 0.34, -0.87);
				const blR = new THREE.Mesh(hlGeo, brakeMat);
				blR.position.set(0.26, 0.34, -0.87);

				const strobeMat = this.trackMat(
					new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.5 })
				);
				strobe = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.42, 0.07, 0.12)), strobeMat);
				strobe.position.set(0, 0.9, -0.06);
				chassis.add(lower, cabin, roof, stripe, hlL, hlR, blL, blR, strobe);
			} else {
				const cabMat = this.trackMat(
					new THREE.MeshPhysicalMaterial({
						color: 0xfacc15,
						roughness: 0.3,
						metalness: 0.2,
						clearcoat: 0.75
					})
				);
				const bedMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 }));
				const strobeMat = this.trackMat(
					new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 1.5 })
				);
				const cab = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.78, 0.58, 0.62)), cabMat);
				cab.position.set(0, 0.45, 0.44);
				const windshield = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.68, 0.24, 0.05)), this.pbr.glass);
				windshield.position.set(0, 0.54, 0.74);
				const bed = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.82, 0.48, 0.98)), bedMat);
				bed.position.set(0, 0.4, -0.36);

				const hlGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.1, 0.04));
				const hlL = new THREE.Mesh(hlGeo, lampMat);
				hlL.position.set(-0.22, 0.34, 0.76);
				const hlR = new THREE.Mesh(hlGeo, lampMat);
				hlR.position.set(0.22, 0.34, 0.76);
				const blL = new THREE.Mesh(hlGeo, brakeMat);
				blL.position.set(-0.24, 0.32, -0.86);
				const blR = new THREE.Mesh(hlGeo, brakeMat);
				blR.position.set(0.24, 0.32, -0.86);

				strobe = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 8)), strobeMat);
				strobe.position.set(0, 0.78, 0.42);
				chassis.add(cab, windshield, bed, hlL, hlR, blL, blR, strobe);
			}

			const wheelGeo = this.trackGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.88, 12));
			wheelGeo.rotateZ(Math.PI / 2);
			const frontAxle = new THREE.Group();
			frontAxle.position.set(0, 0.17, 0.46);
			frontAxle.add(new THREE.Mesh(wheelGeo, wheelMat));

			const backAxle = new THREE.Group();
			backAxle.position.set(0, 0.17, -0.48);
			backAxle.add(new THREE.Mesh(wheelGeo, wheelMat));

			root.add(chassis, frontAxle, backAxle);
			root.traverse((o) => {
				if ((o as THREE.Mesh).isMesh) {
					o.castShadow = true;
					o.receiveShadow = true;
				}
			});
			setLayerDeep(root, LAYER_WORLD);
			this.walkersGroup.add(root);
			const maxSpeed = isSedan ? 3.8 : 3.1;
			return {
				id: w.id,
				kind: w.kind,
				vehicleKind: isSedan ? 'patrol_sedan' : 'dump_truck',
				root,
				targetYaw: yaw,
				currentYaw: yaw,
				walkPhase: idx * 1.3,
				speed: maxSpeed,
				currentSpeed: maxSpeed,
				axis,
				dir,
				laneOffset,
				frontAxle,
				backAxle,
				cabGroup: chassis,
				strobe,
				brakeMat
			};
		}

		const palette = [0x3b82f6, 0x10b981, 0xe11d48, 0x8b5cf6, 0x0ea5e9];
		const color = w.kind === 'inspector' ? 0x0ea5e9 : palette[idx % palette.length];
		const torsoMat = this.trackMat(new THREE.MeshStandardMaterial({ color, roughness: 0.75 }));
		const skinMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xd6a77a, roughness: 0.85 }));
		const legsMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 }));

		const legGeo = this.trackGeo(new THREE.CylinderGeometry(0.055, 0.048, 0.46, 7));
		const armGeo = this.trackGeo(new THREE.CylinderGeometry(0.042, 0.036, 0.4, 7));

		const leftLeg = new THREE.Group();
		leftLeg.position.set(-0.07, 0.46, 0);
		const leftLegMesh = new THREE.Mesh(legGeo, legsMat);
		leftLegMesh.position.y = -0.23;
		leftLeg.add(leftLegMesh);

		const rightLeg = new THREE.Group();
		rightLeg.position.set(0.07, 0.46, 0);
		const rightLegMesh = new THREE.Mesh(legGeo, legsMat);
		rightLegMesh.position.y = -0.23;
		rightLeg.add(rightLegMesh);

		const bodyGroup = new THREE.Group();
		bodyGroup.position.y = 0.46;
		const torso = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.13, 0.115, 0.48, 8)), torsoMat);
		torso.position.y = 0.24;
		const head = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.115, 10, 8)), skinMat);
		head.position.y = 0.62;
		bodyGroup.add(torso, head);

		const leftArm = new THREE.Group();
		leftArm.position.set(-0.17, 0.42, 0);
		const leftArmMesh = new THREE.Mesh(armGeo, torsoMat);
		leftArmMesh.position.y = -0.18;
		leftArm.add(leftArmMesh);

		const rightArm = new THREE.Group();
		rightArm.position.set(0.17, 0.42, 0);
		const rightArmMesh = new THREE.Mesh(armGeo, torsoMat);
		rightArmMesh.position.y = -0.18;
		rightArm.add(rightArmMesh);

		bodyGroup.add(leftArm, rightArm);
		root.add(leftLeg, rightLeg, bodyGroup);

		root.traverse((o) => {
			if ((o as THREE.Mesh).isMesh) {
				o.castShadow = true;
				o.receiveShadow = true;
			}
		});
		setLayerDeep(root, LAYER_WORLD);
		this.walkersGroup.add(root);

		return {
			id: w.id,
			kind: w.kind,
			root,
			targetYaw: yaw,
			currentYaw: yaw,
			walkPhase: idx * 1.7,
			speed: w.kind === 'inspector' ? 1.85 : 1.5,
			currentSpeed: w.kind === 'inspector' ? 1.85 : 1.5,
			axis,
			dir,
			laneOffset,
			bodyGroup,
			leftLeg,
			rightLeg,
			leftArm,
			rightArm
		};
	}

	private syncDroneTargets(world: CityWorld): void {
		const priority = world.projects.filter(
			(p) => p.state === 'OnHold' || p.state === 'Verification' || Boolean(p.dilemma)
		);
		const fallback = priority.length > 0 ? priority : world.projects.filter((p) => p.state === 'InProgress');

		if (fallback.length > 0) {
			this.droneTargets = fallback.map((p) => {
				const c = gridToWorld(p.gridX, p.gridY, world.mapSize);
				return new THREE.Vector3(c.x, Math.max(4.4, MODEL_HEIGHT[p.blueprint] + 1.8), c.z);
			});
		} else {
			const ch = gridToWorld(COUNCIL_HALL_GRID.gx, COUNCIL_HALL_GRID.gy, world.mapSize);
			this.droneTargets = [new THREE.Vector3(ch.x, 6.2, ch.z)];
		}
	}

	private syncSelectionAndHover(
		world: CityWorld,
		selectedTile: { gx: number; gy: number } | null,
		activeBlueprint: BlueprintKind
	): void {
		if (
			selectedTile &&
			selectedTile.gx >= 0 &&
			selectedTile.gy >= 0 &&
			selectedTile.gx < world.mapSize &&
			selectedTile.gy < world.mapSize
		) {
			const pos = gridToWorld(selectedTile.gx, selectedTile.gy, world.mapSize);
			this.selectionRing.position.set(pos.x, 0, pos.z);
			this.selectionRing.visible = true;
		} else {
			this.selectionRing.visible = false;
		}

		// Subtle blueprint validity tint on hover ring
		if (this.hoverTile) {
			const terrain = world.terrain[this.hoverTile.gy]?.[this.hoverTile.gx];
			const occupied =
				world.projects.some(
					(p) => p.gridX === this.hoverTile!.gx && p.gridY === this.hoverTile!.gy
				) ||
				(this.hoverTile.gx === COUNCIL_HALL_GRID.gx && this.hoverTile.gy === COUNCIL_HALL_GRID.gy);
			const validCanalBridge = activeBlueprint === 'bridge' && terrain === 'canal' && !occupied;
			const validLand = activeBlueprint !== 'bridge' && terrain === 'grass' && !occupied;
			this.hoverFillMat.color.setHex(validCanalBridge || validLand ? 0x38bdf8 : 0xf8fafc);
		}
	}

	getCanalDistanceTiles(worldX: number, worldZ: number): number {
		const canalZ = gridToWorld(0, SLUICE_GATE_GRID.gy, this.mapSize).z;
		const distZ = Math.abs(worldZ - canalZ) / TILE_SIZE;
		const outX = Math.max(0, Math.abs(worldX) - (this.mapSize * TILE_SIZE) / 2) / TILE_SIZE;
		return Math.hypot(distZ, outX);
	}

	update(dt: number, elapsed: number, reduceMotion = false, playerPos?: THREE.Vector3): void {
		const lerpAlpha = 1 - Math.exp(-Math.min(dt, 0.1) * 7.5);
		// Frozen clock drives every elapsed-time ornament when reduceMotion is on.
		const animTime = reduceMotion ? 0 : elapsed;

		// 1. Animate PBR canal water vertices, normal ripples & sluice gate wheel
		if (this.pbr.waterNormals && !reduceMotion) {
			this.pbr.waterNormals.offset.x = (elapsed * 0.085) % 1;
			this.pbr.waterNormals.offset.y = (elapsed * 0.024) % 1;
		}
		if (this.sluiceWheel) {
			this.sluiceWheel.rotation.z = reduceMotion ? 0 : canalSluiceWheelAngle(animTime);
		}
		if (this.sluiceFoamMat) {
			this.sluiceFoamMat.opacity = reduceMotion ? 0.2 : 0.24 + 0.14 * Math.sin(animTime * 4.5);
		}
		if (this.canalWaterMesh && this.canalBaseY) {
			const pos = this.canalWaterMesh.geometry.attributes.position as THREE.BufferAttribute;
			for (let i = 0; i < pos.count; i++) {
				const x = pos.getX(i);
				const z = pos.getZ(i);
				const wave = reduceMotion ? 0 : canalWaveHeight(x, z, animTime, this.sluiceGateX);
				pos.setY(i, this.canalBaseY[i] + wave);
			}
			pos.needsUpdate = true;
		}

		// 2. Animate projects (height growth, beacons, workers, citizen queues, lamp flicker)
		for (const vis of this.projects.values()) {
			if (Math.abs(vis.currentScaleY - vis.targetScaleY) > 0.001) {
				vis.currentScaleY = THREE.MathUtils.lerp(vis.currentScaleY, vis.targetScaleY, lerpAlpha);
				vis.model.scale.set(1, vis.currentScaleY, 1);
			}

			if (vis.holdBeacon.visible) {
				const bob = reduceMotion ? 0 : Math.sin(animTime * 3.6 + vis.gridX) * 0.16;
				const diamond = vis.holdBeacon.getObjectByName('beacon-diamond');
				if (diamond) {
					diamond.rotation.y = reduceMotion ? 0 : animTime * 2.1;
					diamond.position.y = 0.25 + bob;
				}
			}

			if (vis.payOkMarker.visible) {
				const bob = reduceMotion ? 0 : Math.sin(animTime * 2.8 + vis.gridY) * 0.12;
				const gem = vis.payOkMarker.getObjectByName('payok-gem');
				if (gem) {
					gem.rotation.y = reduceMotion ? 0 : animTime * 1.6;
					gem.position.y = 0.25 + bob;
				}
			}

			if (vis.workers.visible) {
				for (const child of vis.workers.children) {
					const ph = child.userData.workerPhase as number | undefined;
					if (ph !== undefined) {
						const beat = reduceMotion ? 0 : Math.sin(animTime * 6.5 + ph);
						const hammerArm = child.userData.hammerArm as THREE.Group | undefined;
						const torsoPivot = child.userData.torsoPivot as THREE.Group | undefined;
						if (hammerArm) hammerArm.rotation.x = -0.75 + beat * 0.85;
						if (torsoPivot) torsoPivot.rotation.x = 0.12 + Math.max(0, beat) * 0.12;
						child.position.y = Math.abs(beat) * 0.025;
					}
				}
				const craneBoom = vis.workers.userData.craneBoom as THREE.Group | undefined;
				if (craneBoom && !reduceMotion) {
					craneBoom.rotation.y = Math.sin(animTime * 0.45 + vis.gridX) * 0.85;
				}
			}

			if (vis.citizenQueue.visible) {
				for (const child of vis.citizenQueue.children) {
					const ph = child.userData.queuePhase as number | undefined;
					if (ph !== undefined && !reduceMotion) {
						const head = child.userData.head as THREE.Mesh | undefined;
						const tapLeg = child.userData.tapLeg as THREE.Group | undefined;
						const body = child.userData.body as THREE.Group | undefined;
						if (head) head.rotation.y = Math.sin(animTime * 1.6 + ph) * 0.35;
						if (tapLeg) tapLeg.rotation.x = Math.max(0, Math.sin(animTime * 4.5 + ph)) * 0.25;
						if (body) body.rotation.z = Math.sin(animTime * 1.8 + ph) * 0.04;
					}
				}
			}

			// Spec: Solar Lamps fault flicker on hold
			if (vis.blueprint === 'lighting' && (vis.state === 'OnHold' || vis.hasDilemma)) {
				const flicker = reduceMotion
					? 0.55
					: Math.sin(animTime * 23) * Math.cos(animTime * 11) > -0.25
						? 1.15
						: 0.1;
				vis.model.traverse((o) => {
					if (o.userData.lampHead && (o as THREE.Mesh).isMesh) {
						const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial;
						if (m && 'emissiveIntensity' in m) m.emissiveIntensity = flicker;
					}
				});
			}
		}

		// 3. Animate Inspection Drone (patrols Verification/OnHold sites + spins rotors)
		if (this.droneTargets.length > 0) {
			if (reduceMotion) {
				// Park the inspector drone statically over its first target: no orbit, rotor spin or cone pulse.
				const anchor = this.droneTargets[0];
				this.dronePos.set(anchor.x, anchor.y + 0.6, anchor.z);
				this.droneRig.position.copy(this.dronePos);
				this.droneRig.rotation.set(0, 0, 0);
				const coneMat = this.droneScanCone.material as THREE.MeshBasicMaterial;
				coneMat.opacity = 0.12;
			} else {
				const idx = Math.floor(elapsed / 8) % this.droneTargets.length;
				const anchor = this.droneTargets[idx];
				const orbitX = anchor.x + Math.cos(elapsed * 0.85) * 1.4;
				const orbitZ = anchor.z + Math.sin(elapsed * 0.85) * 1.4;
				const orbitY = anchor.y + Math.sin(elapsed * 2.4) * 0.22;

				const prevX = this.dronePos.x;
				const prevZ = this.dronePos.z;
				const moveAlpha = 1 - Math.exp(-Math.min(dt, 0.1) * 2.2);
				this.dronePos.x = THREE.MathUtils.lerp(this.dronePos.x, orbitX, moveAlpha);
				this.dronePos.y = THREE.MathUtils.lerp(this.dronePos.y, orbitY, moveAlpha);
				this.dronePos.z = THREE.MathUtils.lerp(this.dronePos.z, orbitZ, moveAlpha);

				this.droneRig.position.copy(this.dronePos);
				const vx = (this.dronePos.x - prevX) / Math.max(dt, 0.016);
				const vz = (this.dronePos.z - prevZ) / Math.max(dt, 0.016);
				this.droneRig.rotation.z = THREE.MathUtils.clamp(-vx * 0.06, -0.22, 0.22);
				this.droneRig.rotation.x = THREE.MathUtils.clamp(vz * 0.06, -0.22, 0.22);
				this.droneRig.rotation.y = elapsed * 0.5;

				for (const rotor of this.droneModel.spinners) {
					const speed = (rotor.userData.spin as number) || 36;
					rotor.rotation.y += speed * dt;
				}
				const coneMat = this.droneScanCone.material as THREE.MeshBasicMaterial;
				coneMat.opacity = 0.1 + 0.06 * Math.sin(elapsed * 4.5);
			}
		}

		// 4. Animate PublicNeedPin caps
		for (const pin of this.pins.values()) {
			const s = reduceMotion ? 1 : 1 + Math.sin(animTime * 3.8 + pin.gridX) * 0.15;
			pin.cap.scale.setScalar(s);
		}

		// 5. Continuous 60fps articulated walkers & crosswalk-yielding vehicles
		const roadCenter = (3.5 - this.mapSize / 2) * TILE_SIZE;
		const roadBound = (this.mapSize / 2) * TILE_SIZE - 1.1;
		for (const w of this.walkers.values()) {
			let yielding = false;
			if (!reduceMotion && w.kind === 'truck') {
				for (const other of this.walkers.values()) {
					if (other.id === w.id || other.kind === 'truck') continue;
					const fwd =
						w.axis === 'x'
							? (other.root.position.x - w.root.position.x) * w.dir
							: (other.root.position.z - w.root.position.z) * w.dir;
					const lat =
						w.axis === 'x'
							? Math.abs(other.root.position.z - w.root.position.z)
							: Math.abs(other.root.position.x - w.root.position.x);
					if (fwd > 0.6 && fwd < 2.8 && lat < 1.35) {
						yielding = true;
						break;
					}
				}
				if (!yielding && playerPos) {
					const fwd =
						w.axis === 'x'
							? (playerPos.x - w.root.position.x) * w.dir
							: (playerPos.z - w.root.position.z) * w.dir;
					const lat =
						w.axis === 'x'
							? Math.abs(playerPos.z - w.root.position.z)
							: Math.abs(playerPos.x - w.root.position.x);
					if (fwd > 0.6 && fwd < 3.1 && lat < 1.45) yielding = true;
				}
			}

			const desiredSpeed = reduceMotion || yielding ? 0 : w.speed;
			w.currentSpeed = THREE.MathUtils.lerp(w.currentSpeed, desiredSpeed, Math.min(1, dt * 8));

			if (!reduceMotion) {
				const step = w.currentSpeed * dt * w.dir;
				if (w.axis === 'x') {
					w.root.position.x += step;
					w.root.position.z = THREE.MathUtils.lerp(w.root.position.z, roadCenter + w.laneOffset, 0.08);
					if (w.root.position.x > roadBound) {
						w.root.position.x = roadBound;
						w.dir = -1;
					} else if (w.root.position.x < -roadBound) {
						w.root.position.x = -roadBound;
						w.dir = 1;
					}
					w.targetYaw = w.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
				} else {
					w.root.position.z += step;
					w.root.position.x = THREE.MathUtils.lerp(w.root.position.x, roadCenter + w.laneOffset, 0.08);
					if (w.root.position.z > roadBound) {
						w.root.position.z = roadBound;
						w.dir = -1;
					} else if (w.root.position.z < -roadBound) {
						w.root.position.z = -roadBound;
						w.dir = 1;
					}
					w.targetYaw = w.dir > 0 ? 0 : Math.PI;
				}
				const onBridgeDeck = w.axis === 'z' && w.root.position.z > 3.6 && w.root.position.z < 8.4;
				const targetGroundY = onBridgeDeck ? 0.36 : 0;
				w.root.position.y = THREE.MathUtils.lerp(w.root.position.y, targetGroundY, 0.16);
			}

			let deltaYaw = w.targetYaw - w.currentYaw;
			while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
			while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
			w.currentYaw += deltaYaw * Math.min(1, dt * 8);
			w.root.rotation.y = w.currentYaw;

			if (!reduceMotion) {
				w.walkPhase += w.currentSpeed * dt * 3.8;
				if (w.kind === 'truck') {
					if (w.frontAxle) w.frontAxle.rotation.x += (w.currentSpeed * dt) / 0.17;
					if (w.backAxle) w.backAxle.rotation.x += (w.currentSpeed * dt) / 0.17;
					if (w.cabGroup) {
						w.cabGroup.position.y = w.currentSpeed > 0.2 ? Math.sin(animTime * 28) * 0.008 : 0;
					}
					if (w.brakeMat) {
						w.brakeMat.emissiveIntensity = yielding ? 3.2 : 0.65;
					}
					if (w.strobe) {
						const sMat = w.strobe.material as THREE.MeshStandardMaterial;
						sMat.emissiveIntensity = Math.sin(animTime * 11) > 0 ? 2.4 : 0.25;
					}
				} else {
					const swing = Math.sin(w.walkPhase) * 0.65;
					if (w.leftLeg) w.leftLeg.rotation.x = swing;
					if (w.rightLeg) w.rightLeg.rotation.x = -swing;
					if (w.leftArm) w.leftArm.rotation.x = -swing * 0.8;
					if (w.rightArm) w.rightArm.rotation.x = swing * 0.8;
					if (w.bodyGroup) w.bodyGroup.position.y = 0.46 + Math.abs(Math.cos(w.walkPhase)) * 0.055;
				}
			}
		}

		// 5b. Gentle breeze sway on park trees
		if (!reduceMotion) {
			for (const t of this.swayingTrees) {
				t.root.rotation.z = Math.sin(animTime * 1.3 + t.phase) * 0.038;
			}
		}

		// 6. Subtle pulse on selection ring
		if (this.selectionRing.visible) {
			const pulse = reduceMotion ? 1 : 1 + Math.sin(animTime * 3.2) * 0.014;
			this.selectionRing.scale.set(pulse, 1, pulse);
		}

		// Keep lens-reactive audit rings subtle
		if (this.activeLens === 'audit') {
			const pulse = reduceMotion ? 0.72 : 0.65 + 0.22 * Math.sin(animTime * 2.5);
			for (const vis of this.projects.values()) {
				if (vis.state === 'OnHold' || vis.hasDilemma) {
					(vis.auditRing.material as THREE.MeshBasicMaterial).opacity = pulse;
				}
			}
		}

		// Keep selectedTile referenced so TS knows it's tracked cleanly
		if (this.selectedTile && !this.selectionRing.visible) {
			const pos = gridToWorld(this.selectedTile.gx, this.selectedTile.gy, this.mapSize);
			this.selectionRing.position.set(pos.x, 0, pos.z);
			this.selectionRing.visible = true;
		}
	}

	private disposeSubtree(group: THREE.Group): void {
		const geoms = new Set<THREE.BufferGeometry>();
		const mats = new Set<THREE.Material>();
		group.traverse((o) => {
			const mesh = o as THREE.Mesh | THREE.LineSegments;
			if (mesh.geometry) geoms.add(mesh.geometry);
			if (mesh.material) {
				const arr = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
				for (const m of arr) mats.add(m);
			}
		});
		while (group.children.length > 0) {
			group.remove(group.children[0]);
		}
		for (const g of geoms) g.dispose();
		for (const m of mats) {
			if (!this.pbrMatSet.has(m)) m.dispose();
		}
	}

	dispose(): void {
		for (const vis of this.projects.values()) {
			this.assets.release(vis.model);
			(vis.auditRing.material as THREE.Material).dispose();
		}
		this.projects.clear();

		this.assets.release(this.droneModel);

		this.disposeSubtree(this.terrainGroup);
		this.pbr.dispose();

		for (const g of this.sharedGeoms) g.dispose();
		for (const m of this.sharedMats) m.dispose();
		for (const t of this.sharedTextures) t.dispose();
		this.sharedGeoms.length = 0;
		this.sharedMats.length = 0;
		this.sharedTextures.length = 0;
		this.pickables.length = 0;

		this.root.removeFromParent();
	}
}
