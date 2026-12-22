/** RTL and translation coverage for the premium screens (Arabic mirrors layout, keyboard and art). */
import { describe, expect, it, beforeAll, afterAll, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { initI18n, setLanguage, t } from '../src/core/i18n';
import { carousel } from '../src/ui/ds/components';

vi.mock('../src/core/router', () => ({ go: vi.fn(), refresh: vi.fn() }));
vi.mock('../src/scenes/engine', () => ({ engine: { hide: vi.fn(), ok: false } }));

const css = readFileSync(join(__dirname, '../src/styles/ds.css'), 'utf8');
const RAW_KEY = /\b(ds|wf|hs)\.[a-z_]+(\.[a-z_]+)*\b/;

beforeAll(async () => { await initI18n('ar'); await setLanguage('ar'); });
afterAll(async () => { await setLanguage('en'); });

describe('RTL document', () => {
  it('Arabic sets dir=rtl and lang=ar on <html>', () => {
    expect(document.documentElement.getAttribute('dir')).toBe('rtl');
    expect(document.documentElement.getAttribute('lang')).toBe('ar');
  });
  it('stylesheet mirrors backdrops, ornaments and directional arrows', () => {
    expect(css).toContain("[dir='rtl'] .ds-backdrop { transform: scaleX(-1); }");
    expect(css).toMatch(/\[dir='rtl'\] \.ds-corner\.tl/);
    expect(css).toMatch(/\[dir='rtl'\][^{]*\.ds-car-arrow\.next \.ds-icon/);
  });
});

describe('RTL keyboard', () => {
  it('carousel: ArrowLeft moves forward in Arabic', () => {
    const picked: string[] = [];
    const el = carousel({
      items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], selected: 'a', label: 'x',
      render: (it) => { const b = document.createElement('button'); b.textContent = it.id; return b; },
      onSelect: (it) => picked.push(it.id),
    });
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(picked).toEqual(['b', 'a']);
  });
});

describe('Arabic screens have no raw keys', () => {
  it('hero select', async () => {
    const { default: screen } = await import('../src/ui/screens/heroes');
    const root = document.createElement('div');
    const stop = screen(root);
    expect(root.textContent).not.toMatch(RAW_KEY);
    expect(root.textContent).toContain(t('hs.choose'));
    expect(t('hs.choose')).toMatch(/[\u0600-\u06FF]/);
    stop();
  });
  it('pre-battle', async () => {
    const { default: screen } = await import('../src/ui/screens/prebattle');
    const root = document.createElement('div');
    const stop = screen(root, { id: 'TUN' });
    expect(root.textContent).not.toMatch(RAW_KEY);
    expect(root.querySelectorAll('.ds-uc').length).toBeGreaterThan(0);
    stop();
  });
});
