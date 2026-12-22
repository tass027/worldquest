/**
 * Layered hero figures (Screen 1, pre-battle commander, battle portraits).
 *
 * Appearance = hero base (body, skin) + face + hair or headwear + outfit + colour. Painted heroes are
 * single finished images: their colour choice recolours the accent (ui/ds/recolor.ts) and whole painted
 * variants (variant_face_<n>, variant_hair_<n>, look_<outfit>) replace the body. 
 * Painted layers: assets/heroes/<id>/{cape,body,outfit_<outfit>,face_<face>,hair_<style>,
 * headwear_<type>,weapon}.png, all the same size (1024×2048, transparent). Layers marked tintable are
 * recoloured on a canvas (multiply + alpha mask), so one grey outfit drawing serves every colour.
 * The old code-drawn (vector) heroes are gone: without a painting the
 * figure stays empty, never a drawing. `heroPortrait` uses the painted portrait.
 */
import raw from '../../data/heroes.json';
import { assetUrl, loadImage } from './assets';
import { recoloredCanvas, type Accent } from './recolor';

export type HeroBody = 'f' | 'm';
export type Headwear = 'none' | 'hijab' | 'turban' | 'hat';
export interface HeroDef { id: string; body: HeroBody; skin: string; hair: string; hairColor: string; headwear: Headwear; beard: boolean; outfit: string; color: string; unlock: string | null; accent?: Accent }
/**
 * `variant` names a complete painted alternative of the hero (`face_<n>` or `hair_<n>` →
 * assets/heroes/<id>/variant_<variant>); a painted variant is one finished image, so only one face,
 * hair or outfit variant is shown at a time.
 */
export interface HeroConfig { id: string; face: string; hair: string; headwear: Headwear; outfit: string; color: string; variant?: string }

export const HEROES: HeroDef[] = raw.heroes as HeroDef[];
export const HERO_BY_ID: Record<string, HeroDef> = Object.fromEntries(HEROES.map((x) => [x.id, x]));
export const FACES: string[] = raw.faces;
export const HAIR_STYLES: string[] = raw.hairStyles;
export const HEADWEAR: Headwear[] = raw.headwear as Headwear[];
export const OUTFITS: { id: string; unlock: string | null }[] = raw.outfits;
export const COLORS: Record<string, string> = raw.colors;

export function defaultConfig(id = 'aria'): HeroConfig {
  const d = HERO_BY_ID[id] ?? HEROES[0];
  return { id: d.id, face: FACES[0], hair: d.hair === 'none' ? 'short' : d.hair, headwear: d.headwear, outfit: d.outfit, color: d.color };
}

/** Normalises a saved config (unknown ids from older saves fall back to defaults). */
export function normalizeConfig(c: Partial<HeroConfig> | undefined): HeroConfig {
  const base = defaultConfig(c?.id && HERO_BY_ID[c.id] ? c.id : 'aria');
  return {
    id: base.id,
    face: c?.face && FACES.includes(c.face) ? c.face : base.face,
    hair: c?.hair && HAIR_STYLES.includes(c.hair) ? c.hair : base.hair,
    headwear: c?.headwear && HEADWEAR.includes(c.headwear) ? c.headwear : base.headwear,
    outfit: c?.outfit && OUTFITS.some((o) => o.id === c.outfit) ? c.outfit : base.outfit,
    color: c?.color && c.color in COLORS ? c.color : base.color,
    ...(c?.variant && /^(face|hair)_[1-9]$/.test(c.variant) ? { variant: c.variant } : {}),
  };
}

/** Painted variants available for a hero in one row of the appearance panel (art drop-ins). */
export function paintedVariants(id: string, kind: 'face' | 'hair'): string[] {
  return Array.from({ length: 9 }, (_, i) => `${kind}_${i + 1}`).filter((v) => assetUrl(`heroes/${id}/variant_${v}`));
}

/** True when the chosen colour differs from the painting's own and the hero has a recolourable accent. */
function needsRecolor(cfg: HeroConfig): Accent | null {
  const d = HERO_BY_ID[cfg.id];
  return d?.accent && cfg.color !== d.color && COLORS[cfg.color] ? d.accent : null;
}

/** Heroes whose painting has an accent that the colour choice can change. */
export const canRecolor = (id: string): boolean => Boolean(HERO_BY_ID[id]?.accent);

const TINTABLE = new Set(['cape', 'outfit']);

function layerKeys(cfg: HeroConfig): { key: string; layer: string }[] {
  const base = `heroes/${cfg.id}`;
  // A complete painted look (whole figure in another outfit) replaces the body and outfit layers.
  const variant = cfg.variant ? `${base}/variant_${cfg.variant}` : null;
  if (variant && assetUrl(variant)) return [{ key: variant, layer: 'look' }, { key: `${base}/weapon`, layer: 'weapon' }].filter((l) => assetUrl(l.key));
  const look = `${base}/look_${cfg.outfit}`;
  const body = assetUrl(look)
    ? [{ key: look, layer: 'look' }]
    : [{ key: `${base}/body`, layer: 'body' }, { key: `${base}/outfit_${cfg.outfit}`, layer: 'outfit' }];
  const list = [
    { key: `${base}/cape`, layer: 'cape' },
    ...body,
    { key: `${base}/face_${cfg.face}`, layer: 'face' },
    cfg.headwear === 'none' ? { key: `${base}/hair_${cfg.hair}`, layer: 'hair' } : { key: `${base}/headwear_${cfg.headwear}`, layer: 'headwear' },
    { key: `${base}/weapon`, layer: 'weapon' },
  ];
  return list.filter((l) => assetUrl(l.key));
}

/** True when the painted body for this hero exists (otherwise the vector figure is used). */
export function hasPaintedHero(cfg: HeroConfig): boolean {
  return Boolean(assetUrl(`heroes/${cfg.id}/body`));
}

/** Heroes that have painted art: the only ones offered once any painted art exists (no vector characters). */
export function rosterHeroes(): HeroDef[] {
  const painted = HEROES.filter((d) => assetUrl(`heroes/${d.id}/body`));
  return painted.length ? painted : HEROES;
}

/** Swaps a hero without painted art for the first painted one, so old drawn characters never show. */
export function displayConfig(cfg: HeroConfig | undefined): HeroConfig {
  const c = normalizeConfig(cfg);
  if (hasPaintedHero(c)) return c;
  const first = rosterHeroes()[0];
  return first && first.id !== c.id && assetUrl(`heroes/${first.id}/body`) ? defaultConfig(first.id) : c;
}

async function compose(cfg: HeroConfig, canvas: HTMLCanvasElement): Promise<boolean> {
  const layers = layerKeys(cfg);
  const imgs = await Promise.all(layers.map((l) => loadImage(l.key)));
  const first = imgs.find(Boolean);
  if (!first) return false;
  canvas.width = first.naturalWidth;
  canvas.height = first.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const tint = COLORS[cfg.color] ?? '#a8222b';
  const accent = needsRecolor(cfg);
  layers.forEach((l, i) => {
    const img = imgs[i];
    if (!img) return;
    if (accent && (l.layer === 'body' || l.layer === 'look')) {
      const rc = recoloredCanvas(img, accent, tint);
      ctx.drawImage(rc ?? img, 0, 0, canvas.width, canvas.height);
      return;
    }
    if (!TINTABLE.has(l.layer)) { ctx.drawImage(img, 0, 0, canvas.width, canvas.height); return; }
    const off = document.createElement('canvas');
    off.width = canvas.width; off.height = canvas.height;
    const o = off.getContext('2d');
    if (!o) return;
    o.drawImage(img, 0, 0, off.width, off.height);
    o.globalCompositeOperation = 'multiply';
    o.fillStyle = tint;
    o.fillRect(0, 0, off.width, off.height);
    o.globalCompositeOperation = 'destination-in';
    o.drawImage(img, 0, 0, off.width, off.height);
    ctx.drawImage(off, 0, 0);
  });
  return true;
}

/** Hero element with idle breathing; uses painted layers when available. */
/** Last composed painting per look, so switching back and forth shows it at once. */
const figureCache = new Map<string, HTMLCanvasElement>();
const FIGURE_CACHE_MAX = 24;

/**
 * Painted figures load asynchronously: an element with `data-loading` fires `hero-ready` once drawn.
 * Screens use it to keep the previous figure on show until the new one is ready (no blank flash).
 */
export function heroFigure(cfg: HeroConfig | undefined, opts: { pose?: 'ready' | 'idle' } = {}): HTMLElement {
  const c = displayConfig(cfg);
  const wrap = document.createElement('div');
  wrap.className = `hero-figure ${opts.pose ?? 'idle'}`;
  wrap.setAttribute('role', 'img');
  if (!hasPaintedHero(c)) { wrap.classList.add('empty'); return wrap; }
  // Painted heroes never show the old vector figure, not even while the painting loads.
  const canvas = document.createElement('canvas');
  canvas.className = 'hero-painted';
  const key = JSON.stringify(c);
  const cached = figureCache.get(key);
  if (cached && cached.width) {
    canvas.width = cached.width; canvas.height = cached.height;
    canvas.getContext('2d')?.drawImage(cached, 0, 0);
    wrap.append(canvas);
    return wrap;
  }
  canvas.style.visibility = 'hidden';
  wrap.dataset.loading = '1';
  wrap.addEventListener('hero-ready', () => delete wrap.dataset.loading, { once: true });
  wrap.append(canvas);
  void compose(c, canvas).then((ok) => {
    if (ok) canvas.style.visibility = ''; else wrap.classList.add('empty');
    wrap.dispatchEvent(new Event('hero-ready'));
    if (!ok) return;
    const copy = document.createElement('canvas');
    copy.width = canvas.width; copy.height = canvas.height;
    copy.getContext('2d')?.drawImage(canvas, 0, 0);
    figureCache.set(key, copy);
    if (figureCache.size > FIGURE_CACHE_MAX) figureCache.delete(figureCache.keys().next().value as string);
  });
  return wrap;
}

const portraitCache = new Map<string, string>();

/** Head-and-shoulders portrait: painted `heroes/<id>/portrait` (transparent when none exists). */
export function heroPortrait(cfgIn: HeroConfig, cls = ''): HTMLElement {
  const cfg = displayConfig(cfgIn);
  const url = assetUrl(`heroes/${cfg.id}/portrait`);
  const img = document.createElement('img');
  img.className = `hero-portrait ${cls}`.trim();
  img.alt = '';
  img.draggable = false;
  img.src = url ?? 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const accent = url ? needsRecolor(cfg) : null;
  if (accent) {
    // Same colour choice as the full figure, applied to the painted portrait.
    const key = `${cfg.id}:${cfg.color}`;
    const cached = portraitCache.get(key);
    if (cached) img.src = cached;
    else void loadImage(`heroes/${cfg.id}/portrait`).then((p) => {
      const c = p ? recoloredCanvas(p, accent, COLORS[cfg.color], 'portrait') : null;
      if (!c) return;
      const data = c.toDataURL('image/webp', 0.9);
      portraitCache.set(key, data);
      img.src = data;
    });
  }
  return img;
}
