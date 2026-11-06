// What this module reads from a status page's items as they arrive (core/modules.js,
// refine): each incident's latest state, whether it's resolved and when, and what it
// affects (5.5.1). With Updates to one incident on Grouped as one item, an incident the
// library has already is updated when its page adds to it (ParsedItem.refresh); on Each
// update its own item, each new state arrives as an item of its own. Scheduled maintenance
// is left out with Scheduled maintenance on Hide. Runs for every feed's items, so anything
// not a status page's is left alone.

import { setting } from '../../core/settings.js';
import { stateOf, isResolved, isMaintenance, affectedOf, newestUpdateAt } from './incident.js';

/**
 * @param {import('../../core/feed-parse.js').ParsedItem} item
 * @param {import('../../core/feed-parse.js').ParsedFeed} _feed
 * @param {import('../../core/modules.js').RefineAbout} about
 * @returns {Partial<import('../../core/feed-parse.js').ParsedItem> | null}
 */
export default function refine(item, _feed, about) {
  if (about?.feedType !== 'Status') return null;
  const html = item.content ?? item.summary;
  const state = stateOf(html);
  if (setting('status_maintenance') === 'hide' && isMaintenance(state, item.name, html)) return { leaveOut: true };
  const now = Date.now();
  const latest = newestUpdateAt(html, now);
  /** @type {Partial<import('../../core/feed-parse.js').ParsedItem>} */ const out = {
    startTime: item.publishedAt || latest || null,
    endTime: isResolved(state) ? (latest ?? item.updatedAt ?? now) : null,
    area: affectedOf(html),
    severity: null,
  };
  if (setting('status_updates') === 'each') out.externalId = `${item.externalId}#${(state ?? '').toLowerCase()}${latest ?? ''}`;
  else out.refresh = true;
  return out;
}
