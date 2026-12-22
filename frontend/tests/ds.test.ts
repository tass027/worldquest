/** Design system: asset manifest pipeline, components (DOM), ornaments. */
import { describe, expect, it, beforeAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { scanAssets, buildManifest } from '../vite/assets-plugin';
import { initI18n } from '../src/core/i18n';
import { ornateFrame, goldButton, statBar, carousel, objectivesPanel, unitCard, levelOf } from '../src/ui/ds/components';
import { ICON_NAMES, iconSvg, shieldSvg } from '../src/ui/ds/ornaments';
import { unitSvg } from '../src/ui/ds/sprites';
import { WF_UNITS } from '../src/game/warfront/types';
import { assetOr, assetUrl } from '../src/ui/ds/assets';

beforeAll(async () => { await initI18n('en'); });

describe('asset pipeline', () => {
  it('scans nested images and keys them without extension', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wqa-'));
    mkdirSync(join(dir, 'heroes', 'aria'), { recursive: true });
    writeFileSync(join(dir, 'heroes', 'aria', 'body.png'), '');
    writeFileSync(join(dir, 'heroes', 'aria', 'notes.txt'), '');
    writeFileSync(join(dir, '.hidden.png'), '');
    const files = scanAssets(dir);
    expect(files).toEqual(['heroes/aria/body.png']);
    expect(buildManifest(files)).toEqual({ 'heroes/aria/body': '/assets/heroes/aria/body.png' });
  });
  it('missing folder yields an empty manifest', () => {
    expect(scanAssets('/nonexistent/wq')).toEqual([]);
  });
  it('falls back to the placeholder when a key is missing', () => {
    expect(assetUrl('nope/never')).toBeNull();
    const el = assetOr('nope/never', () => document.createElement('i'), 'x');
    expect(el.tagName).toBe('I');
    expect(el.classList.contains('x')).toBe(true);
  });
});

describe('components', () => {
  it('ornate frame has four corners and keeps children', () => {
    const f = ornateFrame(['hi']);
    expect(f.querySelectorAll('.ds-corner').length).toBe(4);
    expect(f.textContent).toContain('hi');
  });
  it('gold button calls back and can be disabled', () => {
    let n = 0;
    const b = goldButton('Go', () => n++, { disabled: false });
    b.click();
    expect(n).toBe(1);
    expect(goldButton('Go', () => {}, { disabled: true }).disabled).toBe(true);
  });
  it('stat bar clamps and reports aria value', () => {
    const s = statBar({ kind: 'morale', value: 1.4 });
    expect(s.el.getAttribute('aria-valuenow')).toBe('100');
    s.update(-1);
    expect(s.el.getAttribute('aria-valuenow')).toBe('0');
  });
  it('carousel pages and selects', () => {
    const items = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
    let picked = '';
    const c = carousel({ items, selected: 'a', label: 'x', perPage: 3, onSelect: (i) => { picked = i.id; }, render: (i) => { const d = document.createElement('div'); d.textContent = i.id; return d; } });
    expect(c.querySelectorAll('[role=option]').length).toBe(3);
    (c.querySelector('.next') as HTMLButtonElement).click();
    expect(c.querySelector('[role=option]')?.textContent).toBe('c');
    (c.querySelector('[role=option]') as HTMLElement).click();
    expect(picked).toBe('c');
  });
  it('objectives toggle done', () => {
    const o = objectivesPanel([{ id: 'x', label: 'L', done: false }]);
    o.update('x', true);
    expect(o.el.querySelector('li')?.classList.contains('done')).toBe(true);
  });
  it('unit card shows formatted count', () => {
    expect(unitCard({ type: 'tank', count: 2000, label: 'Tanks' }).textContent).toContain('2,000');
  });
  it('level grows with xp', () => {
    expect(levelOf(0)).toBe(1);
    expect(levelOf(30)).toBe(2);
    expect(levelOf(5000)).toBeGreaterThan(levelOf(1000));
  });
});

describe('art', () => {
  it('every icon, shield and unit pose renders an svg', () => {
    for (const n of ICON_NAMES) expect(iconSvg(n)).toMatch(/^<svg/);
    expect(shieldSvg('player')).toContain('<svg');
    for (const u of WF_UNITS) for (const pose of ['idle', 'fire', 'down'] as const) {
      expect(unitSvg(u, 'enemy', pose)).toMatch(/^<svg[\s\S]*<\/svg>$/);
    }
  });
});
