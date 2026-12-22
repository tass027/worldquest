/**
 * Runs in progress (a battle, a quiz, a mini-game) kept in sessionStorage, so reloading the page
 * resumes the run instead of silently restarting it, and a finished run is not played twice.
 * sessionStorage is per tab and is cleared when the tab closes, so an old run never comes back days
 * later. Every access is guarded: private modes can refuse storage, and the game must still work.
 */
const PREFIX = 'wq.run.';

/** Reads a saved run, or null when there is none (or storage is unavailable / corrupted). */
export function loadRun<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** Saves (replaces) a run. */
export function saveRun(key: string, data: unknown): void {
  try { sessionStorage.setItem(PREFIX + key, JSON.stringify(data)); } catch { /* storage full or refused: resume is best effort */ }
}

/** Forgets a run (finished, abandoned through the menus, or replaced by a new one). */
export function clearRun(key: string): void {
  try { sessionStorage.removeItem(PREFIX + key); } catch { /* ignore */ }
}

/**
 * While `active()` is true, closing or reloading the tab asks the browser's own "leave this page?"
 * confirmation, so a run is never lost by accident. Returns the function that removes the guard.
 */
export function guardUnload(active: () => boolean): () => void {
  const onBeforeUnload = (e: BeforeUnloadEvent) => {
    if (!active()) return;
    e.preventDefault();
    e.returnValue = ''; // required by some browsers to show the prompt
  };
  addEventListener('beforeunload', onBeforeUnload);
  return () => removeEventListener('beforeunload', onBeforeUnload);
}
