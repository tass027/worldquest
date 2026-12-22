/**
 * Blocks view: Canvas2D board with bevelled "enamel tile" cells (colours inspired by Russian lacquer
 * art), ghost piece, next-piece preview, keyboard + touch controls and line-clear flashes.
 */
import { t } from '../core/i18n';
import { audio } from '../core/audio';
import { createRng, hashSeed } from '../core/rng';
import { button, h } from '../ui/dom';
import { COLS, ROWS, SHAPES, blocksLevel, cells, dropY, hardDrop, move, newBlocks, rotate, step } from './blocks';
import { fitCanvas, loop } from './canvas-kit';
import type { MiniGame } from './framework';

const COLORS = ['', '#b8322e', '#2f5e9e', '#d9a32e', '#3f7d4a', '#8a3a6e', '#cf6a2a', '#2f8a8a', '#5a5a62'];

function tile(g: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, alpha = 1): void {
  g.globalAlpha = alpha;
  const grd = g.createLinearGradient(x, y, x + s, y + s);
  grd.addColorStop(0, '#ffffff55');
  grd.addColorStop(0.35, color);
  grd.addColorStop(1, '#00000066');
  g.fillStyle = color;
  g.fillRect(x + 1, y + 1, s - 2, s - 2);
  g.fillStyle = grd;
  g.fillRect(x + 1, y + 1, s - 2, s - 2);
  g.strokeStyle = '#ffffff30';
  g.strokeRect(x + 3.5, y + 3.5, s - 7, s - 7);
  g.globalAlpha = 1;
}

const game: MiniGame = {
  start(ctx) {
    const rng = createRng(hashSeed(`blocks:${Date.now()}`));
    const lvl = ctx.assist ? { target: 5, gravity: 1, fortifyEvery: 0 } : blocksLevel(ctx.difficulty);
    const s = newBlocks(rng, lvl.target);
    let acc = 0;
    let flash: { rows: number[]; t: number } | null = null;
    let ended = false;

    const wrap = h('div', { class: 'blocks-wrap' });
    const controls = h('div', { class: 'row center mg-controls' },
      button('◀', () => act('left'), 'icon', { 'aria-label': t('minigame.ctl.left') }),
      button('⟳', () => act('rotate'), 'icon', { 'aria-label': t('minigame.ctl.rotate') }),
      button('▶', () => act('right'), 'icon', { 'aria-label': t('minigame.ctl.right') }),
      button('▼', () => act('drop'), 'icon', { 'aria-label': t('minigame.ctl.drop') }));
    ctx.root.append(h('div', { class: 'col mg-col' }, wrap, controls));
    const fc = fitCanvas(wrap, 0.78);
    const g = fc.ctx;

    const cleared = (rows: number[] | null) => {
      if (rows && rows.length) { flash = { rows, t: 0.25 }; audio.play(rows.length >= 3 ? 'explosion' : 'success'); }
      else if (rows) audio.play('tick');
      check();
    };
    const check = () => {
      ctx.status(t('minigame.blocks.status', { n: s.lines, target: s.target, score: s.score }));
      if (!ended && (s.won || s.over)) { ended = true; setTimeout(() => ctx.end(s.won, s.score), 600); }
    };

    function act(a: 'left' | 'right' | 'rotate' | 'drop' | 'down'): void {
      if (s.over || s.won) return;
      if (a === 'left' && move(s, -1)) audio.play('hover');
      if (a === 'right' && move(s, 1)) audio.play('hover');
      if (a === 'rotate' && rotate(s)) audio.play('click');
      if (a === 'down') { cleared(step(s, rng, lvl.fortifyEvery)); acc = 0; }
      if (a === 'drop') { cleared(hardDrop(s, rng, lvl.fortifyEvery)); acc = 0; }
    }

    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, Parameters<typeof act>[0]> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'rotate', ArrowDown: 'down', ' ': 'drop', a: 'left', d: 'right', w: 'rotate', s: 'down' };
      const a = map[e.key];
      if (a) { e.preventDefault(); act(a); }
    };
    window.addEventListener('keydown', onKey);

    // Touch: horizontal swipe moves by cells, tap rotates, fast downward swipe drops.
    let touch: { x: number; y: number; t: number; moved: boolean } | null = null;
    fc.canvas.addEventListener('pointerdown', (e) => { touch = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false }; });
    fc.canvas.addEventListener('pointermove', (e) => {
      if (!touch) return;
      const cell = fc.size.h / ROWS;
      const dx = e.clientX - touch.x;
      if (Math.abs(dx) > cell) { act(dx > 0 ? 'right' : 'left'); touch.x = e.clientX; touch.moved = true; }
    });
    fc.canvas.addEventListener('pointerup', (e) => {
      if (!touch) return;
      const dy = e.clientY - touch.y;
      if (dy > 60 && performance.now() - touch.t < 300) act('drop');
      else if (!touch.moved && Math.abs(dy) < 10) act('rotate');
      touch = null;
    });

    const draw = () => {
      const { w, h: H } = fc.size;
      const cs = Math.floor(Math.min(H / ROWS, (w * 0.7) / COLS));
      const bx = Math.floor((w - cs * COLS - cs * 5) / 2);
      const by = Math.floor((H - cs * ROWS) / 2);
      g.clearRect(0, 0, w, H);
      // Well with subtle grid.
      g.fillStyle = '#0b0e13';
      g.fillRect(bx, by, cs * COLS, cs * ROWS);
      g.strokeStyle = '#ffffff0d';
      for (let x = 1; x < COLS; x++) { g.beginPath(); g.moveTo(bx + x * cs, by); g.lineTo(bx + x * cs, by + ROWS * cs); g.stroke(); }
      for (let y = 1; y < ROWS; y++) { g.beginPath(); g.moveTo(bx, by + y * cs); g.lineTo(bx + COLS * cs, by + y * cs); g.stroke(); }
      g.strokeStyle = ctx.accent;
      g.lineWidth = 2;
      g.strokeRect(bx - 1, by - 1, cs * COLS + 2, cs * ROWS + 2);
      g.lineWidth = 1;
      s.board.forEach((row, y) => row.forEach((c, x) => { if (c) tile(g, bx + x * cs, by + y * cs, cs, COLORS[c]); }));
      if (!s.over && !s.won) {
        const gy = dropY(s);
        for (const [x, y] of cells({ ...s.piece, y: gy })) if (y >= 0) tile(g, bx + x * cs, by + y * cs, cs, COLORS[s.piece.shape + 1], 0.18);
        for (const [x, y] of cells(s.piece)) if (y >= 0) tile(g, bx + x * cs, by + y * cs, cs, COLORS[s.piece.shape + 1]);
      }
      if (flash) {
        g.fillStyle = `rgba(255,240,200,${flash.t * 3})`;
        for (const r of flash.rows) g.fillRect(bx, by + r * cs, cs * COLS, cs);
      }
      // Side panel: next piece and progress.
      const px = bx + cs * COLS + cs;
      g.fillStyle = '#e6c77a';
      g.font = `700 ${Math.round(cs * 0.6)}px Rajdhani, sans-serif`;
      g.fillText(t('minigame.blocks.next'), px, by + cs * 0.8);
      for (const [x, y] of SHAPES[s.next]) tile(g, px + x * cs * 0.8, by + cs * 1.4 + y * cs * 0.8, cs * 0.8, COLORS[s.next + 1]);
      const prog = Math.min(1, s.lines / s.target);
      g.fillStyle = '#ffffff1a';
      g.fillRect(px, by + cs * 5, cs * 0.6, cs * 14);
      g.fillStyle = ctx.accent;
      g.fillRect(px, by + cs * 19 - cs * 14 * prog, cs * 0.6, cs * 14 * prog);
    };

    const stop = loop((dt) => {
      if (flash) { flash.t -= dt; if (flash.t <= 0) flash = null; }
      acc += dt;
      if (acc >= lvl.gravity) { acc = 0; cleared(step(s, rng, lvl.fortifyEvery)); }
      draw();
    });
    check();
    return () => { stop(); fc.dispose(); window.removeEventListener('keydown', onKey); };
  },
};
export default game;
