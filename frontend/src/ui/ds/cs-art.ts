/**
 * Gold emblems for the three challenge cards of the country screen: battle (crossed sabres), quiz
 * (open book with a question mark) and one emblem per traditional game. Original vector drawings in
 * the design system's antique-gold palette.
 */
import type { MiniGameId } from '../../data/countries';
import { nextId } from './ornaments';

const defs = (g: string) => `<defs>
<linearGradient id="${g}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff6d6"/><stop offset=".35" stop-color="#e9c46f"/><stop offset=".7" stop-color="#b8862f"/><stop offset="1" stop-color="#6e4a14"/></linearGradient>
<linearGradient id="${g}s" x1="0" x2="1"><stop offset="0" stop-color="#8e9aa8"/><stop offset=".5" stop-color="#f4f7fb"/><stop offset="1" stop-color="#7a8696"/></linearGradient>
<radialGradient id="${g}g" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="rgba(255,200,110,.55)"/><stop offset="1" stop-color="rgba(255,200,110,0)"/></radialGradient></defs>`;

const ART: Record<string, (g: string) => string> = {
  battle: (g) => `<circle cx="60" cy="60" r="52" fill="url(#${g}g)"/>
    <g transform="rotate(-40 60 60)"><path d="M57 10h6l2 70h-10z" fill="url(#${g}s)" stroke="#3b4350" stroke-width="1"/><rect x="44" y="80" width="32" height="6" rx="3" fill="url(#${g})"/><rect x="56" y="86" width="8" height="18" rx="2" fill="#5a3a1a"/><circle cx="60" cy="108" r="5" fill="url(#${g})"/></g>
    <g transform="rotate(40 60 60)"><path d="M57 10h6l2 70h-10z" fill="url(#${g}s)" stroke="#3b4350" stroke-width="1"/><rect x="44" y="80" width="32" height="6" rx="3" fill="url(#${g})"/><rect x="56" y="86" width="8" height="18" rx="2" fill="#5a3a1a"/><circle cx="60" cy="108" r="5" fill="url(#${g})"/></g>`,
  quiz: (g) => `<circle cx="60" cy="60" r="52" fill="url(#${g}g)"/>
    <path d="M14 40q23-10 46 4q23-14 46-4v52q-23-10-46 4q-23-14-46-4z" fill="#5a2a1c" stroke="url(#${g})" stroke-width="3"/>
    <path d="M20 42q20-8 38 4v44q-18-10-38-4zM62 46q18-12 38-4v44q-20-6-38 4z" fill="#f3e6c6"/>
    <text x="60" y="78" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="52" fill="url(#${g})" stroke="#6e4a14" stroke-width="1.5">?</text>`,
  cards: (g) => `<circle cx="60" cy="60" r="52" fill="url(#${g}g)"/>
    ${[-24, -8, 8, 24].map((a, i) => `<g transform="rotate(${a} 60 100)"><rect x="42" y="22" width="36" height="56" rx="4" fill="#fbf4e2" stroke="url(#${g})" stroke-width="2.5"/><circle cx="60" cy="50" r="${7 + i}" fill="${['#b8332b', '#c39a45', '#2f5d9a', '#3c7a3a'][i]}"/></g>`).join('')}`,
  petanque: (g) => `<circle cx="60" cy="60" r="52" fill="url(#${g}g)"/>
    <circle cx="40" cy="70" r="20" fill="url(#${g}s)" stroke="#3b4350"/><circle cx="76" cy="62" r="22" fill="url(#${g}s)" stroke="#3b4350"/><circle cx="60" cy="40" r="17" fill="url(#${g}s)" stroke="#3b4350"/>
    <circle cx="90" cy="92" r="6" fill="#c0392b"/><path d="M28 64q12-6 24 0M64 56q12-6 24 0M50 36q10-5 20 0" stroke="#5d6672" stroke-width="1.5" fill="none"/>`,
  dominoes: (g) => `<circle cx="60" cy="60" r="52" fill="url(#${g}g)"/>
    <g transform="rotate(-14 60 60)"><rect x="34" y="18" width="34" height="68" rx="5" fill="#fbf6ea" stroke="url(#${g})" stroke-width="3"/><path d="M36 52h30" stroke="#6e4a14" stroke-width="2"/>${[[44, 28], [58, 42], [51, 35], [44, 62], [58, 62], [44, 76], [58, 76]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.6" fill="#1b1b1b"/>`).join('')}</g>
    <g transform="rotate(18 60 60)"><rect x="60" y="34" width="30" height="60" rx="5" fill="#fbf6ea" stroke="url(#${g})" stroke-width="3"/><path d="M62 64h26" stroke="#6e4a14" stroke-width="2"/><circle cx="75" cy="49" r="3.4" fill="#1b1b1b"/><circle cx="68" cy="73" r="3.4" fill="#1b1b1b"/><circle cx="82" cy="85" r="3.4" fill="#1b1b1b"/></g>`,
  shogi: (g) => `<circle cx="60" cy="60" r="52" fill="url(#${g}g)"/>
    <path d="M60 14l26 14 8 72H26l8-72z" fill="#e8c88e" stroke="url(#${g})" stroke-width="3"/>
    <text x="60" y="78" text-anchor="middle" font-family="'Noto Serif JP','Yu Mincho',serif" font-weight="700" font-size="40" fill="#2a1a10">王</text>`,
  penalty: (g) => `<circle cx="60" cy="60" r="52" fill="url(#${g}g)"/>
    <path d="M14 40h92v50" fill="none" stroke="#f4f4f4" stroke-width="4"/><path d="M14 40v50" stroke="#f4f4f4" stroke-width="4"/>
    <path d="M18 44h84v44H18z" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1" stroke-dasharray="3 3"/>
    <circle cx="60" cy="88" r="16" fill="#fafafa" stroke="#333"/><path d="M60 78l8 6-3 9h-10l-3-9z" fill="#222"/>`,
  senet: (g) => `<circle cx="60" cy="60" r="52" fill="url(#${g}g)"/>
    <rect x="12" y="36" width="96" height="48" rx="4" fill="#d9b67a" stroke="url(#${g})" stroke-width="3"/>
    ${Array.from({ length: 10 }, (_, i) => `<path d="M${12 + i * 9.6} 36v48" stroke="#8a6424" stroke-width="1"/>`).join('')}<path d="M12 52h96M12 68h96" stroke="#8a6424"/>
    <path d="M30 46l5-8 5 8zM70 62l5-8 5 8z" fill="#1f2a44"/><circle cx="55" cy="76" r="4" fill="#f3efe4"/>`,
  blocks: (g) => `<circle cx="60" cy="60" r="52" fill="url(#${g}g)"/>
    ${[[30, 60, '#c0392b'], [50, 60, '#c0392b'], [70, 60, '#c0392b'], [50, 40, '#c0392b'], [50, 80, '#2f6fd0'], [70, 80, '#2f6fd0'], [90, 80, '#2f6fd0'], [30, 80, '#e9c46f']].map(([x, y, c]) => `<rect x="${x}" y="${y}" width="19" height="19" rx="3" fill="${c}" stroke="url(#${g})" stroke-width="2"/>`).join('')}`,
  memory: (g) => `<circle cx="60" cy="60" r="52" fill="url(#${g}g)"/>
    <rect x="20" y="28" width="36" height="52" rx="5" fill="#7a1f24" stroke="url(#${g})" stroke-width="3"/><path d="M38 42l8 12-8 12-8-12z" fill="url(#${g})"/>
    <rect x="64" y="38" width="36" height="52" rx="5" fill="#fbf4e2" stroke="url(#${g})" stroke-width="3"/><path d="M82 52l8 12-8 12-8-12z" fill="#c0392b"/>`,
  mancala: (g) => `<circle cx="60" cy="60" r="52" fill="url(#${g}g)"/>
    <rect x="12" y="38" width="96" height="44" rx="20" fill="#7a4a22" stroke="url(#${g})" stroke-width="3"/>
    ${[32, 50, 68, 86].flatMap((x) => [50, 70].map((y) => `<circle cx="${x}" cy="${y}" r="7" fill="#2a160a"/><circle cx="${x}" cy="${y}" r="2.4" fill="#e9c46f"/>`)).join('')}
    <ellipse cx="19" cy="60" rx="5" ry="14" fill="#2a160a"/><ellipse cx="101" cy="60" rx="5" ry="14" fill="#2a160a"/>`,
  loteria: (g) => `<circle cx="60" cy="60" r="52" fill="url(#${g}g)"/>
    <rect x="24" y="22" width="72" height="76" rx="6" fill="#f5ecd6" stroke="url(#${g})" stroke-width="3"/>
    ${[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => `<rect x="${30 + c * 21}" y="${28 + r * 22}" width="18" height="18" rx="2" fill="${['#2f6fd0', '#c0392b', '#2e8b57'][(r + c) % 3]}"/>`)).join('')}
    <circle cx="51" cy="59" r="7" fill="none" stroke="#7a1f24" stroke-width="3"/>`,
  sapo: (g) => `<circle cx="60" cy="60" r="52" fill="url(#${g}g)"/>
    <path d="M14 92l14-46h64l14 46z" fill="#a5652f" stroke="url(#${g})" stroke-width="3"/>
    <ellipse cx="60" cy="52" rx="16" ry="12" fill="#3f6b2a"/><circle cx="52" cy="42" r="4" fill="#e9c46f"/><circle cx="68" cy="42" r="4" fill="#e9c46f"/>
    <ellipse cx="60" cy="56" rx="6" ry="3.5" fill="#140a04"/><ellipse cx="38" cy="74" rx="6" ry="3" fill="#140a04"/><ellipse cx="82" cy="74" rx="6" ry="3" fill="#140a04"/>`,
};

const GAME_ART: Record<MiniGameId, string> = {
  chkoba: 'cards', scopa: 'cards', petanque: 'petanque', dominoes: 'dominoes', shogi: 'shogi', penalty: 'penalty', senet: 'senet', blocks: 'blocks', memory: 'memory',
  mancala: 'mancala', loteria: 'loteria', sapo: 'sapo',
};

/** Emblem markup for a challenge: 'battle', 'quiz' or a mini-game id. */
export function challengeArt(kind: 'battle' | 'quiz' | MiniGameId): string {
  const key = kind === 'battle' || kind === 'quiz' ? kind : GAME_ART[kind];
  const g = nextId('cs');
  return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${defs(g)}${ART[key](g)}</svg>`;
}
