/**
 * Campaign flow: applies the result of a test to the store (progression, rewards, penalties, cards,
 * alliances, outfits, achievements) and tells the UI where to go next. This is the single place where
 * "what happens after a battle / quiz / mini-game" is decided, so screens stay thin.
 */
import { store } from '../core/store';
import { COUNTRIES, getCountry, UNIT_TYPES, type UnitType } from '../data/countries';
import { recordTest, nextTest, stateOf, type TestKind, type TestOutcome } from './progression';
import { claimWeekly, completedMissions, evaluate, type AchievementDef, type MissionDef } from './achievements';
import { gainHeroXp, type HeroLevelUp } from './hero-progress';

/** UI hooks set once at boot by main.ts: achievements or missions earned, and hero level-ups. */
export const flowEvents: {
  onEarned: ((a: AchievementDef[], m: MissionDef[]) => void) | null;
  onHeroLevel: ((up: HeroLevelUp) => void) | null;
} = { onEarned: null, onHeroLevel: null };

/** Gives XP to the commander and to the hero they lead (inside a store update); returns any level-up. */
export function gainXp(s: { xp: number; hero: { id: string }; heroXp: Record<string, number>; heroOutfitsKept: string[] }, xp: number): HeroLevelUp | null {
  s.xp += xp;
  return gainHeroXp(s, s.hero.id, xp);
}

/** Announces a hero level-up (call after the store update). */
export function announceLevelUp(up: HeroLevelUp | null): void {
  if (up) flowEvents.onHeroLevel?.(up);
}

export interface Rewards { gold: number; xp: number }
export interface FlowResult extends TestOutcome {
  rewards: Rewards;
  achievements: AchievementDef[];
  missions: MissionDef[];
  next: TestKind | null;
}

const BASE_REWARD: Record<TestKind, Rewards> = {
  battle: { gold: 120, xp: 60 },
  quiz: { gold: 0, xp: 0 }, // quiz rewards are per correct answer (quiz-engine)
  minigame: { gold: 100, xp: 50 },
};

/** Special unit offered by a defeated country (spec §4.7 "Alliances"). Generic and fictional. */
export const ALLY_UNIT: Record<string, UnitType> = {
  TUN: 'infantry', ITA: 'navy', FRA: 'air', ESP: 'infantry', EGY: 'armor', JPN: 'navy',
  RUS: 'armor', BRA: 'infantry', IND: 'infantry', MEX: 'infantry', ARG: 'air', MAR: 'infantry',
};

export interface TestExtras {
  quizCorrect?: number;
  quizPerfect?: boolean;
  quizXp?: number;
  quizGold?: number;
  streak?: number;
  survivors?: Record<UnitType, number>;
  unitsLost?: number;
  practice?: boolean;
  /** Warfront battles compute their own rewards (game/warfront/engine.ts). */
  battleGold?: number;
  battleXp?: number;
}

export function completeTest(id: string, test: TestKind, success: boolean, extras: TestExtras = {}): FlowResult {
  const country = getCountry(id);
  let outcome!: TestOutcome;
  let rewards: Rewards = { gold: 0, xp: 0 };
  let earned: AchievementDef[] = [];
  let missions: MissionDef[] = [];
  let levelUp: HeroLevelUp | null = null;

  const replay = store.state.progress[id]?.conquered ?? false;
  store.update((s) => {
    outcome = recordTest(s.progress, id, test, success, s.gold);
    if (replay) outcome.goldPenalty = 0; // replays of conquered countries are penalty-free
    s.progress = outcome.progress;
    const cp = s.progress[id];
    const levelMult = 1 + (country.level - 1) * 0.35 + (country.boss ? 0.3 : 0);

    if (test === 'battle' && extras.survivors) {
      // Losses are permanent: the army returns with its survivors.
      for (const t of UNIT_TYPES) s.army.units[t] = Math.min(s.army.units[t], extras.survivors[t]);
      s.stats.unitsLost += extras.unitsLost ?? 0;
    }

    if (success) {
      const base = BASE_REWARD[test];
      rewards = { gold: Math.round(base.gold * levelMult), xp: Math.round(base.xp * levelMult) };
      if (test === 'quiz') rewards = { gold: extras.quizGold ?? 0, xp: extras.quizXp ?? 0 };
      if (test === 'battle' && extras.battleGold !== undefined) rewards = { gold: extras.battleGold, xp: extras.battleXp ?? 0 };
      if (test === 'battle') {
        s.stats.battlesWon++;
        s.missions[`losses:${id}`] = (s.missions[`losses:${id}`] ?? 0) + (extras.unitsLost ?? 0);
      }
      if (test === 'minigame') s.stats.minigamesWon++;
    } else {
      s.gold -= outcome.goldPenalty;
      rewards = { gold: -outcome.goldPenalty, xp: 0 };
      if (test === 'battle') s.stats.battlesLost++;
      if (test === 'quiz') rewards.xp = extras.quizXp ?? 0; // partial XP for effort
    }
    if (test === 'quiz') {
      cp.bestQuiz = Math.max(cp.bestQuiz, extras.quizCorrect ?? 0);
      if (extras.quizPerfect) { cp.perfect = true; s.stats.quizzesPerfect++; }
      s.stats.bestStreak = Math.max(s.stats.bestStreak, extras.streak ?? 0);
    }

    if (outcome.conquered) {
      rewards.gold += Math.round(150 * levelMult);
      rewards.xp += Math.round(100 * levelMult);
      if (!s.cards.includes(id)) s.cards.push(id);
      if (!s.unlockedOutfits.includes(id)) s.unlockedOutfits.push(id);
      const ally = `ally:${id}`;
      if (!s.army.allies.includes(ally)) s.army.allies.push(ally);
      s.army.units[ALLY_UNIT[id]] = Math.min(8, s.army.units[ALLY_UNIT[id]] + 1);
      const flawless = (s.missions[`losses:${id}`] ?? 0) === 0;
      if (flawless) s.stats.conquestsNoLoss++;
      if (flawless && ['ITA', 'FRA', 'ESP'].includes(id)) s.missions.europe_flawless = (s.missions.europe_flawless ?? 0) + 1;
    }
    if (replay && success) rewards = { gold: Math.round(rewards.gold / 2), xp: Math.round(rewards.xp / 2) };
    s.gold += Math.max(0, rewards.gold);
    levelUp = gainXp(s, rewards.xp);

    earned = evaluate(s);
    for (const a of earned) { s.achievements.push(a.id); s.gold += a.reward; }
    missions = completedMissions(s);
    for (const m of missions) { s.achievements.push(`mission:${m.id}`); s.gold += m.reward; }
    claimWeekly(s);
  });

  if (earned.length || missions.length) flowEvents.onEarned?.(earned, missions);
  announceLevelUp(levelUp);
  return { ...outcome, rewards, achievements: earned, missions, next: nextTest(store.state.progress[id]) };
}

/** Route for the next step of a country's conquest. */
export function routeForTest(id: string, test: TestKind | null): string {
  if (!test) return `/victory/${id}`;
  if (test === 'battle') return `/prebattle/${id}`;
  if (test === 'quiz') return `/sheet/${id}`;
  return `/minigame/${id}`;
}

/**
 * Checks achievements and missions outside a test (tech research, daily challenge, review) and pays
 * their rewards. Returns what was newly earned so the UI can celebrate it.
 */
export function evaluateAndReward(): { achievements: AchievementDef[]; missions: MissionDef[] } {
  let achievements: AchievementDef[] = [];
  let missions: MissionDef[] = [];
  store.update((s) => {
    achievements = evaluate(s);
    for (const a of achievements) { s.achievements.push(a.id); s.gold += a.reward; }
    missions = completedMissions(s);
    for (const m of missions) { s.achievements.push(`mission:${m.id}`); s.gold += m.reward; }
    claimWeekly(s);
  });
  if (achievements.length || missions.length) flowEvents.onEarned?.(achievements, missions);
  return { achievements, missions };
}

/** First country the player can fight right now (falls back to the first country). */
export function firstPlayable(): string {
  return COUNTRIES.find((c) => stateOf(store.state.progress, c.id) === 'available')?.id ?? COUNTRIES[0].id;
}

/**
 * Quick battle opponent: a random country the player can already reach (available or conquered),
 * so every quick battle is a different practice fight. `rand` is injectable for tests.
 */
export function quickBattleCountry(rand: () => number = Math.random): string {
  const open = COUNTRIES.filter((c) => stateOf(store.state.progress, c.id) !== 'locked').map((c) => c.id);
  return open.length ? open[Math.floor(rand() * open.length) % open.length] : firstPlayable();
}

/**
 * Version-1 screens (3D avatar creator, Armory, old 3D battle) are retired: their old characters must
 * not appear any more. Old links land on the painted equivalents instead. Returns null for other paths.
 */
export function legacyRedirect(path: string): string | null {
  const p = path.split('?')[0];
  if (p === '/avatar') return '/heroes';
  // The separate 2D campaign map merged into the world map (which has its own 2D/3D switch).
  if (p === '/campaign' || p.startsWith('/campaign/')) return '/world';
  if (p === '/armory') return `/prebattle/${firstPlayable()}`;
  const m = p.match(/^\/(armory|battle)\/([A-Z]{3})$/);
  return m ? `/prebattle/${m[2]}` : null;
}
