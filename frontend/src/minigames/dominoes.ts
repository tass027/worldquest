/**
 * Dominoes (Spain) — classic block game with a double-six set. Pure rules + opponent.
 * Two players, 7 tiles each. Highest double opens (else highest tile). On your turn, match an open
 * end; if you can't, draw from the boneyard until you can (or it is empty), then pass.
 * Empty hand wins; if both pass in a row (blocked), the lower pip total wins.
 */
import { shuffle, type Rng } from '../core/rng';

export type Tile = [number, number];
export interface Placed { tile: Tile; side: 'L' | 'R' }
export interface DominoState {
  hands: [Tile[], Tile[]];
  boneyard: Tile[];
  line: Tile[]; // oriented left→right so line[i][1] === line[i+1][0]
  turn: 0 | 1;
  passes: number;
  winner: 0 | 1 | null;
  finished: boolean;
  blocked: boolean;
}

export const pips = (t: Tile) => t[0] + t[1];
export const sameTile = (a: Tile, b: Tile) => (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);

export function fullSet(): Tile[] {
  const out: Tile[] = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) out.push([a, b]);
  return out;
}

export function ends(s: DominoState): [number, number] | null {
  if (!s.line.length) return null;
  return [s.line[0][0], s.line[s.line.length - 1][1]];
}

/** Legal placements of a tile: which sides it fits. */
export function fits(s: DominoState, t: Tile): ('L' | 'R')[] {
  const e = ends(s);
  if (!e) return ['R'];
  const out: ('L' | 'R')[] = [];
  if (t[0] === e[0] || t[1] === e[0]) out.push('L');
  if (t[0] === e[1] || t[1] === e[1]) out.push('R');
  return out;
}

export function playable(s: DominoState, p: 0 | 1): Tile[] {
  return s.hands[p].filter((t) => fits(s, t).length > 0);
}

export function newDominoes(rng: Rng): DominoState {
  const set = shuffle(fullSet(), rng);
  const s: DominoState = { hands: [set.slice(0, 7), set.slice(7, 14)], boneyard: set.slice(14), line: [], turn: 0, passes: 0, winner: null, finished: false, blocked: false };
  // Opening: highest double, else heaviest tile.
  let best: { p: 0 | 1; t: Tile; v: number } | null = null;
  for (const p of [0, 1] as const) for (const t of s.hands[p]) {
    const v = t[0] === t[1] ? 100 + t[0] : pips(t);
    if (!best || v > best.v) best = { p, t, v };
  }
  s.turn = best!.p;
  place(s, best!.t, 'R');
  return s;
}

/** Places a tile from the current player's hand on a side, orienting it to match. */
export function place(s: DominoState, t: Tile, side: 'L' | 'R'): boolean {
  const hand = s.hands[s.turn];
  const idx = hand.findIndex((x) => sameTile(x, t));
  if (idx < 0 || s.finished) return false;
  const e = ends(s);
  let tile: Tile = [t[0], t[1]];
  if (e) {
    if (!fits(s, t).includes(side)) return false;
    if (side === 'L') { if (tile[1] !== e[0]) tile = [tile[1], tile[0]]; s.line.unshift(tile); }
    else { if (tile[0] !== e[1]) tile = [tile[1], tile[0]]; s.line.push(tile); }
  } else s.line.push(tile);
  hand.splice(idx, 1);
  s.passes = 0;
  if (!hand.length) { s.finished = true; s.winner = s.turn; return true; }
  s.turn = (1 - s.turn) as 0 | 1;
  return true;
}

/** Draws one tile for the current player (only allowed when they have no playable tile). */
export function drawTile(s: DominoState): Tile | null {
  if (playable(s, s.turn).length || !s.boneyard.length) return null;
  const t = s.boneyard.pop()!;
  s.hands[s.turn].push(t);
  return t;
}

/** Pass (only when nothing is playable and the boneyard is empty). Detects a blocked game. */
export function pass(s: DominoState): boolean {
  if (playable(s, s.turn).length || s.boneyard.length) return false;
  s.passes++;
  if (s.passes >= 2) {
    s.finished = true;
    s.blocked = true;
    const a = s.hands[0].reduce((x, t) => x + pips(t), 0);
    const b = s.hands[1].reduce((x, t) => x + pips(t), 0);
    s.winner = a < b ? 0 : b < a ? 1 : null; // tie: nobody wins (replayed by the view)
    return true;
  }
  s.turn = (1 - s.turn) as 0 | 1;
  return true;
}

/**
 * opponent move for the current player. Skill 1 plays any tile; 2 dumps the heaviest; 3 also keeps
 * variety in hand and prefers ends the opponent seems to lack (they drew/passed on them).
 */
export function aiChoose(s: DominoState, skill: 1 | 2 | 3, rng: Rng, opponentMissing: Set<number> = new Set()): { tile: Tile; side: 'L' | 'R' } | null {
  const opts = playable(s, s.turn).flatMap((t) => fits(s, t).map((side) => ({ tile: t, side })));
  if (!opts.length) return null;
  if (skill === 1) return opts[Math.floor(rng() * opts.length)];
  const hand = s.hands[s.turn];
  const score = (o: { tile: Tile; side: 'L' | 'R' }) => {
    let v = pips(o.tile) * 2 + (o.tile[0] === o.tile[1] ? 3 : 0);
    if (skill === 3) {
      const e = ends(s)!;
      const open = o.side === 'L' ? (o.tile[0] === e[0] ? o.tile[1] : o.tile[0]) : (o.tile[0] === e[1] ? o.tile[1] : o.tile[0]);
      const other = o.side === 'L' ? e[1] : e[0];
      const rest = hand.filter((x) => !sameTile(x, o.tile));
      v += rest.filter((x) => x[0] === open || x[1] === open).length * 3; // keep a follow-up
      if (opponentMissing.has(open)) v += 8;
      if (opponentMissing.has(other)) v += 4;
    }
    return v + rng() * 0.5;
  };
  return opts.sort((a, b) => score(b) - score(a))[0];
}
