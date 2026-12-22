/**
 * Country stage: the shared cinematic layout of the country screen, the quiz and the mini-games.
 * A painted backdrop for the country's biome, the country's host character on the left, a crimson
 * title plaque with the flag at the top, an objective ribbon, a central board slot, a right-hand
 * side panel slot and a footer (back button on the left, actions on the right). Every screen keeps
 * the same navigation: logo, resources, settings and home at the top, Back at the bottom.
 */
import { go } from '../../core/router';
import { store } from '../../core/store';
import type { Country } from '../../data/countries';
import { h, svg } from '../dom';
import { flagSvg } from '../flags';
import { mountBackdrop, themeForBiome } from './backdrop';

import { logo, resourceBar, ornateFrame } from './components';
import { heroFigure } from './hero';
import { embers } from './motion';

export interface CountryStageOpts {
  /** null for screens without a country (daily challenge, review): neutral backdrop, player's hero. */
  country: Country | null;
  title: string;
  subtitle?: string;
  objective?: string;
  back: string;
  /** Extra class on the root, e.g. `cs-quiz` or `cs-mg chkoba`. */
  cls?: string;
}

export interface CountryStage {
  el: HTMLElement;
  main: HTMLElement;
  side: HTMLElement;
  actions: HTMLElement;
  setSubtitle: (text: string) => void;
  setObjective: (text: string) => void;
  dispose: () => void;
}

/** The figure on the stage: always the player's chosen hero (user request). */
export function hostFigure(): HTMLElement {
  return h('div', { class: 'cs-host', 'aria-hidden': 'true' }, heroFigure(store.state.hero, { pose: 'idle' }));
}

/** Crimson plaque with the flag, a title and a smaller subtitle line. */
export function countryPlaque(country: Country | null, title: string, subtitle = ''): { el: HTMLElement; sub: HTMLElement } {
  const sub = h('span', { class: 'cs-plaque-sub' }, subtitle);
  const el = h('div', { class: 'cs-plaque' },
    country ? flagDisc(country.id) : null,
    h('div', { class: 'cs-plaque-text' }, h('h1', { class: 'cs-plaque-title' }, title), sub));
  return { el, sub };
}

/** The flag cropped into a gold-ringed disc. */
function flagDisc(id: string): SVGSVGElement {
  const el = svg(flagSvg(id, 60), 'cs-flag');
  el.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  el.removeAttribute('width');
  el.removeAttribute('height');
  return el;
}

export function countryStage(root: HTMLElement, o: CountryStageOpts): CountryStage {
  const c = o.country;
  const el = h('section', { class: `screen cs ${o.cls ?? ''}`.trim(), style: c ? { '--accent': c.accent[0] } : {} });
  root.append(el);
  const stopBd = mountBackdrop(el, { seed: `cs:${c?.id ?? 'any'}`, theme: c ? themeForBiome(c.biome) : 'temperate', ground: 'terrace', castle: true, parallax: true });
  const stopEmbers = embers(el, { count: 18, color: '255, 214, 140' });
  // One back button only (review 2): the arrow in the top bar goes to the screen's real parent.
  const res = resourceBar({ onSettings: () => go('/settings'), onBack: () => go(o.back) });
  const plaque = countryPlaque(c, o.title, o.subtitle);
  const ribbon = h('p', { class: `cs-ribbon ${o.objective ? '' : 'hidden'}`.trim() }, o.objective ?? '');
  const main = h('div', { class: 'cs-main' });
  const side = h('aside', { class: 'cs-side' });
  const actions = h('div', { class: 'cs-actions' });

  el.append(
    hostFigure(),
    h('div', { class: 'cs-layout' },
      h('header', { class: 'cs-top' }, logo(), h('div', { class: 'cs-head' }, plaque.el, ribbon), res.el),
      main, side,
      h('footer', { class: 'cs-foot' }, h('div', { class: 'spacer' }), actions)));
  return {
    el, main, side, actions,
    setSubtitle: (text) => { plaque.sub.textContent = text; },
    setObjective: (text) => { ribbon.textContent = text; ribbon.classList.toggle('hidden', !text); },
    dispose: () => { stopBd(); stopEmbers(); res.destroy(); },
  };
}

/** Small framed stat box for the side panel ("Your turn", "Time 01:45", "Score 60"). */
export function sideStat(label: string, value: Node | string, cls = ''): { el: HTMLElement; set: (v: string) => void; label: HTMLElement } {
  const v = h('b', { class: 'cs-stat-value' }, value);
  const l = h('span', { class: 'cs-stat-label' }, label);
  const el = ornateFrame([l, v], { cls: `cs-stat slim ${cls}`.trim() });
  return { el, label: l, set: (s) => { v.textContent = s; } };
}

/** mm:ss for side-panel clocks. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Hourglass glyph used beside timers. */
export function hourglass(cls = ''): SVGSVGElement {
  return svg(`<svg viewBox="0 0 24 32" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="hg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".5" stop-color="#c39a45"/><stop offset="1" stop-color="#7a5418"/></linearGradient></defs><rect x="2" y="1" width="20" height="3" rx="1" fill="url(#hg)"/><rect x="2" y="28" width="20" height="3" rx="1" fill="url(#hg)"/><path d="M5 4h14c0 6-5 9-5 12s5 6 5 12H5c0-6 5-9 5-12S5 10 5 4z" fill="rgba(255,240,200,.12)" stroke="url(#hg)" stroke-width="1.4"/><path d="M8 9h8c-1 3-4 4-4 6-0-2-3-3-4-6z" fill="#e9c46f"/><path d="M12 19l5 8H7z" fill="#e9c46f"/></svg>`, `cs-hourglass ${cls}`.trim());
}
