/**
 * Shogi view: wooden 9×9 board with pentagonal pieces (kanji + a small translated letter for
 * newcomers). Tap a piece, then a highlighted square; tap a piece in hand to drop it. When promotion
 * is optional you choose. The opponent thinks after a short pause. Board coordinates follow shogi
 * notation (files 9→1 left to right, ranks a–i top to bottom).
 */
import { t } from '../core/i18n';
import { audio } from '../core/audio';
import { createRng, hashSeed } from '../core/rng';
import { button, h, modal, svg } from '../ui/dom';
import { HAND_ORDER, KANJI, aiMove, inCheck, legalMoves, makeMove, newShogi, type Move, type PType, type Piece, type ShogiState } from './shogi';
import type { MiniGame } from './framework';

const MAX_PLY = 300;

function pieceSvg(p: Piece): string {
  const k = KANJI[p.t][p.pro ? 1 : 0];
  const color = p.pro ? '#b03a3a' : '#1b1f26';
  return `<svg viewBox="0 0 40 44" aria-hidden="true"><path d="M20 2L34 9 38 42H2L6 9z" fill="url(#wood)" stroke="#6b4f2a" stroke-width="1.2"/>
  <defs><linearGradient id="wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3dca6"/><stop offset="1" stop-color="#c9a46a"/></linearGradient></defs>
  <text x="20" y="31" text-anchor="middle" font-size="19" font-family="'Noto Serif JP','Yu Mincho','Hiragino Mincho ProN',serif" fill="${color}">${k}</text></svg>`;
}

const game: MiniGame = {
  start(ctx) {
    const rng = createRng(hashSeed(`shogi:${Date.now()}`));
    let s: ShogiState = newShogi();
    let legal: Move[] = legalMoves(s);
    let sel: { from: [number, number] | null; drop?: Exclude<PType, 'K'> } | null = null;
    let last: Move | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let showLetters = true;

    const board = h('div', { class: 'shogi-board', role: 'grid', 'aria-label': t('minigame.shogi.name') });
    const handAi = h('div', { class: 'shogi-hand ai' });
    const handMe = h('div', { class: 'shogi-hand me' });
    const toggle = button(t('minigame.shogi.letters'), () => { showLetters = !showLetters; render(); }, 'ghost sm');
    // Piece guide: hovering, focusing or selecting a piece shows its name and how it moves.
    const info = h('div', { class: 'shogi-info', 'aria-live': 'polite' }, h('p', { class: 'muted' }, t('minigame.shogi.info_hint')));
    const describe = (p: Piece) => {
      const key = p.pro ? (p.t === 'R' || p.t === 'B' ? `+${p.t}` : '+G') : p.t;
      info.replaceChildren(pieceEl({ ...p, side: 0 }), h('div', {},
        h('b', {}, t(`minigame.shogi.piece.${key}.name`)), h('p', {}, t(`minigame.shogi.piece.${key}.moves`))));
    };
    ctx.root.append(h('div', { class: 'shogi-wrap' }, h('div', { class: 'col shogi-side' }, handAi, info, toggle), board, handMe));

    const pieceEl = (p: Piece) => h('span', { class: `shogi-piece ${p.side === 1 ? 'gote' : ''}` }, svg(pieceSvg(p)),
      showLetters ? h('small', { class: 'shogi-letter' }, t(`minigame.shogi.p.${p.pro ? `+${p.t}` : p.t}`)) : null);

    const render = () => {
      const dests = sel ? legal.filter((m) => (sel!.drop ? m.drop === sel!.drop : m.from && m.from[0] === sel!.from![0] && m.from[1] === sel!.from![1])) : [];
      const check = inCheck(s, s.turn);
      const cells: HTMLElement[] = [];
      for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
        const p = s.board[r][c];
        const isDest = dests.some((m) => m.to[0] === r && m.to[1] === c);
        const mine = p && p.side === 0 && s.turn === 0;
        const isSel = sel?.from && sel.from[0] === r && sel.from[1] === c;
        const isLast = last && ((last.to[0] === r && last.to[1] === c) || (last.from && last.from[0] === r && last.from[1] === c));
        const kingInCheck = check && p?.t === 'K' && p.side === s.turn;
        cells.push(h('button', {
          type: 'button', class: `shogi-sq ${isDest ? 'dest' : ''} ${isSel ? 'sel' : ''} ${isLast ? 'last' : ''} ${kingInCheck ? 'check' : ''} ${(r === 3 || r === 6) && (c === 3 || c === 6) ? 'star' : ''}`,
          'aria-label': `${9 - c}${'abcdefghi'[r]}`,
          on: { click: () => onSquare(r, c), pointerenter: () => { if (p) describe(p); }, focus: () => { if (p) describe(p); } }, disabled: s.turn !== 0 || (!isDest && !mine),
        }, p ? pieceEl(p) : null));
      }
      board.replaceChildren(...cells);
      const hand = (side: 0 | 1, el: HTMLElement) => el.replaceChildren(h('span', { class: 'title sm' }, t(side === 0 ? 'cards.you' : 'cards.opponent')),
        ...HAND_ORDER.filter((tp) => s.hands[side][tp] > 0).map((tp) => h('button', {
          type: 'button', class: `shogi-held ${sel?.drop === tp && side === 0 ? 'sel' : ''}`, disabled: side !== 0 || s.turn !== 0,
          on: { click: () => { sel = { from: null, drop: tp }; audio.play('click'); render(); describe({ t: tp, side, pro: false }); }, pointerenter: () => describe({ t: tp, side, pro: false }) },
        }, pieceEl({ t: tp, side, pro: false }), h('b', { class: 'num' }, `×${s.hands[side][tp]}`))));
      hand(1, handAi); hand(0, handMe);
      ctx.status(check ? t('minigame.shogi.check') : s.turn === 0 ? t('cards.your_turn') : t('cards.ai_turn'));
    };

    function onSquare(r: number, c: number): void {
      const p = s.board[r][c];
      const options = sel ? legal.filter((m) => m.to[0] === r && m.to[1] === c && (sel!.drop ? m.drop === sel!.drop : m.from && m.from[0] === sel!.from![0] && m.from[1] === sel!.from![1])) : [];
      if (options.length === 1) return play(options[0]);
      if (options.length === 2) { // promotion is optional: ask
        const close = modal(h('div', { class: 'col' }, h('h2', { class: 'title md' }, t('minigame.shogi.promote_q')),
          h('div', { class: 'row' }, button(t('minigame.shogi.keep'), () => { close(); play(options.find((m) => !m.promote)!); }),
            button(t('minigame.shogi.promote'), () => { close(); play(options.find((m) => m.promote)!); }, 'primary'))), undefined, false);
        return;
      }
      if (p && p.side === 0) { sel = { from: [r, c] }; audio.play('click'); render(); }
    }

    function play(m: Move): void {
      const capture = !m.drop && s.board[m.to[0]][m.to[1]];
      s = makeMove(s, m);
      last = m; sel = null;
      audio.play(capture ? 'fire' : 'card');
      after();
    }

    function after(): void {
      legal = legalMoves(s);
      render();
      if (!legal.length) { setTimeout(() => ctx.end(s.turn === 1), 900); return; }
      if (s.ply >= MAX_PLY) { ctx.status(t('minigame.shogi.draw')); timer = setTimeout(() => { s = newShogi(); last = null; after(); }, 1500); return; }
      if (s.turn === 1) timer = setTimeout(() => { const m = aiMove(s, ctx.difficulty, rng, ctx.assist ? 8 : undefined); if (m) play(m); }, 350);
    }

    after();
    return () => { if (timer) clearTimeout(timer); };
  },
};
export default game;
