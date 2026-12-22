/**
 * Internationalisation (spec §4.11). Wraps i18next with the four bundled languages (en, fr, it, ar).
 * - Auto-detects from the browser on first visit, then remembers the choice in localStorage.
 * - Sets <html lang/dir> so CSS logical properties mirror the layout for Arabic (RTL).
 * - `t()` is the only way UI code produces user-facing text.
 */
import i18next from 'i18next';
import en from '../locales/en.json';
import it from '../locales/it.json';
import ar from '../locales/ar.json';
import fr from '../locales/fr.json';

export type Lang = 'en' | 'fr' | 'it' | 'ar';
export const LANGS: Lang[] = ['en', 'fr', 'it', 'ar'];
const STORAGE_KEY = 'wq.lang';
const listeners = new Set<(l: Lang) => void>();

/** Picks the stored language, else the first supported browser language, else English. */
export function detectLanguage(nav: { languages?: readonly string[]; language?: string } = navigator): Lang {
  const stored = safeStorageGet(STORAGE_KEY);
  if (stored && (LANGS as string[]).includes(stored)) return stored as Lang;
  const prefs = nav.languages?.length ? nav.languages : [nav.language ?? 'en'];
  for (const p of prefs) {
    const base = p.slice(0, 2).toLowerCase();
    if ((LANGS as string[]).includes(base)) return base as Lang;
  }
  return 'en';
}

export async function initI18n(lang: Lang = detectLanguage()): Promise<void> {
  await i18next.init({
    lng: lang,
    fallbackLng: 'en',
    resources: { en: { translation: en }, it: { translation: it }, ar: { translation: ar }, fr: { translation: fr } },
    interpolation: { escapeValue: false },
  });
  applyDocumentLang(lang);
}

export function t(key: string, vars?: Record<string, unknown>): string {
  return i18next.t(key, (vars ?? {}) as Record<string, unknown>) as string;
}

export function lang(): Lang {
  return (i18next.language as Lang) ?? 'en';
}

export function isRtl(l: Lang = lang()): boolean {
  return l === 'ar';
}

export async function setLanguage(l: Lang): Promise<void> {
  await i18next.changeLanguage(l);
  safeStorageSet(STORAGE_KEY, l);
  applyDocumentLang(l);
  listeners.forEach((fn) => fn(l));
}

export function onLanguageChange(fn: (l: Lang) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Picks the right string from a `{en,it,ar}` object coming from shared data. */
export function pick(text: Partial<Record<Lang, string>> | undefined): string {
  if (!text) return '';
  return text[lang()] ?? text.en ?? '';
}

/** Locale-aware number formatting (Arabic uses Arabic-Indic digits only if the user's locale does). */
export function fmt(n: number): string {
  return new Intl.NumberFormat(lang() === 'ar' ? 'ar-TN' : lang()).format(Math.round(n));
}

function applyDocumentLang(l: Lang): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = l;
  document.documentElement.dir = isRtl(l) ? 'rtl' : 'ltr';
}

function safeStorageGet(k: string): string | null {
  try { return localStorage.getItem(k); } catch { return null; }
}
function safeStorageSet(k: string, v: string): void {
  try { localStorage.setItem(k, v); } catch { /* private mode: ignore */ }
}
