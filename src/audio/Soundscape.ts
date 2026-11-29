import { TimeOfDay, WalkSurfaceKind, WeatherMode } from '../types';

export class Soundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private muted: boolean;
  private initialized = false;
  private ambientTimer = 0;
  private reelTickTimer = 0;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (!this.initialized) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.55;
      this.masterGain.connect(this.ctx.destination);

      this.setupContinuousLayers();
      this.initialized = true;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.55, this.ctx.currentTime, 0.08);
    }
  }

  private createNoiseBuffer(seconds = 3): AudioBuffer | null {
    if (!this.ctx) return null;
    const length = this.ctx.sampleRate * seconds;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Pink-ish warm noise
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.4;
    }
    return buffer;
  }

  private setupContinuousLayers(): void {
    if (!this.ctx || !this.masterGain) return;
    const noiseBuf = this.createNoiseBuffer(4);
    if (!noiseBuf) return;

    // Gentle waterfall & cove water murmur
    const waterSrc = this.ctx.createBufferSource();
    waterSrc.buffer = noiseBuf;
    waterSrc.loop = true;
    const waterFilter = this.ctx.createBiquadFilter();
    waterFilter.type = 'lowpass';
    waterFilter.frequency.value = 420;
    this.waterGain = this.ctx.createGain();
    this.waterGain.gain.value = 0.14;
    waterSrc.connect(waterFilter);
    waterFilter.connect(this.waterGain);
    this.waterGain.connect(this.masterGain);
    waterSrc.start();

    // Gentle rain layer
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = noiseBuf;
    rainSrc.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1650;
    rainFilter.Q.value = 0.65;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSrc.start();
  }

  public updateAmbience(dt: number, tod: TimeOfDay, weather: WeatherMode, waterfallProximity: number): void {
    if (!this.ctx || !this.masterGain || !this.initialized) return;

    const now = this.ctx.currentTime;
    if (this.waterGain) {
      const targetWater = 0.1 + waterfallProximity * 0.18;
      this.waterGain.gain.setTargetAtTime(targetWater, now, 0.25);
    }
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(weather === 'rain' ? 0.16 : 0.0, now, 0.45);
    }

    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0) {
      this.ambientTimer = 3.2 + Math.random() * 5.5;
      if (tod === 'dawn' || tod === 'midday') {
        this.playBirdNote();
      } else {
        this.playNightChirp();
      }
    }
  }

  private playBirdNote(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = 1650 + Math.random() * 650;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.24, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.21);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.022, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  private playNightChirp(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const base = 620 + Math.random() * 240;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * 1.08, now + 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.018, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playOarSplash(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const buf = this.createNoiseBuffer(0.35);
    if (!buf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(380, now);
    filter.frequency.exponentialRampToValueAtTime(780, now + 0.18);
    filter.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.32);
  }

  public playCast(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Rod whoosh + water plop
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.24);
    g.gain.setValueAtTime(0.0001, now + 0.12);
    g.gain.linearRampToValueAtTime(0.11, now + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now + 0.12);
    osc.stop(now + 0.34);
  }

  public playBite(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [587.33, 880];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.08;
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.09, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.3);
    });
  }

  public updateReelSound(dt: number, active: boolean, progress: number): void {
    if (!active || !this.ctx || !this.masterGain || this.muted) return;
    this.reelTickTimer -= dt;
    if (this.reelTickTimer <= 0) {
      this.reelTickTimer = 0.075;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340 + progress * 260, now);
      g.gain.setValueAtTime(0.035, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  }

  public playCatchFanfare(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Warm marimba/acoustic chord arpeggio (D major add9)
    const notes = [293.66, 369.99, 440.0, 587.33, 659.25];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + i * 0.075;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.65);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.68);
    });
  }

  /**
   * Realistic Surface-Aware Footstep Foley:
   * - `'wood'`: Warm hollow resonant timber plank knock (Boathouse veranda, dock & SW fishing pier)
   * - `'grass' | 'sand' | 'rock'`: Soft earthy/sandy scuff + subtle low heel thud
   */
  public playFootstep(surface: WalkSurfaceKind, isSprint = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const vol = isSprint ? 1.25 : 0.9;

    if (surface === 'wood') {
      // Hollow wooden plank knock + brief wood creak/scuff
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const pitch = 135 + Math.random() * 28;
      osc.frequency.setValueAtTime(pitch * 1.35, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.68, now + 0.085);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.068 * vol, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.10);
      return;
    }

    const buf = this.createNoiseBuffer(0.14);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(surface === 'rock' ? 980 : surface === 'sand' ? 1350 : 760, now);
    filter.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.042 * vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.12);
  }

  /** Crisp shallow-water wading splash & slosh */
  public playWadeStep(depthRatio = 0.5): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const buf = this.createNoiseBuffer(0.24);
    if (!buf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520 + (1 - depthRatio) * 320, now);
    filter.frequency.exponentialRampToValueAtTime(980, now + 0.16);
    filter.Q.value = 1.3;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.058, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.23);
  }

  /** Rhythmic soothing breaststroke / crawl swimming water pull */
  public playSwimStroke(fast = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const buf = this.createNoiseBuffer(0.38);
    if (!buf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(290, now);
    filter.frequency.exponentialRampToValueAtTime(fast ? 760 : 580, now + 0.16);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.34);
    filter.Q.value = 1.25;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(fast ? 0.072 : 0.052, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.37);
  }

  /** Rich bubbly splash when diving off the skiff or wooden dock into the lake! */
  public playWaterPlunge(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const buf = this.createNoiseBuffer(0.48);
    if (!buf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(920, now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(380, now + 0.42);
    filter.Q.value = 1.05;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.115, now + 0.035);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.46);
  }
}
