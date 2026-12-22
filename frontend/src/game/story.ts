/**
 * Campaign story: short dialogue scenes between the player's hero, each country's commander and the
 * Shadow Regent, the (fictional) villain of the campaign. Text lives in the locales under `story.*`;
 * this file only says who speaks, in which order, and when a scene is due.
 *
 * Plot: the Regent's Veil, a grey mist, makes nations forget their songs, games and history. Each
 * country's commander is under the Veil; passing its three trials (battle, quiz, traditional game)
 * brings their memory back. When every nation remembers, the Regent waits in his Citadel of Shadows.
 */
import { COUNTRIES, getCountry, type Country } from '../data/countries';
import { LANGS } from '../core/i18n';
import type { ProgressMap } from './progression';

export type Speaker = 'hero' | 'host' | 'regent' | 'narrator';
export interface StoryLine { speaker: Speaker; key: string }
export type SceneId = `intro:${string}` | `outro:${string}` | 'finale:call' | 'finale:intro' | 'finale:outro';

/** Countries where the Regent shows up in person before the trials (the boss countries). */
const REGENT_INTRO = new Set(COUNTRIES.filter((c) => c.boss).map((c) => c.id));
/** The first country also opens the campaign with the prologue. */
const FIRST = COUNTRIES.find((c) => c.requires.length === 0)?.id ?? COUNTRIES[0].id;

export function sceneLines(id: SceneId): StoryLine[] {
  if (id === 'finale:call') return [{ speaker: 'regent', key: 'story.finale.call' }];
  if (id === 'finale:intro') return [
    { speaker: 'narrator', key: 'story.finale.in_0' },
    { speaker: 'regent', key: 'story.finale.in_1' },
    { speaker: 'hero', key: 'story.finale.in_2' },
  ];
  if (id === 'finale:outro') return [
    { speaker: 'regent', key: 'story.finale.out_0' },
    { speaker: 'narrator', key: 'story.finale.out_1' },
    { speaker: 'hero', key: 'story.finale.out_2' },
  ];
  const [kind, country] = id.split(':');
  if (kind === 'outro') return [
    { speaker: 'host', key: `story.${country}.out_0` },
    { speaker: 'hero', key: `story.${country}.out_1` },
  ];
  const lines: StoryLine[] = [];
  if (country === FIRST) lines.push({ speaker: 'narrator', key: 'story.prologue.0' }, { speaker: 'regent', key: 'story.prologue.1' });
  lines.push({ speaker: 'host', key: `story.${country}.in_0` }, { speaker: 'hero', key: `story.${country}.in_1` });
  if (REGENT_INTRO.has(country)) lines.push({ speaker: 'regent', key: `story.${country}.in_2` });
  return lines;
}

/** Every scene of the campaign (used by tests to check that each line is translated). */
export function allScenes(): SceneId[] {
  return [
    ...COUNTRIES.flatMap((c) => [`intro:${c.id}`, `outro:${c.id}`] as SceneId[]),
    'finale:call', 'finale:intro', 'finale:outro',
  ];
}

/** The final battle opens once every country is conquered. */
export function finaleOpen(progress: ProgressMap): boolean {
  return COUNTRIES.every((c) => progress[c.id]?.conquered);
}

/** The Shadow Regent's citadel: a fictional battlefield for the final battle (not a real country). */
export const CITADEL_ID = 'CITADEL';
export const FINALE_REWARD = { gold: 1500, gems: 40, xp: 600 };

/** A country-shaped record for the final battle, built on a fortress setting and the strongest army. */
export function citadelCountry(name: string): Country {
  const base = getCountry('ESP');
  return {
    ...base,
    id: CITADEL_ID,
    name: Object.fromEntries(LANGS.map((l) => [l, name])) as Country['name'],
    level: 3,
    boss: true,
    setting: 'fortress',
    strength: { infantry: 1, armor: 1, air: 1, navy: 1 },
    enemyPower: Math.round(Math.max(...COUNTRIES.map((c) => c.enemyPower)) * 1.2),
  };
}
