import { describe, expect, it } from 'vitest';
import { initialProgress, recordTest, stateOf, nextTest, normalizeProgress, HINT_AFTER_FAILURES } from '../src/game/progression';
import { COUNTRIES } from '../src/data/countries';

describe('unlock rule', () => {
  it('starts with only Tunisia available', () => {
    const p = initialProgress();
    expect(stateOf(p, 'TUN')).toBe('available');
    expect(COUNTRIES.filter((c) => stateOf(p, c.id) === 'available').map((c) => c.id)).toEqual(['TUN']);
  });

  it('requires all three tests before conquering and then unlocks the next country', () => {
    let p = initialProgress();
    p = recordTest(p, 'TUN', 'battle', true, 1000).progress;
    p = recordTest(p, 'TUN', 'quiz', true, 1000).progress;
    expect(stateOf(p, 'ITA')).toBe('locked');
    const out = recordTest(p, 'TUN', 'minigame', true, 1000);
    expect(out.conquered).toBe(true);
    expect(out.newlyUnlocked).toEqual(['ITA']);
    expect(stateOf(out.progress, 'TUN')).toBe('conquered');
    expect(stateOf(out.progress, 'ITA')).toBe('available');
  });

  it('refuses tests on locked countries', () => {
    expect(() => recordTest(initialProgress(), 'JPN', 'battle', true, 0)).toThrow();
  });

  it('applies a gold penalty on failure and offers a hint after 3 failures', () => {
    let p = initialProgress();
    let out = recordTest(p, 'TUN', 'quiz', false, 1000);
    expect(out.goldPenalty).toBe(100);
    expect(out.progress.TUN.unlocked).toBe(true);
    for (let i = 1; i < HINT_AFTER_FAILURES; i++) out = recordTest(out.progress, 'TUN', 'quiz', false, 1000);
    expect(out.offerHint).toBe(true);
    p = out.progress;
    expect(nextTest(p.TUN)).toBe('battle');
  });

  it('branches: conquering Russia unlocks two paths', () => {
    let p = initialProgress();
    for (const id of ['TUN', 'ITA', 'FRA', 'ESP', 'EGY', 'JPN', 'RUS']) {
      for (const t of ['battle', 'quiz', 'minigame'] as const) p = recordTest(p, id, t, true, 0).progress;
    }
    expect(stateOf(p, 'BRA')).toBe('available');
    expect(stateOf(p, 'IND')).toBe('available');
    expect(stateOf(p, 'MEX')).toBe('locked');
  });

  it('normalizes old saves and re-derives unlocks', () => {
    const p = normalizeProgress({ TUN: { unlocked: true, conquered: true, tests: { battle: true, quiz: true, minigame: true }, failures: 0, bestQuiz: 5, perfect: true } });
    expect(stateOf(p, 'ITA')).toBe('available');
  });
});

import { ACHIEVEMENTS, claimWeekly, isoWeek, rollWeek, weeklyFor, WEEKLY_COUNT } from '../src/game/achievements';
import { newGame } from '../src/core/store';

describe('Weekly challenges and secret badges', () => {
  it('computes ISO weeks and picks distinct challenges per week', () => {
    expect(isoWeek(new Date(2026, 11, 22))).toBe('2026-W52');
    expect(isoWeek(new Date(2021, 0, 3))).toBe('2020-W53');
    const ids = weeklyFor('2026-W52').map((w) => w.id);
    expect(new Set(ids).size).toBe(WEEKLY_COUNT);
  });
  it('counts progress from the start of the week and pays gems once', () => {
    const s = newGame();
    s.stats.battlesWon = 7; s.stats.correctAnswers = 40; s.stats.minigamesWon = 5; s.stats.quizzesPerfect = 2;
    const now = new Date(2026, 11, 22);
    rollWeek(s, now);
    expect(claimWeekly(s, now)).toEqual([]);
    for (const w of weeklyFor(s.weekly.week)) {
      if (w.id === 'battles') s.stats.battlesWon += 3;
      if (w.id === 'answers') s.stats.correctAnswers += 25;
      if (w.id === 'minigames') s.stats.minigamesWon += 3;
      if (w.id === 'perfect') s.stats.quizzesPerfect += 1;
      if (w.id === 'practice') s.missions.practice_played = 4;
      if (w.id === 'research') s.tech = { rifle: 2 } as typeof s.tech;
    }
    const gems = s.gems;
    const paid = claimWeekly(s, now);
    expect(paid).toHaveLength(WEEKLY_COUNT);
    expect(s.gems).toBe(gems + paid.reduce((a, w) => a + w.gems, 0));
    expect(claimWeekly(s, now)).toEqual([]);
  });
  it('has hidden badges with their own tests', () => {
    const hidden = ACHIEVEMENTS.filter((a) => a.hidden);
    expect(hidden.length).toBeGreaterThanOrEqual(3);
    const s = newGame();
    s.missions.comeback = 1;
    expect(ACHIEVEMENTS.find((a) => a.id === 'secret_comeback')!.test(s)).toBe(true);
  });
});
