/**
 * Blocks (Russia) — an original falling-block puzzle. Pure rules, no DOM.
 * Board 10×20; seven four-cell shapes; rotation with simple wall kicks; full rows clear.
 * Twist that makes it our own: "fortified" rows — every few cleared lines a row of reinforced
 * stones rises from the bottom (difficulty 2–3), so the player must keep digging.
 */
import type { Rng } from '../core/rng';

export const COLS = 10;
export const ROWS = 20;
export type Cell = number; // 0 empty, 1..7 shape colour, 8 fortified stone

/** Shapes as cell lists in a 4×4 box (rotation state 0). */
export const SHAPES: [number, number][][] = [
  [[0, 1], [1, 1], [2, 1], [3, 1]], // bar
  [[0, 0], [0, 1], [1, 1], [2, 1]], // hook left
  [[2, 0], [0, 1], [1, 1], [2, 1]], // hook right
  [[1, 0], [2, 0], [1, 1], [2, 1]], // square
  [[1, 0], [2, 0], [0, 1], [1, 1]], // step right
  [[1, 0], [0, 1], [1, 1], [2, 1]], // tee
  [[0, 0], [1, 0], [1, 1], [2, 1]], // step left
];

export interface Piece { shape: number; rot: number; x: number; y: number }

export interface BlocksState {
  board: Cell[][];
  piece: Piece;
  next: number;
  lines: number;
  score: number;
  over: boolean;
  target: number;
  won: boolean;
  bag: number[];
}

/** Cells of a piece in board coordinates. Rotation is around the 4×4 box (square does not turn). */
export function cells(p: Piece): [number, number][] {
  return SHAPES[p.shape].map(([cx, cy]) => {
    let x = cx, y = cy;
    if (p.shape !== 3) {
      const size = p.shape === 0 ? 4 : 3;
      for (let i = 0; i < ((p.rot % 4) + 4) % 4; i++) [x, y] = [size - 1 - y, x];
    }
    return [p.x + x, p.y + y];
  });
}

export function collides(board: Cell[][], p: Piece): boolean {
  return cells(p).some(([x, y]) => x < 0 || x >= COLS || y >= ROWS || (y >= 0 && board[y][x] !== 0));
}

/** "Bag of seven" randomiser: every shape appears once per bag, avoiding long droughts. */
function draw(s: BlocksState, rng: Rng): number {
  if (!s.bag.length) {
    s.bag = [0, 1, 2, 3, 4, 5, 6];
    for (let i = s.bag.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [s.bag[i], s.bag[j]] = [s.bag[j], s.bag[i]]; }
  }
  return s.bag.pop()!;
}

export function spawn(s: BlocksState, rng: Rng): void {
  s.piece = { shape: s.next, rot: 0, x: 3, y: -1 };
  s.next = draw(s, rng);
  if (collides(s.board, s.piece)) s.over = true;
}

export function newBlocks(rng: Rng, target: number): BlocksState {
  const s: BlocksState = {
    board: Array.from({ length: ROWS }, () => Array<Cell>(COLS).fill(0)),
    piece: { shape: 0, rot: 0, x: 3, y: -1 }, next: 0, lines: 0, score: 0, over: false, target, won: false, bag: [],
  };
  s.next = draw(s, rng);
  spawn(s, rng);
  return s;
}

export function move(s: BlocksState, dx: number): boolean {
  const p = { ...s.piece, x: s.piece.x + dx };
  if (collides(s.board, p)) return false;
  s.piece = p;
  return true;
}

/** Rotate with kicks: try in place, then one step left/right, then up. */
export function rotate(s: BlocksState, dir = 1): boolean {
  for (const [kx, ky] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1]]) {
    const p = { ...s.piece, rot: s.piece.rot + dir, x: s.piece.x + kx, y: s.piece.y + ky };
    if (!collides(s.board, p)) { s.piece = p; return true; }
  }
  return false;
}

/** Where the piece would land (ghost). */
export function dropY(s: BlocksState): number {
  let y = s.piece.y;
  while (!collides(s.board, { ...s.piece, y: y + 1 })) y++;
  return y;
}

const LINE_POINTS = [0, 100, 300, 500, 800];

/** Locks the piece, clears rows, adds fortified rows if enabled. Returns cleared row indices. */
export function lock(s: BlocksState, rng: Rng, fortifyEvery = 0): number[] {
  for (const [x, y] of cells(s.piece)) {
    if (y < 0) { s.over = true; continue; }
    s.board[y][x] = s.piece.shape + 1;
  }
  const full: number[] = [];
  s.board.forEach((row, y) => { if (row.every((c) => c !== 0)) full.push(y); });
  if (full.length) {
    s.board = [...Array.from({ length: full.length }, () => Array<Cell>(COLS).fill(0)), ...s.board.filter((_, y) => !full.includes(y))];
    const before = s.lines;
    s.lines += full.length;
    s.score += LINE_POINTS[full.length];
    if (fortifyEvery && Math.floor(s.lines / fortifyEvery) > Math.floor(before / fortifyEvery)) addFortified(s, rng);
  }
  if (s.lines >= s.target) s.won = true;
  if (!s.over && !s.won) spawn(s, rng);
  return full;
}

/** Pushes a row of stones with one gap from the bottom. */
export function addFortified(s: BlocksState, rng: Rng): void {
  if (s.board[0].some((c) => c !== 0)) s.over = true;
  const gap = Math.floor(rng() * COLS);
  s.board = [...s.board.slice(1), Array.from({ length: COLS }, (_, x) => (x === gap ? 0 : 8))];
}

/** Gravity step: moves down or locks. Returns cleared rows when it locks, else null. */
export function step(s: BlocksState, rng: Rng, fortifyEvery = 0): number[] | null {
  if (s.over || s.won) return null;
  if (!collides(s.board, { ...s.piece, y: s.piece.y + 1 })) { s.piece = { ...s.piece, y: s.piece.y + 1 }; return null; }
  return lock(s, rng, fortifyEvery);
}

export function hardDrop(s: BlocksState, rng: Rng, fortifyEvery = 0): number[] {
  const y = dropY(s);
  s.score += (y - s.piece.y) * 2;
  s.piece = { ...s.piece, y };
  return lock(s, rng, fortifyEvery);
}

/** Difficulty settings: lines to clear, gravity (s per row), fortified rows cadence. */
export function blocksLevel(d: 1 | 2 | 3): { target: number; gravity: number; fortifyEvery: number } {
  return [{ target: 8, gravity: 0.8, fortifyEvery: 0 }, { target: 12, gravity: 0.55, fortifyEvery: 6 }, { target: 15, gravity: 0.38, fortifyEvery: 4 }][d - 1];
}
