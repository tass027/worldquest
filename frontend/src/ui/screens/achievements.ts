/**
 * Hall of Honour (spec 04): missions as parchment strips with a wax seal and progress, badges as painted
 * medals on a trophy wall (gold when earned, dark bronze when locked) and a detail panel for the chosen
 * medal. Built on the shared painted country stage. Rewards are still paid automatically (game/flow).
 */
import { fmt, t } from '../../core/i18n';
import { store } from '../../core/store';
import { engine } from '../../scenes/engine';
import { audio } from '../../core/audio';
import { ACHIEVEMENTS, MISSIONS, rollWeek, weeklyFor, weeklyProgress, type AchievementDef } from '../../game/achievements';
import { button, h, icon } from '../dom';
import { assetUrl } from '../ds/assets';
import { dsIcon } from '../ds/components';
import { countryStage } from '../ds/country-stage';

/** Painted medal for a badge, or the vector icon in a gold disc when the art is missing. */
/** Secret badges use painted objects until they get their own medal. */
const ITEM_MEDAL: Record<string, string> = {
  secret_comeback: 'shield_spears', secret_recruiter: 'crown', secret_arcade: 'dice', secret_veteran: 'star_medal',
};

export function medal(a: AchievementDef, earned: boolean, cls = ''): HTMLElement {
  const secret = a.hidden && !earned;
  const url = secret ? null : assetUrl(`ui/medals/${a.id}`) ?? (ITEM_MEDAL[a.id] ? assetUrl(`items/${ITEM_MEDAL[a.id]}`) : null);
  const el = h('div', { class: `hh-medal ${earned ? 'earned' : 'locked'} ${cls}`.trim(), 'aria-hidden': 'true' });
  if (url) el.append(h('img', { src: url, alt: '', draggable: 'false' }));
  else el.append(h('span', { class: 'hh-medal-fallback' }, icon(a.icon)));
  if (!earned) el.append(h('span', { class: 'hh-lock' }, dsIcon('lock')));
  return el;
}

export default function achievementsScreen(root: HTMLElement): () => void {
  engine.hide();
  store.update((st) => rollWeek(st));
  const s = store.state;
  const earned = ACHIEVEMENTS.filter((a) => s.achievements.includes(a.id)).length;
  const stage = countryStage(root, {
    country: null, title: t('achievements.hall'), subtitle: t('achievements.count', { n: earned, total: ACHIEVEMENTS.length }),
    back: '/home', cls: 'hh',
  });

  const seal = assetUrl('ui/medals/blank');
  const missions = MISSIONS.map((m) => {
    const done = s.achievements.includes(`mission:${m.id}`);
    const v = Math.min(m.target, m.value(s));
    return h('li', { class: `hh-mission ${done ? 'done' : ''}`.trim() },
      h('span', { class: 'hh-seal', 'aria-hidden': 'true' }, seal ? h('img', { src: seal, alt: '' }) : dsIcon('star')),
      h('div', { class: 'hh-mission-body' },
        h('span', { class: 'hh-mission-name' }, t(`achievements.mission.${m.id}`)),
        h('div', { class: 'hh-progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(m.target), 'aria-valuenow': String(v) },
          h('i', { style: { width: `${Math.round((v / m.target) * 100)}%` } })),
        h('span', { class: 'hh-count' }, `${fmt(v)} / ${fmt(m.target)}`)),
      h('span', { class: 'hh-reward' }, dsIcon('coin'), h('b', {}, `+${fmt(m.reward)}`)),
      done ? h('span', { class: 'hh-done' }, dsIcon('check'), t('achievements.completed')) : null);
  });

  // Weekly challenges: progress since Monday, paid in gems (painted hourglass seal).
  const hourglass = assetUrl('items/hourglass');
  const weekly = weeklyFor(s.weekly.week).map((w) => {
    const done = s.weekly.claimed.includes(w.id);
    const v = weeklyProgress(s, w);
    return h('li', { class: `hh-mission weekly ${done ? 'done' : ''}`.trim() },
      h('span', { class: 'hh-seal', 'aria-hidden': 'true' }, hourglass ? h('img', { src: hourglass, alt: '' }) : dsIcon('star')),
      h('div', { class: 'hh-mission-body' },
        h('span', { class: 'hh-mission-name' }, t(`achievements.week.${w.id}`, { n: w.target })),
        h('div', { class: 'hh-progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(w.target), 'aria-valuenow': String(v) },
          h('i', { style: { width: `${Math.round((v / w.target) * 100)}%` } })),
        h('span', { class: 'hh-count' }, `${fmt(v)} / ${fmt(w.target)}`)),
      h('span', { class: 'hh-reward' }, dsIcon('gem'), h('b', {}, `+${fmt(w.gems)}`)),
      done ? h('span', { class: 'hh-done' }, dsIcon('check'), t('achievements.completed')) : null);
  });

  // Secret badges keep their name and goal hidden until earned.
  const nameOf = (a: AchievementDef, got: boolean) => (a.hidden && !got ? t('achievements.hidden_name') : t(`achievements.list.${a.id}.name`));
  const descOf = (a: AchievementDef, got: boolean) => (a.hidden && !got ? t('achievements.hidden_desc') : t(`achievements.list.${a.id}.desc`));

  // Detail panel for the chosen medal.
  const detail = h('div', { class: 'hh-detail', 'aria-live': 'polite' });
  const show = (a: AchievementDef) => {
    const got = s.achievements.includes(a.id);
    detail.replaceChildren(
      medal(a, got, 'big'),
      h('h3', { class: 'hh-detail-name' }, nameOf(a, got)),
      h('p', { class: 'hh-detail-desc' }, descOf(a, got)),
      h('p', { class: 'hh-detail-reward' }, dsIcon('coin'), h('b', {}, `+${fmt(a.reward)}`)),
      h('span', { class: `hh-state ${got ? 'earned' : ''}`.trim() }, got ? t('achievements.unlocked') : t('state.locked')));
    wall.querySelectorAll('.hh-slot').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-id') === a.id)));
  };

  // Earned medals first, then the rest in definition order.
  const order = [...ACHIEVEMENTS].sort((a, b) => Number(s.achievements.includes(b.id)) - Number(s.achievements.includes(a.id)));
  const wall = h('div', { class: 'hh-wall', role: 'list' }, ...order.map((a) => {
    const got = s.achievements.includes(a.id);
    const b = button([medal(a, got), h('span', { class: 'hh-slot-name' }, nameOf(a, got))],
      () => { audio.play('click'); show(a); }, 'hh-slot', { 'data-id': a.id, 'aria-pressed': 'false', role: 'listitem' });
    return b;
  }));
  show(order[0]);

  stage.main.append(
    h('section', { class: 'hh-missions hh-weekly' }, h('h2', { class: 'hh-h' }, t('achievements.weekly')), h('p', { class: 'muted hh-note' }, t('achievements.weekly_note')), h('ul', {}, ...weekly)),
    h('section', { class: 'hh-missions' }, h('h2', { class: 'hh-h' }, t('achievements.missions')), h('ul', {}, ...missions)),
    h('section', { class: 'hh-badges' }, h('h2', { class: 'hh-h' }, t('achievements.badges')), wall));
  stage.side.append(detail);
  return () => stage.dispose();
}
