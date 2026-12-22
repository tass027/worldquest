/**
 * WorldQuest design-system components (premium look: navy glass, antique gold, Cinzel titles).
 * Every component returns plain DOM built with `h()`; text always arrives already translated.
 * Visual rules live in styles/ds.css under the `ds-` prefix. Components that change over time return
 * `{ el, update… }` handles instead of re-rendering.
 */
import { h, button, svg } from '../dom';
import { langSwitch } from '../lang-switch';
import { audio } from '../../core/audio';
import { t, fmt, isRtl } from '../../core/i18n';
import { store } from '../../core/store';
import { cornerSvg, dividerSvg, iconSvg, shieldSvg, vsSvg, logoMarkSvg, type IconName } from './ornaments';
import { assetOr, assetUrl } from './assets';
import { unitDataUrl } from './sprites';
import { countUp } from './motion';
import type { WfSide, WfUnit } from '../../game/warfront/types';

type Kids = (Node | string | null | undefined | false)[];

/** Painted drop-in (`assets/<key>.png`) wrapped in an SVG so callers keep one element type. */
function paintedSvg(key: string, viewBox: string, fallback: string): string {
  const url = assetUrl(key);
  if (!url) return fallback;
  const [, , w, hgt] = viewBox.split(' ');
  return `<svg viewBox="${viewBox}" aria-hidden="true"><image href="${encodeURI(url)}" width="${w}" height="${hgt}" preserveAspectRatio="xMidYMid meet"/></svg>`;
}

export function dsIcon(name: IconName, cls = ''): SVGSVGElement {
  return svg(paintedSvg(`icons/${name}`, '0 0 24 24', iconSvg(name)), `ds-icon ${cls}`.trim());
}

/** Gold-framed navy glass panel with filigree corners. */
export function ornateFrame(children: Kids, opts: { cls?: string; tag?: 'div' | 'section' | 'aside' | 'nav'; label?: string } = {}): HTMLElement {
  const corners = ['tl', 'tr', 'bl', 'br'].map((c) => svg(paintedSvg('ornaments/corner', '0 0 48 48', cornerSvg()), `ds-corner ${c}`));
  return h(opts.tag ?? 'div', { class: `ds-frame ${opts.cls ?? ''}`.trim(), 'aria-label': opts.label }, ...corners, ...children);
}

/** Title plaque: Cinzel small caps on a gold-edged banner with a divider ornament. */
export function titlePlaque(text: string, opts: { level?: 1 | 2 | 3; cls?: string; align?: 'center' | 'start' } = {}): HTMLElement {
  const tag = (`h${opts.level ?? 2}`) as 'h1' | 'h2' | 'h3';
  return h('div', { class: `ds-plaque ${opts.align === 'start' ? 'start' : ''} ${opts.cls ?? ''}`.trim() },
    h(tag, { class: 'ds-plaque-title' }, text),
    svg(paintedSvg('ornaments/divider', '0 0 160 12', dividerSvg()), 'ds-divider'));
}

/** Primary gold button with glow, hover/press states and click sound (via `button`). */
export function goldButton(label: string, onClick: () => void, opts: { icon?: IconName; size?: 'md' | 'lg'; chevron?: boolean; cls?: string; disabled?: boolean } = {}): HTMLButtonElement {
  const b = button([
    opts.icon ? dsIcon(opts.icon, 'ds-gb-icon') : null,
    h('span', { class: 'ds-gb-label' }, label),
    opts.chevron ? dsIcon('chevron', 'ds-gb-chev') : null,
  ].filter(Boolean) as Node[], onClick, `ds-gold ${opts.size ?? 'md'} ${opts.cls ?? ''}`.trim());
  if (opts.disabled) b.disabled = true;
  return b;
}

/** Square icon-only button with an accessible label and tooltip. */
export function iconButton(name: IconName, label: string, onClick: () => void, cls = ''): HTMLButtonElement {
  const b = button(dsIcon(name), onClick, `ds-iconbtn ${cls}`.trim(), { 'aria-label': label });
  tooltip(b, label);
  return b;
}

/** Accessible tooltip on hover and keyboard focus. */
export function tooltip(target: HTMLElement, text: string): void {
  const id = `tt${Math.random().toString(36).slice(2, 8)}`;
  const tip = h('span', { class: 'ds-tooltip', role: 'tooltip', id }, text);
  target.classList.add('ds-has-tip');
  target.setAttribute('aria-describedby', id);
  target.append(tip);
}

/** Empire shield emblem. */
export function shieldEmblem(side: WfSide, cls = ''): HTMLElement {
  return h('span', { class: `ds-shield ${side} ${cls}`.trim(), role: 'img', 'aria-label': t(`ds.empire.${side}`) }, svg(shieldSvg(side)));
}

export function vsMedallion(cls = ''): HTMLElement {
  return h('span', { class: `ds-vs ${cls}`.trim(), role: 'img', 'aria-label': t('ds.vs') }, svg(vsSvg()));
}

export function logo(): HTMLElement {
  return h('div', { class: 'ds-logo' },
    svg(logoMarkSvg(), 'ds-logo-mark'),
    h('div', { class: 'ds-logo-text' },
      h('span', { class: 'ds-logo-name' }, t('ds.title')),
      h('span', { class: 'ds-logo-tag' }, t('ds.tagline'))));
}

/** Unit portrait: drop-in art `units/<type>/portrait` or the procedural sprite. */
export function unitPortrait(type: WfUnit, side: WfSide = 'player', cls = ''): Element {
  return assetOr(`units/${type}/portrait`, () => h('img', { src: unitDataUrl(type, side), alt: '', draggable: 'false' }), `ds-unit-portrait ${cls}`.trim());
}

/** Unit card (battle bar) or row (army list): portrait, count, attack icon, selected glow. */
export function unitCard(o: { type: WfUnit; count: number; label: string; side?: WfSide; selected?: boolean; layout?: 'card' | 'row'; onClick?: () => void; extra?: Node }): HTMLElement & { setCount: (n: number) => void } {
  const count = h('b', { class: 'ds-uc-count' }, fmt(o.count));
  const inner = [
    h('div', { class: 'ds-uc-portrait' }, unitPortrait(o.type, o.side ?? 'player')),
    h('div', { class: 'ds-uc-info' },
      h('span', { class: 'ds-uc-name' }, o.label),
      h('span', { class: 'ds-uc-num' }, dsIcon(o.layout === 'row' ? 'people' : 'sword'), count)),
    o.extra ?? null,
  ];
  const el = (o.onClick
    ? h('button', { type: 'button', class: `ds-uc ${o.layout ?? 'card'} ${o.selected ? 'selected' : ''}`, 'aria-pressed': o.selected ? 'true' : 'false', on: { click: () => { audio.play('click'); o.onClick?.(); }, mouseenter: () => audio.play('hover') } }, ...inner)
    : h('div', { class: `ds-uc ${o.layout ?? 'card'} ${o.selected ? 'selected' : ''}` }, ...inner)) as unknown as HTMLElement & { setCount: (n: number) => void };
  let shown = o.count;
  el.setCount = (n: number) => { countUp(count, shown, n, 450); shown = n; };
  return el;
}

/** Health / morale bar with optional label and numeric value; `update` animates. */
export function statBar(o: { kind: 'player' | 'enemy' | 'morale'; value: number; label?: string; valueText?: string; cls?: string }): { el: HTMLElement; update: (v: number, text?: string) => void } {
  const fill = h('i', { class: 'ds-bar-fill' });
  const ghost = h('i', { class: 'ds-bar-ghost' });
  const txt = h('span', { class: 'ds-bar-text' }, o.valueText ?? '');
  const el = h('div', { class: `ds-bar ${o.kind} ${o.cls ?? ''}`.trim(), role: 'progressbar', 'aria-label': o.label ?? '', 'aria-valuemin': 0, 'aria-valuemax': 100 }, ghost, fill, txt);
  const update = (raw: number, text?: string) => {
    const v = Math.max(0, Math.min(1, raw));
    const pct = `${(v * 100).toFixed(1)}%`;
    fill.style.setProperty('--v', pct);
    // The ghost trails behind so damage reads clearly.
    setTimeout(() => ghost.style.setProperty('--v', pct), 380);
    el.setAttribute('aria-valuenow', String(Math.round(v * 100)));
    if (text !== undefined) txt.textContent = text;
  };
  update(o.value, o.valueText);
  return { el, update };
}

/** Level = rank-independent progression shown on the resource bar (1 + one level per 120 XP, curved). */
export function levelOf(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(Math.max(0, xp) / 30)) + 1);
}

/** Gold, gems, level with star; optional settings/back buttons. Live-updates with count-ups. */
export function resourceBar(o: { onSettings?: () => void; onBack?: () => void } = {}): { el: HTMLElement; destroy: () => void } {
  const s = store.state;
  const gold = h('b', {}, fmt(s.gold));
  const gems = h('b', {}, fmt(s.gems));
  const lvl = h('b', {}, t('ds.level', { n: levelOf(s.xp) }));
  const chip = (icon: IconName, val: HTMLElement, label: string, cls: string) =>
    h('div', { class: `ds-res ${cls}`, 'aria-label': label, role: 'group' }, dsIcon(icon), val);
  const el = h('div', { class: 'ds-resbar' },
    chip('coin', gold, t('ds.gold'), 'gold'),
    chip('gem', gems, t('ds.gems'), 'gems'),
    chip('star', lvl, t('ds.level_label'), 'level'),
    langSwitch('ds'),
    o.onSettings ? iconButton('gear', t('ds.nav.settings'), o.onSettings) : null,
    o.onBack ? iconButton('back', t('common.back'), o.onBack, 'flip-rtl') : null);
  let pg = s.gold;
  let pm = s.gems;
  const unsub = store.subscribe((st) => {
    if (st.gold !== pg) { countUp(gold, pg, st.gold); pg = st.gold; }
    if (st.gems !== pm) { countUp(gems, pm, st.gems); pm = st.gems; }
    lvl.textContent = t('ds.level', { n: levelOf(st.xp) });
  });
  return { el, destroy: unsub };
}

/** Horizontal carousel with arrows (mirrored in RTL), keyboard support and a selected item. */
export function carousel<T extends { id: string }>(o: {
  items: T[]; selected: string; perPage?: number; label: string;
  render: (item: T, selected: boolean) => HTMLElement; onSelect: (item: T) => void; cls?: string;
}): HTMLElement {
  const per = o.perPage ?? 3;
  let selected = o.selected;
  let start = Math.max(0, Math.min(o.items.findIndex((i) => i.id === selected) - 1, o.items.length - per));
  const track = h('div', { class: 'ds-car-track', role: 'listbox', 'aria-label': o.label });
  const prev = button(dsIcon('chevron'), () => move(-1), 'ds-car-arrow prev', { 'aria-label': t('ds.prev') });
  const next = button(dsIcon('chevron'), () => move(1), 'ds-car-arrow next', { 'aria-label': t('ds.next') });
  const draw = () => {
    track.replaceChildren(...o.items.slice(start, start + per).map((it) => {
      const el = o.render(it, it.id === selected);
      el.setAttribute('role', 'option');
      el.setAttribute('aria-selected', String(it.id === selected));
      el.addEventListener('click', () => { selected = it.id; audio.play('click'); o.onSelect(it); draw(); });
      return el;
    }));
    prev.disabled = start === 0;
    next.disabled = start + per >= o.items.length;
  };
  const move = (d: number) => { start = Math.max(0, Math.min(o.items.length - per, start + d * per)); audio.play('whoosh'); draw(); };
  const el = h('div', { class: `ds-carousel ${o.cls ?? ''}`.trim() }, prev, track, next);
  el.addEventListener('keydown', (e) => {
    const k = (e as KeyboardEvent).key;
    const fwd = isRtl() ? 'ArrowLeft' : 'ArrowRight';
    const back = isRtl() ? 'ArrowRight' : 'ArrowLeft';
    if (k !== fwd && k !== back) return;
    const i = o.items.findIndex((x) => x.id === selected);
    const ni = Math.max(0, Math.min(o.items.length - 1, i + (k === fwd ? 1 : -1)));
    selected = o.items[ni].id;
    if (ni < start) start = ni;
    if (ni >= start + per) start = ni - per + 1;
    o.onSelect(o.items[ni]);
    draw();
    (track.children[ni - start] as HTMLElement | undefined)?.focus();
  });
  draw();
  return el;
}

/** Portrait card with a glowing selected state and optional lock. */
export function portraitCard(o: { image: Element; label: string; selected?: boolean; locked?: boolean; onClick?: () => void; cls?: string }): HTMLButtonElement {
  return h('button', {
    type: 'button', class: `ds-portrait ${o.selected ? 'selected' : ''} ${o.locked ? 'locked' : ''} ${o.cls ?? ''}`.trim(),
    'aria-pressed': o.selected ? 'true' : 'false', 'aria-label': o.label, disabled: o.locked ? true : undefined,
    on: { click: () => { audio.play('click'); o.onClick?.(); }, mouseenter: () => audio.play('hover') },
  }, o.image, o.locked ? h('span', { class: 'ds-portrait-lock' }, dsIcon('lock')) : null);
}

/** Objectives panel with animated check marks. */
export function objectivesPanel(items: { id: string; label: string; done: boolean }[]): { el: HTMLElement; update: (id: string, done: boolean, label?: string) => void } {
  const rows = new Map<string, HTMLElement>();
  const list = h('ul', { class: 'ds-obj-list' }, ...items.map((i) => {
    const li = h('li', { class: i.done ? 'done' : '' }, h('span', { class: 'ds-obj-box' }, dsIcon('check')), h('span', { class: 'ds-obj-label' }, i.label));
    rows.set(i.id, li);
    return li;
  }));
  const el = ornateFrame([h('h3', { class: 'ds-obj-title' }, dsIcon('check'), t('ds.objectives')), list], { cls: 'ds-objectives slim', tag: 'aside' });
  return {
    el,
    update: (id, done, label) => {
      const li = rows.get(id);
      if (!li) return;
      if (done && !li.classList.contains('done')) audio.play('success');
      li.classList.toggle('done', done);
      if (label) (li.querySelector('.ds-obj-label') as HTMLElement).textContent = label;
    },
  };
}

/** Minimap: parchment-tinted terrain with blue and red markers; `draw` takes 0..1 coordinates. */
export function minimap(label: string): { el: HTMLElement; draw: (blue: [number, number][], red: [number, number][]) => void } {
  const c = h('canvas', { class: 'ds-minimap-canvas', width: 220, height: 160, role: 'img', 'aria-label': label });
  const el = ornateFrame([c, h('span', { class: 'ds-minimap-n' }, 'N')], { cls: 'ds-minimap slim' });
  const ctx = c.getContext('2d');
  const terrain = (g: CanvasRenderingContext2D) => {
    const grd = g.createLinearGradient(0, 0, 220, 160);
    grd.addColorStop(0, '#5c6b3e'); grd.addColorStop(0.5, '#7d7a4c'); grd.addColorStop(1, '#4e5a34');
    g.fillStyle = grd; g.fillRect(0, 0, 220, 160);
    g.strokeStyle = 'rgba(240,220,170,.25)'; g.lineWidth = 1;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(0, 20 + i * 26); g.bezierCurveTo(60, 10 + i * 28, 150, 40 + i * 22, 220, 18 + i * 27); g.stroke(); }
    g.fillStyle = 'rgba(90,150,200,.55)'; g.beginPath(); g.ellipse(30, 140, 50, 22, 0.2, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(230,200,120,.7)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(110, 0); g.lineTo(110, 160); g.stroke(); g.setLineDash([]);
  };
  const draw = (blue: [number, number][], red: [number, number][]) => {
    if (!ctx) return;
    terrain(ctx);
    const dot = (x: number, y: number, col: string) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x * 220, y * 160, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.stroke(); };
    for (const [x, y] of blue) dot(x, y, '#4d93ff');
    for (const [x, y] of red) dot(x, y, '#ff4a4a');
  };
  draw([], []);
  return { el, draw };
}

/** Navigation chip used in top bars. */
export function navItem(icon: IconName, label: string, onClick: () => void, active = false): HTMLButtonElement {
  return button([dsIcon(icon), h('span', {}, label)], onClick, `ds-nav-item ${active ? 'active' : ''}`.trim(), { 'aria-current': active ? 'page' : undefined });
}
