/**
 * Picture lottery view: the caller's card (a flag with its country name) on the left, your 3×3 board
 * and the opponent's smaller board. Tap the matching flag before the next call.
 */
import { pick, t } from '../core/i18n';
import { audio } from '../core/audio';
import { createRng, hashSeed } from '../core/rng';
import { COUNTRIES, getCountry } from '../data/countries';
import { h, svg } from '../ui/dom';
import { flagSvg } from '../ui/flags';
import { call, current, mark, newLoteria, resolve } from './loteria';
import type { MiniGame } from './framework';

const game: MiniGame = {
  start(ctx) {
    const rng = createRng(hashSeed(`loteria:${Date.now()}`));
    const s = newLoteria(COUNTRIES.map((c) => c.id), rng);
    // Time between calls; the opponent always marks, so speed is what matters.
    const every = ctx.assist ? 4200 : [3200, 2500, 1900][ctx.difficulty - 1];
    // The opponent sometimes misses a call (more often on easy levels and with the advisor's help).
    const aiHit = ctx.assist ? 0.4 : [0.6, 0.78, 0.92][ctx.difficulty - 1];
    let timer: ReturnType<typeof setTimeout> | null = null;
    let aiTimer: ReturnType<typeof setTimeout> | null = null;
    const caller = h('div', { class: 'lt-caller', 'aria-live': 'assertive' });
    const mine = h('div', { class: 'lt-board me' });
    const theirs = h('div', { class: 'lt-board ai', 'aria-hidden': 'true' });
    const bar = h('i', {});
    ctx.root.append(h('div', { class: 'lt-wrap' },
      h('div', { class: 'lt-left' }, caller, h('div', { class: 'lt-timer' }, bar), h('small', {}, t('cards.opponent')), theirs),
      mine));

    const name = (id: string) => pick(getCountry(id).name);
    const render = () => {
      const c = current(s);
      caller.replaceChildren(...(c ? [svg(flagSvg(c, 160), 'lt-flag'), h('b', {}, name(c))] : [h('b', {}, t('minigame.loteria.ready'))]));
      mine.replaceChildren(...s.boards[0].map((id, i) => h('button', {
        type: 'button', class: `lt-cell ${s.marks[0][i] ? 'marked' : ''}`.trim(), 'aria-label': name(id), 'aria-pressed': String(s.marks[0][i]),
        on: { click: () => { if (mark(s, 0, i)) { audio.play('coin'); render(); } else audio.play('error'); } },
      }, svg(flagSvg(id, 90)), h('span', {}, name(id)))));
      theirs.replaceChildren(...s.boards[1].map((id, i) => h('span', { class: `lt-mini ${s.marks[1][i] ? 'marked' : ''}`.trim() }, svg(flagSvg(id, 40)))));
      ctx.status(t('minigame.loteria.status', { n: s.called.length, total: s.deck.length }));
    };
    const tick = () => {
      resolve(s); // marks made during the last call count now
      if (s.finished || !call(s)) return finish();
      // The opponent marks a moment into the call.
      const c = current(s)!;
      const idx = s.boards[1].indexOf(c);
      if (idx >= 0 && rng() < aiHit) aiTimer = setTimeout(() => { mark(s, 1, idx); render(); }, every * 0.55);
      audio.play('card');
      bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = `lt-count ${every}ms linear forwards`;
      render();
      timer = setTimeout(tick, every);
    };
    const finish = () => {
      resolve(s);
      render();
      timer = setTimeout(() => ctx.end(s.winner === 0, s.marks[0].filter(Boolean).length * 100), 700);
    };
    render();
    timer = setTimeout(tick, 1200);
    return () => { if (timer) clearTimeout(timer); if (aiTimer) clearTimeout(aiTimer); };
  },
};
export default game;
