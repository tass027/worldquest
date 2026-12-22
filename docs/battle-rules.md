# Warfront battle rules

All numbers live in `frontend/src/data/warfront.json`; the code is in `frontend/src/game/warfront/`
(`rules.ts` formulas, `engine.ts` turns, `enemy.ts` opponent). Tests: `frontend/tests/warfront.test.ts`.
Change balance by editing the JSON only.

## Units

| Unit | Atk | Def | Speed | Range | Gold / 100 |
|---|---|---|---|---|---|
| Infantry | 10 | 10 | 3 | 1 | 20 |
| Snipers | 16 | 6 | 2 | 3 | 35 |
| Heavy | 14 | 16 | 1 | 1 | 45 |
| Tanks | 26 | 24 | 2 | 2 | 90 |
| Artillery | 22 | 8 | 1 | 3 | 70 |
| Helicopters | 20 | 12 | 4 | 2 | 110 |

Weight (power of one unit) = (atk + def) / 20, so one infantry = 1.
Type advantages are the `advantage` matrix (attacker → target); e.g. helicopters ×1.5 vs tanks,
artillery ×0.2 vs helicopters, heavy ×1.2 vs tanks and helicopters.

## Battlefield

- **Terrain** comes from the country setting. It gives a defense bonus to the player (who picks the
  ground), e.g. urban +20 %, mountain +15 %, forest +10 %, and per-unit attack modifiers
  (tanks ×0.8 in cities, ×1.25 in open ground …).
- **Weather** modifies attack per unit (sandstorm grounds helicopters ×0.6, fog blinds snipers ×0.7 …).
- **Formation**: defensive (atk ×0.85, def ×1.25, morale loss ×0.8), balanced, offensive (atk ×1.25,
  def ×0.85, morale loss ×1.15).
- **Weapon doctrine** (one): assault rifle (infantry atk +15 %), marksman rifle (snipers +25 %),
  sidearm (+10 % def for foot units, safer retreats), grenades (infantry and heavy +20 % vs armour).
  Unlocked at levels 1, 2, 3 and 5.

## Power (Battle Info)

```
base  = Σ count × weight
mods  = weighted average of ½(attack mod + defense mod) over the army
total = base × mods × ½(formation.atk + formation.def) × (0.5 + morale/200) × (1 + streak bonus)
```
Streak bonus = 2 % per point of your best quiz streak, capped at +20 %. Starting morale = 70 + 3 per
streak point (max 100). Power is recalculated live on the pre-battle screen.

## A round

1. Optional **ability** (bring up to 2): Air Support (strike that favours tanks, heavy, artillery,
   cooldown 4), Shield (halves incoming losses for 2 rounds, cooldown 5), Healing (25 % of fallen foot
   units return to duty, +10 morale, cooldown 5), Bombardment (strike on everything, −10 enemy morale,
   cooldown 6). Unlocked at levels 1, 1, 3 and 6.
2. One **action**:
   - Attack: units whose range ≥ distance fire at full strength.
   - Defend: no fire, defense ×1.5 this round, +5 morale; cooldown 1 (not twice in a row).
   - Advance: distance −1 (3 far → 1 close), then fire at 50 %. Disabled at close range.
   - Retreat: distance +1, incoming losses ×0.6, +8 morale; cooldown 2. Retreating at maximum
     distance withdraws from the battle (counts as a loss, no further casualties).
3. The enemy answers (ability + action).

**Damage**: each firing unit type spreads its volley over the enemy types in proportion to their
numbers; losses = volley × advantage ÷ (target defense × modifiers) × lethality (0.06), ±10 % variance.
**Morale** drops by 80 × the fraction of units lost (× formation morale loss) and rises by 3 for the
side that dealt more losses in the round. Damage is scaled by 0.5 + morale/200.

## Objectives, end and rewards

- Defeat the enemy army: enemy at ≤ 20 % of its units or 0 morale → **win**.
- Hold the strategic point: 4 rounds at close range while at least as strong → **win**.
- Bonus: keep losses under 30 %.
- **Lose** at ≤ 20 % of your units, 0 morale, after 20 rounds, or by withdrawing.

Win: gold 300 × level multiplier + 50 per objective, XP 120 × multiplier, gems 5 + 3 per objective
(+5 if losses < 15 %), the country card if not owned. Loss: 30 XP, 1 gem.
Level multiplier = 1 + 0.35 × (country level − 1) + 0.3 for bosses.
Gems are a soft currency earned only by playing; there are no real-money purchases.

## Army

Start: 2,500 infantry, 1,250 snipers, 750 heavy, 1,250 tanks, 1,000 artillery, 500 helicopters.
Capacity = 7,000 + 250 × level (max 15,000). Recruit in steps of 250 for gold. Losses are permanent;
a garrison of 500 infantry always remains so the campaign can't get stuck.

## Enemy behaviour

- Before battle: the enemy's power (country `enemyPower` × 6.5) is split by the country's strengths,
  then 20 % is re-assigned to the counter of your dominant unit type, and it picks abilities against
  your composition (Air Support vs armour-heavy armies, Shield vs ranged-heavy ones).
- In battle: it closes distance when you out-range it, defends when its morale is low, chases
  retreats, pressures turtling and weakened players, contests the strategic point, and times its
  abilities (heal after losses, shield before your big volleys).
