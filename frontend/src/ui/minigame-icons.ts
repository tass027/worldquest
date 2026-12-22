/** Original SVG glyphs for each mini-game, shown on map pins (spec §4.1 "pins show the mini-game"). */
import type { MiniGameId } from '../data/countries';

const S = (body: string) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

export const MINIGAME_ICON: Record<MiniGameId, string> = {
  chkoba: S('<rect x="4" y="5" width="10" height="14" rx="1.5" transform="rotate(-10 9 12)"/><rect x="10" y="5" width="10" height="14" rx="1.5" transform="rotate(8 15 12)"/><circle cx="15" cy="12" r="2" fill="currentColor"/>'),
  scopa: S('<rect x="5" y="4" width="11" height="15" rx="1.5"/><path d="M8 4v15M13 10l3-2"/><rect x="9" y="7" width="11" height="14" rx="1.5" fill="#0e1116"/><path d="M14.5 11v6M12 14h5"/>'),
  petanque: S('<circle cx="9" cy="14" r="5"/><path d="M5 12.5c2.5 1 5.5 1 8 0M5.5 16c2.5 1 5 1 7 0"/><circle cx="18" cy="9" r="1.8" fill="currentColor"/>'),
  dominoes: S('<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M7 12h10"/><circle cx="10" cy="6" r=".9" fill="currentColor"/><circle cx="14" cy="9" r=".9" fill="currentColor"/><circle cx="12" cy="16.5" r=".9" fill="currentColor"/>'),
  senet: S('<rect x="2.5" y="7" width="19" height="10" rx="1"/><path d="M6.3 7v10M10.1 7v10M13.9 7v10M17.7 7v10"/><path d="M4.4 11.2l1-1.8 1 1.8z" fill="currentColor"/><circle cx="16" cy="12" r="1" fill="currentColor"/>'),
  shogi: S('<path d="M12 3l5 3 1.5 14h-13L7 6z"/><path d="M10 11h4M12 9v6"/>'),
  blocks: S('<rect x="4" y="13" width="5" height="5"/><rect x="9" y="13" width="5" height="5"/><rect x="9" y="8" width="5" height="5"/><rect x="14" y="8" width="5" height="5"/>'),
  penalty: S('<circle cx="12" cy="12" r="8"/><path d="M12 8l3.5 2.5-1.3 4h-4.4l-1.3-4zM12 8V4M15.5 10.5l3.5-1.5M14.2 14.5l2.3 3M9.8 14.5l-2.3 3M8.5 10.5L5 9"/>'),
  memory: S('<rect x="3" y="4" width="8" height="7" rx="1"/><rect x="13" y="4" width="8" height="7" rx="1"/><rect x="3" y="13" width="8" height="7" rx="1"/><rect x="13" y="13" width="8" height="7" rx="1" fill="currentColor"/><path d="M6 7.5h2"/>'),
  mancala: S('<rect x="2.5" y="7" width="19" height="10" rx="5"/><circle cx="8" cy="10" r="1.3"/><circle cx="12" cy="10" r="1.3"/><circle cx="16" cy="10" r="1.3"/><circle cx="8" cy="14" r="1.3"/><circle cx="12" cy="14" r="1.3"/><circle cx="16" cy="14" r="1.3"/>'),
  loteria: S('<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M4 9h16M4 15h16M9.3 3v18M14.7 3v18"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>'),
  sapo: S('<path d="M3 20l3-9h12l3 9z"/><ellipse cx="12" cy="9" rx="4" ry="3"/><circle cx="10" cy="6.5" r="1"/><circle cx="14" cy="6.5" r="1"/>'),
};
