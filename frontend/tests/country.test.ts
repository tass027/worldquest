/** Country stage: country screen (three challenges in order), quiz on the stage, mini-game host, enemy commanders. */
import { describe, expect, it, beforeAll, vi } from 'vitest';
import { initI18n } from '../src/core/i18n';
import { store } from '../src/core/store';
import { COUNTRIES } from '../src/data/countries';
import { enemyCommander } from '../src/ui/ds/assets';
import { challengeArt } from '../src/ui/ds/cs-art';
import { clock } from '../src/ui/ds/country-stage';

vi.mock('../src/core/router', () => ({ go: vi.fn(), refresh: vi.fn() }));
vi.mock('../src/scenes/engine', () => ({ engine: { hide: vi.fn(), ok: false } }));
vi.mock('../src/core/audio', () => ({ audio: { play: vi.fn(), playMusic: vi.fn(), unlock: vi.fn() } }));

beforeAll(async () => { await initI18n('en'); });

describe('country stage helpers', () => {
  it('every country has a painted host and every game an emblem', () => {
    for (const c of COUNTRIES) {
      expect(enemyCommander(c.id)).toMatch(/^commander_\d$/);
      expect(challengeArt(c.minigame)).toContain('<svg');
    }
  });
  it('formats clocks as mm:ss', () => {
    expect(clock(0)).toBe('00:00');
    expect(clock(105)).toBe('01:45');
    expect(clock(-3)).toBe('00:00');
  });
});

describe('country screen', () => {
  it('shows three challenges with only the next one playable and the progress', async () => {
    store.update((s) => { s.progress.TUN = { ...s.progress.TUN, unlocked: true, tests: { battle: true, quiz: false, minigame: false } }; });
    const { default: screen } = await import('../src/ui/screens/country');
    const root = document.createElement('div');
    const dispose = screen(root, { id: 'TUN' });
    const cards = root.querySelectorAll('.cs-card');
    expect(cards.length).toBe(3);
    expect(cards[0].classList.contains('finished')).toBe(true);
    expect(cards[1].classList.contains('current')).toBe(true);
    const buttons = root.querySelectorAll<HTMLButtonElement>('.cs-card-btn');
    expect([...buttons].map((b) => b.disabled)).toEqual([true, false, true]);
    expect(root.querySelector('.cs-progress')?.textContent).toContain('1 / 3');
    expect(root.querySelector('.cs-plaque-title')?.textContent).toBe('Tunisia');
    expect(root.querySelector('.cs-host .hero-figure')).not.toBeNull(); // the player's own hero stands on the stage
    dispose();
  });
});

describe('quiz and mini-game on the stage', () => {
  it('quiz shows the parchment question, four lettered answers, timer and score', async () => {
    const { default: quiz } = await import('../src/ui/screens/quiz');
    const root = document.createElement('div');
    const dispose = quiz(root, { id: 'FRA' });
    expect(root.querySelector('.cs-quiz .cs-parch .q-text')?.textContent?.length).toBeGreaterThan(5);
    expect(root.querySelectorAll('.answer').length).toBeGreaterThanOrEqual(2);
    expect(root.querySelector('.cs-plaque-sub')?.textContent).toBe('Question 1 / 5');
    expect(root.querySelector('.cs-timer .cs-stat-value')?.textContent).toMatch(/\d\d:\d\d/);
    expect(root.querySelector<HTMLButtonElement>('.cs-next')?.disabled).toBe(true);
    (root.querySelector('.answer') as HTMLButtonElement).click();
    expect(root.querySelector<HTMLButtonElement>('.cs-next')?.disabled).toBe(false);
    dispose();
  });
  it('mini-game host frames the board with turn and time panels', async () => {
    const { default: mg } = await import('../src/ui/screens/minigame');
    const root = document.createElement('div');
    const dispose = mg(root, { id: 'TUN' });
    expect(root.querySelector('.cs-mg.chkoba .cs-board .mg-stage')).not.toBeNull();
    expect(root.querySelector('.cs-ribbon')?.textContent).toContain('opponent');
    expect(root.querySelector('.cs-turn')).not.toBeNull();
    dispose();
  });
});
