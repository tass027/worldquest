/**
 * Pétanque view: a low camera behind the throwing circle looks down a gravel lane at dusk.
 * Move the pointer to aim, hold to charge power (the bar swings), release to throw. The boule
 * arcs through the air, lands and rolls with real collisions. Three boules each; the team not
 * holding the point throws next. Win the end to win.
 */
import { t } from '../core/i18n';
import { audio } from '../core/audio';
import { createRng, hashSeed } from '../core/rng';
import { h } from '../ui/dom';
import {
  LANE, aiThrow, best, endScore, landing, newPetanque, nextTurn, physicsStep, spreadFor, throwBoule,
  STEPS_PER_SECOND, type Ball, type Throw,
} from './petanque';
import { loadImage } from '../ui/ds/assets';
import { fitCanvas, loop, pointerPos } from './canvas-kit';
import type { MiniGame } from './framework';

type Phase = 'aim' | 'charge' | 'air' | 'roll' | 'ai' | 'over';
const CAM = { y: -1.2, h: 1.5 };

/** Tileable crushed-stone texture: sandy base, pebbles in several tones with a light top edge. */
let gravel: HTMLCanvasElement | null = null;
function gravelPattern(g: CanvasRenderingContext2D): CanvasPattern | string {
  if (!gravel) {
    gravel = document.createElement('canvas');
    gravel.width = gravel.height = 128;
    const c = gravel.getContext('2d');
    if (!c) return '#c9b088';
    c.fillStyle = '#c9b088'; c.fillRect(0, 0, 128, 128);
    const tones = ['#a88f66', '#d9c49c', '#8f7a58', '#e6d6b3', '#b49a70', '#7d6a4c'];
    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 420; i++) {
      const x = r() * 128, y = r() * 128, rad = 0.6 + r() * 2.2;
      c.fillStyle = tones[Math.floor(r() * tones.length)];
      c.beginPath(); c.ellipse(x, y, rad, rad * 0.75, r() * 3, 0, Math.PI * 2); c.fill();
      if (rad > 1.6) { c.fillStyle = 'rgba(255,245,220,.35)'; c.fillRect(x - rad * 0.4, y - rad * 0.6, rad * 0.8, 0.8); }
    }
  }
  const pat = g.createPattern(gravel, 'repeat');
  pat?.setTransform(new DOMMatrix().scale(1.6));
  return pat ?? '#c9b088';
}

const game: MiniGame = {
  start(ctx) {
    const rng = createRng(hashSeed(`petanque:${Date.now()}`));
    const skill = ctx.assist ? 0.2 : [0.45, 0.7, 0.88][ctx.difficulty - 1];
    let s = newPetanque(rng);
    let phase: Phase = 'aim';
    let angle = 0, power = 0.5, chargeT = 0, airT = 0;
    let flying: { ball: Ball; from: { x: number; y: number }; to: { x: number; y: number } } | null = null;
    let carry = 0;
    let ended = false;
    const wrap = h('div', { class: 'petanque-wrap' });
    const hint = h('p', { class: 'muted center', 'aria-live': 'polite' });
    ctx.root.append(h('div', { class: 'col mg-col' }, wrap, hint));
    const fc = fitCanvas(wrap, 16 / 9);
    const g = fc.ctx;
    // Optional painted village square behind the lane; the drawn horizon is the fallback.
    let courtImg: HTMLImageElement | null = null;
    void loadImage('minigames/petanque/court').then((i) => { courtImg = i; });

    // Perspective projection of lane coordinates (metres) to the canvas.
    const proj = (x: number, y: number, z = 0) => {
      const { w, h: H } = fc.size;
      const F = H * 1.05;
      const d = Math.max(0.3, y - CAM.y);
      return { x: w / 2 + (x * F) / d, y: H * 0.3 + ((CAM.h - z) * F) / d, k: F / d };
    };

    const status = () => {
      ctx.status(t('minigame.petanque.status', { me: s.left[0], rival: s.left[1] }));
      hint.textContent = phase === 'aim' || phase === 'charge' ? t('minigame.petanque.hint') : phase === 'ai' ? t('cards.ai_turn') : '';
    };

    const launch = (th: Throw, spread: number) => {
      const b = throwBoule(s, th, rng, spread);
      const target = { x: b.x, y: b.y };
      const saved = { vx: b.vx, vy: b.vy, dead: b.dead };
      b.vx = b.vy = 0; b.dead = true; // hidden while in the air
      flying = { ball: Object.assign(b, { _v: saved }) as Ball, from: { x: 0, y: 0.5 }, to: target };
      phase = 'air'; airT = 0;
      audio.play('whoosh');
    };

    const afterSettle = () => {
      nextTurn(s);
      if (s.finished) {
        phase = 'over'; status();
        const r = endScore(s);
        if (r.winner === null) { // exact tie: replay the end
          hint.textContent = t('minigame.petanque.tie');
          setTimeout(() => { s = newPetanque(rng); phase = 'aim'; status(); }, 1500);
          return;
        }
        hint.textContent = t('minigame.petanque.result', { pts: r.points });
        if (!ended) { ended = true; setTimeout(() => ctx.end(r.winner === 0, r.points * 100), 1400); }
        return;
      }
      phase = s.turn === 0 ? 'aim' : 'ai';
      if (phase === 'ai') setTimeout(() => launch(aiThrow(s, skill, rng), spreadFor(skill)), 900);
      status();
    };

    fc.canvas.addEventListener('pointermove', (e) => {
      if (phase !== 'aim' && phase !== 'charge') return;
      const p = pointerPos(fc.canvas, e);
      angle = Math.max(-0.35, Math.min(0.35, ((p.x - fc.size.w / 2) / fc.size.w) * 0.9));
    });
    fc.canvas.addEventListener('pointerdown', () => { if (phase === 'aim') { phase = 'charge'; chargeT = 0; } });
    const release = () => { if (phase === 'charge') launch({ angle, power }, spreadFor(0.9)); };
    fc.canvas.addEventListener('pointerup', release);
    fc.canvas.addEventListener('pointerleave', release);

    const ball = (b: Ball, z = 0) => {
      const p = proj(b.x, b.y, z);
      const r = Math.max(b.team === -1 ? 3.5 : 5, b.r * p.k * 1.6); // slightly exaggerated so boules read at distance
      const sh = proj(b.x, b.y, 0);
      g.fillStyle = '#00000066';
      g.beginPath(); g.ellipse(sh.x, sh.y, r, r * 0.35, 0, 0, Math.PI * 2); g.fill();
      const grd = g.createRadialGradient(p.x - r * 0.35, p.y - r * 1.35, r * 0.1, p.x, p.y - r, r);
      if (b.team === -1) { grd.addColorStop(0, '#ffe9a8'); grd.addColorStop(1, '#c98a1e'); }
      else if (b.team === 0) { grd.addColorStop(0, '#f2f4f7'); grd.addColorStop(1, '#5d6670'); }
      else { grd.addColorStop(0, '#d0b8a0'); grd.addColorStop(1, '#3f2e22'); }
      g.fillStyle = grd;
      g.beginPath(); g.arc(p.x, p.y - r, r, 0, Math.PI * 2); g.fill();
      if (b.team === 0) { g.strokeStyle = ctx.accent; g.lineWidth = Math.max(1, r * 0.18); g.beginPath(); g.arc(p.x, p.y - r, r * 0.7, 0.3, 2.6); g.stroke(); g.lineWidth = 1; }
    };

    const draw = () => {
      const { w, h: H } = fc.size;
      const sky = g.createLinearGradient(0, 0, 0, H * 0.32);
      sky.addColorStop(0, '#2a3550'); sky.addColorStop(1, '#e8a86a');
      g.fillStyle = sky; g.fillRect(0, 0, w, H);
      // Plane trees silhouettes on the horizon.
      g.fillStyle = '#1f2a22';
      for (let i = 0; i < 14; i++) { const x = (i / 13) * w; g.beginPath(); g.ellipse(x, H * 0.29, w * 0.05, H * 0.07 + (i % 3) * 6, 0, Math.PI, 0); g.fill(); }
      g.fillStyle = '#6b5a45'; g.fillRect(0, H * 0.3, w, H);
      if (courtImg) g.drawImage(courtImg, 0, 0, w, H);
      // Gravel lane.
      const a = proj(LANE.minX, LANE.minY), b = proj(LANE.maxX, LANE.minY), c = proj(LANE.maxX, LANE.maxY), d = proj(LANE.minX, LANE.maxY);
      g.save();
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c.x, c.y); g.lineTo(d.x, d.y); g.closePath();
      g.clip();
      // Crushed-stone texture, faded into the distance, over the painted court when there is one.
      g.globalAlpha = courtImg ? 0.92 : 1;
      g.fillStyle = gravelPattern(g); g.fillRect(0, d.y, w, a.y - d.y + 2);
      g.globalAlpha = 1;
      const haze = g.createLinearGradient(0, d.y, 0, a.y);
      haze.addColorStop(0, 'rgba(232,168,106,.35)'); haze.addColorStop(0.5, 'rgba(0,0,0,0)'); haze.addColorStop(1, 'rgba(40,25,10,.25)');
      g.fillStyle = haze; g.fillRect(0, d.y, w, a.y - d.y + 2);
      g.restore();
      // Timber edge boards.
      g.strokeStyle = '#5a3d22'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(d.x, d.y); g.moveTo(b.x, b.y); g.lineTo(c.x, c.y); g.stroke();
      g.strokeStyle = '#ede6d655'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(c.x, c.y); g.stroke(); g.lineWidth = 1;
      // Throwing circle.
      const cc = proj(0, 0.5);
      g.strokeStyle = '#ede6d6'; g.beginPath(); g.ellipse(cc.x, cc.y, 0.25 * cc.k, 0.25 * cc.k * 0.35, 0, 0, Math.PI * 2); g.stroke();
      // Aim guide.
      if (phase === 'aim' || phase === 'charge') {
        const land = landing({ angle, power });
        const stopX = Math.sin(angle) * land.total, stopY = 0.5 + Math.cos(angle) * land.total;
        g.setLineDash([6, 6]); g.strokeStyle = '#ffffffaa';
        g.beginPath(); const p0 = proj(0, 0.7); g.moveTo(p0.x, p0.y); const p1 = proj(stopX, stopY); g.lineTo(p1.x, p1.y); g.stroke(); g.setLineDash([]);
        g.strokeStyle = ctx.accent; g.beginPath(); g.ellipse(p1.x, p1.y, 0.12 * p1.k, 0.04 * p1.k, 0, 0, Math.PI * 2); g.stroke();
        // Power bar.
        g.fillStyle = '#00000088'; g.fillRect(w * 0.9, H * 0.45, 16, H * 0.4);
        g.fillStyle = ctx.accent; g.fillRect(w * 0.9, H * 0.85 - H * 0.4 * power, 16, H * 0.4 * power);
      }
      // Balls, far to near.
      const all = s.balls.filter((x) => !x.dead).sort((p, q) => q.y - p.y);
      for (const x of all) ball(x);
      if (phase === 'air' && flying) {
        const k = Math.min(1, airT / 0.9);
        const x = flying.from.x + (flying.to.x - flying.from.x) * k;
        const y = flying.from.y + (flying.to.y - flying.from.y) * k;
        ball({ ...flying.ball, x, y, dead: false }, 0.9 + Math.sin(k * Math.PI) * 2.2 - k * 0.9);
      }
      // Distance read-out: who holds the point.
      const d0 = best(s, 0), d1 = best(s, 1);
      if (d0 !== Infinity || d1 !== Infinity) {
        g.fillStyle = '#0e1116cc'; g.fillRect(12, 12, 190, 54);
        g.fillStyle = '#ede6d6'; g.font = `600 14px Inter, sans-serif`;
        g.fillText(t('minigame.petanque.you', { d: d0 === Infinity ? '—' : (d0 * 100).toFixed(0) }), 22, 34);
        g.fillText(t('minigame.petanque.rival', { d: d1 === Infinity ? '—' : (d1 * 100).toFixed(0) }), 22, 56);
      }
    };

    const stop = loop((dt) => {
      if (phase === 'charge') { chargeT += dt; power = (Math.sin(chargeT * 2.4 - Math.PI / 2) + 1) / 2; }
      if (phase === 'air' && flying) {
        airT += dt;
        if (airT >= 0.9) {
          const v = (flying.ball as Ball & { _v: { vx: number; vy: number; dead: boolean } })._v;
          flying.ball.vx = v.vx; flying.ball.vy = v.vy; flying.ball.dead = v.dead;
          flying = null; phase = 'roll'; carry = 0;
          audio.play('tick');
        }
      }
      if (phase === 'roll') {
        carry += dt * STEPS_PER_SECOND;
        let moving = true;
        while (carry >= 1 && moving) { moving = physicsStep(s.balls); carry--; }
        if (!moving) afterSettle();
      }
      draw();
    });
    status();
    return () => { stop(); fc.dispose(); };
  },
};
export default game;
