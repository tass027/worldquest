/**
 * Senet view: a faience-and-wood board of 3×10 squares following the S-shaped track, with the
 * special houses marked by original glyphs. Throw the four sticks, then tap a highlighted piece.
 */
import { t } from '../core/i18n';
import { audio } from '../core/audio';
import { createRng, hashSeed } from '../core/rng';
import { button, h, svg } from '../ui/dom';
import { BEAUTY, OFF, REBIRTH, WATER, aiPick, applyMove, cellOf, endTurn, legalMoves, newSenet, throwSticks, type SenetMove } from './senet';
import type { MiniGame } from './framework';

const GLYPH: Record<number, string> = {
  [REBIRTH]: '<circle cx="12" cy="8" r="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 13v9M7 17h10" stroke="currentColor" stroke-width="2"/>',
  [BEAUTY]: '<path d="M12 3v18M8 7h8M7 21h10" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="12" cy="5" r="2" fill="currentColor"/>',
  [WATER]: '<path d="M2 9q3-3 5 0t5 0 5 0 5 0M2 15q3-3 5 0t5 0 5 0 5 0" stroke="currentColor" stroke-width="2" fill="none"/>',
  28: '<path d="M7 5v14M12 5v14M17 5v14" stroke="currentColor" stroke-width="2"/>',
  29: '<path d="M9 5v14M15 5v14" stroke="currentColor" stroke-width="2"/>',
  30: '<circle cx="12" cy="12" r="6" fill="currentColor"/><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor"/>',
};
const PIECE = ['<svg viewBox="0 0 24 24"><path d="M12 3L19 21H5z" fill="url(#pc0)" stroke="#5c4a32"/><defs><linearGradient id="pc0" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbf3df"/><stop offset="1" stop-color="#c9b48a"/></linearGradient></defs></svg>',
  '<svg viewBox="0 0 24 24"><path d="M6 4h12l-3 8 3 8H6l3-8z" fill="url(#pc1)" stroke="#0e1f33"/><defs><linearGradient id="pc1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4f8fc0"/><stop offset="1" stop-color="#1f4a72"/></linearGradient></defs></svg>'];

const game: MiniGame = {
  start(ctx) {
    const rng = createRng(hashSeed(`senet:${Date.now()}`));
    const skill = ctx.assist ? 0 : [0.3, 0.65, 0.95][ctx.difficulty - 1];
    const s = newSenet();
    let roll: number | null = null;
    let moves: SenetMove[] = [];
    let timer: ReturnType<typeof setTimeout> | null = null;

    const board = h('div', { class: 'senet-board', role: 'grid' });
    const sticks = h('div', { class: 'senet-sticks', 'aria-live': 'polite' });
    const throwBtn = button(t('minigame.senet.throw'), () => doThrow(), 'primary');
    const off = h('div', { class: 'row senet-off' });
    ctx.root.append(h('div', { class: 'col mg-col center senet-wrap' }, board, h('div', { class: 'row center' }, sticks, throwBtn), off));

    const render = () => {
      const cells: HTMLElement[] = [];
      for (let sq = 1; sq <= 30; sq++) {
        const { row, col } = cellOf(sq);
        const who = s.pos[0].includes(sq) ? 0 : s.pos[1].includes(sq) ? 1 : -1;
        const mv = moves.find((m) => m.from === sq);
        const el = h('button', {
          type: 'button', class: `senet-sq ${GLYPH[sq] ? 'house' : ''} ${mv && s.turn === 0 ? 'can' : ''} ${moves.some((m) => m.to === sq) && s.turn === 0 ? 'dest' : ''}`,
          style: { 'grid-row': String(row + 1), 'grid-column': String(col + 1) }, disabled: !(mv && s.turn === 0),
          'aria-label': t('minigame.senet.square', { n: sq }), on: { click: () => mv && choose(mv) },
        }, GLYPH[sq] ? svg(`<svg viewBox="0 0 24 24" class="glyph">${GLYPH[sq]}</svg>`) : h('span', { class: 'sq-n num' }, String(sq)),
        who >= 0 ? h('span', { class: `senet-piece p${who}` }, svg(PIECE[who])) : null);
        cells.push(el);
      }
      board.replaceChildren(...cells);
      const borne = [s.pos[0].filter((p) => p === OFF).length, s.pos[1].filter((p) => p === OFF).length];
      off.replaceChildren(h('span', { class: 'chip' }, t('minigame.senet.borne', { me: borne[0], rival: borne[1] })));
      (throwBtn as HTMLButtonElement).disabled = !(s.turn === 0 && roll === null && s.winner === null);
      ctx.status(s.turn === 0 ? t('cards.your_turn') : t('cards.ai_turn'));
    };

    const showSticks = (n: number) => {
      const flats = n === 5 ? 0 : n;
      sticks.replaceChildren(...[0, 1, 2, 3].map((i) => h('i', { class: `stick ${i < flats ? 'flat' : ''}` })), h('b', { class: 'num gold' }, String(n)));
    };

    function doThrow(): void {
      roll = throwSticks(rng);
      showSticks(roll);
      audio.play('tick');
      moves = legalMoves(s, roll);
      if (!moves.length) { timer = setTimeout(() => { endTurn(s, roll!); roll = null; moves = []; next(); }, 900); }
      render();
    }

    function choose(m: SenetMove): void {
      applyMove(s, m);
      audio.play(m.swap ? 'fire' : m.to === OFF ? 'success' : 'card');
      endTurn(s, roll!);
      roll = null; moves = [];
      next();
    }

    function next(): void {
      render();
      if (s.winner !== null) { setTimeout(() => ctx.end(s.winner === 0), 900); return; }
      if (s.turn === 1) timer = setTimeout(aiTurn, 800);
    }

    function aiTurn(): void {
      const n = throwSticks(rng);
      showSticks(n);
      const m = aiPick(s, legalMoves(s, n), skill, rng);
      timer = setTimeout(() => {
        if (m) { applyMove(s, m); audio.play(m.swap ? 'fire' : 'card'); }
        endTurn(s, n);
        next();
      }, 650);
    }

    next();
    return () => { if (timer) clearTimeout(timer); };
  },
};
export default game;
