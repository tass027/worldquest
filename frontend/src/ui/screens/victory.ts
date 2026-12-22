/**
 * Country conquered (spec 07, mockup "Country Conquered!" tile). The player's hero stands on the
 * country's painted stage beside the real national flag raised on a gold pole (real flags are allowed
 * here, on the map and on collection cards only), with stars, rewards, the new collection card and
 * the next destinations. Logic is unchanged: rewards were already paid by game/flow.
 */
import { fmt, pick, t } from '../../core/i18n';
import { go } from '../../core/router';
import { rankOf, store } from '../../core/store';
import { audio } from '../../core/audio';
import { getCountry, nextCountries } from '../../data/countries';
import { engine } from '../../scenes/engine';
import { h, svg } from '../dom';
import { flagSvg } from '../flags';
import { collectionCard } from './collection';
import { advise } from '../advisor';
import { assetUrl } from '../ds/assets';
import { dsIcon, goldButton } from '../ds/components';
import { countryStage } from '../ds/country-stage';
import { heroFigure } from '../ds/hero';
import { playStoryOnce } from '../story';
import { finaleOpen } from '../../game/story';
import { heroLevelProgress, heroXpOf, nextOutfit } from '../../game/hero-progress';

/** Stars for a conquest: one for the conquest, one for no failed attempts, one for a perfect quiz. */
export function conquestStars(id: string): number {
  const p = store.state.progress[id];
  if (!p?.conquered) return 0;
  return 1 + (p.failures === 0 ? 1 : 0) + (p.perfect ? 1 : 0);
}

/** The led hero's level and the next outfit it will unlock. */
function heroLine(): string {
  const id = store.state.hero.id;
  const p = heroLevelProgress(heroXpOf(store.state, id));
  const nx = nextOutfit(store.state, id);
  const hero = t(`hs.hero.${id}`);
  return nx ? t('victory.hero_next', { hero, n: p.level, outfit: t(`hs.outfits.${nx.outfit}`), level: nx.level })
    : t('victory.hero_level', { hero, n: p.level });
}

export default function victoryScreen(root: HTMLElement, params: { id: string }): () => void {
  engine.hide();
  const c = getCountry(params.id);
  const cp = store.state.progress[c.id];
  if (!cp.conquered) { go(`/world/${c.id}`); return () => undefined; }
  const next = nextCountries(c.id);
  audio.play('victory');

  const stage = countryStage(root, {
    country: c, title: t('victory.conquered'), subtitle: pick(c.name), back: '/world', cls: 'vc',
  });
  stage.el.querySelector('.cs-host')?.replaceWith(h('div', { class: 'cs-host vc-hero', 'aria-hidden': 'true' }, heroFigure(store.state.hero, { pose: 'ready' })));

  const flag = svg(flagSvg(c.id, 300), 'vc-flag');
  flag.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  flag.removeAttribute('width');
  flag.removeAttribute('height');
  const pole = assetUrl('ui/banners/pole');
  const stars = conquestStars(c.id);

  stage.main.append(
    h('div', { class: 'vc-banner', 'aria-label': pick(c.name), role: 'img' },
      pole ? h('img', { class: 'vc-pole', src: pole, alt: '' }) : h('span', { class: 'vc-pole bare' }),
      h('div', { class: 'vc-cloth' }, flag)),
    h('div', { class: 'wf-stars vc-stars', role: 'img', 'aria-label': t('wf.end.stars', { n: stars }) },
      ...[0, 1, 2].map((i) => dsIcon('star', i < stars ? 'on' : ''))),
    h('p', { class: 'vc-summary' }, t('victory.summary', { quiz: cp.bestQuiz, game: t(`minigame.${c.minigame}.name`) })),
    h('ul', { class: 'vc-rewards' },
      h('li', {}, dsIcon('trophy'), h('b', {}, fmt(store.state.cards.length)), h('span', {}, t('victory.cards'))),
      h('li', {}, dsIcon('star'), h('b', {}, t(`rank.${rankOf(store.state.xp).rank}`)), h('span', {}, t('hud.rank'))),
      h('li', {}, dsIcon('people'), h('b', {}, '+1'), h('span', {}, t('victory.ally')))),
    h('p', { class: 'vc-unlock' }, heroLine()));
  stage.side.append(collectionCard(c.id, true, () => go(`/collection/${c.id}`)));

  const finaleReady = finaleOpen(store.state.progress) && !store.state.finaleWon;
  if (finaleReady) stage.actions.append(goldButton(t('story.finale.go'), () => go('/finale'), { chevron: true, size: 'lg', cls: 'vc-finale' }));
  if (!cp.perfect) stage.actions.append(goldButton(t('victory.replay'), () => go(`/quiz/${c.id}`), { cls: 'dark' }));
  for (const n of next) stage.actions.append(goldButton(t('victory.continue_to', { country: pick(n.name) }), () => go(`/country/${n.id}`), { chevron: true, size: 'lg' }));
  if (next.length === 0) stage.actions.append(goldButton(t('victory.back_map'), () => go('/world'), { chevron: true, size: 'lg' }));

  // The freed commander thanks the hero; after the last nation, the Regent calls them to his citadel.
  let stopStory: () => void = () => undefined;
  stopStory = playStoryOnce(`outro:${c.id}`, {
    country: c.id,
    onDone: () => {
      if (finaleReady) stopStory = playStoryOnce('finale:call');
      else advise(next.length > 1 ? 'victory_branch' : 'victory', { country: pick(c.name) });
    },
  });
  return () => { stopStory(); stage.dispose(); };
}
