/**
 * Frog toss (Argentina), an original take on the classic tavern game: throw brass tokens at a painted
 * table with a frog statue. Its mouth scores 50, the side holes 25 and 15, the gutter 5. A marker
 * sweeps left–right (aim) then a gauge rises and falls (power); the throw lands where both meet, plus
 * some scatter. Reach the target within the throws.
 */
import type { Rng } from '../core/rng';

export interface Hole { x: number; y: number; r: number; points: number; frog?: boolean }
export interface SapoState { throws: number; max: number; score: number; target: number; last: { x: number; y: number; points: number } | null }

/** Holes on a unit table (x 0..1 left→right, y 0..1 near→far). */
export const HOLES: Hole[] = [
  { x: 0.5, y: 0.78, r: 0.055, points: 50, frog: true },
  { x: 0.25, y: 0.62, r: 0.06, points: 25 }, { x: 0.75, y: 0.62, r: 0.06, points: 25 },
  { x: 0.5, y: 0.5, r: 0.065, points: 15 },
  { x: 0.2, y: 0.35, r: 0.07, points: 10 }, { x: 0.8, y: 0.35, r: 0.07, points: 10 }, { x: 0.5, y: 0.25, r: 0.07, points: 10 },
];
export const GUTTER = 5;

export function sapoLevel(d: 1 | 2 | 3, assist = false): { target: number; throws: number; scatter: number } {
  if (assist) return { target: 70, throws: 10, scatter: 0.025 };
  return [{ target: 100, throws: 10, scatter: 0.04 }, { target: 140, throws: 10, scatter: 0.05 }, { target: 170, throws: 10, scatter: 0.06 }][d - 1];
}

export function newSapo(target: number, max: number): SapoState {
  return { throws: 0, max, score: 0, target, last: null };
}

/** Points for a token landing at (x, y): the hole it falls in, else the gutter if it is on the table. */
export function pointsAt(x: number, y: number): number {
  const hole = HOLES.find((o) => Math.hypot(x - o.x, y - o.y) <= o.r);
  if (hole) return hole.points;
  return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? GUTTER : 0;
}

/** Resolves a throw: `aim` 0..1 across, `power` 0..1 far, plus seeded scatter. */
export function toss(s: SapoState, aim: number, power: number, scatter: number, rng: Rng): number {
  const x = aim + (rng() * 2 - 1) * scatter;
  const y = 0.1 + power * 0.85 + (rng() * 2 - 1) * scatter;
  const pts = pointsAt(x, y);
  s.throws += 1;
  s.score += pts;
  s.last = { x, y, points: pts };
  return pts;
}

export const sapoOver = (s: SapoState): boolean => s.score >= s.target || s.throws >= s.max;
export const sapoWon = (s: SapoState): boolean => s.score >= s.target;
