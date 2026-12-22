/**
 * Warfront turn-based battle engine. Deterministic for a seed (tests and possible server replay).
 *
 * A round = the player's optional ability + one action (attack / defend / advance / retreat), then the
 * enemy's answer. Distance (3 far … 1 close) gates which units can fire (unit range ≥ distance).
 * Damage = Σ attacker count × atk × mods × advantage share ÷ (defender def × mods) × lethality.
 * Morale (0–100) scales damage and drops with casualties; a side is routed at ≤ 20 % of its starting
 * units or 0 morale. Objectives: defeat the enemy army, hold the strategic point (3 rounds at close
 * range while not outmatched), keep losses under 30 % (bonus). Every round emits events the battle
 * screen turns into animations and feedback.
 */
import { createRng, type Rng } from '../../core/rng';
import {
  WF, ARMOR, attackMod, defenseMod, moraleFactor, streakBonus, startMorale, totalUnits, unitWeight, levelMult,
  type Battlefield, type Loadout,
} from './rules';
import { chooseEnemyMove, type EnemyMemory } from './enemy';
import type { HeroPerk } from './perks';
import { WF_UNITS, zeroCounts, type Counts, type WfAbility, type WfAction, type WfFormation, type WfSide, type WfUnit, type WfWeapon } from './types';

export interface WfSideState {
  units: Counts;
  start: Counts;
  morale: number;
  formation: WfFormation;
  weapon: WfWeapon | null;
  abilities: WfAbility[];
  cooldowns: Partial<Record<WfAbility | WfAction, number>>;
  shieldTurns: number;
  defending: boolean;
  retreating: boolean;
  lastAction: WfAction | null;
}

export type WfEvent =
  | { kind: 'fire'; side: WfSide; action: WfAction; shooters: WfUnit[]; losses: Counts; total: number }
  | { kind: 'ability'; side: WfSide; ability: WfAbility; losses?: Counts; restored?: Counts; total?: number }
  | { kind: 'move'; side: WfSide; action: 'advance' | 'retreat'; distance: number }
  | { kind: 'defend'; side: WfSide }
  | { kind: 'hold'; progress: number }
  | { kind: 'objective'; id: ObjectiveId }
  | { kind: 'morale'; side: WfSide; delta: number }
  | { kind: 'decisive'; side: WfSide }
  | { kind: 'end'; result: WfResult };

export type ObjectiveId = 'defeat' | 'hold' | 'losses';
export type WfResult = 'win' | 'lose' | 'withdrawn' | null;

export interface WfState {
  turn: number;
  distance: number;
  hold: number;
  player: WfSideState;
  enemy: WfSideState;
  objectives: Record<ObjectiveId, boolean>;
  result: WfResult;
  log: WfEvent[];
}

export interface WfSetup {
  seed: number;
  field: Battlefield;
  loadout: Loadout;
  enemy: { units: Counts; abilities: WfAbility[]; formation?: WfFormation };
  streak: number;
  /** The player's hero perk (game/warfront/perks.ts). */
  perk?: HeroPerk;
}

export interface WfRewards { gold: number; xp: number; gems: number; card: boolean }

const C = WF.combat;

function side(units: Counts, o: { morale: number; formation: WfFormation; weapon: WfWeapon | null; abilities: WfAbility[] }): WfSideState {
  return { units: { ...units }, start: { ...units }, ...o, cooldowns: {}, shieldTurns: 0, defending: false, retreating: false, lastAction: null };
}

export class WarfrontBattle {
  readonly state: WfState;
  readonly field: Battlefield;
  private rng: Rng;
  private streak: number;
  private perk: HeroPerk;
  private memory: EnemyMemory = { playerActions: [] };
  private roundStart = 0;

  constructor(setup: WfSetup) {
    this.rng = createRng(setup.seed);
    this.field = setup.field;
    this.streak = setup.streak;
    this.perk = setup.perk ?? {};
    const L = setup.loadout;
    this.state = {
      turn: 1,
      distance: C.startDistance,
      hold: 0,
      player: side(L.units, { morale: Math.min(100, startMorale(setup.streak) + (setup.perk?.morale ?? 0)), formation: L.formation, weapon: L.weapon, abilities: L.abilities.slice(0, WF.maxAbilities) }),
      enemy: side(setup.enemy.units, { morale: C.enemyStartMorale, formation: setup.enemy.formation ?? 'balanced', weapon: null, abilities: setup.enemy.abilities }),
      objectives: { defeat: false, hold: false, losses: true },
      result: null,
      log: [],
    };
  }

  // ---------- Queries used by the UI ----------

  /** Whether `side` may use `action` now (cooldowns, distance limits). */
  canAct(action: WfAction, s: WfSide = 'player'): boolean {
    if (this.state.result) return false;
    const st = this.state[s];
    if ((st.cooldowns[action] ?? 0) > 0) return false;
    if (action === 'advance' && this.state.distance <= 1) return false;
    if (action === 'attack' && this.firePower(s) <= 0) return false;
    return true;
  }

  canUse(ability: WfAbility, s: WfSide = 'player'): boolean {
    const st = this.state[s];
    return !this.state.result && st.abilities.includes(ability) && (st.cooldowns[ability] ?? 0) <= 0;
  }

  cooldown(id: WfAbility | WfAction, s: WfSide = 'player'): number {
    return this.state[s].cooldowns[id] ?? 0;
  }

  /** Units of `s` that can fire at the current distance. */
  inRange(s: WfSide): WfUnit[] {
    return WF_UNITS.filter((u) => this.state[s].units[u] > 0 && WF.units[u].range >= this.state.distance);
  }

  /** Raw fire power of a side at the current distance (used by the opponent and to gate Attack). */
  firePower(s: WfSide): number {
    const st = this.state[s];
    return this.inRange(s).reduce((sum, u) => sum + st.units[u] * WF.units[u].atk * attackMod(u, this.field, st.weapon), 0)
      * WF.formations[st.formation].atk * moraleFactor(st.morale);
  }

  /** Current fighting strength (count × weight) of a side. */
  strength(s: WfSide): number {
    return WF_UNITS.reduce((sum, u) => sum + this.state[s].units[u] * unitWeight(u), 0);
  }

  ratio(s: WfSide): number {
    const st = this.state[s];
    return totalUnits(st.units) / Math.max(1, totalUnits(st.start));
  }

  // ---------- Turn ----------

  /** Plays the player's round (optional ability, then action) and the enemy's answer. Returns new events. */
  play(action: WfAction, ability: WfAbility | null = null): WfEvent[] {
    const from = this.state.log.length;
    this.roundStart = from;
    if (this.state.result) return [];
    if (ability && this.canUse(ability)) this.useAbility('player', ability);
    if (!this.state.result) {
      if (!this.canAct(action)) action = 'defend';
      this.memory.playerActions.push(action);
      this.doAction('player', action);
    }
    if (!this.state.result) {
      const mv = chooseEnemyMove(this, this.memory, this.rng);
      if (mv.ability && this.canUse(mv.ability, 'enemy')) this.useAbility('enemy', mv.ability);
      if (!this.state.result) this.doAction('enemy', this.canAct(mv.action, 'enemy') ? mv.action : 'defend');
    }
    if (!this.state.result) this.endRound();
    return this.state.log.slice(from);
  }

  private emit(e: WfEvent): void {
    this.state.log.push(e);
  }

  private other(s: WfSide): WfSide {
    return s === 'player' ? 'enemy' : 'player';
  }

  private doAction(s: WfSide, action: WfAction): void {
    const st = this.state[s];
    const a = WF.actions[action];
    st.defending = action === 'defend';
    st.retreating = action === 'retreat';
    st.lastAction = action;
    if (a.cooldown) st.cooldowns[action] = a.cooldown + 1; // +1: decremented at end of this round
    if (action === 'defend') {
      this.emit({ kind: 'defend', side: s });
      this.moraleDelta(s, a.morale ?? 0);
      return;
    }
    if (action === 'retreat') {
      if (s === 'player' && this.state.distance >= C.startDistance) {
        this.finish('withdrawn');
        return;
      }
      this.state.distance = Math.min(C.startDistance, this.state.distance + 1);
      this.state.hold = 0;
      this.emit({ kind: 'move', side: s, action: 'retreat', distance: this.state.distance });
      this.moraleDelta(s, a.morale ?? 0);
      return;
    }
    if (action === 'advance') {
      this.state.distance = Math.max(1, this.state.distance - 1);
      this.emit({ kind: 'move', side: s, action: 'advance', distance: this.state.distance });
    }
    this.fire(s, action, a.fire);
  }

  /** Resolves fire from side `s` against the other side. */
  private fire(s: WfSide, action: WfAction, scale: number): void {
    if (scale <= 0) return;
    const att = this.state[s];
    const def = this.state[this.other(s)];
    const shooters = this.inRange(s);
    if (!shooters.length) return;
    const losses = zeroCounts();
    const defTotal = totalUnits(def.units);
    if (defTotal <= 0) return;
    const variance = 1 + (this.rng() * 2 - 1) * C.variance;
    const common = scale * WF.formations[att.formation].atk * moraleFactor(att.morale) * variance * (s === 'player' ? 1 + streakBonus(this.streak) : 1);
    for (const u of shooters) {
      const perkAtk = s === 'player' ? 1 + (this.perk.atk?.[u] ?? 0) : 1;
      const volley = att.units[u] * WF.units[u].atk * attackMod(u, this.field, att.weapon) * perkAtk * common;
      // Fire is spread over targets in proportion to their numbers; damage scales with the advantage.
      for (const d of WF_UNITS) {
        if (!def.units[d]) continue;
        let adv = WF.advantage[u][d];
        if (att.weapon && ARMOR.includes(d)) adv *= WF.weapons[att.weapon].vsArmor?.[u] ?? 1;
        const share = def.units[d] / defTotal;
        losses[d] += (volley * share * adv) / this.defense(this.other(s), d);
      }
    }
    this.applyLosses(this.other(s), losses, C.lethality);
    const total = WF_UNITS.reduce((a, d) => a + losses[d], 0);
    this.emit({ kind: 'fire', side: s, action, shooters, losses, total });
  }

  /** Effective defense of one unit of type d for side s this round. */
  private defense(s: WfSide, d: WfUnit): number {
    const st = this.state[s];
    let v = WF.units[d].def * defenseMod(d, this.field, st.weapon, s === 'player') * WF.formations[st.formation].def;
    if (s === 'player') v *= 1 + (this.perk.weather?.[this.field.weather] ?? 0);
    if (st.defending) v *= WF.actions.defend.def ?? 1;
    if (st.retreating) {
      v /= WF.actions.retreat.incoming ?? 1;
      if (st.weapon) v *= 1 + (WF.weapons[st.weapon].retreatCover ?? 0);
    }
    if (st.shieldTurns > 0) v /= WF.abilities.shield.reduction ?? 1;
    return v;
  }

  /** Scales raw losses by lethality, caps at the units present, updates morale. Mutates `raw` to final. */
  private applyLosses(s: WfSide, raw: Counts, k: number): void {
    const st = this.state[s];
    const before = totalUnits(st.units);
    for (const u of WF_UNITS) {
      const l = Math.min(st.units[u], Math.round(raw[u] * k));
      raw[u] = l;
      st.units[u] -= l;
    }
    const lost = WF_UNITS.reduce((a, u) => a + raw[u], 0);
    if (before > 0 && lost > 0) {
      const frac = lost / before;
      this.moraleDelta(s, -frac * C.moraleLossPerCasualty * WF.formations[st.formation].moraleLoss);
      if (frac > 0.18) this.emit({ kind: 'decisive', side: this.other(s) });
    }
  }

  private moraleDelta(s: WfSide, delta: number): void {
    if (!delta) return;
    const st = this.state[s];
    const before = st.morale;
    st.morale = Math.max(0, Math.min(100, st.morale + delta));
    if (Math.round(st.morale - before)) this.emit({ kind: 'morale', side: s, delta: Math.round(st.morale - before) });
  }

  private useAbility(s: WfSide, ab: WfAbility): void {
    const st = this.state[s];
    const def = WF.abilities[ab];
    const cut = s === 'player' ? this.perk.cooldown?.[ab] ?? 0 : 0;
    st.cooldowns[ab] = Math.max(1, def.cooldown - cut) + 1;
    const foe = this.other(s);
    if (ab === 'shield') {
      st.shieldTurns = (def.turns ?? 2) + 1;
      this.emit({ kind: 'ability', side: s, ability: ab });
      return;
    }
    if (ab === 'heal') {
      const restored = zeroCounts();
      for (const u of ['infantry', 'sniper', 'heavy'] as WfUnit[]) {
        restored[u] = Math.round((st.start[u] - st.units[u]) * (def.restore ?? 0));
        st.units[u] += restored[u];
      }
      this.emit({ kind: 'ability', side: s, ability: ab, restored, total: WF_UNITS.reduce((a, u) => a + restored[u], 0) });
      this.moraleDelta(s, def.morale ?? 0);
      return;
    }
    // Air support and bombardment: fixed-power strikes that ignore range.
    const fo = this.state[foe];
    const losses = zeroCounts();
    const prefers = def.prefers ?? [];
    let wsum = 0;
    for (const u of WF_UNITS) wsum += fo.units[u] * (prefers.includes(u) ? 2 : 1);
    if (wsum > 0) {
      const dmg = (def.damage ?? 0) * 10 * moraleFactor(st.morale);
      for (const u of WF_UNITS) {
        if (!fo.units[u]) continue;
        const share = (fo.units[u] * (prefers.includes(u) ? 2 : 1)) / wsum;
        losses[u] = (dmg * share * (prefers.includes(u) ? 1.5 : 1)) / this.defense(foe, u);
      }
    }
    this.applyLosses(foe, losses, C.lethality);
    this.emit({ kind: 'ability', side: s, ability: ab, losses, total: WF_UNITS.reduce((a, u) => a + losses[u], 0) });
    if (def.morale) this.moraleDelta(foe, def.morale);
  }

  private endRound(): void {
    const S = this.state;
    // The side that inflicted more losses this round gains morale.
    const round = S.log.slice(this.roundStart);
    const dealt = { player: 0, enemy: 0 };
    for (const e of round) if ((e.kind === 'fire' || e.kind === 'ability') && 'total' in e && e.total) dealt[e.side] += e.total;
    if (dealt.player !== dealt.enemy) this.moraleDelta(dealt.player > dealt.enemy ? 'player' : 'enemy', C.moraleWinRound);
    // Strategic point: held at close range when not clearly outmatched.
    if (S.distance === 1 && !S.player.retreating && this.strength('player') >= this.strength('enemy') * C.holdPowerRatio) {
      S.hold += 1;
      this.emit({ kind: 'hold', progress: S.hold });
      if (S.hold >= C.holdTurns && !S.objectives.hold) { S.objectives.hold = true; this.emit({ kind: 'objective', id: 'hold' }); }
    }
    const lossRatio = 1 - this.ratio('player');
    S.objectives.losses = lossRatio < WF.rewards.lowLossObjective;
    for (const s of ['player', 'enemy'] as WfSide[]) {
      const st = S[s];
      for (const k of Object.keys(st.cooldowns) as (WfAbility | WfAction)[]) st.cooldowns[k] = Math.max(0, (st.cooldowns[k] ?? 0) - 1);
      if (st.shieldTurns > 0) st.shieldTurns -= 1;
    }
    if (this.ratio('enemy') <= C.routThreshold || S.enemy.morale <= 0) {
      S.objectives.defeat = true;
      this.emit({ kind: 'objective', id: 'defeat' });
      this.finish('win');
      return;
    }
    if (S.objectives.hold) { this.finish('win'); return; }
    if (this.ratio('player') <= C.routThreshold || S.player.morale <= 0) { this.finish('lose'); return; }
    S.turn += 1;
    if (S.turn > C.maxTurns) this.finish('lose');
  }

  private finish(r: WfResult): void {
    this.state.result = r;
    this.emit({ kind: 'end', result: r });
  }

  /** Units lost by the player since the start (permanent losses). */
  losses(s: WfSide = 'player'): Counts {
    const out = zeroCounts();
    for (const u of WF_UNITS) out[u] = Math.max(0, this.state[s].start[u] - this.state[s].units[u]);
    return out;
  }

  /** Rewards for the outcome; `country` scales them by level. */
  rewards(country: { level: 1 | 2 | 3; boss: boolean }, hasCard: boolean): WfRewards {
    const R = WF.rewards;
    if (this.state.result !== 'win') return { gold: 0, xp: R.loseXp, gems: R.loseGems, card: false };
    const m = levelMult(country);
    const done = (Object.values(this.state.objectives) as boolean[]).filter(Boolean).length;
    const flawless = 1 - this.ratio('player') < R.flawlessLoss;
    return {
      gold: Math.round(R.winGold * m + R.objectiveGold * done),
      xp: Math.round(R.winXp * m),
      gems: R.winGems + R.gemsPerObjective * done + (flawless ? R.flawlessGems : 0),
      card: !hasCard,
    };
  }
}
