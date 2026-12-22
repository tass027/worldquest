/**
 * The real 3D globe (spec §4.1, mockup 2), redesigned for a premium look:
 * NASA Blue Marble + Black Marble city lights, relief, ocean glint, procedural clouds, atmospheric
 * scattering, real-time sun position, starfield, Natural Earth borders, state fills (fog on locked
 * countries), surface rings on available countries and a cinematic camera (intro sweep, fly-to with
 * a zoom-out arc, inertia, idle drift). Pins are HTML (crisp icons, accessible buttons) positioned
 * from 3D every frame by the world screen through `project()`.
 */
import * as THREE from 'three';
import type { View } from '../engine';
import { profile } from '../../core/quality';
import { PALETTE } from '../../core/palette';
import { COUNTRY_BY_ID } from '../../data/countries';
import type { CountryState } from '../../game/progression';
import {
  earthVertex, earthFragment, cloudFragment, atmosphereVertex, atmosphereFragment,
  fillVertex, fillFragment, starVertex, starFragment,
} from './shaders';
import { findCountry, latLonToXYZ, loadCountries, subsolarPoint, triangulateRing, xyzToLatLon, type GeoCountry } from './geo';

const R = 1;
const MIN_DIST = 1.45;
const MAX_DIST = 6.5;

export interface GlobeEvents {
  onHover?: (geo: GeoCountry | null, x: number, y: number) => void;
  onSelect?: (geo: GeoCountry) => void;
}

/** Triangles of each playable country, kept so later openings of the map skip the computation. */
const fillPositions = new Map<string, Float32Array>();

function fillPositionsOf(gc: GeoCountry): Float32Array {
  let pos = fillPositions.get(gc.id);
  if (!pos) {
    const tris = gc.rings.map((ring) => triangulateRing(ring));
    pos = new Float32Array(tris.reduce((n, t) => n + (t.length / 2) * 3, 0));
    let k = 0;
    for (const tri of tris) for (let i = 0; i < tri.length; i += 2, k += 3) pos.set(latLonToXYZ(tri[i + 1], tri[i], R * 1.003), k);
    fillPositions.set(gc.id, pos);
  }
  return pos;
}

/** Outline segments (pairs of points) of the given countries. */
function borderPositions(list: GeoCountry[], r: number): Float32Array {
  const pos = new Float32Array(list.reduce((n, c) => n + c.rings.reduce((m, ring) => m + (ring.length / 2) * 6, 0), 0));
  let k = 0;
  for (const c of list) for (const ring of c.rings) {
    const n = ring.length;
    const start = k;
    for (let i = 0; i < n; i += 2, k += 6) {
      const p = latLonToXYZ(ring[i + 1], ring[i], r);
      pos.set(p, k);
      pos.set(p, i ? k - 3 : start + (n / 2) * 6 - 3); // also the end of the previous segment
    }
  }
  return pos;
}

const borderMaterial = (color: number, opacity: number) =>
  new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
const ringMaterial = () => new THREE.MeshBasicMaterial({
  color: PALETTE.goldLight, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
});

/** Lets the browser handle input and draw before the next piece of work. */
const breathe = () => new Promise<void>((ok) => { setTimeout(ok); });

const v3 = (lat: number, lon: number, r: number) => new THREE.Vector3(...latLonToXYZ(lat, lon, r));

export class GlobeView implements View {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, 1, 0.01, 200);
  post = { bloom: 0.55, bloomThreshold: 0.78, vignette: 1.0 };

  private earthMat!: THREE.ShaderMaterial;
  private cloudMat: THREE.ShaderMaterial | null = null;
  private atmoMat!: THREE.ShaderMaterial;
  private starMat!: THREE.ShaderMaterial;
  private clouds: THREE.Mesh | null = null;
  private fills = new Map<string, THREE.Mesh>();
  private rings = new Map<string, THREE.Mesh>();
  private hoverLine: THREE.LineSegments | null = null;
  private geo: GeoCountry[] = [];
  private states: Record<string, CountryState> = {};
  private loaded = false;
  private disposed = false;
  private sun = new THREE.Vector3(1, 0, 0);
  private sunTimer = 0;
  private dom: HTMLCanvasElement;
  private raycaster = new THREE.Raycaster();
  private pickSphere: THREE.Mesh;

  // Camera state (spherical around the origin).
  private lat = 20;
  private lon = 10;
  private dist = 3.2;
  private vLat = 0;
  private vLon = 0;
  private fly: { from: [number, number, number]; to: [number, number, number]; t: number; dur: number; done?: () => void } | null = null;
  private dragging = false;
  private moved = 0;
  private last = { x: 0, y: 0 };
  private pinch = 0;
  private idle = 0;
  private hoveredId: string | null = null;
  private offset = 0;
  private listeners: [EventTarget, string, EventListener][] = [];
  ready: Promise<void>;

  constructor(dom: HTMLCanvasElement, private events: GlobeEvents = {}) {
    this.dom = dom;
    const p = profile();
    const loader = new THREE.TextureLoader();
    const base = `${import.meta.env.BASE_URL}textures/`;
    const tex = (name: string, srgb = true) => {
      const t = loader.load(base + name);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    };
    const res = p.textures;
    const loads: Promise<unknown>[] = [];
    const tracked = (name: string, srgb = true) => {
      let t!: THREE.Texture;
      loads.push(new Promise((ok) => { t = loader.load(base + name, ok, undefined, ok); }));
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    };
    const day = tracked(`earth-day-${res}.jpg`);
    const night = tracked(`earth-night-${res}.jpg`);
    const spec = tex('earth-water.jpg', false);
    const bump = tex('earth-topology.jpg', false);

    const seg = p.globeSegments;
    this.earthMat = new THREE.ShaderMaterial({
      vertexShader: earthVertex,
      fragmentShader: earthFragment,
      uniforms: {
        dayMap: { value: day }, nightMap: { value: night }, specMap: { value: spec }, bumpMap: { value: bump },
        sunDir: { value: this.sun }, texel: { value: new THREE.Vector2(1 / 2048, 1 / 1024) }, bumpScale: { value: 2.2 },
      },
    });
    const earth = new THREE.Mesh(new THREE.SphereGeometry(R, seg, seg / 2), this.earthMat);
    earth.rotation.y = -Math.PI / 2; // align texture longitude 0 with +Z (see geo.latLonToXYZ)
    this.scene.add(earth);
    this.pickSphere = earth;

    if (p.clouds) {
      this.cloudMat = new THREE.ShaderMaterial({
        vertexShader: earthVertex, fragmentShader: cloudFragment, transparent: true, depthWrite: false,
        uniforms: { sunDir: { value: this.sun }, uTime: { value: 0 }, uCoverage: { value: 0.42 } },
      });
      this.clouds = new THREE.Mesh(new THREE.SphereGeometry(R * 1.012, seg, seg / 2), this.cloudMat);
      this.clouds.renderOrder = 3;
      this.scene.add(this.clouds);
    }

    this.atmoMat = new THREE.ShaderMaterial({
      vertexShader: atmosphereVertex, fragmentShader: atmosphereFragment, side: THREE.BackSide,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, uniforms: { sunDir: { value: this.sun } },
    });
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.06, 96, 48), this.atmoMat);
    this.scene.add(atmo);
    this.addStars(p.tier === 'low' ? 1500 : 4000);

    this.addStandIns();

    this.updateSun();
    this.listen();
    this.ready = Promise.all([...loads, this.loadBorders()]).then(() => { this.loaded = true; });
  }

  private addStars(n: number): void {
    const pos = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const phase = new Float32Array(n);
    const tint = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const r = 60 + Math.random() * 30;
      const s = Math.sqrt(1 - u * u);
      pos.set([r * s * Math.cos(th), r * u, r * s * Math.sin(th)], i * 3);
      size[i] = Math.pow(Math.random(), 6) * 4 + 0.6;
      phase[i] = Math.random() * 10;
      const warm = Math.random();
      tint.set(warm < 0.2 ? [1, 0.85, 0.7] : warm > 0.85 ? [0.75, 0.85, 1] : [1, 1, 1], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    g.setAttribute('phase', new THREE.BufferAttribute(phase, 1));
    g.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
    this.starMat = new THREE.ShaderMaterial({
      vertexShader: starVertex, fragmentShader: starFragment, transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 } },
    });
    this.scene.add(new THREE.Points(g, this.starMat));
  }

  private async loadBorders(): Promise<void> {
    this.geo = await loadCountries();
    await breathe();
    if (this.disposed) return;
    const mk = (list: GeoCountry[], color: number, opacity: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(borderPositions(list, R * 1.0015), 3));
      const l = new THREE.LineSegments(g, borderMaterial(color, opacity));
      l.renderOrder = 2;
      this.scene.add(l);
    };
    mk(this.geo.filter((c) => !COUNTRY_BY_ID[c.id]), PALETTE.ivory, 0.22);
    mk(this.geo.filter((c) => COUNTRY_BY_ID[c.id]), PALETTE.goldLight, 0.75);
    // One country at a time: triangulating all of them in one go would freeze the page.
    for (const c of this.geo) {
      if (!COUNTRY_BY_ID[c.id]) continue;
      await breathe();
      if (this.disposed) return;
      fillPositionsOf(c);
    }
  }

  /**
   * Hidden, empty stand-ins for what appears once the borders are loaded, so the engine compiles
   * those shaders with the rest instead of freezing when the countries show up.
   */
  private addStandIns(): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3));
    const line = new THREE.BufferGeometry();
    line.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    for (const o of [new THREE.Mesh(g, this.fillMaterial()), new THREE.Mesh(g, ringMaterial()), new THREE.LineSegments(line, borderMaterial(PALETTE.ivory, 0.22))]) {
      o.visible = false;
      this.scene.add(o);
    }
  }

  /** Creates or updates the fill + ring for each playable country. */
  setStates(states: Record<string, CountryState>): void {
    this.states = states;
    const run = () => {
      if (this.disposed) return;
      for (const [id, st] of Object.entries(this.states)) {
        let mesh = this.fills.get(id);
        if (!mesh) {
          const gc = this.geo.find((g) => g.id === id);
          if (!gc) continue;
          mesh = this.buildFill(gc);
          this.fills.set(id, mesh);
          this.scene.add(mesh);
        }
        const mat = mesh.material as THREE.ShaderMaterial;
        mat.uniforms.uState.value = st === 'locked' ? 0 : st === 'available' ? 1 : 2;
        mat.uniforms.uColor.value = new THREE.Color(st === 'conquered' ? PALETTE.empire : PALETTE.goldLight);
        this.setRing(id, st === 'available');
      }
    };
    if (this.loaded) run();
    else void this.ready.then(run);
  }

  private buildFill(gc: GeoCountry): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(fillPositionsOf(gc), 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.fillMaterial());
    m.renderOrder = 4;
    return m;
  }

  private fillMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      vertexShader: fillVertex, fragmentShader: fillFragment, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uState: { value: 0 }, uTime: { value: 0 }, uColor: { value: new THREE.Color(PALETTE.gold) }, uHover: { value: 0 }, sunDir: { value: this.sun } },
    });
  }

  private setRing(id: string, on: boolean): void {
    let ring = this.rings.get(id);
    if (!on) {
      if (ring) ring.visible = false;
      return;
    }
    if (!ring) {
      const c = COUNTRY_BY_ID[id];
      ring = new THREE.Mesh(
        new THREE.RingGeometry(0.03, 0.036, 64),
        ringMaterial(),
      );
      const p = v3(c.lat, c.lon, R * 1.006);
      ring.position.copy(p);
      ring.lookAt(p.clone().multiplyScalar(2));
      ring.renderOrder = 5;
      this.rings.set(id, ring);
      this.scene.add(ring);
    }
    ring.visible = true;
  }

  // ------------------------------------------------------------------ camera
  /** Cinematic flight to a lat/lon with a zoom-out arc in the middle of the move. */
  flyTo(lat: number, lon: number, dist = 2.4, dur = 1.8, done?: () => void): void {
    // Take the short way around in longitude.
    let toLon = lon;
    while (toLon - this.lon > 180) toLon -= 360;
    while (toLon - this.lon < -180) toLon += 360;
    this.fly = { from: [this.lat, this.lon, this.dist], to: [lat, toLon, dist], t: 0, dur, done };
    this.vLat = this.vLon = 0;
  }

  /** Intro: start far away and sweep in towards the given point. */
  intro(lat: number, lon: number): void {
    this.lat = lat - 25;
    this.lon = lon - 140;
    this.dist = 8;
    this.flyTo(lat, lon, 2.9, 4.2);
  }

  focusCountry(id: string, done?: () => void): void {
    const c = COUNTRY_BY_ID[id];
    if (c) this.flyTo(c.lat, c.lon, c.id === 'RUS' ? 3 : 2.2, 1.6, done);
  }

  private applyCamera(): void {
    this.camera.position.copy(v3(this.lat, this.lon, this.dist));
    this.camera.lookAt(0, 0, 0);
  }

  /** Projects a lat/lon to screen pixels; `visible` false when on the far side of the globe. */
  project(lat: number, lon: number, w: number, h: number): { x: number; y: number; visible: boolean; depth: number } {
    const p = v3(lat, lon, R * 1.01);
    const toCam = this.camera.position.clone().sub(p).normalize();
    const facing = p.clone().normalize().dot(toCam);
    const s = p.project(this.camera);
    return { x: (s.x * 0.5 + 0.5) * w, y: (-s.y * 0.5 + 0.5) * h, visible: facing > 0.12, depth: facing };
  }

  /** Shifts the globe sideways on screen (home screen composition). Fraction of the width, RTL-aware sign. */
  setScreenOffset(fraction: number): void {
    this.offset = fraction;
    this.resize(window.innerWidth, window.innerHeight);
  }

  resize(w: number, h: number): void {
    if (this.offset) this.camera.setViewOffset(w, h, -w * this.offset, 0, w, h);
    else this.camera.clearViewOffset();
  }

  get zoom(): number {
    return this.dist;
  }

  // ------------------------------------------------------------------ input
  private on(target: EventTarget, type: string, fn: EventListener, opts?: AddEventListenerOptions): void {
    target.addEventListener(type, fn, opts);
    this.listeners.push([target, type, fn]);
  }

  private listen(): void {
    const el = this.dom;
    this.on(el, 'pointerdown', (e) => {
      const ev = e as PointerEvent;
      this.dragging = true;
      this.moved = 0;
      this.last = { x: ev.clientX, y: ev.clientY };
      this.fly = null;
      this.idle = 0;
    });
    this.on(window, 'pointermove', (e) => {
      const ev = e as PointerEvent;
      if (this.dragging) {
        const dx = ev.clientX - this.last.x;
        const dy = ev.clientY - this.last.y;
        this.moved += Math.abs(dx) + Math.abs(dy);
        const k = 0.12 * (this.dist - 0.9) / 2;
        this.vLon = -dx * k;
        this.vLat = dy * k;
        this.lon += this.vLon;
        this.lat = Math.max(-80, Math.min(80, this.lat + this.vLat));
        this.last = { x: ev.clientX, y: ev.clientY };
        this.idle = 0;
      } else if (ev.target === el) {
        this.hover(ev.clientX, ev.clientY);
      }
    });
    this.on(window, 'pointerup', (e) => {
      const ev = e as PointerEvent;
      if (this.dragging && this.moved < 6 && ev.target === el) this.click(ev.clientX, ev.clientY);
      this.dragging = false;
    });
    this.on(el, 'pointerleave', () => this.setHover(null, 0, 0));
    this.on(el, 'wheel', (e) => {
      const ev = e as WheelEvent;
      ev.preventDefault();
      this.fly = null;
      this.dist = Math.max(MIN_DIST, Math.min(MAX_DIST, this.dist * Math.exp(ev.deltaY * 0.0012)));
      this.idle = 0;
    }, { passive: false });
    this.on(el, 'touchmove', (e) => {
      const ev = e as TouchEvent;
      if (ev.touches.length === 2) {
        const d = Math.hypot(ev.touches[0].clientX - ev.touches[1].clientX, ev.touches[0].clientY - ev.touches[1].clientY);
        if (this.pinch) this.dist = Math.max(MIN_DIST, Math.min(MAX_DIST, this.dist * (this.pinch / d)));
        this.pinch = d;
        this.dragging = false;
      }
    }, { passive: true });
    this.on(el, 'touchend', () => { this.pinch = 0; });
  }

  private pick(clientX: number, clientY: number): GeoCountry | null {
    const rect = this.dom.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObject(this.pickSphere, false)[0];
    if (!hit) return null;
    const { lat, lon } = xyzToLatLon(hit.point.x, hit.point.y, hit.point.z);
    return findCountry(this.geo, lon, lat);
  }

  private hover(x: number, y: number): void {
    const c = this.pick(x, y);
    this.setHover(c, x, y);
  }

  private setHover(c: GeoCountry | null, x: number, y: number): void {
    const id = c?.id ?? null;
    if (id !== this.hoveredId) {
      if (this.hoveredId) {
        const m = this.fills.get(this.hoveredId);
        if (m) (m.material as THREE.ShaderMaterial).uniforms.uHover.value = 0;
      }
      this.hoveredId = id;
      if (id) {
        const m = this.fills.get(id);
        if (m) (m.material as THREE.ShaderMaterial).uniforms.uHover.value = 1;
      }
      this.highlight(c);
      this.dom.style.cursor = id && COUNTRY_BY_ID[id] ? 'pointer' : 'grab';
    }
    this.events.onHover?.(c, x, y);
  }

  private highlight(c: GeoCountry | null): void {
    if (this.hoverLine) {
      this.scene.remove(this.hoverLine);
      this.hoverLine.geometry.dispose();
      this.hoverLine = null;
    }
    if (!c) return;
    const pts: number[] = [];
    for (const ring of c.rings) for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length;
      pts.push(...latLonToXYZ(ring[i + 1], ring[i], R * 1.004), ...latLonToXYZ(ring[j + 1], ring[j], R * 1.004));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.hoverLine = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffe3a0, transparent: true, opacity: 1, depthWrite: false }));
    this.hoverLine.renderOrder = 6;
    this.scene.add(this.hoverLine);
  }

  private click(x: number, y: number): void {
    const c = this.pick(x, y);
    if (c) this.events.onSelect?.(c);
  }

  private updateSun(): void {
    const s = subsolarPoint(new Date());
    this.sun.copy(v3(s.lat, s.lon, 1)).normalize();
  }

  update(dt: number, time: number): void {
    this.sunTimer += dt;
    if (this.sunTimer > 30) {
      this.sunTimer = 0;
      this.updateSun();
    }
    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + dt / f.dur);
      const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - Math.pow(-2 * f.t + 2, 3) / 2;
      this.lat = f.from[0] + (f.to[0] - f.from[0]) * e;
      this.lon = f.from[1] + (f.to[1] - f.from[1]) * e;
      const arc = Math.sin(Math.PI * f.t) * Math.min(1.2, Math.abs(f.to[1] - f.from[1]) / 90);
      this.dist = f.from[2] + (f.to[2] - f.from[2]) * e + arc;
      if (f.t >= 1) {
        this.fly = null;
        f.done?.();
      }
    } else if (!this.dragging) {
      // Inertia, then a slow idle drift after a few seconds without input.
      this.lon += this.vLon;
      this.lat = Math.max(-80, Math.min(80, this.lat + this.vLat));
      this.vLon *= 0.92;
      this.vLat *= 0.92;
      this.idle += dt;
      if (this.idle > 6) this.lon += dt * 1.5;
    }
    this.applyCamera();
    if (this.cloudMat) this.cloudMat.uniforms.uTime.value = time;
    if (this.clouds) this.clouds.rotation.y = time * 0.004;
    this.starMat.uniforms.uTime.value = time;
    for (const m of this.fills.values()) (m.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
    const pulse = 1 + 0.25 * Math.sin(time * 2.5);
    for (const r of this.rings.values()) {
      r.scale.setScalar(pulse);
      r.rotation.z = time * 0.5;
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const [t, type, fn] of this.listeners) t.removeEventListener(type, fn);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
  }
}
