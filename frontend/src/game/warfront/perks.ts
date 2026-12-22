/**
 * Hero perks: each painted hero brings one small battle bonus, so the choice of hero matters in play.
 * Values are deliberately modest (about +10 %) so no hero is required to win. Texts: hs.perk.<id>.
 */
import type { WfAbility, WfUnit, WfWeather } from './types';

export interface HeroPerk {
  /** Attack multiplier bonus per unit type (0.1 = +10 %). */
  atk?: Partial<Record<WfUnit, number>>;
  /** Extra starting morale (points out of 100). */
  morale?: number;
  /** Turns removed from an ability's cooldown (never below 1). */
  cooldown?: Partial<Record<WfAbility, number>>;
  /** Defense bonus for the whole army in a given weather (0.15 = +15 %). */
  weather?: Partial<Record<WfWeather, number>>;
}

export const HERO_PERKS: Record<string, HeroPerk> = {
  aria: { atk: { sniper: 0.1 } },
  marco: { atk: { tank: 0.1 } },
  layla: { cooldown: { heal: 1 } },
  tariq: { weather: { sandstorm: 0.15 } },
  elena: { atk: { helicopter: 0.1 } },
  kenji: { cooldown: { air: 1 } },
  malik: { atk: { heavy: 0.1 } },
  nour: { morale: 10 },
  yuki: { weather: { fog: 0.15, rain: 0.1 } },
  rafael: { atk: { infantry: 0.1 } },
  priya: { atk: { artillery: 0.1 } },
  mateo: { cooldown: { bomb: 1 } },
  sasha: { weather: { snow: 0.15 } },
};

export const perkOf = (heroId: string | undefined): HeroPerk => (heroId && HERO_PERKS[heroId]) || {};
