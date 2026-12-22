/**
 * Shogi (Japan) — full rules, pure TypeScript, plus an alpha-beta opponent.
 *  - 9×9 board, row 0 is the far side (Gote, player 1), row 8 the near side (Sente, player 0 = you).
 *  - Pieces: King, Rook, Bishop, Gold, Silver, kNight, Lance, Pawn. Promotion in the last three
 *    ranks (optional, mandatory when a piece would have no further move). Promoted silver, knight,
 *    lance and pawn move like a gold; dragon = rook + king diagonals; horse = bishop + king orthogonals.
 *  - Captured pieces go to the captor's hand (unpromoted) and can be dropped on any empty square,
 *    except: no pawn/lance on the last rank, no knight on the last two, no second unpromoted pawn on
 *    a file (nifu), and no pawn drop that gives immediate checkmate (uchifuzume).
 *  - Moves that leave your own king in check are illegal. No legal move = loss (checkmate).
 *  - Repetition (sennichite) is approximated by a ply cap handled by the view (draw → replay).
 */
export type PType = 'K' | 'R' | 'B' | 'G' | 'S' | 'N' | 'L' | 'P';
export type Side = 0 | 1;
export interface Piece { t: PType; side: Side; pro: boolean }
export type Board = (Piece | null)[][];
export type Hand = Record<Exclude<PType, 'K'>, number>;
export interface ShogiState { board: Board; hands: [Hand, Hand]; turn: Side; ply: number }
export interface Move { from: [number, number] | null; to: [number, number]; drop?: Exclude<PType, 'K'>; promote: boolean }

export const HAND_ORDER: Exclude<PType, 'K'>[] = ['R', 'B', 'G', 'S', 'N', 'L', 'P'];
const PROMOTABLE = new Set<PType>(['R', 'B', 'S', 'N', 'L', 'P']);
const emptyHand = (): Hand => ({ R: 0, B: 0, G: 0, S: 0, N: 0, L: 0, P: 0 });

export function newShogi(): ShogiState {
  const board: Board = Array.from({ length: 9 }, () => Array<Piece | null>(9).fill(null));
  const back: PType[] = ['L', 'N', 'S', 'G', 'K', 'G', 'S', 'N', 'L'];
  for (let c = 0; c < 9; c++) {
    board[0][c] = { t: back[c], side: 1, pro: false };
    board[8][c] = { t: back[c], side: 0, pro: false };
    board[2][c] = { t: 'P', side: 1, pro: false };
    board[6][c] = { t: 'P', side: 0, pro: false };
  }
  board[1][1] = { t: 'R', side: 1, pro: false }; board[1][7] = { t: 'B', side: 1, pro: false };
  board[7][7] = { t: 'R', side: 0, pro: false }; board[7][1] = { t: 'B', side: 0, pro: false };
  return { board, hands: [emptyHand(), emptyHand()], turn: 0, ply: 0 };
}

const fwd = (side: Side) => (side === 0 ? -1 : 1);
const inBoard = (r: number, c: number) => r >= 0 && r < 9 && c >= 0 && c < 9;
export const inZone = (side: Side, r: number) => (side === 0 ? r <= 2 : r >= 6);

const GOLD_STEPS = (f: number): [number, number][] => [[f, -1], [f, 0], [f, 1], [0, -1], [0, 1], [-f, 0]];
const KING_STEPS: [number, number][] = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const ORTHO: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIAG: [number, number][] = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

/** Squares a piece attacks/moves to (pseudo-legal, ignoring own-king safety). */
export function targets(b: Board, r: number, c: number): [number, number][] {
  const p = b[r][c]!;
  const f = fwd(p.side);
  const out: [number, number][] = [];
  const step = (dr: number, dc: number) => {
    const nr = r + dr, nc = c + dc;
    if (inBoard(nr, nc) && b[nr][nc]?.side !== p.side) out.push([nr, nc]);
  };
  const slide = (dr: number, dc: number) => {
    let nr = r + dr, nc = c + dc;
    while (inBoard(nr, nc)) {
      if (b[nr][nc]) { if (b[nr][nc]!.side !== p.side) out.push([nr, nc]); break; }
      out.push([nr, nc]);
      nr += dr; nc += dc;
    }
  };
  const goldLike = p.t === 'G' || (p.pro && (p.t === 'S' || p.t === 'N' || p.t === 'L' || p.t === 'P'));
  if (p.t === 'K') KING_STEPS.forEach(([a, d]) => step(a, d));
  else if (goldLike) GOLD_STEPS(f).forEach(([a, d]) => step(a, d));
  else if (p.t === 'S') [[f, -1], [f, 0], [f, 1], [-f, -1], [-f, 1]].forEach(([a, d]) => step(a, d));
  else if (p.t === 'N') { step(2 * f, -1); step(2 * f, 1); }
  else if (p.t === 'L') slide(f, 0);
  else if (p.t === 'P') step(f, 0);
  else if (p.t === 'R') { ORTHO.forEach(([a, d]) => slide(a, d)); if (p.pro) DIAG.forEach(([a, d]) => step(a, d)); }
  else if (p.t === 'B') { DIAG.forEach(([a, d]) => slide(a, d)); if (p.pro) ORTHO.forEach(([a, d]) => step(a, d)); }
  return out;
}

/** Last rank(s) where a piece could never move again — promotion (or drop ban) is forced there. */
export function deadEnd(t: PType, side: Side, r: number): boolean {
  const last = side === 0 ? 0 : 8;
  const second = side === 0 ? 1 : 7;
  if (t === 'P' || t === 'L') return r === last;
  if (t === 'N') return r === last || r === second;
  return false;
}

export function findKing(b: Board, side: Side): [number, number] | null {
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (b[r][c]?.t === 'K' && b[r][c]!.side === side) return [r, c];
  return null;
}

export function attacked(b: Board, r: number, c: number, by: Side): boolean {
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
    const p = b[i][j];
    if (p && p.side === by && targets(b, i, j).some(([a, d]) => a === r && d === c)) return true;
  }
  return false;
}

export function inCheck(s: ShogiState, side: Side): boolean {
  const k = findKing(s.board, side);
  return !!k && attacked(s.board, k[0], k[1], (1 - side) as Side);
}

/** Applies a move to a copy (cheap clone of rows) and returns the new state. */
export function makeMove(s: ShogiState, m: Move): ShogiState {
  const board = s.board.map((row) => row.slice());
  const hands: [Hand, Hand] = [{ ...s.hands[0] }, { ...s.hands[1] }];
  const me = s.turn;
  if (m.drop) {
    board[m.to[0]][m.to[1]] = { t: m.drop, side: me, pro: false };
    hands[me][m.drop]--;
  } else {
    const p = board[m.from![0]][m.from![1]]!;
    const cap = board[m.to[0]][m.to[1]];
    if (cap && cap.t !== 'K') hands[me][cap.t as Exclude<PType, 'K'>]++;
    board[m.to[0]][m.to[1]] = { ...p, pro: p.pro || m.promote };
    board[m.from![0]][m.from![1]] = null;
  }
  return { board, hands, turn: (1 - me) as Side, ply: s.ply + 1 };
}

/** Pseudo-legal moves (board moves with promotion choices, and drops), own-king safety not checked. */
function pseudoMoves(s: ShogiState): Move[] {
  const me = s.turn;
  const out: Move[] = [];
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
    const p = s.board[r][c];
    if (!p || p.side !== me) continue;
    for (const [tr, tc] of targets(s.board, r, c)) {
      const canPro = !p.pro && PROMOTABLE.has(p.t) && (inZone(me, r) || inZone(me, tr));
      const must = canPro && deadEnd(p.t, me, tr);
      if (!must) out.push({ from: [r, c], to: [tr, tc], promote: false });
      if (canPro) out.push({ from: [r, c], to: [tr, tc], promote: true });
    }
  }
  const hand = s.hands[me];
  for (const t of HAND_ORDER) {
    if (!hand[t]) continue;
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
      if (s.board[r][c] || deadEnd(t, me, r)) continue;
      if (t === 'P' && s.board.some((row) => row[c]?.t === 'P' && row[c]!.side === me && !row[c]!.pro)) continue; // nifu
      out.push({ from: null, to: [r, c], drop: t, promote: false });
    }
  }
  return out;
}

/** Fully legal moves for the side to move. */
export function legalMoves(s: ShogiState, checkPawnMate = true): Move[] {
  const me = s.turn;
  return pseudoMoves(s).filter((m) => {
    const n = makeMove(s, m);
    if (inCheck(n, me)) return false;
    // Uchifuzume: a pawn drop may not deliver immediate checkmate.
    if (checkPawnMate && m.drop === 'P' && inCheck(n, n.turn) && legalMoves(n, false).length === 0) return false;
    return true;
  });
}

export type Outcome = { over: false } | { over: true; winner: Side };
export function outcome(s: ShogiState): Outcome {
  if (legalMoves(s).length === 0) return { over: true, winner: (1 - s.turn) as Side };
  return { over: false };
}

// ---------------- opponent ----------------

const VALUE: Record<PType, number> = { K: 0, R: 10, B: 8, G: 6, S: 5, N: 4, L: 3, P: 1 };
const PRO_VALUE: Partial<Record<PType, number>> = { R: 13, B: 11, S: 6, N: 6, L: 6, P: 6 };

/** Material + hand (slightly favoured: drops are flexible) + advancement, from `side`'s view. */
export function evaluate(s: ShogiState, side: Side): number {
  let v = 0;
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
    const p = s.board[r][c];
    if (!p) continue;
    let pv = p.pro ? PRO_VALUE[p.t] ?? VALUE[p.t] : VALUE[p.t];
    if (p.t !== 'K') pv += (p.side === 0 ? 8 - r : r) * 0.03; // mild advancement bonus
    v += p.side === side ? pv : -pv;
  }
  for (const t of HAND_ORDER) v += (s.hands[side][t] - s.hands[1 - side][t]) * VALUE[t] * 1.1;
  return v;
}

function order(s: ShogiState, moves: Move[]): Move[] {
  const val = (m: Move) => {
    if (m.drop) return 0;
    const cap = s.board[m.to[0]][m.to[1]];
    return (cap ? VALUE[cap.t] * 10 - VALUE[s.board[m.from![0]][m.from![1]]!.t] : 0) + (m.promote ? 5 : 0);
  };
  return moves.sort((a, b) => val(b) - val(a));
}

function search(s: ShogiState, depth: number, alpha: number, beta: number, side: Side): number {
  if (depth === 0) return evaluate(s, side);
  const moves = order(s, legalMoves(s, false));
  if (!moves.length) return s.turn === side ? -1000 - depth : 1000 + depth;
  const maximize = s.turn === side;
  let best = maximize ? -Infinity : Infinity;
  for (const m of moves) {
    const v = search(makeMove(s, m), depth - 1, alpha, beta, side);
    if (maximize) { best = Math.max(best, v); alpha = Math.max(alpha, v); } else { best = Math.min(best, v); beta = Math.min(beta, v); }
    if (beta <= alpha) break;
  }
  return best;
}

/**
 * Chooses a move. Skill 1: one ply with heavy noise; 2: two plies; 3: two plies with less noise
 * and a capture-aware ordering. Drops far from the action are pruned for speed.
 */
/** `noiseOverride` makes the opponent blunder more (advisor's help). */
export function aiMove(s: ShogiState, skill: 1 | 2 | 3, rng: () => number, noiseOverride?: number): Move | null {
  const side = s.turn;
  let moves = legalMoves(s);
  if (!moves.length) return null;
  const king = findKing(s.board, (1 - side) as Side);
  if (moves.length > 60 && king) {
    // Keep board moves and drops near the enemy king or own pieces under attack.
    moves = moves.filter((m) => !m.drop || Math.abs(m.to[0] - king[0]) + Math.abs(m.to[1] - king[1]) <= 4 || rng() < 0.08);
  }
  const depth = skill === 1 || noiseOverride ? 1 : 2;
  const noise = noiseOverride ?? [2.5, 1.0, 0.3][skill - 1];
  let best: Move = moves[0], bestV = -Infinity;
  for (const m of order(s, moves)) {
    const v = search(makeMove(s, m), depth - 1, -Infinity, Infinity, side) + (rng() - 0.5) * noise;
    if (v > bestV) { bestV = v; best = m; }
  }
  return best;
}

/** Kanji used on the pieces (also shown with translated names in the UI legend). */
export const KANJI: Record<PType, [string, string]> = {
  K: ['玉', '玉'], R: ['飛', '龍'], B: ['角', '馬'], G: ['金', '金'], S: ['銀', '全'], N: ['桂', '圭'], L: ['香', '杏'], P: ['歩', 'と'],
};
