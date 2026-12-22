/**
 * Guided tour ("coach marks"): dims the screen, rings one element at a time and shows a short
 * explanation bubble next to it, with Next and Skip. Keyboard: Enter/→ next, Escape skips.
 * Used for the first battle (review 4.1).
 */
import { t } from '../core/i18n';
import { button, h } from './dom';

export interface CoachStep { target: Element | null; title: string; body: string }

export function coachTour(steps: CoachStep[], onDone: () => void): () => void {
  const ring = h('div', { class: 'coach-ring', 'aria-hidden': 'true' });
  const count = h('span', { class: 'coach-count' });
  const title = h('h3', { class: 'coach-title' });
  const body = h('p', { class: 'coach-body' });
  const nextBtn = button('', () => go(i + 1), 'primary');
  const bubble = h('div', { class: 'coach-bubble', role: 'dialog', 'aria-modal': 'true', 'aria-live': 'polite' },
    count, title, body, h('div', { class: 'coach-row' }, button(t('tutorial.skip'), () => end(), 'ghost'), nextBtn));
  const layer = h('div', { class: 'coach' }, ring, bubble);
  document.body.append(layer);
  let i = 0;

  const place = () => {
    const s = steps[i];
    const r = s.target?.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    if (r && r.width) {
      const pad = 8;
      Object.assign(ring.style, { display: 'block', left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
      const bw = Math.min(360, vw - 24);
      const below = r.bottom + 16 + 180 < vh;
      const top = below ? r.bottom + 16 : Math.max(12, r.top - 16 - bubble.offsetHeight);
      const left = Math.min(vw - bw - 12, Math.max(12, r.left + r.width / 2 - bw / 2));
      Object.assign(bubble.style, { width: `${bw}px`, left: `${left}px`, top: `${top}px`, transform: 'none' });
    } else {
      ring.style.display = 'none';
      Object.assign(bubble.style, { width: `${Math.min(400, vw - 24)}px`, left: '50%', top: '50%', transform: 'translate(-50%, -50%)' });
    }
  };
  const go = (n: number) => {
    if (n >= steps.length) return end();
    i = n;
    count.textContent = t('tutorial.step', { n: i + 1, total: steps.length });
    title.textContent = steps[i].title;
    body.textContent = steps[i].body;
    nextBtn.textContent = i === steps.length - 1 ? t('tutorial.start') : t('common.next');
    place();
    requestAnimationFrame(place); // after the bubble has its final height
    nextBtn.focus({ preventScroll: true });
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') end();
    else if (e.key === 'ArrowRight') go(i + 1);
  };
  let done = false;
  function end(): void {
    if (done) return;
    done = true;
    layer.remove();
    window.removeEventListener('resize', place);
    window.removeEventListener('keydown', key);
    onDone();
  }
  window.addEventListener('resize', place);
  window.addEventListener('keydown', key);
  go(0);
  return () => { if (!done) { done = true; layer.remove(); window.removeEventListener('resize', place); window.removeEventListener('keydown', key); } };
}
