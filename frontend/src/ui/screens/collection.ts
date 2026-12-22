/**
 * Card collection (spec 05, mockup "collection" tile). Region tabs, painted landmark cards in a gold,
 * silver or bronze frame (perfect quiz / flawless conquest / conquered), the real flag on the card, and a
 * parchment panel with the country's capital, fact and local word. Locked cards are dark with a lock.
 */
import { pick, t } from '../../core/i18n';
import { go } from '../../core/router';
import { store } from '../../core/store';
import { audio } from '../../core/audio';
import { COUNTRIES, REGIONS, getCountry } from '../../data/countries';
import { engine } from '../../scenes/engine';
import { button, h, icon, svg } from '../dom';
import { flagSvg } from '../flags';
import { speak } from '../advisor';
import { assetUrl } from '../ds/assets';
import { dsIcon, goldButton } from '../ds/components';
import { countryStage } from '../ds/country-stage';

export type CardTier = 'gold' | 'silver' | 'bronze' | 'locked';

/** Frame tier: gold for a perfect quiz, silver for a conquest without failures, bronze otherwise. */
export function cardTier(id: string): CardTier {
  if (!store.state.cards.includes(id)) return 'locked';
  const p = store.state.progress[id];
  if (p?.perfect) return 'gold';
  if (p && p.failures === 0) return 'silver';
  return 'bronze';
}

/** A painted collection card (also used on the victory screen with `reveal`). */
export function collectionCard(id: string, reveal = false, onSelect?: () => void): HTMLElement {
  const c = getCountry(id);
  const tier = cardTier(id);
  const owned = tier !== 'locked';
  const n = COUNTRIES.findIndex((x) => x.id === id) + 1;
  const art = assetUrl(`cards/${id}/art`);
  const frame = assetUrl(`ui/frames/card_${owned ? tier : 'bronze'}`);
  const flag = svg(flagSvg(id, 60), 'pc-flag');
  flag.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  flag.removeAttribute('width');
  flag.removeAttribute('height');
  const el = h('article', {
    class: `wq-card pc ${tier} ${reveal ? 'reveal' : ''}`.trim(), tabIndex: 0,
    style: { '--accent': c.accent[0], '--accent2': c.accent[1] },
    'aria-label': owned ? pick(c.name) : t('collection.locked_card'),
    on: {
      click: () => { audio.play('card'); onSelect?.(); },
      keydown: (e: Event) => { if ((e as KeyboardEvent).key === 'Enter') { audio.play('card'); onSelect?.(); } },
    },
  },
  h('div', { class: 'pc-art', style: art ? { 'background-image': `url("${art}")` } : {} }),
  frame ? h('img', { class: 'pc-frame', src: frame, alt: '', draggable: 'false' }) : null,
  h('span', { class: 'pc-no' }, t('collection.number', { n: String(n).padStart(2, '0') })),
  owned ? h('span', { class: 'pc-flag-disc' }, flag) : h('span', { class: 'pc-lock' }, dsIcon('lock')),
  h('span', { class: 'pc-name' }, owned ? pick(c.name) : '?'));
  return el;
}

export default function collectionScreen(root: HTMLElement, params: { id?: string }): () => void {
  engine.hide();
  const s = store.state;
  const stage = countryStage(root, {
    country: null, title: t('collection.title'), subtitle: t('collection.count', { n: s.cards.length, total: COUNTRIES.length }),
    back: '/home', cls: 'cc',
  });
  const start = params.id ? getCountry(params.id) : COUNTRIES.find((c) => s.cards.includes(c.id)) ?? COUNTRIES[0];
  let region = start.region;
  let selected = start.id;

  const tabs = h('div', { class: 'cc-tabs', role: 'tablist', 'aria-label': t('campaign.title') });
  const cards = h('div', { class: 'cc-cards' });
  const detail = h('div', { class: 'cc-detail', 'aria-live': 'polite' });

  const renderDetail = () => {
    const c = getCountry(selected);
    const owned = s.cards.includes(c.id);
    detail.replaceChildren(...[
      h('h3', { class: 'cc-d-name' }, owned ? pick(c.name) : t('collection.locked_card')),
      owned
        ? h('dl', {},
          h('dt', {}, t('sheet.capital')), h('dd', {}, pick(c.capital)),
          h('dt', {}, t('sheet.known_for')), h('dd', {}, pick(c.fact)),
          h('dt', {}, t('sheet.local_word')), h('dd', {}, h('b', {}, c.localWord.word), ` = ${pick(c.localWord.meaning)}`))
        : h('p', { class: 'cc-d-earn' }, t('collection.earn', { country: pick(c.name) })),
      owned ? button([icon('sound'), h('span', {}, t('quiz.listen'))], () => speak(c.localWord.word), 'cc-d-listen') : null,
      owned ? goldButton(t('world.sheet'), () => go(`/sheet/${c.id}`), { cls: 'dark', chevron: true }) : null,
    ].filter((x): x is NonNullable<typeof x> => x !== null));
  };
  const renderCards = () => {
    const list = COUNTRIES.filter((c) => c.region === region);
    cards.replaceChildren(...list.map((c) => {
      const card = collectionCard(c.id, false, () => { selected = c.id; renderCards(); renderDetail(); });
      card.classList.toggle('selected', c.id === selected);
      card.setAttribute('aria-current', String(c.id === selected));
      return card;
    }));
  };
  const renderTabs = () => {
    tabs.replaceChildren(...REGIONS.map((r) => {
      const ids = COUNTRIES.filter((c) => c.region === r.id);
      const got = ids.filter((c) => s.cards.includes(c.id)).length;
      return button([h('span', {}, t(`region.${r.id}`)), h('small', {}, `${got}/${ids.length}`)], () => {
        region = r.id; selected = ids[0].id; renderTabs(); renderCards(); renderDetail();
      }, `cc-tab ${r.id === region ? 'active' : ''}`.trim(), { role: 'tab', 'aria-selected': String(r.id === region) });
    }));
  };
  renderTabs(); renderCards(); renderDetail();

  stage.main.append(tabs, cards);
  stage.side.append(detail);
  stage.actions.append(goldButton(t('menu.review'), () => go('/review'), { icon: 'check', cls: 'dark' }));
  return () => stage.dispose();
}
