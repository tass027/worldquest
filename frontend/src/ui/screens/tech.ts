/**
 * Technology tree (spec §4.7): three branches of permanent upgrades bought with gold. Nodes are laid
 * out on a grid with connectors drawn in SVG; locked nodes show their prerequisite.
 */
import { fmt, t } from '../../core/i18n';
import { store } from '../../core/store';
import { audio } from '../../core/audio';
import { engine } from '../../scenes/engine';
import { TECH_BY_ID, TECH_TREE, canUpgrade, techCost, type TechNode } from '../../game/tech-tree';
import { evaluateAndReward } from '../../game/flow';
import { button, h, icon, toast } from '../dom';
import { assetUrl } from '../ds/assets';

/** Painted brass token per research node (spec 06 in assets/ui/tokens). */
const TOKEN: Record<string, string> = {
  rifles: 'scope', optics: 'binoculars', munitions: 'shell', plating: 'armour', avionics: 'jet', naval: 'anchor',
  logistics: 'crate', medicine: 'medic', command: 'academy',
};
import { hud } from '../hud';

const BRANCH_ICON = { weapons: 'target', army: 'sword', support: 'flask' } as const;

/** Effect lines like "+8% infantry attack" built from the node's effect table. */
function effectLines(node: TechNode): string[] {
  return Object.entries(node.effect).map(([k, v]) => t(`tech.effect.${k}`, { pct: Math.round((v ?? 0) * 100) }));
}

function tokenImg(id: string): HTMLElement | null {
  const url = TOKEN[id] ? assetUrl(`ui/tokens/${TOKEN[id]}`) : undefined;
  return url ? h('img', { class: 'tech-token', src: url, alt: '', draggable: 'false' }) : null;
}

export default function techScreen(root: HTMLElement): () => void {
  engine.hide();
  const top = hud({ title: t('tech.title'), back: '/home', subtitle: t('tech.subtitle') });
  const grid = h('div', { class: 'tech-grid' });

  const buy = (node: TechNode) => {
    const lvl = store.state.tech[node.id] ?? 0;
    if (!canUpgrade(store.state.tech, node.id, store.state.gold)) { audio.play('error'); return; }
    const cost = techCost(node, lvl);
    store.update((s) => { s.gold -= cost; s.tech[node.id] = lvl + 1; });
    audio.play('unlock');
    toast(t('tech.researched', { name: t(`tech.node.${node.id}`), level: lvl + 1 }), 'success');
    evaluateAndReward();
    render();
  };

  function render(): void {
    const s = store.state;
    grid.replaceChildren(
      ...(['weapons', 'army', 'support'] as const).map((b, col) =>
        h('h2', { class: 'title sm tech-branch', style: { 'grid-column': String(col + 1), order: String(col * 4) } }, icon(BRANCH_ICON[b]), t(`tech.branch.${b}`))),
      ...TECH_TREE.map((node) => {
        const lvl = s.tech[node.id] ?? 0;
        const max = lvl >= node.maxLevel;
        const reqMet = node.requires.every((r) => (s.tech[r] ?? 0) >= 1);
        const cost = techCost(node, lvl);
        const state = max ? 'max' : !reqMet ? 'locked' : 'open';
        return h('article', {
          class: `panel tech-node ${state}`,
          // order keeps each branch title above its own nodes when the grid collapses to one column on phones
          style: { 'grid-column': String(node.pos[0] + 1), 'grid-row': String(node.pos[1] + 2), order: String(node.pos[0] * 4 + node.pos[1] + 1) },
        },
          h('header', { class: 'row' }, tokenImg(node.id), h('h3', { class: 'title sm' }, t(`tech.node.${node.id}`)), h('div', { class: 'grow' }),
            h('div', { class: 'pips', 'aria-label': t('tech.level', { n: lvl, max: node.maxLevel }) },
              ...Array.from({ length: node.maxLevel }, (_, i) => h('i', { class: i < lvl ? 'on' : '' })))),
          h('ul', { class: 'tech-effects' }, ...effectLines(node).map((l) => h('li', {}, l))),
          state === 'locked'
            ? h('p', { class: 'muted row' }, icon('lock'), t('tech.requires', { name: node.requires.map((r) => t(`tech.node.${TECH_BY_ID[r].id}`)).join(', ') }))
            : max ? h('p', { class: 'gold row' }, icon('check'), t('tech.maxed'))
              : button([icon('gold'), h('span', { class: 'num' }, fmt(cost)), h('span', {}, t('tech.research'))], () => buy(node),
                s.gold >= cost ? 'primary' : '', { disabled: s.gold < cost }));
      }));
  }

  render();
  root.append(h('section', { class: 'screen tech' }, top.el, h('div', { class: 'scroll' }, grid)));
  return () => top.dispose();
}
