import { describe, expect, it } from 'vitest';
import { refresh, route, startRouter } from '../src/core/router';

describe('router', () => {
  it('keeps only the newest screen when renders overlap (no stacked screens)', async () => {
    let cleaned = 0;
    route('/slow', async (root) => {
      await new Promise((r) => setTimeout(r, 20));
      root.append(Object.assign(document.createElement('section'), { className: 'screen' }));
      return () => { cleaned++; };
    });
    location.hash = '#/slow';
    const ui = document.createElement('div');
    startRouter(ui);
    refresh();
    refresh();
    await new Promise((r) => setTimeout(r, 120));
    expect(ui.querySelectorAll('.screen').length).toBe(1);
    expect(cleaned).toBeGreaterThanOrEqual(2); // every stale screen ran its cleanup
  });
});
