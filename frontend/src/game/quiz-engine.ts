/**
 * Quiz engine (spec §4.4). Pure state machine, no DOM.
 *  - 5 questions per country, picked adaptively: a correct answer raises the target difficulty,
 *    a wrong one lowers it (bounded 1..3). Start difficulty follows the country level.
 *  - Lifelines, once each per quiz: 50/50 (hides two wrong answers), skip (swap the question, no
 *    penalty), hint.
 *  - Timer with speed bonus; level-3 countries have a shorter timer (spec: "timed quiz").
 *  - Streaks: consecutive correct answers give +5% attack per step from x2 (capped at +25%),
 *    carried into the next battle.
 *  - Pass with at least 3 correct; fewer gives a penalty (handled by the progression rules).
 */
import type { Lang } from '../core/i18n';
import { shuffle, type Rng } from '../core/rng';
import raw from '../../../shared/questions.json';

export type QType = 'mcq' | 'tf' | 'photo' | 'order' | 'audio';
export type L10n = Record<Lang, string>;

export interface Question {
  id: string;
  country: string;
  category: string;
  type: QType;
  difficulty: 1 | 2 | 3;
  text: L10n;
  answers: L10n[];
  correct: number;
  explanation: L10n;
  hint: L10n;
  media?: { kind: 'flag'; id: string } | { kind: 'speech'; text: string; lang: string } | { kind: 'image'; src: string; credit: string };
}

export const QUESTIONS: Question[] = (raw as { questions: Question[] }).questions;
export const QUESTIONS_PER_QUIZ = 5;
export const PASS_MARK = 3;
export const ANY_COUNTRY = '*';
export const XP_PER_CORRECT = 20;
export const GOLD_PER_CORRECT = 30;

export type Lifeline = 'fifty' | 'skip' | 'hint';

export interface AnswerResult {
  correct: boolean;
  correctIndex: number;
  points: number;
  speedBonus: number;
  streak: number;
}

export interface QuizState {
  country: string;
  asked: Question[];
  current: Question | null;
  index: number; // 0-based question number
  correctCount: number;
  streak: number;
  bestStreak: number;
  score: number;
  targetDifficulty: number;
  lifelinesUsed: Record<Lifeline, boolean>;
  hidden: number[]; // answer indices hidden by 50/50
  missed: string[];
  finished: boolean;
}

export function timeLimit(level: number): number {
  return level >= 3 ? 18 : level === 2 ? 25 : 30;
}

export function streakBonus(streak: number): number {
  return streak >= 2 ? Math.min(0.25, streak * 0.05) : 0;
}

/** What `QuizEngine.snapshot()` returns: plain JSON. */
export interface QuizSnapshot {
  pool: string[];
  total: number;
  state: Omit<QuizState, 'asked' | 'current'> & { asked: string[]; current: string | null };
}

export class QuizEngine {
  readonly state: QuizState;
  private pool: Question[];

  /** Number of questions in this run (5 for a country; daily/review runs may differ). */
  readonly total: number;
  /** Correct answers needed to pass this run. */
  readonly passMark: number;

  /**
   * `country` filters the bank; pass `ANY_COUNTRY` to use the bank as given (daily challenge, review).
   * `total` defaults to 5; smaller pools (review of 2 missed questions) shrink the run to fit.
   */
  constructor(country: string, level: number, private rng: Rng = Math.random, bank: Question[] = QUESTIONS, total = QUESTIONS_PER_QUIZ) {
    this.pool = shuffle(country === ANY_COUNTRY ? bank : bank.filter((q) => q.country === country), rng);
    if (!this.pool.length) throw new Error(`No questions for ${country}`);
    if (country !== ANY_COUNTRY && this.pool.length < total) throw new Error(`Not enough questions for ${country}`);
    this.total = Math.min(total, this.pool.length);
    this.passMark = Math.min(PASS_MARK, Math.ceil(this.total * 0.6));
    this.state = {
      country, asked: [], current: null, index: 0, correctCount: 0, streak: 0, bestStreak: 0, score: 0,
      targetDifficulty: Math.min(3, Math.max(1, level)),
      lifelinesUsed: { fifty: false, skip: false, hint: false }, hidden: [], missed: [], finished: false,
    };
    this.state.current = this.pickNext();
  }

  /** Picks the unused question closest to the target difficulty (adaptive difficulty). */
  private pickNext(): Question | null {
    const used = new Set(this.state.asked.map((q) => q.id));
    const remaining = this.pool.filter((q) => !used.has(q.id) && q.id !== this.state.current?.id);
    if (!remaining.length) return null;
    const target = this.state.targetDifficulty;
    remaining.sort((a, b) => Math.abs(a.difficulty - target) - Math.abs(b.difficulty - target));
    const best = Math.abs(remaining[0].difficulty - target);
    const ties = remaining.filter((q) => Math.abs(q.difficulty - target) === best);
    return ties[Math.floor(this.rng() * ties.length)];
  }

  /** `answer` is an index for choice questions, or the submitted order (indices) for `order`. */
  answer(answer: number | number[] | null, secondsLeft: number, limit: number): AnswerResult {
    const q = this.state.current;
    if (!q || this.state.finished) throw new Error('No active question');
    const correct = answer !== null && isCorrect(q, answer);
    const s = this.state;
    let points = 0;
    let speedBonus = 0;
    if (correct) {
      s.correctCount++;
      s.streak++;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
      speedBonus = Math.round(50 * Math.max(0, secondsLeft) / limit);
      points = 100 + speedBonus + (s.streak >= 2 ? 10 * s.streak : 0);
      s.score += points;
      s.targetDifficulty = Math.min(3, s.targetDifficulty + 1);
    } else {
      s.streak = 0;
      s.missed.push(q.id);
      s.targetDifficulty = Math.max(1, s.targetDifficulty - 1);
    }
    s.asked.push(q);
    s.index++;
    s.hidden = [];
    if (s.index >= this.total) {
      s.finished = true;
      s.current = null;
    } else {
      s.current = this.pickNext();
      if (!s.current) s.finished = true;
    }
    return { correct, correctIndex: q.correct, points, speedBonus, streak: s.streak };
  }

  useFifty(): number[] {
    const q = this.state.current;
    if (!q || this.state.lifelinesUsed.fifty || !['mcq', 'photo', 'audio'].includes(q.type)) return [];
    const wrong = q.answers.map((_, i) => i).filter((i) => i !== q.correct);
    this.state.hidden = shuffle(wrong, this.rng).slice(0, 2);
    this.state.lifelinesUsed.fifty = true;
    return this.state.hidden;
  }

  /** Shop scroll: every lifeline becomes usable again (once per scroll, handled by the caller). */
  restoreLifelines(): void {
    this.state.lifelinesUsed = { fifty: false, skip: false, hint: false };
  }

  useSkip(): Question | null {
    if (this.state.lifelinesUsed.skip || !this.state.current) return null;
    const replacement = this.pickNext();
    if (!replacement) return null;
    this.state.lifelinesUsed.skip = true;
    this.state.current = replacement;
    this.state.hidden = [];
    return replacement;
  }

  /**
   * Hint lifeline. Returns the question's written hint; when it has none, a choice question
   * loses one more wrong answer instead (`removed`), so the lifeline is never wasted.
   */
  useHint(lang: Lang): { text: string | null; removed: number | null } | null {
    const q = this.state.current;
    if (!q || this.state.lifelinesUsed.hint) return null;
    this.state.lifelinesUsed.hint = true;
    const text = q.hint[lang] || q.hint.en || null;
    if (text || !['mcq', 'photo', 'audio'].includes(q.type)) return { text, removed: null };
    const left = q.answers.map((_, i) => i).filter((i) => i !== q.correct && !this.state.hidden.includes(i));
    const removed = left.length > 1 ? shuffle(left, this.rng)[0] : null;
    if (removed !== null) this.state.hidden = [...this.state.hidden, removed];
    return { text: null, removed };
  }

  /**
   * Serialisable copy of the run (question ids instead of question objects) so a page reload can
   * resume it (core/session.ts). `fromSnapshot` rebuilds the same run at the same question.
   */
  snapshot(): QuizSnapshot {
    const st = this.state;
    return {
      pool: this.pool.map((q) => q.id), total: this.total,
      state: { ...st, asked: st.asked.map((q) => q.id), current: st.current?.id ?? null },
    };
  }

  static fromSnapshot(snap: QuizSnapshot, level: number, rng: Rng = Math.random): QuizEngine | null {
    const byId = (id: string) => questionById(id);
    const pool = snap.pool.map(byId);
    const asked = snap.state.asked.map(byId);
    if (pool.some((q) => !q) || asked.some((q) => !q)) return null; // the question bank changed
    const e = new QuizEngine(ANY_COUNTRY, level, rng, pool as Question[], snap.total);
    e.pool = pool as Question[];
    Object.assign(e.state, snap.state, { asked, current: snap.state.current ? byId(snap.state.current) ?? null : null });
    return e;
  }

  get passed(): boolean {
    return this.state.correctCount >= this.passMark;
  }

  get perfect(): boolean {
    return this.state.finished && this.state.correctCount === this.total;
  }
}

export function isCorrect(q: Question, answer: number | number[]): boolean {
  if (q.type === 'order') {
    return Array.isArray(answer) && answer.length === q.answers.length && answer.every((v, i) => v === i);
  }
  return answer === q.correct;
}

export function questionsFor(country: string): Question[] {
  return QUESTIONS.filter((q) => q.country === country);
}

export function questionById(id: string): Question | undefined {
  return QUESTIONS.find((q) => q.id === id);
}
