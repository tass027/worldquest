/** Hero progression (levels, outfit unlocks, old saves) and the campaign story (scenes, translations, finale). */
import { describe, expect, it, beforeAll, vi } from 'vitest';
import { initI18n, setLanguage, t, LANGS } from '../src/core/i18n';
import { Store, newGame, store } from '../src/core/store';
import { COUNTRIES } from '../src/data/countries';
import {
  gainHeroXp, heroLevel, heroXpFor, lookOrder, outfitLevel, outfitOwned, nextOutfit, HERO_MAX_LEVEL,
} from '../src/game/hero-progress';
import { allScenes, sceneLines, finaleOpen, citadelCountry } from '../src/game/story';
import { completeTest } from '../src/game/flow';

vi.mock('../src/core/router', () => ({ go: vi.fn(), refresh: vi.fn() }));

beforeAll(async () => { await initI18n('en'); });

describe('hero levels', () => {
  it('level thresholds grow and cap at the maximum', () => {
    expect(heroLevel(0)).toBe(1);
    expect(heroLevel(heroXpFor(2) - 1)).toBe(1);
    expect(heroLevel(heroXpFor(2))).toBe(2);
    expect(heroLevel(1e9)).toBe(HERO_MAX_LEVEL);
    for (let l = 2; l <= HERO_MAX_LEVEL; l++) expect(heroXpFor(l)).toBeGreaterThan(heroXpFor(l - 1));
  });
  it('the signature outfit is free and the four other looks open at levels 2 to 5', () => {
    const looks = lookOrder('aria');
    expect(looks).toHaveLength(4);
    expect(looks).not.toContain('ranger'); // Aria's signature outfit
    expect(looks.map((o) => outfitLevel('aria', o))).toEqual([2, 3, 4, 5]);
    expect(outfitLevel('aria', 'ranger')).toBe(1);
  });
  it('gaining XP levels the hero up and reports the outfits it opens', () => {
    const s = { heroXp: {} as Record<string, number>, heroOutfitsKept: [] as string[] };
    expect(outfitOwned(s, 'aria', lookOrder('aria')[0])).toBe(false);
    const up = gainHeroXp(s, 'aria', heroXpFor(3));
    expect(up).toEqual({ hero: 'aria', level: 3, outfits: lookOrder('aria').slice(0, 2) });
    expect(outfitOwned(s, 'aria', lookOrder('aria')[1])).toBe(true);
    expect(nextOutfit(s, 'aria')).toEqual({ outfit: lookOrder('aria')[2], level: 4 });
    expect(gainHeroXp(s, 'aria', 1)).toBeNull();
    expect(s.heroXp.marco).toBeUndefined(); // other heroes are untouched
  });
  it('campaign XP goes to the hero being led', () => {
    store.replace({ ...newGame(), hero: { ...newGame().hero, id: 'marco' } });
    const before = store.state.heroXp.marco ?? 0;
    const r = completeTest('TUN', 'battle', true, { battleGold: 100, battleXp: 80 });
    expect(r.rewards.xp).toBe(80);
    expect(store.state.heroXp.marco).toBe(before + 80);
    expect(store.state.xp).toBe(80);
  });
});

describe('old saves', () => {
  it('keep the outfit being worn and give the hero the XP earned so far', () => {
    const old = { ...newGame(), xp: 120, hero: { ...newGame().hero, id: 'aria', outfit: 'tactical' } } as Partial<ReturnType<typeof newGame>>;
    delete old.heroXp; delete old.heroOutfitsKept; delete old.storySeen;
    const m = Store.migrate(old);
    expect(m.heroXp).toEqual({ aria: 120 });
    expect(m.hero.outfit).toBe('tactical');
    expect(outfitOwned(m, 'aria', 'tactical')).toBe(true); // level 1, yet kept
    expect(outfitOwned(m, 'aria', lookOrder('aria').find((o) => o !== 'tactical')!)).toBe(false);
  });
  it('do not replay the story of countries already played', () => {
    const old = newGame() as Partial<ReturnType<typeof newGame>>;
    old.progress!.TUN = { ...old.progress!.TUN, conquered: true, tests: { battle: true, quiz: true, minigame: true } };
    old.progress!.ITA = { ...old.progress!.ITA, unlocked: true, tests: { battle: true, quiz: false, minigame: false } };
    delete old.storySeen;
    const m = Store.migrate(old);
    expect(m.storySeen).toEqual(expect.arrayContaining(['intro:TUN', 'outro:TUN', 'intro:ITA']));
    expect(m.storySeen).not.toContain('outro:ITA');
    expect(m.storySeen).not.toContain('intro:FRA');
  });
  it('new games start with no hero XP and no story seen', () => {
    const m = Store.migrate(newGame());
    expect(m.heroXp).toEqual({});
    expect(m.storySeen).toEqual([]);
    expect(m.finaleWon).toBe(false);
  });
});

describe('story', () => {
  it('every scene line is translated in all four languages', async () => {
    for (const l of LANGS) {
      await setLanguage(l);
      for (const id of allScenes()) for (const line of sceneLines(id)) {
        const text = t(line.key, { hero: 'H', game: 'G', country: 'C' });
        expect(text, `${l} ${line.key}`).not.toBe(line.key);
        expect(text).not.toContain('{{');
      }
    }
    await setLanguage('en');
  });
  it('each country has an intro and an outro; the first adds the prologue, bosses add the Regent', () => {
    expect(sceneLines('intro:TUN')[0].speaker).toBe('narrator');
    for (const c of COUNTRIES) {
      expect(sceneLines(`outro:${c.id}`).map((l) => l.speaker)).toEqual(['host', 'hero']);
      expect(sceneLines(`intro:${c.id}`).some((l) => l.speaker === 'regent')).toBe(c.boss || c.requires.length === 0);
    }
  });
  it('the finale opens only once every country is conquered', () => {
    const p = newGame().progress;
    expect(finaleOpen(p)).toBe(false);
    for (const c of COUNTRIES) p[c.id] = { ...p[c.id], unlocked: true, conquered: true };
    expect(finaleOpen(p)).toBe(true);
  });
  it('the citadel is a fictional, harder battlefield', () => {
    const c = citadelCountry('Citadel');
    expect(c.id).toBe('CITADEL');
    expect(c.boss).toBe(true);
    expect(c.enemyPower).toBeGreaterThan(Math.max(...COUNTRIES.map((x) => x.enemyPower)));
  });
});
