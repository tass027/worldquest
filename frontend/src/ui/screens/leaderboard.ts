/** Seasonal leaderboard (spec §4.11): top 100 commanders by score; seasons reset every quarter. */
import { fmt, t } from '../../core/i18n';
import { go } from '../../core/router';
import { isLoggedIn, leaderboard, username, type LeaderRow } from '../../core/api';
import { engine } from '../../scenes/engine';
import { seasonOf } from '../../game/daily';
import { button, h, icon } from '../dom';
import { assetUrl } from '../ds/assets';
import { hud } from '../hud';

export default function leaderboardScreen(root: HTMLElement): () => void {
  engine.hide();
  const current = seasonOf();
  let season = current;
  const top = hud({ title: t('leaderboard.title'), back: '/home' });
  const table = h('div', { class: 'lb-body' }, h('div', { class: 'spinner' }));
  const seasons = h('div', { class: 'segmented' });
  // Painted podium (spec 08): top three commanders stand on the silver, gold and bronze steps.
  const podiumUrl = assetUrl('ui/podium');
  const podium = h('div', { class: `lb-podium ${podiumUrl ? 'painted' : ''}`.trim(), style: podiumUrl ? { 'background-image': `url("${podiumUrl}")` } : {} });
  const renderPodium = (rows: LeaderRow[]) => podium.replaceChildren(...[2, 1, 3].map((rank) => {
    const r = rows.find((x) => x.rank === rank);
    return h('div', { class: `lb-step s${rank}` },
      h('span', { class: 'lb-step-rank' }, String(rank)),
      h('b', { class: 'lb-step-name' }, r ? r.username : '—'),
      h('span', { class: 'lb-step-score' }, r ? fmt(r.score) : ''));
  }));
  renderPodium([]);

  const renderSeasons = () => seasons.replaceChildren(...[current, current - 1, current - 2].filter((n) => n >= 1).map((n) =>
    button(t('leaderboard.season', { n }), () => { season = n; renderSeasons(); void load(); }, n === season ? 'selected' : '')));

  async function load(): Promise<void> {
    table.replaceChildren(h('div', { class: 'spinner' }));
    let rows: LeaderRow[];
    try { rows = await leaderboard(season); } catch {
      table.replaceChildren(h('div', { class: 'lb-offline col center' }, icon('globe'), h('p', {}, t('leaderboard.offline')),
        h('div', { class: 'row center' }, button(t('common.retry'), () => void load()), button(t('leaderboard.play'), () => go('/world'), 'primary'))));
      return;
    }
    const me = username();
    renderPodium(rows);
    table.replaceChildren(rows.length
      ? h('table', { class: 'lb-table' },
        h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, t('leaderboard.commander')), h('th', {}, t('leaderboard.conquered')), h('th', {}, t('leaderboard.score')))),
        h('tbody', {}, ...rows.map((r) => h('tr', { class: r.username === me ? 'me' : r.rank <= 3 ? `podium p${r.rank}` : '' },
          h('td', { class: 'num' }, String(r.rank)), h('td', {}, r.username), h('td', { class: 'num' }, `${r.conquered}/12`), h('td', { class: 'num gold' }, fmt(r.score))))))
      : h('p', { class: 'muted center' }, t('leaderboard.empty')));
  }

  renderSeasons();
  void load();
  root.append(h('section', { class: 'screen leaderboard' }, top.el, h('div', { class: 'scroll center-col' },
    podium,
    h('div', { class: 'panel lb-card col' }, seasons, table,
      isLoggedIn() ? null : h('div', { class: 'row' }, h('p', { class: 'muted grow' }, t('leaderboard.join')), button(t('account.login'), () => go('/account'), 'primary'))))));
  return () => top.dispose();
}
