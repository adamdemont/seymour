// What Connections' Test asks this module's services (0.11.1), loaded when it's pressed:
// YouTube's own channel by its @handle (1 unit, kept a day at the relay; with your own key,
// 1 of yours, which also shows the key works), and SponsorBlock and DeArrow about one
// hash prefix, as every question to them is.

import { timed } from '../../core/connection-tests.js';
import { ask, YouTubeFailed } from './api.js';
import { askRelay } from './sponsorblock.js';

const CODES = /** @type {Record<string, import('../../core/modules.js').ConnectionResult['code']>} */ ({ over_limit: 'limit', rejected: 'rejected', paused: 'paused', off: 'off', not_configured: 'notSetUp' });

/** @type {Record<'youtube' | 'sponsorBlock' | 'deArrow', () => Promise<import('../../core/modules.js').ConnectionResult>>} */
export const TESTS = {
  youtube: () => timed('youtube', async () => {
    try { await ask('channel', { handle: '@YouTube' }); return true; } catch (e) { return e instanceof YouTubeFailed ? (CODES[e.code] ?? false) : false; }
  }),
  sponsorBlock: () => timed('sponsorBlock', async () => (await askRelay('sponsorblock/segments', { prefix: '0000' })) !== null),
  deArrow: () => timed('deArrow', async () => (await askRelay('dearrow/branding', { prefixes: '0000' })) !== null),
};
