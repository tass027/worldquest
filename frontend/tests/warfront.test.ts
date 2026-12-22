/** Warfront rules engine: config integrity, modifiers, power formula, army management, opponent adaptation, battles. */
import { describe, expect, it } from 'vitest';
import { WarfrontBattle, type WfSetup } from '../src/game/warfront/engine';
import {
  WF, armyPower, attackMod, defenseMod, moraleFactor, streakBonus, capacity, recruitCost, applyLosses, clampDeployment,
  enemyArmy, adaptEnemy, counterOf, dominantType, enemyAbilities, battlefieldFor, totalUnits, isUnlocked,
} from '../src/game/warfront/rules';
import { scoreEnemyActions } from '../src/game/warfront/enemy';
import { WF_UNITS, WF_ABILITIES, WF_WEAPONS, zeroCounts, type Counts } from '../src/game/warfront/types';
import { COUNTRY_BY_ID, COUNTRIES } from '../src/data/countries';

const start = (): Counts => ({ ...WF.army.start });
const field = { terrain: 'urban' as const, weather: 'clear' as const };
const setup = (o: Partial<WfSetup> = {}): WfSetup => ({
  seed: 7, field, streak: 0,
  loadout: { units: start(), weapon: 'rifle', abilities: ['air', 'shield'], formation: 'balanced' },
  enemy: { units: enemyArmy(COUNTRY_BY_ID.TUN), abilities: ['bomb', 'heal'] },
  ...o,
});
const auto = (b: WarfrontBattle) => {
  let guard = 0;
  while (!b.state.result && guard++ < 50) {
    const ab = b.canUse('air') ? 'air' : null;
    b.play(b.firePower('player') < b.firePower('enemy') && b.canAct('advance') ? 'advance' : 'attack', ab);
  }
};

describe('config', () => {
  it('advantage matrix and stats cover every unit', () => {
    for (const a of WF_UNITS) {
      expect(WF.units[a].atk).toBeGreaterThan(0);
      for (const d of WF_UNITS) expect(WF.advantage[a][d]).toBeGreaterThan(0);
    }
    for (const w of WF_WEAPONS) expect(WF.weapons[w].unlock).toBeGreaterThanOrEqual(1);
    for (const ab of WF_ABILITIES) expect(WF.abilities[ab].cooldown).toBeGreaterThan(0);
  });
  it('every country setting maps to a terrain', () => {
    for (const c of COUNTRIES) expect(WF.terrain[battlefieldFor(c).terrain]).toBeDefined();
  });
});

describe('modifiers and power', () => {
  it('urban gives +20 % defense to the side holding the ground', () => {
    expect(defenseMod('infantry', field, null, true)).toBeCloseTo(1.2);
    expect(defenseMod('infantry', field, null, false)).toBe(1);
  });
  it('terrain, weather and weapon stack on attack', () => {
    expect(attackMod('tank', { terrain: 'urban', weather: 'rain' }, null)).toBeCloseTo(0.8 * 0.9);
    expect(attackMod('infantry', { terrain: 'open', weather: 'clear' }, 'rifle')).toBeCloseTo(0.9 * 1.15);
  });
  it('morale scales damage between 50 % and 100 %', () => {
    expect(moraleFactor(0)).toBe(0.5);
    expect(moraleFactor(100)).toBe(1);
  });
  it('quiz streak bonus is capped', () => {
    expect(streakBonus(5)).toBeCloseTo(0.1);
    expect(streakBonus(99)).toBeCloseTo(0.2);
  });
  it('power reacts live to units, formation and weapon', () => {
    const o = { field, weapon: 'rifle' as const, formation: 'balanced' as const, morale: 80, streak: 0, holdsGround: true };
    const p = armyPower(start(), o).total;
    expect(armyPower({ ...start(), tank: start().tank + 500 }, o).total).toBeGreaterThan(p);
    expect(armyPower(start(), { ...o, formation: 'offensive' }).total).toBeGreaterThan(p);
    expect(armyPower(start(), { ...o, morale: 20 }).total).toBeLessThan(p);
    expect(armyPower(zeroCounts(), o).total).toBe(0);
  });
});

describe('army management', () => {
  it('capacity grows with level up to the max', () => {
    expect(capacity(12)).toBe(10000);
    expect(capacity(1000)).toBe(WF.army.capacityMax);
  });
  it('recruit cost is per 100 units', () => {
    expect(recruitCost('infantry', 250)).toBe(50);
  });
  it('losses are permanent but a minimum garrison remains', () => {
    const after = applyLosses(start(), { ...start() });
    expect(after.infantry).toBe(WF.army.minimumInfantry);
    expect(after.tank).toBe(0);
  });
  it('deployment never exceeds owned units or capacity', () => {
    const d = clampDeployment({ ...start(), infantry: 99999 }, start(), 5000);
    expect(totalUnits(d)).toBeLessThanOrEqual(5000);
    expect(d.infantry).toBeLessThanOrEqual(start().infantry);
  });
  it('weapons and abilities unlock by level', () => {
    expect(isUnlocked('weapon', 'grenade', 1)).toBe(false);
    expect(isUnlocked('weapon', 'grenade', 5)).toBe(true);
    expect(isUnlocked('ability', 'bomb', 6)).toBe(true);
  });
});

describe('enemy adaptation', () => {
  it('enemy army grows with country strength', () => {
    expect(totalUnits(enemyArmy(COUNTRY_BY_ID.ARG))).toBeGreaterThan(totalUnits(enemyArmy(COUNTRY_BY_ID.TUN)));
  });
  it('counters the player dominant type', () => {
    const tanky = { ...zeroCounts(), tank: 5000, infantry: 500 };
    expect(dominantType(tanky)).toBe('tank');
    expect(counterOf('tank')).toBe('helicopter');
    const base = enemyArmy(COUNTRY_BY_ID.FRA);
    expect(adaptEnemy(base, tanky).helicopter).toBeGreaterThan(base.helicopter);
    expect(enemyAbilities(tanky)[0]).toBe('air');
  });
  it('opponent closes distance when out-ranged and presses a weakened player', () => {
    const b = new WarfrontBattle(setup({ enemy: { units: { ...zeroCounts(), infantry: 4000 }, abilities: [] } }));
    const s = scoreEnemyActions(b, { playerActions: [] });
    expect(s.advance).toBeGreaterThan(s.attack);
  });
});

describe('battle', () => {
  it('is deterministic for a seed', () => {
    const a = new WarfrontBattle(setup());
    const b = new WarfrontBattle(setup());
    auto(a); auto(b);
    expect(a.state.log).toEqual(b.state.log);
  });
  it('only units in range can fire at long distance', () => {
    const b = new WarfrontBattle(setup());
    expect(b.state.distance).toBe(3);
    expect(b.inRange('player').sort()).toEqual(['artillery', 'sniper']);
  });
  it('advance is disabled at close range; actions respect cooldowns', () => {
    const b = new WarfrontBattle(setup());
    b.play('advance'); b.play('advance');
    expect(b.state.distance).toBe(1);
    expect(b.canAct('advance')).toBe(false);
    b.play('defend');
    expect(b.canAct('defend')).toBe(false);
  });
  it('abilities go on cooldown and shield reduces incoming losses', () => {
    const plain = new WarfrontBattle(setup());
    const shielded = new WarfrontBattle(setup());
    plain.play('attack');
    shielded.play('attack', 'shield');
    expect(shielded.canUse('shield')).toBe(false);
    expect(shielded.cooldown('shield')).toBe(WF.abilities.shield.cooldown);
    const lost = (b: WarfrontBattle) => totalUnits(b.losses());
    expect(lost(shielded)).toBeLessThan(lost(plain));
  });
  it('retreating at maximum distance withdraws from battle', () => {
    const b = new WarfrontBattle(setup());
    b.play('retreat');
    expect(b.state.result).toBe('withdrawn');
  });
  it('the starting army beats the first country and earns gems', () => {
    const b = new WarfrontBattle(setup());
    auto(b);
    expect(b.state.result).toBe('win');
    expect(b.state.objectives.defeat || b.state.objectives.hold).toBe(true);
    const r = b.rewards(COUNTRY_BY_ID.TUN, false);
    expect(r.gems).toBeGreaterThanOrEqual(WF.rewards.winGems);
    expect(r.card).toBe(true);
  });
  it('a much stronger enemy wins and losing still pays a little', () => {
    const huge = Object.fromEntries(WF_UNITS.map((u) => [u, 6000])) as Counts;
    const b = new WarfrontBattle(setup({ enemy: { units: huge, abilities: ['bomb', 'air'] } }));
    auto(b);
    expect(b.state.result).toBe('lose');
    expect(b.rewards(COUNTRY_BY_ID.TUN, false)).toEqual({ gold: 0, xp: WF.rewards.loseXp, gems: WF.rewards.loseGems, card: false });
  });
  it('morale never leaves 0..100 and units never go negative', () => {
    const b = new WarfrontBattle(setup({ seed: 99 }));
    auto(b);
    for (const s of ['player', 'enemy'] as const) {
      expect(b.state[s].morale).toBeGreaterThanOrEqual(0);
      expect(b.state[s].morale).toBeLessThanOrEqual(100);
      for (const u of WF_UNITS) expect(b.state[s].units[u]).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('enemy commander portraits', () => {
  it('gives each country a stable painted commander', async () => {
    const { enemyCommanderKey, hasAsset } = await import('../src/ui/ds/assets');
    const a = enemyCommanderKey('TN');
    expect(a).toBe(enemyCommanderKey('TN'));
    expect(hasAsset(a)).toBe(true);
    const picked = new Set(['TN', 'IT', 'FR', 'JP', 'BR', 'EG', 'CA', 'IN', 'MX', 'KE'].map(enemyCommanderKey));
    expect(picked.size).toBeGreaterThan(3);
  });
});

describe('hero perks', () => {
  it('every painted hero has a perk with a text in all languages', async () => {
    const { HERO_PERKS } = await import('../src/game/warfront/perks');
    const heroes = (await import('../src/data/heroes.json')).default.heroes as { id: string }[];
    for (const l of ['en', 'fr', 'it', 'ar']) {
      const dict = (await import(`../src/locales/${l}.json`)).default as { hs: { perk: Record<string, string> } };
      for (const hero of heroes) {
        expect(HERO_PERKS[hero.id], hero.id).toBeDefined();
        expect(dict.hs.perk[hero.id], `${l} ${hero.id}`).toBeTruthy();
      }
    }
  });
  it('morale, cooldown and attack perks change the battle', () => {
    const base = new WarfrontBattle(setup());
    const nour = new WarfrontBattle(setup({ perk: { morale: 10 } }));
    expect(nour.state.player.morale).toBe(Math.min(100, base.state.player.morale + 10));
    const kenji = new WarfrontBattle(setup({ perk: { cooldown: { air: 1 } } }));
    base.play('attack', 'air'); kenji.play('attack', 'air');
    expect(kenji.cooldown('air')).toBe(base.cooldown('air') - 1);
    const a = new WarfrontBattle(setup());
    const b = new WarfrontBattle(setup({ perk: { atk: { infantry: 0.5, sniper: 0.5, heavy: 0.5, tank: 0.5, artillery: 0.5, helicopter: 0.5 } } }));
    a.play('attack'); b.play('attack');
    const dealt = (x: WarfrontBattle) => x.state.log.filter((e) => e.kind === 'fire' && e.side === 'player').reduce((s, e) => s + (e.kind === 'fire' ? e.total : 0), 0);
    expect(dealt(b)).toBeGreaterThan(dealt(a));
  });
});

describe('resume after a page reload', () => {
  it('replaying the saved orders on a JSON copy of the setup gives the same battle', () => {
    const s = setup({ seed: 1234 });
    const a = new WarfrontBattle(s);
    const moves: ['attack' | 'advance' | 'defend', 'air' | null][] = [['attack', 'air'], ['advance', null], ['attack', null], ['defend', null]];
    for (const [m, ab] of moves) a.play(m, ab);
    const b = new WarfrontBattle(JSON.parse(JSON.stringify(s)) as WfSetup);
    for (const [m, ab] of moves) b.play(m, ab);
    expect(b.state.turn).toBe(a.state.turn);
    expect(b.state.player.units).toEqual(a.state.player.units);
    expect(b.state.enemy.units).toEqual(a.state.enemy.units);
    expect(b.state.player.morale).toBeCloseTo(a.state.player.morale);
  });
});
