/**
 * Achievements, badges and missions (spec §4.6, §4.7). Each definition is a predicate over the game
 * state; `evaluate()` returns the newly earned ids so the UI can celebrate them.
 */
import type { GameState } from '../core/store';
import { COUNTRY_BY_ID, REGIONS } from '../data/countries';
import { conqueredCount } from './progression';

export interface AchievementDef {
  id: string;
  icon: 'trophy' | 'star' | 'globe' | 'book' | 'sword' | 'cards' | 'calendar' | 'flask';
  reward: number; // gold
  /** Secret badge: name and goal stay hidden in the Hall of Honour until earned. */
  hidden?: boolean;
  test: (s: GameState) => boolean;
}

const conqueredIn = (s: GameState, region: string) =>
  REGIONS.find((r) => r.id === region)!.countries.filter((id) => s.progress[id]?.conquered).length;

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_conquest', icon: 'globe', reward: 100, test: (s) => conqueredCount(s.progress) >= 1 },
  { id: 'perfect_quiz', icon: 'book', reward: 150, test: (s) => s.stats.quizzesPerfect >= 1 },
  { id: 'scholar', icon: 'book', reward: 300, test: (s) => s.stats.correctAnswers >= 40 },
  { id: 'no_losses', icon: 'sword', reward: 200, test: (s) => s.stats.conquestsNoLoss >= 1 },
  { id: 'streak_5', icon: 'star', reward: 120, test: (s) => s.stats.bestStreak >= 5 },
  { id: 'mediterranean', icon: 'trophy', reward: 400, test: (s) => conqueredIn(s, 'mediterranean') === 5 },
  { id: 'collector', icon: 'cards', reward: 250, test: (s) => s.cards.length >= 6 },
  { id: 'games_master', icon: 'trophy', reward: 300, test: (s) => s.stats.minigamesWon >= 8 },
  { id: 'daily_3', icon: 'calendar', reward: 150, test: (s) => s.stats.dailyStreak >= 3 },
  { id: 'engineer', icon: 'flask', reward: 150, test: (s) => Object.values(s.tech).reduce((a, b) => a + b, 0) >= 5 },
  { id: 'around_the_world', icon: 'globe', reward: 1000, test: (s) => Object.keys(COUNTRY_BY_ID).every((id) => s.progress[id]?.conquered) },
  // Secret badges (review 4.6).
  { id: 'secret_comeback', icon: 'star', reward: 200, hidden: true, test: (s) => (s.missions.comeback ?? 0) >= 1 },
  { id: 'secret_recruiter', icon: 'sword', reward: 150, hidden: true, test: (s) => s.heroesBought.length >= 1 },
  { id: 'secret_arcade', icon: 'cards', reward: 150, hidden: true, test: (s) => (s.missions.practice_played ?? 0) >= 5 },
  { id: 'secret_veteran', icon: 'trophy', reward: 250, hidden: true, test: (s) => s.stats.battlesWon >= 10 },
];

/** Missions are progress counters with a target (spec: "secure 3 European countries without losing a unit"). */
export interface MissionDef { id: string; target: number; reward: number; value: (s: GameState) => number }

export const MISSIONS: MissionDef[] = [
  { id: 'europe_flawless', target: 3, reward: 500, value: (s) => s.missions.europe_flawless ?? 0 },
  { id: 'perfect_quizzes', target: 3, reward: 300, value: (s) => s.stats.quizzesPerfect },
  { id: 'win_minigames', target: 5, reward: 300, value: (s) => s.stats.minigamesWon },
  { id: 'answer_50', target: 50, reward: 250, value: (s) => s.stats.questionsAnswered },
];

export function evaluate(s: GameState): AchievementDef[] {
  return ACHIEVEMENTS.filter((a) => !s.achievements.includes(a.id) && a.test(s));
}

export function completedMissions(s: GameState): MissionDef[] {
  return MISSIONS.filter((m) => !s.achievements.includes(`mission:${m.id}`) && m.value(s) >= m.target);
}

/**
 * Weekly challenges (review 4.6): three goals drawn from a pool for each ISO week, measured as the
 * growth of a counter since the week began. Each pays gems once.
 */
export interface WeeklyDef { id: string; target: number; gems: number; value: (s: GameState) => number }

export const WEEKLY_POOL: WeeklyDef[] = [
  { id: 'battles', target: 3, gems: 5, value: (s) => s.stats.battlesWon },
  { id: 'answers', target: 25, gems: 4, value: (s) => s.stats.correctAnswers },
  { id: 'minigames', target: 3, gems: 5, value: (s) => s.stats.minigamesWon },
  { id: 'perfect', target: 1, gems: 4, value: (s) => s.stats.quizzesPerfect },
  { id: 'practice', target: 4, gems: 3, value: (s) => s.missions.practice_played ?? 0 },
  { id: 'research', target: 2, gems: 4, value: (s) => Object.values(s.tech).reduce((a, b) => a + b, 0) },
];
export const WEEKLY_COUNT = 3;

/** ISO-8601 week id such as "2026-W52". */
export function isoWeek(d: Date): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const week = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(week).padStart(2, '0')}`;
}

/** The challenges of a week, picked deterministically from the week id. */
export function weeklyFor(week: string): WeeklyDef[] {
  let h = 0;
  for (const c of week) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const pool = [...WEEKLY_POOL];
  const out: WeeklyDef[] = [];
  while (out.length < WEEKLY_COUNT) { out.push(pool.splice(h % pool.length, 1)[0]); h = Math.floor(h / 7) + 13; }
  return out;
}

/** Starts a new week when needed: remembers each counter so progress counts from now. Mutates `s`. */
export function rollWeek(s: GameState, now = new Date()): void {
  const week = isoWeek(now);
  if (s.weekly.week === week) return;
  s.weekly = { week, claimed: [], base: Object.fromEntries(WEEKLY_POOL.map((w) => [w.id, w.value(s)])) };
}

export const weeklyProgress = (s: GameState, w: WeeklyDef): number => Math.min(w.target, Math.max(0, w.value(s) - (s.weekly.base[w.id] ?? 0)));

/** Pays the weekly challenges that were just completed. Mutates `s`; returns them. */
export function claimWeekly(s: GameState, now = new Date()): WeeklyDef[] {
  rollWeek(s, now);
  const done = weeklyFor(s.weekly.week).filter((w) => !s.weekly.claimed.includes(w.id) && weeklyProgress(s, w) >= w.target);
  for (const w of done) { s.weekly.claimed.push(w.id); s.gems += w.gems; }
  return done;
}
