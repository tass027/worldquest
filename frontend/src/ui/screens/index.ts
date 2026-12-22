/** Route table: path pattern → screen. Heavy screens are lazy-loaded so the first paint stays light. */
import type { Mount } from '../../core/router';
import { homeScreen } from './home';
import { worldScreen } from './world';

type RouteFn = (pattern: string, mount: Mount) => void;

type Screen<P> = (root: HTMLElement, params: P) => ReturnType<Mount>;
export const lazy = <P,>(load: () => Promise<{ default: Screen<P> }>): Mount => async (root, params) => (await load()).default(root, params as P);
const withQuery = <P,>(fn: Screen<P>): Mount => (root, params) => {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  return fn(root, { ...Object.fromEntries(q), ...params } as P);
};

export function registerScreens(route: RouteFn): void {
  route('/home', homeScreen);
  route('/world', withQuery(worldScreen));
  route('/world/:focus', worldScreen);
  // Quick battle = a practice Warfront battle (no rewards saved) against a random reachable country.
  route('/quick', async (root) => {
    const { quickBattleCountry } = await import('../../game/flow');
    return lazy(() => import('./warfront'))(root, { id: quickBattleCountry(), practice: '1' });
  });
  route('/quick/:id', (root, params) => lazy(() => import('./warfront'))(root, { id: params.id, practice: '1' }));
  route('/sheet/:id', withQuery(lazy(() => import('./sheet'))));
  route('/quiz/:id', lazy(() => import('./quiz')));
  route('/minigame/:id', lazy(() => import('./minigame')));
  route('/practice/:game', lazy(() => import('./minigame')));
  route('/victory/:id', lazy(() => import('./victory')));
  route('/collection', lazy(() => import('./collection')));
  route('/arcade', lazy(() => import('./arcade')));
  route('/shop', lazy(() => import('./shop')));
  route('/collection/:id', lazy(() => import('./collection')));
  route('/settings', lazy(() => import('./settings')));
  route('/tech', lazy(() => import('./tech')));
  route('/achievements', lazy(() => import('./achievements')));
  route('/daily', lazy(() => import('./daily')));
  route('/review', lazy(() => import('./review')));
  route('/account', lazy(() => import('./account')));
  route('/leaderboard', lazy(() => import('./leaderboard')));
  route('/duel', lazy(() => import('./duel')));
  route('/prebattle/:id', lazy(() => import('./prebattle')));
  route('/warfront/:id', lazy(() => import('./warfront')));
  route('/country/:id', lazy(() => import('./country')));
  route('/heroes', lazy(() => import('./heroes')));
  route('/finale', lazy(() => import('./finale')));
  route('/finale/end', (root) => lazy(() => import('./finale'))(root, { end: '1' }));
}
