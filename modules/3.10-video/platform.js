// YouTube as a platform (core/modules.js, PlatformPart; Feeds.Platform = YouTube):
//   fill   new videos from the feed get their lengths, and live or premiere, before
//          they're written: one request for up to 50 (3.10.4, 3.10.6)
//   older  a channel's whole upload list, or a playlist's, 50 a page, for the core's
//          older-items runner (3.10.3, core/older-items.js)
//   refresh what came from YouTube, fetched again for 50 videos at a time before it's
//          30 days old, as YouTube's policies ask (core/platform-refresh.js)
// All through the relay, with Seymour's key (api.js).

import { setting } from '../../core/settings.js';
import { ask } from './api.js';
import { videoIdOf, uploadsOf } from './ids.js';
import { applyDetails, fromList, refreshed } from './items.js';

const MAX_IDS = 50;

/** @type {import('../../core/modules.js').PlatformPart} */
export default {
  async fill(items) {
    const ids = [...new Set(items.map((it) => videoIdOf(it)).filter((id) => id !== null))].slice(0, MAX_IDS);
    if (!ids.length) return;
    const r = await ask('videos', { ids: ids.join(',') }).catch(() => null);
    if (r?.videos) applyDetails(items, r.videos);
  },
  async older(platformId, cursor) {
    const r = await ask('list', { playlist: uploadsOf(platformId), ...(cursor ? { page: cursor } : {}) });
    if (!r) return { items: [], next: null, total: 0 }; // the playlist is gone, or private now
    const shorts = /** @type {import('./items.js').Shorts} */ (String(setting('youtube_shorts') ?? 'hide'));
    return { items: (r.videos ?? []).map((/** @type {any} */ v) => fromList(v, shorts)), next: r.next ?? null, total: r.total ?? null };
  },
  async refresh(items) {
    const withIds = items.map((it) => ({ it, id: videoIdOf(it) })).filter((x) => x.id !== null).slice(0, MAX_IDS);
    if (!withIds.length) return [];
    // Throws when YouTube can't be asked (the day's allowance used up): nothing changes.
    const r = await ask('videos', { ids: [...new Set(withIds.map((x) => /** @type {string} */ (x.id)))].join(','), full: '1' });
    /** @type {Map<string, any>} */ const byId = new Map((r?.videos ?? []).map((/** @type {any} */ v) => [v.id, v]));
    return withIds.map(({ it, id }) => ({ key: it.key, ...refreshed(it, /** @type {string} */ (id), byId.get(/** @type {string} */ (id)) ?? null) }));
  },
};
