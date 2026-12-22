/**
 * Mini-game hall (user request): every mini-game the player has already opened (its country is
 * available or conquered) can be replayed freely here as practice, with no effect on the campaign.
 */
import { pick, t } from '../../core/i18n';
import { go } from '../../core/router';
import { store } from '../../core/store';
import { engine } from '../../scenes/engine';
import { COUNTRIES, type Country, type MiniGameId } from '../../data/countries';
import { stateOf } from '../../game/progression';
import { h } from '../dom';
import { assetUrl } from '../ds/assets';
import { dsIcon, goldButton, ornateFrame } from '../ds/components';
import { hud } from '../hud';

/** Mini-games in campaign order, each with the countries that host it. */
export function arcadeGames(): { game: MiniGameId; countries: Country[]; open: boolean }[] {
  const out = new Map<MiniGameId, Country[]>();
  for (const c of COUNTRIES) out.set(c.minigame, [...(out.get(c.minigame) ?? []), c]);
  return [...out].map(([game, countries]) => ({
    game, countries,
    open: countries.some((c) => stateOf(store.state.progress, c.id) !== 'locked'),
  }));
}

const GAME_ART: Partial<Record<string, string>> = { chkoba: 'minigames/cards/table', petanque: 'minigames/petanque/court', penalty: 'minigames/penalty/stadium' };

export default function arcadeScreen(root: HTMLElement): () => void {
  engine.hide();
  const top = hud({ title: t('arcade.title'), back: '/home' });
  const games = arcadeGames();
  const tiles = games.map(({ game, countries, open }) => {
    // The game's own painting when there is one (card table, court, stadium), else the country card.
    const art = assetUrl(GAME_ART[game] ?? '') ?? assetUrl(`cards/${countries[0].id}/art`);
    return ornateFrame([
      h('div', { class: 'ar-art', style: art ? { 'background-image': `url("${art}")` } : {} }, open ? null : h('span', { class: 'ar-lock' }, dsIcon('shield'))),
      h('b', { class: 'ar-name' }, t(`minigame.${game}.name`)),
      h('small', { class: 'ar-where' }, countries.map((c) => pick(c.name)).join(' · ')),
      open
        ? goldButton(t('arcade.play'), () => go(`/practice/${game}`), { chevron: true })
        : h('p', { class: 'ar-locked' }, t('arcade.locked', { country: pick(countries[0].name) })),
    ], { cls: `ar-tile ${open ? '' : 'locked'}`.trim() });
  });
  const openCount = games.filter((g) => g.open).length;
  root.append(h('section', { class: 'screen arcade' }, top.el, h('div', { class: 'scroll center-col ar-body' },
    h('p', { class: 'ar-intro' }, t('arcade.intro', { n: openCount, total: games.length })),
    h('div', { class: 'ar-grid' }, ...tiles))));
  return () => top.dispose();
}
