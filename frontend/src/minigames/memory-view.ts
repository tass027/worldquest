/**
 * Pairs view: a grid of cards that flip in 3D (CSS) to reveal country flags. Matching a pair also
 * shows the country name, so the game doubles as a flag-learning exercise.
 */
import { pick, t } from '../core/i18n';
import { audio } from '../core/audio';
import { createRng, hashSeed } from '../core/rng';
import { COUNTRIES, getCountry } from '../data/countries';
import { assetUrl } from '../ui/ds/assets';
import { h, svg } from '../ui/dom';
import { flagSvg } from '../ui/flags';
import { flip, hideOpen, isOver, isWon, newPairs } from './memory';
import type { MiniGame } from './framework';

const BACK = `<svg viewBox="0 0 60 80" aria-hidden="true"><rect width="60" height="80" rx="4" fill="#1a212b"/>
<rect x="4" y="4" width="52" height="72" rx="3" fill="none" stroke="#c9a24a" stroke-opacity=".6"/>
<path d="M30 22l6 12 13 2-9 9 2 13-12-6-12 6 2-13-9-9 13-2z" fill="none" stroke="#c9a24a" stroke-width="1.5"/></svg>`;

const game: MiniGame = {
  start(ctx) {
    const backUrl = assetUrl('minigames/memory/back'); // painted card back, vector fallback
    const rng = createRng(hashSeed(`pairs:${Date.now()}`));
    const s = newPairs(COUNTRIES.map((c) => c.id), ctx.assist ? 1 : ctx.difficulty, rng);
    if (ctx.assist) s.maxMoves += 8; // advisor's help: more moves
    let timer: ReturnType<typeof setTimeout> | null = null;
    let ended = false;
    const grid = h('div', { class: `pairs-grid n${s.cards.length}` });
    const caption = h('p', { class: 'pairs-caption muted', 'aria-live': 'polite' });
    ctx.root.append(h('div', { class: 'col mg-col center' }, grid, caption));

    const els = s.cards.map((c) => {
      const el = h('button', { type: 'button', class: 'pair', 'aria-label': t('minigame.memory.card', { n: c.id + 1 }), on: { click: () => onFlip(c.id) } },
        h('span', { class: 'pair-inner' }, h('span', { class: 'pair-back' }, backUrl ? h('img', { src: backUrl, alt: '', draggable: 'false' }) : svg(BACK)), h('span', { class: 'pair-face' }, svg(flagSvg(c.face, 120)))));
      grid.append(el);
      return el;
    });

    const render = () => {
      s.cards.forEach((c, i) => { els[i].classList.toggle('up', c.up || c.matched); els[i].classList.toggle('matched', c.matched); });
      ctx.status(t('minigame.memory.status', { found: s.found, pairs: s.pairs, moves: s.moves, max: s.maxMoves }));
    };

    function onFlip(id: number): void {
      const r = flip(s, id);
      if (r === 'ignored') return;
      audio.play('card');
      if (r === 'match') {
        audio.play('success');
        caption.textContent = pick(getCountry(s.cards[id].face).name);
      }
      if (r === 'miss') timer = setTimeout(() => { hideOpen(s); render(); finishIfOver(); }, 850);
      render();
      if (r !== 'miss') finishIfOver();
    }

    function finishIfOver(): void {
      if (ended || !isOver(s)) return;
      ended = true;
      setTimeout(() => ctx.end(isWon(s), s.found * 100 + (s.maxMoves - s.moves) * 20), 500);
    }

    render();
    return () => { if (timer) clearTimeout(timer); };
  },
};
export default game;
