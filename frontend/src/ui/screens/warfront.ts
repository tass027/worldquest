/**
 * Screen 3 — Battle.
 * Top: player portrait, blue shield, health bar with troop count — VS medallion with turn and range —
 * enemy portrait, red shield, health bar. Right: objectives. Left: terrain bonus and morale. Bottom:
 * unit cards with live counts, abilities, the four gold action buttons (with cooldown and disabled
 * states) and the minimap. The scene (scenes/warfront/scene.ts) animates each round; a banner and an
 * aria-live log explain what happened after every action.
 */
import { h, modal } from '../dom';
import { t, fmt, pick, isRtl } from '../../core/i18n';
import { go } from '../../core/router';
import { store } from '../../core/store';
import { audio } from '../../core/audio';
import { getCountry } from '../../data/countries';
import { hashSeed } from '../../core/rng';
import { announceLevelUp, completeTest, gainXp, routeForTest } from '../../game/flow';
import { perkOf } from '../../game/warfront/perks';
import { coachTour } from '../coach';
import { SHOP } from '../../game/shop';
import { WarfrontBattle, type WfEvent, type WfSetup } from '../../game/warfront/engine';
import { loadRun, saveRun, clearRun, guardUnload } from '../../core/session';
import { WF, enemyArmy, adaptEnemy, enemyAbilities, battlefieldFor, totalUnits, applyLosses, clampDeployment, capacity } from '../../game/warfront/rules';
import { WF_UNITS, WF_ACTIONS, type Counts, type WfAbility, type WfAction, type WfSide } from '../../game/warfront/types';
import {
  ornateFrame, goldButton, unitCard, statBar, shieldEmblem, vsMedallion, objectivesPanel, minimap, dsIcon, tooltip, levelOf,
} from '../ds/components';
import { mountBackdrop, themeForBiome } from '../ds/backdrop';
import { countUp, embers } from '../ds/motion';
import { heroPortrait } from '../ds/hero';
import { unitDataUrl } from '../ds/sprites';
import { assetOr, enemyCommanderKey } from '../ds/assets';
import { citadelCountry, FINALE_REWARD } from '../../game/story';
import { playStoryOnce, REGENT_ART } from '../story';
import type { HeroLevelUp } from '../../game/hero-progress';
import { WarfrontScene } from '../../scenes/warfront/scene';
import type { IconName } from '../ds/ornaments';

const ACTION_ICON: Record<WfAction, IconName> = { attack: 'attack', defend: 'defend', advance: 'advance', retreat: 'retreat' };
/** A campaign battle in progress, kept for page reloads (core/session.ts). */
interface WfMove { a: WfAction; ab: WfAbility | null }
interface WfRun { setup: WfSetup; moves: WfMove[]; done?: boolean; next?: string }

const ABILITY_ICON: Record<WfAbility, IconName> = { air: 'air', shield: 'shield', heal: 'heal', bomb: 'bomb' };

export default function warfrontScreen(root: HTMLElement, params: { id: string; practice?: string; final?: string }): () => void {
  // The final battle against the Shadow Regent is fought in his (fictional) citadel, outside the campaign map.
  const finale = params.final === '1';
  const country = finale ? citadelCountry(t('story.citadel')) : getCountry(params.id);
  const practice = params.practice === '1' && !finale;
  // A campaign battle is saved after every order (seed, setup and the orders given): the engine is
  // deterministic, so a page reload replays the same battle to the same turn instead of restarting it.
  const runKey = practice ? null : `warfront:${country.id}`;
  const saved = runKey ? loadRun<WfRun>(runKey) : null;
  if (saved?.done && runKey) {
    // The battle already ended and was recorded: never play it twice, go where its result led.
    clearRun(runKey);
    setTimeout(() => go(saved.next ?? (finale ? '/home' : `/country/${country.id}`)), 0);
    return () => undefined;
  }
  let setup: WfSetup;
  if (saved) setup = saved.setup;
  else {
    const wf = store.state.warfront;
    const deployedNow = clampDeployment(wf.deployed, wf.owned, capacity(levelOf(store.state.xp)));
    // War banner (shop item): +10 starting morale for this battle, used up when the battle starts.
    const warBanner = store.state.boosts.banner > 0;
    if (warBanner) store.update((s) => { s.boosts.banner -= 1; });
    const perk = perkOf(store.state.hero.id);
    setup = {
      seed: hashSeed(`${country.id}:${Date.now()}`),
      field: battlefieldFor(country),
      streak: store.state.stats.bestStreak,
      perk: warBanner ? { ...perk, morale: (perk.morale ?? 0) + SHOP.banner.morale } : perk,
      loadout: { units: deployedNow, weapon: wf.weapon, abilities: wf.abilities, formation: wf.formation },
      enemy: { units: adaptEnemy(enemyArmy(country), deployedNow), abilities: enemyAbilities(deployedNow) },
    };
  }
  const field = setup.field;
  const deployed = setup.loadout.units;
  const battle = new WarfrontBattle(setup);
  const moves: WfMove[] = saved?.moves ?? [];
  for (const m of moves) battle.play(m.a, m.ab);
  const persist = (extra: Partial<WfRun> = {}) => { if (runKey) saveRun(runKey, { setup, moves, ...extra } satisfies WfRun); };
  persist();
  const unguard = guardUnload(() => !practice && !battle.state.result);
  const S = battle.state;

  const stage = h('div', { class: 'screen wf' });
  root.append(stage);
  const stopBd = mountBackdrop(stage, { seed: finale ? 'night' : `wf:${country.id}`, theme: themeForBiome(country.biome), ground: 'battlefield', parallax: false });
  const sceneHost = h('div', { class: 'wf-scene' });
  stage.append(sceneHost);
  const scene = new WarfrontScene(sceneHost, { mirror: isRtl() });
  const stopEmbers = embers(stage, { count: 30, color: '255, 170, 90' });

  // ---------- Top bar ----------
  const sideBlock = (side: WfSide) => {
    const bar = statBar({ kind: side, value: 1, label: t(`ds.empire.${side}`), valueText: '' });
    const count = h('b', { class: 'wf-count' }, fmt(totalUnits(S[side].units)));
    const portrait = side === 'player'
      ? heroPortrait(store.state.hero, 'wf-portrait-img')
      : assetOr(finale ? `${REGENT_ART}/portrait` : enemyCommanderKey(country.id), () => h('img', { src: unitDataUrl('infantry', 'enemy'), alt: '', class: 'wf-enemy-face' }), 'wf-portrait-img');
    const el = h('div', { class: `wf-side ${side}` },
      ornateFrame([portrait], { cls: 'wf-portrait slim' }),
      shieldEmblem(side, 'wf-shield'),
      h('div', { class: 'wf-side-info' },
        h('span', { class: 'wf-side-name' }, t(`wf.b.empire_${side}`)),
        bar.el,
        h('span', { class: 'wf-side-count' }, dsIcon('people'), count)));
    return { el, bar, count, shown: totalUnits(S[side].units) };
  };
  const P = sideBlock('player');
  const E = sideBlock('enemy');
  const turnEl = h('span', { class: 'wf-turn' });
  const rangeEl = h('span', { class: 'wf-range' });
  const top = h('header', { class: 'wf-top' }, P.el, h('div', { class: 'wf-vs' }, vsMedallion('wf-vs-medal'), turnEl, rangeEl), E.el);

  // ---------- Objectives, terrain & morale ----------
  const obj = objectivesPanel([
    { id: 'defeat', label: t('wf.b.obj_defeat'), done: false },
    { id: 'hold', label: t('wf.b.obj_hold', { n: 0, max: WF.combat.holdTurns }), done: false },
    { id: 'losses', label: t('wf.b.obj_losses', { pct: Math.round(WF.rewards.lowLossObjective * 100) }), done: true },
  ]);
  const morale = statBar({ kind: 'morale', value: S.player.morale / 100, label: t('wf.b.morale') });
  const moraleNum = h('b', {}, `${Math.round(S.player.morale)}%`);
  const terrainPanel = ornateFrame([
    h('div', { class: 'wf-tm-row' }, dsIcon('mountain', 'wf-tm-icon'), h('div', {}, h('span', {}, t('wf.b.terrain_bonus')), h('b', {}, `+${Math.round(WF.terrain[field.terrain].defense * 100)}%`))),
    h('div', { class: 'wf-tm-row' }, dsIcon('morale', 'wf-tm-icon'), h('div', {}, h('span', {}, t('wf.b.morale')), moraleNum)),
    morale.el,
  ], { cls: 'wf-terrain slim', tag: 'aside' });

  // ---------- Units, abilities, actions, minimap ----------
  const cards = WF_UNITS.filter((u) => deployed[u] > 0).map((u) => ({ u, el: unitCard({ type: u, count: deployed[u], label: t(`wf.unit.${u}`) }) }));
  const unitsBar = ornateFrame([h('div', { class: 'wf-cards' }, ...cards.map((c) => c.el))], { cls: 'wf-units slim' });

  const shown: Record<WfSide, Counts> = { player: { ...S.player.units }, enemy: { ...S.enemy.units } };
  const subtract = (side: WfSide, l: Counts) => { for (const u of WF_UNITS) shown[side][u] = Math.max(0, shown[side][u] - l[u]); };
  const ratio = (side: WfSide) => totalUnits(shown[side]) / Math.max(1, totalUnits(S[side].start));
  let armed: WfAbility | null = null;
  let busy = false;
  const abilityBtns = S.player.abilities.map((ab) => {
    const cd = h('span', { class: 'wf-cd' });
    const b = h('button', {
      type: 'button', class: 'wf-ability', 'aria-pressed': 'false', 'aria-label': t(`wf.ability.${ab}.name`),
      on: { click: () => { if (busy || !battle.canUse(ab)) return; armed = armed === ab ? null : ab; audio.play('click'); refresh(); }, mouseenter: () => audio.play('hover') },
    }, dsIcon(ABILITY_ICON[ab]), cd);
    tooltip(b, `${t(`wf.ability.${ab}.name`)} — ${t(`wf.ability.${ab}.desc`)}`);
    return { ab, b, cd };
  });
  const actionBtns = WF_ACTIONS.map((a, i) => {
    const cd = h('span', { class: 'wf-cd' });
    const b = h('button', {
      type: 'button', class: `wf-action ${a}`, 'aria-keyshortcuts': String(i + 1),
      on: { click: () => void act(a), mouseenter: () => audio.play('hover') },
    }, h('span', { class: 'wf-action-icon' }, dsIcon(ACTION_ICON[a])), h('span', { class: 'wf-action-label' }, t(`wf.action.${a}`)), cd);
    tooltip(b, t(`wf.action_desc.${a}`));
    return { a, b, cd };
  });
  const mm = minimap(t('wf.b.minimap'));
  const banner = h('div', { class: 'wf-banner', role: 'status', 'aria-live': 'polite' });
  const bottom = h('footer', { class: 'wf-bottom' },
    unitsBar,
    h('div', { class: 'wf-controls' },
      h('div', { class: 'wf-abilities' }, ...abilityBtns.map((x) => x.b)),
      h('div', { class: 'wf-actions' }, ...actionBtns.map((x) => x.b))),
    mm.el);

  stage.append(h('div', { class: 'wf-hud' }, top, obj.el, terrainPanel, banner, bottom));

  // ---------- State → HUD ----------
  const refresh = () => {
    for (const [side, blk] of [['player', P], ['enemy', E]] as const) {
      const n = totalUnits(shown[side]);
      blk.bar.update(ratio(side), fmt(n));
      countUp(blk.count, blk.shown, n, 500);
      blk.shown = n;
    }
    morale.update(S.player.morale / 100);
    moraleNum.textContent = `${Math.round(S.player.morale)}%`;
    stage.classList.toggle('wf-low-morale', S.player.morale < 30);
    turnEl.textContent = t('wf.b.turn', { n: Math.min(S.turn, WF.combat.maxTurns), max: WF.combat.maxTurns });
    rangeEl.textContent = t(`wf.b.range_${S.distance}`);
    for (const c of cards) c.el.setCount(shown.player[c.u]);
    obj.update('defeat', S.objectives.defeat);
    obj.update('hold', S.objectives.hold, t('wf.b.obj_hold', { n: Math.min(S.hold, WF.combat.holdTurns), max: WF.combat.holdTurns }));
    obj.update('losses', S.objectives.losses);
    for (const x of abilityBtns) {
      const cd = battle.cooldown(x.ab);
      x.b.disabled = busy || !battle.canUse(x.ab);
      x.b.classList.toggle('armed', armed === x.ab);
      x.b.setAttribute('aria-pressed', String(armed === x.ab));
      x.cd.textContent = cd > 0 ? String(cd) : '';
    }
    for (const x of actionBtns) {
      const cd = battle.cooldown(x.a);
      x.b.disabled = busy || !battle.canAct(x.a);
      x.b.classList.toggle('cooling', cd > 0);
      x.cd.textContent = cd > 0 ? String(cd) : '';
    }
    const m = scene.markers();
    mm.draw(m.blue, m.red);
  };

  const say = (msg: string, tone: 'player' | 'enemy' | 'gold' = 'gold') => {
    banner.textContent = msg;
    banner.className = `wf-banner show ${tone}`;
  };

  const describe = (e: WfEvent): { msg: string; tone: 'player' | 'enemy' | 'gold' } | null => {
    switch (e.kind) {
      case 'fire': return { msg: t(`wf.log.fire_${e.side}`, { n: fmt(e.total) }), tone: e.side };
      case 'ability': return { msg: t(`wf.log.ability_${e.side}`, { name: t(`wf.ability.${e.ability}.name`), n: fmt(e.total ?? 0) }), tone: e.side };
      case 'move': return { msg: t(`wf.log.${e.action}_${e.side}`), tone: e.side };
      case 'defend': return { msg: t(`wf.log.defend_${e.side}`), tone: e.side };
      case 'hold': return { msg: t('wf.log.hold', { n: e.progress, max: WF.combat.holdTurns }), tone: 'player' };
      case 'decisive': return { msg: t(`wf.log.decisive_${e.side}`), tone: 'gold' };
      case 'objective': return { msg: t(`wf.log.objective_${e.id}`), tone: 'gold' };
      default: return null;
    }
  };

  const sfx = (e: WfEvent) => {
    if (e.kind === 'fire') audio.play(e.shooters.some((u) => u === 'tank' || u === 'artillery') ? 'explosion' : 'fire');
    if (e.kind === 'ability') audio.play(e.ability === 'heal' || e.ability === 'shield' ? 'unlock' : 'explosion');
    if (e.kind === 'move') audio.play('whoosh');
    if (e.kind === 'objective') audio.play('success');
  };

  // ---------- Turn ----------
  const act = async (action: WfAction) => {
    if (busy || S.result || !battle.canAct(action)) return;
    if (action === 'retreat' && S.distance >= WF.combat.startDistance && !(await confirmWithdraw())) return;
    busy = true;
    const ability = armed;
    armed = null;
    refresh();
    const events = battle.play(action, ability);
    moves.push({ a: action, ab: ability });
    persist();
    // Narrate and animate step by step; the HUD counts follow the events, not the final state.
    for (const e of events) {
      if (e.kind === 'fire') subtract(e.side === 'player' ? 'enemy' : 'player', e.losses);
      if (e.kind === 'ability' && e.losses) subtract(e.side === 'player' ? 'enemy' : 'player', e.losses);
      if (e.kind === 'ability' && e.restored) for (const u of WF_UNITS) shown[e.side][u] += e.restored[u];
      const d = describe(e);
      if (d) say(d.msg, d.tone);
      sfx(e);
      await scene.play([e], shown);
      refresh();
    }
    shown.player = { ...S.player.units };
    shown.enemy = { ...S.enemy.units };
    busy = false;
    refresh();
    if (S.result) end();
  };

  const confirmWithdraw = () => new Promise<boolean>((resolve) => {
    const close = modal(ornateFrame([
      h('h2', { class: 'ds-plaque-title' }, t('wf.b.withdraw_title')),
      h('p', {}, t('wf.b.withdraw_text')),
      h('div', { class: 'ds-row' },
        goldButton(t('common.cancel'), () => { close(); resolve(false); }),
        goldButton(t('wf.b.withdraw_confirm'), () => { close(); resolve(true); }, { icon: 'retreat' })),
    ], { cls: 'wf-modal' }), () => resolve(false));
  });

  const onKey = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    const n = Number(e.key);
    if (n >= 1 && n <= 4) void act(WF_ACTIONS[n - 1]);
    if (n >= 5 && n <= 6) abilityBtns[n - 5]?.b.click();
  };
  addEventListener('keydown', onKey);

  // ---------- End of battle ----------
  const end = () => {
    const won = S.result === 'win';
    audio.play(won ? 'victory' : 'defeat');
    const hasCard = finale || store.state.cards.includes(country.id);
    const r = battle.rewards(country, hasCard);
    const losses = battle.losses('player');
    const lost = totalUnits(losses);
    const lossRatio = lost / Math.max(1, totalUnits(S.player.start));
    // Practice (quick battle) returns home; a campaign battle returns to the country on the map.
    let next = practice ? '/home' : `/world/${country.id}`;
    let gold = r.gold;
    let xp = r.xp;
    let left = 0; // campaign tests still to pass after this battle
    let nextTest: string | null = null;
    if (finale) {
      // The final battle: a big reward once, then the epilogue. Losses stay permanent as in the campaign.
      const first = won && !store.state.finaleWon;
      let up: HeroLevelUp | null = null;
      store.update((s) => {
        s.warfront.owned = applyLosses(s.warfront.owned, losses);
        s.warfront.deployed = clampDeployment(s.warfront.deployed, s.warfront.owned, capacity(levelOf(s.xp)));
        if (!won) return;
        gold = first ? FINALE_REWARD.gold : r.gold;
        xp = first ? FINALE_REWARD.xp : r.xp;
        s.gold += gold;
        s.gems += first ? FINALE_REWARD.gems : r.gems;
        up = gainXp(s, xp);
        s.finaleWon = true;
      });
      announceLevelUp(up);
      if (!won) { gold = 0; xp = 0; }
      next = won ? '/finale/end' : '/home';
      persist({ done: true, next });
    } else if (!practice) {
      store.update((s) => {
        s.warfront.owned = applyLosses(s.warfront.owned, losses);
        s.warfront.deployed = clampDeployment(s.warfront.deployed, s.warfront.owned, capacity(levelOf(s.xp)));
        s.gems += r.gems;
        if (r.card && !s.cards.includes(country.id)) s.cards.push(country.id);
      });
      const res = completeTest(country.id, 'battle', won, { battleGold: r.gold, battleXp: r.xp, unitsLost: lossRatio < WF.rewards.flawlessLoss ? 0 : Math.ceil(lost / 250) });
      gold = res.rewards.gold;
      xp = res.rewards.xp;
      if (won) next = routeForTest(country.id, res.next);
      nextTest = res.next;
      left = Object.values(store.state.progress[country.id]?.tests ?? {}).filter((x) => !x).length;
      persist({ done: true, next });
    }
    // One star per objective met (defeat, hold, low losses).
    const stars = (['defeat', 'hold', 'losses'] as const).filter((id) => S.objectives[id]).length;
    const reward = (icon: IconName, label: string, value: number, cls = '') => {
      const v = h('b', {}, '0');
      setTimeout(() => countUp(v, 0, value, 900, (n) => (value < 0 ? `−${fmt(Math.abs(n))}` : `+${fmt(n)}`)), 200);
      return h('li', { class: cls }, dsIcon(icon), h('span', {}, label), v);
    };
    const close = modal(ornateFrame([
      h('div', { class: 'wf-end-head' },
        assetOr(won ? 'ui/emblems/victory' : 'ui/emblems/defeat', () => shieldEmblem(won ? 'player' : 'enemy'), 'wf-end-shield painted'),
        h('h2', { class: `wf-end-title ${won ? 'win' : 'lose'}` }, t(`wf.end.${S.result ?? 'lose'}`)),
        won ? h('div', { class: 'wf-stars', role: 'img', 'aria-label': t('wf.end.stars', { n: stars }) },
          ...[0, 1, 2].map((i) => dsIcon('star', i < stars ? 'on' : ''))) : null),
      h('p', { class: 'wf-end-sub' }, t(finale ? (won ? 'story.finale.won_text' : 'story.finale.lost_text') : !won ? 'wf.end.lose_text' : practice ? 'wf.end.win_practice' : left > 0 ? 'wf.end.win_more' : 'wf.end.win_text', { country: pick(country.name), n: fmt(lost), count: left })),
      h('ul', { class: 'wf-end-obj' },
        ...(['defeat', 'hold', 'losses'] as const).map((id) => {
          const met = S.objectives[id] && won;
          return h('li', { class: met ? 'done' : 'missed' }, dsIcon(met ? 'check' : 'minus'), h('span', {}, t(`wf.end.obj_${id}`)),
            h('small', { class: 'wf-end-obj-state' }, t(met ? 'wf.end.obj_met' : 'wf.end.obj_missed')));
        })),
      h('ul', { class: 'wf-end-rewards' },
        reward('coin', t('ds.gold'), gold, 'gold'),
        reward('star', t('wf.end.xp'), xp),
        reward('gem', t('ds.gems'), finale && won && gold === FINALE_REWARD.gold ? FINALE_REWARD.gems : r.gems, 'gems'),
        r.card && won && !finale ? h('li', { class: 'wf-end-card' }, dsIcon('trophy'), h('span', {}, t('wf.end.card', { country: pick(country.name) }))) : null),
      h('div', { class: 'ds-row wf-end-actions' },
        practice ? goldButton(t('wf.end.rematch'), () => { close(); go('/quick'); }, { icon: 'back' })
          : !won ? goldButton(t('wf.end.retry'), () => { close(); if (runKey) clearRun(runKey); go(finale ? '/finale' : `/prebattle/${country.id}`); }, { icon: 'back' }) : null,
        goldButton(won && finale ? t('story.finale.epilogue') : won && !practice ? t(nextTest === 'minigame' ? 'wf.end.next_minigame' : nextTest === null ? 'wf.end.next_conquest' : nextTest === 'battle' ? 'common.continue' : 'wf.end.next') : t('common.continue'), () => { close(); if (runKey) clearRun(runKey); go(next); }, { chevron: true, size: won ? 'lg' : 'md' })),
    ], { cls: 'wf-modal wf-end' }), undefined, false);
  };

  // ---------- Start ----------
  let alive = true;
  let stopTour: (() => void) | null = null;
  let stopStory: (() => void) | null = null;
  let mmTimer: ReturnType<typeof setInterval> | null = null;
  void scene.load().then(() => {
    if (!alive) return;
    scene.setup(S);
    scene.start();
    refresh();
    mmTimer = setInterval(() => { const m = scene.markers(); mm.draw(m.blue, m.red); }, 600);
    // First real battle: guided tour of the battle screen (review 4.1).
    const startTour = () => {
      if (alive && !practice && !store.state.battleTutorialDone) {
        stopTour = coachTour([
          { target: null, title: t('wf.tour.t0'), body: t('wf.tour.b0') },
          { target: obj.el, title: t('wf.tour.t1'), body: t('wf.tour.b1', { n: WF.combat.holdTurns }) },
          { target: unitsBar, title: t('wf.tour.t2'), body: t('wf.tour.b2') },
          { target: actionBtns[0]?.b.parentElement ?? null, title: t('wf.tour.t3'), body: t('wf.tour.b3') },
          { target: abilityBtns[0]?.b.parentElement ?? null, title: t('wf.tour.t4'), body: t('wf.tour.b4') },
          { target: terrainPanel, title: t('wf.tour.t5'), body: t('wf.tour.b5') },
        ], () => store.update((s) => { s.battleTutorialDone = true; }));
      }
    };
    // The final battle opens with its scene; the guided tour (first battle only) waits until it ends.
    if (finale && !saved) stopStory = playStoryOnce('finale:intro', { onDone: startTour });
    else startTour();
    say(t('wf.log.start', { country: pick(country.name), terrain: t(`wf.terrain.${field.terrain}`), weather: t(`wf.weather.${field.weather}`) }));
  });
  refresh();

  return () => {
    alive = false;
    unguard();
    stopTour?.();
    stopStory?.();
    if (mmTimer) clearInterval(mmTimer);
    removeEventListener('keydown', onKey);
    scene.destroy();
    stopBd();
    stopEmbers();
  };
}
