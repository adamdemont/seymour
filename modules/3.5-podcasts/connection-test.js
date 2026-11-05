// What Connections' Test asks this module's services (0.11.1), loaded when it's pressed:
// a search for "podcast" in each directory, which costs nothing (Apple has no key, and
// Podcast Index keeps each answer an hour at the relay, or uses your own key's allowance).

import { timed } from '../../core/connection-tests.js';
import apple from './apple.js';
import podcastIndex, { SearchRefused } from './podcast-index.js';

/** @type {Record<'apple' | 'podcastIndex', () => Promise<import('../../core/modules.js').ConnectionResult>>} */
export const TESTS = {
  apple: () => timed('applePodcasts', async () => Array.isArray(await apple.search('podcast'))),
  podcastIndex: () => timed('podcastIndex', async () => {
    try { return Array.isArray(await podcastIndex.search('podcast')); } catch (e) { return e instanceof SearchRefused ? /** @type {any} */ (e.code) : false; }
  }),
};
