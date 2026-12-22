/**
 * Accent recolouring for painted heroes (Customize Appearance → Colours). A painted hero is one
 * finished image, so the colour choice is applied to its pixels: every pixel close to the hero's
 * accent hue (cloak, scarf, sash…) takes the chosen colour's hue, saturation and brightness, while
 * shading is kept. Skin and leather tones are protected unless the accent itself sits in that range.
 */
export interface Accent { hue: number; smin?: number }

const SKIN = [8, 50] as const;
const WINDOW = 22; // degrees around the accent hue that are recoloured
const FEATHER = 8; // soft edge, in degrees

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 1e-6) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return [h, mx > 0 ? d / mx : 0, mx];
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Weight (0..1) with which a pixel belongs to the accent. */
export function accentWeight(h: number, s: number, alpha: number, acc: Accent): number {
  if (alpha < 8) return 0;
  const inSkin = h > SKIN[0] && h < SKIN[1];
  const accentInSkin = acc.hue > SKIN[0] && acc.hue < SKIN[1];
  if (inSkin && !accentInSkin) return 0;
  const dh = Math.abs(((h - acc.hue + 540) % 360) - 180);
  const smin = acc.smin ?? 0.22;
  return Math.min(1, Math.max(0, (WINDOW - dh) / FEATHER)) * Math.min(1, Math.max(0, (s - smin) / 0.12));
}

/** Recolours `data` (RGBA bytes) in place from the accent to `targetHex`. */
/** Ellipse (in pixels) left untouched, so lips and cheeks keep their colour. */
export interface Protect { cx: number; cy: number; rx: number; ry: number }

export function recolorPixels(data: Uint8ClampedArray, acc: Accent, targetHex: string, width = 0, protect?: Protect): void {
  const [tr, tg, tb] = hexToRgb(targetHex);
  const [th, ts, tv] = rgbToHsv(tr, tg, tb);
  // Typical saturation and brightness of the accent, so the new colour keeps the painting's shading.
  let n = 0, sumS = 0, sumV = 0;
  for (let i = 0; i < data.length; i += 16) {
    const [h, s, v] = rgbToHsv(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255);
    if (accentWeight(h, s, data[i + 3], acc) > 0.9) { n++; sumS += s; sumV += v; }
  }
  if (!n) return;
  const srcS = sumS / n, srcV = sumV / n;
  const sGain = ts / Math.max(srcS, 1e-3);
  const vGain = ts < 0.25 ? tv / Math.max(srcV, 1e-3) : Math.sqrt(tv / Math.max(srcV, 1e-3));
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const [h, s, v] = rgbToHsv(r, g, b);
    let w = accentWeight(h, s, data[i + 3], acc);
    if (w <= 0) continue;
    if (protect && width) {
      const px = (i / 4) % width, py = Math.floor(i / 4 / width);
      const e = ((px - protect.cx) / protect.rx) ** 2 + ((py - protect.cy) / protect.ry) ** 2;
      if (e < 1) continue;
      if (e < 1.6) w *= (e - 1) / 0.6;
    }
    const [nr, ng, nb] = hsvToRgb(th, Math.min(1, s * sGain), Math.min(1, v * vGain));
    data[i] = (r * (1 - w) + nr * w) * 255;
    data[i + 1] = (g * (1 - w) + ng * w) * 255;
    data[i + 2] = (b * (1 - w) + nb * w) * 255;
  }
}

/** Face ellipse of a full-body painting: just under the top of the figure, centred on the head. */
export function bodyFaceEllipse(data: Uint8ClampedArray, w: number, h: number): Protect | undefined {
  let top = -1;
  for (let y = 0; y < h * 0.3 && top < 0; y += 2) for (let x = 0; x < w; x += 4) if (data[(y * w + x) * 4 + 3] > 200) { top = y; break; }
  if (top < 0) return undefined;
  // Centre of the head: mean x of opaque pixels a little below the top.
  const row = Math.min(h - 1, Math.round(top + h * 0.075));
  let sx = 0, n = 0;
  for (let x = 0; x < w; x++) if (data[(row * w + x) * 4 + 3] > 200) { sx += x; n++; }
  if (!n) return undefined;
  return { cx: sx / n, cy: top + h * 0.072, rx: w * 0.1, ry: h * 0.05 };
}

/** Draws `img` into a new canvas with its accent recoloured; `kind` tells where the face is. */
export function recoloredCanvas(img: HTMLImageElement, acc: Accent, targetHex: string, kind: 'body' | 'portrait' = 'body'): HTMLCanvasElement | null {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height);
  const face = kind === 'portrait'
    ? { cx: c.width * 0.5, cy: c.height * 0.4, rx: c.width * 0.2, ry: c.height * 0.25 }
    : bodyFaceEllipse(d.data, c.width, c.height);
  recolorPixels(d.data, acc, targetHex, c.width, face);
  ctx.putImageData(d, 0, 0);
  return c;
}
