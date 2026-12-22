/**
 * Penalty shootout (Brazil). Pure rules: five kicks each, alternating, then sudden death.
 * The goal is split into 3 columns × 2 rows (zones 0..5, left→right, top row first).
 * Shooting: aim (x,y in [-1,1]) and power (0..1). Too much power on a high aim flies over; aims
 * outside the frame miss. The keeper dives to a zone; a dive to the same zone saves, a neighbouring
 * column saves with lower probability, and a strong, well-placed shot beats a partial save.
 */
import type { Rng } from '../core/rng';

export type KickResult = 'goal' | 'save' | 'miss';
export interface Shootout { kicks: [KickResult[], KickResult[]]; turn: 0 | 1; finished: boolean; winner: 0 | 1 | null }

export const ZONES = 6;
export const zoneOf = (x: number, y: number) => (y < 0 ? 0 : 3) + (x < -1 / 3 ? 0 : x > 1 / 3 ? 2 : 1);

export function shotResult(aim: { x: number; y: number }, power: number, dive: number, keeperSkill: number, rng: Rng): KickResult {
  // Wide or over the bar.
  if (Math.abs(aim.x) > 1 || aim.y < -1 || aim.y > 1) return 'miss';
  if (power > 0.92 && aim.y < -0.55) return 'miss';
  if (power < 0.25) return rng() < 0.85 ? 'save' : 'goal'; // a soft roller is easy
  const zone = zoneOf(aim.x, aim.y);
  const corner = Math.abs(aim.x) * 0.6 + Math.abs(aim.y) * 0.4; // 0 centre .. 1 top corner
  const pace = Math.min(1, power / 0.85);
  if (dive === zone) {
    const reach = keeperSkill * (1.05 - corner * 0.55) * (1.1 - pace * 0.45);
    return rng() < reach ? 'save' : 'goal';
  }
  const sameRow = Math.floor(dive / 3) === Math.floor(zone / 3);
  const near = Math.abs((dive % 3) - (zone % 3)) === 1;
  if (near && (sameRow || zone % 3 === 1)) {
    const reach = keeperSkill * 0.35 * (1 - corner * 0.7) * (1.1 - pace * 0.6);
    return rng() < reach ? 'save' : 'goal';
  }
  return 'goal';
}

/** Where the opponent keeper dives: skill shifts the guess towards the player's favourite zones. */
export function aiDive(history: number[], skill: number, rng: Rng): number {
  if (history.length && rng() < skill * 0.45) {
    const counts = Array(ZONES).fill(0);
    history.forEach((z) => counts[z]++);
    return counts.indexOf(Math.max(...counts));
  }
  return Math.floor(rng() * ZONES);
}

/** opponent shooter: picks a zone and an aim inside it; weaker opponents aim closer to the middle. */
export function aiShot(skill: number, rng: Rng): { aim: { x: number; y: number }; power: number } {
  const zone = Math.floor(rng() * ZONES);
  const cx = ((zone % 3) - 1) * (0.45 + skill * 0.3);
  const cy = (zone < 3 ? -1 : 1) * (0.3 + skill * 0.35);
  const jitter = (1.2 - skill) * 0.35;
  return { aim: { x: cx + (rng() - 0.5) * jitter, y: cy + (rng() - 0.5) * jitter }, power: 0.55 + rng() * 0.35 };
}

/** Player keeper save chance when diving to `dive` against a shot at `aim`. */
export function playerSave(aim: { x: number; y: number }, power: number, dive: number, rng: Rng): KickResult {
  return shotResult(aim, power, dive, 0.85, rng);
}

export function newShootout(): Shootout {
  return { kicks: [[], []], turn: 0, finished: false, winner: null };
}

const goals = (k: KickResult[]) => k.filter((r) => r === 'goal').length;

/** Records a kick for the side on turn and checks the regulation / sudden-death end. */
export function recordKick(s: Shootout, r: KickResult): void {
  if (s.finished) return;
  s.kicks[s.turn].push(r);
  s.turn = (1 - s.turn) as 0 | 1;
  const [a, b] = s.kicks;
  const ga = goals(a), gb = goals(b);
  if (a.length <= 5 && b.length <= 5) {
    const leftA = 5 - a.length, leftB = 5 - b.length;
    if (ga > gb + leftB || gb > ga + leftA) { s.finished = true; s.winner = ga > gb ? 0 : 1; }
    else if (a.length === 5 && b.length === 5 && ga !== gb) { s.finished = true; s.winner = ga > gb ? 0 : 1; }
  } else if (a.length === b.length && ga !== gb) { s.finished = true; s.winner = ga > gb ? 0 : 1; }
}

export const score = (s: Shootout): [number, number] => [goals(s.kicks[0]), goals(s.kicks[1])];
