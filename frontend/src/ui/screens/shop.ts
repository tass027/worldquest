/**
 * Gem shop (review 3.2): exchange gems for gold, a war banner (+morale next battle), a scroll that
 * restores the quiz lifelines, or recruit a locked hero early. Gems are earned in play only.
 */
import { fmt, t } from '../../core/i18n';
import { store } from '../../core/store';
import { audio } from '../../core/audio';
import { engine } from '../../scenes/engine';
import { evaluateAndReward } from '../../game/flow';
import { SHOP, buy, recruitHero, recruitableHeroes, type ShopItem } from '../../game/shop';
import { h, toast } from '../dom';
import { dsIcon, goldButton, ornateFrame, titlePlaque } from '../ds/components';
import { defaultConfig, heroPortrait } from '../ds/hero';
import type { IconName } from '../ds/ornaments';
import { hud } from '../hud';
import { assetUrl } from '../ds/assets';
import { isUnlocked } from './heroes';

export default function shopScreen(root: HTMLElement): () => void {
  engine.hide();
  const top = hud({ title: t('shop.title'), back: '/home' });
  const wallet = h('p', { class: 'sh-wallet' });
  const items = h('div', { class: 'sh-items' });
  const heroes = h('div', { class: 'sh-heroes' });

  const paid = (ok: boolean, msg: string) => {
    if (ok) { audio.play('success'); toast(msg, 'success'); evaluateAndReward(); } else { audio.play('error'); toast(t('shop.too_poor'), 'danger'); }
    draw();
  };

  // Painted objects (assets/items), with the vector icon as fallback.
  const ITEM_ART: Record<ShopItem, string> = { gold: 'coin_chest', banner: 'war_banner', scroll: 'sealed_scroll' };
  const art = (key: string, icon: IconName) => {
    const url = assetUrl(`items/${key}`);
    return url ? h('img', { class: 'sh-art', src: url, alt: '', draggable: 'false' }) : dsIcon(icon);
  };

  const card = (item: ShopItem, icon: IconName) => {
    const price = SHOP[item].price;
    const owned = item === 'gold' ? null : store.state.boosts[item];
    return ornateFrame([
      h('div', { class: 'sh-icon' }, art(ITEM_ART[item], icon)),
      h('b', { class: 'sh-name' }, t(`shop.item.${item}.name`)),
      h('p', { class: 'sh-desc' }, t(`shop.item.${item}.desc`, { gold: fmt(SHOP.gold.gold), morale: SHOP.banner.morale })),
      owned ? h('span', { class: 'sh-owned' }, t('shop.owned', { n: owned })) : null,
      goldButton(t('shop.buy', { n: price }), () => paid(buy(item), t('shop.bought', { item: t(`shop.item.${item}.name`) })),
        { icon: 'gem', disabled: store.state.gems < price }),
    ], { cls: 'sh-item' });
  };

  function draw(): void {
    wallet.replaceChildren(dsIcon('gem'), h('b', {}, fmt(store.state.gems)), h('span', {}, t('shop.wallet')));
    items.replaceChildren(card('gold', 'coin'), card('banner', 'castle'), card('scroll', 'star'));
    const ids = recruitableHeroes(isUnlocked);
    heroes.replaceChildren(...(ids.length ? ids.map((id) => ornateFrame([
      h('div', { class: 'sh-hero-art' }, heroPortrait(defaultConfig(id), 'sh-hero-img'), art('crown', 'star')),
      h('b', { class: 'sh-name' }, t(`hs.hero.${id}`)),
      h('small', { class: 'sh-desc' }, t(`hs.perk.${id}`)),
      goldButton(t('shop.buy', { n: SHOP.hero.price }), () => paid(recruitHero(id), t('shop.recruited', { hero: t(`hs.hero.${id}`) })),
        { icon: 'gem', disabled: store.state.gems < SHOP.hero.price }),
    ], { cls: 'sh-hero' })) : [h('p', { class: 'muted' }, t('shop.no_heroes'))]));
  }
  draw();

  root.append(h('section', { class: 'screen shop' }, top.el, h('div', { class: 'scroll center-col sh-body' },
    h('div', { class: 'sh-hero-banner', 'aria-hidden': 'true' }, art('treasure_chest', 'gem')),
    wallet,
    titlePlaque(t('shop.supplies')), items,
    titlePlaque(t('shop.heroes')), heroes,
    h('p', { class: 'muted sh-note' }, t('shop.note')))));
  return () => top.dispose();
}
