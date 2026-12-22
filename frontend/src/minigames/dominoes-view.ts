/**
 * Dominoes view: the line of play wraps across the table; your hand is at the bottom. Tap a
 * highlighted tile to play it (choose the end when both fit), or draw / pass when stuck.
 */
import { t } from '../core/i18n';
import { audio } from '../core/audio';
import { createRng, hashSeed } from '../core/rng';
import { button, h, svg } from '../ui/dom';
import { aiChoose, drawTile, ends, fits, pass, pips, place, playable, newDominoes, sameTile, type Tile } from './dominoes';
import type { MiniGame } from './framework';

const PIP_POS: Record<number, [number, number][]> = {
  0: [], 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]],
  5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
};

/** Ivory tile with engraved pips; horizontal for the line, vertical in the hand. */
export function tileSvg(tl: Tile, vertical: boolean, back = false): string {
  const half = (n: number, ox: number, oy: number) => PIP_POS[n].map(([x, y]) => `<circle cx="${ox + 6 + x * 9}" cy="${oy + 6 + y * 9}" r="2.6" fill="#1b1f26"/>`).join('');
  const body = back
    ? '<rect x="1" y="1" width="58" height="28" rx="4" fill="#23303e" stroke="#c9a24a" stroke-opacity=".7"/>'
    : `<rect x="1" y="1" width="58" height="28" rx="4" fill="url(#ivory)" stroke="#8c7b5c"/><line x1="30" y1="4" x2="30" y2="26" stroke="#8c7b5c"/>${half(tl[0], 1, 1)}${half(tl[1], 31, 1)}`;
  const defs = '<defs><linearGradient id="ivory" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7f1e3"/><stop offset="1" stop-color="#d9ceb5"/></linearGradient></defs>';
  return vertical
    ? `<svg viewBox="0 0 30 60" width="34" height="68">${defs}<g transform="rotate(90 15 15)">${body}</g></svg>`
    : `<svg viewBox="0 0 60 30" width="60" height="30">${defs}${body}</svg>`;
}

const game: MiniGame = {
  start(ctx) {
    const rng = createRng(hashSeed(`dominoes:${Date.now()}`));
    const skill = ctx.assist ? 1 : ctx.difficulty;
    let s = newDominoes(rng);
    const missing = new Set<number>(); // ends the opponent saw the player unable to match
    let pending: Tile | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const aiRow = h('div', { class: 'row center dom-ai' });
    const line = h('div', { class: 'dom-line' });
    const hand = h('div', { class: 'row center dom-hand' });
    const actions = h('div', { class: 'row center' });
    ctx.root.append(h('div', { class: 'col mg-col dom-table', style: { '--accent': ctx.accent } }, aiRow, h('div', { class: 'felt dom-felt' }, line), hand, actions));

    const render = () => {
      aiRow.replaceChildren(...s.hands[1].map(() => h('span', { class: 'dom-tile' }, svg(tileSvg([0, 0], true, true)))),
        h('span', { class: 'chip' }, t('minigame.dominoes.boneyard', { n: s.boneyard.length })));
      const e = ends(s);
      line.replaceChildren(
        pending && fits(s, pending).includes('L') ? button('◀', () => commit('L'), 'icon dom-end', { 'aria-label': t('minigame.dominoes.left') }) : h('span'),
        ...s.line.map((tl) => h('span', { class: `dom-tile ${tl[0] === tl[1] ? 'double' : ''}` }, svg(tileSvg(tl, tl[0] === tl[1])))),
        pending && fits(s, pending).includes('R') ? button('▶', () => commit('R'), 'icon dom-end', { 'aria-label': t('minigame.dominoes.right') }) : h('span'));
      const mine = s.turn === 0 && !s.finished;
      const can = mine ? playable(s, 0) : [];
      hand.replaceChildren(...s.hands[0].map((tl) => {
        const ok = can.some((x) => sameTile(x, tl));
        return h('button', { type: 'button', class: `dom-tile hand-tile ${ok ? 'can' : ''} ${pending && sameTile(pending, tl) ? 'selected' : ''}`, disabled: !ok,
          'aria-label': t('minigame.dominoes.tile', { a: tl[0], b: tl[1] }), on: { click: () => pick(tl) } }, svg(tileSvg(tl, true)));
      }));
      actions.replaceChildren(...(mine && !can.length
        ? [s.boneyard.length ? button(t('minigame.dominoes.draw'), () => { drawTile(s); if (e) { missing.add(e[0]); missing.add(e[1]); } audio.play('card'); render(); }, 'primary')
          : button(t('minigame.dominoes.pass'), () => { pass(s); after(); }, 'primary')]
        : []));
      ctx.status(s.finished ? '' : mine ? t('cards.your_turn') : t('cards.ai_turn'));
    };

    function pick(tl: Tile): void {
      const sides = fits(s, tl);
      audio.play('click');
      const e = ends(s)!;
      if (sides.length === 1 || e[0] === e[1]) { pending = tl; commit(sides[0]); return; }
      pending = tl;
      render();
    }

    function commit(side: 'L' | 'R'): void {
      if (!pending) return;
      place(s, pending, side);
      pending = null;
      audio.play('card');
      after();
    }

    function after(): void {
      render();
      if (s.finished) return finish();
      if (s.turn === 1) timer = setTimeout(aiTurn, 750);
    }

    function aiTurn(): void {
      const mv = aiChoose(s, skill, rng, missing);
      if (mv) { place(s, mv.tile, mv.side); audio.play('card'); }
      else if (drawTile(s)) { render(); timer = setTimeout(aiTurn, 450); return; }
      else pass(s);
      after();
    }

    function finish(): void {
      const mine = s.hands[0].reduce((a, x) => a + pips(x), 0);
      if (s.winner === null) { // blocked tie: replay a new hand
        ctx.status(t('minigame.dominoes.tie'));
        timer = setTimeout(() => { s = newDominoes(rng); after(); }, 1400);
        return;
      }
      ctx.status(s.blocked ? t('minigame.dominoes.blocked', { n: mine }) : '');
      setTimeout(() => ctx.end(s.winner === 0, Math.max(0, 100 - mine)), 900);
    }

    after();
    return () => { if (timer) clearTimeout(timer); };
  },
};
export default game;
