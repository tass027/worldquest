/**
 * Hero progression: each hero has their own experience. The hero the player leads earns the same XP
 * as the commander (battles, quizzes, mini-games, daily challenge), levels up, and unlocks their
 * painted outfits one by one. The signature outfit is always free; the other looks open at hero
 * levels 2, 3, 4 and 5 (in the order of data/heroes.json "outfits").
 *
 * Saves made before hero levels existed keep the outfit they were wearing (`heroOutfitsKept`), so
 * nobody loses a look they already use.
 */
import heroes from '../data/heroes.json';

export const HERO_MAX_LEVEL = 10;
/** Hero level at which each non-signature look opens (index = order among the hero's other looks). */
export const OUTFIT_UNLOCK_LEVELS = [2, 3, 4, 5];

interface HeroData { id: string; outfit: string }
const HEROES = heroes.heroes as HeroData[];
/** Generic outfits that have painted looks (country outfits are rewards of their own). */
const LOOK_OUTFITS = (heroes.outfits as { id: string; unlock: string | null }[]).filter((o) => !o.unlock).map((o) => o.id);

/** Total XP a hero needs to reach `level` (level 1 = 0 XP; 200, 500, 900, 1400 ... after that). */
export function heroXpFor(level: number): number {
  const l = Math.max(1, Math.min(HERO_MAX_LEVEL, Math.floor(level)));
  return 50 * (l - 1) * (l + 2);
}

export function heroLevel(xp: number): number {
  let l = 1;
  while (l < HERO_MAX_LEVEL && xp >= heroXpFor(l + 1)) l++;
  return l;
}

/** Progress inside the current level, for the XP bar. `need` is 0 at the maximum level. */
export function heroLevelProgress(xp: number): { level: number; into: number; need: number } {
  const level = heroLevel(xp);
  if (level >= HERO_MAX_LEVEL) return { level, into: 0, need: 0 };
  return { level, into: xp - heroXpFor(level), need: heroXpFor(level + 1) - heroXpFor(level) };
}

/** The hero's non-signature looks, in unlock order. */
export function lookOrder(heroId: string): string[] {
  const sig = HEROES.find((x) => x.id === heroId)?.outfit;
  return LOOK_OUTFITS.filter((o) => o !== sig);
}

/** Hero level needed to wear an outfit (1 for the signature outfit and for unknown ids). */
export function outfitLevel(heroId: string, outfit: string): number {
  const i = lookOrder(heroId).indexOf(outfit);
  return i < 0 ? 1 : OUTFIT_UNLOCK_LEVELS[Math.min(i, OUTFIT_UNLOCK_LEVELS.length - 1)];
}

export interface HeroProgressState { heroXp: Record<string, number>; heroOutfitsKept: string[] }

export function heroXpOf(s: HeroProgressState, heroId: string): number {
  return s.heroXp[heroId] ?? 0;
}

/** True when the hero may wear this outfit (level reached, or kept from an older save). */
export function outfitOwned(s: HeroProgressState, heroId: string, outfit: string): boolean {
  return s.heroOutfitsKept.includes(`${heroId}:${outfit}`) || heroLevel(heroXpOf(s, heroId)) >= outfitLevel(heroId, outfit);
}

export interface HeroLevelUp { hero: string; level: number; outfits: string[] }

/**
 * Adds XP to a hero (mutates `s`). Returns the level-up, with the outfits it opened, or null.
 */
export function gainHeroXp(s: HeroProgressState, heroId: string, xp: number): HeroLevelUp | null {
  if (xp <= 0) return null;
  const before = heroLevel(heroXpOf(s, heroId));
  s.heroXp[heroId] = heroXpOf(s, heroId) + Math.round(xp);
  const after = heroLevel(s.heroXp[heroId]);
  if (after <= before) return null;
  const outfits = lookOrder(heroId).filter((o) => {
    const lvl = outfitLevel(heroId, o);
    return lvl > before && lvl <= after;
  });
  return { hero: heroId, level: after, outfits };
}

/** Next outfit still to unlock and its level, or null when all are open. */
export function nextOutfit(s: HeroProgressState, heroId: string): { outfit: string; level: number } | null {
  const o = lookOrder(heroId).find((x) => !outfitOwned(s, heroId, x));
  return o ? { outfit: o, level: outfitLevel(heroId, o) } : null;
}
