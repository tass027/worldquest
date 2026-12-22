/**
 * Country screen: the three challenges of a country on one page (battle, quiz, traditional game),
 * with the country's host, its painted landscape and the conquest progress (0/3 to 3/3). Challenges
 * are taken in order; finished ones show a check and the next one glows. Route: /country/:id.
 */
import { pick, t } from '../../core/i18n';
import { go } from '../../core/router';
import { store } from '../../core/store';
import { audio } from '../../core/audio';
import { getCountry } from '../../data/countries';
import { nextTest, stateOf, TEST_ORDER, type TestKind } from '../../game/progression';
import { routeForTest } from '../../game/flow';
import { engine } from '../../scenes/engine';
import { h, svg } from '../dom';
import { countryStage } from '../ds/country-stage';
import { challengeArt } from '../ds/cs-art';
import { dsIcon, goldButton, ornateFrame } from '../ds/components';
import { playStoryOnce } from '../story';

export default function countryScreen(root: HTMLElement, params: { id: string }): () => void {
  engine.hide();
  const c = getCountry(params.id);
  const cp = store.state.progress[c.id];
  const conquered = stateOf(store.state.progress, c.id) === 'conquered';
  const next = cp ? nextTest(cp) : 'battle';
  const done = TEST_ORDER.filter((k) => cp?.tests[k]).length;
  const stage = countryStage(root, {
    country: c, title: pick(c.name), subtitle: t('cs.hub_sub'), back: `/world/${c.id}`, cls: 'cs-hub',
  });

  const card = (kind: TestKind) => {
    const finished = !!cp?.tests[kind];
    const current = kind === next;
    const art = kind === 'minigame' ? c.minigame : kind;
    const title = kind === 'minigame' ? t(`minigame.${c.minigame}.name`) : t(`cs.${kind}`);
    const desc = kind === 'minigame' ? t('cs.minigame_desc') : t(`cs.${kind}_desc`);
    const label = finished ? t('cs.done') : kind === 'quiz' ? t('cs.start') : t('common.play');
    const btn = goldButton(label, () => { audio.play('whoosh'); go(routeForTest(c.id, kind)); }, { cls: 'cs-card-btn', disabled: !current });
    return ornateFrame([
      h('div', { class: 'cs-card-art' }, svg(challengeArt(art))),
      h('h2', { class: 'cs-card-title' }, title),
      h('p', { class: 'cs-card-desc' }, desc),
      finished ? h('span', { class: 'cs-card-check', 'aria-label': t('cs.done') }, dsIcon('check')) : null,
      !finished && !current ? h('span', { class: 'cs-card-lock', 'aria-label': t('cs.locked') }, dsIcon('lock')) : null,
      btn,
    ], { cls: `cs-card ${finished ? 'finished' : ''} ${current ? 'current' : ''}`.trim(), tag: 'section', label: title });
  };

  stage.main.append(
    h('div', { class: 'cs-cards' }, ...TEST_ORDER.map(card)),
    h('div', { class: 'cs-progress', role: 'status' }, dsIcon('star'), h('b', {}, t('cs.progress', { n: done, total: TEST_ORDER.length }))));
  if (conquered) stage.actions.append(goldButton(t('world.view_card'), () => go(`/collection/${c.id}`), { chevron: true }));
  audio.playMusic(c.id);
  // First visit: the country's commander, still under the Regent's Veil, meets the player's hero.
  const stopStory = conquered ? null : playStoryOnce(`intro:${c.id}`, { country: c.id });
  return () => { stopStory?.(); stage.dispose(); };
}
