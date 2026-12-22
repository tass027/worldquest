/**
 * Painted top bar shared by the menu screens (spec 09, global kit): back button, crimson title plaque,
 * then the same resource bar as the painted screens (gold, gems, level, conquests, language, settings).
 * Updates live from the store.
 */
import { fmt, t } from '../core/i18n';
import { go } from '../core/router';
import { store } from '../core/store';
import { COUNTRIES } from '../data/countries';
import { conqueredCount } from '../game/progression';
import { h } from './dom';
import { dsIcon, logo, resourceBar } from './ds/components';

export interface HudOptions { title: string; back?: string; subtitle?: string; extra?: HTMLElement[] }

export function hud(opts: HudOptions): { el: HTMLElement; dispose: () => void } {
  const conq = h('b', {});
  const render = () => { conq.textContent = `${fmt(conqueredCount(store.state.progress))} / ${fmt(COUNTRIES.length)}`; };
  render();
  const unsub = store.subscribe(render);
  // Same top bar as the country screens (review 2): logo, title plaque, resources, settings, back.
  const res = resourceBar({ onSettings: () => go('/settings'), onBack: opts.back ? () => go(opts.back!) : undefined });
  // Conquest counter sits with the other resources, before the language picker.
  res.el.insertBefore(h('div', { class: 'ds-res conq hide-sm', role: 'group', 'aria-label': t('hud.conquered', { n: conqueredCount(store.state.progress), total: COUNTRIES.length }) }, dsIcon('globe'), conq),
    res.el.querySelector('.lang-pick, .lang-switch'));
  const el = h('header', { class: 'hud hud-painted' },
    logo(),
    h('div', { class: 'cs-plaque hud-plaque' }, h('div', { class: 'cs-plaque-text' },
      h('h1', { class: 'cs-plaque-title' }, opts.title),
      opts.subtitle ? h('span', { class: 'cs-plaque-sub' }, opts.subtitle) : null)),
    h('div', { class: 'spacer' }),
    ...(opts.extra ?? []),
    res.el);
  return { el, dispose: () => { unsub(); res.destroy(); } };
}
