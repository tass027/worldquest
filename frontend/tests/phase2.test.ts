/** Phase 2 logic: generalised quiz runs, dynamic i18n keys. */
import { describe, expect, it } from 'vitest';
import en from '../src/locales/en.json';
import it_ from '../src/locales/it.json';
import fr from '../src/locales/fr.json';
import ar from '../src/locales/ar.json';
import { ANY_COUNTRY, QUESTIONS, QuizEngine } from '../src/game/quiz-engine';
import { dailyQuestions } from '../src/game/daily';
import { REGIONS } from '../src/data/countries';
import { TECH_TREE } from '../src/game/tech-tree';
import { ACHIEVEMENTS, MISSIONS } from '../src/game/achievements';

const get = (o: unknown, path: string): unknown => path.split('.').reduce<unknown>((a, k) => (a as Record<string, unknown> | undefined)?.[k], o);

describe('generalised quiz runs', () => {
  it('daily challenge uses five deterministic questions from any country', () => {
    const a = dailyQuestions('2026-12-20');
    expect(a.map((q) => q.id)).toEqual(dailyQuestions('2026-12-20').map((q) => q.id));
    const q = new QuizEngine(ANY_COUNTRY, 2, Math.random, a);
    expect(q.total).toBe(5);
    expect(q.passMark).toBe(3);
  });
  it('review shrinks to the available pool and scales the pass mark', () => {
    const q = new QuizEngine(ANY_COUNTRY, 1, Math.random, QUESTIONS.slice(0, 2));
    expect(q.total).toBe(2);
    expect(q.passMark).toBe(2);
    q.answer(q.state.current!.correct, 10, 30);
    q.answer(q.state.current!.correct, 10, 30);
    expect(q.state.finished).toBe(true);
    expect(q.perfect).toBe(true);
  });
});

describe('dynamic i18n keys exist in all languages', () => {
  const keys: string[] = [
    ...TECH_TREE.flatMap((n) => [`tech.node.${n.id}`, `tech.branch.${n.branch}`, ...Object.keys(n.effect).map((e) => `tech.effect.${e}`)]),
    ...ACHIEVEMENTS.flatMap((a) => [`achievements.list.${a.id}.name`, `achievements.list.${a.id}.desc`]),
    ...MISSIONS.map((m) => `achievements.mission.${m.id}`),
    ...REGIONS.map((r) => `region.${r.id}`),
  ];
  for (const [name, dict] of [['en', en], ['fr', fr], ['it', it_], ['ar', ar]] as const) {
    it(`${name} has every dynamic key`, () => {
      const missing = keys.filter((k) => typeof get(dict, k) !== 'string');
      expect(missing).toEqual([]);
    });
  }
});
