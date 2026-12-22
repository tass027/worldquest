/**
 * Review mode (spec §4.5 education): replays the questions the player got wrong. A question answered
 * correctly here leaves the review list. No rewards or penalties: this is pure learning.
 */
import { pick, t } from '../../core/i18n';
import { go } from '../../core/router';
import { store } from '../../core/store';
import { engine } from '../../scenes/engine';
import { ANY_COUNTRY, QuizEngine, questionById, type Question } from '../../game/quiz-engine';
import { getCountry } from '../../data/countries';
import { h } from '../dom';
import { countryStage } from '../ds/country-stage';
import { dsIcon, goldButton } from '../ds/components';
import { resultModal, runQuiz } from './quiz';

export const REVIEW_BATCH = 5;

export default function reviewScreen(root: HTMLElement): () => void {
  engine.hide();
  const missed = store.state.missed.map(questionById).filter((q): q is Question => !!q);
  const stage = countryStage(root, { country: null, title: t('review.title'), subtitle: t('review.count', { n: missed.length }), back: '/collection', cls: 'rv' });
  let dispose: () => void = () => stage.dispose();

  const start = () => {
    stage.dispose();
    root.replaceChildren();
    const q = new QuizEngine(ANY_COUNTRY, 1, Math.random, missed, REVIEW_BATCH);
    dispose = runQuiz(root, {
      title: t('review.title'), back: '/review', engine: q, level: 1,
      onFinish: (run) => {
        const right = new Set(run.state.asked.filter((x) => !run.state.missed.includes(x.id)).map((x) => x.id));
        store.update((x) => { x.missed = x.missed.filter((id) => !right.has(id)); });
        resultModal(run, 0, 0, '/review', () => go('/review'));
      },
    });
  };

  if (missed.length) {
    stage.main.append(h('article', { class: 'cc-detail rv-card' },
      h('h2', { class: 'cc-d-name' }, t('review.title')),
      h('p', {}, t('review.intro')),
      h('ul', { class: 'rv-list' }, ...missed.slice(0, 30).map((q) =>
        h('li', {}, h('b', {}, pick(getCountry(q.country).name)), h('span', {}, pick(q.text)))))));
    stage.actions.append(goldButton(t('review.start', { n: Math.min(REVIEW_BATCH, missed.length) }), start, { chevron: true, size: 'lg' }));
  } else {
    stage.main.append(h('article', { class: 'cc-detail rv-card empty' },
      h('span', { class: 'rv-check' }, dsIcon('check')),
      h('h2', { class: 'cc-d-name' }, t('review.empty_title')),
      h('p', {}, t('review.empty'))));
    stage.actions.append(goldButton(t('menu.daily'), () => go('/daily'), { chevron: true, size: 'lg' }));
  }
  return () => dispose();
}
