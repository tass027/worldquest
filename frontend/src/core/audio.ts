/**
 * Audio manager (spec §4.12, §7.8 "sound feedback on every important action").
 * All sounds are synthesised with the Web Audio API, so they are 100% original and weigh nothing.
 * - SFX: click, hover, success, error, coin, fire, explosion, whoosh, card, tick.
 * - Music: a generative ambient score per country built from a characteristic scale
 *   (e.g. Hijaz-like for North Africa, In scale for Japan), soft pads + plucked motifs.
 * - Spatial audio: battle SFX can be positioned with a StereoPanner/Panner node.
 * Real recorded music/anthems can be dropped in later.
 */
import { store } from './store';

export type Sfx = 'click' | 'hover' | 'success' | 'error' | 'coin' | 'fire' | 'explosion' | 'whoosh' | 'card' | 'tick' | 'unlock' | 'victory' | 'defeat';

/** Scales as semitone offsets from the root. Chosen to evoke a region, never copied from real songs. */
const SCALES: Record<string, number[]> = {
  hijaz: [0, 1, 4, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  in: [0, 1, 5, 7, 8],
  minor: [0, 2, 3, 5, 7, 8, 10],
  pentatonic: [0, 2, 4, 7, 9],
  lydian: [0, 2, 4, 6, 7, 9, 11],
};

const COUNTRY_MUSIC: Record<string, { scale: string; root: number; tempo: number }> = {
  TUN: { scale: 'hijaz', root: 50, tempo: 84 },
  MAR: { scale: 'hijaz', root: 52, tempo: 88 },
  EGY: { scale: 'phrygian', root: 50, tempo: 76 },
  ITA: { scale: 'major', root: 53, tempo: 92 },
  FRA: { scale: 'lydian', root: 55, tempo: 86 },
  ESP: { scale: 'phrygian', root: 52, tempo: 100 },
  JPN: { scale: 'in', root: 57, tempo: 70 },
  RUS: { scale: 'minor', root: 45, tempo: 72 },
  BRA: { scale: 'dorian', root: 55, tempo: 104 },
  ARG: { scale: 'minor', root: 52, tempo: 96 },
  MEX: { scale: 'major', root: 55, tempo: 108 },
  IND: { scale: 'phrygian', root: 50, tempo: 80 },
  menu: { scale: 'dorian', root: 45, tempo: 64 },
};

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

class AudioManager {
  private ctx: AudioContext | null = null;
  private sfxGain!: GainNode;
  private musicGain!: GainNode;
  private noise!: AudioBuffer;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicKey = '';

  /** Must be called from a user gesture (browser autoplay policy). */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    const master = this.ctx.createDynamicsCompressor();
    master.connect(this.ctx.destination);
    this.sfxGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.sfxGain.connect(master);
    this.musicGain.connect(master);
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 1.5, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    if (this.musicKey) this.playMusic(this.musicKey, true);
  }

  applyVolumes(): void {
    if (!this.ctx) return;
    const s = store.state.settings;
    this.sfxGain.gain.value = s.sfx;
    this.musicGain.gain.value = s.music * 0.35;
  }

  /** Plays a sound effect. `pan` in [-1, 1] places it in the stereo field (spatial battle audio). */
  play(name: Sfx, pan = 0): void {
    const ctx = this.ctx;
    if (!ctx || store.state.settings.sfx <= 0) return;
    const t = ctx.currentTime;
    const out = ctx.createStereoPanner();
    out.pan.value = Math.max(-1, Math.min(1, pan));
    out.connect(this.sfxGain);
    switch (name) {
      case 'click': this.tone(out, t, 880, 0.05, 'triangle', 0.25, 660); break;
      case 'hover': this.tone(out, t, 1320, 0.03, 'sine', 0.06); break;
      case 'tick': this.tone(out, t, 1600, 0.025, 'square', 0.05); break;
      case 'card': this.burst(out, t, 0.08, 3000, 0.25, 'highpass'); break;
      case 'coin': this.tone(out, t, 1318, 0.08, 'square', 0.12); this.tone(out, t + 0.07, 1760, 0.18, 'square', 0.12); break;
      case 'success': [0, 4, 7, 12].forEach((s, i) => this.tone(out, t + i * 0.07, midi(72 + s), 0.22, 'triangle', 0.2)); break;
      case 'unlock': [0, 7, 12, 19].forEach((s, i) => this.tone(out, t + i * 0.09, midi(67 + s), 0.4, 'sine', 0.22)); break;
      case 'error': this.tone(out, t, 220, 0.25, 'sawtooth', 0.12, 150); break;
      case 'whoosh': this.burst(out, t, 0.5, 800, 0.35, 'bandpass', 3000); break;
      case 'fire': this.burst(out, t, 0.12, 1800, 0.45, 'bandpass'); this.tone(out, t, 120, 0.1, 'square', 0.15, 60); break;
      case 'explosion': this.burst(out, t, 1.2, 400, 0.9, 'lowpass', 60); this.tone(out, t, 70, 0.8, 'sine', 0.6, 30); break;
      case 'victory': [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => this.tone(out, t + i * 0.11, midi(60 + s), 0.6, 'triangle', 0.18)); break;
      case 'defeat': [12, 8, 5, 0].forEach((s, i) => this.tone(out, t + i * 0.2, midi(57 + s), 0.5, 'sine', 0.18)); break;
    }
  }

  private tone(out: AudioNode, t: number, freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(out: AudioNode, t: number, dur: number, freq: number, vol: number, type: BiquadFilterType, sweepTo?: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t);
    src.stop(t + dur);
  }

  /** Starts the generative ambient score for a country (or 'menu'). */
  playMusic(key: string, force = false): void {
    if (this.musicKey === key && !force) return;
    this.musicKey = key;
    if (this.musicTimer) clearInterval(this.musicTimer);
    const ctx = this.ctx;
    if (!ctx) return;
    const cfg = COUNTRY_MUSIC[key] ?? COUNTRY_MUSIC.menu;
    const scale = SCALES[cfg.scale];
    const beat = 60 / cfg.tempo;
    let step = 0;
    const tick = () => {
      if (!this.ctx || store.state.settings.music <= 0) return;
      const t = this.ctx.currentTime + 0.05;
      if (step % 16 === 0) this.pad(t, cfg.root, scale, beat * 16);
      if (Math.random() < 0.55) {
        const deg = scale[Math.floor(Math.random() * scale.length)];
        const oct = Math.random() < 0.3 ? 24 : 12;
        this.pluck(t, midi(cfg.root + deg + oct), beat * 1.5);
      }
      step++;
    };
    tick();
    this.musicTimer = setInterval(tick, beat * 1000);
  }

  stopMusic(): void {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
    this.musicKey = '';
  }

  private pad(t: number, root: number, scale: number[], dur: number): void {
    const ctx = this.ctx!;
    const chord = [0, scale[2] ?? 3, scale[4] ?? 7];
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.connect(this.musicGain);
    for (const s of chord) {
      for (const detune of [-6, 6]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.value = midi(root + s);
        o.detune.value = detune;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.035, t + dur * 0.3);
        g.gain.linearRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(filter);
        o.start(t);
        o.stop(t + dur + 0.1);
      }
    }
  }

  private pluck(t: number, freq: number, dur: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    o.type = 'triangle';
    o.frequency.value = freq;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(3000, t);
    f.frequency.exponentialRampToValueAtTime(400, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.musicGain);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}

export const audio = new AudioManager();
