/**
 * 2D map fallback (spec §4.1, mobile adaptation): equirectangular Canvas 2D rendering of the same
 * Natural Earth data, with the same states (fog hatching on locked countries), pan, pinch/wheel zoom
 * and click picking. Used by default on mobile and when WebGL 2 is unavailable.
 */
import { CSS } from '../core/palette';
import { COUNTRY_BY_ID } from '../data/countries';
import type { CountryState } from '../game/progression';
import { findCountry, loadCountries, type GeoCountry } from './globe/geo';

export class Map2D {
  readonly canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private geo: GeoCountry[] = [];
  private states: Record<string, CountryState> = {};
  private scale = 1;
  private cx = 10; // centre longitude
  private cy = 30; // centre latitude
  private hovered: string | null = null;
  private drag: { x: number; y: number; moved: number } | null = null;
  private pinch = 0;
  private raf = 0;
  private time = 0;
  private ro: ResizeObserver;

  constructor(private onSelect: (g: GeoCountry) => void, private onHover: (g: GeoCountry | null, x: number, y: number) => void) {
    this.canvas.className = 'map2d';
    void loadCountries().then((g) => { this.geo = g; });
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.canvas);
    this.bind();
    const loop = (t: number) => { this.time = t / 1000; this.draw(); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }

  setStates(s: Record<string, CountryState>): void { this.states = s; }

  focus(lat: number, lon: number, zoom = 3): void { this.cx = lon; this.cy = lat; this.scale = zoom; }

  private resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = this.canvas.clientWidth * dpr;
    this.canvas.height = this.canvas.clientHeight * dpr;
  }

  /** Pixels per degree at current zoom. */
  private get ppd(): number { return (this.canvas.width / 360) * this.scale * 1.4; }

  toScreen(lon: number, lat: number): [number, number] {
    return [(lon - this.cx) * this.ppd + this.canvas.width / 2, -(lat - this.cy) * this.ppd + this.canvas.height / 2];
  }

  /** CSS-pixel projection for HTML pins. */
  project(lat: number, lon: number): { x: number; y: number; visible: boolean } {
    const dpr = this.canvas.width / (this.canvas.clientWidth || 1);
    const [x, y] = this.toScreen(lon, lat);
    return { x: x / dpr, y: y / dpr, visible: x > 0 && y > 0 && x < this.canvas.width && y < this.canvas.height };
  }

  private toGeo(px: number, py: number): [number, number] {
    const dpr = this.canvas.width / (this.canvas.clientWidth || 1);
    const x = px * dpr, y = py * dpr;
    return [(x - this.canvas.width / 2) / this.ppd + this.cx, -(y - this.canvas.height / 2) / this.ppd + this.cy];
  }

  private bind(): void {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => { this.drag = { x: e.clientX, y: e.clientY, moved: 0 }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => {
      const r = c.getBoundingClientRect();
      if (this.drag) {
        const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
        this.drag.moved += Math.abs(dx) + Math.abs(dy);
        const dpr = c.width / (c.clientWidth || 1);
        this.cx -= (dx * dpr) / this.ppd;
        this.cy = Math.max(-70, Math.min(80, this.cy + (dy * dpr) / this.ppd));
        this.drag.x = e.clientX; this.drag.y = e.clientY;
      } else {
        const [lon, lat] = this.toGeo(e.clientX - r.left, e.clientY - r.top);
        const g = findCountry(this.geo, lon, lat);
        this.hovered = g?.id ?? null;
        this.onHover(g, e.clientX, e.clientY);
      }
    });
    c.addEventListener('pointerup', (e) => {
      if (this.drag && this.drag.moved < 8) {
        const r = c.getBoundingClientRect();
        const [lon, lat] = this.toGeo(e.clientX - r.left, e.clientY - r.top);
        const g = findCountry(this.geo, lon, lat);
        if (g) this.onSelect(g);
      }
      this.drag = null;
    });
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.scale = Math.max(1, Math.min(12, this.scale * Math.exp(-e.deltaY * 0.0015))); }, { passive: false });
    c.addEventListener('touchmove', (e) => {
      if (e.touches.length !== 2) return;
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      if (this.pinch) this.scale = Math.max(1, Math.min(12, this.scale * (d / this.pinch)));
      this.pinch = d;
      this.drag = null;
    }, { passive: true });
    c.addEventListener('touchend', () => { this.pinch = 0; });
  }

  private draw(): void {
    const { ctx, canvas } = this;
    const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
    g.addColorStop(0, '#0b1a2a');
    g.addColorStop(1, '#081019');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Graticule
    ctx.strokeStyle = 'rgba(62,124,177,0.12)';
    ctx.lineWidth = 1;
    for (let lon = -180; lon <= 180; lon += 30) { const [x] = this.toScreen(lon, 0); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke(); }
    for (let lat = -60; lat <= 80; lat += 30) { const [, y] = this.toScreen(0, lat); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke(); }

    for (const c of this.geo) {
      const st = COUNTRY_BY_ID[c.id] ? this.states[c.id] ?? 'locked' : null;
      ctx.beginPath();
      for (const r of c.rings) {
        for (let i = 0; i < r.length; i += 2) {
          const [x, y] = this.toScreen(r[i], r[i + 1]);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
      }
      ctx.fillStyle = st === 'conquered' ? 'rgba(92,122,58,0.85)' : st === 'available' ? `rgba(201,162,74,${0.35 + 0.15 * Math.sin(this.time * 2.2)})` : st === 'locked' ? '#3b434d' : '#26303b';
      if (this.hovered === c.id) ctx.fillStyle = st ? 'rgba(230,199,122,0.6)' : '#334050';
      ctx.fill();
      ctx.strokeStyle = st ? CSS.goldLight : 'rgba(237,230,214,0.18)';
      ctx.lineWidth = st ? 1.2 : 0.6;
      ctx.stroke();
      if (st === 'locked') {
        // Fog hatching so the state reads without colour.
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = 'rgba(220,224,230,0.25)';
        const [x0, y0] = this.toScreen(c.bbox[0], c.bbox[3]);
        const [x1, y1] = this.toScreen(c.bbox[2], c.bbox[1]);
        for (let x = x0 - (y1 - y0); x < x1; x += 7) { ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x + (y1 - y0), y0); ctx.stroke(); }
        ctx.restore();
      }
    }
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
  }
}
