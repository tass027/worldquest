/**
 * Compact language picker shown in every top bar (steel HUD and painted resource bar), so the
 * language can be changed from any screen, not only from Home or Settings.
 * Switching re-renders the current route; the choice is remembered by `setLanguage`.
 */
import { LANGS, lang, setLanguage, t, type Lang } from '../core/i18n';
import { refresh } from '../core/router';
import { h } from './dom';

/** Native names, so each option is readable whatever the current language is. */
export const LANG_NATIVE: Record<Lang, string> = { en: 'English', fr: 'Français', it: 'Italiano', ar: 'العربية' };
const LANG_SHORT: Record<Lang, string> = { en: 'EN', fr: 'FR', it: 'IT', ar: 'ع' };

/**
 * Styled language menu: a button plus a painted list of every language (the native <select> list
 * can't be styled on Windows and looked out of place). Keyboard: arrows move, Enter picks, Esc closes.
 * `face` builds the button content (code badge in top bars, globe + name on hero select).
 */
export function langMenu(cls: string, face: (l: Lang) => (Node | string)[]): HTMLElement {
  const btn = h('button', {
    type: 'button', class: 'lang-dd-btn', 'aria-haspopup': 'listbox', 'aria-expanded': 'false',
    'aria-label': t('settings.language'), title: t('settings.language'),
  }, ...face(lang()));
  const items = LANGS.map((l) => h('li', {
    role: 'option', lang: l, tabindex: '-1', 'aria-selected': String(l === lang()), class: l === lang() ? 'on' : undefined,
    on: { click: () => void pick(l), keydown: (e: Event) => onKey(e as KeyboardEvent, l) },
  }, h('b', { class: 'lang-dd-code', 'aria-hidden': 'true' }, LANG_SHORT[l]), h('span', {}, LANG_NATIVE[l])));
  const list = h('ul', { class: 'lang-dd-list', role: 'listbox', 'aria-label': t('settings.language') }, ...items);
  list.hidden = true;
  const wrap = h('div', { class: `lang-dd ${cls}`.trim() }, btn, list);

  const outside = (e: Event) => { if (!wrap.contains(e.target as Node)) close(false); };
  function open(): void {
    list.hidden = false; btn.setAttribute('aria-expanded', 'true'); wrap.classList.add('open');
    document.addEventListener('pointerdown', outside, true);
    (items[LANGS.indexOf(lang())] ?? items[0]).focus();
  }
  function close(focusBtn: boolean): void {
    list.hidden = true; btn.setAttribute('aria-expanded', 'false'); wrap.classList.remove('open');
    document.removeEventListener('pointerdown', outside, true);
    if (focusBtn) btn.focus();
  }
  async function pick(l: Lang): Promise<void> {
    close(true);
    if (l === lang()) return;
    await setLanguage(l);
    refresh();
  }
  function onKey(e: KeyboardEvent, l: Lang): void {
    const i = LANGS.indexOf(l);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void pick(l); }
    else if (e.key === 'Escape' || e.key === 'Tab') close(e.key === 'Escape');
  }
  btn.addEventListener('click', () => (list.hidden ? open() : close(true)));
  btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); open(); } });
  return wrap;
}

/** Compact picker for the top bars: language code badge that opens the menu. */
export function langSwitch(cls = ''): HTMLElement {
  return langMenu(`lang-pick ${cls}`.trim(), (l) => [h('span', { class: 'lang-pick-code', 'aria-hidden': 'true' }, LANG_SHORT[l])]);
}
