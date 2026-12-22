/**
 * Commander appearance model (spec §4.8). Pure data: the 3D preview (scenes/avatar) renders it,
 * the backend stores it as JSON. Each category maps to option indices + slider values.
 */
export interface Slider { pos: number; size: number } // both in [-1, 1]

/** Kept for saves made with version 1 (the old hero power choice); no longer used in play. */
export type HeroPower = 'barrage' | 'rally' | 'fortify';

export interface AvatarConfig {
  preset: number;
  face: { width: number; jaw: number; cheeks: number; age: number };
  skin: string;
  hair: { style: number; color: string };
  brows: { style: number; color: string } & Slider;
  eyes: { style: number; color: string } & Slider;
  nose: { style: number } & Slider;
  mouth: { style: number; color: string } & Slider;
  facialHair: { style: number; color: string };
  paint: { style: number; color: string } & Slider;
  expression: number;
  clothing: { style: number; color: string };
  voice: number;
  armor: number;
  background: number;
  heroPower: HeroPower;
}

export const AVATAR_CATEGORIES = [
  'presets', 'face', 'skin', 'hair', 'brows', 'eyes', 'nose', 'mouth',
  'facialHair', 'paint', 'expression', 'clothing', 'armor', 'background', 'voice', 'hero',
] as const;
export type AvatarCategory = (typeof AVATAR_CATEGORIES)[number];

/** Wide, inclusive skin range (Fitzpatrick-inspired, plus warm/olive undertones). */
export const SKIN_TONES = ['#f6dcc8', '#efc8a5', '#e0ac85', '#c98e66', '#b07650', '#8d5a3b', '#6e4329', '#4f2f1d', '#3b2216', '#d8b48c', '#c3a07a', '#a8785a'];
export const HAIR_COLORS = ['#0f0c0a', '#2c1b10', '#4a2d18', '#7a4a24', '#a8743d', '#d8b06a', '#e8dcc2', '#8a8a8a', '#7a1f1f', '#2a3b5c'];
export const EYE_COLORS = ['#3b2414', '#5a3a1d', '#7a5a2a', '#4f6b3a', '#3e6e8e', '#6d8597', '#2b2b2b'];
export const CLOTH_COLORS = ['#2a3441', '#3d4a2a', '#5c4a32', '#6b2a2a', '#1f3550', '#c9a24a', '#ede6d6', '#3a3a3a', '#5d3d6b', '#2f5c55'];
export const LIP_COLORS = ['#9a5a50', '#b0645a', '#8a4a44', '#6e3a36', '#c07a6e', '#5a302c'];
export const PAINT_COLORS = ['#c9a24a', '#b03a3a', '#ede6d6', '#3e7cb1', '#5c7a3a', '#0e1116'];

/** Option counts per category: style indices wrap within these. Labels are i18n keys. */
export const HAIR_STYLES = ['buzz', 'short', 'side', 'long', 'bun', 'braids', 'curls', 'hijab', 'hijab_sport', 'bald'] as const;
export const BROW_STYLES = ['straight', 'arched', 'thick', 'thin'] as const;
export const EYE_STYLES = ['round', 'almond', 'narrow', 'wide'] as const;
export const NOSE_STYLES = ['straight', 'wide', 'aquiline', 'button'] as const;
export const MOUTH_STYLES = ['neutral', 'full', 'thin'] as const;
export const FACIAL_HAIR = ['none', 'stubble', 'mustache', 'goatee', 'full'] as const;
export const PAINTS = ['none', 'stripes', 'band', 'cheek_marks', 'chevron', 'dots', 'half', 'tribal_line'] as const;
export const EXPRESSIONS = ['neutral', 'determined', 'smile', 'stern', 'focused'] as const;
export const CLOTHING = ['field_jacket', 'officer_coat', 'desert_robe', 'flight_suit', 'naval_coat', 'scout_hoodie', 'abaya_uniform', 'ceremonial'] as const;
export const VOICES = ['low', 'mid', 'high', 'raspy'] as const;
export const ARMORS = ['none', 'vest', 'plate', 'ceremonial'] as const;
export const BACKGROUNDS = ['studio', 'dusk', 'desert', 'snow', 'night'] as const;

const base: AvatarConfig = {
  preset: 0,
  face: { width: 0, jaw: 0, cheeks: 0, age: 0 },
  skin: SKIN_TONES[3],
  hair: { style: 1, color: HAIR_COLORS[1] },
  brows: { style: 0, color: HAIR_COLORS[1], pos: 0, size: 0 },
  eyes: { style: 1, color: EYE_COLORS[1], pos: 0, size: 0 },
  nose: { style: 0, pos: 0, size: 0 },
  mouth: { style: 0, color: '#9a5a50', pos: 0, size: 0 },
  facialHair: { style: 0, color: HAIR_COLORS[1] },
  paint: { style: 0, color: PAINT_COLORS[0], pos: 0, size: 0 },
  expression: 1,
  clothing: { style: 0, color: CLOTH_COLORS[0] },
  voice: 1,
  armor: 1,
  background: 1,
  heroPower: 'barrage',
};

/** Eight presets covering diverse looks (including hijab) as starting points. */
export const PRESETS: AvatarConfig[] = [
  base,
  { ...base, preset: 1, skin: SKIN_TONES[6], hair: { style: 7, color: '#3d4a2a' }, clothing: { style: 6, color: CLOTH_COLORS[1] }, facialHair: { style: 0, color: HAIR_COLORS[0] }, expression: 2, eyes: { ...base.eyes, color: EYE_COLORS[0] } },
  { ...base, preset: 2, skin: SKIN_TONES[0], hair: { style: 3, color: HAIR_COLORS[5] }, clothing: { style: 3, color: CLOTH_COLORS[4] }, eyes: { ...base.eyes, color: EYE_COLORS[4] } },
  { ...base, preset: 3, skin: SKIN_TONES[7], hair: { style: 6, color: HAIR_COLORS[0] }, facialHair: { style: 4, color: HAIR_COLORS[0] }, clothing: { style: 1, color: CLOTH_COLORS[3] } },
  { ...base, preset: 4, skin: SKIN_TONES[2], hair: { style: 5, color: HAIR_COLORS[2] }, clothing: { style: 5, color: CLOTH_COLORS[9] }, paint: { style: 2, color: PAINT_COLORS[1], pos: 0, size: 0 } },
  { ...base, preset: 5, skin: SKIN_TONES[9], hair: { style: 0, color: HAIR_COLORS[0] }, facialHair: { style: 2, color: HAIR_COLORS[1] }, clothing: { style: 2, color: CLOTH_COLORS[6] }, face: { width: 0.2, jaw: 0.3, cheeks: 0, age: 0.6 } },
  { ...base, preset: 6, skin: SKIN_TONES[4], hair: { style: 8, color: '#1f3550' }, clothing: { style: 3, color: CLOTH_COLORS[7] }, expression: 4 },
  { ...base, preset: 7, skin: SKIN_TONES[5], hair: { style: 4, color: HAIR_COLORS[3] }, clothing: { style: 4, color: CLOTH_COLORS[4] }, eyes: { ...base.eyes, style: 2 } },
];

export const DEFAULT_AVATAR = PRESETS[0];

export function randomAvatar(rng: () => number = Math.random): AvatarConfig {
  const r = <T,>(a: readonly T[]) => a[Math.floor(rng() * a.length)];
  const i = (n: number) => Math.floor(rng() * n);
  const s = () => rng() * 2 - 1;
  const hc = r(HAIR_COLORS);
  return {
    preset: -1,
    face: { width: s() * 0.6, jaw: s() * 0.6, cheeks: s() * 0.6, age: rng() * 0.8 },
    skin: r(SKIN_TONES),
    hair: { style: i(HAIR_STYLES.length), color: hc },
    brows: { style: i(BROW_STYLES.length), color: hc, pos: s() * 0.3, size: s() * 0.3 },
    eyes: { style: i(EYE_STYLES.length), color: r(EYE_COLORS), pos: s() * 0.3, size: s() * 0.3 },
    nose: { style: i(NOSE_STYLES.length), pos: s() * 0.3, size: s() * 0.3 },
    mouth: { style: i(MOUTH_STYLES.length), color: '#9a5a50', pos: s() * 0.3, size: s() * 0.3 },
    facialHair: { style: rng() < 0.6 ? 0 : i(FACIAL_HAIR.length), color: hc },
    paint: { style: rng() < 0.5 ? 0 : i(PAINTS.length), color: r(PAINT_COLORS), pos: s() * 0.5, size: s() * 0.5 },
    expression: i(EXPRESSIONS.length),
    clothing: { style: i(CLOTHING.length), color: r(CLOTH_COLORS) },
    voice: i(VOICES.length),
    armor: i(ARMORS.length),
    background: i(BACKGROUNDS.length),
    heroPower: 'barrage',
  };
}
