/**
 * Warfront battle scene (Canvas 2D), drawn over the painted backdrop.
 *
 * Units are sprites in formation (infantry and heavy in front, snipers behind, tanks and artillery at
 * the back, helicopters in the sky); each sprite stands for a share of its type's head count. Sprites
 * idle (breathing bob, rotor blur), fire (muzzle flash, recoil), flash when hit and, when knocked out,
 * lie down and fade — nothing graphic (13+). FX: tracers, shells, explosions, smoke, dust, damage
 * numbers, shield dome, healing sparkles, jets for air support, camera shake and slow motion on decisive
 * hits. Quality tiers set sprite and particle budgets. `play(events)` animates one engine round and
 * resolves when it is done, so the HUD can give clear feedback after each action.
 *
 * Painted art replaces the vector sprites: assets/units/<type>/<side>_<pose>.(png|webp) is one frame
 * (side view facing right, tightly cropped); <side>_<pose>_strip is an animation strip with frames laid out
 * horizontally, each frame square-ish (frame count = round(width / height)).
 */
import { profile } from '../../core/quality';
import { createRng } from '../../core/rng';
import { unitDataUrl, UNIT_SCALE, type Pose } from '../../ui/ds/sprites';
import { loadImage } from '../../ui/ds/assets';
import { reducedMotion } from '../../ui/ds/motion';
import { fmt } from '../../core/i18n';
import type { WfEvent, WfState } from '../../game/warfront/engine';
import { WF_UNITS, type Counts, type WfSide, type WfUnit } from '../../game/warfront/types';

type Img = HTMLImageElement | HTMLCanvasElement;
type Shown = Record<WfSide, { units: Counts }>;

interface Sprite {
  side: WfSide;
  type: WfUnit;
  variant: number;
  x: number; y: number; tx: number; ty: number; // normalised 0..1 (x: battlefield, y: depth band)
  phase: number;
  fire: number; // seconds left showing the fire pose
  hit: number;
  down: number; // 0 alive, >0 seconds since knocked out
  recover: number;
}

interface Particle { kind: 'smoke' | 'dust' | 'spark' | 'flash' | 'heal' | 'debris'; x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string }
interface Tracer { x0: number; y0: number; x1: number; y1: number; life: number; max: number; color: string; arc: number; rocket?: boolean }
/** Painted explosion flipbook frame (drawn with additive blending). */
interface Boom { x: number; y: number; img: Img; life: number; max: number; size: number; rot: number }
interface Prop { img: Img; x: number; y: number; scale: number; flip: boolean }

const FX_EXPLOSIONS = 6;
const PROP_KEYS = ['sandbags', 'rocks', 'barricade', 'crater', 'wreck', 'ruin'] as const;
interface Floater { text: string; x: number; y: number; life: number; color: string; big: boolean }
interface Jet { x: number; y: number; vx: number; side: WfSide }

const ROW: Record<WfUnit, number> = { infantry: 0.82, heavy: 0.72, sniper: 0.6, tank: 0.48, artillery: 0.36, helicopter: -0.55 };
const GAP: Record<number, number> = { 3: 0.2, 2: 0.13, 1: 0.065 };
const SPRITE_PX = 72; // raster height of one infantry figure

export class WarfrontScene {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sprites: Sprite[] = [];
  private parts: Particle[] = [];
  private tracers: Tracer[] = [];
  private booms: Boom[] = [];
  private props: Prop[] = [];
  private fx = new Map<string, Img>();
  private floaters: Floater[] = [];
  /** Painted ability flares (heal sunburst), drawn additively. */
  private flares: { x: number; y: number; life: number; max: number; key: string }[] = [];
  private jets: Jet[] = [];
  private shields: Record<WfSide, number> = { player: 0, enemy: 0 };
  private defendGlow: Record<WfSide, number> = { player: 0, enemy: 0 };
  private images = new Map<string, Img>();
  private raf = 0;
  private last = 0;
  private timeScale = 1;
  private slowUntil = 0;
  private shake = 0;
  private w = 1;
  private h = 1;
  private dpr = 1;
  private distance = 3;
  private holdProgress = 0;
  private rng = createRng(4242);
  private budget: number;
  private perSprite: Record<WfSide, Record<WfUnit, number>> = { player: {} as Record<WfUnit, number>, enemy: {} as Record<WfUnit, number> };
  private ambientSmoke: { x: number; y: number }[] = [];
  readonly mirror: boolean;
  private stopped = false;

  constructor(host: HTMLElement, opts: { mirror: boolean }) {
    this.mirror = opts.mirror;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'wf-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    host.append(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    const tier = profile().tier;
    this.budget = tier === 'high' ? 1 : tier === 'medium' ? 0.6 : 0.3;
    this.resize();
    addEventListener('resize', this.resize);
    for (let i = 0; i < 3; i++) this.ambientSmoke.push({ x: 0.55 + this.rng() * 0.4, y: 0.3 + this.rng() * 0.12 });
  }

  /** Rasterises every sprite variant once (vector art or painted strips). */
  async load(): Promise<void> {
    const jobs: Promise<void>[] = [];
    for (const side of ['player', 'enemy'] as WfSide[]) for (const type of WF_UNITS) for (const pose of ['idle', 'fire', 'down'] as Pose[]) {
      jobs.push(this.loadPainted(type, side, pose).then((ok) => {
        if (ok) return;
        const variants = type === 'helicopter' ? 2 : type === 'infantry' || type === 'heavy' || type === 'sniper' ? 3 : 1;
        return Promise.all(Array.from({ length: variants }, (_, v) => this.raster(`${type}:${side}:${pose}:${v}`, unitDataUrl(type, side, pose, v, v), type))).then(() => undefined);
      }));
    }
    // Painted FX and battlefield props; every one is optional.
    for (let i = 1; i <= FX_EXPLOSIONS; i++) jobs.push(loadImage(`fx/explosion_${i}`).then((img) => { if (img) this.fx.set(`explosion_${i}`, img); }));
    for (const k of ['rotor', 'rocket_trail']) jobs.push(loadImage(`fx/${k}`).then((img) => { if (img) this.fx.set(k, img); }));
    for (const k of ['shield_dome', 'sunburst']) jobs.push(loadImage(`items/${k}`).then((img) => { if (img) this.fx.set(k, img); }));
    for (const k of PROP_KEYS) jobs.push(loadImage(`props/${k}`).then((img) => { if (img) this.fx.set(`prop_${k}`, img); }));
    await Promise.all(jobs);
    this.placeProps();
  }

  /** Scatters a few cover props in no-man's land and at the flanks (seeded, so the layout is stable). */
  private placeProps(): void {
    const spots: [typeof PROP_KEYS[number], number, number, number][] = [
      ['crater', 0.5, 0.62, 0.9], ['sandbags', 0.33, 0.9, 0.8], ['sandbags', 0.67, 0.9, 0.8], ['rocks', 0.42, 0.45, 0.7],
      ['barricade', 0.58, 0.72, 0.75], ['wreck', 0.5, 0.3, 0.8], ['ruin', 0.08, 0.35, 0.9], ['rocks', 0.93, 0.5, 0.8],
    ];
    const n = Math.max(3, Math.round(spots.length * Math.max(0.5, this.budget)));
    this.props = spots.slice(0, n).flatMap(([k, x, y, sc]) => {
      const img = this.fx.get(`prop_${k}`);
      return img ? [{ img, x: x + (this.rng() - 0.5) * 0.03, y, scale: sc, flip: this.rng() < 0.5 }] : [];
    });
  }

  private async loadPainted(type: WfUnit, side: WfSide, pose: Pose): Promise<boolean> {
    const strip = await loadImage(`units/${type}/${side}_${pose}_strip`);
    const img = strip ?? await loadImage(`units/${type}/${side}_${pose}`);
    if (!img) return false;
    const frames = strip ? Math.max(1, Math.round(img.naturalWidth / img.naturalHeight)) : 1;
    const fw = img.naturalWidth / frames;
    for (let f = 0; f < Math.min(frames, 3); f++) {
      const c = document.createElement('canvas');
      c.width = fw; c.height = img.naturalHeight;
      c.getContext('2d')?.drawImage(img, f * fw, 0, fw, img.naturalHeight, 0, 0, fw, img.naturalHeight);
      this.images.set(`${type}:${side}:${pose}:${f}`, c);
    }
    return true;
  }

  private raster(key: string, url: string, type: WfUnit): Promise<void> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const hpx = Math.round(SPRITE_PX * UNIT_SCALE[type].h * Math.min(2, this.dpr) * 1.5);
        const wpx = Math.round((hpx * img.naturalWidth) / Math.max(1, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.max(1, wpx); c.height = Math.max(1, hpx);
        c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
        this.images.set(key, c);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = url;
    });
  }

  private resize = (): void => {
    const host = this.canvas.parentElement;
    this.w = host?.clientWidth || innerWidth;
    this.h = host?.clientHeight || innerHeight;
    this.dpr = Math.min(devicePixelRatio || 1, profile().pixelRatio);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  };

  // ---------- Formation ----------

  /** Builds or rebuilds the formation from the engine state. */
  setup(state: WfState): void {
    this.distance = state.distance;
    this.sprites = [];
    const maxPerSide = Math.round(64 * this.budget) + 10;
    for (const side of ['player', 'enemy'] as WfSide[]) {
      const units = state[side].start;
      const weightOf = (u: WfUnit) => units[u] * (u === 'tank' || u === 'artillery' || u === 'helicopter' ? 0.35 : 1);
      const total = WF_UNITS.reduce((s, u) => s + weightOf(u), 0) || 1;
      for (const type of WF_UNITS) {
        if (!units[type]) continue;
        const n = Math.max(1, Math.round((weightOf(type) / total) * maxPerSide));
        this.perSprite[side][type] = units[type] / n;
        for (let i = 0; i < n; i++) this.sprites.push(this.makeSprite(side, type, i, n));
      }
    }
    this.layout(true);
    this.syncCounts(state);
  }

  private makeSprite(side: WfSide, type: WfUnit, i: number, n: number): Sprite {
    const cols = type === 'tank' || type === 'artillery' || type === 'helicopter' ? Math.max(1, n) : Math.ceil(n / 3);
    const row = type === 'tank' || type === 'artillery' || type === 'helicopter' ? 0 : i % 3;
    const col = type === 'tank' || type === 'artillery' || type === 'helicopter' ? i : Math.floor(i / 3);
    void cols;
    return {
      side, type, variant: i % 3,
      x: col, y: ROW[type] + row * 0.05 + (this.rng() - 0.5) * 0.02, tx: col, ty: 0,
      phase: this.rng() * 6.28, fire: 0, hit: 0, down: 0, recover: 0,
    };
  }

  /** Target x for each sprite from the current distance; `snap` places them immediately. */
  private layout(snap: boolean): void {
    const gap = GAP[this.distance] ?? 0.2;
    const byType = new Map<string, Sprite[]>();
    for (const s of this.sprites) {
      const k = `${s.side}:${s.type}`;
      if (!byType.has(k)) byType.set(k, []);
      byType.get(k)!.push(s);
    }
    for (const list of byType.values()) {
      const big = list[0].type === 'tank' || list[0].type === 'artillery' || list[0].type === 'helicopter';
      const depthBack = { infantry: 0, heavy: 0.04, sniper: 0.1, tank: 0.06, artillery: 0.16, helicopter: 0.08 }[list[0].type];
      const cols = big ? list.length : Math.ceil(list.length / 3);
      // Each type fits in the space between its front line and the edge of the screen.
      const room = Math.max(0.08, 0.5 - gap - depthBack - 0.04);
      const spacing = Math.min(big ? 0.09 : 0.03, room / Math.max(1, cols));
      list.forEach((s, i) => {
        const col = big ? i : Math.floor(i / 3);
        const stagger = big ? 0 : (i % 3) * spacing * 0.5;
        const fromFront = gap + depthBack + col * spacing + stagger;
        s.ty = s.y;
        s.tx = s.side === 'player' ? 0.5 - fromFront : 0.5 + fromFront;
        if (snap) s.x = s.tx + (s.side === 'player' ? -0.25 : 0.25); // they march in on start
      });
    }
  }

  private syncCounts(state: WfState): void {
    for (const side of ['player', 'enemy'] as WfSide[]) this.applyDowns(side, state[side].units, false);
  }

  /** Marks sprites down/up so the visible army matches the head counts. */
  private applyDowns(side: WfSide, units: Counts, animate: boolean): void {
    for (const type of WF_UNITS) {
      const list = this.sprites.filter((s) => s.side === side && s.type === type);
      if (!list.length) continue;
      const aliveWanted = Math.ceil(units[type] / (this.perSprite[side][type] || 1) - 1e-6);
      const alive = list.filter((s) => !s.down);
      if (alive.length > aliveWanted) {
        // Knock out the front-most first, staggered so it reads as a volley landing.
        const victims = alive.sort((a, b) => (side === 'player' ? b.tx - a.tx : a.tx - b.tx)).slice(0, alive.length - aliveWanted);
        victims.forEach((v, i) => {
          const go = () => { v.hit = 0.25; v.down = 0.0001; this.burst(v, 'dust', 4); };
          if (animate) setTimeout(go, 60 * i); else go();
        });
      } else if (alive.length < aliveWanted) {
        list.filter((s) => s.down).slice(0, aliveWanted - alive.length).forEach((s) => { s.down = 0; s.recover = 0.8; this.burst(s, 'heal', 8); });
      }
    }
  }

  // ---------- Coordinates ----------

  private groundTop(): number { return this.h * 0.5; }

  /** Sprite scale: follows the height on wide screens, but the width on tall phone screens so the two
   *  armies keep a gap between them instead of overlapping in the middle. */
  private sizeK(): number { return Math.min(this.h / 900, this.w / 1250); }

  /** Screen position (feet) and scale of a sprite. */
  private project(s: Sprite): { x: number; y: number; k: number } {
    const top = this.groundTop();
    const nx = this.mirror ? 1 - s.x : s.x;
    if (s.type === 'helicopter') {
      const y = this.h * (0.33 + (s.y + 0.55) * 0.25) + Math.sin(s.phase) * 6;
      return { x: nx * this.w, y, k: 1.2 * this.sizeK() };
    }
    // Battle band: from the far rows (artillery) to the front rows (infantry), above the bottom HUD.
    const y = top + this.h * (0.06 + s.y * 0.26);
    const depth = (y - top) / (this.h * 0.32);
    return { x: nx * this.w, y, k: (0.85 + depth * 0.75) * this.sizeK() };
  }

  private centroid(side: WfSide, types?: WfUnit[]): { x: number; y: number } {
    const list = this.sprites.filter((s) => s.side === side && !s.down && (!types || types.includes(s.type)));
    const src = list.length ? list : this.sprites.filter((s) => s.side === side);
    if (!src.length) return { x: this.w / 2, y: this.h * 0.75 };
    let x = 0; let y = 0;
    for (const s of src) { const p = this.project(s); x += p.x; y += p.y; }
    return { x: x / src.length, y: y / src.length - 30 };
  }

  // ---------- Effects ----------

  private burst(s: Sprite, kind: Particle['kind'], n: number): void {
    const p = this.project(s);
    this.spawn(kind, p.x, p.y - 10, n);
  }

  private spawn(kind: Particle['kind'], x: number, y: number, n: number): void {
    const count = Math.max(1, Math.round(n * this.budget));
    for (let i = 0; i < count; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = kind === 'spark' || kind === 'debris' ? 80 + this.rng() * 220 : kind === 'heal' ? 20 : 15 + this.rng() * 30;
      const life = kind === 'smoke' ? 2.4 + this.rng() * 1.6 : kind === 'dust' ? 0.9 + this.rng() * 0.6 : kind === 'heal' ? 1.2 : kind === 'flash' ? 0.25 : 0.6 + this.rng() * 0.4;
      this.parts.push({
        kind, x: x + (this.rng() - 0.5) * 20, y: y + (this.rng() - 0.5) * 10,
        vx: Math.cos(a) * sp * (kind === 'smoke' ? 0.3 : 1), vy: kind === 'heal' ? -40 - this.rng() * 30 : kind === 'smoke' ? -20 - this.rng() * 20 : Math.sin(a) * sp - (kind === 'debris' ? 120 : 0),
        life, max: life,
        size: kind === 'smoke' ? 18 + this.rng() * 26 : kind === 'dust' ? 10 + this.rng() * 12 : kind === 'flash' ? 60 + this.rng() * 30 : kind === 'heal' ? 3 : 2 + this.rng() * 2,
        color: kind === 'heal' ? '#7dff9a' : kind === 'spark' ? '#ffd27a' : kind === 'debris' ? '#4a3a2a' : '#fff',
      });
    }
    const cap = Math.round(900 * this.budget) + 80;
    if (this.parts.length > cap) this.parts.splice(0, this.parts.length - cap);
  }

  private explosion(x: number, y: number, big = 1): void {
    const variant = this.fx.get(`explosion_${1 + Math.floor(this.rng() * FX_EXPLOSIONS)}`);
    if (variant) this.booms.push({ x, y, img: variant, life: 0.75, max: 0.75, size: 150 * big * this.sizeK(), rot: (this.rng() - 0.5) * 0.3 });
    this.spawn('flash', x, y, 1);
    this.spawn('spark', x, y, 14 * big);
    this.spawn('debris', x, y, 8 * big);
    this.spawn('smoke', x, y - 10, 6 * big);
    this.spawn('dust', x, y + 6, 6 * big);
    if (!reducedMotion()) this.shake = Math.max(this.shake, 6 * big);
  }

  private floater(text: string, x: number, y: number, color: string, big = false): void {
    this.floaters.push({ text, x, y, life: 1.6, color, big });
  }

  private wait(ms: number): Promise<void> {
    const scaled = reducedMotion() ? Math.min(ms, 120) : ms;
    return new Promise((r) => setTimeout(r, scaled));
  }

  // ---------- Round animation ----------

  /** Animates events in order; `shown` holds the head counts the HUD displays after these events. */
  async play(events: WfEvent[], shown: Record<WfSide, Counts>): Promise<void> {
    const state = { player: { units: shown.player }, enemy: { units: shown.enemy } };
    for (const e of events) {
      if (this.stopped) return;
      switch (e.kind) {
        case 'fire': await this.animateFire(e, state); break;
        case 'ability': await this.animateAbility(e, state); break;
        case 'move':
          this.distance = e.distance;
          this.layout(false);
          for (const s of this.sprites) if (s.side === e.side && !s.down && s.type !== 'helicopter' && this.rng() < 0.4) this.burst(s, 'dust', 1);
          await this.wait(750);
          break;
        case 'defend': this.defendGlow[e.side] = 1.2; await this.wait(450); break;
        case 'decisive':
          if (!reducedMotion()) { this.slowUntil = performance.now() + 900; this.shake = Math.max(this.shake, 12); }
          break;
        case 'hold': this.holdProgress = e.progress; break;
        default: break;
      }
    }
  }

  private async animateFire(e: Extract<WfEvent, { kind: 'fire' }>, state: Shown): Promise<void> {
    const foe: WfSide = e.side === 'player' ? 'enemy' : 'player';
    const shooters = this.sprites.filter((s) => s.side === e.side && !s.down && e.shooters.includes(s.type));
    const targets = this.sprites.filter((s) => s.side === foe && !s.down);
    const volley = shooters.sort(() => this.rng() - 0.5).slice(0, Math.round(26 * this.budget) + 6);
    volley.forEach((s, i) => {
      setTimeout(() => {
        if (this.stopped) return;
        s.fire = 0.14;
        const p = this.project(s);
        const t = targets[Math.floor(this.rng() * targets.length)];
        if (!t) return;
        const q = this.project(t);
        const dir = (this.mirror ? -1 : 1) * (s.side === 'player' ? 1 : -1);
        const mx = p.x + dir * 30 * p.k;
        const my = p.y - (s.type === 'helicopter' ? 0 : 38 * p.k);
        const heavyShot = s.type === 'tank' || s.type === 'artillery' || s.type === 'helicopter';
        this.tracers.push({ x0: mx, y0: my, x1: q.x, y1: q.y - 20 * q.k, life: heavyShot ? 0.55 : 0.18, max: heavyShot ? 0.55 : 0.18, color: e.side === 'player' ? '#ffe08a' : '#ffb07a', arc: s.type === 'artillery' ? 160 : 0, rocket: s.type === 'helicopter' });
        this.spawn('flash', mx, my, 1);
        if (heavyShot) setTimeout(() => this.explosion(q.x, q.y - 6, s.type === 'artillery' ? 1.2 : 0.8), s.type === 'artillery' ? 520 : 260);
        else if (this.rng() < 0.3) setTimeout(() => this.spawn('dust', q.x, q.y, 2), 150);
      }, i * (520 / Math.max(1, volley.length)));
    });
    await this.wait(700);
    this.applyDowns(foe, state[foe].units, true);
    for (const t of targets.slice(0, 6)) t.hit = 0.2;
    const c = this.centroid(foe);
    if (e.total > 0) this.floater(`−${fmt(e.total)}`, c.x, c.y - 30, foe === 'enemy' ? '#ff8080' : '#8fc0ff', e.total > 400);
    await this.wait(450);
  }

  private async animateAbility(e: Extract<WfEvent, { kind: 'ability' }>, state: Shown): Promise<void> {
    const foe: WfSide = e.side === 'player' ? 'enemy' : 'player';
    if (e.ability === 'shield') { this.shields[e.side] = 3; await this.wait(600); return; }
    if (e.ability === 'heal') {
      for (const s of this.sprites) if (s.side === e.side && !s.down && (s.type === 'infantry' || s.type === 'sniper' || s.type === 'heavy')) this.burst(s, 'heal', 2);
      this.applyDowns(e.side, state[e.side].units, true);
      const c = this.centroid(e.side);
      if (e.total) this.floater(`+${fmt(e.total)}`, c.x, c.y - 30, '#8dff9a', true);
      if (this.fx.has('sunburst')) this.flares.push({ x: c.x, y: c.y - 60, life: 1.2, max: 1.2, key: 'sunburst' });
      await this.wait(900);
      return;
    }
    const targets = this.sprites.filter((s) => s.side === foe && !s.down);
    if (e.ability === 'air') {
      const fromLeft = (e.side === 'player') !== this.mirror;
      this.jets.push({ x: fromLeft ? -0.1 : 1.1, y: 0.16, vx: fromLeft ? 0.9 : -0.9, side: e.side });
      this.jets.push({ x: fromLeft ? -0.25 : 1.25, y: 0.22, vx: fromLeft ? 0.9 : -0.9, side: e.side });
      await this.wait(500);
    }
    const n = e.ability === 'bomb' ? 9 : 6;
    for (let i = 0; i < n; i++) {
      const t = targets[Math.floor(this.rng() * targets.length)];
      if (!t) break;
      const q = this.project(t);
      setTimeout(() => this.explosion(q.x + (this.rng() - 0.5) * 40, q.y - 4, 1.3), i * 110);
    }
    await this.wait(n * 110 + 300);
    if (!reducedMotion()) this.slowUntil = performance.now() + 500;
    this.applyDowns(foe, state[foe].units, true);
    const c = this.centroid(foe);
    if (e.total) this.floater(`−${fmt(e.total)}`, c.x, c.y - 40, foe === 'enemy' ? '#ff8080' : '#8fc0ff', true);
    await this.wait(500);
  }

  // ---------- Loop ----------

  start(): void {
    this.last = performance.now();
    const tick = (now: number) => {
      if (this.stopped) return;
      const raw = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.timeScale = now < this.slowUntil ? 0.35 : this.timeScale + (1 - this.timeScale) * 0.1;
      this.update(raw * this.timeScale);
      this.draw();
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    for (const s of this.sprites) {
      s.phase += dt * (s.type === 'helicopter' ? 2 : 1.6);
      const speed = s.type === 'helicopter' ? 0.25 : s.type === 'infantry' || s.type === 'sniper' ? 0.16 : 0.1;
      const dx = s.tx - s.x;
      if (!s.down && Math.abs(dx) > 0.001) s.x += Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
      if (s.fire > 0) s.fire -= dt;
      if (s.hit > 0) s.hit -= dt;
      if (s.down > 0) s.down += dt;
      if (s.recover > 0) s.recover -= dt;
    }
    for (const p of this.parts) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'debris' || p.kind === 'spark') p.vy += 420 * dt;
      if (p.kind === 'smoke') { p.size += 10 * dt; p.vx *= 0.99; }
    }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const b of this.booms) b.life -= dt;
    this.booms = this.booms.filter((b) => b.life > 0);
    for (const t of this.tracers) t.life -= dt;
    this.tracers = this.tracers.filter((t) => t.life > 0);
    for (const f of this.floaters) { f.life -= dt; f.y -= 30 * dt; }
    this.floaters = this.floaters.filter((f) => f.life > 0);
    for (const f of this.flares) f.life -= dt;
    this.flares = this.flares.filter((f) => f.life > 0);
    for (const j of this.jets) j.x += j.vx * dt;
    this.jets = this.jets.filter((j) => j.x > -0.4 && j.x < 1.4);
    this.shake *= Math.pow(0.02, dt);
    for (const s of ['player', 'enemy'] as WfSide[]) {
      this.shields[s] = Math.max(0, this.shields[s] - dt * 0.4);
      this.defendGlow[s] = Math.max(0, this.defendGlow[s] - dt);
    }
    // Ambient smoke columns over the battlefield.
    if (this.rng() < dt * 3 * this.budget) {
      const a = this.ambientSmoke[Math.floor(this.rng() * this.ambientSmoke.length)];
      this.spawn('smoke', (this.mirror ? 1 - a.x : a.x) * this.w, a.y * this.h + this.h * 0.25, 1);
    }
  }

  private draw(): void {
    const g = this.ctx;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    const sx = (this.rng() - 0.5) * this.shake;
    const sy = (this.rng() - 0.5) * this.shake;
    g.translate(sx, sy);

    // Props on the ground, then smoke behind units
    for (const pr of this.props) this.drawProp(pr);
    for (const p of this.parts) if (p.kind === 'smoke') this.drawParticle(p);
    // Strategic point flag at the centre
    this.drawPoint();
    // Sprites sorted by depth
    const list = [...this.sprites].sort((a, b) => this.project(a).y - this.project(b).y);
    for (const s of list) this.drawSprite(s);
    for (const side of ['player', 'enemy'] as WfSide[]) this.drawShield(side);
    // Tracers and front particles
    g.globalCompositeOperation = 'lighter';
    for (const t of this.tracers) this.drawTracer(t);
    g.globalCompositeOperation = 'screen';
    for (const b of this.booms) this.drawBoom(b);
    g.globalCompositeOperation = 'lighter';
    for (const p of this.parts) if (p.kind !== 'smoke') this.drawParticle(p);
    g.globalCompositeOperation = 'source-over';
    for (const j of this.jets) this.drawJet(j);
    for (const f of this.flares) {
      const img = this.fx.get(f.key);
      if (!img) continue;
      const k = 1 - f.life / f.max; // 0 → 1
      const size = this.w * (0.08 + k * 0.12);
      this.ctx.save();
      this.ctx.globalCompositeOperation = 'lighter';
      this.ctx.globalAlpha = Math.sin(Math.PI * Math.min(1, k * 1.2)) * 0.9;
      this.ctx.drawImage(img, f.x - size / 2, f.y - size / 2, size, size);
      this.ctx.restore();
    }
    for (const f of this.floaters) this.drawFloater(f);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  private drawSprite(s: Sprite): void {
    const g = this.ctx;
    const p = this.project(s);
    const pose: Pose = s.down ? 'down' : s.fire > 0 ? 'fire' : 'idle';
    const v = s.type === 'helicopter' ? Math.floor(s.phase * 6) % 2 : s.variant;
    const img = this.images.get(`${s.type}:${s.side}:${pose}:${v}`) ?? this.images.get(`${s.type}:${s.side}:${pose}:0`);
    if (!img) return;
    const hpx = SPRITE_PX * UNIT_SCALE[s.type].h * p.k;
    const wpx = (hpx * img.width) / img.height;
    const bob = s.down ? 0 : Math.sin(s.phase) * (s.type === 'tank' || s.type === 'artillery' ? 0.4 : 1.2);
    const recoil = s.fire > 0 ? (s.type === 'tank' || s.type === 'artillery' ? 4 : 1.5) : 0;
    const faceRight = (s.side === 'player') !== this.mirror;
    const alpha = s.down ? Math.max(0, 1 - Math.max(0, s.down - 1.2) / 1.5) : 1;
    if (alpha <= 0) return;
    g.save();
    g.globalAlpha = alpha;
    // Ground shadow
    if (s.type !== 'helicopter') {
      g.fillStyle = 'rgba(0,0,0,.28)';
      g.beginPath(); g.ellipse(p.x, p.y, wpx * 0.42, hpx * 0.06, 0, 0, Math.PI * 2); g.fill();
    } else {
      g.fillStyle = 'rgba(0,0,0,.12)';
      g.beginPath(); g.ellipse(p.x, this.groundTop() + (this.h - this.groundTop()) * 0.3, wpx * 0.3, 6, 0, 0, Math.PI * 2); g.fill();
    }
    g.translate(p.x - (faceRight ? recoil : -recoil), p.y + bob);
    if (!faceRight) g.scale(-1, 1);
    g.drawImage(img, -wpx / 2, -hpx, wpx, hpx);
    const rotor = s.type === 'helicopter' && !s.down ? this.fx.get('rotor') : undefined;
    if (rotor) {
      // Spinning main rotor: the painted disc, flattened to the rotor plane, flickering, screen-blended.
      g.save();
      g.globalCompositeOperation = 'screen';
      g.globalAlpha = 0.55 + Math.sin(s.phase * 23) * 0.2;
      const rw = wpx * 1.05;
      g.translate(wpx * 0.04, -hpx * 0.86);
      g.scale(1, 0.16 + Math.sin(s.phase * 11) * 0.02);
      g.rotate(s.phase * 9);
      g.drawImage(rotor, -rw / 2, -rw / 2, rw, rw);
      g.restore();
    }
    if (s.hit > 0) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = Math.min(1, s.hit * 4) * 0.6;
      g.drawImage(img, -wpx / 2, -hpx, wpx, hpx);
    }
    if (s.recover > 0) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = s.recover * 0.5;
      g.fillStyle = '#6dff8a';
      g.beginPath(); g.arc(0, -hpx / 2, hpx * 0.6, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }

  private drawShield(side: WfSide): void {
    const a = Math.min(1, this.shields[side]) * 0.5 + this.defendGlow[side] * 0.35;
    if (a <= 0.01) return;
    const c = this.centroid(side);
    const g = this.ctx;
    const r = this.w * 0.18;
    const grd = g.createRadialGradient(c.x, c.y + 20, r * 0.6, c.x, c.y + 20, r);
    const col = side === 'player' ? '90, 160, 255' : '255, 90, 90';
    grd.addColorStop(0, `rgba(${col}, 0)`);
    grd.addColorStop(0.85, `rgba(${col}, ${(a * 0.35).toFixed(3)})`);
    grd.addColorStop(1, `rgba(${col}, ${(a * 0.8).toFixed(3)})`);
    g.fillStyle = grd;
    g.beginPath(); g.ellipse(c.x, c.y + 20, r, r * 0.55, 0, Math.PI, 0); g.fill();
    // Painted energy dome while a shield ability is active.
    const dome = this.fx.get('shield_dome');
    const sa = Math.min(1, this.shields[side]);
    if (dome && sa > 0.01) {
      const dw = r * 2.1, dh = dw * (dome.height / dome.width);
      g.save();
      g.globalAlpha = sa * 0.75;
      g.globalCompositeOperation = 'lighter';
      g.drawImage(dome, c.x - dw / 2, c.y + 26 - dh, dw, dh);
      g.restore();
    }
  }

  private drawPoint(): void {
    const g = this.ctx;
    const x = this.w / 2;
    const y = this.groundTop() + (this.h - this.groundTop()) * 0.42;
    g.strokeStyle = '#2a2a2a'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 60); g.stroke();
    const owner = this.holdProgress > 0 ? '#2f6fd0' : '#c9a24a';
    g.fillStyle = owner;
    const wave = Math.sin(performance.now() / 300) * 3;
    g.beginPath(); g.moveTo(x, y - 60); g.quadraticCurveTo(x + 14, y - 56 + wave, x + 28, y - 52); g.lineTo(x, y - 42); g.fill();
    if (this.holdProgress > 0) {
      g.strokeStyle = 'rgba(120, 180, 255, .9)'; g.lineWidth = 4;
      g.beginPath(); g.arc(x, y - 4, 16, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * Math.min(4, this.holdProgress)) / 4); g.stroke();
    }
  }

  private drawTracer(t: Tracer): void {
    const g = this.ctx;
    const k = 1 - t.life / t.max;
    const ease = t.arc ? k : Math.min(1, k * 1.8);
    const x = t.x0 + (t.x1 - t.x0) * ease;
    const y = t.y0 + (t.y1 - t.y0) * ease - Math.sin(Math.PI * ease) * t.arc;
    const tail = t.arc ? 0.05 : 0.25;
    const k2 = Math.max(0, ease - tail);
    const x2 = t.x0 + (t.x1 - t.x0) * k2;
    const y2 = t.y0 + (t.y1 - t.y0) * k2 - Math.sin(Math.PI * k2) * t.arc;
    const trail = t.rocket ? this.fx.get('rocket_trail') : undefined;
    if (trail) {
      const ang = Math.atan2(y - y2, x - x2);
      const len = Math.max(40, Math.hypot(x - x2, y - y2) * 1.4);
      g.save();
      g.globalCompositeOperation = 'screen';
      g.translate(x, y); g.rotate(ang);
      g.drawImage(trail, -len, -len * 0.1, len, len * 0.2);
      g.restore();
      return;
    }
    g.strokeStyle = t.color;
    g.lineWidth = t.arc ? 3 : 1.6;
    g.globalAlpha = 0.9;
    g.beginPath(); g.moveTo(x2, y2); g.lineTo(x, y); g.stroke();
    g.globalAlpha = 1;
  }

  private drawBoom(b: Boom): void {
    const g = this.ctx;
    const k = 1 - b.life / b.max;
    const sz = b.size * (0.55 + k * 0.6);
    const ratio = b.img.height / b.img.width;
    g.save();
    g.globalAlpha = k < 0.15 ? k / 0.15 : Math.max(0, 1 - (k - 0.15) / 0.85);
    g.translate(b.x, b.y);
    g.rotate(b.rot);
    g.drawImage(b.img, -sz / 2, -sz * ratio * 0.85, sz, sz * ratio);
    g.restore();
  }

  private drawProp(pr: Prop): void {
    const g = this.ctx;
    const top = this.groundTop();
    const y = top + this.h * (0.06 + pr.y * 0.26);
    const depth = (y - top) / (this.h * 0.32);
    const k = (0.85 + depth * 0.75) * this.sizeK();
    const wpx = 150 * pr.scale * k;
    const hpx = (wpx * pr.img.height) / pr.img.width;
    const x = (this.mirror ? 1 - pr.x : pr.x) * this.w;
    g.save();
    g.translate(x, y);
    if (pr.flip) g.scale(-1, 1);
    g.drawImage(pr.img, -wpx / 2, -hpx * 0.85, wpx, hpx);
    g.restore();
  }

  private drawParticle(p: Particle): void {
    const g = this.ctx;
    const a = p.life / p.max;
    if (p.kind === 'smoke') {
      const grd = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
      grd.addColorStop(0, `rgba(70, 66, 62, ${(0.35 * a).toFixed(3)})`);
      grd.addColorStop(1, 'rgba(70, 66, 62, 0)');
      g.fillStyle = grd;
      g.beginPath(); g.arc(p.x, p.y, p.size, 0, Math.PI * 2); g.fill();
    } else if (p.kind === 'dust') {
      g.fillStyle = `rgba(150, 120, 80, ${(0.35 * a).toFixed(3)})`;
      g.beginPath(); g.arc(p.x, p.y, p.size * (1.5 - a), 0, Math.PI * 2); g.fill();
    } else if (p.kind === 'flash') {
      const r = p.size * (0.5 + (1 - a));
      const grd = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      grd.addColorStop(0, `rgba(255, 245, 200, ${a.toFixed(3)})`);
      grd.addColorStop(0.3, `rgba(255, 170, 60, ${(a * 0.7).toFixed(3)})`);
      grd.addColorStop(1, 'rgba(255, 120, 30, 0)');
      g.fillStyle = grd;
      g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill();
    } else {
      g.fillStyle = p.color;
      g.globalAlpha = a;
      g.fillRect(p.x, p.y, p.size, p.size);
      g.globalAlpha = 1;
    }
  }

  private drawJet(j: Jet): void {
    const g = this.ctx;
    const x = j.x * this.w;
    const y = j.y * this.h;
    const dir = Math.sign(j.vx);
    g.save();
    g.translate(x, y);
    g.scale(dir, 1);
    g.fillStyle = '#4b5560';
    g.beginPath(); g.moveTo(40, 0); g.lineTo(-30, -6); g.lineTo(-40, -18); g.lineTo(-44, -4); g.lineTo(-30, 4); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(5, 0); g.lineTo(-18, 22); g.lineTo(-24, 22); g.lineTo(-12, 0); g.fill();
    g.fillStyle = j.side === 'player' ? '#3f80e0' : '#cf363e';
    g.fillRect(-28, -3, 10, 3);
    g.fillStyle = 'rgba(255, 200, 120, .6)';
    g.beginPath(); g.arc(-46, 0, 5, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  private drawFloater(f: Floater): void {
    const g = this.ctx;
    g.globalAlpha = Math.min(1, f.life);
    g.font = `800 ${f.big ? 34 : 26}px Cinzel, Georgia, serif`;
    g.textAlign = 'center';
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(0,0,0,.8)';
    g.strokeText(f.text, f.x, f.y);
    g.fillStyle = f.color;
    g.fillText(f.text, f.x, f.y);
    g.globalAlpha = 1;
  }

  /** Normalised positions for the minimap. */
  markers(): { blue: [number, number][]; red: [number, number][] } {
    const blue: [number, number][] = [];
    const red: [number, number][] = [];
    for (const s of this.sprites) {
      if (s.down) continue;
      const x = this.mirror ? 1 - s.x : s.x;
      const y = s.type === 'helicopter' ? 0.15 : 0.25 + s.y * 0.65;
      (s.side === 'player' ? blue : red).push([Math.max(0.02, Math.min(0.98, x)), y]);
    }
    return { blue, red };
  }

  destroy(): void {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
    removeEventListener('resize', this.resize);
    this.canvas.remove();
  }
}
