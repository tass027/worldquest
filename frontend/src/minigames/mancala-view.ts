/**
 * Mancala view: two rows of carved pits on a wooden board with a store at each end. Tap one of your
 * pits (bottom row) to sow; the opponent answers after a short pause. More seeds than the opponent wins.
 */
import { t } from '../core/i18n';
import { audio } from '../core/audio';
import { createRng, hashSeed } from '../core/rng';
import { h } from '../ui/dom';
import { aiPit, legal, newMancala, ownPits, score, sow, STORE, type MancalaState } from './mancala';
import type { MiniGame } from './framework';

const game: MiniGame = {
  start(ctx) {
    const rng = createRng(hashSeed(`mancala:${Date.now()}`));
    const skill = ctx.assist ? 0 : ctx.difficulty;
    let s: MancalaState = newMancala();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const seeds = (n: number) => h('span', { class: 'mc-seeds', 'aria-hidden': 'true' },
      ...Array.from({ length: Math.min(n, 12) }, (_, k) => h('i', { style: { '--k': String(k) } })));
    const pit = (i: number, mine: boolean) => h('button', {
      type: 'button', class: `mc-pit ${mine && s.turn === 0 && legal(s).includes(i) ? 'can' : ''}`.trim(),
      'aria-label': t('minigame.mancala.pit', { n: s.pits[i] }), disabled: !(mine && s.turn === 0 && legal(s).includes(i)),
      on: { click: () => play(i) },
    }, seeds(s.pits[i]), h('b', {}, String(s.pits[i])));
    const store = (i: number, label: string) => h('div', { class: 'mc-store', 'aria-label': `${label}: ${s.pits[i]}` }, seeds(s.pits[i]), h('b', {}, String(s.pits[i])), h('small', {}, label));
    const board = h('div', { class: 'mc-board' });
    ctx.root.append(h('div', { class: 'col mg-col center' }, board));

    const render = () => {
      board.replaceChildren(
        store(STORE[1], t('cards.opponent')),
        h('div', { class: 'mc-rows' },
          h('div', { class: 'mc-row ai' }, ...ownPits(1).reverse().map((i) => pit(i, false))),
          h('div', { class: 'mc-row me' }, ...ownPits(0).map((i) => pit(i, true)))),
        store(STORE[0], t('cards.you')));
      const [p, a] = score(s);
      ctx.status(s.finished ? t('minigame.mancala.final', { me: p, rival: a }) : s.turn === 0 ? t('cards.your_turn') : t('cards.ai_turn'));
    };
    const after = () => {
      render();
      if (s.lastCapture) audio.play('coin');
      if (s.finished) {
        const [p, a] = score(s);
        audio.play(p > a ? 'success' : 'error');
        timer = setTimeout(() => ctx.end(p > a || (!!ctx.assist && p === a), p), 900);
        return;
      }
      if (s.turn === 1) timer = setTimeout(() => { s = sow(s, aiPit(s, skill as 0 | 1 | 2 | 3, rng)); audio.play('card'); after(); }, 750);
    };
    const play = (i: number) => {
      if (s.turn !== 0 || !legal(s).includes(i)) return;
      audio.play('card');
      s = sow(s, i);
      after();
    };
    render();
    return () => { if (timer) clearTimeout(timer); };
  },
};
export default game;
