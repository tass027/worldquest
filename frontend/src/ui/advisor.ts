/**
 * Campaign advisor (spec §4.8, §4.11): a field officer who comments on the campaign instead of a
 * cartoon mascot. Lines are i18n keys; optional multilingual text-to-speech uses the browser's
 * Web Speech API in the chosen language, with on-screen subtitles for accessibility.
 */
import { lang, t } from '../core/i18n';
import { store } from '../core/store';
import { h, svg } from './dom';

const VOICE_LANG: Record<string, string> = { en: 'en-GB', fr: 'fr-FR', it: 'it-IT', ar: 'ar-SA' };

const PORTRAIT = `<svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
  <defs><linearGradient id="adv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4656"/><stop offset="1" stop-color="#151a22"/></linearGradient></defs>
  <rect width="64" height="64" rx="6" fill="url(#adv)"/>
  <path d="M14 64c2-12 9-18 18-18s16 6 18 18z" fill="#3d4a2a"/>
  <path d="M26 46l6 8 6-8" fill="#c9a24a"/>
  <circle cx="32" cy="30" r="11" fill="#b07650"/>
  <path d="M19 25c1-8 7-12 13-12s12 4 13 12c-3-3-8-4-13-4s-10 1-13 4z" fill="#2a3441"/>
  <rect x="19" y="21" width="26" height="4" rx="2" fill="#5c7a3a"/>
  <circle cx="32" cy="22.5" r="1.6" fill="#e6c77a"/>
</svg>`;

let current: HTMLElement | null = null;
let hideTimer: ReturnType<typeof setTimeout> | null = null;

/** Shows an advisor line. `key` is an i18n key under `advisor.`; vars interpolate. */
export function advise(key: string, vars?: Record<string, unknown>, ms = 6500): void {
  const text = t(`advisor.${key}`, vars);
  current?.remove();
  if (hideTimer) clearTimeout(hideTimer);
  const el = h('div', { class: 'advisor panel tight', role: 'status', 'aria-live': 'polite' },
    svg(PORTRAIT),
    h('div', { class: 'col', style: { gap: '0.15rem' } },
      h('span', { class: 'title sm' }, t('advisor.name')),
      h('span', {}, text)),
    h('button', { class: 'btn ghost icon', 'aria-label': t('common.close'), on: { click: () => el.remove() } }, '×'));
  document.getElementById('overlay')!.append(el);
  current = el;
  hideTimer = setTimeout(() => el.remove(), ms);
  speak(text);
}

export function speak(text: string, voiceLang = VOICE_LANG[lang()]): void {
  const s = store.state.settings;
  if (!s.voice || typeof speechSynthesis === 'undefined') return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = voiceLang;
  const pitch = [0.8, 1, 1.2, 0.9][store.state.avatar.voice] ?? 1;
  u.pitch = pitch;
  u.rate = 1;
  const v = speechSynthesis.getVoices().find((x) => x.lang.startsWith(voiceLang.slice(0, 2)));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

/** Speaks arbitrary text in a given BCP-47 language (audio quiz questions). Returns false if unsupported. */
export function sayInLanguage(text: string, bcp47: string): boolean {
  if (typeof speechSynthesis === 'undefined') return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = bcp47;
  const v = speechSynthesis.getVoices().find((x) => x.lang.replace('_', '-').startsWith(bcp47.slice(0, 2)));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
  return true;
}
