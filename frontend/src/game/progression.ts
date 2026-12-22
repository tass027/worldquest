/**
 * Progression and unlocking rules (spec §3). Pure functions over a per-player progress map,
 * mirroring the backend `Progression` table (one row per player × country, with `unlocked`/`conquered`).
 *
 * Rules:
 *  - A country starts unlocked if it has no prerequisite.
 *  - Each country has 3 tests: battle → quiz → mini-game. A passed test stays passed.
 *  - When all 3 are passed the country is conquered and every country that `requires` it unlocks
 *    (linear path first, then a branching tree where one conquest opens two paths).
 *  - On failure the country stays available; the player loses part of their gold (or units), and
 *    after 3 failures a hint/help is offered.
 */
import { COUNTRIES, type Country } from '../data/countries';

export type TestKind = 'battle' | 'quiz' | 'minigame';
export const TEST_ORDER: TestKind[] = ['battle', 'quiz', 'minigame'];

export interface CountryProgress {
  unlocked: boolean;
  conquered: boolean;
  tests: Record<TestKind, boolean>;
  failures: number;
  bestQuiz: number;
  perfect: boolean;
}

export type ProgressMap = Record<string, CountryProgress>;
export type CountryState = 'locked' | 'available' | 'conquered';

export const FAILURE_GOLD_PENALTY = 0.1;
export const HINT_AFTER_FAILURES = 3;

export function emptyProgress(unlocked: boolean): CountryProgress {
  return { unlocked, conquered: false, tests: { battle: false, quiz: false, minigame: false }, failures: 0, bestQuiz: 0, perfect: false };
}

export function initialProgress(countries: Country[] = COUNTRIES): ProgressMap {
  return Object.fromEntries(countries.map((c) => [c.id, emptyProgress(c.requires.length === 0)]));
}

export function stateOf(p: ProgressMap, id: string): CountryState {
  const cp = p[id];
  if (!cp) return 'locked';
  if (cp.conquered) return 'conquered';
  return cp.unlocked ? 'available' : 'locked';
}

/** The next test the player must take in a country, or null when conquered. */
export function nextTest(cp: CountryProgress): TestKind | null {
  return TEST_ORDER.find((t) => !cp.tests[t]) ?? null;
}

export interface TestOutcome {
  progress: ProgressMap;
  conquered: boolean;
  newlyUnlocked: string[];
  goldPenalty: number;
  offerHint: boolean;
}

/**
 * Records the result of one test. Returns a new progress map (inputs are not mutated).
 * Throws when the country is locked, which guards against tampered saves or URL hacking.
 */
export function recordTest(
  progress: ProgressMap,
  id: string,
  test: TestKind,
  success: boolean,
  gold: number,
  countries: Country[] = COUNTRIES,
): TestOutcome {
  const cp = progress[id];
  if (!cp || !cp.unlocked) throw new Error(`Country ${id} is locked`);
  const next: ProgressMap = { ...progress, [id]: { ...cp, tests: { ...cp.tests } } };
  const me = next[id];
  const out: TestOutcome = { progress: next, conquered: false, newlyUnlocked: [], goldPenalty: 0, offerHint: false };

  if (!success) {
    me.failures += 1;
    out.goldPenalty = Math.floor(gold * FAILURE_GOLD_PENALTY);
    out.offerHint = me.failures >= HINT_AFTER_FAILURES;
    return out;
  }

  me.tests[test] = true;
  if (!me.conquered && TEST_ORDER.every((t) => me.tests[t])) {
    me.conquered = true;
    out.conquered = true;
    for (const c of countries) {
      if (c.requires.includes(id) && next[c.id] && !next[c.id].unlocked) {
        next[c.id] = { ...next[c.id], unlocked: true };
        out.newlyUnlocked.push(c.id);
      }
    }
  }
  return out;
}

export function conqueredCount(p: ProgressMap): number {
  return Object.values(p).filter((c) => c.conquered).length;
}

/** Repairs a loaded save: adds new countries from data updates and re-derives unlocks. */
export function normalizeProgress(p: ProgressMap | undefined, countries: Country[] = COUNTRIES): ProgressMap {
  const base = initialProgress(countries);
  const merged: ProgressMap = { ...base };
  for (const c of countries) if (p?.[c.id]) merged[c.id] = { ...base[c.id], ...p[c.id], tests: { ...base[c.id].tests, ...p[c.id].tests } };
  for (const c of countries) {
    if (c.requires.some((r) => merged[r]?.conquered)) merged[c.id].unlocked = true;
  }
  return merged;
}
