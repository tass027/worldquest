/**
 * Pairs (India) — memory game with the flags of the campaign's countries, so every match also
 * teaches a flag. Pure rules: flip two cards per move; matches stay up; finish within the move limit.
 */
import { shuffle, type Rng } from '../core/rng';

export interface PairCard { id: number; face: string; up: boolean; matched: boolean }
export interface PairsState { cards: PairCard[]; moves: number; maxMoves: number; open: number[]; pairs: number; found: number }

export function pairsLevel(d: 1 | 2 | 3): { pairs: number; maxMoves: number } {
  return [{ pairs: 6, maxMoves: 14 }, { pairs: 8, maxMoves: 17 }, { pairs: 10, maxMoves: 20 }][d - 1];
}

export function newPairs(faces: string[], d: 1 | 2 | 3, rng: Rng): PairsState {
  const { pairs, maxMoves } = pairsLevel(d);
  const chosen = shuffle(faces, rng).slice(0, pairs);
  const cards = shuffle([...chosen, ...chosen], rng).map((face, id) => ({ id, face, up: false, matched: false }));
  return { cards, moves: 0, maxMoves, open: [], pairs, found: 0 };
}

export type FlipResult = 'ignored' | 'first' | 'match' | 'miss';

/** Flips a card. On the second card of a move, returns match/miss (the view hides misses later). */
export function flip(s: PairsState, id: number): FlipResult {
  const c = s.cards[id];
  if (!c || c.up || c.matched || s.open.length >= 2 || isOver(s)) return 'ignored';
  c.up = true;
  s.open.push(id);
  if (s.open.length === 1) return 'first';
  s.moves++;
  const [a, b] = s.open.map((i) => s.cards[i]);
  if (a.face === b.face) {
    a.matched = b.matched = true;
    s.found++;
    s.open = [];
    return 'match';
  }
  return 'miss';
}

/** Turns the two unmatched open cards back down. */
export function hideOpen(s: PairsState): void {
  for (const i of s.open) s.cards[i].up = false;
  s.open = [];
}

export const isWon = (s: PairsState) => s.found === s.pairs;
export const isOver = (s: PairsState) => isWon(s) || (s.moves >= s.maxMoves && s.open.length !== 1);
