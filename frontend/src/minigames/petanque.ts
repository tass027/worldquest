/**
 * Pétanque (France). Pure 2D physics on a gravel lane (metres, top-down): x across [-2, 2], y along
 * [0, 15]; throwers stand at y = 0.5. Simplification: the jack is placed automatically at 6–10 m.
 * A throw sets direction and power; the boule lands (with execution spread), then rolls with
 * friction and collides elastically with boules and the jack. Boules leaving the lane are dead.
 * Turn order follows the real rule: the team NOT holding the point throws next.
 */
import type { Rng } from '../core/rng';

export const LANE = { minX: -2, maxX: 2, minY: 0, maxY: 15 };
export const R_BOULE = 0.038;
export const R_JACK = 0.017;
export const BOULES_EACH = 3;
const FRICTION = 2.2; // m/s² rolling deceleration on gravel
const ROLL_SHARE = 0.16; // fraction of the throw distance spent rolling
const DT = 1 / 240;

export interface Ball { x: number; y: number; vx: number; vy: number; r: number; m: number; team: 0 | 1 | -1; dead: boolean }
export interface PetanqueState { balls: Ball[]; left: [number, number]; turn: 0 | 1; finished: boolean }
export interface Throw { angle: number; power: number }

export function newPetanque(rng: Rng): PetanqueState {
  const jack: Ball = { x: (rng() - 0.5) * 1.2, y: 6 + rng() * 4, vx: 0, vy: 0, r: R_JACK, m: 0.3, team: -1, dead: false };
  return { balls: [jack], left: [BOULES_EACH, BOULES_EACH], turn: 0, finished: false };
}

export const jackOf = (s: PetanqueState) => s.balls[0];
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** Landing point for a throw: power 0..1 maps to 3..12 m; angle in radians (0 = straight ahead). */
export function landing(t: Throw): { x: number; y: number; total: number } {
  const total = 3 + Math.max(0, Math.min(1, t.power)) * 9;
  const air = total * (1 - ROLL_SHARE);
  return { x: Math.sin(t.angle) * air, y: 0.5 + Math.cos(t.angle) * air, total };
}

/** One fixed physics step (1/240 s): friction, lane bounds, collisions. Returns true while moving. */
export function physicsStep(balls: Ball[]): boolean {
  let moving = false;
  for (const b of balls) {
    if (b.dead) continue;
    const v = Math.hypot(b.vx, b.vy);
    if (v < 1e-3) { b.vx = b.vy = 0; continue; }
    moving = true;
    const nv = Math.max(0, v - FRICTION * DT);
    b.vx *= nv / v; b.vy *= nv / v;
    b.x += b.vx * DT; b.y += b.vy * DT;
    if (b.x < LANE.minX || b.x > LANE.maxX || b.y < LANE.minY || b.y > LANE.maxY) { b.dead = true; b.vx = b.vy = 0; }
  }
  // Pairwise collisions (restitution 0.6 — boules are heavy and the ground is soft).
  for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
    const a = balls[i], c = balls[j];
    if (a.dead || c.dead) continue;
    const dx = c.x - a.x, dy = c.y - a.y;
    const d = Math.hypot(dx, dy);
    const min = a.r + c.r;
    if (d === 0 || d >= min) continue;
    const nx = dx / d, ny = dy / d;
    const rel = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
    const overlap = min - d;
    a.x -= nx * overlap * (c.m / (a.m + c.m)); a.y -= ny * overlap * (c.m / (a.m + c.m));
    c.x += nx * overlap * (a.m / (a.m + c.m)); c.y += ny * overlap * (a.m / (a.m + c.m));
    if (rel <= 0) continue;
    const imp = ((1 + 0.6) * rel) / (1 / a.m + 1 / c.m);
    a.vx -= (imp / a.m) * nx; a.vy -= (imp / a.m) * ny;
    c.vx += (imp / c.m) * nx; c.vy += (imp / c.m) * ny;
    moving = true;
  }
  return moving;
}

/** Runs the physics until every ball stops. Mutates `balls`. Returns simulated steps (for tests). */
export function settle(balls: Ball[], maxSteps = 240 * 20): number {
  let n = 0;
  while (n < maxSteps && physicsStep(balls)) n++;
  return n;
}

/** Steps per second of simulated time (the view advances this many steps per real second). */
export const STEPS_PER_SECOND = 1 / DT;

/** Adds a boule for the team on turn following `t` (with `spread` metres of execution noise). */
export function throwBoule(s: PetanqueState, t: Throw, rng: Rng, spread = 0): Ball {
  const land = landing(t);
  const nx = land.x + (rng() - 0.5) * 2 * spread;
  const ny = land.y + (rng() - 0.5) * 2 * spread;
  const rollV = Math.sqrt(2 * FRICTION * land.total * ROLL_SHARE);
  const b: Ball = { x: nx, y: ny, vx: Math.sin(t.angle) * rollV, vy: Math.cos(t.angle) * rollV, r: R_BOULE, m: 1, team: s.turn, dead: false };
  if (nx < LANE.minX || nx > LANE.maxX || ny > LANE.maxY) b.dead = true;
  s.balls.push(b);
  s.left[s.turn]--;
  return b;
}

/** Closest live boule distance to the jack for a team (Infinity if none). */
export function best(s: PetanqueState, team: 0 | 1): number {
  const j = jackOf(s);
  if (j.dead) return Infinity;
  return Math.min(Infinity, ...s.balls.filter((b) => b.team === team && !b.dead).map((b) => dist(b, j)));
}

/** Decides who throws next (or finishes the end). Call after the balls have settled. */
export function nextTurn(s: PetanqueState): void {
  const [a, b] = s.left;
  if (a === 0 && b === 0) { s.finished = true; return; }
  if (a === 0) { s.turn = 1; return; }
  if (b === 0) { s.turn = 0; return; }
  const d0 = best(s, 0), d1 = best(s, 1);
  if (d0 === Infinity && d1 === Infinity) { s.turn = s.turn === 0 ? 1 : 0; return; }
  s.turn = d0 < d1 ? 1 : 0; // the team not holding the point plays
}

/** Result of the end: winning team and points (boules closer than the rival's best). */
export function endScore(s: PetanqueState): { winner: 0 | 1 | null; points: number } {
  const d0 = best(s, 0), d1 = best(s, 1);
  if (d0 === d1) return { winner: null, points: 0 };
  const w: 0 | 1 = d0 < d1 ? 0 : 1;
  const rival = Math.min(d0, d1) === d0 ? d1 : d0;
  const j = jackOf(s);
  const points = s.balls.filter((b) => b.team === w && !b.dead && dist(b, j) < rival).length;
  return { winner: w, points };
}

/** Throw that would land a boule (before rolling) right where it stops at point p — inverse model. */
export function aimAt(p: { x: number; y: number }): Throw {
  const dx = p.x, dy = p.y - 0.5;
  const angle = Math.atan2(dx, dy);
  const total = Math.hypot(dx, dy); // landing + roll ends at the target
  return { angle, power: (total - 3) / 9 };
}

/**
 * opponent: evaluates "pointing" throws around the jack and "shooting" throws at the rival's best boule by
 * simulating each candidate without noise, then executes the best with skill-dependent spread.
 */
export function aiThrow(s: PetanqueState, skill: number, rng: Rng): Throw {
  const me = s.turn, rival = (1 - me) as 0 | 1;
  const j = jackOf(s);
  const cands: Throw[] = [];
  for (const dy of [-0.35, -0.2, -0.1, 0, 0.1]) for (const dx of [-0.12, 0, 0.12]) cands.push(aimAt({ x: j.x + dx, y: j.y + dy }));
  const target = s.balls.filter((b) => b.team === rival && !b.dead).sort((a, b) => dist(a, j) - dist(b, j))[0];
  if (target) for (const over of [0.2, 0.5, 0.9]) cands.push(aimAt({ x: target.x, y: target.y + over }));
  let bestT = cands[0], bestV = -Infinity;
  for (const c of cands) {
    const sim: PetanqueState = { ...s, balls: s.balls.map((b) => ({ ...b })), left: [...s.left] as [number, number] };
    throwBoule(sim, c, () => 0.5, 0);
    settle(sim.balls);
    const v = (best(sim, rival) === Infinity ? 5 : best(sim, rival)) - (best(sim, me) === Infinity ? 5 : best(sim, me));
    if (v > bestV) { bestV = v; bestT = c; }
  }
  const err = (1 - skill) * 0.12;
  return { angle: bestT.angle + (rng() - 0.5) * err * 0.3, power: bestT.power + (rng() - 0.5) * err };
}

/** Execution spread in metres for the player (small) and opponent by skill. */
export const spreadFor = (skill: number) => 0.05 + (1 - skill) * 0.35;
