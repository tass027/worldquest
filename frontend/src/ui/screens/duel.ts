/**
 * Friend duel (spec §4.11): create a room for a country and share its code, or join a friend's.
 * Both players get the same five questions, each in their own language; faster correct answers
 * score more. Requires an account (the server referees the duel).
 */
import { lang, pick, t } from '../../core/i18n';
import { go } from '../../core/router';
import { audio } from '../../core/audio';
import { createDuel, isLoggedIn, username, wsUrl } from '../../core/api';
import { engine } from '../../scenes/engine';
import { COUNTRIES } from '../../data/countries';
import { bar, button, h, setBar, svg, toast } from '../dom';
import { flagSvg } from '../flags';
import { hud } from '../hud';
import { sayInLanguage } from '../advisor';

type L10n = Record<'en' | 'fr' | 'it' | 'ar', string>;
interface DuelQuestion { id: string; text: L10n; answers: L10n[]; type: string; media?: { kind: string; id?: string; text?: string; lang?: string } | null }
type ServerMsg =
  | { type: 'lobby'; players: string[] }
  | { type: 'question'; round: number; total: number; question: DuelQuestion; seconds: number }
  | { type: 'round'; round: number; correct: number; results: Record<string, { correct: boolean; points: number }>; scores: Record<string, number> }
  | { type: 'end'; scores: Record<string, number>; winner: string | null };

export default function duelScreen(root: HTMLElement): () => void {
  engine.hide();
  const top = hud({ title: t('duel.title'), back: '/home' });
  const body = h('div', { class: 'panel duel-card col' });
  root.append(h('section', { class: 'screen duel' }, top.el, h('div', { class: 'scroll center-col' }, body)));
  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  const me = username();

  if (!isLoggedIn()) {
    body.replaceChildren(h('h2', { class: 'title md' }, t('duel.title')), h('p', {}, t('duel.need_account')), button(t('account.login'), () => go('/account'), 'primary'));
    return () => top.dispose();
  }

  // ---- Lobby: create or join ------------------------------------------------------------------
  let country = COUNTRIES[0].id;
  const code = h('input', { type: 'text', maxLength: 12, placeholder: 'A1B2C3', 'aria-label': t('duel.code'), class: 'code-input' }) as HTMLInputElement;
  const picker = h('div', { class: 'duel-countries' });
  const renderPicker = () => picker.replaceChildren(...COUNTRIES.map((c) => h('button', {
    type: 'button', class: `duel-country ${c.id === country ? 'selected' : ''}`, title: pick(c.name),
    on: { click: () => { country = c.id; renderPicker(); } },
  }, svg(flagSvg(c.id, 44)), h('span', {}, pick(c.name)))));
  renderPicker();
  body.replaceChildren(
    h('h2', { class: 'title md' }, t('duel.create')), h('p', { class: 'muted' }, t('duel.create_hint')), picker,
    button(t('duel.create_btn'), async () => {
      try { const r = await createDuel(country, lang()); connect(r.code, true); } catch { showOffline(); }
    }, 'primary'),
    h('hr'),
    h('h2', { class: 'title md' }, t('duel.join')),
    h('div', { class: 'row' }, code, button(t('duel.join_btn'), () => code.value.trim() && connect(code.value.trim().toUpperCase(), false), 'primary')));

  // ---- Match ----------------------------------------------------------------------------------
  function connect(room: string, host: boolean): void {
    socket?.close();
    socket = new WebSocket(wsUrl(`/ws/duel/${room}/`));
    body.replaceChildren(h('h2', { class: 'title md' }, t('duel.room', { code: room })), h('p', {}, host ? t('duel.share', { code: room }) : t('duel.joining')), h('div', { class: 'spinner' }));
    socket.addEventListener('message', (e) => onMessage(JSON.parse(e.data) as ServerMsg, room));
    socket.addEventListener('close', (e) => { if (e.code === 4404) toast(t('duel.not_found'), 'danger'); if (e.code === 4401) toast(t('duel.need_account'), 'danger'); });
    socket.addEventListener('error', () => showOffline());
  }

  /** Player-facing fallback when the game server can't be reached: no technical details. */
  function showOffline(): void {
    socket?.close();
    socket = null;
    body.replaceChildren(h('h2', { class: 'title md' }, t('duel.title')), h('p', {}, t('duel.offline')),
      h('div', { class: 'row' }, button(t('common.retry'), () => go('/duel'), 'primary'), button(t('leaderboard.play'), () => go('/world'))));
  }

  function onMessage(m: ServerMsg, room: string): void {
    if (m.type === 'lobby') {
      body.replaceChildren(h('h2', { class: 'title md' }, t('duel.room', { code: room })),
        h('p', {}, m.players.length < 2 ? t('duel.waiting') : t('duel.starting')),
        h('ul', { class: 'duel-players' }, ...m.players.map((p) => h('li', { class: p === me ? 'gold' : '' }, p))));
    }
    if (m.type === 'question') showQuestion(m);
    if (m.type === 'round') {
      const mine = me ? m.results[me] : null;
      audio.play(mine?.correct ? 'success' : 'error');
      body.querySelectorAll<HTMLButtonElement>('.answer').forEach((b) => {
        b.disabled = true;
        if (Number(b.dataset.index) === m.correct) b.classList.add('correct');
      });
      body.append(h('p', { class: 'duel-scores' }, Object.entries(m.scores).map(([u, s]) => `${u}: ${s}`).join('  ·  ')));
    }
    if (m.type === 'end') {
      if (timer) clearInterval(timer);
      const won = m.winner === me;
      audio.play(won ? 'victory' : 'defeat');
      body.replaceChildren(h('h2', { class: `title xl ${won ? 'gold' : ''}` }, m.winner ? (won ? t('duel.you_win') : t('duel.they_win', { name: m.winner })) : t('duel.draw')),
        h('ul', { class: 'duel-players' }, ...Object.entries(m.scores).map(([u, s]) => h('li', {}, `${u} — ${s}`))),
        button(t('duel.again'), () => go('/duel'), 'primary'));
      socket?.close();
    }
  }

  function showQuestion(m: Extract<ServerMsg, { type: 'question' }>): void {
    if (timer) clearInterval(timer);
    const started = performance.now();
    let sent = false;
    const send = (answer: number | null) => {
      if (sent) return;
      sent = true;
      socket?.send(JSON.stringify({ type: 'answer', round: m.round, answer, ms: Math.round(performance.now() - started) }));
      body.querySelectorAll<HTMLButtonElement>('.answer').forEach((b) => { b.disabled = true; });
    };
    const progress = bar(1);
    timer = setInterval(() => {
      const left = 1 - (performance.now() - started) / (m.seconds * 1000);
      setBar(progress, Math.max(0, left));
      if (left <= 0) { send(null); if (timer) clearInterval(timer); }
    }, 100);
    const q = m.question;
    // True/false questions have implicit answers (index 0 = true), like the single-player quiz.
    const labels = q.type === 'tf' ? [t('common.true'), t('common.false')] : q.answers.map((a) => pick(a));
    body.replaceChildren(...([
      h('p', { class: 'title sm' }, t('quiz.counter', { n: m.round + 1, total: m.total })), progress,
      q.media?.kind === 'flag' && q.media.id ? h('div', { class: 'q-media' }, svg(flagSvg(q.media.id, 160))) : null,
      q.media?.kind === 'speech' && q.media.text ? button(t('quiz.listen'), () => sayInLanguage(q.media!.text!, q.media!.lang ?? 'en'), 'ghost') : null,
      h('h2', { class: 'q-text' }, pick(q.text)),
      h('div', { class: 'answers' }, ...labels.map((a, i) => h('button', { type: 'button', class: 'answer', 'data-index': String(i), on: { click: (e: Event) => { (e.currentTarget as HTMLElement).classList.add('picked'); send(i); } } }, a)))] as (HTMLElement | null)[]).filter((x): x is HTMLElement => x !== null));
  }

  return () => { if (timer) clearInterval(timer); socket?.close(); top.dispose(); };
}
