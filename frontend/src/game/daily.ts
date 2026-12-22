/**
 * Daily challenge (spec §4.6): every day a deterministic special quiz — five questions drawn from all
 * countries the player has unlocked, the same for everyone on a given date (seeded by the date).
 * Seasons: the leaderboard resets every quarter; `seasonOf` gives the current season number.
 */
import { createRng, hashSeed, shuffle } from '../core/rng';
import { QUESTIONS, type Question } from './quiz-engine';

export function todayKey(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

export function dailyQuestions(date: string, count = 5): Question[] {
  const rng = createRng(hashSeed(`daily:${date}`));
  const pool = QUESTIONS.filter((q) => q.type !== 'order');
  return shuffle(pool, rng).slice(0, count);
}

/** The featured country of the day (shown on the home screen and the daily card). */
export function dailyCountry(date: string, ids: string[]): string {
  const rng = createRng(hashSeed(`country:${date}`));
  return ids[Math.floor(rng() * ids.length)];
}

export function seasonOf(d = new Date()): number {
  return (d.getUTCFullYear() - 2026) * 4 + Math.floor(d.getUTCMonth() / 3) + 1;
}

export function isConsecutive(prev: string, next: string): boolean {
  if (!prev) return false;
  const a = Date.parse(`${prev}T00:00:00Z`);
  const b = Date.parse(`${next}T00:00:00Z`);
  return b - a === 86400000;
}
