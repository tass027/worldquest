/**
 * Final battle against the Shadow Regent (/finale) and its epilogue (/finale/end). Opens once every
 * country is conquered; the battle itself is a Warfront battle in the Regent's citadel.
 */
import { go } from '../../core/router';
import { store } from '../../core/store';
import { CITADEL_ID, finaleOpen } from '../../game/story';
import { playStory } from '../story';
import warfrontScreen from './warfront';

export default function finaleScreen(root: HTMLElement, params: { end?: string }): () => void {
  if (!finaleOpen(store.state.progress)) {
    setTimeout(() => go('/world'), 0);
    return () => undefined;
  }
  if (params.end) {
    // Epilogue over the home screen: the dialogue stays up while home loads underneath.
    setTimeout(() => { go('/home'); playStory('finale:outro'); }, 0);
    return () => undefined;
  }
  return warfrontScreen(root, { id: CITADEL_ID, final: '1' });
}
