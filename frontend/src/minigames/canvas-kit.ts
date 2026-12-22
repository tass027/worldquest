/**
 * Small helpers shared by the Canvas2D mini-games: a crisp, auto-resizing canvas sized to its host
 * (device-pixel-ratio aware) and a frame loop that stops cleanly.
 */
export interface FitCanvas {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** CSS-pixel size of the drawing area. */
  size: { w: number; h: number };
  dispose(): void;
}

/** Creates a canvas filling `host`, keeping an optional aspect ratio (w/h). */
export function fitCanvas(host: HTMLElement, aspect: number | null, onResize?: () => void): FitCanvas {
  const canvas = document.createElement('canvas');
  canvas.className = 'mg-canvas';
  host.append(canvas);
  const ctx = canvas.getContext('2d')!;
  const size = { w: 0, h: 0 };
  const resize = () => {
    const r = host.getBoundingClientRect();
    let w = Math.max(200, r.width), h = Math.max(200, r.height);
    if (aspect) { if (w / h > aspect) w = h * aspect; else h = w / aspect; }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    size.w = w; size.h = h;
    onResize?.();
  };
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  ro?.observe(host);
  resize();
  return { canvas, ctx, size, dispose: () => { ro?.disconnect(); canvas.remove(); } };
}

/** requestAnimationFrame loop with delta time in seconds (capped). Returns a stop function. */
export function loop(fn: (dt: number, time: number) => void): () => void {
  let last = performance.now();
  let id = 0;
  let running = true;
  const tick = (now: number) => {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    fn(dt, now / 1000);
    id = requestAnimationFrame(tick);
  };
  id = requestAnimationFrame(tick);
  return () => { running = false; cancelAnimationFrame(id); };
}

/** Pointer position in CSS pixels relative to the canvas. */
export function pointerPos(canvas: HTMLCanvasElement, e: PointerEvent | MouseEvent): { x: number; y: number } {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

/** Reads a CSS custom property from the document (theme colours for canvas drawing). */
export function cssVar(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}
