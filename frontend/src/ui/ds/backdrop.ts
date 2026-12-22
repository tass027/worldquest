/**
 * Painted backdrop: one finished painting per theme (assets/backdrops/<theme>/full), or one for a
 * single screen (assets/backdrops/<seed>/full). The old code-drawn landscapes (mountains, castle,
 * forest) are gone: when a theme has no painting of its own, the nearest
 * painted theme is borrowed, and the dark screen background shows if no painting exists at all.
 * The layer keeps `data-depth` so `parallax()` can move it.
 */
import { assetUrl } from './assets';
import { parallax } from './motion';

export type BackdropTheme = 'temperate' | 'desert' | 'snow' | 'tropical' | 'mediterranean';
export interface BackdropOpts { seed: string; theme: BackdropTheme; ground: 'terrace' | 'battlefield'; castle?: boolean; parallax?: boolean }

/** Themes to borrow a painting from, in order, while a theme has none of its own. */
const FALLBACK: Record<BackdropTheme, BackdropTheme[]> = {
  temperate: ['mediterranean', 'tropical'],
  mediterranean: ['desert', 'temperate'],
  desert: ['mediterranean', 'temperate'],
  snow: ['temperate'],
  tropical: ['temperate'],
};

/** URL of the painting shown for these options, or null when no painting exists. */
export function backdropUrl(o: Pick<BackdropOpts, 'seed' | 'theme'>): string | null {
  const keys = [`backdrops/${o.seed}/full`, `backdrops/${o.theme}/full`, ...FALLBACK[o.theme].map((t) => `backdrops/${t}/full`)];
  for (const k of keys) { const url = assetUrl(k); if (url) return url; }
  return null;
}

/** Builds the backdrop inside `host` (position: relative/absolute). Returns a cleanup function. */
export function mountBackdrop(host: HTMLElement, o: BackdropOpts): () => void {
  const root = document.createElement('div');
  root.className = `ds-backdrop ${o.ground}`;
  root.setAttribute('aria-hidden', 'true');
  const layer = document.createElement('div');
  layer.className = 'ds-bd-layer sky painted-full';
  layer.dataset.depth = '0.05';
  const url = backdropUrl(o);
  if (url) layer.style.backgroundImage = `url("${url}")`;
  root.append(layer);
  host.prepend(root);
  const stopPar = o.parallax === false ? () => {} : parallax(root, 22);
  return () => { stopPar(); root.remove(); };
}

/** Theme for a country biome (countries.json `biome`). */
export function themeForBiome(biome: string): BackdropTheme {
  if (/desert|arid|oasis|sahara/.test(biome)) return 'desert';
  if (/snow|steppe|taiga|tundra/.test(biome)) return 'snow';
  if (/jungle|tropic|rainforest|amazon/.test(biome)) return 'tropical';
  if (/med|coast/.test(biome)) return 'mediterranean';
  return 'temperate';
}
