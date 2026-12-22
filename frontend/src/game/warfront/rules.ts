/**
 * Warfront rules: typed access to data/warfront.json plus the pure formulas shared by the pre-battle
 * screen, the battle engine and the opponent — modifiers, the power formula shown in Battle Info, army
 * capacity and recruiting, enemy army generation and adaptation. No DOM; fully unit-tested.
 * The formulas are documented in docs/battle-rules.md.
 */
import raw from '../../data/warfront.json';
import type { Country } from '../../data/countries';
import {
  WF_UNITS, zeroCounts, type Counts, type WfAbility, type WfFormation, type WfTerrain, type WfUnit, type WfWeapon, type WfWeather,
} from './types';

interface UnitStat { atk: number; def: number; speed: number; range: number; cost: number; unlock: number }
interface WeaponDef { unlock: number; atk?: Partial<Record<WfUnit, number>>; def?: Partial<Record<WfUnit, number>>; vsArmor?: Partial<Record<WfUnit, number>>; retreatCover?: number }
interface AbilityDef { unlock: number; cooldown: number; damage?: number; prefers?: WfUnit[]; turns?: number; reduction?: number; restore?: number; morale?: number }

export interface WarfrontConfig {
  units: Record<WfUnit, UnitStat>;
  advantage: Record<WfUnit, Record<WfUnit, number>>;
  terrain: Record<WfTerrain, { defense: number; atk: Partial<Record<WfUnit, number>> }>;
  weather: Record<WfWeather, Partial<Record<WfUnit, number>>>;
  settingTerrain: Record<string, WfTerrain>;
  formations: Record<WfFormation, { atk: number; def: number; moraleLoss: number }>;
  weapons: Record<WfWeapon, WeaponDef>;
  abilities: Record<WfAbility, AbilityDef>;
  maxAbilities: number;
  actions: Record<'attack' | 'defend' | 'advance' | 'retreat', { cooldown: number; fire: number; def?: number; morale?: number; incoming?: number }>;
  combat: Record<string, number>;
  army: { start: Counts; capacityBase: number; capacityPerLevel: number; capacityMax: number; recruitStep: number; minimumInfantry: number };
  enemy: { powerPerEnemyPower: number; familyToUnits: Record<string, Partial<Record<WfUnit, number>>>; adaptShare: number };
  rewards: Record<string, number>;
  power: { weightDivisor: number };
}

export const WF: WarfrontConfig = raw as unknown as WarfrontConfig;

/** What the player brings into a battle. */
export interface Loadout {
  units: Counts;
  weapon: WfWeapon;
  abilities: WfAbility[];
  formation: WfFormation;
}

export interface Battlefield { terrain: WfTerrain; weather: WfWeather }

export const ARMOR: WfUnit[] = ['tank', 'heavy'];

/** Unit "weight": how much one unit is worth in power, relative to infantry (= 1). */
export function unitWeight(u: WfUnit): number {
  return (WF.units[u].atk + WF.units[u].def) / WF.power.weightDivisor;
}

export function totalUnits(c: Counts): number {
  return WF_UNITS.reduce((s, u) => s + c[u], 0);
}

/** Attack multiplier of unit `u` from terrain, weather and the chosen weapon doctrine. */
export function attackMod(u: WfUnit, field: Battlefield, weapon: WfWeapon | null): number {
  let m = (WF.terrain[field.terrain].atk[u] ?? 1) * (WF.weather[field.weather][u] ?? 1);
  if (weapon) m *= WF.weapons[weapon].atk?.[u] ?? 1;
  return m;
}

/** Defense multiplier of unit `u` (terrain bonus only for the side that holds the ground: the player). */
export function defenseMod(u: WfUnit, field: Battlefield, weapon: WfWeapon | null, holdsGround: boolean): number {
  let m = holdsGround ? 1 + WF.terrain[field.terrain].defense : 1;
  if (weapon) m *= WF.weapons[weapon].def?.[u] ?? 1;
  return m;
}

export function moraleFactor(morale: number): number {
  return 0.5 + 0.5 * Math.max(0, Math.min(100, morale)) / 100;
}

export function streakBonus(streak: number): number {
  return Math.min(Math.max(0, streak), WF.combat.streakBonusCap) * WF.combat.streakBonusPerPoint;
}

export interface PowerBreakdown {
  base: number;
  terrain: number; // multiplier from terrain + weather + weapon, averaged by weight
  formation: number;
  morale: number;
  streak: number;
  total: number;
}

/**
 * Power shown in Battle Info:
 *   base  = Σ count × weight
 *   total = Σ count × weight × ½(atkMod + defMod) × ½(formation.atk + formation.def) × moraleFactor × (1 + streak)
 */
export function armyPower(units: Counts, o: { field: Battlefield; weapon: WfWeapon | null; formation: WfFormation; morale: number; streak: number; holdsGround: boolean }): PowerBreakdown {
  let base = 0;
  let mod = 0;
  for (const u of WF_UNITS) {
    const w = units[u] * unitWeight(u);
    base += w;
    mod += w * (attackMod(u, o.field, o.weapon) + defenseMod(u, o.field, o.weapon, o.holdsGround)) / 2;
  }
  const terrain = base > 0 ? mod / base : 1;
  const f = WF.formations[o.formation];
  const formation = (f.atk + f.def) / 2;
  const morale = moraleFactor(o.morale);
  const streak = streakBonus(o.streak);
  return { base, terrain, formation, morale, streak, total: Math.round(base * terrain * formation * morale * (1 + streak)) };
}

export function startMorale(streak: number): number {
  return Math.min(100, WF.combat.playerStartMorale + Math.min(streak, WF.combat.streakBonusCap) * WF.combat.playerMoralePerStreak);
}

// ---------- Army management ----------

export function capacity(level: number): number {
  return Math.min(WF.army.capacityMax, WF.army.capacityBase + WF.army.capacityPerLevel * Math.max(1, level));
}

/** Gold to recruit `n` units of type `u` (cost is per 100). */
export function recruitCost(u: WfUnit, n: number = WF.army.recruitStep): number {
  return Math.round((WF.units[u].cost * n) / 100);
}

export function isUnlocked(kind: 'weapon' | 'ability', id: WfWeapon | WfAbility, level: number): boolean {
  const def = kind === 'weapon' ? WF.weapons[id as WfWeapon] : WF.abilities[id as WfAbility];
  return level >= def.unlock;
}

/** Applies permanent losses after a battle, keeping a minimum garrison so the campaign never soft-locks. */
export function applyLosses(owned: Counts, losses: Counts): Counts {
  const out = zeroCounts();
  for (const u of WF_UNITS) out[u] = Math.max(0, Math.round(owned[u] - losses[u]));
  out.infantry = Math.max(out.infantry, WF.army.minimumInfantry);
  return out;
}

/** Clamps a deployment to what is owned and to the capacity, trimming the last types first. */
export function clampDeployment(deployed: Counts, owned: Counts, cap: number): Counts {
  const out = zeroCounts();
  let left = cap;
  for (const u of WF_UNITS) {
    out[u] = Math.max(0, Math.min(deployed[u], owned[u], left));
    left -= out[u];
  }
  return out;
}

// ---------- Battlefield and enemy ----------

export function battlefieldFor(c: Pick<Country, 'setting' | 'id'>, weatherIndex = 0): Battlefield {
  const terrain = WF.settingTerrain[c.setting] ?? 'open';
  const weathers: WfWeather[] = ['clear', 'clear', 'rain', 'fog'];
  if (terrain === 'desert') weathers.push('sandstorm');
  if (c.setting === 'plains' || c.setting === 'mountain') weathers.push('snow');
  return { terrain, weather: weathers[weatherIndex % weathers.length] };
}

/** Base enemy army: its power target comes from the country's `enemyPower`, split by its strengths. */
export function enemyArmy(c: Pick<Country, 'enemyPower' | 'strength' | 'level' | 'boss'>, difficulty = 1): Counts {
  const target = c.enemyPower * WF.enemy.powerPerEnemyPower * difficulty;
  const shares: Partial<Record<WfUnit, number>> = {};
  let sum = 0;
  for (const [family, split] of Object.entries(WF.enemy.familyToUnits)) {
    const s = (c.strength as Record<string, number>)[family] ?? 1;
    for (const [u, k] of Object.entries(split) as [WfUnit, number][]) {
      shares[u] = (shares[u] ?? 0) + s * k;
      sum += s * k;
    }
  }
  // Convert the power share of each type into a head count.
  const out = zeroCounts();
  for (const u of WF_UNITS) out[u] = Math.round((((shares[u] ?? 0) / sum) * target) / unitWeight(u) / 10) * 10;
  return out;
}

/** The unit type that best counters `target` (highest advantage against it, excluding itself). */
export function counterOf(target: WfUnit): WfUnit {
  let best: WfUnit = 'infantry';
  let bv = -1;
  for (const u of WF_UNITS) {
    if (u === target) continue;
    const v = WF.advantage[u][target];
    if (v > bv) { bv = v; best = u; }
  }
  return best;
}

/** The player's dominant unit type by power share. */
export function dominantType(units: Counts): WfUnit {
  return WF_UNITS.reduce((a, b) => (units[b] * unitWeight(b) > units[a] * unitWeight(a) ? b : a));
}

/**
 * Enemy adaptation (spec: the opponent adapts to the player's composition): a share of the enemy's power is
 * re-assigned to the counter of the player's dominant type, keeping total power constant.
 */
export function adaptEnemy(base: Counts, player: Counts): Counts {
  const dom = dominantType(player);
  const counter = counterOf(dom);
  const out = { ...base };
  let moved = 0;
  for (const u of WF_UNITS) {
    if (u === counter) continue;
    const take = Math.round(out[u] * WF.enemy.adaptShare);
    out[u] -= take;
    moved += take * unitWeight(u);
  }
  out[counter] += Math.round(moved / unitWeight(counter));
  return out;
}

/** Abilities the enemy brings, chosen against the player's composition. */
export function enemyAbilities(player: Counts): WfAbility[] {
  const armor = ARMOR.reduce((s, u) => s + player[u] * unitWeight(u), 0);
  const total = WF_UNITS.reduce((s, u) => s + player[u] * unitWeight(u), 0) || 1;
  const ranged = (player.sniper * unitWeight('sniper') + player.artillery * unitWeight('artillery')) / total;
  const first: WfAbility = armor / total > 0.3 ? 'air' : 'bomb';
  const second: WfAbility = ranged > 0.3 ? 'shield' : 'heal';
  return [first, second];
}

/** Rewards multiplier for country level and bosses. */
export function levelMult(c: Pick<Country, 'level' | 'boss'>): number {
  return 1 + (c.level - 1) * WF.rewards.levelMult + (c.boss ? WF.rewards.bossMult : 0);
}
