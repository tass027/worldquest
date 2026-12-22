/**
 * Content card for result and message pop-ups (quiz, mini-games, practice): the same gold-framed navy
 * plaque as the battle result, so every end-of-test window looks alike. Pass it to `modal()`.
 */
import { ornateFrame } from './components';

export function resultCard(children: (Node | null | undefined | false)[], cls = ''): HTMLElement {
  return ornateFrame(children.filter(Boolean) as Node[], { cls: `wf-modal ds-result ${cls}`.trim() });
}
