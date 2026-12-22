/**
 * Daily challenge (spec §4.6): five questions, identical for every player on a given date, drawn from
 * all countries. The first run of the day pays out and extends the daily streak; replays are practice.
 */
import { fmt, pick, t } from '../../core/i18n';
import { go } from '../../core/router';
import { store } from '../../core/store';
import { createRng, hashSeed } from '../../core/rng';
import { engine } from '../../scenes/engine';
import { COUNTRIES, getCountry } from '../../data/countries';
import { ANY_COUNTRY, QuizEngine, XP_PER_CORRECT } from '../../game/quiz-engine';
import { dailyCountry, dailyQuestions, isConsecutive, todayKey } from '../../game/daily';
import { announceLevelUp, evaluateAndReward, gainXp } from '../../game/flow';
import type { HeroLevelUp } from '../../game/hero-progress';
import { h } from '../dom';
import { submitDaily } from '../../core/api';
import { countryStage } from '../ds/country-stage';
import { dsIcon, goldButton } from '../ds/components';
import { resultModal, runQuiz } from './quiz';

export const DAILY_GOLD_PER_CORRECT = 40;
export const DAILY_PERFECT_BONUS = 150;

export default function dailyScreen(root: HTMLElement): () => void {
  engine.hide();
  const date = todayKey();
  const done = store.state.daily.date === date && store.state.daily.done;
  const featured = getCountry(dailyCountry(date, COUNTRIES.map((c) => c.id)));
  const dateLabel = new Intl.DateTimeFormat(document.documentElement.lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  // Spec 06: the daily challenge lives on the featured country's painted stage.
  const stage = countryStage(root, { country: featured, title: t('daily.title'), subtitle: dateLabel, back: '/home', cls: 'dl' });
  let dispose: () => void = () => stage.dispose();

  const start = () => {
    stage.dispose();
    root.replaceChildren();
    const q = new QuizEngine(ANY_COUNTRY, 2, createRng(hashSeed(date)), dailyQuestions(date));
    dispose = runQuiz(root, {
      title: t('daily.title'), back: '/daily', engine: q, level: 2, accent: featured.accent[0],
      onFinish: (run) => {
        const s = run.state;
        const first = !done;
        const gold = first ? s.correctCount * DAILY_GOLD_PER_CORRECT + (run.perfect ? DAILY_PERFECT_BONUS : 0) : 0;
        const xp = first ? s.correctCount * XP_PER_CORRECT : 0;
        let up: HeroLevelUp | null = null;
        store.update((x) => {
          x.stats.questionsAnswered += s.asked.length;
          x.stats.correctAnswers += s.correctCount;
          x.missed = Array.from(new Set([...x.missed, ...s.missed])).slice(-60);
          if (first) {
            x.stats.dailyStreak = isConsecutive(x.daily.date, date) ? x.stats.dailyStreak + 1 : 1;
            x.daily = { date, done: true, score: s.score };
            x.gold += gold;
            up = gainXp(x, xp);
          }
        });
        announceLevelUp(up);
        evaluateAndReward();
        if (first) void submitDaily(s.score, s.correctCount);
        resultModal(run, gold, xp, '/daily', () => go('/daily'));
      },
    });
  };

  // Streak strip: the last seven days, lit for each day of the current streak (today included once done).
  const streak = store.state.stats.dailyStreak;
  const lit = Math.min(7, done ? streak : isConsecutive(store.state.daily.date, date) ? streak : 0);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    const on = done ? i >= 7 - lit : i >= 6 - lit && i < 6;
    return h('li', { class: `dl-day ${on ? 'on' : ''} ${i === 6 ? 'today' : ''}`.trim() },
      h('span', {}, new Intl.DateTimeFormat(document.documentElement.lang, { weekday: 'narrow' }).format(d)), dsIcon('star'));
  });
  stage.main.append(h('article', { class: 'cc-detail dl-card' },
    h('h2', { class: 'cc-d-name' }, t('daily.heading')),
    h('p', { class: 'dl-body' }, t('daily.body', { country: pick(featured.name) })),
    h('ul', { class: 'dl-days', 'aria-label': t('daily.streak') }, ...days),
    h('div', { class: 'dl-rewards' },
      h('div', {}, dsIcon('coin'), h('b', {}, `+${fmt(DAILY_GOLD_PER_CORRECT)}`), h('span', {}, t('daily.per_correct'))),
      h('div', {}, dsIcon('trophy'), h('b', {}, `+${fmt(DAILY_PERFECT_BONUS)}`), h('span', {}, t('daily.perfect_bonus'))),
      h('div', {}, dsIcon('star'), h('b', {}, `×${fmt(streak)}`), h('span', {}, t('daily.streak')))),
    done ? h('p', { class: 'dl-done' }, dsIcon('check'), t('daily.done', { score: fmt(store.state.daily.score) })) : null));
  stage.actions.append(goldButton(done ? t('daily.replay') : t('daily.start'), start, { chevron: true, size: done ? 'md' : 'lg', cls: done ? 'dark' : '' }));
  return () => dispose();
}
