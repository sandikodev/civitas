/**
 * Procedural Spatial WebAudio Engine (zero external MP3 assets).
 * Synthesizes footsteps, canal rush by proximity, and crisp door/inspect chimes.
 */
export class ProceduralAudioEngine {
	private ctx: AudioContext | null = null;
	private canalGain: GainNode | null = null;
	private canalSource: AudioBufferSourceNode | null = null;
	private muted = true;
	private stepAccum = 0;

	isMuted(): boolean {
		return this.muted;
	}

	setMuted(mute: boolean): void {
		this.muted = mute;
		if (!mute) {
			this.ensureStarted();
		} else if (this.canalGain && this.ctx) {
			this.canalGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
		}
	}

	private ensureStarted(): void {
		if (typeof window === 'undefined') return;
		if (!this.ctx) {
			const AC =
				window.AudioContext ||
				(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
			if (!AC) return;
			try {
				this.ctx = new AC();
				this.initCanalLoop(this.ctx);
			} catch {
				this.ctx = null;
				return;
			}
		}
		if (this.ctx.state === 'suspended') {
			void this.ctx.resume().catch(() => {});
		}
	}

	private initCanalLoop(ctx: AudioContext): void {
		const sampleRate = ctx.sampleRate;
		const len = sampleRate * 2;
		const buf = ctx.createBuffer(1, len, sampleRate);
		const ch = buf.getChannelData(0);
		let b0 = 0;
		let b1 = 0;
		for (let i = 0; i < len; i++) {
			const white = Math.random() * 2 - 1;
			b0 = 0.92 * b0 + white * 0.08;
			b1 = 0.72 * b1 + b0 * 0.28;
			ch[i] = b1 * 0.35;
		}
		const src = ctx.createBufferSource();
		src.buffer = buf;
		src.loop = true;

		const filter = ctx.createBiquadFilter();
		filter.type = 'bandpass';
		filter.frequency.value = 520;
		filter.Q.value = 0.85;

		const gain = ctx.createGain();
		gain.gain.value = 0;

		src.connect(filter);
		filter.connect(gain);
		gain.connect(ctx.destination);
		src.start();

		this.canalSource = src;
		this.canalGain = gain;
	}

	updateMovement(
		moved: boolean,
		dt: number,
		onBridge: boolean,
		canalDistTiles: number,
		reduceMotion: boolean
	): void {
		if (this.muted || !this.ctx || this.ctx.state !== 'running') return;

		if (this.canalGain) {
			const waterVol = reduceMotion
				? 0.02
				: Math.max(0, 1 - Math.min(canalDistTiles, 4) / 4) * 0.14;
			this.canalGain.gain.setTargetAtTime(waterVol, this.ctx.currentTime, 0.12);
		}

		if (moved && !reduceMotion) {
			this.stepAccum += dt;
			if (this.stepAccum >= 0.42) {
				this.stepAccum = 0;
				this.playFootstep(onBridge);
			}
		} else {
			this.stepAccum = 0.22;
		}
	}

	private playFootstep(onBridge: boolean): void {
		if (!this.ctx || this.muted) return;
		const now = this.ctx.currentTime;
		const osc = this.ctx.createOscillator();
		const gain = this.ctx.createGain();
		osc.type = 'triangle';
		osc.frequency.setValueAtTime(onBridge ? 175 : 118, now);
		osc.frequency.exponentialRampToValueAtTime(42, now + 0.075);
		gain.gain.setValueAtTime(0.08, now);
		gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
		osc.connect(gain);
		gain.connect(this.ctx.destination);
		osc.start(now);
		osc.stop(now + 0.085);
	}

	playChime(kind: 'door' | 'inspect' = 'inspect'): void {
		if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
		const now = this.ctx.currentTime;
		const osc = this.ctx.createOscillator();
		const gain = this.ctx.createGain();
		osc.type = kind === 'door' ? 'sine' : 'triangle';
		osc.frequency.setValueAtTime(kind === 'door' ? 240 : 520, now);
		osc.frequency.exponentialRampToValueAtTime(kind === 'door' ? 140 : 780, now + 0.12);
		gain.gain.setValueAtTime(0.07, now);
		gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
		osc.connect(gain);
		gain.connect(this.ctx.destination);
		osc.start(now);
		osc.stop(now + 0.15);
	}

	dispose(): void {
		try {
			this.canalSource?.stop();
		} catch {
			// Ignore already stopped
		}
		if (this.ctx) {
			void this.ctx.close().catch(() => {});
		}
		this.ctx = null;
		this.canalGain = null;
		this.canalSource = null;
	}
}
