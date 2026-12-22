/**
 * Cinematic home (spec 01, mockup "home" tile). A painted panorama, the player's painted hero on the
 * left (click = Hero select), the gold WorldQuest title, one clear "Continue" button that names the next
 * real step, three crimson shortcuts, three info cards (campaign, daily, next badge) and a round icon
 * dock for everything else. Routes are unchanged; Commander now opens the painted Hero select.
 */
import { LANGS, fmt, lang, pick, setLanguage, t, type Lang } from '../../core/i18n';
import { go, refresh } from '../../core/router';
import { store } from '../../core/store';
import { finaleOpen } from '../../game/story';
import { audio } from '../../core/audio';
import { engine } from '../../scenes/engine';
import { assetUrl } from '../ds/assets';
import { button, h, toast } from '../dom';
import { COUNTRIES } from '../../data/countries';
import { conqueredCount, nextTest, stateOf } from '../../game/progression';
import { MISSIONS } from '../../game/achievements';
import { dsIcon, goldButton, tooltip } from '../ds/components';
import { HEROES, defaultConfig, heroFigure } from '../ds/hero';
import { isUnlocked } from './heroes';
import { embers } from '../ds/motion';
import type { IconName } from '../ds/ornaments';

const LANG_LABEL: Record<Lang, string> = { en: 'EN', fr: 'FR', it: 'IT', ar: 'عربي' };

/** First available, unconquered country in campaign order and its next test. */
export function nextStep(): { country: (typeof COUNTRIES)[number]; test: NonNullable<ReturnType<typeof nextTest>> } | null {
  for (const c of COUNTRIES) {
    if (stateOf(store.state.progress, c.id) !== 'available') continue;
    const test = nextTest(store.state.progress[c.id]);
    if (test) return { country: c, test };
  }
  return null;
}

/** Name of a test for the "Next:" line. */
function testName(test: string, minigame: string): string {
  return test === 'battle' ? t('cs.battle') : test === 'quiz' ? t('cs.quiz') : t(`minigame.${minigame}.name`);
}

/** Time left until local midnight, as "h, m". */
function untilMidnight(now = new Date()): { h: number; m: number } {
  const end = new Date(now); end.setHours(24, 0, 0, 0);
  const mins = Math.max(0, Math.floor((end.getTime() - now.getTime()) / 60000));
  return { h: Math.floor(mins / 60), m: mins % 60 };
}

/**
 * The whole painted squad (user request): the player's hero in front, every other painted hero in two
 * fanned ranks behind. Every figure is a button: a free hero becomes the player's hero and moves to the
 * front; a locked one says how to unlock it; the front hero opens the full hero select.
 */
function squad(current: string | undefined): HTMLElement {
  const painted = HEROES.filter((d) => assetUrl(`heroes/${d.id}/body`));
  const lead = painted.find((d) => d.id === current) ?? painted[0];
  if (!lead) return button(heroFigure(store.state.hero, { pose: 'idle' }), () => go('/heroes'), 'hm-hero', { 'aria-label': t('menu.commander') });
  // Heroes the player can pick stand closest to the leader.
  const free = (id: string, unlock: string | null) => isUnlocked(unlock, id);
  const others = painted.filter((d) => d !== lead).sort((a, b) => Number(!free(a.id, a.unlock)) - Number(!free(b.id, b.unlock)));
  // Two ranks fanned behind the leader, kept clear of the screen edge (front rank first).
  const SLOTS = [
    { x: 39, depth: 1 }, { x: 61, depth: 1 }, { x: 28, depth: 1 }, { x: 72, depth: 1 }, { x: 17, depth: 1 }, { x: 83, depth: 1 },
    { x: 33, depth: 2 }, { x: 67, depth: 2 }, { x: 22, depth: 2 }, { x: 78, depth: 2 }, { x: 11, depth: 2 }, { x: 89, depth: 2 },
  ];
  const placed = others.map((d, i) => ({ d, ...SLOTS[i % SLOTS.length], depth: SLOTS[i % SLOTS.length].depth + Math.floor(i / SLOTS.length) }))
    .sort((a, b) => b.depth - a.depth || Math.abs(b.x - 50) - Math.abs(a.x - 50));
  const wrap = h('div', { class: 'hm-squad', role: 'group', 'aria-label': t('hs.choose') });
  for (const m of [...placed, { d: lead, x: 50, depth: 0 }]) {
    const isLead = m.depth === 0;
    const open = free(m.d.id, m.d.unlock);
    const name = t(`hs.hero.${m.d.id}`);
    const pickIt = () => {
      if (isLead) { go('/heroes'); return; }
      if (!open) { audio.play('error'); toast(`${name} · ${t('hs.unlock', { country: unlockCountry(m.d.unlock) })}`, 'info'); return; }
      store.update((st) => { st.hero = st.hero?.id === m.d.id ? st.hero : defaultConfig(m.d.id); st.heroChosen = true; });
      refresh();
    };
    wrap.append(button(h('img', { src: assetUrl(`heroes/${m.d.id}/body`), alt: '', draggable: 'false' }), pickIt,
      `hm-member d${m.depth}${isLead ? ' lead' : ''}${open ? '' : ' locked'}`,
      { style: `--x: ${m.x}%; --i: ${m.depth}`, 'aria-label': isLead ? t('menu.commander') : t('home.pick_hero', { name }), title: name }));
  }
  pixelHitTest(wrap);
  return wrap;
}

/**
 * The paintings overlap and are mostly transparent, so the mouse picks the front-most hero whose
 * painted pixel is under the pointer (not the box). Buttons stay focusable for the keyboard.
 */
function pixelHitTest(wrap: HTMLElement): void {
  const alpha = new WeakMap<HTMLImageElement, ImageData | null>();
  const opaqueAt = (img: HTMLImageElement, x: number, y: number): boolean => {
    if (!img.complete || !img.naturalWidth) return false;
    let data = alpha.get(img);
    if (data === undefined) {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 256;
      const g = c.getContext('2d', { willReadFrequently: true });
      try { g?.drawImage(img, 0, 0, c.width, c.height); data = g ? g.getImageData(0, 0, c.width, c.height) : null; } catch { data = null; }
      alpha.set(img, data);
    }
    if (!data) return true;
    const r = img.getBoundingClientRect();
    const px = Math.floor(((x - r.left) / r.width) * data.width);
    const py = Math.floor(((y - r.top) / r.height) * data.height);
    if (px < 0 || py < 0 || px >= data.width || py >= data.height) return false;
    return data.data[(py * data.width + px) * 4 + 3] > 60;
  };
  const hit = (e: PointerEvent | MouseEvent): HTMLButtonElement | null => {
    // Children are in paint order (back first), so test front to back.
    const members = [...wrap.querySelectorAll<HTMLButtonElement>('.hm-member')].reverse();
    return members.find((b) => { const img = b.querySelector('img'); return img ? opaqueAt(img, e.clientX, e.clientY) : false; }) ?? null;
  };
  let hovered: HTMLButtonElement | null = null;
  wrap.addEventListener('pointermove', (e) => {
    const b = hit(e);
    if (b === hovered) return;
    hovered?.classList.remove('hover');
    b?.classList.add('hover');
    hovered = b;
    wrap.style.cursor = b ? 'pointer' : '';
  });
  wrap.addEventListener('pointerleave', () => { hovered?.classList.remove('hover'); hovered = null; wrap.style.cursor = ''; });
  wrap.addEventListener('click', (e) => {
    if (e.detail === 0) return; // keyboard activation: the focused button handles it
    e.stopPropagation();
    hit(e)?.click();
  }, true);
}

const unlockCountry = (id: string | null): string => {
  const c = id ? COUNTRIES.find((x) => x.id === id) : undefined;
  return c ? pick(c.name) : id ?? '';
};

export function homeScreen(root: HTMLElement): () => void {
  engine.hide();
  audio.playMusic('menu');
  const s = store.state;
  const step = nextStep();
  const started = Object.values(s.progress).some((p) => p.tests.battle);
  const finaleReady = finaleOpen(s.progress) && !s.finaleWon;

  const play = () => {
    if (!s.heroChosen) return go('/heroes');
    if (step) return go(`/country/${step.country.id}`);
    if (finaleReady) return go('/finale');
    go('/world');
  };
  // Every nation freed: the main button leads to the final battle against the Shadow Regent.

  // Background: painted panorama (falls back to the dark gradient when the art is missing).
  const pano = assetUrl('backdrops/home/full');
  const bg = h('div', { class: 'hm-bg', style: pano ? { 'background-image': `url("${pano}")` } : {} });

  const hero = squad(s.hero.id);

  const continueBtn = goldButton(started ? t('menu.continue') : t('menu.start'), play, { size: 'lg', chevron: true, cls: 'hm-continue' });
  if (!step && finaleReady) continueBtn.append(h('span', { class: 'hm-next' }, t('story.finale.go')));
  if (step) continueBtn.append(h('span', { class: 'hm-next' }, t('home.next', { test: testName(step.test, step.country.minigame), country: pick(step.country.name) })));

  const crimson = (label: string, path: string) => button(label, () => go(path), 'hm-crimson');

  // Info cards.
  const total = COUNTRIES.length;
  const done = conqueredCount(s.progress);
  const pips = h('div', { class: 'hm-pips', 'aria-hidden': 'true' }, ...COUNTRIES.map((c) => h('i', { class: s.progress[c.id]?.conquered ? 'on' : '' })));
  const timeEl = h('b', {});
  const setTime = () => {
    if (s.daily.done && s.daily.date === new Date().toISOString().slice(0, 10)) { timeEl.textContent = t('home.daily_done'); return; }
    const { h: hh, m } = untilMidnight();
    timeEl.textContent = t('home.daily_left', { h: hh, m });
  };
  setTime();
  const timer = window.setInterval(setTime, 30000);
  const mission = MISSIONS.filter((m) => !s.achievements.includes(`mission:${m.id}`))
    .map((m) => ({ m, v: Math.min(m.value(s), m.target) }))
    .sort((a, b) => b.v / b.m.target - a.v / a.m.target)[0];
  const card = (icon: IconName, title: string, value: Node | string, extra: Node | null, path: string) =>
    button([dsIcon(icon, 'hm-card-icon'), h('span', { class: 'hm-card-title' }, title), typeof value === 'string' ? h('b', {}, value) : value, extra].filter(Boolean) as Node[],
      () => go(path), 'hm-card');
  const cards = h('div', { class: 'hm-cards' },
    card('map', t('home.card_campaign'), `${fmt(done)} / ${fmt(total)}`, pips, '/world'),
    card('star', t('menu.daily'), timeEl, null, '/daily'),
    mission
      ? card('trophy', t('home.card_badge'), `${fmt(mission.v)} / ${fmt(mission.m.target)}`,
        h('div', { class: 'hm-bar' }, h('i', { style: { width: `${Math.round((mission.v / mission.m.target) * 100)}%` } })), '/achievements')
      : card('trophy', t('home.card_badge'), t('achievements.completed'), null, '/achievements'));

  // Round icon dock.
  const dock: [IconName, string, string][] = [
    ['outfit', 'menu.commander', '/heroes'],
    ['bonus', 'menu.tech', '/tech'],
    ['people', 'menu.leaderboard', '/leaderboard'],
    ['sword', 'menu.duel', '/duel'],
    ['face', 'menu.account', '/account'],
    ['gear', 'menu.settings', '/settings'],
  ];
  const dockEl = h('nav', { class: 'hm-dock', 'aria-label': t('home.menu') }, ...dock.map(([ic, key, path]) => {
    const b = button(dsIcon(ic), () => go(path), 'hm-dock-btn', { 'aria-label': t(key) });
    tooltip(b, t(key));
    return b;
  }));

  const langs = h('div', { class: 'hm-langs lang-switch', role: 'group', 'aria-label': t('settings.language') },
    ...LANGS.map((l) => button(LANG_LABEL[l], async () => { await setLanguage(l); refresh(); }, l === lang() ? 'selected' : '', { lang: l })));

  const logoUrl = assetUrl('ui/logo');
  const screen = h('section', { class: 'screen home hm' },
    bg, h('div', { class: 'hm-shade' }),
    hero,
    h('div', { class: 'hm-main' },
      logoUrl ? h('img', { class: 'hm-emblem', src: logoUrl, alt: '' }) : null,
      h('h1', { class: 'hm-title' }, h('span', {}, t('home.logo1')), h('span', {}, t('home.logo2'))),
      h('p', { class: 'hm-motto' }, t('home.motto')),
      continueBtn,
      h('div', { class: 'hm-row' }, crimson(t('menu.quick'), '/quick'), crimson(t('menu.arcade'), '/arcade'), crimson(t('menu.collection'), '/collection'), crimson(t('menu.shop'), '/shop')),
      cards),
    h('footer', { class: 'hm-foot' }, dockEl, h('div', { class: 'grow' }), langs, h('span', { class: 'hm-version' }, t('home.version'))));
  root.append(screen);
  const stopEmbers = embers(screen, { count: 22, color: '255, 200, 120' });
  return () => { window.clearInterval(timer); stopEmbers(); };
}
