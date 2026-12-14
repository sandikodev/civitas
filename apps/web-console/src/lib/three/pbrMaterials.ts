import * as THREE from 'three';

/**
 * Procedural PBR Material & Normal-Map Generator.
 * Runs synchronously at boot with zero network downloads and gracefully
 * degrades to plain MeshStandardMaterials in non-DOM test environments.
 */
export interface PbrPalette {
	apronGrass: THREE.MeshStandardMaterial;
	grassLight: THREE.MeshStandardMaterial;
	grassDark: THREE.MeshStandardMaterial;
	parkGrass: THREE.MeshStandardMaterial;
	asphalt: THREE.MeshStandardMaterial;
	dash: THREE.MeshStandardMaterial;
	curb: THREE.MeshStandardMaterial;
	plazaStone: THREE.MeshStandardMaterial;
	canalBed: THREE.MeshStandardMaterial;
	canalWall: THREE.MeshStandardMaterial;
	canalWater: THREE.MeshStandardMaterial;
	waterNormals: THREE.CanvasTexture | null;
	stuccoWall: THREE.MeshStandardMaterial;
	stuccoTrim: THREE.MeshStandardMaterial;
	terracotta: THREE.MeshStandardMaterial;
	wood: THREE.MeshStandardMaterial;
	steel: THREE.MeshStandardMaterial;
	glass: THREE.MeshPhysicalMaterial;
	litWindow: THREE.MeshStandardMaterial;
	solarCell: THREE.MeshPhysicalMaterial;
	dispose(): void;
}

function deterministicNoise(x: number, y: number, seed: number): number {
	const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
	return n - Math.floor(n);
}

function createProceduralCanvasTexture(
	size: number,
	repeatX: number,
	repeatY: number,
	isColor: boolean,
	painter: (ctx: CanvasRenderingContext2D, size: number) => void
): THREE.CanvasTexture | null {
	if (typeof document === 'undefined') return null;
	const canvas = document.createElement('canvas');
	canvas.width = size;
	canvas.height = size;
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	painter(ctx, size);

	const tex = new THREE.CanvasTexture(canvas);
	tex.wrapS = THREE.RepeatWrapping;
	tex.wrapT = THREE.RepeatWrapping;
	tex.repeat.set(repeatX, repeatY);
	tex.anisotropy = 4;
	if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
	tex.needsUpdate = true;
	return tex;
}

function heightToNormalTexture(
	size: number,
	repeatX: number,
	repeatY: number,
	strength: number,
	heightAt: (x: number, y: number) => number
): THREE.DataTexture | null {
	const data = new Uint8Array(size * size * 4);
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const xL = (x - 1 + size) % size;
			const xR = (x + 1) % size;
			const yU = (y - 1 + size) % size;
			const yD = (y + 1) % size;
			const dX = (heightAt(xR, y) - heightAt(xL, y)) * strength;
			const dY = (heightAt(x, yD) - heightAt(x, yU)) * strength;
			const invLen = 1 / Math.hypot(dX, dY, 1);
			const nx = (-dX * invLen * 0.5 + 0.5) * 255;
			const ny = (-dY * invLen * 0.5 + 0.5) * 255;
			const nz = (invLen * 0.5 + 0.5) * 255;
			const idx = (y * size + x) * 4;
			data[idx] = nx & 255;
			data[idx + 1] = ny & 255;
			data[idx + 2] = nz & 255;
			data[idx + 3] = 255;
		}
	}
	const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
	tex.wrapS = THREE.RepeatWrapping;
	tex.wrapT = THREE.RepeatWrapping;
	tex.repeat.set(repeatX, repeatY);
	tex.needsUpdate = true;
	return tex;
}

function createWaterNormalTexture(size = 128): THREE.CanvasTexture | null {
	return createProceduralCanvasTexture(size, 6, 1.5, false, (ctx, s) => {
		const img = ctx.createImageData(s, s);
		for (let y = 0; y < s; y++) {
			for (let x = 0; x < s; x++) {
				const u = (x / s) * Math.PI * 2;
				const v = (y / s) * Math.PI * 2;
				const dX =
					Math.cos(u * 3 + v * 2) * 0.35 +
					Math.cos(u * 5 - v * 3) * 0.22 +
					Math.cos(u * 9 + v * 7) * 0.12;
				const dY =
					Math.sin(v * 4 + u * 2) * 0.35 +
					Math.sin(v * 6 - u * 4) * 0.2 +
					Math.cos(u * 8 - v * 6) * 0.1;
				const inv = 1 / Math.hypot(dX, dY, 1);
				const idx = (y * s + x) * 4;
				img.data[idx] = ((-dX * inv * 0.5 + 0.5) * 255) & 255;
				img.data[idx + 1] = ((-dY * inv * 0.5 + 0.5) * 255) & 255;
				img.data[idx + 2] = ((inv * 0.5 + 0.5) * 255) & 255;
				img.data[idx + 3] = 255;
			}
		}
		ctx.putImageData(img, 0, 0);
	});
}

function optTex<K extends string>(key: K, tex: THREE.Texture | null): Partial<Record<K, THREE.Texture>> {
	return tex ? ({ [key]: tex } as Partial<Record<K, THREE.Texture>>) : {};
}

export function createPbrPalette(): PbrPalette {
	const textures: THREE.Texture[] = [];
	const materials: THREE.Material[] = [];

	const trackT = <T extends THREE.Texture | null>(t: T): T => {
		if (t) textures.push(t);
		return t;
	};
	const trackM = <T extends THREE.Material>(m: T): T => {
		materials.push(m);
		return m;
	};

	// 1. Weathered Asphalt Albedo + Micro-Aggregate Normal + Damp Roughness
	const asphaltColor = trackT(
		createProceduralCanvasTexture(128, 1, 1, true, (ctx, s) => {
			ctx.fillStyle = '#333b46';
			ctx.fillRect(0, 0, s, s);
			for (let y = 0; y < s; y += 2) {
				for (let x = 0; x < s; x += 2) {
					const r = deterministicNoise(x, y, 1);
					const tone = Math.round(48 + r * 12);
					ctx.fillStyle = `rgb(${tone},${tone + 5},${tone + 11})`;
					ctx.fillRect(x, y, 2, 2);
				}
			}
			// Subtle tire wear wheel tracks
			ctx.fillStyle = 'rgba(18, 22, 28, 0.24)';
			ctx.fillRect(24, 0, 22, s);
			ctx.fillRect(s - 46, 0, 22, s);
		})
	);
	const asphaltNormal = trackT(
		heightToNormalTexture(64, 2, 2, 0.65, (x, y) => deterministicNoise(x, y, 2))
	);
	const asphaltRough = trackT(
		createProceduralCanvasTexture(64, 1, 1, false, (ctx, s) => {
			ctx.fillStyle = '#cfcfcf';
			ctx.fillRect(0, 0, s, s);
			for (let y = 0; y < s; y += 2) {
				for (let x = 0; x < s; x += 2) {
					const n = deterministicNoise(x, y, 3);
					const v = Math.round(165 + n * 65);
					ctx.fillStyle = `rgb(${v},${v},${v})`;
					ctx.fillRect(x, y, 2, 2);
				}
			}
		})
	);

	// 2. Botanical Grass Albedo & Normal
	const makeGrassColor = (baseHex: string, seed: number, repeat = 1) =>
		trackT(
			createProceduralCanvasTexture(96, repeat, repeat, true, (ctx, s) => {
				ctx.fillStyle = baseHex;
				ctx.fillRect(0, 0, s, s);
				for (let i = 0; i < 420; i++) {
					const x = Math.floor(deterministicNoise(i, 1, seed) * s);
					const y = Math.floor(deterministicNoise(i, 2, seed) * s);
					const dark = deterministicNoise(i, 3, seed) > 0.5;
					ctx.fillStyle = dark ? 'rgba(28, 58, 26, 0.11)' : 'rgba(148, 198, 114, 0.09)';
					ctx.fillRect(x, y, 2, 3);
				}
			})
		);
	const grassNormal = trackT(
		heightToNormalTexture(64, 2, 2, 0.45, (x, y) => deterministicNoise(x, y, 5))
	);
	const apronNormal = trackT(
		heightToNormalTexture(64, 48, 48, 0.4, (x, y) => deterministicNoise(x, y, 6))
	);

	// 3. Limestone / Concrete Paver Grid (Plaza & Sidewalks)
	const plazaColor = trackT(
		createProceduralCanvasTexture(128, 3, 3, true, (ctx, s) => {
			ctx.fillStyle = '#d3cbbd';
			ctx.fillRect(0, 0, s, s);
			ctx.strokeStyle = 'rgba(92, 84, 72, 0.34)';
			ctx.lineWidth = 2;
			for (let i = 0; i <= s; i += 32) {
				ctx.beginPath();
				ctx.moveTo(i, 0);
				ctx.lineTo(i, s);
				ctx.stroke();
				ctx.beginPath();
				ctx.moveTo(0, i);
				ctx.lineTo(s, i);
				ctx.stroke();
			}
			for (let i = 0; i < 300; i++) {
				const x = deterministicNoise(i, 4, 9) * s;
				const y = deterministicNoise(i, 7, 9) * s;
				ctx.fillStyle = 'rgba(110, 102, 88, 0.14)';
				ctx.fillRect(x, y, 2, 2);
			}
		})
	);
	const plazaNormal = trackT(
		heightToNormalTexture(64, 3, 3, 1.8, (x, y) => {
			const groove = x % 16 === 0 || y % 16 === 0 ? -0.5 : 0;
			return groove + deterministicNoise(x, y, 10) * 0.25;
		})
	);

	// 4. Water Normals + Canal Concrete Wall
	const waterNormals = trackT(createWaterNormalTexture(128));
	const canalWallColor = trackT(
		createProceduralCanvasTexture(64, 2, 1, true, (ctx, s) => {
			const grad = ctx.createLinearGradient(0, 0, 0, s);
			grad.addColorStop(0, '#969fa8');
			grad.addColorStop(0.55, '#7e8992');
			grad.addColorStop(1, '#3b5349'); // damp algae waterline
			ctx.fillStyle = grad;
			ctx.fillRect(0, 0, s, s);
		})
	);

	const woodColor = trackT(
		createProceduralCanvasTexture(64, 1, 1, true, (ctx, s) => {
			ctx.fillStyle = '#7c4e2d';
			ctx.fillRect(0, 0, s, s);
			for (let y = 0; y < s; y += 3) {
				const shade = deterministicNoise(1, y, 14) * 18;
				ctx.fillStyle = `rgba(45, 22, 8, ${0.12 + shade * 0.01})`;
				ctx.fillRect(0, y, s, 2);
			}
		})
	);

	return {
		apronGrass: trackM(
			new THREE.MeshStandardMaterial({
				color: typeof document === 'undefined' ? 0x455e43 : 0xffffff,
				...optTex('map', makeGrassColor('#455e43', 11, 48)),
				...optTex('normalMap', apronNormal),
				normalScale: new THREE.Vector2(0.14, 0.14),
				roughness: 0.96,
				metalness: 0.0
			})
		),
		grassLight: trackM(
			new THREE.MeshStandardMaterial({
				color: typeof document === 'undefined' ? 0x6e9762 : 0xffffff,
				...optTex('map', makeGrassColor('#6e9762', 12)),
				...optTex('normalMap', grassNormal),
				normalScale: new THREE.Vector2(0.16, 0.16),
				roughness: 0.9,
				metalness: 0.0
			})
		),
		grassDark: trackM(
			new THREE.MeshStandardMaterial({
				color: typeof document === 'undefined' ? 0x638b59 : 0xffffff,
				...optTex('map', makeGrassColor('#638b59', 13)),
				...optTex('normalMap', grassNormal),
				normalScale: new THREE.Vector2(0.16, 0.16),
				roughness: 0.9,
				metalness: 0.0
			})
		),
		parkGrass: trackM(
			new THREE.MeshStandardMaterial({
				color: typeof document === 'undefined' ? 0x4d8048 : 0xffffff,
				...optTex('map', makeGrassColor('#4d8048', 15)),
				...optTex('normalMap', grassNormal),
				normalScale: new THREE.Vector2(0.18, 0.18),
				roughness: 0.88,
				metalness: 0.0
			})
		),
		asphalt: trackM(
			new THREE.MeshStandardMaterial({
				color: 0xffffff,
				...optTex('map', asphaltColor),
				...optTex('normalMap', asphaltNormal),
				normalScale: new THREE.Vector2(0.24, 0.24),
				...optTex('roughnessMap', asphaltRough),
				roughness: 0.78,
				metalness: 0.08
			})
		),
		dash: trackM(
			new THREE.MeshStandardMaterial({
				color: 0xe6edf5,
				roughness: 0.58,
				metalness: 0.02
			})
		),
		curb: trackM(
			new THREE.MeshStandardMaterial({
				color: 0xaab2bc,
				...optTex('normalMap', plazaNormal),
				normalScale: new THREE.Vector2(0.3, 0.3),
				roughness: 0.84,
				metalness: 0.04
			})
		),
		plazaStone: trackM(
			new THREE.MeshStandardMaterial({
				color: 0xffffff,
				...optTex('map', plazaColor),
				...optTex('normalMap', plazaNormal),
				normalScale: new THREE.Vector2(0.45, 0.45),
				roughness: 0.82,
				metalness: 0.04
			})
		),
		canalBed: trackM(
			new THREE.MeshStandardMaterial({
				color: 0x0e2430,
				roughness: 0.95,
				metalness: 0.0
			})
		),
		canalWall: trackM(
			new THREE.MeshStandardMaterial({
				color: 0xffffff,
				...optTex('map', canalWallColor),
				...optTex('normalMap', plazaNormal),
				normalScale: new THREE.Vector2(0.4, 0.4),
				roughness: 0.86,
				metalness: 0.04
			})
		),
		canalWater: trackM(
			new THREE.MeshStandardMaterial({
				color: 0x0b5e7e,
				emissive: 0x032536,
				emissiveIntensity: 0.24,
				roughness: 0.28,
				metalness: 0.16,
				envMapIntensity: 0.34,
				...optTex('normalMap', waterNormals),
				normalScale: new THREE.Vector2(0.32, 0.32),
				transparent: true,
				opacity: 0.88
			})
		),
		waterNormals,
		stuccoWall: trackM(
			new THREE.MeshStandardMaterial({
				color: 0xede6d6,
				...optTex('normalMap', plazaNormal),
				normalScale: new THREE.Vector2(0.18, 0.18),
				roughness: 0.82,
				metalness: 0.02
			})
		),
		stuccoTrim: trackM(
			new THREE.MeshStandardMaterial({
				color: 0xc8bfb0,
				roughness: 0.72,
				metalness: 0.08
			})
		),
		terracotta: trackM(
			new THREE.MeshStandardMaterial({
				color: 0x9b442b,
				...optTex('normalMap', plazaNormal),
				normalScale: new THREE.Vector2(0.35, 0.35),
				roughness: 0.74,
				metalness: 0.06
			})
		),
		wood: trackM(
			new THREE.MeshStandardMaterial({
				color: 0xffffff,
				...optTex('map', woodColor),
				roughness: 0.72,
				metalness: 0.04
			})
		),
		steel: trackM(
			new THREE.MeshStandardMaterial({
				color: 0x94a3b8,
				roughness: 0.28,
				metalness: 0.78,
				envMapIntensity: 1.4
			})
		),
		glass: trackM(
			new THREE.MeshPhysicalMaterial({
				color: 0x93c5fd,
				roughness: 0.08,
				metalness: 0.18,
				clearcoat: 1.0,
				clearcoatRoughness: 0.05,
				reflectivity: 0.95,
				envMapIntensity: 1.8,
				transparent: true,
				opacity: 0.56
			})
		),
		litWindow: trackM(
			new THREE.MeshStandardMaterial({
				color: 0xfde68a,
				emissive: 0xf59e0b,
				emissiveIntensity: 0.25,
				roughness: 0.22,
				metalness: 0.35,
				envMapIntensity: 1.4
			})
		),
		solarCell: trackM(
			new THREE.MeshPhysicalMaterial({
				color: 0x172554,
				roughness: 0.14,
				metalness: 0.52,
				clearcoat: 0.85,
				envMapIntensity: 1.6
			})
		),
		dispose() {
			for (const m of materials) m.dispose();
			for (const t of textures) t.dispose();
		}
	};
}
