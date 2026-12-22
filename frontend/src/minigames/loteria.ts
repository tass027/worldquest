/**
 * Picture lottery (Mexico), an original take on the village lottery game: each player has a 3×3 board
 * of flags; a caller shows one flag at a time. Mark the called flag on your board before the next
 * call, or the chance is gone. The first complete row, column or diagonal wins (the player wins ties).
 */
import { shuffle, type Rng } from '../core/rng';

export interface LoteriaState {
  deck: string[];
  called: string[];
  boards: [string[], string[]];
  marks: [boolean[], boolean[]];
  winner: 0 | 1 | null;
  finished: boolean;
}

export const SIZE = 3;
const LINES: number[][] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6],
];

export function newLoteria(faces: string[], rng: Rng): LoteriaState {
  const board = () => shuffle(faces, rng).slice(0, SIZE * SIZE);
  return { deck: shuffle(faces, rng), called: [], boards: [board(), board()], marks: [Array(9).fill(false), Array(9).fill(false)], winner: null, finished: false };
}

export const current = (s: LoteriaState): string | null => s.called[s.called.length - 1] ?? null;
export const hasLine = (marks: boolean[]): boolean => LINES.some((l) => l.every((i) => marks[i]));

/** Draws the next card. Ends the game (no winner) when the deck is empty. */
export function call(s: LoteriaState): string | null {
  if (s.finished) return null;
  const next = s.deck[s.called.length];
  if (!next) { s.finished = true; return null; }
  s.called.push(next);
  return next;
}

/** Marks cell `i` for `who` if it shows the card being called now. Returns true when marked. */
export function mark(s: LoteriaState, who: 0 | 1, i: number): boolean {
  if (s.finished || s.marks[who][i] || s.boards[who][i] !== current(s)) return false;
  s.marks[who][i] = true;
  return true;
}

/** Checks for a winner after a call has been resolved; the player wins a simultaneous line. */
export function resolve(s: LoteriaState): void {
  if (s.finished) return;
  if (hasLine(s.marks[0])) { s.winner = 0; s.finished = true; } else if (hasLine(s.marks[1])) { s.winner = 1; s.finished = true; }
}
