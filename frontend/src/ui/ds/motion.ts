/**
 * Motion helpers shared by the premium screens: number count-ups, floating embers, mouse parallax.
 * Everything respects the reduced-motion setting and the quality tier (particle budgets), and returns
 * a stop function so screens can clean up on unmount.
 */
import { profile } from '../../core/quality';
import { fmt } from '../../core/i18n';

export function reducedMotion(): boolean {
  return document.documentElement.classList.contains('reduced-motion')
    || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
}

const easeOut = (x: number) => 1 - (1 - x) ** 3;

/** Animates the text of `el` from `from` to `to`, formatted for the current language. */
export function countUp(el: HTMLElement, from: number, to: number, ms = 600, format: (n: number) => string = fmt): void {
  const prev = (el as HTMLElement & { _cu?: number })._cu;
  if (prev) cancelAnimationFrame(prev);
  if (reducedMotion() || from === to || typeof requestAnimationFrame !== 'function') {
    el.textContent = format(to);
    return;
  }
  const t0 = performance.now();
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / ms);
    el.textContent = format(Math.round(from + (to - from) * easeOut(k)));
    if (k < 1) (el as HTMLElement & { _cu?: number })._cu = requestAnimationFrame(step);
  };
  (el as HTMLElement & { _cu?: number })._cu = requestAnimationFrame(step);
}

/** Particle budget per tier, used by embers and battle FX. */
export function particleBudget(): number {
  const tier = profile().tier;
  return tier === 'high' ? 1 : tier === 'medium' ? 0.55 : 0.2;
}

/**
 * Warm floating embers / dust motes drawn on a canvas that fills `host`.
 * Cheap: a few dozen additive dots, paused when the tab is hidden.
 */
export function embers(host: HTMLElement, opts: { count?: number; color?: string } = {}): () => void {
  if (reducedMotion()) return () => {};
  const canvas = document.createElement('canvas');
  canvas.className = 'ds-embers';
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => canvas.remove();
  const n = Math.round((opts.count ?? 40) * particleBudget());
  const color = opts.color ?? '255, 196, 110';
  type P = { x: number; y: number; r: number; vx: number; vy: number; a: number; tw: number };
  let w = 0;
  let hgt = 0;
  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = host.clientWidth;
    hgt = host.clientHeight;
    canvas.width = Math.max(1, w * dpr);
    canvas.height = Math.max(1, hgt * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  const spawn = (fresh: boolean): P => ({
    x: Math.random() * w, y: fresh ? Math.random() * hgt : hgt + 10,
    r: 0.6 + Math.random() * 1.8, vx: (Math.random() - 0.5) * 8, vy: -(6 + Math.random() * 18),
    a: 0.25 + Math.random() * 0.6, tw: Math.random() * 6,
  });
  const ps: P[] = Array.from({ length: n }, () => spawn(true));
  let raf = 0;
  let last = performance.now();
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, w, hgt);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.tw += dt * 3;
      if (p.y < -10) ps[i] = spawn(false);
      const alpha = p.a * (0.6 + 0.4 * Math.sin(p.tw));
      ctx.fillStyle = `rgba(${color}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  ro?.observe(host);
  return () => { cancelAnimationFrame(raf); ro?.disconnect(); canvas.remove(); };
}

/**
 * Pointer parallax: children with `data-depth` (0..1) shift opposite to the pointer.
 * Mirrors automatically in RTL because it uses pointer position relative to the host.
 */
export function parallax(host: HTMLElement, strength = 18): () => void {
  if (reducedMotion()) return () => {};
  const layers = [...host.querySelectorAll<HTMLElement>('[data-depth]')];
  let tx = 0;
  let ty = 0;
  let cx = 0;
  let cy = 0;
  let raf = 0;
  const onMove = (e: PointerEvent) => {
    const r = host.getBoundingClientRect();
    tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
  };
  const tick = () => {
    cx += (tx - cx) * 0.06;
    cy += (ty - cy) * 0.06;
    for (const l of layers) {
      const d = Number(l.dataset.depth ?? 0);
      l.style.transform = `translate3d(${(-cx * strength * d).toFixed(2)}px, ${(-cy * strength * 0.5 * d).toFixed(2)}px, 0)`;
    }
    raf = requestAnimationFrame(tick);
  };
  host.addEventListener('pointermove', onMove);
  raf = requestAnimationFrame(tick);
  return () => { cancelAnimationFrame(raf); host.removeEventListener('pointermove', onMove); };
}
