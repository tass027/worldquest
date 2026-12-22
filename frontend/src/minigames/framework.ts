/**
 * Mini-game framework (spec §4.5): every mini-game is a pop-up module with the same contract, so the
 * host screen handles titles, practice mode, difficulty and reporting the result to the campaign flow.
 * Difficulty follows the country level (1..3). Implementations are lazy-loaded.
 */
import type { MiniGameId } from '../data/countries';

export interface MiniGameContext {
  root: HTMLElement;
  difficulty: 1 | 2 | 3;
  practice: boolean;
  /**
   * Advisor's help, offered after repeated losses so no player stays blocked: a much weaker opponent
   * or an easier target, plus per-game extras (card games: +2 points and move tips).
   */
  assist?: boolean;
  /** Country accent colour for theming. */
  accent: string;
  /** Updates the host status line (score, lines, round…). */
  status: (text: string) => void;
  end: (won: boolean, score?: number) => void;
  /**
   * Optional: the result is known but the game still shows its own summary (card games' score table).
   * The host records the outcome right away, so leaving or reloading at that point changes nothing.
   */
  decided?: (won: boolean) => void;
}

export interface MiniGame {
  start(ctx: MiniGameContext): () => void;
}

export const MINIGAMES: Record<MiniGameId, () => Promise<{ default: MiniGame }>> = {
  chkoba: () => import('./card-game-view').then((m) => ({ default: m.cardGame('chkoba') })),
  scopa: () => import('./card-game-view').then((m) => ({ default: m.cardGame('scopa') })),
  blocks: () => import('./blocks-view'),
  petanque: () => import('./petanque-view'),
  shogi: () => import('./shogi-view'),
  senet: () => import('./senet-view'),
  dominoes: () => import('./dominoes-view'),
  penalty: () => import('./penalty-view'),
  memory: () => import('./memory-view'),
  mancala: () => import('./mancala-view'),
  loteria: () => import('./loteria-view'),
  sapo: () => import('./sapo-view'),
};
