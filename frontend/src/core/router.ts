/**
 * Minimal hash router. Routes look like `#/quiz/ITA`. Screens register a pattern and a mount function
 * that returns an optional cleanup. Hash routing keeps the game deployable as static files.
 */
export type Params = Record<string, string>;
export type Mount = (root: HTMLElement, params: Params) => void | (() => void) | Promise<void | (() => void)>;

interface Route { parts: string[]; mount: Mount }

const routes: Route[] = [];
let cleanup: (() => void) | null = null;
let renderSeq = 0;
let root: HTMLElement;
let guard: ((path: string) => string | null) | null = null;
const changeListeners = new Set<(path: string) => void>();

export function route(pattern: string, mount: Mount): void {
  routes.push({ parts: pattern.split('/').filter(Boolean), mount });
}

/** Optional redirect hook (e.g. block locked countries). Return a new path or null. */
export function setGuard(fn: (path: string) => string | null): void {
  guard = fn;
}

export function match(path: string): { route: Route; params: Params } | null {
  const parts = path.split('/').filter(Boolean);
  for (const r of routes) {
    if (r.parts.length !== parts.length) continue;
    const params: Params = {};
    let ok = true;
    r.parts.forEach((p, i) => {
      if (p.startsWith(':')) params[p.slice(1)] = decodeURIComponent(parts[i]);
      else if (p !== parts[i]) ok = false;
    });
    if (ok) return { route: r, params };
  }
  return null;
}

export function go(path: string): void {
  if (location.hash === `#${path}`) void render();
  else location.hash = path;
}

export function currentPath(): string {
  return location.hash.replace(/^#/, '') || '/home';
}

export function onRouteChange(fn: (path: string) => void): () => void {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

async function render(): Promise<void> {
  let path = currentPath();
  const redirect = guard?.(path);
  if (redirect && redirect !== path) {
    location.hash = redirect;
    return;
  }
  const m = match(path.split('?')[0]) ?? match('/home');
  if (!m) return;
  const id = ++renderSeq;
  cleanup?.();
  cleanup = null;
  // Each render mounts into its own box (display: contents, so layout is unchanged). Screens load
  // asynchronously; if a newer render starts meanwhile (quick clicks, a refresh during a route
  // change), the stale screen is cleaned up and removed instead of staying stacked under the new one.
  const host = document.createElement('div');
  host.className = 'route-host';
  host.style.display = 'contents';
  root.replaceChildren(host);
  changeListeners.forEach((fn) => fn(path));
  const c = await m.route.mount(host, m.params);
  if (id !== renderSeq) {
    if (typeof c === 'function') c();
    host.remove();
    return;
  }
  if (typeof c === 'function') cleanup = c;
  path = currentPath();
}

export function startRouter(el: HTMLElement): void {
  root = el;
  window.addEventListener('hashchange', () => void render());
  void render();
}

/** Re-render the current route (used after a language switch). */
export function refresh(): void {
  void render();
}
