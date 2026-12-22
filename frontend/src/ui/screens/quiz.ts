/**
 * Quiz screen (mockups 6 and 7): question with media (flag, spoken audio), four answers, timer ring,
 * lifelines (50/50, skip, hint), streak with attack bonus, explanation after each answer, adaptive
 * difficulty from the engine. Arabic mirrors automatically (logical CSS). Also used for the daily
 * challenge and review mode through `runQuiz()` with a custom question list.
 */
import { fmt, lang, pick, t } from '../../core/i18n';
import { go } from '../../core/router';
import { store } from '../../core/store';
import { audio } from '../../core/audio';
import { createRng, hashSeed, shuffle } from '../../core/rng';
import { getCountry, type Country } from '../../data/countries';
import { QuizEngine, type QuizSnapshot, GOLD_PER_CORRECT, XP_PER_CORRECT, streakBonus, timeLimit, type Question } from '../../game/quiz-engine';
import { completeTest, routeForTest } from '../../game/flow';
import { loadRun, saveRun, clearRun, guardUnload } from '../../core/session';
import { engine } from '../../scenes/engine';
import { button, h, icon, modal, svg, toast } from '../dom';
import { flagSvg } from '../flags';
import { advise, sayInLanguage } from '../advisor';
import { countryStage, sideStat, hourglass, clock } from '../ds/country-stage';
import { goldButton, ornateFrame } from '../ds/components';
import { resultCard } from '../ds/result-card';
import { assetUrl } from '../ds/assets';

export interface QuizRunOptions {
  title: string;
  back: string;
  engine: QuizEngine;
  level: number;
  accent?: string;
  /** Country for the stage (backdrop, host, flag); null for the daily challenge and review. */
  country?: Country | null;
  onFinish: (q: QuizEngine) => void;
  /** Called whenever the run changes (new question, answer, lifeline) so it can be saved. */
  onProgress?: (q: QuizEngine) => void;
}

/** A country quiz kept for page reloads (core/session.ts). */
interface QuizRun { snap?: QuizSnapshot; done?: boolean; next?: string }

export default function quizScreen(root: HTMLElement, params: { id: string }): () => void {
  const country = getCountry(params.id);
  // The run is saved after every question so a page reload resumes it (same questions, same score)
  // instead of dealing a fresh quiz; a finished quiz is never scored twice.
  const runKey = `quiz:${country.id}`;
  const saved = loadRun<QuizRun>(runKey);
  if (saved?.done) {
    clearRun(runKey);
    setTimeout(() => go(saved.next ?? `/country/${country.id}`), 0);
    return () => undefined;
  }
  const rng = createRng(hashSeed(`${country.id}:${Date.now()}`));
  const quiz = (saved?.snap && QuizEngine.fromSnapshot(saved.snap, country.level, rng)) || new QuizEngine(country.id, country.level, rng);
  return runQuiz(root, {
    onProgress: (q) => saveRun(runKey, { snap: q.snapshot() } satisfies QuizRun),
    title: t('quiz.title', { country: pick(country.name) }), back: `/country/${country.id}`, engine: quiz, level: country.level, accent: country.accent[0], country,
    onFinish: (q) => {
      const s = q.state;
      const gold = s.correctCount * GOLD_PER_CORRECT + Math.round(s.score / 20);
      const xp = s.correctCount * XP_PER_CORRECT;
      const r = completeTest(country.id, 'quiz', q.passed, { quizCorrect: s.correctCount, quizPerfect: q.perfect, quizXp: xp, quizGold: gold, streak: s.bestStreak });
      store.update((x) => {
        x.stats.questionsAnswered += s.asked.length;
        x.stats.correctAnswers += s.correctCount;
        x.missed = Array.from(new Set([...x.missed, ...s.missed])).slice(-60);
        x.missions.streakBonus = Math.round(streakBonus(s.bestStreak) * 100);
      });
      const next = q.passed ? routeForTest(country.id, r.next) : `/country/${country.id}`;
      saveRun(runKey, { done: true, next } satisfies QuizRun);
      resultModal(q, r.rewards.gold, r.rewards.xp, next, () => { clearRun(runKey); go(`/quiz/${country.id}`); }, () => clearRun(runKey));
      if (!q.passed && r.offerHint) advise('hint_offer');
    },
  });
}

export function resultModal(q: QuizEngine, gold: number, xp: number, next: string, retry: () => void, onLeave?: () => void): void {
  const s = q.state;
  audio.play(q.passed ? 'victory' : 'defeat');
  const close = modal(resultCard([
    h('p', { class: 'title sm' }, t('quiz.result')),
    h('h2', { class: `title xl ${q.passed ? 'gold' : ''}` }, t('quiz.score', { n: s.correctCount, total: q.total })),
    h('p', {}, t(q.perfect ? 'quiz.perfect' : q.passed ? 'quiz.passed' : 'quiz.failed')),
    h('div', { class: 'row wrap reward-row' },
      h('div', { class: 'reward' }, h('b', { class: `num ${gold >= 0 ? 'gold' : 'danger'}` }, `${gold >= 0 ? '+' : '−'}${fmt(Math.abs(gold))}`), h('span', {}, t('reward.gold'))),
      h('div', { class: 'reward' }, h('b', { class: 'num' }, `+${fmt(xp)}`), h('span', {}, t('reward.xp'))),
      h('div', { class: 'reward' }, h('b', { class: 'num' }, `×${s.bestStreak}`), h('span', {}, t('reward.streak')))),
    gold < 0 ? h('p', { class: 'danger' }, t('minigame.gold_lost', { n: fmt(-gold) })) : null,
    s.bestStreak >= 2 ? h('p', { class: 'muted' }, t('quiz.streak_carry', { pct: Math.round(streakBonus(s.bestStreak) * 100) })) : null,
    h('div', { class: 'ds-row' },
      !q.passed ? goldButton(t('common.retry'), () => { close(); retry(); }, { cls: 'dark' }) : null,
      goldButton(t('common.continue'), () => { close(); onLeave?.(); go(next); }, { chevron: true }))]), undefined, false);
}

export function runQuiz(root: HTMLElement, o: QuizRunOptions): () => void {
  engine.hide();
  const q = o.engine;
  const stage = countryStage(root, { country: o.country ?? null, title: o.title, back: o.back, cls: 'cs-quiz' });
  const timerNum = h('span', {});
  const timerBox = sideStat(t('quiz.time'), timerNum, 'cs-timer');
  timerBox.el.querySelector('.cs-stat-value')?.prepend(hourglass());
  const scoreBox = sideStat(t('cs.score'), '0');
  const media = ornateFrame([], { cls: 'cs-media slim' });
  const text = h('span', { class: 'q-text' });
  const count = h('span', { class: 'q-count' });
  const answers = h('div', { class: 'answers' });
  const feedback = h('div', { class: 'feedback hidden', 'aria-live': 'assertive' });
  const streakEl = h('b', { class: 'num gold' });
  const streakPct = h('span', { class: 'muted' });
  const lifelines = {
    fifty: goldButton(t('quiz.fifty'), () => useFifty(), { cls: 'dark' }),
    skip: goldButton(t('quiz.skip'), () => useSkip(), { cls: 'dark' }),
    hint: goldButton(t('quiz.hint'), () => useHint(), { cls: 'dark' }),
  };
  // Scroll of wisdom (bought with gems in the shop): restores the three lifelines once.
  const scrollBtn = store.state.boosts.scroll > 0 ? goldButton(t('shop.item.scroll.use', { n: store.state.boosts.scroll }), () => {
    store.update((st) => { st.boosts.scroll = Math.max(0, st.boosts.scroll - 1); });
    q.restoreLifelines();
    scrollBtn?.remove();
    toast(t('shop.item.scroll.used'), 'success');
    updateSide();
  }, { cls: 'dark' }) : null;
  const qrow = h('div', { class: 'cs-qrow' }, media, answers);
  stage.main.append(h('h2', { class: 'cs-parch' }, count, text), qrow, feedback);
  stage.side.append(timerBox.el, scoreBox.el,
    ornateFrame([h('span', { class: 'cs-stat-label' }, t('quiz.streak')), streakEl, streakPct], { cls: 'cs-stat slim' }),
    ornateFrame([h('span', { class: 'cs-stat-label' }, t('quiz.lifelines')), h('div', { class: 'cs-life' }, lifelines.fifty, lifelines.skip, lifelines.hint, scrollBtn)], { cls: 'cs-stat slim' }));
  const nextBtn = goldButton(t('common.next'), () => (q.state.finished ? o.onFinish(q) : show()), { chevron: true, cls: 'dark cs-next', disabled: true });
  stage.actions.append(nextBtn);

  let limit = timeLimit(o.level);
  let left = limit;
  let timer: ReturnType<typeof setInterval> | null = null;
  let locked = false;
  let order: number[] = [];
  let answerOrder: number[] = [];

  const updateSide = () => {
    streakEl.textContent = `×${q.state.streak}`;
    streakPct.textContent = t('quiz.attack_bonus', { pct: Math.round(streakBonus(q.state.streak) * 100) });
    (Object.keys(lifelines) as (keyof typeof lifelines)[]).forEach((k) => (lifelines[k].disabled = q.state.lifelinesUsed[k] || locked));
    scoreBox.set(`${q.state.correctCount} / ${q.total}`);
  };

  const tick = () => {
    left -= 1;
    timerNum.textContent = clock(left);
    timerBox.el.classList.toggle('urgent', left <= 5);
    if (left <= 5 && left > 0) audio.play('tick');
    if (left <= 0) submit(null);
  };

  function show(): void {
    const cur = q.state.current;
    if (!cur) return;
    locked = false;
    feedback.classList.add('hidden');
    stage.setSubtitle(t('cs.question', { n: q.state.index + 1, total: q.total }));
    count.textContent = t('quiz.counter', { n: q.state.index + 1, total: q.total });
    nextBtn.disabled = true;
    text.textContent = pick(cur.text);
    renderMedia(cur);
    renderAnswers(cur);
    limit = timeLimit(o.level) + (cur.type === 'order' ? 10 : 0);
    left = limit + 1;
    if (timer) clearInterval(timer);
    tick();
    timer = setInterval(tick, 1000);
    updateSide();
    o.onProgress?.(q);
  }

  function renderMedia(cur: Question): void {
    const m = cur.media;
    media.querySelectorAll(':scope > :not(.ds-corner)').forEach((n) => n.remove());
    // Questions without their own media get a picture (review 2): a drop-in painting for the
    // question's topic (assets/quiz/<country>/<category>), else the country's card painting for
    // history, culture and sport, else the flag.
    const art = !m ? quizArt(cur) : null;
    if (art) {
      qrow.classList.remove('no-media');
      media.classList.remove('hidden');
      media.append(h('img', { class: 'q-art', src: art, alt: '' }));
      return;
    }
    const fallback = !m && o.country ? o.country.id : null;
    qrow.classList.toggle('no-media', !m && !fallback);
    if (fallback) { media.classList.remove('hidden'); media.append(svg(flagSvg(fallback, 220), 'q-flag')); return; }
    if (!m) { media.classList.add('hidden'); return; }
    media.classList.remove('hidden');
    if (m.kind === 'flag') media.append(svg(flagSvg(m.id, 220), 'q-flag'));
    else if (m.kind === 'speech') {
      const play = () => { if (!sayInLanguage(m.text, m.lang)) toast(t('quiz.audio_unsupported'), 'danger'); };
      media.append(button([icon('sound'), t('quiz.listen')], play, 'lg listen'));
      setTimeout(play, 400);
    } else if (m.kind === 'image') {
      media.append(h('figure', {}, h('img', { src: m.src, alt: '' }), h('figcaption', { class: 'muted' }, m.credit)));
    }
  }

  function renderAnswers(cur: Question): void {
    answers.replaceChildren();
    answers.className = `answers ${cur.type}`;
    if (cur.type === 'tf') {
      answerOrder = [0, 1];
      answers.append(...[0, 1].map((i) => answerBtn(i, t(i === 0 ? 'common.true' : 'common.false'), String.fromCharCode(65 + i))));
      return;
    }
    if (cur.type === 'order') {
      order = shuffle(cur.answers.map((_, i) => i));
      if (order.every((v, i) => v === i)) order.reverse();
      renderOrder(cur);
      return;
    }
    answerOrder = cur.answers.map((_, i) => i);
    answers.append(...answerOrder.map((i, k) => answerBtn(i, pick(cur.answers[i]), String.fromCharCode(65 + k))));
  }

  function answerBtn(i: number, label: string, letter: string): HTMLButtonElement {
    const b = button([h('span', { class: 'letter' }, letter), h('span', { class: 'label' }, label)], () => submit(i), 'answer');
    b.dataset.index = String(i);
    if (q.state.hidden.includes(i)) b.classList.add('eliminated');
    return b;
  }

  /** Drag-and-drop ordering with keyboard/tap fallback (move up/down buttons). */
  function renderOrder(cur: Question): void {
    answers.replaceChildren();
    const list = h('ol', { class: 'order-list' });
    order.forEach((idx, pos) => {
      const li = h('li', { class: 'order-item panel tight', draggable: 'true' },
        h('span', { class: 'grip', 'aria-hidden': 'true' }, '⋮⋮'), h('span', { class: 'grow' }, pick(cur.answers[idx])),
        button('▲', () => move(pos, -1), 'icon ghost', { 'aria-label': t('quiz.move_up'), disabled: pos === 0 }),
        button('▼', () => move(pos, 1), 'icon ghost', { 'aria-label': t('quiz.move_down'), disabled: pos === order.length - 1 }));
      li.addEventListener('dragstart', (e) => e.dataTransfer?.setData('text/plain', String(pos)));
      li.addEventListener('dragover', (e) => e.preventDefault());
      li.addEventListener('drop', (e) => {
        e.preventDefault();
        const from = Number(e.dataTransfer?.getData('text/plain'));
        const [it] = order.splice(from, 1);
        order.splice(pos, 0, it);
        audio.play('card');
        renderOrder(cur);
      });
      list.append(li);
    });
    answers.append(list, button(t('quiz.submit_order'), () => submit(order.slice()), 'primary'));
  }

  function move(pos: number, d: number): void {
    const cur = q.state.current!;
    const np = pos + d;
    [order[pos], order[np]] = [order[np], order[pos]];
    renderOrder(cur);
  }

  function submit(ans: number | number[] | null): void {
    if (locked || !q.state.current) return;
    locked = true;
    if (timer) clearInterval(timer);
    const cur = q.state.current;
    const r = q.answer(ans, left, limit);
    audio.play(r.correct ? 'success' : 'error');
    answers.querySelectorAll<HTMLButtonElement>('.answer').forEach((b) => {
      const i = Number(b.dataset.index);
      b.disabled = true;
      if (i === r.correctIndex) b.classList.add('correct');
      else if (i === ans) b.classList.add('wrong');
    });
    feedback.replaceChildren(
      h('strong', { class: r.correct ? 'ok' : 'danger' }, r.correct ? t('quiz.correct', { xp: XP_PER_CORRECT, bonus: r.speedBonus }) : ans === null ? t('quiz.timeout') : t('quiz.wrong')),
      h('p', {}, pick(cur.explanation)));
    nextBtn.disabled = false;
    nextBtn.querySelector('.ds-gb-label')!.textContent = q.state.finished ? t('quiz.finish') : t('common.next');
    nextBtn.focus({ preventScroll: true }); // focusing must not scroll the stage (review 2: top bar was cut)
    feedback.className = `feedback ${r.correct ? 'good' : 'bad'}`;
    o.onProgress?.(q);
    if (r.streak >= 3) toast(t('quiz.streak_toast', { n: r.streak, pct: Math.round(streakBonus(r.streak) * 100) }), 'success', 1800);
    updateSide();
  }

  function useFifty(): void {
    const hidden = q.useFifty();
    hidden.forEach((i) => answers.querySelector(`[data-index="${i}"]`)?.classList.add('eliminated'));
    if (!hidden.length) toast(t('quiz.fifty_na'), 'danger');
    audio.play('whoosh');
    updateSide();
  }
  function useSkip(): void {
    if (q.useSkip()) { audio.play('whoosh'); show(); } else toast(t('quiz.skip_na'), 'danger');
  }
  function useHint(): void {
    const hint = q.useHint(lang());
    if (hint?.text) toast(hint.text, 'info', 6000);
    else if (hint?.removed != null) {
      answers.querySelector(`[data-index="${hint.removed}"]`)?.classList.add('eliminated');
      toast(t('quiz.hint_removed'), 'info', 3000);
    } else if (hint) toast(t('quiz.hint_na'), 'danger');
    updateSide();
  }

  const unguard = o.onProgress ? guardUnload(() => !q.state.finished) : () => undefined;
  show();
  // A run resumed after its last answer (reload before "See results"): show the result straight away.
  if (q.state.finished) setTimeout(() => o.onFinish(q), 0);
  return () => { unguard(); if (timer) clearInterval(timer); stage.dispose(); };
}

/** Picture shown beside a question that has no media of its own (see renderMedia). */
function quizArt(q: Question): string | null {
  if (!q.country || q.country === '*') return null;
  return assetUrl(`quiz/${q.country}/${q.category}`)
    ?? (['history', 'culture', 'sport'].includes(q.category) ? assetUrl(`cards/${q.country}/art`) : null);
}
