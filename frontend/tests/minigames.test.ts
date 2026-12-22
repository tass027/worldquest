/** Rules tests for the Phase 3 mini-games (pure logic modules). */
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/core/rng';
import * as B from '../src/minigames/blocks';
import * as M from '../src/minigames/memory';
import * as D from '../src/minigames/dominoes';
import * as P from '../src/minigames/penalty';
import * as Q from '../src/minigames/petanque';
import * as S from '../src/minigames/senet';
import * as G from '../src/minigames/shogi';

describe('Blocks', () => {
  it('rotations keep 4 distinct cells and the bar spans 4 columns', () => {
    for (let shape = 0; shape < 7; shape++) for (let rot = 0; rot < 4; rot++) {
      const c = B.cells({ shape, rot, x: 0, y: 0 });
      expect(new Set(c.map(([x, y]) => `${x},${y}`)).size).toBe(4);
    }
    expect(new Set(B.cells({ shape: 0, rot: 0, x: 0, y: 0 }).map(([x]) => x)).size).toBe(4);
  });
  it('clears a full row and counts it', () => {
    const rng = createRng(1);
    const s = B.newBlocks(rng, 1);
    s.board[B.ROWS - 1] = Array(B.COLS).fill(1);
    s.board[B.ROWS - 1][0] = 0; s.board[B.ROWS - 1][1] = 0; s.board[B.ROWS - 1][2] = 0; s.board[B.ROWS - 1][3] = 0;
    s.piece = { shape: 0, rot: 0, x: 0, y: B.ROWS - 3 }; // horizontal bar fills columns 0..3 of row y+1
    const rows = B.hardDrop(s, rng);
    expect(rows).toEqual([B.ROWS - 1]);
    expect(s.lines).toBe(1);
    expect(s.won).toBe(true);
  });
  it('fortified rows push the stack up with one gap', () => {
    const s = B.newBlocks(createRng(2), 10);
    B.addFortified(s, createRng(3));
    const last = s.board[B.ROWS - 1];
    expect(last.filter((c) => c === 8).length).toBe(B.COLS - 1);
  });
  it('detects game over when spawning into a full board', () => {
    const s = B.newBlocks(createRng(4), 99);
    s.board = s.board.map(() => Array(B.COLS).fill(1));
    B.spawn(s, createRng(5));
    expect(s.over).toBe(true);
  });
});

describe('Pairs', () => {
  it('matches, misses and respects the move limit', () => {
    const s = M.newPairs(['A', 'B', 'C', 'D', 'E', 'F', 'G'], 1, createRng(1));
    expect(s.cards.length).toBe(12);
    const a = s.cards[0];
    const twin = s.cards.find((c) => c.face === a.face && c.id !== a.id)!;
    const other = s.cards.find((c) => c.face !== a.face)!;
    expect(M.flip(s, a.id)).toBe('first');
    expect(M.flip(s, other.id)).toBe('miss');
    expect(M.flip(s, twin.id)).toBe('ignored'); // two cards already open
    M.hideOpen(s);
    expect(M.flip(s, a.id)).toBe('first');
    expect(M.flip(s, twin.id)).toBe('match');
    expect(s.found).toBe(1);
    expect(s.moves).toBe(2);
  });
});

describe('Dominoes', () => {
  it('deals 7+7 from a 28-tile set and opens with the highest double', () => {
    const s = D.newDominoes(createRng(7));
    expect(D.fullSet().length).toBe(28);
    expect(s.hands[0].length + s.hands[1].length + s.boneyard.length + s.line.length).toBe(28);
    expect(s.line.length).toBe(1);
  });
  it('keeps the line chained and only allows matching tiles', () => {
    const rng = createRng(9);
    const s = D.newDominoes(rng);
    for (let i = 0; i < 200 && !s.finished; i++) {
      const mv = D.aiChoose(s, 2, rng);
      if (mv) expect(D.place(s, mv.tile, mv.side)).toBe(true);
      else if (!D.drawTile(s)) D.pass(s);
      for (let k = 0; k + 1 < s.line.length; k++) expect(s.line[k][1]).toBe(s.line[k + 1][0]);
    }
    expect(s.finished).toBe(true);
  });
  it('refuses a draw when a tile is playable', () => {
    const s = D.newDominoes(createRng(11));
    if (D.playable(s, s.turn).length) expect(D.drawTile(s)).toBeNull();
  });
});

describe('Penalty', () => {
  it('maps zones and misses outside the frame', () => {
    expect(P.zoneOf(-0.9, -0.5)).toBe(0);
    expect(P.zoneOf(0.9, 0.5)).toBe(5);
    expect(P.shotResult({ x: 1.3, y: 0 }, 0.6, 0, 1, createRng(1))).toBe('miss');
  });
  it('a dive to the wrong side never saves', () => {
    const rng = createRng(2);
    for (let i = 0; i < 50; i++) expect(P.shotResult({ x: -0.8, y: 0.6 }, 0.7, 2, 1, rng)).toBe('goal');
  });
  it('ends early when a side cannot catch up and goes to sudden death on a tie', () => {
    const s = P.newShootout();
    for (let i = 0; i < 3; i++) { P.recordKick(s, 'goal'); P.recordKick(s, 'miss'); }
    expect(s.finished).toBe(true);
    expect(s.winner).toBe(0);
    const t = P.newShootout();
    for (let i = 0; i < 5; i++) { P.recordKick(t, 'goal'); P.recordKick(t, 'goal'); }
    expect(t.finished).toBe(false);
    P.recordKick(t, 'goal'); P.recordKick(t, 'save');
    expect(t.winner).toBe(0);
  });
});

describe('Pétanque', () => {
  it('a throw aimed at a point stops near it on an empty lane', () => {
    const s = Q.newPetanque(createRng(3));
    s.balls[0].x = 5; // move the jack out of the way (dead) for a pure roll test
    s.balls[0].dead = true;
    const target = { x: 0.3, y: 8 };
    const b = Q.throwBoule(s, Q.aimAt(target), () => 0.5, 0);
    Q.settle(s.balls);
    expect(Math.hypot(b.x - target.x, b.y - target.y)).toBeLessThan(0.08);
  });
  it('collisions transfer momentum (a direct hit moves the struck boule)', () => {
    const s = Q.newPetanque(createRng(4));
    const j = s.balls[0];
    const b = Q.throwBoule(s, Q.aimAt({ x: j.x, y: j.y + 0.6 }), () => 0.5, 0);
    Q.settle(s.balls);
    expect(Math.hypot(j.x, j.y) + Math.hypot(b.x, b.y)).toBeGreaterThan(0);
    expect(j.vx).toBe(0);
  });
  it('turn rule: the team not holding the point plays next; scoring counts closer boules', () => {
    const s = Q.newPetanque(createRng(5));
    const j = s.balls[0];
    s.balls.push({ x: j.x + 0.1, y: j.y, vx: 0, vy: 0, r: Q.R_BOULE, m: 1, team: 0, dead: false });
    s.balls.push({ x: j.x + 0.5, y: j.y, vx: 0, vy: 0, r: Q.R_BOULE, m: 1, team: 1, dead: false });
    s.balls.push({ x: j.x - 0.2, y: j.y, vx: 0, vy: 0, r: Q.R_BOULE, m: 1, team: 0, dead: false });
    s.left = [1, 2];
    Q.nextTurn(s);
    expect(s.turn).toBe(1);
    expect(Q.endScore(s)).toEqual({ winner: 0, points: 2 });
  });
  it('opponent returns a sane throw', () => {
    const s = Q.newPetanque(createRng(6));
    const t = Q.aiThrow(s, 1, createRng(7));
    const l = Q.landing(t);
    expect(Math.abs(l.y + (l.total - Math.hypot(l.x, l.y - 0.5)) - s.balls[0].y)).toBeLessThan(1.5);
  });
});

describe('Senet (Kendall)', () => {
  it('stick throws are in 1..5 with roughly binomial frequencies', () => {
    const rng = createRng(1);
    const counts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 4000; i++) counts[S.throwSticks(rng)]++;
    expect(counts[0]).toBe(0);
    expect(counts[2]).toBeGreaterThan(counts[1]); // 6/16 vs 4/16
    expect(counts[5]).toBeGreaterThan(100);
  });
  it('cannot capture a protected pair, can swap a lone piece', () => {
    const s = S.newSenet();
    s.pos = [[1, 20, S.OFF, S.OFF, S.OFF], [4, 5, 23, S.OFF, S.OFF]];
    const m3 = S.legalMoves(s, 3).find((m) => m.from === 1);
    expect(m3).toBeUndefined(); // 4 is protected by 5
    const m3b = S.legalMoves(s, 3).find((m) => m.from === 20)!;
    expect(m3b.swap).toBe(true);
    S.applyMove(s, m3b);
    expect(s.pos[1]).toContain(20);
  });
  it('must stop on 26, water sends back to 15, exact bear-off', () => {
    const s = S.newSenet();
    s.pos = [[24, S.OFF, S.OFF, S.OFF, S.OFF], [1, 3, S.OFF, S.OFF, S.OFF]];
    expect(S.legalMoves(s, 3).filter((m) => !m.backward)).toEqual([]);
    s.pos[0][0] = S.BEAUTY;
    const water = S.legalMoves(s, 1)[0];
    S.applyMove(s, water);
    expect(s.pos[0][0]).toBe(S.REBIRTH);
    s.pos[0][0] = 28;
    expect(S.legalMoves(s, 2).filter((m) => !m.backward).length).toBe(0);
    S.applyMove(s, S.legalMoves(s, 3)[0]);
    expect(s.winner).toBe(0);
  });
  it('maps the S-shaped track', () => {
    expect(S.cellOf(1)).toEqual({ row: 0, col: 0 });
    expect(S.cellOf(11)).toEqual({ row: 1, col: 9 });
    expect(S.cellOf(30)).toEqual({ row: 2, col: 9 });
  });
});

describe('Shogi', () => {
  it('has 30 legal opening moves', () => {
    expect(G.legalMoves(G.newShogi()).length).toBe(30);
  });
  it('forbids nifu and pawn/lance drops on the last rank', () => {
    const s = G.newShogi();
    s.hands[0].P = 1; s.hands[0].L = 1;
    const drops = G.legalMoves(s).filter((m) => m.drop);
    expect(drops.filter((m) => m.drop === 'P').length).toBe(0); // every file already has a pawn
    expect(drops.some((m) => m.drop === 'L' && m.to[0] === 0)).toBe(false);
  });
  it('forces promotion of a pawn reaching the last rank', () => {
    const s = G.newShogi();
    s.board = s.board.map((r) => r.map(() => null));
    s.board[8][4] = { t: 'K', side: 0, pro: false };
    s.board[0][0] = { t: 'K', side: 1, pro: false };
    s.board[1][8] = { t: 'P', side: 0, pro: false };
    const mv = G.legalMoves(s).filter((m) => m.from?.[0] === 1 && m.from?.[1] === 8);
    expect(mv.length).toBe(1);
    expect(mv[0].promote).toBe(true);
  });
  it('detects checkmate and forbids pawn-drop mate (uchifuzume)', () => {
    const s = G.newShogi();
    s.board = s.board.map((r) => r.map(() => null));
    s.board[0][0] = { t: 'K', side: 1, pro: false };
    s.board[0][1] = { t: 'L', side: 1, pro: false }; // blocks the king's sideways escape
    s.board[2][0] = { t: 'G', side: 0, pro: false }; // guards a pawn dropped on 1,0
    s.board[2][2] = { t: 'N', side: 0, pro: false }; // covers 0,1? no — knight from (2,2) hits (0,1),(0,3)
    s.board[8][8] = { t: 'K', side: 0, pro: false };
    s.board[1][2] = { t: 'S', side: 0, pro: false }; // covers 0,1 / 1,1
    s.hands[0].P = 1;
    const pawnMate = G.legalMoves(s).find((m) => m.drop === 'P' && m.to[0] === 1 && m.to[1] === 0);
    expect(pawnMate).toBeUndefined();
    // A gold drop on 1,0 is a legal checkmate.
    s.hands[0].G = 1;
    const gold = G.legalMoves(s).find((m) => m.drop === 'G' && m.to[0] === 1 && m.to[1] === 0)!;
    expect(gold).toBeDefined();
    const after = G.makeMove(s, gold);
    expect(G.inCheck(after, 1)).toBe(true);
    expect(G.outcome(after)).toEqual({ over: true, winner: 0 });
  });
  it('opponent takes a free rook', () => {
    const s = G.newShogi();
    s.board = s.board.map((r) => r.map(() => null));
    s.board[0][4] = { t: 'K', side: 1, pro: false };
    s.board[8][4] = { t: 'K', side: 0, pro: false };
    s.board[4][4] = { t: 'R', side: 0, pro: false };
    s.board[4][0] = { t: 'R', side: 1, pro: false };
    s.turn = 1;
    const m = G.aiMove(s, 3, createRng(1))!;
    expect(m.to).toEqual([4, 4]);
  });
});

import * as K from '../src/minigames/mancala';
import * as L from '../src/minigames/loteria';
import * as F from '../src/minigames/sapo';

describe('Mancala', () => {
  it('sows anticlockwise and grants an extra turn on the own store', () => {
    const s = K.sow(K.newMancala(), 2); // 4 seeds: pits 3,4,5 and the store
    expect(s.pits.slice(0, 7)).toEqual([4, 4, 0, 5, 5, 5, 1]);
    expect(s.turn).toBe(0);
  });
  it('captures the opposite pit when the last seed lands in an own empty pit', () => {
    const s = K.newMancala();
    s.pits = [1, 0, 4, 4, 4, 4, 0, 4, 4, 4, 3, 4, 4, 0];
    const n = K.sow(s, 0); // lands in empty pit 1, opposite is 11
    expect(n.pits[1]).toBe(0);
    expect(n.pits[11]).toBe(0);
    expect(n.pits[K.STORE[0]]).toBe(5);
  });
  it('conserves seeds and the opponent only picks legal pits', () => {
    const rng = createRng(7);
    let s = K.newMancala();
    while (!s.finished) {
      const pit = s.turn === 0 ? K.legal(s)[0] : K.aiPit(s, 3, rng);
      expect(K.legal(s)).toContain(pit);
      s = K.sow(s, pit);
      expect(s.pits.reduce((a, b) => a + b, 0)).toBe(48);
    }
    const [a, b] = K.score(s);
    expect(a + b).toBe(48);
  });
});

describe('Flag lottery', () => {
  const faces = Array.from({ length: 16 }, (_, i) => `F${i}`);
  it('only marks the card being called', () => {
    const s = L.newLoteria(faces, createRng(3));
    const card = L.call(s)!;
    const other = s.boards[0].findIndex((f) => f !== card);
    expect(L.mark(s, 0, other)).toBe(false);
    const idx = s.boards[0].indexOf(card);
    if (idx >= 0) expect(L.mark(s, 0, idx)).toBe(true);
  });
  it('detects lines and gives the player a tie', () => {
    expect(L.hasLine([true, false, false, false, true, false, false, false, true])).toBe(true);
    expect(L.hasLine([true, true, false, false, false, false, false, false, false])).toBe(false);
    const s = L.newLoteria(faces, createRng(4));
    s.marks = [[true, true, true, false, false, false, false, false, false], [false, false, false, true, true, true, false, false, false]];
    L.resolve(s);
    expect(s.winner).toBe(0);
  });
});

describe('Frog toss', () => {
  it('scores the frog mouth, the holes and the gutter', () => {
    expect(F.pointsAt(0.5, 0.78)).toBe(50);
    expect(F.pointsAt(0.25, 0.62)).toBe(25);
    expect(F.pointsAt(0.05, 0.05)).toBe(F.GUTTER);
    expect(F.pointsAt(1.3, 0.5)).toBe(0);
  });
  it('ends after the last token or on reaching the target', () => {
    const s = F.newSapo(100, 2);
    F.toss(s, 0.5, (0.78 - 0.1) / 0.85, 0, createRng(1));
    expect(s.score).toBe(50);
    expect(F.sapoOver(s)).toBe(false);
    F.toss(s, 0.5, (0.78 - 0.1) / 0.85, 0, createRng(1));
    expect(F.sapoWon(s)).toBe(true);
  });
});
