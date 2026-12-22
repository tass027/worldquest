/**
 * Drop-in art pipeline. Any image placed under the repository's `assets/` folder is picked up with no
 * code change: this plugin scans the folder, exposes a manifest as `virtual:wq-assets`
 * ({ 'heroes/aria/body': '/assets/heroes/aria/body.png', … }), serves the files in dev (with live reload
 * when a file is added or removed) and copies them into the build under `/assets/`.
 * The game asks `assetUrl(key)` (src/ui/ds/assets.ts) and falls back to a procedural placeholder when
 * a key is missing, so the game is always complete and gets prettier as real art arrives.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname, resolve } from 'node:path';
import type { Plugin, ViteDevServer } from 'vite';

const IMAGE = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg', '.avif']);
const MIME: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.avif': 'image/avif',
};
const VIRTUAL = 'virtual:wq-assets';
const RESOLVED = '\0' + VIRTUAL;

/** Lists image files under `dir`, as POSIX paths relative to it. Exported for tests. */
export function scanAssets(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      if (name.startsWith('.')) continue;
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (IMAGE.has(extname(name).toLowerCase())) out.push(relative(dir, p).split('\\').join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

/** Manifest key = path without extension; when two formats exist, the first in sort order wins. */
export function buildManifest(files: string[]): Record<string, string> {
  const m: Record<string, string> = {};
  for (const f of files) {
    const key = f.slice(0, f.length - extname(f).length);
    if (!(key in m)) m[key] = `/assets/${f}`;
  }
  return m;
}

export function wqAssets(assetDir: string): Plugin {
  const dir = resolve(assetDir);
  let server: ViteDevServer | null = null;
  const reload = () => {
    if (!server) return;
    const mod = server.moduleGraph.getModuleById(RESOLVED);
    if (mod) server.moduleGraph.invalidateModule(mod);
    server.ws.send({ type: 'full-reload' });
  };
  return {
    name: 'wq-assets',
    resolveId: (id) => (id === VIRTUAL ? RESOLVED : null),
    load: (id) => (id === RESOLVED ? `export default ${JSON.stringify(buildManifest(scanAssets(dir)))};` : null),
    configureServer(s) {
      server = s;
      s.watcher.add(dir);
      s.watcher.on('add', (p) => { if (p.startsWith(dir)) reload(); });
      s.watcher.on('unlink', (p) => { if (p.startsWith(dir)) reload(); });
      s.middlewares.use('/assets', (req, res, next) => {
        const rel = decodeURIComponent((req.url ?? '').split('?')[0]).replace(/^\/+/, '');
        const file = resolve(dir, rel);
        if (!file.startsWith(dir) || !existsSync(file) || !IMAGE.has(extname(file).toLowerCase())) return next();
        res.setHeader('Content-Type', MIME[extname(file).toLowerCase()] ?? 'application/octet-stream');
        res.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const f of scanAssets(dir)) this.emitFile({ type: 'asset', fileName: `assets/${f}`, source: readFileSync(join(dir, f)) });
    },
  };
}
