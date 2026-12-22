import { describe, expect, it } from 'vitest';
import { QuizEngine, QUESTIONS, isCorrect, streakBonus, timeLimit } from '../src/game/quiz-engine';
import { createRng } from '../src/core/rng';
import { COUNTRIES } from '../src/data/countries';

describe('question bank', () => {
  it('has at least 20 unique questions per country, in four languages', () => {
    for (const c of COUNTRIES) {
      const qs = QUESTIONS.filter((q) => q.country === c.id);
      expect(qs.length).toBeGreaterThanOrEqual(20);
      expect(new Set(qs.map((q) => q.text.en)).size).toBe(qs.length);
      for (const q of qs) {
        for (const l of ['en', 'fr', 'it', 'ar'] as const) {
          expect(q.text[l], `${q.id} ${l}`).toBeTruthy();
          q.answers.forEach((a) => expect(a[l], `${q.id} answer ${l}`).toBeTruthy());
          expect(q.explanation[l], `${q.id} explanation ${l}`).toBeTruthy();
        }
      }
    }
  });
});

describe('quiz engine', () => {
  it('asks 5 questions and passes with 3+ correct', () => {
    const quiz = new QuizEngine('ITA', 1, createRng(1));
    let n = 0;
    while (!quiz.state.finished) {
      const q = quiz.state.current!;
      const ans = q.type === 'order' ? q.answers.map((_, i) => i) : q.type === 'tf' ? q.correct : n < 3 ? q.correct : (q.correct + 1) % q.answers.length;
      quiz.answer(ans, 10, 30);
      n++;
    }
    expect(n).toBe(5);
    expect(quiz.state.correctCount).toBeGreaterThanOrEqual(3);
    expect(quiz.passed).toBe(true);
  });

  it('adapts difficulty up after correct answers', () => {
    const quiz = new QuizEngine('JPN', 1, createRng(2));
    const q = quiz.state.current!;
    quiz.answer(q.type === 'order' ? q.answers.map((_, i) => i) : q.correct, 20, 30);
    expect(quiz.state.targetDifficulty).toBe(2);
  });

  it('50/50 hides two wrong answers once', () => {
    const quiz = new QuizEngine('FRA', 1, createRng(3));
    while (!['mcq', 'photo', 'audio'].includes(quiz.state.current!.type)) quiz.answer(0, 0, 30);
    const hidden = quiz.useFifty();
    expect(hidden).toHaveLength(2);
    expect(hidden).not.toContain(quiz.state.current!.correct);
    expect(quiz.useFifty()).toEqual([]);
  });

  it('hint without text removes one more wrong answer', () => {
    const quiz = new QuizEngine('MAR', 1, createRng(5));
    const q = QUESTIONS.find((x) => x.country === 'MAR' && x.type === 'mcq' && !x.hint.en)!;
    quiz.state.current = q;
    quiz.state.hidden = [];
    const r = quiz.useHint('fr')!;
    expect(r.text).toBeNull();
    expect(r.removed).not.toBe(q.correct);
    expect(quiz.state.hidden).toEqual([r.removed]);
    expect(quiz.useHint('fr')).toBeNull();
  });

  it('skip swaps the question without counting it', () => {
    const quiz = new QuizEngine('ESP', 1, createRng(4));
    const before = quiz.state.current!.id;
    quiz.useSkip();
    expect(quiz.state.current!.id).not.toBe(before);
    expect(quiz.state.index).toBe(0);
  });

  it('streak bonus and timers follow the spec', () => {
    expect(streakBonus(1)).toBe(0);
    expect(streakBonus(3)).toBeCloseTo(0.15);
    expect(streakBonus(10)).toBe(0.25);
    expect(timeLimit(3)).toBeLessThan(timeLimit(1));
  });

  it('checks order questions', () => {
    const q = QUESTIONS.find((x) => x.type === 'order')!;
    expect(isCorrect(q, [0, 1, 2])).toBe(true);
    expect(isCorrect(q, [1, 0, 2])).toBe(false);
  });
});

describe('resume after a page reload', () => {
  it('a snapshot rebuilds the same run at the same question', async () => {
    const { QuizEngine } = await import('../src/game/quiz-engine');
    const { createRng } = await import('../src/core/rng');
    const q = new QuizEngine('TUN', 1, createRng(5));
    q.answer(q.state.current!.correct, 10, 30);
    q.useFifty();
    const snap = JSON.parse(JSON.stringify(q.snapshot()));
    const r = QuizEngine.fromSnapshot(snap, 1, createRng(9))!;
    expect(r.state.index).toBe(1);
    expect(r.state.current?.id).toBe(q.state.current?.id);
    expect(r.state.correctCount).toBe(q.state.correctCount);
    expect(r.state.lifelinesUsed.fifty).toBe(true);
    expect(r.state.hidden).toEqual(q.state.hidden);
    expect(r.total).toBe(q.total);
    r.answer(r.state.current!.correct, 5, 30);
    expect(r.state.asked.map((x) => x.id)).not.toContain(r.state.current?.id);
  });
});
