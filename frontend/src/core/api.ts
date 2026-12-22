/**
 * Backend client (Django REST + JWT). The game is fully playable offline; when the player signs in,
 * saves are pushed to the server (debounced) and the leaderboard/duels become available.
 * Tokens live in localStorage; an expired access token is refreshed once transparently.
 */
import { store, type GameState } from './store';

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api';
const TOKENS = 'wq.tokens';

interface Tokens { access: string; refresh: string; username: string }

export function tokens(): Tokens | null {
  try { return JSON.parse(localStorage.getItem(TOKENS) ?? 'null'); } catch { return null; }
}
function setTokens(t: Tokens | null): void {
  if (t) localStorage.setItem(TOKENS, JSON.stringify(t)); else localStorage.removeItem(TOKENS);
}

export function isLoggedIn(): boolean { return !!tokens(); }
export function username(): string | null { return tokens()?.username ?? null; }

export class ApiError extends Error {
  constructor(public status: number, public body: unknown) { super(`API ${status}`); }
}

export async function api<T>(path: string, opts: RequestInit = {}, retry = true): Promise<T> {
  const tk = tokens();
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(opts.headers as Record<string, string> ?? {}) };
  if (tk) headers.Authorization = `Bearer ${tk.access}`;
  const r = await fetch(`${BASE}${path}`, { ...opts, headers });
  if (r.status === 401 && tk && retry) {
    const ok = await refreshToken();
    if (ok) return api<T>(path, opts, false);
    setTokens(null);
  }
  const body = r.status === 204 ? null : await r.json().catch(() => null);
  // The game server always explains errors in JSON. Anything else comes from the static host or a proxy
  // while the server is absent, so callers treat it like a network failure (offline message).
  if (!r.ok && body === null) throw new Error(`Game server unreachable (${r.status})`);
  if (!r.ok) throw new ApiError(r.status, body);
  return body as T;
}

async function refreshToken(): Promise<boolean> {
  const tk = tokens();
  if (!tk) return false;
  try {
    const r = await fetch(`${BASE}/auth/refresh/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh: tk.refresh }) });
    if (!r.ok) return false;
    const j = await r.json();
    setTokens({ ...tk, access: j.access, refresh: j.refresh ?? tk.refresh });
    return true;
  } catch { return false; }
}

export async function register(username: string, password: string, email: string, consent: boolean): Promise<void> {
  await api('/auth/register/', { method: 'POST', body: JSON.stringify({ username, password, email, consent }) });
  await login(username, password);
}

export async function login(username: string, password: string): Promise<void> {
  const j = await api<{ access: string; refresh: string }>('/auth/login/', { method: 'POST', body: JSON.stringify({ username, password }) });
  setTokens({ ...j, username });
  await pullSave();
}

export function logout(): void { setTokens(null); }

export async function deleteAccount(): Promise<void> {
  await api('/auth/me/', { method: 'DELETE' });
  setTokens(null);
}

/** Server save wins if it is newer than the local one. */
export async function pullSave(): Promise<void> {
  const j = await api<{ data: GameState | null; updated_at: number }>('/save/');
  if (j.data && j.data.updatedAt > store.state.updatedAt) store.replace(j.data);
  else await pushSave(store.state);
}

let pushTimer: ReturnType<typeof setTimeout> | null = null;
export async function pushSave(s: GameState): Promise<void> {
  if (!isLoggedIn()) return;
  await api('/save/', { method: 'PUT', body: JSON.stringify({ data: s }) }).catch(() => undefined);
}

export interface LeaderRow { rank: number; username: string; score: number; conquered: number; season: number }
export function leaderboard(season?: number): Promise<LeaderRow[]> {
  return api<LeaderRow[]>(`/leaderboard/${season ? `?season=${season}` : ''}`);
}

export function wsUrl(path: string): string {
  const explicit = import.meta.env.VITE_WS_URL as string | undefined;
  const base = explicit ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
  return `${base}${path}?token=${encodeURIComponent(tokens()?.access ?? '')}`;
}

export function initApi(): void {
  store.onSave = (s) => {
    if (!isLoggedIn()) return;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => void pushSave(s), 3000);
  };
}

export function exportData(): Promise<unknown> {
  return api('/auth/me/export/');
}

export function createDuel(country: string, lang: string): Promise<{ code: string; country: string }> {
  return api(`/duels/?lang=${lang}`, { method: 'POST', body: JSON.stringify({ country }) });
}

export function submitDaily(score: number, correct: number): Promise<unknown> {
  return isLoggedIn() ? api('/daily/', { method: 'POST', body: JSON.stringify({ score, correct }) }).catch(() => undefined) : Promise.resolve();
}
