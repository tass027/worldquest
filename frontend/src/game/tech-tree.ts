/**
 * Technology tree (spec §4.7): permanent upgrades bought with gold. Each node has up to 3 levels and
 * optional prerequisites. Effects are plain multipliers consumed by the armory and battle engine.
 */
import type { UnitType } from '../data/countries';

export interface TechNode {
  id: string;
  branch: 'weapons' | 'army' | 'support';
  maxLevel: number;
  baseCost: number;
  requires: string[];
  /** Effect per level. */
  effect: Partial<Record<TechEffect, number>>;
  /** Column/row in the tree layout. */
  pos: [number, number];
}

export type TechEffect =
  | 'atk_infantry' | 'atk_armor' | 'atk_air' | 'atk_navy'
  | 'def_all' | 'supplies' | 'morale' | 'spy' | 'hero' | 'heal';

export type TechLevels = Record<string, number>;

export const TECH_TREE: TechNode[] = [
  { id: 'rifles', branch: 'weapons', maxLevel: 3, baseCost: 150, requires: [], effect: { atk_infantry: 0.08 }, pos: [0, 0] },
  { id: 'optics', branch: 'weapons', maxLevel: 3, baseCost: 220, requires: ['rifles'], effect: { atk_infantry: 0.05, spy: 0.05 }, pos: [0, 1] },
  { id: 'munitions', branch: 'weapons', maxLevel: 3, baseCost: 300, requires: ['optics'], effect: { atk_armor: 0.06, atk_air: 0.06, atk_navy: 0.06 }, pos: [0, 2] },
  { id: 'plating', branch: 'army', maxLevel: 3, baseCost: 200, requires: [], effect: { atk_armor: 0.08, def_all: 0.03 }, pos: [1, 0] },
  { id: 'avionics', branch: 'army', maxLevel: 3, baseCost: 260, requires: ['plating'], effect: { atk_air: 0.1 }, pos: [1, 1] },
  { id: 'naval', branch: 'army', maxLevel: 3, baseCost: 260, requires: ['plating'], effect: { atk_navy: 0.1 }, pos: [1, 2] },
  { id: 'logistics', branch: 'support', maxLevel: 3, baseCost: 160, requires: [], effect: { supplies: 0.1 }, pos: [2, 0] },
  { id: 'medicine', branch: 'support', maxLevel: 3, baseCost: 200, requires: ['logistics'], effect: { heal: 0.1, morale: 0.04 }, pos: [2, 1] },
  { id: 'command', branch: 'support', maxLevel: 3, baseCost: 340, requires: ['medicine'], effect: { hero: 0.15, morale: 0.05 }, pos: [2, 2] },
];

export const TECH_BY_ID = Object.fromEntries(TECH_TREE.map((n) => [n.id, n]));

export function techCost(node: TechNode, currentLevel: number): number {
  return Math.round(node.baseCost * Math.pow(1.6, currentLevel));
}

export function canUpgrade(levels: TechLevels, id: string, gold: number): boolean {
  const node = TECH_BY_ID[id];
  if (!node) return false;
  const lvl = levels[id] ?? 0;
  if (lvl >= node.maxLevel) return false;
  if (!node.requires.every((r) => (levels[r] ?? 0) >= 1)) return false;
  return gold >= techCost(node, lvl);
}

/** Sum of an effect across all researched levels. */
export function techBonus(levels: TechLevels, effect: TechEffect): number {
  let total = 0;
  for (const node of TECH_TREE) total += (node.effect[effect] ?? 0) * (levels[node.id] ?? 0);
  return total;
}

export function attackMultiplier(levels: TechLevels, unit: UnitType): number {
  return 1 + techBonus(levels, `atk_${unit}` as TechEffect);
}
