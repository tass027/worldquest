/**
 * Senet (Egypt) — rules after T. Kendall's reconstruction (1978), the most widely used modern set.
 * Pure rules + opponent.
 *  - 30 squares in an S (rows 1–10 →, 11–20 ←, 21–30 →). Five pieces each, alternating on 1–10.
 *  - Four two-sided sticks: the number of flat sides up moves 1–4; none up moves 5.
 *    Throws of 1, 4 and 5 grant another throw.
 *  - Move one piece forward. You can't land on your own piece. Landing on a lone enemy piece swaps
 *    them. Two of a colour in a row protect each other; three in a row can't be passed.
 *  - Square 26 (House of Beauty) must be landed on exactly by every piece; nothing jumps past it.
 *  - Square 27 (House of Water) sends the piece back to 15 (House of Rebirth) or the nearest free
 *    square before it.
 *  - From 26: 5 bears off; from 28, 29, 30 bear off with exactly 3, 2, 1. Pieces on 26–30 are safe.
 *  - If no forward move exists you must move backwards if you can; otherwise you pass.
 *  - First to bear off all five pieces wins.
 */
import type { Rng } from '../core/rng';

export const SQUARES = 30;
export const OFF = 31;
export const BEAUTY = 26, WATER = 27, REBIRTH = 15;
export type Player = 0 | 1;
export interface SenetState { pos: [number[], number[]]; turn: Player; winner: Player | null; lastThrow: number | null }
export interface SenetMove { piece: number; from: number; to: number; swap: boolean; backward: boolean }

export function newSenet(): SenetState {
  return { pos: [[1, 3, 5, 7, 9], [2, 4, 6, 8, 10]], turn: 0, winner: null, lastThrow: null };
}

/** Throw four sticks: count flat sides; zero counts as five. */
export function throwSticks(rng: Rng): number {
  let n = 0;
  for (let i = 0; i < 4; i++) if (rng() < 0.5) n++;
  return n === 0 ? 5 : n;
}

export const extraThrow = (n: number) => n === 1 || n === 4 || n === 5;

const occupant = (s: SenetState, sq: number): Player | null => (s.pos[0].includes(sq) ? 0 : s.pos[1].includes(sq) ? 1 : null);

/** An enemy piece is protected when a same-colour piece sits right before or after it. */
function protectedAt(s: SenetState, sq: number, owner: Player): boolean {
  if (sq >= BEAUTY) return true;
  return occupant(s, sq - 1) === owner || occupant(s, sq + 1) === owner;
}

/** True when three or more enemy pieces in a row stand strictly between from and to. */
function blocked(s: SenetState, from: number, to: number, enemy: Player): boolean {
  const lo = Math.min(from, to), hi = Math.max(from, to);
  let run = 0;
  for (let q = lo + 1; q < hi; q++) {
    run = occupant(s, q) === enemy ? run + 1 : 0;
    if (run >= 3) return true;
  }
  return false;
}

function target(from: number, n: number): number | null {
  if (from === BEAUTY) return n === 5 ? OFF : from + n; // 27..30
  if (from > BEAUTY) return from + n === OFF ? OFF : null; // exact bear-off from 28/29/30 (27 never holds a piece)
  const to = from + n;
  if (to > BEAUTY) return null; // must stop on 26 first
  return to;
}

export function legalMoves(s: SenetState, n: number): SenetMove[] {
  const me = s.turn, enemy = (1 - me) as Player;
  const fwd: SenetMove[] = [];
  s.pos[me].forEach((from, piece) => {
    if (from === OFF) return;
    const to = target(from, n);
    if (to === null) return;
    if (to !== OFF) {
      const occ = occupant(s, to);
      if (occ === me) return;
      if (occ === enemy && protectedAt(s, to, enemy)) return;
      if (blocked(s, from, to, enemy)) return;
      fwd.push({ piece, from, to, swap: occ === enemy, backward: false });
    } else fwd.push({ piece, from, to, swap: false, backward: false });
  });
  if (fwd.length) return fwd;
  const back: SenetMove[] = [];
  s.pos[me].forEach((from, piece) => {
    if (from === OFF || from > BEAUTY) return;
    const to = from - n;
    if (to < 1) return;
    const occ = occupant(s, to);
    if (occ === me || (occ === enemy && protectedAt(s, to, enemy)) || blocked(s, from, to, enemy)) return;
    back.push({ piece, from, to, swap: occ === enemy, backward: true });
  });
  return back;
}

/** Applies a move (including swaps and the House of Water). */
export function applyMove(s: SenetState, m: SenetMove): void {
  const me = s.turn, enemy = (1 - me) as Player;
  if (m.swap) {
    const ei = s.pos[enemy].indexOf(m.to);
    s.pos[enemy][ei] = m.from;
  }
  let to = m.to;
  if (to === WATER) {
    to = REBIRTH;
    while (to > 1 && occupant(s, to) !== null) to--;
  }
  s.pos[me][m.piece] = to;
  if (s.pos[me].every((p) => p === OFF)) s.winner = me;
}

/** Ends the turn unless the throw grants another one. */
export function endTurn(s: SenetState, n: number): void {
  if (!extraThrow(n) && s.winner === null) s.turn = (1 - s.turn) as Player;
}

/** Heuristic opponent: progress, captures, safety in pairs, avoiding the Water; noise by skill. */
export function aiPick(s: SenetState, moves: SenetMove[], skill: number, rng: Rng): SenetMove | null {
  if (!moves.length) return null;
  const me = s.turn;
  const val = (m: SenetMove) => {
    let v = (m.to === OFF ? 40 : m.to) - m.from;
    if (m.to === OFF) v += 25;
    if (m.swap) v += 12 + m.to * 0.3;
    if (m.to === WATER) v -= 30;
    if (m.to === BEAUTY) v += 8;
    if (occupantAfter(s, m.to - 1, me) || occupantAfter(s, m.to + 1, me)) v += 6; // forms a protected pair
    if (m.backward) v -= 5;
    return v + (rng() - 0.5) * (1 - skill) * 30;
  };
  return [...moves].sort((a, b) => val(b) - val(a))[0];
}

function occupantAfter(s: SenetState, sq: number, me: Player): boolean {
  return s.pos[me].includes(sq);
}

/** Board square → grid cell for drawing (row 0: 1–10 →, row 1: 11–20 ←, row 2: 21–30 →). */
export function cellOf(sq: number): { col: number; row: number } {
  const i = sq - 1;
  const row = Math.floor(i / 10);
  const k = i % 10;
  return { row, col: row === 1 ? 9 - k : k };
}
