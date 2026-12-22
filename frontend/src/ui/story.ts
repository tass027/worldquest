/**
 * Story scene player: a dialogue over the screen, in the style of a painted visual novel. The
 * player's hero stands on the left, the country's commander (or the Shadow Regent) on the right; the
 * speaker is lit, the other is dimmed. Next / Enter / Space moves on, Skip / Escape ends the scene.
 * A scene is marked as seen when it ends, so it plays once (game/story.ts decides the lines).
 */
import { h } from './dom';
import { t, pick } from '../core/i18n';
import { store } from '../core/store';
import { audio } from '../core/audio';
import { getCountry } from '../data/countries';
import { sceneLines, type SceneId, type Speaker } from '../game/story';
import { assetUrl, enemyCommander } from './ds/assets';
import { goldButton, ornateFrame } from './ds/components';
import { heroFigure } from './ds/hero';

export const REGENT_ART = 'enemies/regent';

export function storySeen(id: SceneId): boolean {
  return store.state.storySeen.includes(id);
}

/** Plays a scene once (does nothing and calls `onDone` at once when it was already seen). */
export function playStoryOnce(id: SceneId, opts: { country?: string; onDone?: () => void } = {}): () => void {
  if (storySeen(id)) { opts.onDone?.(); return () => undefined; }
  return playStory(id, opts);
}

/** Plays a scene. Returns a function that closes it early (for screen cleanup). */
export function playStory(id: SceneId, opts: { country?: string; onDone?: () => void } = {}): () => void {
  const lines = sceneLines(id);
  const country = opts.country ? getCountry(opts.country) : null;
  const heroName = t(`hs.hero.${store.state.hero.id}`);
  const vars = {
    hero: heroName,
    name: store.state.playerName || heroName,
    country: country ? pick(country.name) : '',
    game: country ? t(`minigame.${country.minigame}.name`) : '',
  };
  const nameOf = (s: Speaker): string =>
    s === 'hero' ? heroName : s === 'regent' ? t('story.regent') : s === 'host' ? t('story.host', vars) : t('story.narrator');

  // Figures: the hero on the left, the other side on the right (the commander or the Regent).
  const right = lines.some((l) => l.speaker === 'host') ? 'host' : 'regent';
  const hostKey = country ? enemyCommander(country.id) : null;
  const rightUrl = right === 'host' ? (hostKey ? assetUrl(`enemies/${hostKey}/body`) : null) : assetUrl(`${REGENT_ART}/body`);
  const leftFig = h('div', { class: 'st-fig left' }, heroFigure(store.state.hero, { pose: 'idle' }));
  const rightFig = h('div', { class: `st-fig right ${right}` }, rightUrl ? h('img', { src: rightUrl, alt: '' }) : null);
  // A host scene that also has Regent lines swaps the right figure when he speaks.
  const regentUrl = assetUrl(`${REGENT_ART}/body`);

  const who = h('h2', { class: 'st-name' });
  const text = h('p', { class: 'st-text', 'aria-live': 'polite' });
  const count = h('span', { class: 'st-count' });
  let i = 0;
  let closed = false;
  const nextBtn = goldButton(t('story.next'), () => step(), { chevron: true, cls: 'st-next' });
  const skipBtn = h('button', { type: 'button', class: 'st-skip', on: { click: () => finish() } }, t('story.skip'));
  const box = ornateFrame([who, text, h('div', { class: 'st-actions' }, count, skipBtn, nextBtn)], { cls: 'st-box', tag: 'section' });
  const el = h('div', { class: 'story', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('story.title') }, leftFig, rightFig, box);

  const show = () => {
    const l = lines[i];
    el.dataset.speaker = l.speaker;
    leftFig.classList.toggle('on', l.speaker === 'hero');
    rightFig.classList.toggle('on', l.speaker === 'host' || l.speaker === 'regent');
    if (right === 'host' && regentUrl) {
      const img = rightFig.querySelector('img');
      const want = l.speaker === 'regent' ? regentUrl : rightUrl;
      if (img && want && img.getAttribute('src') !== want) img.setAttribute('src', want);
      rightFig.classList.toggle('regent', l.speaker === 'regent');
    }
    who.textContent = nameOf(l.speaker);
    text.textContent = t(l.key, vars);
    text.classList.remove('in');
    void text.offsetWidth; // restart the fade-in
    text.classList.add('in');
    count.textContent = `${i + 1} / ${lines.length}`;
    nextBtn.querySelector('.ds-gb-label')!.textContent = i === lines.length - 1 ? t('story.done') : t('story.next');
  };
  const step = () => {
    audio.play('click');
    if (i < lines.length - 1) { i++; show(); } else finish();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); finish(); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); step(); }
  };
  function close(): void {
    if (closed) return;
    closed = true;
    removeEventListener('keydown', onKey, true);
    el.remove();
  }
  function finish(): void {
    if (closed) return;
    if (!store.state.storySeen.includes(id)) store.update((s) => { s.storySeen.push(id); });
    close();
    opts.onDone?.();
  }

  addEventListener('keydown', onKey, true);
  (document.getElementById('overlay') ?? document.body).append(el);
  show();
  nextBtn.focus({ preventScroll: true });
  return close;
}
