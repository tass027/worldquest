/**
 * Original card designs for the 40-card Latin deck (no reproduction of any commercial pattern):
 * engraved-style suit glyphs, ivory stock, gold frame, face cards marked by a crowned/robed/horse glyph.
 */
import type { Card, Suit } from './cards';

const SUIT_GLYPH: Record<Suit, string> = {
  coins: '<circle cx="0" cy="0" r="9" fill="#d6aa3a" stroke="#7a5a14" stroke-width="1.6"/><circle cx="0" cy="0" r="5" fill="none" stroke="#7a5a14" stroke-width="1.2"/><circle cx="0" cy="0" r="1.6" fill="#7a5a14"/>',
  cups: '<path d="M-8 -8h16c0 7-3 11-8 11s-8-4-8-11z" fill="#b03a3a" stroke="#5a1616" stroke-width="1.3"/><path d="M-1.5 3h3v4h4v2.5h-11V7h4z" fill="#b03a3a" stroke="#5a1616" stroke-width="1.1"/>',
  swords: '<path d="M0 -11l2.2 3v13h-4.4V-8z" fill="#3e7cb1" stroke="#16324a" stroke-width="1.1"/><path d="M-6 5h12v2.2H-6z" fill="#7a5a14"/><path d="M-1.3 7.2h2.6V11h-2.6z" fill="#5a3a1a"/>',
  clubs: '<path d="M-2.5 -10c3-1 6 0 6 3l-1.5 16h-3.5L-3 -6c0-2 0-3 .5-4z" fill="#5c7a3a" stroke="#2a3a1a" stroke-width="1.2"/><circle cx="2" cy="-4" r="1.3" fill="#2a3a1a"/><circle cx="0" cy="2" r="1.3" fill="#2a3a1a"/>',
};

const FACE_MARK: Record<number, string> = {
  8: '<path d="M-8 6h16l-2-10-4 5-2-8-2 8-4-5z" fill="#c9a24a" stroke="#5a4210" stroke-width="1"/>',
  9: '<path d="M-6 8c1-6 2-10 6-14 4 4 5 8 6 14z" fill="#3e7cb1" stroke="#16324a" stroke-width="1"/><circle cx="0" cy="-9" r="3" fill="#e6c77a"/>',
  10: '<path d="M-8 -6h10l4-4 2 4-2 2 2 12h-3l-2-8h-7l-2 8h-3z" fill="#c9a24a" stroke="#5a4210" stroke-width="1"/><path d="M-6 -12l4 0 0 -4 4 4h3" fill="none" stroke="#5a4210" stroke-width="1.3"/>',
};

const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[0, -14], [0, 14]], 3: [[0, -16], [0, 0], [0, 16]], 4: [[-9, -12], [9, -12], [-9, 12], [9, 12]],
  5: [[-9, -14], [9, -14], [0, 0], [-9, 14], [9, 14]], 6: [[-9, -16], [9, -16], [-9, 0], [9, 0], [-9, 16], [9, 16]],
  7: [[-9, -18], [9, -18], [0, -8], [-9, 4], [9, 4], [-9, 18], [9, 18]],
};

export function cardSvg(c: Card): string {
  const label = c.rank <= 7 ? String(c.rank) : ['', '', '', '', '', '', '', '', 'J', 'Q', 'K'][c.rank];
  const body = c.rank <= 7
    ? PIPS[c.rank].map(([x, y]) => `<g transform="translate(${x} ${y}) scale(${c.rank === 1 ? 1.8 : 0.85})">${SUIT_GLYPH[c.suit]}</g>`).join('')
    : `<g transform="scale(1.6)">${FACE_MARK[c.rank]}</g><g transform="translate(0 24) scale(.7)">${SUIT_GLYPH[c.suit]}</g>`;
  return `<svg viewBox="-30 -45 60 90" class="card-svg" aria-hidden="true">
    <rect x="-29" y="-44" width="58" height="88" rx="5" fill="#f3ead6" stroke="#c9a24a" stroke-width="1.5"/>
    <rect x="-25" y="-40" width="50" height="80" rx="3" fill="none" stroke="#c9a24a" stroke-opacity=".5" stroke-width=".8"/>
    <text x="-22" y="-30" font-family="Rajdhani, sans-serif" font-weight="700" font-size="11" fill="#2a3441">${label}</text>
    <text x="22" y="38" font-family="Rajdhani, sans-serif" font-weight="700" font-size="11" fill="#2a3441" text-anchor="end" transform="rotate(180 22 34.5)">${label}</text>
    ${body}</svg>`;
}

export const CARD_BACK = `<svg viewBox="-30 -45 60 90" class="card-svg" aria-hidden="true">
  <rect x="-29" y="-44" width="58" height="88" rx="5" fill="#2a3441" stroke="#c9a24a" stroke-width="1.5"/>
  <g stroke="#c9a24a" stroke-opacity=".45" fill="none">${Array.from({ length: 9 }, (_, i) => `<path d="M-25 ${-40 + i * 10}l50 40M25 ${-40 + i * 10}l-50 40"/>`).join('')}</g>
  <circle r="10" fill="#0e1116" stroke="#e6c77a" stroke-width="1.5"/><path d="M-6 0h12M0 -6c-3 3-3 9 0 12M0 -6c3 3 3 9 0 12" stroke="#e6c77a" fill="none"/></svg>`;
