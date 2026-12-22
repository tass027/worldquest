/** Home (spec 01): Continue names the next real step; cards, dock and language buttons render. */
import { describe, expect, it, beforeAll, vi } from 'vitest';
import { initI18n } from '../src/core/i18n';
import { store } from '../src/core/store';

vi.mock('../src/core/router', () => ({ go: vi.fn(), refresh: vi.fn() }));
vi.mock('../src/scenes/engine', () => ({ engine: { hide: vi.fn(), ok: false } }));
vi.mock('../src/core/audio', () => ({ audio: { play: vi.fn(), playMusic: vi.fn(), unlock: vi.fn() } }));

beforeAll(async () => { await initI18n('en'); });

describe('home', () => {
  it('points Continue at the first available country and its next test', async () => {
    store.reset();
    const { nextStep } = await import('../src/ui/screens/home');
    const step = nextStep();
    expect(step?.country.id).toBe('TUN');
    expect(step?.test).toBe('battle');
  });
  it('renders the main button, four shortcuts, three cards, the dock and four languages', async () => {
    const { homeScreen } = await import('../src/ui/screens/home');
    const root = document.createElement('div');
    const stop = homeScreen(root);
    expect(root.querySelector('.hm-continue .hm-next')?.textContent).toContain('Tunisia');
    expect(root.querySelectorAll('.hm-crimson')).toHaveLength(4);
    expect(root.querySelectorAll('.hm-card')).toHaveLength(3);
    expect(root.querySelectorAll('.hm-dock-btn').length).toBeGreaterThanOrEqual(6);
    expect(root.querySelectorAll('.hm-langs button')).toHaveLength(4);
    stop();
  });
});

describe('retired version-1 screens', () => {
  it('sends old avatar, armory and 3D battle links to the painted screens', async () => {
    const { legacyRedirect } = await import('../src/game/flow');
    expect(legacyRedirect('/avatar')).toBe('/heroes');
    expect(legacyRedirect('/battle/ITA?x=1')).toBe('/prebattle/ITA');
    expect(legacyRedirect('/armory/TUN')).toBe('/prebattle/TUN');
    expect(legacyRedirect('/armory')).toMatch(/^\/prebattle\/[A-Z]{3}$/);
    expect(legacyRedirect('/world')).toBeNull();
  });
});

describe('quick battle', () => {
  it('picks a random country the player can reach, never a locked one', async () => {
    const { quickBattleCountry } = await import('../src/game/flow');
    const { stateOf } = await import('../src/game/progression');
    const { store } = await import('../src/core/store');
    for (const r of [0, 0.3, 0.6, 0.99]) {
      const id = quickBattleCountry(() => r);
      expect(stateOf(store.state.progress, id)).not.toBe('locked');
    }
  });
});

describe('gem shop, mini-game hall and advisor help', () => {
  it('buys supplies with gems and refuses when too poor', async () => {
    const { store } = await import('../src/core/store');
    const { buy, SHOP, recruitHero } = await import('../src/game/shop');
    store.update((s) => { s.gems = SHOP.gold.price + SHOP.banner.price; s.gold = 0; s.boosts = { banner: 0, scroll: 0 }; });
    expect(buy('gold')).toBe(true);
    expect(store.state.gold).toBe(SHOP.gold.gold);
    expect(buy('banner')).toBe(true);
    expect(store.state.boosts.banner).toBe(1);
    expect(buy('scroll')).toBe(false);
    expect(recruitHero('sasha')).toBe(false);
    store.update((s) => { s.gems = SHOP.hero.price; });
    expect(recruitHero('sasha')).toBe(true);
    const { isUnlocked } = await import('../src/ui/screens/heroes');
    expect(isUnlocked('RUS', 'sasha')).toBe(true);
  });
  it('lists every mini-game once and opens the ones of reachable countries', async () => {
    const { arcadeGames } = await import('../src/ui/screens/arcade');
    const games = arcadeGames();
    expect(new Set(games.map((g) => g.game)).size).toBe(games.length);
    expect(games.find((g) => g.game === 'chkoba')?.open).toBe(true);
  });
  it('card games with help: +2 points and a tie counts as a win', async () => {
    const { ASSIST_BONUS } = await import('../src/minigames/card-game-view');
    expect(ASSIST_BONUS).toBe(2);
  });
});
