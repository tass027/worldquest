/**
 * World map screen (mockup 2): the real 3D globe (or the 2D fallback), HTML pins showing each
 * country's signature mini-game, a hover card (name, flag, difficulty, enemy forces, local time),
 * and a side panel for the selected country with its three tests and the attack button.
 */
import { fmt, pick, t } from '../../core/i18n';
import { go } from '../../core/router';
import { store } from '../../core/store';
import { audio } from '../../core/audio';
import { use2dMap } from '../../core/quality';
import { fetchWeather } from '../../core/weather';
import { COUNTRIES, COUNTRY_BY_ID, REGIONS, getCountry, localTime, type Country } from '../../data/countries';
import { enemyPower, enemyTip } from '../../game/armory';
import { nextTest, stateOf, TEST_ORDER, type CountryState } from '../../game/progression';
import { engine } from '../../scenes/engine';
import { GlobeView } from '../../scenes/globe/globe';
import { Map2D } from '../../scenes/map2d';
import type { GeoCountry } from '../../scenes/globe/geo';
import { flagSvg } from '../flags';
import { assetUrl } from '../ds/assets';
import { MINIGAME_ICON } from '../minigame-icons';
import { bar, button, h, icon, svg, modal } from '../dom';
import { hud } from '../hud';
import { advise } from '../advisor';

function states(): Record<string, CountryState> {
  return Object.fromEntries(COUNTRIES.map((c) => [c.id, stateOf(store.state.progress, c.id)]));
}

const STATE_ICON: Record<CountryState, keyof typeof import('../dom').ICONS> = { locked: 'lock', available: 'target', conquered: 'check' };

export function stateBadge(st: CountryState): HTMLElement {
  return h('span', { class: `badge ${st}` }, icon(STATE_ICON[st]), t(`state.${st}`));
}

export function worldScreen(root: HTMLElement, params: { focus?: string }): () => void {
  const flat = use2dMap() || !engine.ok;
  const top = hud({ title: t('world.title'), back: '/home', subtitle: t(flat ? 'world.subtitle2d' : 'world.subtitle') });
  const pinLayer = h('div', { class: 'pin-layer', 'aria-label': t('world.pins') });
  const hoverCard = h('div', { class: 'hover-card panel tight hidden', role: 'tooltip' });
  const side = h('aside', { class: 'world-side wm-parch hidden', 'aria-live': 'polite' });
  const parch = assetUrl('ui/panels/parchment');
  if (parch) side.style.setProperty('--parchment-img', `url("${parch}")`);
  // Region tabs (spec region names), each jumps to that region's first playable country.
  const tabs = h('nav', { class: 'wm-tabs', role: 'tablist', 'aria-label': t('campaign.title') });
  const legend = h('div', { class: 'legend panel tight row wrap' },
    stateBadge('conquered'), stateBadge('available'), stateBadge('locked'),
    h('span', { class: 'muted hide-sm' }, t(flat ? 'world.help2d' : 'world.help')));
  const toggle = button([icon(flat ? 'globe' : 'map'), h('span', { class: 'hide-sm' }, t(flat ? 'world.view3d' : 'world.view2d'))], () => {
    store.update((s) => { s.settings.map2d = !flat; });
    go('/world');
  }, 'ghost', { 'aria-label': t(flat ? 'world.view3d' : 'world.view2d') });
  top.el.querySelector('.spacer')!.after(toggle);

  const screen = h('section', { class: 'screen world passthrough' }, top.el, tabs, pinLayer, hoverCard, side, legend);
  root.append(screen);

  let selected: string | null = null;
  let globe: GlobeView | null = null;
  let map: Map2D | null = null;

  const onHover = (g: GeoCountry | null, x: number, y: number) => {
    if (!g) { hoverCard.classList.add('hidden'); return; }
    const c = COUNTRY_BY_ID[g.id];
    hoverCard.replaceChildren(...hoverContent(g, c));
    hoverCard.classList.remove('hidden');
    const w = hoverCard.offsetWidth || 220;
    hoverCard.style.left = `${Math.min(window.innerWidth - w - 12, x + 16)}px`;
    hoverCard.style.top = `${Math.min(window.innerHeight - 160, y + 12)}px`;
  };
  const onSelect = (g: GeoCountry) => {
    const c = COUNTRY_BY_ID[g.id];
    if (c) select(c.id);
  };

  if (flat) {
    engine.hide();
    map = new Map2D(onSelect, onHover);
    screen.prepend(map.canvas);
    map.setStates(states());
  } else {
    globe = new GlobeView(engine.renderer.domElement, { onHover, onSelect });
    engine.show(globe);
    globe.setStates(states());
  }

  // Pins
  const pins = new Map<string, HTMLButtonElement>();
  const buildPins = () => {
    pinLayer.replaceChildren();
    pins.clear();
    for (const c of COUNTRIES) {
      const st = stateOf(store.state.progress, c.id);
      const glyph = st === 'locked' ? svg(ICON_LOCK) : st === 'conquered' ? svg(flagSvg(c.id, 22)) : svg(MINIGAME_ICON[c.minigame]);
      const pin = h('button', {
        class: `pin ${st}`, type: 'button', 'aria-label': `${pick(c.name)} — ${t(`state.${st}`)}`,
        style: { '--accent': c.accent[0] },
        on: { click: () => { audio.play('click'); select(c.id); }, mouseenter: () => audio.play('hover') },
      }, h('span', { class: 'pin-head' }, glyph), h('span', { class: 'pin-label' }, pick(c.name)));
      pins.set(c.id, pin);
      pinLayer.append(pin);
    }
  };
  buildPins();

  let raf = 0;
  const placePins = () => {
    const w = window.innerWidth, hgt = window.innerHeight;
    for (const c of COUNTRIES) {
      const pin = pins.get(c.id)!;
      const p = globe ? globe.project(c.lat, c.lon, w, hgt) : map!.project(c.lat, c.lon);
      pin.style.transform = `translate(${p.x}px, ${p.y}px)`;
      pin.classList.toggle('behind', !p.visible);
      pin.classList.toggle('selected', c.id === selected);
    }
    raf = requestAnimationFrame(placePins);
  };
  raf = requestAnimationFrame(placePins);

  function renderTabs(): void {
    const cur = selected ? COUNTRY_BY_ID[selected]?.region : undefined;
    tabs.replaceChildren(...REGIONS.map((r) => {
      const got = r.countries.filter((id) => stateOf(store.state.progress, id) === 'conquered').length;
      const target = r.countries.find((id) => stateOf(store.state.progress, id) === 'available') ?? r.countries[0];
      return button([h('span', {}, t(`region.${r.id}`)), h('small', {}, `${got}/${r.countries.length}`)], () => { audio.play('click'); select(target); },
        `wm-tab ${r.id === cur ? 'active' : ''}`, { role: 'tab', 'aria-selected': String(r.id === cur) });
    }));
  }
  renderTabs();

  function select(id: string): void {
    selected = id;
    const c = getCountry(id);
    globe?.focusCountry(id);
    map?.focus(c.lat, c.lon, 3);
    renderSide(c);
    renderTabs();
    const st = stateOf(store.state.progress, id);
    if (st === 'available') advise('select_available', { country: pick(c.name) });
    else if (st === 'locked') advise('select_locked', { country: pick(c.name) });
  }

  function renderSide(c: Country): void {
    const st = stateOf(store.state.progress, c.id);
    const cp = store.state.progress[c.id];
    const ep = enemyPower(c);
    const max = Math.max(ep.land, ep.air, ep.sea, 1);
    const tip = enemyTip(c);
    const weatherEl = h('span', { class: 'muted' });
    void fetchWeather(c.id, c.lat, c.lon).then((wx) => {
      if (wx) weatherEl.textContent = t('world.weather', { temp: wx.tempC, sky: t(`weather.${wx.kind}`) });
    });
    const tests = TEST_ORDER.map((test) => {
      const done = cp.tests[test];
      const label = test === 'minigame' ? t('world.test_minigame', { game: t(`minigame.${c.minigame}.name`) }) : t(`world.test_${test}`);
      return h('li', { class: `test ${done ? 'done' : ''}` }, icon(done ? 'check' : test === 'battle' ? 'sword' : test === 'quiz' ? 'book' : 'dice'), h('span', {}, label));
    });
    const next = nextTest(cp);
    const action = st === 'available'
      ? button(next === 'battle' ? t('world.attack', { country: pick(c.name).toUpperCase() }) : t(`world.continue_${next}`), () => go(`/country/${c.id}`), 'primary block lg')
      : st === 'conquered'
        ? button(t('world.view_card'), () => go(`/collection/${c.id}`), 'block')
        : h('p', { class: 'muted locked-note' }, icon('lock'), t('world.locked_hint', { country: c.requires.map((r) => pick(getCountry(r).name)).join(' / ') }));

    side.replaceChildren(...([
      h('button', { class: 'btn ghost icon side-close', 'aria-label': t('common.close'), on: { click: () => { side.classList.add('hidden'); selected = null; renderTabs(); } } }, '×'),
      h('div', { class: 'wm-head' }, h('span', { class: 'wm-flag' }, svg(flagSvg(c.id, 64))),
        h('h2', { class: 'wm-name' }, pick(c.name)),
        h('span', { class: 'wm-meta' }, t('world.meta', { level: c.level, region: t(`region.${c.region}`), time: localTime(c) }))),
      h('div', { class: 'row wrap' }, stateBadge(st), c.boss ? h('span', { class: 'badge enemy' }, icon('star'), t('world.boss')) : null, weatherEl),
      h('ul', { class: 'tests' }, ...tests),
      h('div', { class: 'col forces' },
        h('h3', { class: 'title sm' }, t('world.enemy_forces')),
        ...(['sea', 'land', 'air'] as const).map((k) => h('div', { class: 'force-row' }, h('span', {}, t(`force.${k}`)), bar(ep[k] / max, 'enemy'), h('span', { class: 'num' }, fmt(ep[k])))),
        h('p', { class: 'muted tip' }, t('world.tip', { strong: t(`force.${forceOf(tip.strong)}`), weak: t(`force.${forceOf(tip.weak)}`) }))),
      cp.failures >= 3 && st === 'available' ? h('p', { class: 'help-note' }, t('world.help_offer')) : null,
      action,
      st !== 'locked' ? button(t('world.sheet'), () => go(`/sheet/${c.id}?view=1`), 'ghost block') : null,
    ] as (Node | null)[]).filter((x): x is Node => !!x));
    side.classList.remove('hidden');
  }

  function hoverContent(g: GeoCountry, c?: Country): Node[] {
    if (!c) return [h('strong', {}, g.name)];
    const st = stateOf(store.state.progress, c.id);
    return [
      h('div', { class: 'row' }, svg(flagSvg(c.id, 28)), h('strong', {}, pick(c.name))),
      h('div', { class: 'row wrap' }, stateBadge(st), h('span', { class: 'muted' }, t('world.level', { level: c.level }))),
      h('span', { class: 'muted' }, t('world.hover_forces', { power: fmt(enemyPower(c).total), time: localTime(c) })),
      h('span', { class: 'muted' }, t('world.hover_game', { game: t(`minigame.${c.minigame}.name`) })),
    ];
  }

  // First visit: tutorial; then fly to the focused or current country.
  const current = params.focus ?? COUNTRIES.find((c) => stateOf(store.state.progress, c.id) === 'available')?.id ?? 'TUN';
  const c0 = getCountry(current);
  if (globe) globe.intro(c0.lat, c0.lon); else map!.focus(c0.lat, c0.lon, 2.2);
  setTimeout(() => select(current), globe ? 3800 : 300);
  if (!store.state.tutorialDone) setTimeout(tutorial, 600);

  const unsub = store.subscribe(() => { globe?.setStates(states()); map?.setStates(states()); });
  audio.playMusic('menu');

  return () => {
    cancelAnimationFrame(raf);
    unsub();
    top.dispose();
    map?.dispose();
  };
}

const ICON_LOCK = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

/** Three-step tutorial shown on the first visit to the map (spec §4.12). */
function tutorial(): void {
  let step = 0;
  const body = h('div', { class: 'col tutorial' });
  const render = () => {
    body.replaceChildren(
      h('p', { class: 'title sm' }, t('tutorial.step', { n: step + 1, total: 4 })),
      h('h2', { class: 'title lg' }, t(`tutorial.title${step}`)),
      h('p', {}, t(`tutorial.body${step}`)),
      h('div', { class: 'row' }, h('div', { class: 'grow' }),
        button(t('tutorial.skip'), finish, 'ghost'),
        button(step < 3 ? t('common.next') : t('tutorial.start'), () => { if (step < 3) { step++; render(); } else finish(); }, 'primary')));
  };
  const finish = () => { close(); store.update((s) => { s.tutorialDone = true; }); };
  render();
  const close = modal(body, undefined, false);
}

/** The tip names the same force rows as the bars above it (Sea / Land / Air), not unit types. */
function forceOf(unit: string): 'sea' | 'land' | 'air' {
  return unit === 'navy' ? 'sea' : unit === 'air' ? 'air' : 'land';
}
