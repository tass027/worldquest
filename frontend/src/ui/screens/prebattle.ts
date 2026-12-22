/**
 * Screen 2 — Pre-battle.
 * Left: Your Army (total vs capacity, selectable unit rows with deploy and recruit controls).
 * Right: Loadout & Powers (weapon doctrine, up to two abilities, formation). Bottom: Battle Info
 * (terrain, bonus, enemy power, your power), the Your Empire VS Enemy Empire banner and Start Battle.
 * Centre: the commander over a painted battlefield with parallax, idle vehicles and embers.
 * Every change recalculates power live with the formula from game/warfront/rules.ts.
 */
import { clearRun } from '../../core/session';
import { h, toast } from '../dom';
import { t, fmt, pick } from '../../core/i18n';
import { go } from '../../core/router';
import { store } from '../../core/store';
import { audio } from '../../core/audio';
import { getCountry } from '../../data/countries';
import {
  WF, armyPower, capacity, recruitCost, isUnlocked, clampDeployment, totalUnits, enemyArmy, adaptEnemy, battlefieldFor,
} from '../../game/warfront/rules';
import { WF_UNITS, WF_WEAPONS, WF_ABILITIES, WF_FORMATIONS, type WfUnit, type WfAbility, type WfWeapon, type WfFormation } from '../../game/warfront/types';
import {
  ornateFrame, titlePlaque, goldButton, unitCard, shieldEmblem, vsMedallion, logo, resourceBar, dsIcon, tooltip, levelOf,
} from '../ds/components';
import { mountBackdrop, themeForBiome } from '../ds/backdrop';
import { embers, countUp } from '../ds/motion';
import { assetOr, assetUrl } from '../ds/assets';
import { unitDataUrl } from '../ds/sprites';
import { heroFigure } from '../ds/hero';
import type { IconName } from '../ds/ornaments';

const WEAPON_ICON: Record<WfWeapon, IconName> = { rifle: 'rifle', marksman: 'marksman', sidearm: 'sidearm', grenade: 'grenade' };
const ABILITY_ICON: Record<WfAbility, IconName> = { air: 'air', shield: 'shield', heal: 'heal', bomb: 'bomb' };
const FORMATION_ICON: Record<WfFormation, IconName> = { defensive: 'f_def', balanced: 'f_bal', offensive: 'f_off' };

/** Painted unit art for the field decor; the vector sprite is only a fallback. */
const unitArt = (type: 'helicopter' | 'tank' | 'artillery'): string => assetUrl(`units/${type}/player_idle`) ?? unitDataUrl(type, 'player', 'idle');

export default function prebattleScreen(root: HTMLElement, params: { id: string }): () => void {
  const country = getCountry(params.id);
  const field = battlefieldFor(country);
  const level = levelOf(store.state.xp);
  const cap = capacity(level);
  const streak = store.state.stats.bestStreak;
  let selected: WfUnit = 'infantry';

  // Make sure the saved deployment still fits (capacity or ownership may have changed).
  store.update((s) => { s.warfront.deployed = clampDeployment(s.warfront.deployed, s.warfront.owned, cap); });

  const stage = h('div', { class: 'screen pb' });
  root.append(stage);
  const stopBd = mountBackdrop(stage, { seed: `pb:${country.id}`, theme: themeForBiome(country.biome), ground: 'battlefield' });
  const stopEmbers = embers(stage, { count: 50 });
  const res = resourceBar({ onSettings: () => go('/settings'), onBack: () => go('/world') });

  // ---------- Scenery: commander and idle vehicles ----------
  const scenery = h('div', { class: 'pb-scenery', 'data-depth': '0.6', 'aria-hidden': 'true' },
    h('img', { class: 'pb-heli a', src: unitArt('helicopter'), alt: '' }),
    h('img', { class: 'pb-heli b', src: unitArt('helicopter'), alt: '' }),
    h('img', { class: 'pb-tank a', src: unitArt('tank'), alt: '' }),
    h('img', { class: 'pb-tank b', src: unitArt('artillery'), alt: '' }));
  const commander = h('div', { class: 'pb-commander', 'data-depth': '1' }, heroFigure(store.state.hero, { pose: 'ready' }));

  // ---------- Your Army ----------
  const totalEl = h('b', {}, '');
  const rows = h('div', { class: 'pb-rows' });
  const armyPanel = ornateFrame([
    titlePlaque(t('wf.pb.army')),
    h('div', { class: 'pb-total' }, dsIcon('people'), h('span', {}, t('wf.pb.total')), totalEl),
    rows,
  ], { cls: 'pb-army', tag: 'section', label: t('wf.pb.army') });

  const stepper = (u: WfUnit) => {
    const s = store.state.warfront;
    const step = WF.army.recruitStep;
    const canMore = s.deployed[u] < s.owned[u] && totalUnits(s.deployed) < cap;
    const minus = h('button', { type: 'button', class: 'pb-step', 'aria-label': t('wf.pb.less', { unit: t(`wf.unit.${u}`) }), disabled: s.deployed[u] <= 0 ? true : undefined, on: { click: (e: Event) => { e.stopPropagation(); deploy(u, -step); } } }, dsIcon('minus'));
    const plus = h('button', { type: 'button', class: 'pb-step', 'aria-label': t('wf.pb.more', { unit: t(`wf.unit.${u}`) }), disabled: canMore ? undefined : true, on: { click: (e: Event) => { e.stopPropagation(); deploy(u, step); } } }, dsIcon('plus'));
    const cost = recruitCost(u);
    const recruit = h('button', {
      type: 'button', class: 'pb-recruit', disabled: store.state.gold < cost || totalUnits(s.deployed) >= cap ? true : undefined,
      on: { click: (e: Event) => { e.stopPropagation(); doRecruit(u); } },
    }, dsIcon('coin'), t('wf.pb.recruit', { n: fmt(step), gold: fmt(cost) }));
    return h('div', { class: 'pb-stepper' }, minus, h('span', { class: 'pb-owned' }, t('wf.pb.owned', { n: fmt(s.owned[u]) })), plus, recruit);
  };

  const drawRows = () => {
    const s = store.state.warfront;
    rows.replaceChildren(...WF_UNITS.map((u) => unitCard({
      type: u, count: s.deployed[u], label: t(`wf.unit.${u}`), layout: 'row', selected: u === selected,
      onClick: () => { selected = u; drawRows(); },
      extra: u === selected ? stepper(u) : undefined,
    })));
    countUp(totalEl, Number(totalEl.dataset.v ?? 0), totalUnits(s.deployed), 400, (n) => t('wf.pb.total_value', { n: fmt(n), cap: fmt(cap) }));
    totalEl.dataset.v = String(totalUnits(s.deployed));
  };

  const deploy = (u: WfUnit, delta: number) => {
    store.update((s) => {
      const room = cap - totalUnits(s.warfront.deployed);
      const next = Math.max(0, Math.min(s.warfront.owned[u], s.warfront.deployed[u] + Math.min(delta, room)));
      s.warfront.deployed[u] = next;
    });
    audio.play('tick');
    refresh();
  };

  const doRecruit = (u: WfUnit) => {
    const cost = recruitCost(u);
    if (store.state.gold < cost) { toast(t('wf.pb.no_gold'), 'danger'); return; }
    store.update((s) => {
      s.gold -= cost;
      s.warfront.owned[u] += WF.army.recruitStep;
      const room = cap - totalUnits(s.warfront.deployed);
      s.warfront.deployed[u] += Math.min(WF.army.recruitStep, room);
    });
    audio.play('coin');
    toast(t('wf.pb.recruited', { n: fmt(WF.army.recruitStep), unit: t(`wf.unit.${u}`) }), 'success');
    refresh();
  };

  // ---------- Loadout & Powers ----------
  const tile = (o: { icon: IconName; label: string; desc: string; selected: boolean; locked: number | null; onClick: () => void; cls: string; showLabel: boolean }) => {
    const b = h('button', {
      type: 'button', class: `pb-tile ${o.cls} ${o.selected ? 'selected' : ''} ${o.locked ? 'locked' : ''}`.trim(),
      'aria-pressed': o.selected ? 'true' : 'false', 'aria-label': o.label, disabled: o.locked ? true : undefined,
      on: { click: () => { audio.play('click'); o.onClick(); }, mouseenter: () => audio.play('hover') },
    }, dsIcon(o.icon, 'pb-tile-icon'), o.showLabel ? h('span', { class: 'pb-tile-label' }, o.label) : null,
    o.locked ? h('span', { class: 'pb-lock' }, dsIcon('lock'), t('ds.level', { n: o.locked })) : null);
    tooltip(b, o.desc);
    return b;
  };
  const weapons = h('div', { class: 'pb-tiles four' });
  const abilities = h('div', { class: 'pb-tiles four' });
  const formations = h('div', { class: 'pb-tiles three' });
  const drawLoadout = () => {
    const s = store.state.warfront;
    weapons.replaceChildren(...WF_WEAPONS.map((w) => tile({
      icon: WEAPON_ICON[w], label: t(`wf.weapon.${w}.name`), desc: t(`wf.weapon.${w}.desc`), selected: s.weapon === w, cls: 'weapon', showLabel: false,
      locked: isUnlocked('weapon', w, level) ? null : WF.weapons[w].unlock,
      onClick: () => { store.update((st) => { st.warfront.weapon = w; }); refresh(); },
    })));
    abilities.replaceChildren(...WF_ABILITIES.map((a) => tile({
      icon: ABILITY_ICON[a], label: t(`wf.ability.${a}.name`), desc: t(`wf.ability.${a}.desc`), selected: s.abilities.includes(a), cls: 'ability', showLabel: true,
      locked: isUnlocked('ability', a, level) ? null : WF.abilities[a].unlock,
      onClick: () => toggleAbility(a),
    })));
    formations.replaceChildren(...WF_FORMATIONS.map((f) => tile({
      icon: FORMATION_ICON[f], label: t(`wf.formation.${f}.name`), desc: t(`wf.formation.${f}.desc`), selected: s.formation === f, cls: 'formation', showLabel: true, locked: null,
      onClick: () => { store.update((st) => { st.warfront.formation = f; }); refresh(); },
    })));
  };
  const toggleAbility = (a: WfAbility) => {
    store.update((s) => {
      const list = s.warfront.abilities.filter((x) => x !== a);
      if (list.length === s.warfront.abilities.length) {
        list.push(a);
        while (list.length > WF.maxAbilities) list.shift();
      }
      s.warfront.abilities = list;
    });
    refresh();
  };
  const loadoutPanel = ornateFrame([
    titlePlaque(t('wf.pb.loadout'), { align: 'start' }),
    h('h3', { class: 'pb-sub' }, t('wf.pb.weapons')), weapons,
    h('h3', { class: 'pb-sub' }, t('wf.pb.abilities', { n: WF.maxAbilities })), abilities,
    h('h3', { class: 'pb-sub' }, t('wf.pb.formation')), formations,
  ], { cls: 'pb-loadout', tag: 'section', label: t('wf.pb.loadout') });

  // ---------- Battle Info ----------
  const enemyEl = h('b', {});
  const powerEl = h('b', {});
  const thumb = h('div', { class: 'pb-thumb' });
  const infoPanel = ornateFrame([
    h('h3', { class: 'pb-info-title ds-plaque-title' }, t('wf.pb.info')),
    h('div', { class: 'pb-info' }, thumb, h('ul', { class: 'pb-info-list' },
      h('li', {}, dsIcon('castle'), h('span', {}, t('wf.pb.terrain', { name: t(`wf.terrain.${field.terrain}`) }))),
      h('li', {}, dsIcon('bonus'), h('span', {}, t('wf.pb.bonus', { pct: Math.round(WF.terrain[field.terrain].defense * 100) }))),
      h('li', {}, dsIcon('mountain'), h('span', {}, t('wf.pb.weather', { name: t(`wf.weather.${field.weather}`) }))),
      h('li', { class: 'enemy' }, dsIcon('skull_r'), h('span', {}, t('wf.pb.enemy_power')), enemyEl),
      h('li', { class: 'player' }, dsIcon('skull_b'), h('span', {}, t('wf.pb.your_power')), powerEl))),
  ], { cls: 'pb-infobox slim', tag: 'section', label: t('wf.pb.info') });
  const stopThumb = mountBackdrop(thumb, { seed: `pb:${country.id}`, theme: themeForBiome(country.biome), ground: 'terrace', parallax: false });

  let shownPower = 0;
  let shownEnemy = 0;
  const refreshPower = () => {
    const s = store.state.warfront;
    const mine = armyPower(s.deployed, { field, weapon: s.weapon, formation: s.formation, morale: Math.min(100, WF.combat.playerStartMorale + Math.min(streak, 10) * 3), streak, holdsGround: true }).total;
    const foe = armyPower(adaptEnemy(enemyArmy(country), s.deployed), { field, weapon: null, formation: 'balanced', morale: WF.combat.enemyStartMorale, streak: 0, holdsGround: false }).total;
    countUp(powerEl, shownPower, mine, 500);
    countUp(enemyEl, shownEnemy, foe, 500);
    shownPower = mine;
    shownEnemy = foe;
    stage.classList.toggle('pb-favoured', mine >= foe);
    start.disabled = totalUnits(s.deployed) === 0;
  };

  // ---------- VS banner and start ----------
  const banner = (side: 'player' | 'enemy') => h('div', { class: `pb-flag ${side}` },
    assetOr(`emblems/${side}_shield`, () => shieldEmblem(side), 'pb-flag-shield'),
    h('span', { class: 'pb-flag-name' }, t(`ds.empire.${side}`)));
  const start = goldButton(t('wf.pb.start'), () => {
    audio.play('whoosh');
    clearRun(`warfront:${country.id}`); // a new battle, never a resumed one
    go(`/warfront/${country.id}`);
  }, { icon: 'attack', size: 'lg', cls: 'pb-start' });

  const refresh = () => { drawRows(); drawLoadout(); refreshPower(); };

  stage.append(
    scenery, commander,
    h('div', { class: 'pb-layout' },
      h('header', { class: 'pb-top' }, logo(), h('div', { class: 'pb-country' }, h('span', {}, t('wf.pb.target')), h('b', {}, pick(country.name))),
        h('div', { class: 'pb-perk', title: t('hs.perk_title') }, h('span', {}, t('hs.perk_title')), h('b', {}, t(`hs.perk.${store.state.hero.id}`))), res.el),
      armyPanel, loadoutPanel, infoPanel,
      h('div', { class: 'pb-vs', role: 'group', 'aria-label': t('wf.pb.vs_label') }, banner('player'), vsMedallion('pb-vs-medal'), banner('enemy')),
      start));
  refresh();
  return () => { stopBd(); stopEmbers(); stopThumb(); res.destroy(); };
}
