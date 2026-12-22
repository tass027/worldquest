/**
 * Fishing card games on the 40-card Latin deck: Chkoba (Tunisia) and Scopa (Italy). Pure rules, tested.
 *
 * Shared rules (faithful to the traditional games):
 *  - Suits: coins, cups, swords, clubs; ranks 1–7 and three face cards valued 8, 9, 10.
 *  - Deal 3 cards each and 4 face-up on the table; re-deal 3 each when both hands are empty.
 *  - Playing a card captures a table card of equal value; if none matches, it may capture a set of
 *    cards whose values sum to it. A single matching card must be taken over a sum.
 *  - Clearing the table is a "chkobba"/"scopa" (1 point), except with the very last card of the deal.
 *  - When the deck is exhausted, the last player to capture takes the remaining table cards.
 * Round scoring:
 *  - Chkoba: most cards, most coins (dinari), the 7 of coins (haya), most 7s (bermila; 6s break ties), chkobbas.
 *  - Scopa:  most cards, most coins, the 7 of coins (settebello), primiera, scope.
 */
import { shuffle, type Rng } from '../core/rng';

export type Suit = 'coins' | 'cups' | 'swords' | 'clubs';
export const SUITS: Suit[] = ['coins', 'cups', 'swords', 'clubs'];
export interface Card { suit: Suit; rank: number } // rank 1..10 (8,9,10 = face cards)
export type Variant = 'chkoba' | 'scopa';
export type Player = 0 | 1; // 0 = human, 1 = opponent

export const cardId = (c: Card) => `${c.suit}-${c.rank}`;

export function newDeck(rng: Rng): Card[] {
  const d: Card[] = [];
  for (const suit of SUITS) for (let rank = 1; rank <= 10; rank++) d.push({ suit, rank });
  return shuffle(d, rng);
}

/** All capture options for a played card. Single-card matches take priority over sums. */
export function captureOptions(card: Card, table: Card[]): Card[][] {
  const singles = table.filter((c) => c.rank === card.rank).map((c) => [c]);
  if (singles.length) return singles;
  const out: Card[][] = [];
  const n = table.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    let sum = 0;
    const set: Card[] = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) { sum += table[i].rank; set.push(table[i]); }
    if (sum === card.rank && set.length > 1) out.push(set);
  }
  return out;
}

export interface Pile { cards: Card[]; sweeps: number }

export interface CardGameState {
  variant: Variant;
  deck: Card[];
  table: Card[];
  hands: [Card[], Card[]];
  piles: [Pile, Pile];
  turn: Player;
  lastCapture: Player | null;
  finished: boolean;
}

export function newGame(variant: Variant, rng: Rng, first: Player = 0): CardGameState {
  const deck = newDeck(rng);
  const s: CardGameState = {
    variant, deck, table: [], hands: [[], []], piles: [{ cards: [], sweeps: 0 }, { cards: [], sweeps: 0 }],
    turn: first, lastCapture: null, finished: false,
  };
  s.table = s.deck.splice(0, 4);
  deal(s);
  return s;
}

function deal(s: CardGameState): void {
  s.hands[0] = s.deck.splice(0, 3);
  s.hands[1] = s.deck.splice(0, 3);
}

export interface MoveResult { captured: Card[]; sweep: boolean }

/** Plays `card` from the current player's hand; `capture` must be one of captureOptions or empty. */
export function play(s: CardGameState, card: Card, capture: Card[] = []): MoveResult {
  if (s.finished) throw new Error('Game over');
  const hand = s.hands[s.turn];
  const hi = hand.findIndex((c) => cardId(c) === cardId(card));
  if (hi < 0) throw new Error('Card not in hand');
  const options = captureOptions(card, s.table);
  const valid = capture.length === 0
    ? options.length === 0
    : options.some((o) => o.length === capture.length && o.every((c) => capture.some((x) => cardId(x) === cardId(c))));
  if (!valid) throw new Error('Illegal capture');
  hand.splice(hi, 1);
  const me = s.turn;
  let sweep = false;
  if (capture.length) {
    const ids = new Set(capture.map(cardId));
    s.table = s.table.filter((c) => !ids.has(cardId(c)));
    s.piles[me].cards.push(card, ...capture);
    s.lastCapture = me;
    const lastCardOfGame = s.deck.length === 0 && s.hands[0].length === 0 && s.hands[1].length === 0;
    if (s.table.length === 0 && !lastCardOfGame) {
      s.piles[me].sweeps++;
      sweep = true;
    }
  } else {
    s.table.push(card);
  }
  s.turn = (1 - me) as Player;
  if (s.hands[0].length === 0 && s.hands[1].length === 0) {
    if (s.deck.length) deal(s);
    else {
      if (s.lastCapture !== null) s.piles[s.lastCapture].cards.push(...s.table);
      s.table = [];
      s.finished = true;
    }
  }
  return { captured: capture, sweep };
}

const PRIMIERA: Record<number, number> = { 7: 21, 6: 18, 1: 16, 5: 15, 4: 14, 3: 13, 2: 12, 8: 10, 9: 10, 10: 10 };

export function primiera(cards: Card[]): number {
  let total = 0;
  for (const suit of SUITS) {
    const best = Math.max(0, ...cards.filter((c) => c.suit === suit).map((c) => PRIMIERA[c.rank]));
    if (best === 0) return 0; // needs one card of every suit
    total += best;
  }
  return total;
}

export interface ScoreLine { key: string; points: [number, number] }

export function score(s: CardGameState): { lines: ScoreLine[]; total: [number, number] } {
  const [a, b] = [s.piles[0].cards, s.piles[1].cards];
  const lines: ScoreLine[] = [];
  const most = (key: string, x: number, y: number) => lines.push({ key, points: x > y ? [1, 0] : y > x ? [0, 1] : [0, 0] });
  most('cards', a.length, b.length);
  most('coins', a.filter((c) => c.suit === 'coins').length, b.filter((c) => c.suit === 'coins').length);
  const seven = (p: Card[]) => p.some((c) => c.suit === 'coins' && c.rank === 7);
  lines.push({ key: s.variant === 'chkoba' ? 'haya' : 'settebello', points: [seven(a) ? 1 : 0, seven(b) ? 1 : 0] });
  if (s.variant === 'chkoba') {
    const count = (p: Card[], r: number) => p.filter((c) => c.rank === r).length;
    const sa = count(a, 7), sb = count(b, 7);
    if (sa !== sb) most('bermila', sa, sb);
    else most('bermila', count(a, 6), count(b, 6));
  } else {
    most('primiera', primiera(a), primiera(b));
  }
  lines.push({ key: 'sweeps', points: [s.piles[0].sweeps, s.piles[1].sweeps] });
  const total: [number, number] = [0, 0];
  for (const l of lines) { total[0] += l.points[0]; total[1] += l.points[1]; }
  return { lines, total };
}

/**
 * opponent move. Evaluates every (card, capture) pair: value of captured cards (coins, sevens, the 7 of
 * coins), sweeps, and the risk of leaving a table the opponent can sweep. `skill` 0..1 blends in noise.
 */
export function aiMove(s: CardGameState, rng: Rng, skill = 1): { card: Card; capture: Card[] } {
  const hand = s.hands[s.turn];
  let best: { card: Card; capture: Card[]; v: number } | null = null;
  const cardValue = (c: Card) => 1 + (c.suit === 'coins' ? 1.2 : 0) + (c.rank === 7 ? 1.6 : 0) + (c.rank === 6 ? 0.5 : 0) + (c.suit === 'coins' && c.rank === 7 ? 5 : 0);
  for (const card of hand) {
    const opts = captureOptions(card, s.table);
    const candidates = opts.length ? opts : [[]];
    for (const cap of candidates) {
      let v = 0;
      const remaining = s.table.filter((c) => !cap.includes(c));
      if (cap.length) {
        v += cardValue(card) + cap.reduce((a, c) => a + cardValue(c), 0);
        if (remaining.length === 0) v += 8; // sweep
      } else {
        v -= cardValue(card) * 0.8; // giving a card away
        remaining.push(card);
      }
      // Risk: opponent can sweep if the table sums to ≤ 10 with one or two cards.
      const sum = remaining.reduce((a, c) => a + c.rank, 0);
      if (remaining.length > 0 && sum <= 10) v -= 3.5;
      v += (rng() - 0.5) * (1 - skill) * 12;
      if (!best || v > best.v) best = { card, capture: cap, v };
    }
  }
  return { card: best!.card, capture: best!.capture };
}
