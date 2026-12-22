/**
 * Mini-game host (spec §4.5): the game board in a gold frame on the country stage (painted landscape,
 * the country's host, flag plaque, objective ribbon), with a side panel for the turn/status line, an
 * elapsed-time clock and the rules. Reports the result to the campaign flow.
 * Routes: /minigame/:id (campaign test) and /practice/:game (free practice, no progression).
 */
import { fmt, pick, t } from '../../core/i18n';
import { loadRun, saveRun, clearRun, guardUnload } from '../../core/session';
import { go } from '../../core/router';
import { audio } from '../../core/audio';
import { COUNTRIES, COUNTRY_BY_ID, type MiniGameId } from '../../data/countries';
import { completeTest, evaluateAndReward, routeForTest } from '../../game/flow';
import { MINIGAMES } from '../../minigames/framework';
import { engine } from '../../scenes/engine';
import { h, modal } from '../dom';
import { resultCard } from '../ds/result-card';
import { countryStage, sideStat, hourglass, clock } from '../ds/country-stage';
import { goldButton, ornateFrame } from '../ds/components';
import { advise } from '../advisor';
import { store } from '../../core/store';
import { SHOP } from '../../game/shop';
import { toast } from '../dom';

export default function minigameScreen(root: HTMLElement, params: { id?: string; game?: string }): () => void {
  engine.hide();
  const country = params.id ? COUNTRY_BY_ID[params.id] : null;
  const game = (country?.minigame ?? params.game ?? 'chkoba') as MiniGameId;
  const practice = !country;
  const sample = country ?? COUNTRIES.find((c) => c.minigame === game)!;
  const difficulty = (country?.level ?? 1) as 1 | 2 | 3;
  const back = country ? `/country/${country.id}` : '/home';

  // Practice keeps the sample country's scenery so every game has its home look.
  const cs = countryStage(root, {
    country: sample, title: pick(sample.name), subtitle: t(`minigame.${game}.name`), objective: t(`minigame.${game}.goal`), back, cls: `cs-mg ${game}`,
  });
  const stage = h('div', { class: 'mg-stage' });
  cs.main.append(ornateFrame([stage], { cls: 'cs-board' }));
  const turn = sideStat(t('cs.status'), '', 'cs-turn');
  const time = sideStat(t('cs.time'), h('span', {}, clock(0)));
  time.el.querySelector('.cs-stat-value')?.prepend(hourglass());
  if (practice) cs.side.append(h('span', { class: 'badge available' }, t('common.practice')));
  cs.side.append(
    turn.el, time.el,
    goldButton(t('minigame.rules'), () => modal(h('div', { class: 'col' }, h('h2', { class: 'title md' }, t(`minigame.${game}.name`)), h('p', {}, t(`minigame.${game}.rules`)))), { cls: 'dark cs-rules' }));
  // Advisor's help (user request): from the 3rd attempt the game gets easier, and after 3 losses in a
  // row a pass bought with gems counts the mini-game as won, so nobody stays blocked. Practice can
  // always switch the easy mode on.
  const losses = () => (country ? store.state.mgLosses[country.id] ?? 0 : 0);
  let assist = practice ? false : losses() >= SHOP.assistAfter;
  const helpBox = h('div', { class: 'cs-help' });
  const drawHelp = () => {
    const show = practice || losses() >= SHOP.assistAfter;
    helpBox.replaceChildren(...(!show ? [] : [ornateFrame([
      h('span', { class: 'cs-stat-label' }, t('assist.title')),
      h('p', { class: 'cs-help-text' }, t(assist ? 'assist.on' : 'assist.off')),
      goldButton(t(assist ? 'assist.turn_off' : 'assist.turn_on'), () => { assist = !assist; drawHelp(); void startGame(); }, { cls: 'dark' }),
      !practice && losses() >= SHOP.pass.after
        ? goldButton(t('assist.pass', { n: SHOP.pass.price }), () => usePass(), { icon: 'gem', disabled: store.state.gems < SHOP.pass.price })
        : null,
    ], { cls: 'cs-stat slim cs-help-box' })]));
  };
  const usePass = () => {
    if (!country || store.state.gems < SHOP.pass.price) { toast(t('shop.too_poor'), 'danger'); return; }
    store.update((s) => { s.gems -= SHOP.pass.price; });
    stop?.();
    finish(true, true);
  };
  cs.side.append(helpBox);
  drawHelp();
  let stop: (() => void) | null = null;
  let started = Date.now();
  const timeVal = time.el.querySelector('.cs-stat-value span')!;
  const clockTimer = setInterval(() => { timeVal.textContent = clock((Date.now() - started) / 1000); }, 1000);

  const startGame = async () => {
    stop?.();
    stage.replaceChildren(h('div', { class: 'spinner' }));
    const mod = (await MINIGAMES[game]()).default;
    stage.replaceChildren();
    started = Date.now();
    recorded = null;
    stop = mod.start({
      root: stage, difficulty, practice, assist, accent: sample.accent[0],
      status: (text) => { turn.set(text); turn.el.classList.toggle('turn-ai', text === t('cards.ai_turn')); },
      end: (won) => finish(won),
      decided: (won) => { record(won); },
    });
    if (runKey) saveRun(runKey, { active: true });
  };

  // Anti-reload: a campaign game in progress is marked in sessionStorage. If the page reloads before
  // the game ends, the interrupted game counts as a defeat, so reloading cannot erase a lost game.
  const runKey = country ? `minigame:${country.id}` : null;
  let recorded: { won: boolean; r: ReturnType<typeof completeTest> | null } | null = null;
  /** Writes the outcome once (losses counter, campaign progress, penalty). */
  const record = (won: boolean) => {
    if (recorded) return recorded;
    store.update((s) => {
      if (practice) s.missions.practice_played = (s.missions.practice_played ?? 0) + 1;
      if (!country) return;
      // A win after at least two defeats in a row unlocks a secret badge.
      if (won && (s.mgLosses[country.id] ?? 0) >= SHOP.assistAfter) s.missions.comeback = (s.missions.comeback ?? 0) + 1;
      s.mgLosses[country.id] = won ? 0 : (s.mgLosses[country.id] ?? 0) + 1;
    });
    if (practice) evaluateAndReward();
    recorded = { won, r: country ? completeTest(country.id, 'minigame', won) : null };
    if (runKey) clearRun(runKey);
    return recorded;
  };
  if (runKey && loadRun(runKey)) {
    record(false);
    recorded = null;
    toast(t('minigame.interrupted'), 'danger', 5000);
    assist = losses() >= SHOP.assistAfter;
    drawHelp();
  }
  const unguard = guardUnload(() => !!runKey && !recorded && !!loadRun(runKey));

  const finish = (won: boolean, passed = false) => {
    audio.play(won ? 'victory' : 'defeat');
    const rec = record(won);
    won = rec.won;
    const helpNow = !won && !practice && losses() === SHOP.assistAfter;
    if (helpNow) assist = true;
    drawHelp();
    if (practice) {
      const close = modal(resultCard([
        h('h2', { class: `title xl ${won ? 'gold' : ''}` }, t(won ? 'minigame.won' : 'minigame.lost')),
        h('div', { class: 'ds-row' },
          goldButton(t('common.retry'), () => { close(); void startGame(); }, { cls: 'dark' }),
          goldButton(t('common.continue'), () => { close(); go('/home'); }, { chevron: true }))]), undefined, false);
      return;
    }
    const r = rec.r!;
    const next = won ? routeForTest(country!.id, r.next) : back;
    const lostGold = !won && r.rewards.gold < 0 ? -r.rewards.gold : 0;
    const close = modal(resultCard([
      h('p', { class: 'title sm' }, t(`minigame.${game}.name`)),
      h('h2', { class: `title xl ${won ? 'gold' : ''}` }, t(won ? 'minigame.won' : 'minigame.lost')),
      h('p', {}, t(passed ? 'assist.passed' : won ? 'minigame.won_text' : 'minigame.lost_text')),
      won && r.rewards.gold > 0 ? h('p', { class: 'gold' }, t('minigame.gold_won', { n: fmt(r.rewards.gold) })) : null,
      lostGold ? h('p', { class: 'danger' }, t('minigame.gold_lost', { n: fmt(lostGold) })) : null,
      helpNow ? h('p', { class: 'gold' }, t('assist.offer')) : null,
      !won && losses() >= SHOP.pass.after ? h('p', { class: 'muted' }, t('assist.pass_hint', { n: SHOP.pass.price })) : null,
      h('div', { class: 'ds-row' },
        !won ? goldButton(t('minigame.practice_first'), () => { close(); go(`/practice/${game}`); }, { cls: 'dark' }) : null,
        !won ? goldButton(t('common.retry'), () => { close(); void startGame(); }, { cls: 'dark' }) : null,
        goldButton(t('common.continue'), () => { close(); go(next); }, { chevron: true }))]), undefined, false);
    if (!won && r.offerHint) advise('hint_offer');
  };

  void startGame();
  audio.playMusic(sample.id);
  return () => { unguard(); if (runKey) clearRun(runKey); stop?.(); clearInterval(clockTimer); cs.dispose(); };
}
