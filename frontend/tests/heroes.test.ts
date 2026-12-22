/** Screen 1 — hero select: data integrity, unlock gating, config normalisation and the mounted screen. */
import { describe, expect, it, beforeAll, vi } from 'vitest';
import { initI18n, t } from '../src/core/i18n';
import { store } from '../src/core/store';
import { HEROES, OUTFITS, FACES, HAIR_STYLES, COLORS, normalizeConfig, defaultConfig, heroFigure } from '../src/ui/ds/hero';

vi.mock('../src/core/router', () => ({ go: vi.fn(), refresh: vi.fn() }));
vi.mock('../src/scenes/engine', () => ({ engine: { hide: vi.fn(), ok: false } }));

beforeAll(async () => { await initI18n('en'); });

describe('hero data', () => {
  it('every hero, outfit and option has a translated label', () => {
    for (const h of HEROES) { expect(t(`hs.hero.${h.id}`)).not.toContain('hs.'); expect(t(`hs.role.${h.id}`)).not.toContain('hs.'); }
    for (const o of OUTFITS) expect(t(`hs.outfits.${o.id}`)).not.toContain('hs.');
    for (const f of FACES) expect(t(`hs.faces.${f}`)).not.toContain('hs.');
    for (const x of HAIR_STYLES) expect(t(`hs.hairs.${x}`)).not.toContain('hs.');
    for (const c of Object.keys(COLORS)) expect(t(`hs.color.${c}`)).not.toContain('hs.');
  });
  it('first page heroes are free and diverse (includes headwear options)', () => {
    const free = HEROES.filter((h) => h.unlock === null);
    expect(free.length).toBe(7);
    expect(free.some((h) => h.headwear === 'hijab')).toBe(true);
    expect(new Set(free.map((h) => h.body)).size).toBe(2);
  });
  it('normalizeConfig drops unknown values', () => {
    const c = normalizeConfig({ id: 'nobody', face: 'x', outfit: 'y', color: 'z' });
    expect(c).toEqual(defaultConfig('aria'));
  });
  it('never draws the old vector hero (no SVG figure, even without painted art)', () => {
    expect(heroFigure(defaultConfig('marco')).querySelector('svg, .hero-vector')).toBeNull();
  });
});

describe('hero select screen', () => {
  it('renders 6 cards per page, offers only painted heroes and saves the choice', async () => {
    const { default: screen, isUnlocked } = await import('../src/ui/screens/heroes');
    expect(isUnlocked(null)).toBe(true);
    expect(isUnlocked('EGY')).toBe(false);
    const root = document.createElement('div');
    document.body.append(root);
    const stop = screen(root);
    expect(root.querySelectorAll('.hs-grid .ds-portrait').length).toBe(6);
    (root.querySelector('.hs-pager .next') as HTMLButtonElement).click();
    // Heroes without painted art (version-1 drawn characters) are not offered at all.
    const { rosterHeroes } = await import('../src/ui/ds/hero');
    const second = rosterHeroes().slice(6, 12);
    expect(root.querySelectorAll('.hs-grid .ds-portrait').length).toBe(second.length);
    // Country heroes stay locked until their country is conquered.
    expect(root.querySelectorAll('.hs-grid .ds-portrait.locked').length).toBe(second.filter((d) => d.unlock).length);
    (root.querySelector('.hs-pager .prev') as HTMLButtonElement).click();
    (root.querySelectorAll('.hs-grid .ds-portrait')[2] as HTMLButtonElement).click();
    expect(root.querySelector('.hs-hero-name')?.textContent).toBe(t('hs.hero.layla'));
    (root.querySelector('.hs-start') as HTMLButtonElement).click();
    expect(store.state.heroChosen).toBe(true);
    expect(store.state.hero.id).toBe('layla');
    stop();
  });
});

import { accentWeight, recolorPixels } from '../src/ui/ds/recolor';
import { canRecolor } from '../src/ui/ds/hero';

describe('Painted hero colours and variants', () => {
  it('recolours accent pixels and leaves skin alone', () => {
    // Red cloak pixel, skin pixel, transparent pixel.
    const px = new Uint8ClampedArray([170, 30, 40, 255, 224, 176, 138, 255, 170, 30, 40, 0]);
    recolorPixels(px, { hue: 355 }, '#24509e');
    expect(px[2]).toBeGreaterThan(px[0]); // now blue
    expect([px[4], px[5], px[6]]).toEqual([224, 176, 138]);
    expect([px[8], px[9], px[10]]).toEqual([170, 30, 40]);
    expect(accentWeight(25, 0.5, 255, { hue: 355 })).toBe(0);
  });
  it('keeps only known variant ids and knows which heroes can change colour', () => {
    expect(normalizeConfig({ id: 'aria', variant: 'face_2' }).variant).toBe('face_2');
    expect(normalizeConfig({ id: 'aria', variant: 'evil' }).variant).toBeUndefined();
    expect(canRecolor('aria')).toBe(true);
    expect(canRecolor('tariq')).toBe(false);
  });
});
