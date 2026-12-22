/**
 * Warfront enemy. Scores each action from the battlefield state and adapts to the player's habits:
 *  - closes distance when the player out-ranges it, holds when it out-ranges the player;
 *  - defends or falls back when its morale is low, pushes when the player is weak;
 *  - punishes repeated player patterns (turtling → bombardment, retreating → advance);
 *  - uses its abilities when they pay off (air support vs armour, shield before a big volley, heal after losses).
 * Composition-level adaptation happens before the battle (rules.adaptEnemy / enemyAbilities).
 */
import type { Rng } from '../../core/rng';
import type { WarfrontBattle } from './engine';
import { ARMOR, totalUnits } from './rules';
import { WF_ACTIONS, type WfAbility, type WfAction } from './types';

export interface EnemyMemory { playerActions: WfAction[] }

export function scoreEnemyActions(b: WarfrontBattle, mem: EnemyMemory): Record<WfAction, number> {
  const s = b.state;
  const myFire = b.firePower('enemy');
  const theirFire = b.firePower('player');
  const recent = mem.playerActions.slice(-3);
  const count = (a: WfAction) => recent.filter((x) => x === a).length;
  const score: Record<WfAction, number> = { attack: 0, defend: 0, advance: 0, retreat: -5 };
  score.attack = myFire > 0 ? 3 + (myFire >= theirFire ? 2 : 0) : -10;
  if (s.distance > 1) score.advance = theirFire > myFire ? 4 : 1;
  if (count('retreat') >= 1) score.advance += 2; // chase a retreating player
  if (count('defend') >= 2) score.attack += 1; // a turtling player invites pressure
  if (s.enemy.morale < 30) { score.defend += 4; score.retreat += 3; }
  if (s.player.morale < 35 || b.ratio('player') < 0.45) score.attack += 2;
  if (s.hold >= 2) score.attack += 3; // contest the strategic point
  if (s.enemy.lastAction === 'defend') score.defend -= 3;
  return score;
}

export function chooseEnemyAbility(b: WarfrontBattle): WfAbility | null {
  const s = b.state;
  const can = (a: WfAbility) => b.canUse(a, 'enemy');
  const armorShare = ARMOR.reduce((t, u) => t + s.player.units[u], 0) / Math.max(1, totalUnits(s.player.units));
  if (can('heal') && b.ratio('enemy') < 0.7) return 'heal';
  if (can('air') && armorShare > 0.2) return 'air';
  if (can('bomb') && (s.player.lastAction === 'defend' || b.ratio('player') < 0.6 || s.turn >= 3)) return 'bomb';
  if (can('shield') && b.firePower('player') > b.firePower('enemy')) return 'shield';
  return null;
}

/** Picks the enemy's ability (optional) and action; small randomness keeps it from being predictable. */
export function chooseEnemyMove(b: WarfrontBattle, mem: EnemyMemory, rng: Rng): { action: WfAction; ability: WfAbility | null } {
  const scores = scoreEnemyActions(b, mem);
  let best: WfAction = 'defend';
  let bv = -Infinity;
  for (const a of WF_ACTIONS) {
    if (!b.canAct(a, 'enemy') || a === 'retreat' && b.state.distance >= 3) continue;
    const v = scores[a] + rng() * 1.2;
    if (v > bv) { bv = v; best = a; }
  }
  return { action: best, ability: chooseEnemyAbility(b) };
}
