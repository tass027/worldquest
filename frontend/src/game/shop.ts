/**
 * Gem shop (review 3.2): gems are earned in battles and dailies and spent here on small, fair helps.
 * Gems are never sold for real money. Pure logic; the screen is ui/screens/shop.ts.
 */
import { store, type GameState } from '../core/store';
import { rosterHeroes } from '../ui/ds/hero';

export const SHOP = {
  /** Exchange: gems → gold for recruits and research. */
  gold: { price: 10, gold: 1000 },
  /** War banner: +morale at the start of the next battle. */
  banner: { price: 8, morale: 10 },
  /** Scroll of wisdom: restores the three quiz lifelines once. */
  scroll: { price: 6 },
  /** Recruit a locked hero before conquering their country. */
  hero: { price: 40 },
  /** Pass: counts a mini-game as won after 3 losses in a row (never blocked). */
  pass: { price: 15, after: 3 },
  /** The advisor's free help is offered from this many losses in a row (i.e. the 3rd attempt). */
  assistAfter: 2,
} as const;

export type ShopItem = 'gold' | 'banner' | 'scroll';

export function canAfford(s: Readonly<GameState>, price: number): boolean {
  return s.gems >= price;
}

/** Buys one item; returns false when the player can't afford it. */
export function buy(item: ShopItem): boolean {
  const price = SHOP[item].price;
  if (!canAfford(store.state, price)) return false;
  store.update((s) => {
    s.gems -= price;
    if (item === 'gold') s.gold += SHOP.gold.gold;
    else s.boosts[item] += 1;
  });
  return true;
}

/** Heroes that can still be recruited early (locked by a country and not bought yet). */
export function recruitableHeroes(isUnlocked: (unlock: string | null, id: string) => boolean): string[] {
  return rosterHeroes().filter((h) => h.unlock && !isUnlocked(h.unlock, h.id)).map((h) => h.id);
}

export function recruitHero(id: string): boolean {
  if (!canAfford(store.state, SHOP.hero.price) || store.state.heroesBought.includes(id)) return false;
  store.update((s) => { s.gems -= SHOP.hero.price; s.heroesBought.push(id); });
  return true;
}
