/** Shared types of the Warfront battle system (pure, no DOM). Rules live in config.ts / engine.ts. */
export type WfUnit = 'infantry' | 'sniper' | 'heavy' | 'tank' | 'artillery' | 'helicopter';
export const WF_UNITS: WfUnit[] = ['infantry', 'sniper', 'heavy', 'tank', 'artillery', 'helicopter'];
export type WfSide = 'player' | 'enemy';
export type WfWeapon = 'rifle' | 'marksman' | 'sidearm' | 'grenade';
export const WF_WEAPONS: WfWeapon[] = ['rifle', 'marksman', 'sidearm', 'grenade'];
export type WfAbility = 'air' | 'shield' | 'heal' | 'bomb';
export const WF_ABILITIES: WfAbility[] = ['air', 'shield', 'heal', 'bomb'];
export type WfFormation = 'defensive' | 'balanced' | 'offensive';
export const WF_FORMATIONS: WfFormation[] = ['defensive', 'balanced', 'offensive'];
export type WfAction = 'attack' | 'defend' | 'advance' | 'retreat';
export const WF_ACTIONS: WfAction[] = ['attack', 'defend', 'advance', 'retreat'];
export type WfTerrain = 'open' | 'urban' | 'mountain' | 'desert' | 'forest' | 'coast';
export type WfWeather = 'clear' | 'rain' | 'sandstorm' | 'snow' | 'fog';
export type Counts = Record<WfUnit, number>;
export const zeroCounts = (): Counts => ({ infantry: 0, sniper: 0, heavy: 0, tank: 0, artillery: 0, helicopter: 0 });
