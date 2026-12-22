/** Applies accessibility/comfort settings to the document root (classes + CSS variables). */
import type { Settings } from '../core/store';
import { audio } from '../core/audio';

export function applySettings(s: Settings): void {
  const root = document.documentElement;
  root.classList.toggle('hc', s.highContrast);
  root.classList.toggle('cb', s.colorBlind);
  const reduce = s.reducedMotion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  root.classList.toggle('reduced-motion', !!reduce);
  root.style.setProperty('--text-user', String(s.textScale));
  audio.applyVolumes();
}
