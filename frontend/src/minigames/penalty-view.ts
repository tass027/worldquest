/**
 * Penalty shootout view (Canvas2D, night stadium). Your kick: tap once to fix the aim (the marker
 * sweeps the goal), tap again to fix the power. Their kick: tap the zone of the goal to dive to.
 */
import { t } from '../core/i18n';
import { audio } from '../core/audio';
import { createRng, hashSeed } from '../core/rng';
import { h } from '../ui/dom';
import { aiDive, aiShot, newShootout, playerSave, recordKick, score, shotResult, zoneOf, type KickResult } from './penalty';
import { fitCanvas, loop, pointerPos } from './canvas-kit';
import { loadImage } from '../ui/ds/assets';
import type { MiniGame } from './framework';

type Phase = 'aim' | 'power' | 'flight' | 'dive' | 'result' | 'over';

const game: MiniGame = {
  start(ctx) {
    const rng = createRng(hashSeed(`penalty:${Date.now()}`));
    const skill = ctx.assist ? 0.15 : [0.45, 0.7, 0.9][ctx.difficulty - 1];
    const so = newShootout();
    const history: number[] = [];
    let phase: Phase = 'aim';
    let time = 0, phaseT = 0;
    let aim = { x: 0, y: 0 }, power = 0;
    let shot = { aim: { x: 0, y: 0 }, power: 0 };
    let keeper = { zone: -1, t: 0 };
    let result: KickResult | null = null;
    let shooter: 0 | 1 = 0;
    // Optional painted art: keeper on green, stadium backdrop. Vector drawing is the fallback.
    let keeperImg: HTMLImageElement | null = null, stadiumImg: HTMLImageElement | null = null;
    void loadImage('minigames/penalty/keeper').then((i) => { keeperImg = i; });
    void loadImage('minigames/penalty/stadium').then((i) => { stadiumImg = i; });
    const wrap = h('div', { class: 'penalty-wrap' });
    const hint = h('p', { class: 'muted center', 'aria-live': 'polite' });
    ctx.root.append(h('div', { class: 'col mg-col' }, wrap, hint));
    const fc = fitCanvas(wrap, 16 / 9);
    const g = fc.ctx;

    const goalRect = () => {
      const { w, h: H } = fc.size;
      const gw = w * 0.62, gh = gw / 3;
      return { x: (w - gw) / 2, y: H * 0.22, w: gw, h: gh };
    };
    const toScreen = (p: { x: number; y: number }) => {
      const r = goalRect();
      return { x: r.x + ((p.x + 1) / 2) * r.w, y: r.y + ((p.y + 1) / 2) * r.h };
    };

    const setHint = () => {
      const [a, b] = score(so);
      ctx.status(t('minigame.penalty.score', { me: a, rival: b }));
      hint.textContent = phase === 'aim' ? t('minigame.penalty.aim') : phase === 'power' ? t('minigame.penalty.power') : phase === 'dive' ? t('minigame.penalty.dive') : '';
    };
    const nextKick = () => {
      if (so.finished) { phase = 'over'; setHint(); setTimeout(() => ctx.end(so.winner === 0, score(so)[0]), 900); return; }
      shooter = so.turn;
      phase = so.turn === 0 ? 'aim' : 'dive';
      phaseT = 0; result = null; keeper = { zone: -1, t: 0 };
      if (phase === 'dive') shot = aiShot(skill, rng);
      setHint();
    };

    const kick = () => {
      phase = 'flight'; phaseT = 0;
      audio.play('whoosh');
    };

    fc.canvas.addEventListener('pointerdown', (e) => {
      if (phase === 'aim') { phase = 'power'; phaseT = 0; audio.play('click'); setHint(); return; }
      if (phase === 'power') {
        shot = { aim: { ...aim }, power };
        history.push(zoneOf(aim.x, aim.y));
        keeper.zone = aiDive(history.slice(0, -1), skill, rng);
        result = shotResult(shot.aim, shot.power, keeper.zone, skill, rng);
        kick();
        return;
      }
      if (phase === 'dive') {
        const p = pointerPos(fc.canvas, e);
        const r = goalRect();
        const gx = ((p.x - r.x) / r.w) * 2 - 1, gy = ((p.y - r.y) / r.h) * 2 - 1;
        keeper.zone = zoneOf(Math.max(-0.99, Math.min(0.99, gx)), Math.max(-0.99, Math.min(0.99, gy)));
        result = playerSave(shot.aim, shot.power, keeper.zone, rng);
        kick();
      }
    });

    const drawKeeper = (side: 0 | 1) => {
      const r = goalRect();
      let kx = r.x + r.w / 2, ky = r.y + r.h, lean = 0;
      if (keeper.zone >= 0 && phase !== 'aim' && phase !== 'power' && phase !== 'dive') {
        const k = Math.min(1, phaseT / 0.45);
        const z = keeper.zone;
        const tx = ((z % 3) - 1) * r.w * 0.34;
        const ty = z < 3 ? -r.h * 0.45 : -r.h * 0.05;
        kx += tx * k; ky += ty * k; lean = ((z % 3) - 1) * 1.1 * k;
      } else kx += Math.sin(time * 2.2) * r.w * 0.04;
      g.save();
      g.translate(kx, ky);
      g.rotate(lean);
      if (keeperImg) {
        const kh = r.h * 0.95, kw = (kh * keeperImg.width) / keeperImg.height;
        g.drawImage(keeperImg, -kw / 2, -kh, kw, kh);
        g.restore();
        return;
      }
      const s = r.h / 2.6;
      const kit = side === 0 ? '#1f5a40' : '#d9a32e';
      const limb = (x1: number, y1: number, x2: number, y2: number, wdt: number, col: string) => {
        g.strokeStyle = col; g.lineWidth = wdt; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      };
      // Legs (shorts and socks), arms with gloves, torso with a rim light, head with hair.
      limb(-s * 0.16, -s * 0.8, -s * 0.24, -s * 0.06, s * 0.22, '#15181f');
      limb(s * 0.16, -s * 0.8, s * 0.24, -s * 0.06, s * 0.22, '#15181f');
      g.fillStyle = '#0d0f14'; g.fillRect(-s * 0.36, -s * 0.08, s * 0.24, s * 0.1); g.fillRect(s * 0.12, -s * 0.08, s * 0.24, s * 0.1);
      limb(-s * 0.3, -s * 1.42, -s * 0.85, -s * 1.62, s * 0.18, kit);
      limb(s * 0.3, -s * 1.42, s * 0.85, -s * 1.62, s * 0.18, kit);
      g.fillStyle = '#f2f2f2';
      g.beginPath(); g.arc(-s * 0.92, -s * 1.65, s * 0.13, 0, Math.PI * 2); g.arc(s * 0.92, -s * 1.65, s * 0.13, 0, Math.PI * 2); g.fill();
      const torso = g.createLinearGradient(-s * 0.35, 0, s * 0.35, 0);
      torso.addColorStop(0, kit); torso.addColorStop(0.8, kit); torso.addColorStop(1, '#ffffff55');
      g.fillStyle = torso;
      g.beginPath(); g.roundRect(-s * 0.34, -s * 1.56, s * 0.68, s * 0.82, s * 0.14); g.fill();
      g.fillStyle = '#15181f'; g.fillRect(-s * 0.32, -s * 0.84, s * 0.64, s * 0.18);
      g.fillStyle = '#b07a52';
      g.beginPath(); g.arc(0, -s * 1.78, s * 0.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#1a120c';
      g.beginPath(); g.arc(0, -s * 1.84, s * 0.2, Math.PI, Math.PI * 2); g.fill();
      g.restore();
    };

    const draw = () => {
      const { w, h: H } = fc.size;
      // Golden-hour sky over a packed stadium in the country's colours.
      const sky = g.createLinearGradient(0, 0, 0, H * 0.46);
      sky.addColorStop(0, '#3a5f9a'); sky.addColorStop(0.6, '#e9b97a'); sky.addColorStop(1, '#f6d7a0');
      g.fillStyle = sky; g.fillRect(0, 0, w, H * 0.46);
      for (const x of [0.06, 0.94]) { const l = g.createRadialGradient(w * x, H * 0.04, 0, w * x, H * 0.04, w * 0.22); l.addColorStop(0, '#fff8e0dd'); l.addColorStop(1, '#fff8e000'); g.fillStyle = l; g.fillRect(0, 0, w, H * 0.46); }
      const stand = g.createLinearGradient(0, H * 0.2, 0, H * 0.46);
      stand.addColorStop(0, '#2a2f3a'); stand.addColorStop(1, '#15181f');
      g.fillStyle = stand; g.beginPath(); g.moveTo(0, H * 0.24); g.quadraticCurveTo(w / 2, H * 0.17, w, H * 0.24); g.lineTo(w, H * 0.46); g.lineTo(0, H * 0.46); g.fill();
      const fans = [ctx.accent, '#f2d24a', '#f4f4f4', '#2f6f37'];
      for (let row = 0; row < 7; row++) for (let i = 0; i < 70; i++) {
        const fx = ((i + (row % 2) * 0.5) / 70) * w, fy = H * (0.25 + row * 0.03) + Math.sin(i * 0.4) * 2;
        g.fillStyle = fans[(i * 7 + row * 3) % fans.length]; g.globalAlpha = 0.55 + ((i * 13 + row) % 5) * 0.08;
        g.beginPath(); g.arc(fx, fy + Math.sin(time * 3 + i + row) * 0.8, w / 260, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
      if (stadiumImg) g.drawImage(stadiumImg, 0, 0, w, H * 0.46);
      g.fillStyle = '#0c121c'; g.fillRect(0, H * 0.44, w, H * 0.025); // advertising boards
      // Pitch stripes.
      for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#2a6532' : '#2f6f37'; g.fillRect(0, H * 0.46 + i * H * 0.07, w, H * 0.07); }
      const r = goalRect();
      // Net.
      g.strokeStyle = '#ffffff22'; g.lineWidth = 1;
      for (let i = 0; i <= 24; i++) { g.beginPath(); g.moveTo(r.x + (i / 24) * r.w, r.y); g.lineTo(r.x + (i / 24) * r.w, r.y + r.h); g.stroke(); }
      for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(r.x, r.y + (i / 8) * r.h); g.lineTo(r.x + r.w, r.y + (i / 8) * r.h); g.stroke(); }
      // Frame.
      g.strokeStyle = '#f4f4f4'; g.lineWidth = 6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(r.x, r.y + r.h); g.lineTo(r.x, r.y); g.lineTo(r.x + r.w, r.y); g.lineTo(r.x + r.w, r.y + r.h); g.stroke();
      g.lineWidth = 1;
      // Dive zones when saving.
      if (phase === 'dive') {
        g.fillStyle = '#e6c77a22'; g.strokeStyle = '#e6c77a88';
        for (let z = 0; z < 6; z++) { const zx = r.x + (z % 3) * r.w / 3, zy = r.y + (z < 3 ? 0 : r.h / 2); g.fillRect(zx + 3, zy + 3, r.w / 3 - 6, r.h / 2 - 6); g.strokeRect(zx + 3, zy + 3, r.w / 3 - 6, r.h / 2 - 6); }
      }
      drawKeeper(shooter === 0 ? 1 : 0);
      // Ball.
      const spot = { x: w / 2, y: H * 0.88 };
      let bx = spot.x, by = spot.y, br = H * 0.03;
      if (phase === 'flight' || phase === 'result') {
        const k = Math.min(1, phaseT / 0.55);
        const end = result === 'save' ? toScreen({ x: shot.aim.x * 0.6, y: shot.aim.y * 0.6 }) : toScreen(shot.aim);
        bx = spot.x + (end.x - spot.x) * k; by = spot.y + (end.y - spot.y) * k - Math.sin(k * Math.PI) * H * 0.06; br *= 1 - k * 0.55;
      }
      g.fillStyle = '#00000055'; g.beginPath(); g.ellipse(bx, spot.y + br * 0.6, br, br * 0.3, 0, 0, Math.PI * 2); g.fill();
      const bg = g.createRadialGradient(bx - br * 0.3, by - br * 0.3, br * 0.1, bx, by, br);
      bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, '#9aa3ad');
      g.fillStyle = bg; g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#1b1f26'; g.beginPath(); g.arc(bx, by, br * 0.35, 0, Math.PI * 2); g.fill();
      // Aim marker and power bar.
      if (phase === 'aim' || phase === 'power') {
        const p = toScreen(aim);
        g.strokeStyle = ctx.accent; g.lineWidth = 3;
        g.beginPath(); g.arc(p.x, p.y, 14, 0, Math.PI * 2); g.moveTo(p.x - 22, p.y); g.lineTo(p.x + 22, p.y); g.moveTo(p.x, p.y - 22); g.lineTo(p.x, p.y + 22); g.stroke();
        g.lineWidth = 1;
      }
      if (phase === 'power') {
        const px = w * 0.85, py = H * 0.55, ph = H * 0.35;
        g.fillStyle = '#00000088'; g.fillRect(px, py, 18, ph);
        const grd = g.createLinearGradient(0, py + ph, 0, py); grd.addColorStop(0, '#5c7a3a'); grd.addColorStop(0.75, '#e6c77a'); grd.addColorStop(1, '#b03a3a');
        g.fillStyle = grd; g.fillRect(px, py + ph * (1 - power), 18, ph * power);
      }
      // Kick tally.
      for (const side of [0, 1] as const) so.kicks[side].forEach((k, i) => {
        g.fillStyle = k === 'goal' ? '#7fa650' : '#b03a3a';
        g.beginPath(); g.arc(w * 0.04 + i * 18, H * (0.06 + side * 0.06), 6, 0, Math.PI * 2); g.fill();
      });
      if (result && phase === 'result') {
        g.font = `700 ${Math.round(H * 0.09)}px Rajdhani, sans-serif`; g.textAlign = 'center';
        g.fillStyle = result === 'goal' ? '#e6c77a' : '#ede6d6';
        g.fillText(t(`minigame.penalty.res.${result}`).toUpperCase(), w / 2, H * 0.17);
        g.textAlign = 'start';
      }
    };

    const stop = loop((dt) => {
      time += dt; phaseT += dt;
      if (phase === 'aim') aim = { x: Math.sin(time * 1.7) * 1.08, y: Math.sin(time * 2.9 + 1) * 1.08 };
      if (phase === 'power') power = (Math.sin(phaseT * 3.2 - Math.PI / 2) + 1) / 2;
      if (phase === 'dive' && phaseT > 3) { keeper.zone = Math.floor(rng() * 6); result = playerSave(shot.aim, shot.power, keeper.zone, rng); kick(); }
      if (phase === 'flight' && phaseT > 0.55) {
        phase = 'result'; phaseT = 0;
        const mine = shooter === 0;
        audio.play(result === 'goal' ? (mine ? 'success' : 'error') : (mine ? 'error' : 'success'));
        recordKick(so, result!);
        setHint();
      }
      if (phase === 'result' && phaseT > 1.4) nextKick();
      draw();
    });
    setHint();
    return () => { stop(); fc.dispose(); };
  },
};
export default game;
