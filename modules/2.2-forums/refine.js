// What this module reads from a forum's items as they arrive (core/modules.js, refine):
// which thread each is, on a site whose whole threads Seymour can read (2.2.6), kept in
// its details for the reader and its download, and as its conversation
// (Items.ThreadExternalID), so a forum's messages from the same thread are known as one.

import { threadOf } from './addresses.js';

/**
 * @param {import('../../core/feed-parse.js').ParsedItem} item
 * @param {import('../../core/feed-parse.js').ParsedFeed} _feed
 * @param {import('../../core/modules.js').RefineAbout} about
 * @returns {Partial<import('../../core/feed-parse.js').ParsedItem> | null}
 */
export default function refine(item, _feed, about) {
  if (about?.itemType !== 'Discussion' || /** @type {any} */ (item.details)?.forum) return null;
  const where = threadOf(item, about.platform);
  if (!where) return null;
  return { details: { ...(item.details ?? {}), forum: where }, thread: `${where.origin}#${where.kind}:${where.id}` };
}
