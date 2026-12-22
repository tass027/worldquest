/**
 * Country sheet (spec §4.10): shown before the quiz (and viewable any time once unlocked) with the
 * flag, capital, region, local time, a cultural fact and the local word of the country.
 */
import { pick, t } from '../../core/i18n';
import { go } from '../../core/router';
import { store } from '../../core/store';
import { getCountry, localTime } from '../../data/countries';
import { nextTest } from '../../game/progression';
import { engine } from '../../scenes/engine';
import { speak } from '../advisor';
import { h } from '../dom';
import { countryStage } from '../ds/country-stage';
import { dsIcon, goldButton } from '../ds/components';

export default function sheetScreen(root: HTMLElement, params: { id: string; view?: string }): () => void {
  engine.hide();
  const c = getCountry(params.id);
  const quizNext = nextTest(store.state.progress[c.id]) === 'quiz' && params.view !== '1';
  // Painted country stage with a parchment fact sheet (same look as the collection detail).
  const stage = countryStage(root, { country: c, title: t('sheet.title'), subtitle: pick(c.name), back: `/world/${c.id}`, cls: 'sh' });
  stage.main.append(h('article', { class: 'cc-detail sh-card' },
    h('h2', { class: 'cc-d-name' }, pick(c.name)),
    h('dl', {},
      h('dt', {}, t('sheet.capital')), h('dd', {}, pick(c.capital)),
      h('dt', {}, t('sheet.region')), h('dd', {}, t(`region.${c.region}`)),
      h('dt', {}, t('sheet.local_time')), h('dd', {}, localTime(c)),
      h('dt', {}, t('sheet.known_for')), h('dd', {}, pick(c.fact)),
      h('dt', {}, t('sheet.minigame')), h('dd', {}, t(`minigame.${c.minigame}.name`))),
    h('div', { class: 'sh-word' },
      h('span', {}, t('sheet.local_word')),
      h('b', { lang: 'und' }, c.localWord.word), h('span', {}, `= ${pick(c.localWord.meaning)}`),
      h('button', { type: 'button', class: 'cc-d-listen', 'aria-label': t('quiz.listen'), on: { click: () => speak(c.localWord.word) } }, dsIcon('chevron'), t('quiz.listen')))));
  // Only the quiz needs an action here; going back is the top bar's arrow.
  if (quizNext) stage.actions.append(goldButton(t('sheet.start_quiz'), () => go(`/quiz/${c.id}`), { chevron: true, size: 'lg' }));
  return () => stage.dispose();
}
