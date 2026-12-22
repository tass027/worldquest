/**
 * Frog toss view (Canvas2D): a wooden table seen in perspective with a brass frog at the back.
 * Tap once to fix the aim (marker sweeps across), tap again to fix the power (gauge rises and falls).
 */
import { t } from '../core/i18n';
import { audio } from '../core/audio';
import { createRng, hashSeed } from '../core/rng';
import { h } from '../ui/dom';
import { HOLES, newSapo, sapoLevel, sapoOver, sapoWon, toss } from './sapo';
import { fitCanvas, loop } from './canvas-kit';
import type { MiniGame } from './framework';

type Phase = 'aim' | 'power' | 'flight' | 'over';

const game: MiniGame = {
  start(ctx) {
    const rng = createRng(hashSeed(`sapo:${Date.now()}`));
    const lvl = sapoLevel(ctx.difficulty, !!ctx.assist);
    const s = newSapo(lvl.target, lvl.throws);
    let phase: Phase = 'aim';
    let time = 0, phaseT = 0, aim = 0.5, power = 0;
    let flight = { x0: 0.5, y0: 0, x1: 0.5, y1: 0.5, pts: 0 };
    const wrap = h('div', { class: 'penalty-wrap sapo-wrap' });
    const hint = h('p', { class: 'muted center', 'aria-live': 'polite' });
    ctx.root.append(h('div', { class: 'col mg-col' }, wrap, hint));
    const fc = fitCanvas(wrap, 4 / 3);
    const g = fc.ctx;

    // Table trapezoid: unit (x, y) → screen, y = 0 near edge, y = 1 far edge.
    const proj = (x: number, y: number) => {
      const { w, h: H } = fc.size;
      const nearW = w * 0.86, farW = w * 0.5;
      const rowW = nearW + (farW - nearW) * y;
      return { x: w / 2 + (x - 0.5) * rowW, y: H * 0.9 - y * H * 0.62, k: 1 - y * 0.45 };
    };
    const setHint = () => {
      ctx.status(t('minigame.sapo.status', { score: s.score, target: s.target, n: s.throws, max: s.max }));
      hint.textContent = phase === 'aim' ? t('minigame.sapo.aim') : phase === 'power' ? t('minigame.sapo.power') : '';
    };
    setHint();

    fc.canvas.addEventListener('pointerdown', () => {
      if (phase === 'aim') { phase = 'power'; phaseT = 0; audio.play('click'); setHint(); return; }
      if (phase === 'power') {
        const before = s.score;
        toss(s, aim, power, lvl.scatter, rng);
        flight = { x0: aim, y0: -0.1, x1: s.last!.x, y1: s.last!.y, pts: s.score - before };
        phase = 'flight'; phaseT = 0; audio.play('whoosh'); setHint();
      }
    });

    const draw = () => {
      const { w, h: H } = fc.size;
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#2b1a12'); sky.addColorStop(1, '#120a06');
      g.fillStyle = sky; g.fillRect(0, 0, w, H);
      // Table top.
      const a = proj(0, 0), b = proj(1, 0), c = proj(1, 1), d = proj(0, 1);
      const wood = g.createLinearGradient(0, d.y, 0, a.y);
      wood.addColorStop(0, '#6b3f1f'); wood.addColorStop(1, '#a5652f');
      g.fillStyle = wood; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c.x, c.y); g.lineTo(d.x, d.y); g.closePath(); g.fill();
      g.strokeStyle = '#d9a441'; g.lineWidth = 3; g.stroke();
      for (let i = 1; i < 8; i++) { const p = proj(0, i / 8), q = proj(1, i / 8); g.strokeStyle = 'rgba(40,20,8,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); }
      // Holes and the frog.
      for (const o of HOLES) {
        const p = proj(o.x, o.y), r = o.r * w * 0.5 * p.k;
        if (o.frog) {
          g.fillStyle = '#3f6b2a'; g.beginPath(); g.ellipse(p.x, p.y - r * 1.2, r * 1.9, r * 1.6, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#c99a3e'; g.beginPath(); g.ellipse(p.x - r * 0.9, p.y - r * 2.4, r * 0.45, r * 0.45, 0, 0, Math.PI * 2); g.ellipse(p.x + r * 0.9, p.y - r * 2.4, r * 0.45, r * 0.45, 0, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = '#140a04'; g.beginPath(); g.ellipse(p.x, p.y, r, r * 0.55, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#e8c36a'; g.lineWidth = 2; g.stroke();
        g.fillStyle = '#ffe7a8'; g.font = `700 ${Math.max(11, r * 0.7)}px system-ui`; g.textAlign = 'center';
        g.fillText(String(o.points), p.x, p.y - r * 0.8 - (o.frog ? r * 2.2 : 0));
      }
      // Aim marker and power gauge.
      if (phase === 'aim' || phase === 'power') {
        const p = proj(aim, 0);
        g.fillStyle = '#ffd56a'; g.beginPath(); g.moveTo(p.x, p.y + 6); g.lineTo(p.x - 10, p.y + 24); g.lineTo(p.x + 10, p.y + 24); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(255,213,106,.5)'; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(p.x, p.y); const far = proj(aim, phase === 'power' ? 0.1 + power * 0.85 : 1); g.lineTo(far.x, far.y); g.stroke(); g.setLineDash([]);
      }
      if (phase === 'power') {
        const gx = w * 0.06, gy = H * 0.25, gh = H * 0.55;
        g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(gx, gy, 16, gh);
        g.fillStyle = '#e8b04a'; g.fillRect(gx, gy + gh * (1 - power), 16, gh * power);
        g.strokeStyle = '#d9a441'; g.strokeRect(gx, gy, 16, gh);
      }
      // Token in flight / landed.
      if (phase === 'flight' || (phase === 'over' && s.last)) {
        const k = Math.min(1, phaseT / 0.7);
        const x = flight.x0 + (flight.x1 - flight.x0) * k, y = flight.y0 + (flight.y1 - flight.y0) * k;
        const p = proj(Math.max(-0.2, Math.min(1.2, x)), Math.max(-0.2, Math.min(1.2, y)));
        const lift = Math.sin(k * Math.PI) * H * 0.18;
        g.fillStyle = '#f1cf6b'; g.beginPath(); g.ellipse(p.x, p.y - lift, 9 * p.k, 6 * p.k, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#7a5216'; g.stroke();
        if (k >= 1) { g.fillStyle = flight.pts ? '#ffe7a8' : '#ff9a8a'; g.font = '700 22px system-ui'; g.textAlign = 'center'; g.fillText(flight.pts ? `+${flight.pts}` : '0', p.x, p.y - 22); }
      }
    };

    const stop = loop((dt) => {
      time += dt; phaseT += dt;
      if (phase === 'aim') aim = 0.5 + Math.sin(time * (1.6 + ctx.difficulty * 0.35)) * 0.48;
      if (phase === 'power') power = (Math.sin(phaseT * (2.2 + ctx.difficulty * 0.4) - Math.PI / 2) + 1) / 2;
      if (phase === 'flight' && phaseT > 1.3) {
        if (flight.pts >= 25) audio.play('coin');
        if (sapoOver(s)) { phase = 'over'; setHint(); setTimeout(() => ctx.end(sapoWon(s), s.score), 700); } else { phase = 'aim'; phaseT = 0; setHint(); }
      }
      draw();
    });
    return () => { stop(); fc.dispose(); };
  },
};
export default game;
