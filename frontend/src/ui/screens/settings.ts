/**
 * Settings (spec §4.10, §6): graphics quality with automatic detection, map mode, audio, voice,
 * accessibility (text size, contrast, colour-blind palette, reduced motion, subtitles), language
 * and save management. Every control writes through the store, so changes apply and persist at once.
 */
import { LANGS, lang, setLanguage, t, type Lang } from '../../core/i18n';
import { refresh } from '../../core/router';
import { store, type QualitySetting, type Settings } from '../../core/store';
import { deviceInfo, detectTier } from '../../core/quality';
import { audio } from '../../core/audio';
import { engine } from '../../scenes/engine';
import { button, h, modal, toast } from '../dom';
import { hud } from '../hud';

const LANG_NAME: Record<Lang, string> = { en: 'English', fr: 'Français', it: 'Italiano', ar: 'العربية' };

type Key = keyof Settings;

/** A labelled row with a hint line underneath. */
function row(label: string, hint: string | null, control: HTMLElement): HTMLElement {
  const id = `set-${Math.random().toString(36).slice(2, 8)}`;
  control.setAttribute('aria-labelledby', id);
  return h('div', { class: 'set-row' },
    h('div', { class: 'col set-label' }, h('span', { id }, label), hint ? h('small', { class: 'muted' }, hint) : null),
    control);
}

/** Segmented control: one button per option, the selected one highlighted. */
function segmented<T extends string | boolean | null>(options: [T, string][], current: T, onPick: (v: T) => void): HTMLElement {
  const group = h('div', { class: 'segmented', role: 'radiogroup' });
  const render = (sel: T) => group.replaceChildren(...options.map(([v, label]) =>
    button(label, () => { onPick(v); render(v); audio.play('click'); }, v === sel ? 'selected' : '', { role: 'radio', 'aria-checked': String(v === sel) })));
  render(current);
  return group;
}

function toggle(key: Key): HTMLElement {
  const input = h('input', { type: 'checkbox', class: 'switch' }) as HTMLInputElement;
  input.checked = !!store.state.settings[key];
  input.addEventListener('change', () => { set(key, input.checked as never); audio.play('click'); });
  return input;
}

function slider(key: Key, min: number, max: number, step: number, format: (v: number) => string): HTMLElement {
  const out = h('output', { class: 'num' }, format(store.state.settings[key] as number));
  const input = h('input', { type: 'range', min: String(min), max: String(max), step: String(step) }) as HTMLInputElement;
  input.value = String(store.state.settings[key]);
  input.addEventListener('input', () => { const v = Number(input.value); set(key, v as never); out.textContent = format(v); });
  return h('div', { class: 'row slider' }, input, out);
}

function set<K extends Key>(key: K, value: Settings[K]): void {
  store.update((s) => { s.settings[key] = value; });
}

export default function settingsScreen(root: HTMLElement): () => void {
  engine.hide();
  const top = hud({ title: t('settings.title'), back: '/home' });
  const s = store.state.settings;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const detected = detectTier(deviceInfo());

  const quality = segmented<QualitySetting>([
    ['auto', t('settings.auto_detected', { tier: t(`settings.q_${detected}`) })],
    ['low', t('settings.q_low')], ['medium', t('settings.q_medium')], ['high', t('settings.q_high')],
  ], s.quality, (v) => { set('quality', v); engine.applyQuality(); });

  const map = segmented<boolean | null>([[null, t('settings.auto')], [false, t('settings.map_3d')], [true, t('settings.map_2d')]], s.map2d, (v) => set('map2d', v));

  const langs = segmented<Lang>(LANGS.map((l) => [l, LANG_NAME[l]]), lang(), async (l) => { await setLanguage(l); refresh(); });

  const resetBtn = button(t('settings.reset'), () => {
    const close = modal(h('div', { class: 'col' },
      h('h2', { class: 'title md' }, t('settings.reset_title')),
      h('p', {}, t('settings.reset_body')),
      h('div', { class: 'row' }, h('div', { class: 'grow' }),
        button(t('common.cancel'), () => close()),
        button(t('settings.reset_confirm'), () => { store.reset(); close(); toast(t('settings.reset_done'), 'success'); refresh(); }, 'danger'))));
  }, 'danger');

  const exportBtn = button(t('settings.export'), () => {
    const blob = new Blob([JSON.stringify(store.state, null, 2)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: 'worldquest-save.json' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  const section = (title: string, ...rows: HTMLElement[]) => h('section', { class: 'panel set-section' }, h('h2', { class: 'title sm' }, title), ...rows);

  root.append(h('section', { class: 'screen settings' }, top.el, h('div', { class: 'scroll' }, h('div', { class: 'set-grid' },
    section(t('settings.graphics'),
      row(t('settings.quality'), t('settings.quality_hint'), quality),
      row(t('settings.map'), t('settings.map_hint'), map),
      row(t('settings.data_saver'), t('settings.data_saver_hint'), toggle('dataSaver'))),
    section(t('settings.audio'),
      row(t('settings.music'), null, slider('music', 0, 1, 0.05, pct)),
      row(t('settings.sfx'), null, slider('sfx', 0, 1, 0.05, pct)),
      row(t('settings.voice'), t('settings.voice_hint'), toggle('voice')),
      row(t('settings.subtitles'), null, toggle('subtitles'))),
    section(t('settings.accessibility'),
      row(t('settings.text_size'), null, slider('textScale', 0.85, 1.5, 0.05, pct)),
      row(t('settings.high_contrast'), null, toggle('highContrast')),
      row(t('settings.color_blind'), t('settings.color_blind_hint'), toggle('colorBlind')),
      row(t('settings.reduced_motion'), null, toggle('reducedMotion'))),
    section(t('settings.language'), row(t('settings.language'), t('settings.language_hint'), langs)),
    section(t('settings.data'),
      row(t('settings.export'), t('settings.export_hint'), exportBtn),
      row(t('settings.reset'), t('settings.reset_hint'), resetBtn))))));
  return () => top.dispose();
}
