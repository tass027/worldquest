/**
 * Armory (spec §4.2): unit catalogue, loadout slots, budget and power comparison.
 * Pure logic; the screen lives in ui/screens/armory.ts.
 */
import { UNIT_TYPES, type Country, type UnitType, strengths } from '../data/countries';
import { attackMultiplier, techBonus, type TechLevels } from './tech-tree';

export interface UnitSpec { type: UnitType; cost: number; atk: number; def: number; spd: number; max: number }

export const UNITS: Record<UnitType, UnitSpec> = {
  infantry: { type: 'infantry', cost: 50, atk: 6, def: 6, spd: 5, max: 8 },
  armor: { type: 'armor', cost: 150, atk: 14, def: 13, spd: 3, max: 8 },
  air: { type: 'air', cost: 220, atk: 17, def: 5, spd: 10, max: 8 },
  navy: { type: 'navy', cost: 260, atk: 15, def: 15, spd: 6, max: 8 },
};

export type LoadoutSlot = 'main' | 'antitank' | 'sniper' | 'grenades' | 'medkit';
export const LOADOUT_SLOTS: LoadoutSlot[] = ['main', 'antitank', 'sniper', 'grenades', 'medkit'];

/** Loadout bonuses: each equipped slot adds a targeted effect in battle. */
export const LOADOUT_EFFECTS: Record<LoadoutSlot, { cost: number; vs?: UnitType; bonus: number }> = {
  main: { cost: 0, bonus: 0.05 },
  antitank: { cost: 80, vs: 'armor', bonus: 0.2 },
  sniper: { cost: 70, vs: 'infantry', bonus: 0.15 },
  grenades: { cost: 40, bonus: 0.06 },
  medkit: { cost: 60, bonus: 0.0 },
};

export type Army = Record<UnitType, number>;
export interface ArmyConfig { units: Army; loadout: LoadoutSlot[]; allies: string[] }

export const emptyArmy = (): Army => ({ infantry: 0, armor: 0, air: 0, navy: 0 });
export const DEFAULT_ARMY: ArmyConfig = { units: { infantry: 6, armor: 1, air: 0, navy: 0 }, loadout: ['main'], allies: [] };

/** Budget cap for a deployment grows with the target level so late countries allow bigger armies. */
export function budgetCap(c: Country): number {
  return 1000 + c.level * 500 + (c.boss ? 300 : 0);
}

export function armyCost(cfg: ArmyConfig): number {
  const u = UNIT_TYPES.reduce((s, t) => s + cfg.units[t] * UNITS[t].cost, 0);
  const l = cfg.loadout.reduce((s, slot) => s + LOADOUT_EFFECTS[slot].cost, 0);
  return u + l;
}

/** Display scale so a typical mid-game army reads ~1,500 power (as in the armory mockup). */
export const POWER_SCALE = 5;

/** Base power of one unit of a family: attack + defence + half speed (initiative, not damage). */
export const basePower = (t: UnitType): number => UNITS[t].atk + UNITS[t].def + UNITS[t].spd * 0.5;

/** Power of one unit family including tech. */
export function unitPower(t: UnitType, count: number, tech: TechLevels): number {
  const s = UNITS[t];
  return count * POWER_SCALE * (s.atk * attackMultiplier(tech, t) + s.def * (1 + techBonus(tech, 'def_all')) + s.spd * 0.5);
}

export interface PowerBreakdown { land: number; air: number; sea: number; total: number }

export function armyPower(cfg: ArmyConfig, tech: TechLevels): PowerBreakdown {
  const land = unitPower('infantry', cfg.units.infantry, tech) + unitPower('armor', cfg.units.armor, tech);
  const air = unitPower('air', cfg.units.air, tech);
  const sea = unitPower('navy', cfg.units.navy, tech);
  const loadoutMult = 1 + cfg.loadout.reduce((s, slot) => s + LOADOUT_EFFECTS[slot].bonus, 0);
  const allyBonus = cfg.allies.length * 40;
  const total = Math.round((land + air + sea) * loadoutMult + allyBonus);
  return { land: Math.round(land), air: Math.round(air), sea: Math.round(sea), total };
}

/** Enemy army derived from the country's power budget and its strength profile. */
export function enemyArmy(c: Country, difficultyScale = 1): Army {
  const budget = c.enemyPower * difficultyScale;
  const weights = UNIT_TYPES.map((t) => c.strength[t]);
  const sum = weights.reduce((a, b) => a + b, 0);
  const army = emptyArmy();
  UNIT_TYPES.forEach((t, i) => {
    const share = (budget * weights[i]) / sum;
    army[t] = Math.max(0, Math.min(UNITS[t].max + 4, Math.round(share / (basePower(t) * POWER_SCALE * c.strength[t]))));
  });
  if (UNIT_TYPES.every((t) => army[t] === 0)) army.infantry = 2;
  return army;
}

export function enemyPower(c: Country, difficultyScale = 1): PowerBreakdown {
  const units = enemyArmy(c, difficultyScale);
  const mult = (t: UnitType) => c.strength[t];
  const p = (t: UnitType) => units[t] * basePower(t) * POWER_SCALE * mult(t);
  const land = p('infantry') + p('armor');
  return { land: Math.round(land), air: Math.round(p('air')), sea: Math.round(p('navy')), total: Math.round(land + p('air') + p('navy')) };
}

/** i18n key of the tip for this enemy: exploit their weakest family, avoid their strongest. */
export function enemyTip(c: Country): { strong: UnitType; weak: UnitType } {
  return strengths(c);
}

export function canAdd(cfg: ArmyConfig, t: UnitType, cap: number): boolean {
  return cfg.units[t] < UNITS[t].max && armyCost(cfg) + UNITS[t].cost <= cap;
}
