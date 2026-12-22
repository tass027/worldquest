/**
 * Original vector ornaments for the premium UI: gold filigree corners, heraldic eagles, shields, laurels
 * and the icon set (weapons, abilities, formations, resources). All drawn here from simple paths so the
 * UI looks finished before painted art exists, and stays crisp at any size. Markup is code-generated
 * (never user text), so it is safe to inject with `svg()`.
 */

/** Shared gold gradient defs; `id` must be unique per SVG to avoid cross-document collisions. */
let uid = 0;
export const nextId = (p: string) => `${p}${++uid}`;

export function goldDefs(id: string, dir: 'v' | 'd' = 'v'): string {
  const [x2, y2] = dir === 'v' ? ['0', '1'] : ['1', '1'];
  return `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">
    <stop offset="0" stop-color="#fff3c4"/><stop offset=".28" stop-color="#e9c46f"/>
    <stop offset=".55" stop-color="#b8862f"/><stop offset=".8" stop-color="#e2b95e"/><stop offset="1" stop-color="#7a5418"/></linearGradient>`;
}

/** Filigree corner (top-left orientation; CSS mirrors it for the other corners). */
export function cornerSvg(): string {
  const g = nextId('gc');
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><defs>${goldDefs(g, 'd')}</defs>
  <g fill="none" stroke="url(#${g})" stroke-linecap="round">
    <path d="M3 45V15C3 8 8 3 15 3h30" stroke-width="2.6"/>
    <path d="M9 41V18c0-5 4-9 9-9h23" stroke-width="1.2" opacity=".8"/>
    <path d="M15 30c0-9 6-15 15-15" stroke-width="1.6"/>
    <path d="M15 30c-4 0-6-3-4.5-5.5S16 23 16 26" stroke-width="1.4"/>
    <path d="M30 15c0-4-3-6-5.5-4.5S23 16 26 16" stroke-width="1.4"/>
  </g>
  <path d="M3 3l5 2-3 3z" fill="url(#${g})"/>
  <path d="M18 18l4-6 4 6-4 6z" fill="url(#${g})" transform="rotate(-45 22 18)" opacity=".95"/></svg>`;
}

/** Small diamond-and-scroll divider used under plaque titles. */
export function dividerSvg(): string {
  const g = nextId('gd');
  return `<svg viewBox="0 0 160 12" aria-hidden="true"><defs>${goldDefs(g)}</defs>
  <path d="M4 6h62M94 6h62" stroke="url(#${g})" stroke-width="1.3"/>
  <path d="M80 0l6 6-6 6-6-6z" fill="url(#${g})"/>
  <path d="M66 6c4-4 6-4 8 0M94 6c-4 4-6 4-8 0" fill="none" stroke="url(#${g})" stroke-width="1.2"/></svg>`;
}

/** Heraldic eagle (original drawing) as a <g> in a -50..50 × -40..44 box. Half is drawn once and mirrored. */
export function eagleGroup(fill: string, opts: { crown?: boolean; stroke?: string } = {}): string {
  const stroke = opts.stroke ?? 'rgba(0,0,0,.45)';
  const half = `
    <path d="M3 -6C12 -16 24 -24 42 -30l-4 8 9-2-7 8 9 0-8 7 7 2-10 5c-9 5-20 7-34 4z"/>
    <path d="M4 14c8 2 15 0 21-5l-3 8 6-1-5 6c-6 3-12 4-19 2z"/>`;
  const crown = opts.crown
    ? `<path d="M-7 -29l3 5 4-7 4 7 3-5 -1 8h-12z" fill="${fill}" stroke="${stroke}" stroke-width=".8"/>`
    : '';
  return `<g fill="${fill}" stroke="${stroke}" stroke-width=".8" stroke-linejoin="round">
    <g>${half}</g><g transform="scale(-1 1)">${half}</g>
    <ellipse cx="0" cy="4" rx="8" ry="15"/>
    <circle cx="0" cy="-14" r="6"/>
    <path d="M4 -15l7 2-6 3z"/>
    <path d="M-7 18l-6 14 6-4 1 8 6-6 6 6 1-8 6 4-6-14z"/>
    <path d="M-5 16l-5 6M5 16l5 6" fill="none" stroke-width="2"/>
    ${crown}</g>
    <circle cx="2" cy="-15" r="1.1" fill="#111"/>`;
}

export function eagleSvg(fill: string, opts: { crown?: boolean; stroke?: string } = {}): string {
  return `<svg viewBox="-50 -40 100 84" aria-hidden="true">${eagleGroup(fill, opts)}</svg>`;
}

/** Heater shield with an eagle: `side` picks the empire colours. */
export function shieldSvg(side: 'player' | 'enemy'): string {
  const g = nextId('gs');
  const f = nextId('fs');
  const [c1, c2] = side === 'player' ? ['#3f7fe0', '#10306e'] : ['#d6363d', '#5a0c12'];
  const eagleFill = side === 'player' ? `url(#${g})` : '#151515';
  return `<svg viewBox="0 0 100 116" aria-hidden="true"><defs>${goldDefs(g, 'd')}
    <linearGradient id="${f}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
    <path d="M50 3L94 14v38c0 30-20 51-44 61C26 103 6 82 6 52V14z" fill="url(#${f})" stroke="url(#${g})" stroke-width="5"/>
    <path d="M50 12L86 21v31c0 25-16 43-36 52C30 95 14 77 14 52V21z" fill="none" stroke="rgba(255,240,200,.25)" stroke-width="1.5"/>
    <g transform="translate(50 56) scale(.72)">${eagleGroup(eagleFill, { crown: side === 'player', stroke: side === 'player' ? 'rgba(60,35,5,.6)' : 'rgba(255,90,90,.35)' })}</g></svg>`;
}

/** Laurel wreath around a globe — the Commander emblem and logo mark. */
export function laurelGlobeSvg(): string {
  const g = nextId('gl');
  const o = nextId('go');
  const leaves = Array.from({ length: 8 }, (_, i) => {
    const a = 200 + i * 17;
    const r = 40;
    const x = 50 + r * Math.cos((a * Math.PI) / 180);
    const y = 50 + r * Math.sin((a * Math.PI) / 180) * -1;
    return `<ellipse cx="${x.toFixed(1)}" cy="${(100 - y).toFixed(1)}" rx="7" ry="3" transform="rotate(${(a - 90 + 180).toFixed(0)} ${x.toFixed(1)} ${(100 - y).toFixed(1)})"/>`;
  }).join('');
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs>${goldDefs(g, 'd')}
    <radialGradient id="${o}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#7cc3ff"/><stop offset=".6" stop-color="#1f5fae"/><stop offset="1" stop-color="#0b2550"/></radialGradient></defs>
    <circle cx="50" cy="48" r="26" fill="url(#${o})" stroke="url(#${g})" stroke-width="3"/>
    <path d="M36 36c6-4 10 0 14-2s6 4 3 8-8 2-10 6-6 2-7-2 0-6 0-10zM56 52c4-2 8 2 10 6s-2 10-6 10-4-6-4-10z" fill="#d8b25a" opacity=".9"/>
    <g fill="url(#${g})">${leaves}<g transform="translate(100 0) scale(-1 1)">${leaves}</g></g>
    <path d="M42 86q8-6 16 0" stroke="url(#${g})" stroke-width="3" fill="none"/></svg>`;
}

/** Compass-rose globe used for the WorldQuest logo mark. */
export function logoMarkSvg(): string {
  const g = nextId('gm');
  const o = nextId('om');
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs>${goldDefs(g, 'd')}
    <radialGradient id="${o}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#8fd0ff"/><stop offset=".55" stop-color="#2463b8"/><stop offset="1" stop-color="#0a2148"/></radialGradient></defs>
    <path d="M50 2l6 30 30-6-24 20 24 20-30-6-6 30-6-30-30 6 24-20L14 26l30 6z" fill="url(#${g})"/>
    <circle cx="50" cy="46" r="24" fill="url(#${o})" stroke="url(#${g})" stroke-width="4"/>
    <path d="M36 34c6-4 10 0 14-2s6 4 3 8-8 2-10 6-6 2-7-2 0-6 0-10zM55 50c4-2 8 2 9 6s-2 9-6 9-3-6-3-10z" fill="#e2bd62"/>
    <ellipse cx="44" cy="36" rx="10" ry="5" fill="#fff" opacity=".18"/></svg>`;
}

/** Ornate VS medallion. */
export function vsSvg(): string {
  const g = nextId('gv');
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><defs>${goldDefs(g, 'd')}
    <radialGradient id="${g}b" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="#2a2f3a"/><stop offset="1" stop-color="#090b10"/></radialGradient></defs>
    <path d="M60 4l14 14 22-4-4 22 14 14-14 14 4 22-22-4-14 14-14-14-22 4 4-22L4 64l14-14-4-22 22 4z" fill="url(#${g})"/>
    <path d="M60 16l10 10 16-3-3 16 10 11-10 11 3 16-16-3-10 10-10-10-16 3 3-16-10-11 10-11-3-16 16 3z" fill="url(#${g}b)" stroke="#3b2a0d" stroke-width="2"/>
    <text x="60" y="76" text-anchor="middle" font-family="Cinzel, serif" font-weight="900" font-size="40" fill="url(#${g})" stroke="#2a1a03" stroke-width="1.2">VS</text></svg>`;
}

/** Gold-filled icon set (24×24). Each returns full SVG markup. */
const ICON_PATHS: Record<string, string> = {
  // resources
  coin: '<circle cx="12" cy="12" r="10" fill="url(#G)" stroke="#6b4a17" stroke-width="1.2"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="#7a5418" stroke-width="1.2"/><path d="M12 8.5l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z" fill="#7a5418"/>',
  gem: '<path d="M6 3h12l4 6-10 13L2 9z" fill="#3aa2ff" stroke="#bfe5ff" stroke-width="1"/><path d="M2 9h20M6 3l3 6 3-6 3 6 3-6M9 9l3 13 3-13" fill="none" stroke="#e8f6ff" stroke-width=".8" opacity=".8"/><path d="M6 3h6L9 9H2z" fill="#9fd6ff" opacity=".7"/>',
  star: '<path d="M12 1.5l3.1 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.3l-6.4 3.6 1.5-7.1L1.7 8.9l7.2-.8z" fill="url(#G)" stroke="#6b4a17" stroke-width="1"/>',
  people: '<circle cx="8" cy="7" r="3.2" fill="url(#G)"/><circle cx="16.5" cy="8" r="2.6" fill="url(#G)"/><path d="M2 20c0-4 3-7 6-7s6 3 6 7zM12.5 20c.3-3.3 2-5.6 4-5.6 2.4 0 4.5 2.4 4.5 5.6z" fill="url(#G)"/>',
  // nav
  home: '<path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z" fill="url(#G)" stroke="#6b4a17" stroke-width=".8"/>',
  map: '<circle cx="12" cy="12" r="10" fill="#1d4f8f" stroke="url(#G)" stroke-width="1.8"/><path d="M6 9c3-2 5 0 7-1s3 2 1 4-4 1-5 3-3 1-3-1 0-3 0-5zM14 14c2-1 4 1 5 3s-1 4-3 4-2-3-2-5z" fill="url(#G)"/>',
  trophy: '<path d="M7 3h10v6a5 5 0 0 1-10 0zM17 4h4v2a4 4 0 0 1-4 4M7 4H3v2a4 4 0 0 0 4 4M10 14h4v3h3v4H7v-4h3z" fill="url(#G)" stroke="#6b4a17" stroke-width=".8"/>',
  gear: '<path d="M12 2l2 3 3.5-1 .5 3.5 3.5 1-1.5 3.3L22 14l-3.3 1.5 .3 3.6-3.6-.2L14 22l-2-2.6L10 22l-1.4-3.1-3.6.2.3-3.6L2 14l2-2.2-1.5-3.3 3.5-1L6.5 4 10 5z" fill="url(#G)" stroke="#6b4a17" stroke-width=".8"/><circle cx="12" cy="12" r="3.6" fill="#1a1f29"/>',
  back: '<path d="M20 11H8l5-5-1.5-1.5L3.5 12l8 7.5L13 18l-5-5h12z" fill="url(#G)"/>',
  globe: '<circle cx="12" cy="12" r="9.5" fill="none" stroke="url(#G)" stroke-width="1.8"/><path d="M2.5 12h19M12 2.5c3 3 3 16 0 19M12 2.5c-3 3-3 16 0 19" fill="none" stroke="url(#G)" stroke-width="1.4"/>',
  chevron: '<path d="M8 3l9 9-9 9-2.2-2.2L12.6 12 5.8 5.2z" fill="url(#G)"/>',
  check: '<path d="M3 12.5l2.4-2.4 4.1 4.1L18.6 5 21 7.4 9.5 19z" fill="#5fd35a" stroke="#1d4d1a" stroke-width=".7"/>',
  face: '<circle cx="12" cy="12" r="10" fill="#2a3448" stroke="url(#G)" stroke-width="1.4"/><ellipse cx="12" cy="11" rx="5" ry="6" fill="url(#G)"/><path d="M5 21c1-4 4-5 7-5s6 1 7 5" fill="url(#G)"/>',
  hair: '<path d="M4 14c0-7 4-11 8-11s8 4 8 11c0 4-1 7-3 8 1-3 0-7-2-9-2 2-6 3-9 2-1 2-1 5 0 7-1-1-2-4-2-8z" fill="url(#G)"/>',
  outfit: '<path d="M8 3l4 3 4-3 5 4-3 4-2-1v11H8V10l-2 1-3-4z" fill="url(#G)" stroke="#6b4a17" stroke-width=".8"/>',
  palette: '<path d="M12 2C6 2 2 6.5 2 11.5 2 17 6 21 11 21c2 0 2.5-1.5 1.5-2.8-.9-1.3 0-2.7 1.7-2.7H17c3 0 5-2 5-5C22 5.8 17.5 2 12 2z" fill="url(#G)"/><circle cx="7" cy="10" r="1.6" fill="#c0392b"/><circle cx="10.5" cy="6.5" r="1.6" fill="#2e6fd1"/><circle cx="15" cy="6.5" r="1.6" fill="#2fa84f"/><circle cx="18" cy="10" r="1.6" fill="#f1c40f"/>',
  // weapons
  rifle: '<path d="M1 12h13l1-2h6v2l2 .5v1.5h-7l-1 1.5h-3l-1.5 4H8l1-4H6l-1 2H2.5l.5-2.5H1z" fill="url(#G)" stroke="#4a3210" stroke-width=".6"/><path d="M10 10h3l.5-1.5h-3z" fill="url(#G)"/>',
  marksman: '<path d="M0 13h15l1-1.5h7v1.5h-6l-1 1.5H12l-2 3.5H8l1.2-3.5H5l-.8 1.2H1.5l.4-1.5H0z" fill="url(#G)" stroke="#4a3210" stroke-width=".6"/><rect x="7" y="9" width="7" height="2.4" rx="1.2" fill="url(#G)" stroke="#4a3210" stroke-width=".6"/>',
  sidearm: '<path d="M3 8h17v4h-9l-1 1v1.5l-2.5 0L6 20H2.5l2.2-7H3z" fill="url(#G)" stroke="#4a3210" stroke-width=".7"/><circle cx="9.2" cy="14" r="1.3" fill="none" stroke="#4a3210"/>',
  grenade: '<ellipse cx="12" cy="14.5" rx="6.5" ry="7.5" fill="url(#G)" stroke="#4a3210" stroke-width=".8"/><path d="M9 7h6v3H9zM15 8l4-2 1 1.5-4 2" fill="url(#G)" stroke="#4a3210" stroke-width=".6"/><path d="M6 13h12M6 16.5h12M12 7.5v14" stroke="#6b4a17" stroke-width=".8"/>',
  // abilities
  air: '<path d="M2 13l7-1.5L12 4h2l-1.6 7.2L19 10l2-3h1.5l-1 5 1 5H21l-2-3-6.6-1.2L14 20h-2l-3-7.5z" fill="#cfe3ff" stroke="#163a6b" stroke-width=".7"/>',
  shield: '<path d="M12 2l8 3v6c0 6-4 9.5-8 11-4-1.5-8-5-8-11V5z" fill="#4a90e2" stroke="#d9ecff" stroke-width="1.2"/><path d="M12 4.5v15.4c3-1.3 6-4 6-9V6.4z" fill="#2a64b0"/>',
  heal: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" fill="#e23b3b" stroke="#ffd6d6" stroke-width="1"/>',
  bomb: '<path d="M12 2l2 5 5-2-2 5 5 2-5 2 2 5-5-2-2 5-2-5-5 2 2-5-5-2 5-2-2-5 5 2z" fill="#ff8a2a" stroke="#ffd27a" stroke-width=".8"/><circle cx="12" cy="12" r="3.5" fill="#fff1b0"/>',
  // formations
  f_def: '<g fill="url(#G)"><circle cx="6" cy="8" r="2"/><circle cx="12" cy="8" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="6" cy="16" r="2"/><circle cx="12" cy="16" r="2"/><circle cx="18" cy="16" r="2"/></g><path d="M3 4h18" stroke="#7fb3ff" stroke-width="1.6"/>',
  f_bal: '<g fill="url(#G)"><circle cx="6" cy="6" r="2"/><circle cx="12" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="12" cy="18" r="2"/><circle cx="18" cy="18" r="2"/></g>',
  f_off: '<g fill="url(#G)"><path d="M12 2l3 4h-6z"/><circle cx="8" cy="10" r="2"/><circle cx="16" cy="10" r="2"/><circle cx="5" cy="15" r="2"/><circle cx="12" cy="13" r="2"/><circle cx="19" cy="15" r="2"/><circle cx="12" cy="19" r="2"/></g>',
  // battle info
  castle: '<path d="M3 21V9h2V6h2v3h2V6h2v3h2V6h2v3h2V6h2v3h2v12h-7v-5a2 2 0 0 0-4 0v5z" fill="url(#G)" stroke="#6b4a17" stroke-width=".6"/>',
  bonus: '<path d="M12 2l8 3v6c0 6-4 9.5-8 11-4-1.5-8-5-8-11V5z" fill="url(#G)" stroke="#6b4a17" stroke-width=".8"/><path d="M12 7v9M8 11.5h8" stroke="#3b2608" stroke-width="2"/>',
  skull_r: '<path d="M12 3a8 8 0 0 0-8 8c0 3 1.5 5 3 6v3h10v-3c1.5-1 3-3 3-6a8 8 0 0 0-8-8z" fill="#e24a4a" stroke="#5a0c12" stroke-width=".8"/><circle cx="9" cy="11" r="2" fill="#3a0a0d"/><circle cx="15" cy="11" r="2" fill="#3a0a0d"/>',
  skull_b: '<path d="M12 3a8 8 0 0 0-8 8c0 3 1.5 5 3 6v3h10v-3c1.5-1 3-3 3-6a8 8 0 0 0-8-8z" fill="#5aa8ff" stroke="#0f2f5e" stroke-width=".8"/><circle cx="9" cy="11" r="2" fill="#0d2342"/><circle cx="15" cy="11" r="2" fill="#0d2342"/>',
  mountain: '<path d="M1 20l7-12 4 6 3-4 8 10z" fill="url(#G)"/><path d="M8 8l2 3-2-1-2 1z" fill="#fff"/>',
  morale: '<path d="M12 1.5l3.1 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.3l-6.4 3.6 1.5-7.1L1.7 8.9l7.2-.8z" fill="url(#G)" stroke="#6b4a17" stroke-width="1"/>',
  // actions
  attack: '<path d="M3 3l2 0 9 9-2 2-9-9zM21 3l-2 0-9 9 2 2 9-9zM6 15l3 3-3 3-3-3zM18 15l-3 3 3 3 3-3z" fill="url(#G)" stroke="#4a3210" stroke-width=".6"/>',
  defend: '<path d="M12 2l8 3v6c0 6-4 9.5-8 11-4-1.5-8-5-8-11V5z" fill="url(#G)" stroke="#4a3210" stroke-width=".8"/><path d="M12 4.5v15.4c3-1.3 6-4 6-9V6.4z" fill="#000" opacity=".18"/>',
  advance: '<path d="M3 4l8 8-8 8V15l3-3-3-3zM12 4l8 8-8 8v-5l3-3-3-3z" fill="url(#G)" stroke="#4a3210" stroke-width=".6"/>',
  retreat: '<path d="M6 2v20H4V2zM6 3c4-2 8 2 13 0v9c-5 2-9-2-13 0z" fill="url(#G)" stroke="#4a3210" stroke-width=".6"/>',
  sword: '<path d="M4 20l3-1 9-9-2-2-9 9zM14 8l2 2 5-6V2h-2zM4 16l4 4-1.5 1.5-4-4z" fill="url(#G)"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2" fill="url(#G)"/><path d="M8 11V7a4 4 0 0 1 8 0v4" fill="none" stroke="url(#G)" stroke-width="2"/>',
  plus: '<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z" fill="url(#G)"/>',
  minus: '<path d="M4 10h16v4H4z" fill="url(#G)"/>',
};

export type IconName = keyof typeof ICON_PATHS;
export const ICON_NAMES = Object.keys(ICON_PATHS) as IconName[];

export function iconSvg(name: IconName): string {
  const g = nextId('gi');
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><defs>${goldDefs(g, 'd')}</defs>${ICON_PATHS[name].replaceAll('url(#G)', `url(#${g})`)}</svg>`;
}
