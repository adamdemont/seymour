// What this module reads from an alert feed's items as they arrive (core/modules.js,
// refine): each alert's severity, area, when it starts and when it expires (4.6.1). An
// update to an earlier alert (CAP's references) is sent as that alert, again, when Group
// updates to the same alert is on; a cancellation ends it now; a test or exercise isn't
// added. Runs for every feed's items, so anything not an Alerts feed's is left alone.

import { setting } from '../../core/settings.js';
import { alertOf, textOf } from './cap.js';

/**
 * @param {import('../../core/feed-parse.js').ParsedItem} item
 * @param {import('../../core/feed-parse.js').ParsedFeed} _feed
 * @param {import('../../core/modules.js').RefineAbout} about
 * @returns {Partial<import('../../core/feed-parse.js').ParsedItem> | null}
 */
export default function refine(item, _feed, about) {
  if (about?.itemType !== 'Alert' || about.feedType === 'Status') return null;
  const a = alertOf(item);
  if (a.status && !/^actual$/i.test(a.status)) return { leaveOut: true }; // Test, Exercise, Draft, System
  /** @type {Partial<import('../../core/feed-parse.js').ParsedItem>} */ const out = {
    severity: a.severity, area: a.area, startTime: a.start ?? item.publishedAt ?? null, endTime: a.end,
  };
  if (/^cancel$/i.test(a.kind ?? '')) out.endTime = Math.min(a.end ?? Date.now(), Date.now());
  if (a.references.length && setting('alerts_group') !== false) {
    // An earlier alert's id, as this feed names its entries: its own id with the identifier swapped.
    const own = textOf(/** @type {any} */ (item.extra)?.['cap:identifier']) ?? item.externalId.split('/').pop() ?? '';
    const prefix = own && item.externalId.endsWith(own) ? item.externalId.slice(0, -own.length) : '';
    out.replaces = [...new Set(a.references.flatMap((r) => [r, `${prefix}${r}`]))];
  }
  return out;
}
