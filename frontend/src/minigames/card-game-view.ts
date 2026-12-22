/**
 * Table view for Chkoba and Scopa. Tap a hand card; if several captures are possible, tap the table
 * cards to choose, then confirm. The opponent plays after a short pause. One round decides the test:
 * the player must score more points than the opponent (ties replay). Score breakdown shown at the end.
 */
import { t } from '../core/i18n';
import { audio } from '../core/audio';
import { createRng, hashSeed } from '../core/rng';
import { h, svg, button } from '../ui/dom';
import { aiMove, captureOptions, cardId, newGame, play, score, type Card, type Variant } from './cards';
import { CARD_BACK, cardSvg } from './card-art';
import type { MiniGame, MiniGameContext } from './framework';

/** Points added to the player's total when the advisor helps (about 80 % win rate in simulation). */
export const ASSIST_BONUS = 2;

export function cardGame(variant: Variant): MiniGame {
  return {
    start(ctx: MiniGameContext) {
      const rng = createRng(hashSeed(`${variant}:${Date.now()}`));
      const skill = ctx.assist ? 0 : [0.35, 0.7, 1][ctx.difficulty - 1];
      // Advisor's help: +2 points on the final count, a tie counts as a win, and the best card glows.
      const bonus = ctx.assist ? ASSIST_BONUS : 0;
      let s = newGame(variant, rng, 0);
      const tipRng = createRng(1); // tips never use the game's random stream
      let selected: Card | null = null;
      let chosen: Card[] = [];
      let timer: ReturnType<typeof setTimeout> | null = null;

      const aiHand = h('div', { class: 'hand ai' });
      const table = h('div', { class: 'table-cards' });
      const hand = h('div', { class: 'hand me' });
      const info = h('div', { class: 'row card-info' });
      const confirm = button(t('cards.capture'), () => commit(), 'primary hidden');
      const flash = h('div', { class: 'sweep-flash hidden' });
      ctx.root.append(h('div', { class: `card-table ${variant}`, style: { '--accent': ctx.accent } }, aiHand, h('div', { class: 'felt' }, table, flash), info, hand, confirm));

      const cardEl = (c: Card, cls: string, onClick?: () => void) => {
        const el = h('button', { class: `card ${cls}`, type: 'button', 'aria-label': t('cards.card', { rank: c.rank, suit: t(`cards.suit.${c.suit}`) }), on: onClick ? { click: onClick } : {} }, svg(cardSvg(c)));
        if (!onClick) el.tabIndex = -1;
        el.dataset.id = cardId(c);
        return el;
      };

      const render = () => {
        aiHand.replaceChildren(...s.hands[1].map(() => h('div', { class: 'card back' }, svg(CARD_BACK))));
        const opts = selected ? captureOptions(selected, s.table) : [];
        const capturable = new Set(opts.flat().map(cardId));
        table.replaceChildren(...s.table.map((c) => cardEl(c, `${capturable.has(cardId(c)) ? 'can' : ''} ${chosen.some((x) => cardId(x) === cardId(c)) ? 'chosen' : ''}`,
          selected && capturable.has(cardId(c)) ? () => toggle(c) : undefined)));
        const tip = ctx.assist && s.turn === 0 && !s.finished && !selected ? aiMove(s, tipRng, 1).card : null;
        // Review 2: on the player's turn, hand cards that can take something carry a gold mark, and
        // pointing at one lights the table cards it would take.
        const myTurn = s.turn === 0 && !s.finished;
        hand.replaceChildren(...s.hands[0].map((c) => {
          const takes = myTurn && !selected ? captureOptions(c, s.table).flat().map(cardId) : [];
          const el = cardEl(c, `${selected && cardId(selected) === cardId(c) ? 'selected' : ''} ${tip && cardId(tip) === cardId(c) ? 'tip' : ''} ${takes.length ? 'takes' : ''}`, myTurn ? () => pickCard(c) : undefined);
          if (takes.length) {
            const light = (on: boolean) => table.querySelectorAll<HTMLElement>('.card').forEach((x) => x.classList.toggle('preview', on && takes.includes(x.dataset.id ?? '')));
            el.addEventListener('mouseenter', () => light(true));
            el.addEventListener('mouseleave', () => light(false));
            el.addEventListener('focus', () => light(true));
            el.addEventListener('blur', () => light(false));
          }
          return el;
        }));
        info.replaceChildren(
          h('span', {}, t('cards.deck', { n: s.deck.length })),
          h('span', {}, t('cards.piles', { me: s.piles[0].cards.length, rival: s.piles[1].cards.length })),
          h('span', { class: 'gold' }, t(`cards.sweeps_${variant}`, { me: s.piles[0].sweeps, rival: s.piles[1].sweeps })));
        ctx.status(s.finished ? t('cards.round_over') : s.turn === 0 ? t('cards.your_turn') : t('cards.ai_turn'));
        confirm.classList.toggle('hidden', !(selected && chosen.length));
      };

      const pickCard = (c: Card) => {
        audio.play('card');
        selected = c;
        chosen = [];
        const opts = captureOptions(c, s.table);
        if (opts.length === 0) return commit(); // no capture possible: lay it on the table
        if (opts.length === 1) { chosen = opts[0]; return commit(); }
        render();
      };

      const toggle = (c: Card) => {
        const i = chosen.findIndex((x) => cardId(x) === cardId(c));
        if (i >= 0) chosen.splice(i, 1); else chosen.push(c);
        audio.play('click');
        render();
      };

      const commit = () => {
        if (!selected) return;
        try {
          const r = play(s, selected, chosen);
          audio.play(r.captured.length ? 'coin' : 'card');
          if (r.sweep) sweep(0);
        } catch {
          audio.play('error');
          chosen = [];
          render();
          return;
        }
        selected = null;
        chosen = [];
        render();
        next();
      };

      const sweep = (who: 0 | 1) => {
        flash.textContent = t(`cards.sweep_${variant}`) + (who === 1 ? ` — ${t('cards.opponent')}` : '');
        flash.classList.remove('hidden');
        audio.play('success');
        setTimeout(() => flash.classList.add('hidden'), 1200);
      };

      const next = () => {
        if (s.finished) return finish();
        if (s.turn === 1) timer = setTimeout(() => {
          const m = aiMove(s, rng, skill);
          const r = play(s, m.card, m.capture);
          audio.play(r.captured.length ? 'coin' : 'card');
          if (r.sweep) sweep(1);
          render();
          next();
        }, 850);
      };

      const finish = () => {
        const sc = score(s);
        const mine = sc.total[0] + bonus;
        const won = bonus ? mine >= sc.total[1] : mine > sc.total[1];
        const tie = !bonus && mine === sc.total[1];
        if (!tie) ctx.decided?.(won);
        const lines = sc.lines.map((l) => h('tr', {}, h('td', {}, t(`cards.score.${l.key}`)), h('td', { class: 'num' }, String(l.points[0])), h('td', { class: 'num' }, String(l.points[1]))));
        const panel = h('div', { class: 'panel col score-panel' },
          h('h3', { class: 'title md' }, t(tie ? 'cards.tie' : won ? 'cards.won' : 'cards.lost')),
          h('table', { class: 'score-table' }, h('thead', {}, h('tr', {}, h('th', {}), h('th', {}, t('cards.you')), h('th', {}, t('cards.opponent')))), h('tbody', {}, ...lines),
            h('tfoot', {}, bonus ? h('tr', {}, h('td', {}, t('assist.bonus_line')), h('td', { class: 'num' }, `+${bonus}`), h('td', {})) : null,
              h('tr', {}, h('th', {}, t('cards.total')), h('th', { class: 'num' }, String(mine)), h('th', { class: 'num' }, String(sc.total[1]))))),
          button(tie ? t('cards.replay') : t('common.continue'), () => {
            if (tie) { s = newGame(variant, rng, 1); panel.remove(); render(); next(); } else ctx.end(won, mine);
          }, 'primary'));
        ctx.root.querySelector('.card-table')!.append(panel);
      };

      render();
      return () => { if (timer) clearTimeout(timer); };
    },
  };
}
