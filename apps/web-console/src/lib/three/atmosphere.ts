import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { MapLens } from '$lib/domain/types';
import { LAYER_WORLD } from './layers';

export type TimeOfDayPreset = 'golden' | 'noon' | 'night';

interface PresetSpec {
	elevationDeg: number;
	azimuthDeg: number;
	turbidity: number;
	rayleigh: number;
	mieCoeff: number;
	mieDirG: number;
	sunColor: number;
	sunIntensity: number;
	hemiSky: number;
	hemiGround: number;
	hemiIntensity: number;
	fogHex: number;
	envIntensity: number;
	exposure: number;
	bloomStrength: number;
	windowEmissive: number;
}

const PRESETS: Record<TimeOfDayPreset, PresetSpec> = {
	golden: {
		elevationDeg: 24,
		azimuthDeg: 138,
		turbidity: 4.5,
		rayleigh: 1.45,
		mieCoeff: 0.0035,
		mieDirG: 0.78,
		sunColor: 0xffd7a8,
		sunIntensity: 1.65,
		hemiSky: 0x9ec5f8,
		hemiGround: 0x3b352c,
		hemiIntensity: 0.58,
		fogHex: 0xc2ccd6,
		envIntensity: 0.45,
		exposure: 0.88,
		bloomStrength: 0.16,
		windowEmissive: 0.65
	},
	noon: {
		elevationDeg: 58,
		azimuthDeg: 145,
		turbidity: 2.8,
		rayleigh: 0.95,
		mieCoeff: 0.0025,
		mieDirG: 0.76,
		sunColor: 0xfff8eb,
		sunIntensity: 1.55,
		hemiSky: 0xdbeafe,
		hemiGround: 0x3f4f3c,
		hemiIntensity: 0.62,
		fogHex: 0xb9cfe3,
		envIntensity: 0.48,
		exposure: 0.86,
		bloomStrength: 0.12,
		windowEmissive: 0.15
	},
	night: {
		elevationDeg: -3,
		azimuthDeg: 160,
		turbidity: 2.0,
		rayleigh: 0.65,
		mieCoeff: 0.002,
		mieDirG: 0.72,
		sunColor: 0x7ca2d6,
		sunIntensity: 0.55,
		hemiSky: 0x1e3a5f,
		hemiGround: 0x0f172a,
		hemiIntensity: 0.42,
		fogHex: 0x0b1526,
		envIntensity: 0.3,
		exposure: 0.92,
		bloomStrength: 0.42,
		windowEmissive: 2.2
	}
};

/**
 * Manages Three.js procedural Atmospheric Sky, PMREM Environment Map reflections,
 * Time-of-Day lighting, and EffectComposer post-processing (UnrealBloom + OutputPass).
 */
export class AtmospherePipeline {
	readonly sky: Sky;
	readonly sunDirection = new THREE.Vector3();
	readonly sunOffset = new THREE.Vector3(24, 18, 18);

	private readonly renderer: THREE.WebGLRenderer;
	private readonly scene: THREE.Scene;
	private readonly hemi: THREE.HemisphereLight;
	private readonly sun: THREE.DirectionalLight;
	private readonly fog: THREE.Fog;
	private readonly pmrem: THREE.PMREMGenerator;
	private readonly skyEnvScene: THREE.Scene;
	private readonly envSky: Sky;
	private envTarget: THREE.WebGLRenderTarget | null = null;

	private composer: EffectComposer | null = null;
	private renderPass: RenderPass | null = null;
	private bloomPass: UnrealBloomPass | null = null;
	private outputPass: OutputPass | null = null;

	private preset: TimeOfDayPreset = 'golden';

	constructor(
		renderer: THREE.WebGLRenderer,
		scene: THREE.Scene,
		hemi: THREE.HemisphereLight,
		sun: THREE.DirectionalLight,
		fog: THREE.Fog,
		initialCamera: THREE.Camera,
		width: number,
		height: number
	) {
		this.renderer = renderer;
		this.scene = scene;
		this.hemi = hemi;
		this.sun = sun;
		this.fog = fog;

		this.sky = new Sky();
		this.sky.scale.setScalar(450);
		this.sky.layers.set(LAYER_WORLD);
		this.scene.add(this.sky);

		this.pmrem = new THREE.PMREMGenerator(renderer);
		this.pmrem.compileEquirectangularShader();
		this.skyEnvScene = new THREE.Scene();
		this.envSky = new Sky();
		this.envSky.scale.setScalar(100);
		this.skyEnvScene.add(this.envSky);

		try {
			const comp = new EffectComposer(renderer);
			comp.setPixelRatio(renderer.getPixelRatio());
			comp.setSize(Math.max(width, 1), Math.max(height, 1));
			const rp = new RenderPass(scene, initialCamera);
			const bloom = new UnrealBloomPass(
				new THREE.Vector2(Math.max(width, 1), Math.max(height, 1)),
				0.16,
				0.28,
				1.45
			);
			const out = new OutputPass();
			comp.addPass(rp);
			comp.addPass(bloom);
			comp.addPass(out);
			this.composer = comp;
			this.renderPass = rp;
			this.bloomPass = bloom;
			this.outputPass = out;
		} catch {
			// Safe direct render fallback if post-processing RT fails on limited GPU
			this.composer = null;
		}

		this.applyPreset('golden', 'city', 'iso');
	}

	applyPreset(
		preset: TimeOfDayPreset,
		lens: MapLens,
		cameraMode: 'iso' | 'street',
		litWindowMat?: THREE.MeshStandardMaterial
	): void {
		this.preset = preset;
		const spec = PRESETS[preset];

		const phi = THREE.MathUtils.degToRad(90 - spec.elevationDeg);
		const theta = THREE.MathUtils.degToRad(spec.azimuthDeg);
		this.sunDirection.setFromSphericalCoords(1, phi, theta);
		this.sunOffset.copy(this.sunDirection).multiplyScalar(36);
		if (this.sunOffset.y < 8) this.sunOffset.y = 14; // keep shadow casters clean at dusk/night

		for (const s of [this.sky, this.envSky]) {
			const u = s.material.uniforms;
			u.turbidity.value = spec.turbidity;
			u.rayleigh.value = spec.rayleigh;
			u.mieCoefficient.value = spec.mieCoeff;
			u.mieDirectionalG.value = spec.mieDirG;
			u.sunPosition.value.copy(this.sunDirection);
		}

		// Rebuild PMREM IBL reflections from sky dome
		this.envTarget?.dispose();
		this.envTarget = this.pmrem.fromScene(this.skyEnvScene, 0.04);
		this.scene.environment = this.envTarget.texture;
		this.scene.environmentIntensity = spec.envIntensity;

		this.sun.color.setHex(spec.sunColor);
		this.sun.intensity = spec.sunIntensity;
		this.hemi.color.setHex(spec.hemiSky);
		this.hemi.groundColor.setHex(spec.hemiGround);
		this.hemi.intensity = spec.hemiIntensity;

		const fogHex =
			preset === 'night'
				? spec.fogHex
				: lens === 'audit'
					? 0xa9bed4
					: spec.fogHex;
		this.fog.color.setHex(fogHex);
		const bg = this.scene.background as THREE.Color | null;
		if (bg && bg.isColor) bg.setHex(fogHex);
		else this.scene.background = new THREE.Color(fogHex);

		// Sky mesh only dominates perspective Street 3D; Iso uses clean horizon tone
		this.sky.visible = cameraMode === 'street';
		if (cameraMode === 'street') {
			this.fog.near = preset === 'night' ? 18 : 30;
			this.fog.far = preset === 'night' ? 85 : 135;
		} else {
			this.fog.near = 85;
			this.fog.far = 220;
		}

		this.renderer.toneMappingExposure = spec.exposure;
		if (this.bloomPass) {
			this.bloomPass.enabled = preset === 'night';
			this.bloomPass.strength = spec.bloomStrength;
			this.bloomPass.threshold = preset === 'night' ? 0.95 : 2.5;
		}
		if (litWindowMat) {
			litWindowMat.emissiveIntensity = spec.windowEmissive;
		}
	}

	updateSunAnchor(cameraMode: 'iso' | 'street', focusPos: THREE.Vector3): void {
		if (cameraMode === 'street') {
			// Quantize anchor to shadow texel grid (~0.1m) so shadow edges stay crisp without swimming
			const qx = Math.round(focusPos.x * 10) / 10;
			const qz = Math.round(focusPos.z * 10) / 10;
			this.sun.target.position.set(qx, 0, qz);
			this.sun.target.updateMatrixWorld();
			this.sun.position.set(qx + this.sunOffset.x, this.sunOffset.y, qz + this.sunOffset.z);
			this.sky.position.set(qx, 0, qz);
		} else {
			this.sun.target.position.set(0, 0, 0);
			this.sun.target.updateMatrixWorld();
			this.sun.position.copy(this.sunOffset);
		}
	}

	getPreset(): TimeOfDayPreset {
		return this.preset;
	}

	resize(width: number, height: number, pixelRatio: number): void {
		if (!this.composer) return;
		this.composer.setPixelRatio(pixelRatio);
		this.composer.setSize(Math.max(width, 1), Math.max(height, 1));
	}

	render(activeCamera: THREE.Camera): void {
		if (this.composer && this.renderPass) {
			this.renderPass.camera = activeCamera;
			this.composer.render();
		} else {
			this.renderer.render(this.scene, activeCamera);
		}
	}

	dispose(): void {
		this.sky.geometry.dispose();
		(this.sky.material as THREE.Material).dispose();
		this.envSky.geometry.dispose();
		(this.envSky.material as THREE.Material).dispose();
		this.envTarget?.dispose();
		this.pmrem.dispose();
		this.composer?.dispose();
		this.bloomPass?.dispose();
		this.outputPass?.dispose();
	}
}
