// What Connections' Test asks (0.11.1), loaded when it's pressed: the cheapest real
// question for each. Mastodon's is asked of mastodon.social, the largest server; each
// account's own server is asked when its feed is checked.

import { timed } from '../../core/connection-tests.js';
import { askJson, BLUESKY } from './api.js';

/** @type {Record<'bluesky' | 'mastodon', () => Promise<import('../../core/modules.js').ConnectionResult>>} */
export const TESTS = {
  bluesky: () => timed('bluesky', async () => typeof (await askJson(`${BLUESKY}/com.atproto.identity.resolveHandle?handle=bsky.app`, { service: 'bluesky', site: 'Bluesky' }))?.json?.did === 'string'),
  mastodon: () => timed('mastodon', async () => typeof (await askJson('https://mastodon.social/api/v2/instance', { service: 'mastodon', site: 'mastodon.social' }))?.json?.domain === 'string'),
};
