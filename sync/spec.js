// @ts-nocheck: Phase 1 code, proven by its tests; typed as it is touched.
// What syncs, table by table (docs/sync.md, "What a change says").
//
// Every synced row has a key that is the same on every device. A row is created by a
// "put", changed by "sets", and deleted at most once, for good. Its columns are of two
// kinds:
//
//   fixed   written when the row is created and changed only by a newer put: a feed that
//           changes an item it already sent (an event moved, an alert updated, an
//           incident resolved) is sent again as a put
//   groups  named sets of columns that change together. Each group keeps the newest
//           deliberate change; until there is one, it shows the value the row was
//           created with. Grouping keeps related columns from mixing: an item's category
//           and who filed it always come from the same change.
//
// Links to other synced rows travel as keys and are stored as this device's IDs:
//
//   refs     column -> table it links to. A link to a row that was deleted reads as
//            empty; a link to a row this device hasn't received yet fills in when it
//            arrives.
//   parents  links the row can't exist without (when they're set). An item whose feed
//            is deleted for good goes with it on every device; one that arrives before
//            its feed waits for it.
//   toggle   rows that come and go (an item's tag, its place in Up Next): created once,
//            then switched on and off by the "present" group, since deletes are final.
//   parts    other tables holding more of the same row (an item's text), joined by ID.
//   coalesce groups that change often (a podcast's playback position). A newer change to
//            one replaces an older change to it that hasn't been uploaded yet, so a
//            device sends one position per sync, not one every few seconds.
//
// Device-only columns (Sources.LastFetchedAt...) and columns each device works out for
// itself (Items.SourceCategoryID, Items.SourceTrashed) are simply not listed, so sync never
// reads or writes them.
//
// Deleting moves a row to the Trash: a set to its "trash" group, which restoring undoes.
// Only deleting from the Trash, or emptying it, sends a delete.

// The rules themselves are schema version 2's (db/v2/sync-spec.js; docs/data-model.md):
// every table that syncs, and the order rows are created in. This file keeps the helpers
// that read them.
import { SPEC, ORDER } from '../db/v2/sync-spec.js';

export { SPEC, ORDER };

// Every column a change for this table may carry, and the group each belongs to.
/** @param {string} table @param {Record<string, any>} [specs] */
export function columnsOf(table, specs = SPEC) {
  const spec = specs[table];
  const out = new Map();
  for (const c of spec.fixed) out.set(c, null);
  for (const [group, cols] of Object.entries(spec.groups)) for (const c of cols) out.set(c, group);
  if (spec.toggle) out.set('present', 'present');
  return out;
}

// Which synced tables link to this one, and by which column, for deletes and arrivals.
/** @param {string} table @param {Record<string, any>} [specs] */
export function linksTo(table, specs = SPEC) {
  const out = [];
  for (const [t, spec] of Object.entries(specs)) {
    for (const [col, target] of Object.entries(spec.refs ?? {})) {
      if (target === table) out.push({ table: t, column: col, parent: (spec.parents ?? []).includes(col) });
    }
  }
  return out;
}
