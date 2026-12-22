/**
 * Mancala (Morocco): a sowing game of the family played across North Africa. Original rules set:
 * 6 pits per side, 4 seeds each, one store per player. Sow anticlockwise from a pit of yours, skipping
 * the opponent's store. Last seed in your store: play again. Last seed in an empty pit of yours with
 * seeds opposite: capture both. When one side is empty, each player keeps the seeds on their side.
 * Board indices: 0–5 player pits, 6 player store, 7–12 opponent pits, 13 opponent store.
 */
import type { Rng } from '../core/rng';

export type Side = 0 | 1;
export interface MancalaState { pits: number[]; turn: Side; finished: boolean; lastCapture: number }

export const PITS = 6;
export const STORE: Record<Side, number> = { 0: 6, 1: 13 };

export function newMancala(seeds = 4): MancalaState {
  const pits = Array.from({ length: 14 }, (_, i) => (i === 6 || i === 13 ? 0 : seeds));
  return { pits, turn: 0, finished: false, lastCapture: 0 };
}

export const ownPits = (side: Side): number[] => Array.from({ length: PITS }, (_, i) => (side === 0 ? i : 7 + i));
export const opposite = (i: number): number => 12 - i;
export const legal = (s: MancalaState): number[] => (s.finished ? [] : ownPits(s.turn).filter((i) => s.pits[i] > 0));

/** Plays pit `pit` for the side to move. Returns a new state. */
export function sow(s0: MancalaState, pit: number): MancalaState {
  if (!legal(s0).includes(pit)) throw new Error('illegal pit');
  const s: MancalaState = { pits: [...s0.pits], turn: s0.turn, finished: false, lastCapture: 0 };
  const me = s.turn;
  let seeds = s.pits[pit];
  s.pits[pit] = 0;
  let i = pit;
  while (seeds > 0) {
    i = (i + 1) % 14;
    if (i === STORE[(1 - me) as Side]) continue;
    s.pits[i] += 1;
    seeds -= 1;
  }
  const mine = ownPits(me).includes(i);
  if (mine && s.pits[i] === 1 && s.pits[opposite(i)] > 0) {
    s.lastCapture = s.pits[opposite(i)] + 1;
    s.pits[STORE[me]] += s.lastCapture;
    s.pits[i] = 0;
    s.pits[opposite(i)] = 0;
  }
  if (i !== STORE[me]) s.turn = (1 - me) as Side;
  // End: one side empty → the other side keeps its seeds.
  for (const side of [0, 1] as Side[]) {
    if (ownPits(side).every((p) => s.pits[p] === 0)) {
      for (const other of [0, 1] as Side[]) for (const p of ownPits(other)) { s.pits[STORE[other]] += s.pits[p]; s.pits[p] = 0; }
      s.finished = true;
      break;
    }
  }
  return s;
}

export const score = (s: MancalaState): [number, number] => [s.pits[STORE[0]], s.pits[STORE[1]]];

/** Store difference from the opponent's point of view, searched `depth` plies (extra turns stay with the mover). */
function search(s: MancalaState, depth: number): number {
  const [p, a] = score(s);
  if (depth === 0 || s.finished) return a - p;
  const moves = legal(s);
  const vals = moves.map((m) => search(sow(s, m), depth - 1));
  return s.turn === 1 ? Math.max(...vals) : Math.min(...vals);
}

/** opponent pit choice: depth grows with skill (1–3); noise makes the easy opponent blunder. */
export function aiPit(s: MancalaState, skill: 0 | 1 | 2 | 3, rng: Rng): number {
  const moves = legal(s);
  if (skill === 0) return moves[Math.floor(rng() * moves.length)];
  const depth = [0, 1, 3, 5][skill];
  const noise = [0, 4, 1.5, 0.3][skill];
  let best = moves[0], bestV = -Infinity;
  for (const m of moves) {
    const v = search(sow(s, m), depth - 1) + (rng() - 0.5) * noise;
    if (v > bestV) { bestV = v; best = m; }
  }
  return best;
}
