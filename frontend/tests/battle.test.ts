import { describe, expect, it } from 'vitest';
import { getCountry } from '../src/data/countries';
import { armyPower, enemyPower, armyCost, canAdd, budgetCap, DEFAULT_ARMY } from '../src/game/armory';
import { canUpgrade, techCost, TECH_BY_ID } from '../src/game/tech-tree';

describe('armory and tech', () => {
  it('computes power and respects the budget', () => {
    const c = getCountry('ITA');
    expect(armyPower(DEFAULT_ARMY, {}).total).toBeGreaterThan(0);
    expect(enemyPower(c).total).toBeGreaterThan(0);
    expect(armyCost(DEFAULT_ARMY)).toBe(6 * 50 + 150);
    const full = { ...DEFAULT_ARMY, units: { infantry: 8, armor: 8, air: 8, navy: 8 } };
    expect(canAdd(full, 'navy', budgetCap(c))).toBe(false);
  });

  it('tech upgrades need gold and prerequisites', () => {
    expect(canUpgrade({}, 'optics', 10000)).toBe(false);
    expect(canUpgrade({ rifles: 1 }, 'optics', 10000)).toBe(true);
    expect(canUpgrade({}, 'rifles', 10)).toBe(false);
    expect(techCost(TECH_BY_ID.rifles, 1)).toBeGreaterThan(techCost(TECH_BY_ID.rifles, 0));
  });
});
