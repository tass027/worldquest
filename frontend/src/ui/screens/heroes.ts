/**
 * Screen 1 — Hero select.
 * Top bar: logo, tagline, navigation and language menu. Left: "Choose Your Hero" 3×2 grid with
 * pagination and the Commander panel. Centre: full-body hero over a parallax castle landscape.
 * Right: "Customize Appearance" carousels (face, hair/headwear, outfit, colour) with live preview.
 * Locked heroes and country outfits unlock by conquering the country named in data/heroes.json.
 */
import { h } from '../dom';
import { t, fmt, pick } from '../../core/i18n';
import { go } from '../../core/router';
import { langMenu, LANG_NATIVE } from '../lang-switch';
import { store, rankOf } from '../../core/store';
import { audio } from '../../core/audio';
import { engine } from '../../scenes/engine';
import { getCountry } from '../../data/countries';
import { stateOf } from '../../game/progression';
import { heroLevelProgress, heroXpOf, outfitLevel, outfitOwned, HERO_MAX_LEVEL } from '../../game/hero-progress';
import {
  ornateFrame, titlePlaque, goldButton, portraitCard, carousel, logo, navItem, dsIcon, levelOf, tooltip,
} from '../ds/components';
import { mountBackdrop } from '../ds/backdrop';
import { embers, parallax } from '../ds/motion';
import { laurelGlobeSvg } from '../ds/ornaments';
import { assetUrl } from '../ds/assets';
import {
  HERO_BY_ID, OUTFITS, COLORS, canRecolor, defaultConfig, normalizeConfig, heroFigure, heroPortrait, paintedVariants, rosterHeroes,
  type HeroConfig,
} from '../ds/hero';

const PER_PAGE = 6;

/** True when the country that gates an item is conquered (or the item has no gate). */
export function isUnlocked(unlock: string | null, heroId?: string): boolean {
  if (heroId && store.state.heroesBought.includes(heroId)) return true; // recruited early in the shop
  return !unlock || stateOf(store.state.progress, unlock) === 'conquered';
}

const unlockHint = (unlock: string | null): string => {
  if (!unlock) return '';
  const c = getCountry(unlock);
  return t('hs.unlock', { country: c ? pick(c.name) : unlock });
};

export default function heroesScreen(root: HTMLElement): () => void {
  engine.hide();
  audio.playMusic('menu');
  // Only painted heroes are offered (the version-1 drawn characters are retired).
  const ROSTER = rosterHeroes();
  let cfg: HeroConfig = normalizeConfig(store.state.hero);
  if (!ROSTER.some((d) => d.id === cfg.id)) cfg = defaultConfig(ROSTER[0].id);
  let page = Math.floor(Math.max(0, ROSTER.findIndex((x) => x.id === cfg.id)) / PER_PAGE);
  const pages = Math.ceil(ROSTER.length / PER_PAGE);

  const stage = h('div', { class: 'screen hs' });
  root.append(stage);
  const stopBd = mountBackdrop(stage, { seed: 'hero-select', theme: 'temperate', ground: 'terrace', castle: true });
  const stopEmbers = embers(stage, { count: 30 });

  // ---------- Top bar ----------
  const top = h('header', { class: 'hs-top' },
    logo(),
    h('nav', { class: 'hs-nav', 'aria-label': t('home.menu') },
      navItem('home', t('ds.nav.home'), () => go('/home')),
      navItem('map', t('ds.nav.map'), () => go('/world')),
      navItem('trophy', t('ds.nav.achievements'), () => go('/achievements')),
      navItem('gear', t('ds.nav.settings'), () => go('/settings'))),
    langMenu('hs-lang', (l) => [dsIcon('globe'), h('span', { class: 'hs-lang-name' }, LANG_NATIVE[l]), dsIcon('chevron', 'hs-lang-chev')]));

  // ---------- Centre hero ----------
  const heroHost = h('div', { class: 'hs-hero', 'data-depth': '1.2' });
  const heroName = h('h2', { class: 'hs-hero-name' });
  const heroRole = h('p', { class: 'hs-hero-role' });
  const heroPerk = h('p', { class: 'hs-hero-perk' });
  // Hero level and XP bar: the hero levels up by playing and unlocks outfits (game/hero-progress.ts).
  const heroLvl = h('div', { class: 'hs-hero-lvl' });
  const centre = h('div', { class: 'hs-centre' }, heroHost, h('div', { class: 'hs-hero-plate' }, heroName, heroRole, heroLvl, heroPerk));
  const drawLevel = () => {
    const p = heroLevelProgress(heroXpOf(store.state, cfg.id));
    const pct = p.need ? Math.round((p.into / p.need) * 100) : 100;
    const bar = h('span', { class: 'hs-xp', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct), 'aria-label': t('hs.xp_label') },
      h('i', { style: `width:${pct}%` }));
    heroLvl.replaceChildren(
      h('b', {}, t('ds.level', { n: p.level })), bar,
      h('small', {}, p.level >= HERO_MAX_LEVEL ? t('hs.level_max') : t('hs.xp_next', { xp: fmt(p.need - p.into) })));
  };
  const drawHero = () => {
    const fig = heroFigure(cfg, { pose: 'idle' });
    fig.setAttribute('aria-label', t('hs.preview', { name: t(`hs.hero.${cfg.id}`) }));
    if (fig.dataset.loading && heroHost.firstElementChild) {
      // Keep the current hero on show until the new painting is drawn.
      fig.classList.add('hs-incoming');
      heroHost.append(fig);
      fig.addEventListener('hero-ready', () => { if (fig.isConnected && heroHost.lastElementChild === fig) { fig.classList.remove('hs-incoming'); heroHost.replaceChildren(fig); } else fig.remove(); }, { once: true });
    } else heroHost.replaceChildren(fig);
    heroName.textContent = t(`hs.hero.${cfg.id}`);
    heroRole.textContent = t(`hs.role.${cfg.id}`);
    heroPerk.replaceChildren(h('small', {}, t('hs.perk_title')), ' ', h('b', {}, t(`hs.perk.${cfg.id}`)));
    drawLevel();
  };

  // ---------- Left: hero grid + commander ----------
  const grid = h('div', { class: 'hs-grid', role: 'listbox', 'aria-label': t('hs.choose') });
  const pageLabel = h('span', { class: 'hs-page' });
  const prev = h('button', { type: 'button', class: 'ds-car-arrow prev', 'aria-label': t('ds.prev'), on: { click: () => setPage(page - 1) } }, dsIcon('chevron'));
  const next = h('button', { type: 'button', class: 'ds-car-arrow next', 'aria-label': t('ds.next'), on: { click: () => setPage(page + 1) } }, dsIcon('chevron'));
  const drawGrid = () => {
    grid.replaceChildren(...ROSTER.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE).map((d) => {
      const locked = !isUnlocked(d.unlock, d.id);
      const card = portraitCard({
        image: heroPortrait(d.id === cfg.id ? cfg : defaultConfig(d.id)),
        label: locked ? `${t(`hs.hero.${d.id}`)} — ${unlockHint(d.unlock)}` : t(`hs.hero.${d.id}`),
        selected: d.id === cfg.id, locked, cls: 'hs-card',
        onClick: () => { cfg = defaultConfig(d.id); drawAll(); },
      });
      card.setAttribute('role', 'option');
      card.setAttribute('aria-selected', String(d.id === cfg.id));
      card.append(h('span', { class: 'hs-card-name' }, t(`hs.hero.${d.id}`)));
      if (locked) {
        // Disabled buttons do not get hover events, so the hint is shown on a wrapper.
        const wrap = h('div', { class: 'hs-card-wrap' }, card);
        tooltip(wrap, unlockHint(d.unlock));
        return wrap;
      }
      return card;
    }));
    pageLabel.textContent = t('hs.page', { n: page + 1, total: pages });
    prev.disabled = page === 0;
    next.disabled = page >= pages - 1;
  };
  const setPage = (p: number) => { page = Math.max(0, Math.min(pages - 1, p)); audio.play('whoosh'); drawGrid(); };

  const s = store.state;
  // The commander's name is typed right here (review 2: a new player could not choose one).
  const nameInput = () => {
    const input = h('input', {
      type: 'text', class: 'hs-cmd-name hs-cmd-input', maxlength: '20', value: s.playerName, placeholder: t('hs.name_placeholder'),
      'aria-label': t('hs.name_label'), autocomplete: 'nickname', spellcheck: 'false',
    }) as HTMLInputElement;
    const save = () => {
      const v = input.value.replace(/\s+/g, ' ').trim().slice(0, 20);
      input.value = v;
      if (v !== store.state.playerName) store.update((st) => { st.playerName = v; });
    };
    input.addEventListener('change', save);
    input.addEventListener('blur', save);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
    return input;
  };
  const conquered = Object.values(s.progress).filter((p) => p.conquered).length;
  const emblem = h('div', { class: 'hs-cmd-emblem', 'aria-hidden': 'true' });
  emblem.innerHTML = laurelGlobeSvg(); // static markup from ornaments.ts
  const commander = ornateFrame([
    emblem,
    h('div', { class: 'hs-cmd-text' },
      h('span', { class: 'hs-cmd-kicker' }, t('hs.commander')),
      nameInput(),
      h('span', { class: 'hs-cmd-meta' }, `${t('ds.level', { n: levelOf(s.xp) })} · ${t(`rank.${rankOf(s.xp).rank}`)}`),
      h('span', { class: 'hs-cmd-meta' }, t('hs.conquered', { n: fmt(conquered) }))),
  ], { cls: 'hs-cmd slim', tag: 'section', label: t('hs.commander') });

  const left = h('div', { class: 'hs-left' },
    ornateFrame([titlePlaque(t('hs.choose')), grid, h('div', { class: 'hs-pager' }, prev, pageLabel, next)], { cls: 'hs-choose', tag: 'section', label: t('hs.choose') }),
    commander);

  // ---------- Right: customise ----------
  const custom = h('div', { class: 'hs-custom-body' });
  const swatch = (label: string, inner: Node | string, selected: boolean, locked = false) =>
    h('button', { type: 'button', class: `hs-opt ${selected ? 'selected' : ''} ${locked ? 'locked' : ''}`.trim(), 'aria-label': label, disabled: locked ? true : undefined },
      typeof inner === 'string' ? h('span', { class: 'hs-opt-text' }, inner) : inner,
      locked ? h('span', { class: 'hs-opt-lock' }, dsIcon('lock')) : null);
  const section = (icon: Parameters<typeof dsIcon>[0], title: string, body: HTMLElement) =>
    h('div', { class: 'hs-sec' }, h('h3', { class: 'hs-sec-title' }, dsIcon(icon), title), body);

  // Thumbnails cut from painted art: the head of a full-body painting, or the whole figure.
  const paintedThumb = (key: string, mode: 'head' | 'figure') => {
    const url = assetUrl(key);
    return h('span', { class: `hs-thumb ${mode}`, style: url ? `background-image:url("${url}")` : '' });
  };

  const drawCustom = () => {
    const d = HERO_BY_ID[cfg.id];
    const base = `heroes/${cfg.id}`;
    const variantRow = (kind: 'face' | 'hair') => {
      const items = [{ id: 'base' }, ...paintedVariants(cfg.id, kind).map((v) => ({ id: v }))];
      const sel = cfg.variant?.startsWith(`${kind}_`) ? cfg.variant : 'base';
      return carousel({
        items, selected: sel, perPage: 3, label: t(`hs.${kind}`),
        render: (it, on) => swatch(it.id === 'base' ? t('hs.signature') : t(`hs.variant`, { n: it.id.split('_')[1] }),
          it.id === 'base' ? heroPortrait(cfg, 'hs-opt-img') : paintedThumb(`${base}/variant_${it.id}`, 'head'), on),
        onSelect: (it) => { update({ variant: it.id === 'base' ? undefined : it.id, outfit: d.outfit }); drawCustom(); },
      });
    };
    // Outfits: the hero's own painting plus every complete painted look (look_<outfit>).
    // Looks other than the signature one open as the hero levels up.
    const outfits = [{ id: d.outfit }, ...OUTFITS.filter((o) => o.id !== d.outfit && assetUrl(`${base}/look_${o.id}`))];
    const owned = (id: string) => outfitOwned(store.state, cfg.id, id);
    const outfitRow = carousel({
      items: outfits, selected: cfg.variant ? '' : cfg.outfit, perPage: 3, label: t('hs.outfit'),
      render: (it, on) => {
        const locked = !owned(it.id);
        const name = it.id === d.outfit ? t('hs.signature') : t(`hs.outfits.${it.id}`);
        const el = swatch(locked ? `${name} — ${t('hs.outfit_level', { n: outfitLevel(cfg.id, it.id) })}` : name,
          paintedThumb(it.id === d.outfit ? `${base}/body` : `${base}/look_${it.id}`, 'figure'), on, locked);
        if (locked) el.append(h('span', { class: 'hs-opt-lvl' }, t('ds.level', { n: outfitLevel(cfg.id, it.id) })));
        return el;
      },
      onSelect: (it) => { if (owned(it.id)) { update({ outfit: it.id, variant: undefined }); drawCustom(); } },
    });
    // Colours recolour the painting's accent (cloak, scarf, sash); the hero's own colour comes first.
    const colorIds = [d.color, ...Object.keys(COLORS).filter((c) => c !== d.color)];
    const colorRow = canRecolor(cfg.id) ? carousel({
      items: colorIds.map((id) => ({ id })), selected: cfg.color, perPage: 4, label: t('hs.colors'), cls: 'hs-colors',
      render: (it, on) => swatch(t(`hs.color.${it.id}`), h('span', { class: 'hs-dot', style: `--c:${COLORS[it.id]}` }), on),
      onSelect: (it) => update({ color: it.id }),
    }) : h('p', { class: 'hs-sec-note' }, t('hs.colors_fixed'));
    custom.replaceChildren(
      section('face', t('hs.face'), variantRow('face')),
      section('hair', t('hs.hair'), variantRow('hair')),
      section('outfit', t('hs.outfit'), outfitRow),
      section('palette', t('hs.colors'), colorRow),
      h('p', { class: 'hs-painted-note' }, t('hs.painted_note')));
  };
  const right = ornateFrame([titlePlaque(t('hs.customize')), custom], { cls: 'hs-custom', tag: 'section', label: t('hs.customize') });

  // ---------- Start ----------
  const start = goldButton(t('hs.start'), () => {
    store.update((st) => { st.hero = cfg; st.heroChosen = true; });
    audio.play('success');
    go('/world');
  }, { size: 'lg', chevron: true, cls: 'hs-start' });

  function update(patch: Partial<HeroConfig>): void {
    cfg = normalizeConfig({ ...cfg, ...patch });
    drawHero();
    drawGrid();
  }
  function drawAll(): void { drawHero(); drawGrid(); drawCustom(); }

  stage.append(top, h('main', { class: 'hs-main' }, left, centre, h('div', { class: 'hs-right' }, right, start)));
  drawAll();
  // Unknown saved hero (or locked one from an edited save) falls back to the first free hero.
  if (!isUnlocked(HERO_BY_ID[cfg.id]?.unlock ?? null, cfg.id)) { cfg = defaultConfig(); drawAll(); }
  const stopParallax = parallax(centre, 14);

  return () => { stopBd(); stopEmbers(); stopParallax(); };
}
