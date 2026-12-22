/**
 * Game state store with autosave (spec §4.12). One serialisable object, persisted to localStorage on
 * every change (debounced) and optionally synced to the backend when the player is logged in.
 * Components subscribe to changes; mutations go through `update()` so saving is never forgotten.
 */
import { DEFAULT_ARMY, type ArmyConfig } from '../game/armory';
import { DEFAULT_AVATAR, type AvatarConfig } from '../game/avatar-config';
import { initialProgress, normalizeProgress, type ProgressMap } from '../game/progression';
import type { TechLevels } from '../game/tech-tree';
import { WF } from '../game/warfront/rules';
import { normalizeConfig, type HeroConfig } from '../ui/ds/hero';
import type { Counts, WfAbility, WfFormation, WfWeapon } from '../game/warfront/types';

/** Warfront army: units owned (losses are permanent), units deployed, and the chosen loadout. */
export interface WarfrontArmy { owned: Counts; deployed: Counts; weapon: WfWeapon; abilities: WfAbility[]; formation: WfFormation }

export const newWarfrontArmy = (): WarfrontArmy => ({ owned: { ...WF.army.start }, deployed: { ...WF.army.start }, weapon: 'rifle', abilities: ['air', 'shield'], formation: 'balanced' });

export type QualitySetting = 'auto' | 'low' | 'medium' | 'high';

export interface Settings {
  quality: QualitySetting;
  music: number;
  sfx: number;
  voice: boolean;
  subtitles: boolean;
  textScale: number;
  highContrast: boolean;
  colorBlind: boolean;
  reducedMotion: boolean;
  map2d: boolean | null; // null = automatic (2D on mobile)
  dataSaver: boolean;
}

export interface Stats {
  battlesWon: number;
  battlesLost: number;
  unitsLost: number;
  quizzesPerfect: number;
  questionsAnswered: number;
  correctAnswers: number;
  bestStreak: number;
  minigamesWon: number;
  dailyStreak: number;
  conquestsNoLoss: number;
}

export interface GameState {
  version: 1;
  playerName: string;
  gold: number;
  /** Soft currency earned by playing (battles, dailies). Never sold for real money. */
  gems: number;
  xp: number;
  progress: ProgressMap;
  army: ArmyConfig;
  warfront: WarfrontArmy;
  hero: HeroConfig;
  heroChosen: boolean;
  tech: TechLevels;
  cards: string[];
  achievements: string[];
  missions: Record<string, number>;
  stats: Stats;
  missed: string[]; // question ids for review mode
  daily: { date: string; done: boolean; score: number };
  avatar: AvatarConfig;
  avatarCreated: boolean;
  unlockedOutfits: string[];
  settings: Settings;
  tutorialDone: boolean;
  /** First-battle guided tour shown (Warfront). */
  battleTutorialDone: boolean;
  /** One-use items bought with gems in the shop (counts). */
  boosts: { banner: number; scroll: number };
  /** Locked heroes recruited early with gems. */
  heroesBought: string[];
  /** Mini-game losses in a row per country (the advisor helps from the 3rd attempt). */
  mgLosses: Record<string, number>;
  /** Weekly challenge progress: ISO week id and the ids already rewarded. */
  weekly: { week: string; claimed: string[]; base: Record<string, number> };
  season: number;
  /** Experience of each hero (game/hero-progress.ts); the led hero levels up and unlocks outfits. */
  heroXp: Record<string, number>;
  /** "hero:outfit" pairs worn before hero levels existed: kept whatever the hero's level. */
  heroOutfitsKept: string[];
  /** Story scenes already shown (game/story.ts ids such as "intro:TUN"). */
  storySeen: string[];
  /** The Shadow Regent was defeated in the final battle. */
  finaleWon: boolean;
  updatedAt: number;
}

export const DEFAULT_SETTINGS: Settings = {
  quality: 'auto', music: 0.5, sfx: 0.8, voice: false, subtitles: true, textScale: 1,
  highContrast: false, colorBlind: false, reducedMotion: false, map2d: null, dataSaver: false,
};

export const STARTING_GOLD = 1250;
export const STARTING_GEMS = 20;

export function newGame(): GameState {
  return {
    version: 1,
    playerName: '',
    gold: STARTING_GOLD,
    gems: STARTING_GEMS,
    xp: 0,
    progress: initialProgress(),
    army: structuredClone(DEFAULT_ARMY),
    warfront: newWarfrontArmy(),
    hero: normalizeConfig(undefined),
    heroChosen: false,
    tech: {},
    cards: [],
    achievements: [],
    missions: {},
    stats: { battlesWon: 0, battlesLost: 0, unitsLost: 0, quizzesPerfect: 0, questionsAnswered: 0, correctAnswers: 0, bestStreak: 0, minigamesWon: 0, dailyStreak: 0, conquestsNoLoss: 0 },
    missed: [],
    daily: { date: '', done: false, score: 0 },
    avatar: structuredClone(DEFAULT_AVATAR),
    avatarCreated: false,
    unlockedOutfits: [],
    settings: { ...DEFAULT_SETTINGS },
    tutorialDone: false,
    battleTutorialDone: false,
    boosts: { banner: 0, scroll: 0 },
    heroesBought: [],
    mgLosses: {},
    weekly: { week: '', claimed: [], base: {} },
    season: 1,
    heroXp: {},
    heroOutfitsKept: [],
    storySeen: [],
    finaleWon: false,
    updatedAt: Date.now(),
  };
}

/** Story scenes an older save has already lived through (intros of started countries, outros of conquered ones). */
function seenFromProgress(p: ProgressMap): string[] {
  const seen: string[] = [];
  for (const [id, cp] of Object.entries(p)) {
    if (cp.conquered || Object.values(cp.tests).some(Boolean)) seen.push(`intro:${id}`);
    if (cp.conquered) seen.push(`outro:${id}`);
  }
  return seen;
}

const KEY = 'wq.save.v1';
type Listener = (s: GameState) => void;

export class Store {
  private s: GameState;
  private listeners = new Set<Listener>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  /** Hook used by the API client to push saves to the server. */
  onSave: ((s: GameState) => void) | null = null;

  constructor() {
    this.s = Store.load();
  }

  static load(): GameState {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return Store.migrate(JSON.parse(raw));
    } catch { /* corrupted or unavailable storage: start fresh */ }
    return newGame();
  }

  /** Fills missing fields from newer versions so old saves keep working. */
  static migrate(data: Partial<GameState>): GameState {
    const fresh = newGame();
    const hero = normalizeConfig(data.hero);
    const progress = normalizeProgress(data.progress);
    // Saves from before hero levels: the hero in use gets the commander's XP so far, and keeps the
    // outfit being worn even if that level is not reached yet.
    const legacyHeroes = data.heroXp === undefined && data.xp !== undefined;
    // Saves from before the story: scenes of countries already played are marked as seen.
    const legacyStory = data.storySeen === undefined && data.progress !== undefined;
    return {
      ...fresh,
      ...data,
      progress,
      settings: { ...fresh.settings, ...(data.settings ?? {}) },
      stats: { ...fresh.stats, ...(data.stats ?? {}) },
      army: { ...fresh.army, ...(data.army ?? {}) },
      warfront: { ...fresh.warfront, ...(data.warfront ?? {}) },
      hero,
      avatar: { ...fresh.avatar, ...(data.avatar ?? {}) },
      boosts: { ...fresh.boosts, ...(data.boosts ?? {}) },
      weekly: { ...fresh.weekly, ...(data.weekly ?? {}) },
      heroXp: legacyHeroes ? { [hero.id]: data.xp ?? 0 } : { ...(data.heroXp ?? {}) },
      heroOutfitsKept: legacyHeroes ? [`${hero.id}:${hero.outfit}`] : [...(data.heroOutfitsKept ?? [])],
      storySeen: legacyStory ? seenFromProgress(progress) : [...(data.storySeen ?? [])],
      finaleWon: data.finaleWon ?? false,
      version: 1,
    };
  }

  get state(): Readonly<GameState> {
    return this.s;
  }

  update(fn: (draft: GameState) => void): void {
    const draft = structuredClone(this.s);
    fn(draft);
    draft.gold = Math.max(0, Math.round(draft.gold));
    draft.gems = Math.max(0, Math.round(draft.gems));
    draft.updatedAt = Date.now();
    this.s = draft;
    this.listeners.forEach((l) => l(this.s));
    this.scheduleSave();
  }

  replace(next: GameState): void {
    this.s = Store.migrate(next);
    this.listeners.forEach((l) => l(this.s));
    this.saveNow();
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  reset(): void {
    this.replace({ ...newGame(), settings: this.s.settings });
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveNow(), 400);
  }

  saveNow(): void {
    try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* quota: ignore */ }
    this.onSave?.(this.s);
  }
}

export const store = new Store();

/** XP thresholds for ranks; rank names are i18n keys `rank.0` … `rank.7`. */
export const RANK_XP = [0, 150, 400, 800, 1400, 2200, 3300, 5000];
export function rankOf(xp: number): { rank: number; next: number | null; progress: number } {
  let rank = 0;
  for (let i = 0; i < RANK_XP.length; i++) if (xp >= RANK_XP[i]) rank = i;
  const next = RANK_XP[rank + 1] ?? null;
  const progress = next === null ? 1 : (xp - RANK_XP[rank]) / (next - RANK_XP[rank]);
  return { rank, next, progress };
}
