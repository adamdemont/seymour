// A platform's details, fetched again before they're 30 days old. YouTube's
// developer policies let Seymour keep what it fetched with its own key for 30 days; after
// that it must fetch it again or delete it (docs/api-access.md, "Keeping what YouTube
// gives"). Once a day, with housekeeping in the tab in charge, each platform with a
// refresh part is handed its items fetched longest ago, past REFRESH_DAYS, up to PER_DAY
// of them. What it answers goes out as the items' puts sent again
// (workers/library-ops.js, LocalChange.again), so the other devices take the fresh
// details rather than fetch them too. When a video is gone, the platform's details go;
// your marks, notes, tags and place in it stay.
//
// The time they were fetched is kept in ItemBodies.Details (platformAt); an item from
// before it was kept there counts from when it was added.
//
// It walks every registered module, switched on or off (0.13.1): a module that's off keeps
// its items, and the platform's rules still apply to them.

import { library } from './library.js';
import { registeredModules, loadPart } from './modules.js';
import { cleanForLibrary } from './clean.js';

const DAY = 24 * 3600_000;
/** Fetched again after this many days: well inside the 30, so a device that's been off a while still makes it. */
export const REFRESH_DAYS = 20;
/** At most this many items a day, so a large library's history spreads over days and the shared allowance lasts. */
export const PER_DAY = 5000;
/** A platform is asked about this many at once (YouTube answers about 50 videos for 1 unit)... */
export const BATCH = 50;
/** ...with this long between, which leaves room under the relay's 30 a minute for everything else. */
export const PACE_MS = 3000;

/**
 * @typedef {{ key: string, externalId: string | null, url: string | null, videoKind: string | null }} DueItem
 * @typedef {{ key: string, values: Record<string, unknown>, gone?: boolean }} Refreshed
 */

/**
 * Fetches the platforms' details again for the items that are due, a batch at a time, each
 * written as it's answered so a tab closed partway keeps what was done. Resolves with how
 * many items were refreshed and how many found gone.
 * @param {number} [now]
 * @param {{ pace?: number }} [o] the wait between batches (the tests' is 0)
 */
export async function refreshPlatforms(now = Date.now(), { pace = PACE_MS } = {}) {
  const total = { refreshed: 0, gone: 0 };
  for (const plug of registeredModules().flatMap((m) => m.platforms ?? [])) {
    const part = /** @type {import('./modules.js').PlatformPart | null} */ (await loadPart(plug.part));
    if (!part?.refresh) continue;
    /** @type {Array<DueItem & { details: string | null }>} */
    const due = await library.query('platform.refreshDue', { platform: plug.id, before: now - REFRESH_DAYS * DAY, limit: PER_DAY }).catch(() => []);
    const done = { refreshed: 0, gone: 0 };
    for (let i = 0; i < due.length; i += BATCH) {
      if (i > 0 && pace > 0) await new Promise((r) => setTimeout(r, pace));
      const batch = due.slice(i, i + BATCH);
      /** @type {Refreshed[]} */ let answers;
      try {
        answers = await part.refresh(batch.map(({ key, externalId, url, videoKind }) => ({ key, externalId, url, videoKind })));
      } catch (e) {
        // The day's allowance used up, or the relay away: the rest wait for tomorrow.
        console.error(`refreshing ${plug.id}`, e);
        break;
      }
      const byKey = new Map(batch.map((d) => [d.key, d]));
      /** @type {import('./library.js').LocalChange[]} */ const changes = [];
      for (const a of answers) {
        const was = byKey.get(a.key);
        if (!was) continue;
        /** @type {Record<string, unknown>} */ let details = {};
        try { details = was.details ? JSON.parse(was.details) ?? {} : {}; } catch { /* unreadable: start again */ }
        const { gone: _, ...kept } = details;
        /** @type {Record<string, unknown>} */
        const v = { ...a.values, 'ItemBodies.Details': JSON.stringify({ ...kept, platformAt: now, ...(a.gone ? { gone: true } : {}) }) };
        const summary = v['ItemBodies.Summary'];
        if (typeof summary === 'string') v['ItemBodies.Summary'] = cleanForLibrary(summary, was.url).html;
        changes.push({ o: 'put', again: true, t: 'Items', k: a.key, v });
        if (a.gone) done.gone += 1; else done.refreshed += 1;
      }
      if (changes.length) await library.change(changes);
    }
    if (done.refreshed + done.gone) await library.logEvent('items.refreshed', { platform: plug.id, count: done.refreshed + done.gone, gone: done.gone }, {}).catch(() => {});
    total.refreshed += done.refreshed;
    total.gone += done.gone;
  }
  return total;
}
