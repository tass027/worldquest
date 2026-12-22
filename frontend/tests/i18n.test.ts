/**
 * Guards the "no hard-coded text" rule: the four locale files must have identical keys, every static
 * `t('key')` used in the code must exist, and UI modules must not contain raw English sentences.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import en from '../src/locales/en.json';
import it_ from '../src/locales/it.json';
import ar from '../src/locales/ar.json';
import fr from '../src/locales/fr.json';

type Tree = { [k: string]: string | Tree };
const flat = (o: Tree, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [p + k] : flat(v, `${p}${k}.`)));
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
});
const SRC = join(__dirname, '..', 'src');

describe('locales', () => {
  const keys = { en: flat(en as Tree).sort(), it: flat(it_ as Tree).sort(), ar: flat(ar as Tree).sort(), fr: flat(fr as Tree).sort() };

  it('en, fr, it and ar have exactly the same keys', () => {
    expect(keys.fr).toEqual(keys.en);
    expect(keys.it).toEqual(keys.en);
    expect(keys.ar).toEqual(keys.en);
  });

  it('every static t() key used in the code exists', () => {
    const have = new Set(keys.en);
    const missing: string[] = [];
    for (const f of files(SRC)) {
      const code = readFileSync(f, 'utf8');
      for (const m of code.matchAll(/\bt\('([a-zA-Z0-9_.]+)'/g)) if (!have.has(m[1])) missing.push(`${m[1]} (${f.split('src')[1]})`);
    }
    expect(missing).toEqual([]);
  });

  it('UI code contains no hard-coded sentences', () => {
    const offenders: string[] = [];
    const dirs = ['ui', 'minigames', 'scenes'].map((d) => join(SRC, d));
    for (const f of dirs.flatMap(files)) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        const l = line.trim();
        if (l.startsWith('*') || l.startsWith('//') || l.startsWith('/*') || l.startsWith('import') || l.includes('new Error(')) return; // developer errors are not UI text
        for (const m of l.matchAll(/'([A-Z][a-z]+(?: [a-z]+){2,}[.!?]?)'/g)) offenders.push(`${f.split('src')[1]}:${i + 1} ${m[1]}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
