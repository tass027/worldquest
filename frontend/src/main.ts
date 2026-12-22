/**
 * WorldQuest entry point: fonts and styles, i18n, settings classes, the shared WebGL engine,
 * routes and the locked-country guard. Every screen lives in ui/screens/.
 */
import '@fontsource/rajdhani/600.css';
import '@fontsource/rajdhani/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/cinzel/900.css';
import '@fontsource/cairo/400.css';
import '@fontsource/cairo/700.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/screens.css';
import './styles/ds.css';
import './styles/country.css';
import './styles/home.css';

import { initI18n, onLanguageChange, t } from './core/i18n';
import { route, setGuard, startRouter, refresh } from './core/router';
import { store } from './core/store';
import { audio } from './core/audio';
import { engine } from './scenes/engine';
import { COUNTRY_BY_ID } from './data/countries';
import { stateOf } from './game/progression';
import { applySettings } from './ui/settings-apply';
import { registerScreens } from './ui/screens';
import { initApi } from './core/api';
import { flowEvents, legacyRedirect } from './game/flow';
import { toast } from './ui/dom';
import { assetUrl } from './ui/ds/assets';

async function boot(): Promise<void> {
  await initI18n();
  applySettings(store.state.settings);
  store.subscribe((s) => applySettings(s.settings));
  engine.init(document.getElementById('stage')!);

  registerScreens(route);

  // Painted backdrop shared by the menu screens (tech, settings, campaign, duel, leaderboard, account).
  const menuBg = assetUrl('backdrops/temperate/full') ?? assetUrl('backdrops/home/full');
  if (menuBg) document.documentElement.style.setProperty('--wq-menu-bg', `url("${menuBg}")`);

  // Guard: tests on a locked country redirect to the map (protects the unlock rule from URL edits).
  setGuard((path) => {
    const legacy = legacyRedirect(path);
    if (legacy) return legacy;
    const m = path.match(/^\/(armory|battle|prebattle|warfront|quiz|sheet|minigame|victory|country)\/([A-Z]{3})/);
    if (m && COUNTRY_BY_ID[m[2]] && stateOf(store.state.progress, m[2]) === 'locked') return '/world';
    return null;
  });

  // Browsers only allow audio after a user gesture.
  const unlockAudio = () => { audio.unlock(); window.removeEventListener('pointerdown', unlockAudio); };
  window.addEventListener('pointerdown', unlockAudio);

  // Celebrate achievements and missions wherever they are earned.
  flowEvents.onEarned = (achievements, missions) => {
    audio.play('unlock');
    for (const a of achievements) toast(t('achievements.earned', { name: t(`achievements.list.${a.id}.name`), gold: a.reward }), 'success', 4200);
    for (const m of missions) toast(t('achievements.mission_done', { name: t(`achievements.mission.${m.id}`), gold: m.reward }), 'success', 4200);
  };

  // A hero level-up, with any outfit it unlocks.
  flowEvents.onHeroLevel = (up) => {
    audio.play('unlock');
    const hero = t(`hs.hero.${up.hero}`);
    toast(t('hero.level_up', { hero, n: up.level }), 'success', 4200);
    for (const o of up.outfits) toast(t('hero.outfit_unlocked', { hero, outfit: t(`hs.outfits.${o}`) }), 'success', 5200);
  };

  onLanguageChange(() => refresh());
  initApi();
  startRouter(document.getElementById('ui')!);
  const veil = document.getElementById('veil')!;
  veil.classList.add('out');
  setTimeout(() => veil.remove(), 700);
}

void boot();
