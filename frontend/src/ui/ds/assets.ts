/**
 * Asset access for drop-in art. The manifest is generated from the repository's `assets/` folder by
 * vite/assets-plugin.ts, so adding `assets/heroes/aria/body.png` makes `assetUrl('heroes/aria/body')`
 * resolve on the next reload, with no code change. Callers always pass a procedural placeholder, so a
 * missing file never leaves a hole in the UI.
 */
import manifest from 'virtual:wq-assets';
import commanders from '../../data/commanders.json';

const images = new Map<string, Promise<HTMLImageElement | null>>();

export function assetUrl(key: string): string | null {
  return manifest[key] ?? null;
}

export function hasAsset(key: string): boolean {
  return key in manifest;
}

/** All keys under a folder prefix, e.g. `assetKeys('heroes/aria/')`. */
export function assetKeys(prefix: string): string[] {
  return Object.keys(manifest).filter((k) => k.startsWith(prefix)).sort();
}

/**
 * Enemy commander of a country: folder under assets/enemies/ (body + portrait), shown only in battles
 * (the player's own hero stands on the country screens). Mapping in data/commanders.json; a country
 * without an entry gets a stable pick from the folders present.
 */
export function enemyCommander(countryId: string): string | null {
  const mapped = (commanders as Record<string, string>)[countryId];
  if (mapped && hasAsset(`enemies/${mapped}/portrait`)) return mapped;
  const all = assetKeys('enemies/').filter((k) => k.endsWith('/portrait')).map((k) => k.split('/')[1]);
  if (!all.length) return null;
  let h = 0;
  for (const ch of countryId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return all[h % all.length];
}

/** Portrait key of the enemy commander met in a country (falls back to the single legacy slot). */
export function enemyCommanderKey(countryId: string): string {
  const host = enemyCommander(countryId);
  return host ? `enemies/${host}/portrait` : 'heroes/enemy_commander/portrait';
}

/** Loads (and caches) an image; resolves null when the key is missing or the file fails to load. */
export function loadImage(key: string): Promise<HTMLImageElement | null> {
  const url = assetUrl(key);
  if (!url) return Promise.resolve(null);
  let p = images.get(key);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    images.set(key, p);
  }
  return p;
}

/**
 * Returns an <img> for `key` when the art exists, else the placeholder element. If the file is listed
 * but fails to load, the placeholder is swapped back in.
 */
export function assetOr(key: string, placeholder: () => Element, cls = '', alt = ''): Element {
  const url = assetUrl(key);
  if (!url) return withClass(placeholder(), cls);
  const img = document.createElement('img');
  img.src = url;
  img.alt = alt;
  img.decoding = 'async';
  img.draggable = false;
  if (cls) img.className = cls;
  img.addEventListener('error', () => img.replaceWith(withClass(placeholder(), cls)), { once: true });
  return img;
}

function withClass(el: Element, cls: string): Element {
  if (cls) for (const c of cls.split(' ')) if (c) el.classList.add(c);
  return el;
}
