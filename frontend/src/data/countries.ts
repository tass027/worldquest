/**
 * Typed access to the shared country data (`/shared/countries.json`), the same file the Django
 * backend seeds from. Keeps one source of truth for names, levels, prerequisites and mini-games.
 */
import raw from '../../../shared/countries.json';
import type { Lang } from '../core/i18n';

export type UnitType = 'infantry' | 'armor' | 'air' | 'navy';
export const UNIT_TYPES: UnitType[] = ['infantry', 'armor', 'air', 'navy'];
export type MiniGameId = 'chkoba' | 'scopa' | 'petanque' | 'dominoes' | 'senet' | 'shogi' | 'blocks' | 'penalty' | 'memory' | 'mancala' | 'loteria' | 'sapo';
export type Localized = Record<Lang, string>;

export interface Country {
  id: string;
  iso2: string;
  region: string;
  level: 1 | 2 | 3;
  boss: boolean;
  name: Localized;
  capital: Localized;
  requires: string[];
  lat: number;
  lon: number;
  tz: string;
  minigame: MiniGameId;
  accent: [string, string];
  biome: string;
  terrain: { file: string; scale: number };
  setting: string;
  strength: Record<UnitType, number>;
  enemyPower: number;
  localWord: { word: string; meaning: Localized };
  fact: Localized;
}

export interface Region { id: string; order: number; countries: string[] }

export const COUNTRIES: Country[] = raw.countries as Country[];
export const REGIONS: Region[] = raw.regions;
export const COUNTRY_BY_ID: Record<string, Country> = Object.fromEntries(COUNTRIES.map((c) => [c.id, c]));

export function getCountry(id: string): Country {
  const c = COUNTRY_BY_ID[id];
  if (!c) throw new Error(`Unknown country ${id}`);
  return c;
}

/** Countries unlocked by conquering `id` (the branching tree). */
export function nextCountries(id: string): Country[] {
  return COUNTRIES.filter((c) => c.requires.includes(id));
}

/** The enemy's strongest and weakest unit families, used for armory tips and opponent. */
export function strengths(c: Country): { strong: UnitType; weak: UnitType } {
  const entries = UNIT_TYPES.map((u) => [u, c.strength[u]] as const);
  const strong = entries.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  const weak = entries.reduce((a, b) => (b[1] < a[1] ? b : a))[0];
  return { strong, weak };
}

/** Current local time in the country (used on hover cards and for the sun on the globe). */
export function localTime(c: Country, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: c.tz }).format(now);
  } catch {
    return '--:--';
  }
}

/** Flag emoji-free: we render flags as SVG (see ui/flags.ts) so they look identical on every OS. */
export function isLastOfRegion(c: Country): boolean {
  return c.boss;
}
