/**
 * Procedural unit art (original vector drawings) used until painted sprite sheets are dropped into
 * assets/units/. Side view, facing right; the battle scene mirrors enemy sprites. Poses: idle, fire
 * (muzzle flash), down (knocked out, lying still — non-graphic). Colours: neutral tactical gear with the
 * empire's accent (blue scarf/stripes for the player, red for the enemy) and a warm rim light that
 * matches the painted backdrops.
 */
import type { WfSide, WfUnit } from '../../game/warfront/types';

export type Pose = 'idle' | 'fire' | 'down';

interface Pal { accent: string; accentDark: string; cloth: string; vest: string; metal: string; skin: string; rim: string }

const SKINS = ['#c98f6b', '#8d5a3b', '#e2b08c', '#a8714e'];

export function palette(side: WfSide, variant = 0): Pal {
  return {
    accent: side === 'player' ? '#3f80e0' : '#cf363e',
    accentDark: side === 'player' ? '#1b3d78' : '#6a1015',
    cloth: side === 'player' ? '#2c3036' : '#33292a',
    vest: side === 'player' ? '#3d423a' : '#3f3431',
    metal: '#1b1d20',
    skin: SKINS[variant % SKINS.length],
    rim: '#f0c27e',
  };
}

const flash = (x: number, y: number, s = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0l9-4-3 4 10 0-10 2 4 4-10-3z" fill="#fff4c2"/><path d="M0 0l6-2-2 2 6 0-6 1 2 2-6-2z" fill="#ffd055"/><circle r="3" fill="#fff"/></g>`;

function soldier(p: Pal, pose: Pose, kind: 'infantry' | 'heavy'): string {
  const heavy = kind === 'heavy';
  const bulk = heavy ? 3 : 0;
  const gun = heavy
    ? `<path d="M26 33h30l2-1.5h6v3h-6l-1 1H45l-2 6h-5l1-6H26z" fill="${p.metal}"/><rect x="36" y="36" width="7" height="6" rx="1" fill="#4b4f45"/><path d="M58 33h5" stroke="${p.metal}" stroke-width="1"/>`
    : `<path d="M28 33h25l1-1.5h6v2.5h-6l-1 1H44l-1.5 5H39l1-5h-6l-1 2h-3l.5-2H28z" fill="${p.metal}"/><rect x="38" y="30.6" width="6" height="2" rx="1" fill="#2a2d31"/>`;
  const body = `
    <rect x="${15 - bulk}" y="29" width="${10 + bulk}" height="${17 + bulk}" rx="2.5" fill="#3c3a32"/>
    <path d="M27 50l-4 13-2 12h7l2-12 3-12z" fill="${p.cloth}"/>
    <rect x="19.5" y="73" width="10" height="5" rx="1.5" fill="#1a1a1a"/>
    <path d="M${23 - bulk} 29q-2 11 0 23h${15 + bulk}q3-12 0-23z" fill="${p.vest}"/>
    <rect x="${25 - bulk}" y="37" width="5" height="6" rx="1" fill="#4a4e44"/><rect x="31" y="37" width="5" height="6" rx="1" fill="#4a4e44"/>
    <path d="M24 46h${14 + bulk}" stroke="#202020" stroke-width="2"/>
    <path d="M33 50l6 12-1 14h8l-1-15-5-11z" fill="${p.cloth}"/>
    <circle cx="40.5" cy="62" r="3" fill="#24272b"/>
    <rect x="37.5" y="73" width="10.5" height="5" rx="1.5" fill="#1a1a1a"/>
    <path d="M25 28q6 4 13 0l1 3q-7 4-15 0z" fill="${p.accent}"/>
    <rect x="33" y="19" width="7.5" height="9" rx="2.5" fill="${p.skin}"/>
    <path d="M24.5 22q0-11 9.5-11t9 10v2.5H24.5z" fill="#34373b"/>
    <rect x="33.5" y="19.4" width="8.5" height="2.6" rx="1.2" fill="${p.accentDark}"/>
    <path d="M33 26.5h7.5v2h-7.5z" fill="#2a2a2a" opacity=".6"/>
    <path d="M24.5 21q1-9 9-10" stroke="${p.rim}" stroke-width="1" fill="none" opacity=".7"/>
    <path d="M${23 - bulk} 31q-1.5 10 0 20" stroke="${p.rim}" stroke-width="1" fill="none" opacity=".5"/>
    <path d="M28 31l4 6 4-1" stroke="${p.vest}" stroke-width="4.5" fill="none" stroke-linecap="round"/>
    ${gun}
    <path d="M33 32l8 2.5 5 0" stroke="${p.vest}" stroke-width="4" fill="none" stroke-linecap="round"/>
    <circle cx="46" cy="34.5" r="2" fill="#1f1f1f"/>
    <rect x="22" y="31" width="5" height="3" fill="${p.accent}"/>`;
  const fx = pose === 'fire' ? flash(heavy ? 64 : 60, 33, heavy ? 1.2 : 1) : '';
  return wrap('0 0 72 80', pose === 'down' ? down(body, 36, 78) : body + fx);
}

function sniper(p: Pal, pose: Pose): string {
  const body = `
    <rect x="12" y="36" width="9" height="14" rx="2.5" fill="#3c3a32"/>
    <path d="M22 54l-6 8h20l4-8z" fill="${p.cloth}"/>
    <rect x="12" y="60" width="9" height="4" rx="1.5" fill="#1a1a1a"/>
    <path d="M32 52l10 2 0 10h-7l-1-6-6-2z" fill="${p.cloth}"/>
    <rect x="35" y="61" width="9" height="4" rx="1.5" fill="#1a1a1a"/>
    <path d="M20 36q-2 10 1 19h13q2-10-1-19z" fill="${p.vest}"/>
    <path d="M18 30q6 10 22 2l-2-5z" fill="${p.accent}" opacity=".9"/>
    <path d="M14 32q4-7 16-6l4 6q-10 4-20 0z" fill="#3f4a35"/>
    <rect x="28" y="27" width="7" height="8" rx="2.5" fill="${p.skin}"/>
    <path d="M20 29q0-10 9-10t9 9v2.5H20z" fill="#34373b"/>
    <path d="M24 37l12 2" stroke="${p.vest}" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M22 40h40l1.5-1h8v2h-8l-1 1H40l-2 4h-4l1-4h-7l-2 3h-3l1-3h-2z" fill="${p.metal}"/>
    <rect x="34" y="35.6" width="11" height="2.6" rx="1.3" fill="#23262a"/><circle cx="45" cy="36.9" r="1.6" fill="#7ec8ff"/>
    <path d="M58 42l-3 9M58 42l3 9" stroke="${p.metal}" stroke-width="1.2"/>
    <path d="M20 29q1-8 9-10" stroke="${p.rim}" stroke-width="1" fill="none" opacity=".7"/>`;
  const fx = pose === 'fire' ? flash(72, 40.5, 0.9) : '';
  return wrap('0 0 84 66', pose === 'down' ? down(body, 40, 64) : body + fx);
}

function tank(p: Pal, pose: Pose): string {
  const wheels = Array.from({ length: 6 }, (_, i) => `<circle cx="${30 + i * 16}" cy="60" r="6" fill="#26292c" stroke="#55595c" stroke-width="1.5"/>`).join('');
  const body = `
    <path d="M14 52h112l-8 14H22z" fill="#1d1f21"/>
    <rect x="18" y="52" width="104" height="14" rx="7" fill="#2a2c2e"/>${wheels}
    <path d="M10 40h122l-6 14H16z" fill="#7b7656"/>
    <path d="M10 40h122l-2 4H12z" fill="#9c9670"/>
    <path d="M40 26h50l10 14H32z" fill="#6f6a4d"/>
    <path d="M40 26h50l2 3H38z" fill="#a39d75"/>
    <rect x="90" y="30" width="48" height="5" rx="2" fill="#5d5940"/><rect x="134" y="29" width="6" height="7" rx="1.5" fill="#3a3828"/>
    <rect x="52" y="20" width="16" height="6" rx="2" fill="#5d5940"/>
    <path d="M58 20V6" stroke="#222" stroke-width="1"/><path d="M58 6h12l-3 3 3 3H58z" fill="${p.accent}"/>
    <rect x="18" y="44" width="26" height="4" fill="${p.accent}" opacity=".9"/>
    <circle cx="76" cy="34" r="4" fill="${p.accentDark}" stroke="#d8b25a" stroke-width="1"/>
    <path d="M10 40h122" stroke="${p.rim}" stroke-width="1" opacity=".6"/>`;
  const fx = pose === 'fire' ? flash(142, 32.5, 1.6) : '';
  const dead = pose === 'down' ? `<g opacity=".55">${body}</g><rect width="150" height="70" fill="#000" opacity=".25"/>` : body + fx;
  return wrap('0 0 150 70', dead);
}

function artillery(p: Pal, pose: Pose): string {
  const body = `
    <path d="M18 56l40-8 6 4-40 10z" fill="#4f4c37"/>
    <path d="M40 42l66-24 3 5-64 26z" fill="#6f6a4d"/><path d="M40 42l66-24 1 2-66 24z" fill="#9c9670"/>
    <rect x="102" y="15" width="10" height="7" rx="2" transform="rotate(-20 107 18)" fill="#3a3828"/>
    <path d="M34 34h20l4 18H30z" fill="#7b7656"/>
    <rect x="32" y="38" width="8" height="4" fill="${p.accent}"/>
    <circle cx="44" cy="56" r="10" fill="#26292c" stroke="#55595c" stroke-width="2.5"/><circle cx="44" cy="56" r="3" fill="#888"/>
    <path d="M34 34h20" stroke="${p.rim}" stroke-width="1" opacity=".6"/>`;
  const fx = pose === 'fire' ? flash(114, 15, 1.5) + '<circle cx="104" cy="20" r="8" fill="#ddd" opacity=".35"/>' : '';
  return wrap('0 0 124 70', pose === 'down' ? `<g opacity=".55" transform="rotate(8 60 60)">${body}</g>` : body + fx);
}

function helicopter(p: Pal, pose: Pose, frame = 0): string {
  const rotorW = 52 + (frame % 2) * 6;
  const body = `
    <path d="M20 30h50" stroke="#2a2c2e" stroke-width="3"/>
    <path d="M70 22c18-4 34 2 40 12 2 6-4 10-14 10H70c-8 0-12-6-10-12z" fill="#5d6247"/>
    <path d="M92 24c8 0 14 4 16 9H90z" fill="#7ec8ff" opacity=".75"/>
    <path d="M18 24l8 2 4 6-12 1z" fill="#5d6247"/><rect x="14" y="20" width="4" height="14" rx="2" fill="#2a2c2e"/>
    <rect x="70" y="30" width="16" height="3" fill="${p.accent}"/>
    <path d="M72 48h34M78 44v4M100 44v4" stroke="#222" stroke-width="2"/>
    <path d="M86 44l-4 6h10z" fill="#3a3d30"/><rect x="74" y="38" width="18" height="4" rx="2" fill="#2f3227"/>
    <rect x="88" y="14" width="4" height="8" fill="#2a2c2e"/>
    <ellipse cx="90" cy="13" rx="${rotorW}" ry="2.2" fill="#111" opacity=".55"/>
    <circle cx="16" cy="27" r="7" fill="none" stroke="#111" stroke-width="1.5" opacity=".4"/>
    <path d="M70 22c18-4 34 2 40 12" stroke="${p.rim}" stroke-width="1" fill="none" opacity=".6"/>`;
  const fx = pose === 'fire' ? flash(110, 40, 1) : '';
  return wrap('0 0 150 56', pose === 'down' ? `<g opacity=".5" transform="rotate(12 80 30)">${body}</g>` : body + fx);
}

/** Lays an infantry figure on the ground (knocked out, faded) — no injuries are shown. */
function down(body: string, cx: number, ground: number): string {
  return `<g opacity=".6" transform="translate(${cx} ${ground - 6}) rotate(-84) translate(${-cx} ${-ground + 6})">${body}</g>`;
}

function wrap(viewBox: string, inner: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${inner}</svg>`;
}

/** SVG markup for a unit. `frame` animates helicopter rotors. */
export function unitSvg(type: WfUnit, side: WfSide, pose: Pose = 'idle', variant = 0, frame = 0): string {
  const p = palette(side, variant);
  switch (type) {
    case 'infantry': return soldier(p, pose, 'infantry');
    case 'heavy': return soldier(p, pose, 'heavy');
    case 'sniper': return sniper(p, pose);
    case 'tank': return tank(p, pose);
    case 'artillery': return artillery(p, pose);
    case 'helicopter': return helicopter(p, pose, frame);
  }
}

/** Natural on-screen size of each unit relative to an infantry figure height (for formation layout). */
export const UNIT_SCALE: Record<WfUnit, { w: number; h: number }> = {
  infantry: { w: 0.9, h: 1 },
  heavy: { w: 0.9, h: 1 },
  sniper: { w: 1.25, h: 0.82 },
  tank: { w: 2.6, h: 1.2 },
  artillery: { w: 2.0, h: 1.1 },
  helicopter: { w: 2.4, h: 0.9 },
};

/** Data URL for use in <img> or canvas drawImage. */
export function unitDataUrl(type: WfUnit, side: WfSide, pose: Pose = 'idle', variant = 0, frame = 0): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(unitSvg(type, side, pose, variant, frame))}`;
}
