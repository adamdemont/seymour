// What the library worker needs to know about a schema (docs/r2-plan.md): its sync rules,
// queries, running totals, search indexes, what a snapshot leaves out, and which rows and
// columns are this device's own. This is schema version 1, the first build's, which
// LibraryOps uses unless it's given another (db/v2/profile.js). Moved here unchanged from
// workers/library-ops.js; slice R2 deletes it with version 1.

import { SPEC } from '../sync/spec.js';
import { QUERIES } from '../core/queries.js';
import { cleanSnapshot } from '../sync/snapshot.js';
import { rebuildTotals } from '../db/totals.js';

const TOTALS = ['TotalsFeed', 'TotalsCategory', 'TotalsType', 'TotalsTag', 'TotalsMonth', 'TotalsDay', 'TotalsHour', 'TotalsAuthor'];
const local = "CAST(strftime('%s', PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER)";

/** @type {import('./library-ops.js').SchemaProfile} */
export const V1 = {
  version: 1,
  spec: SPEC,
  queries: QUERIES,
  // The totals a change to an item can move.
  itemTotals: TOTALS,
  rebuildTotals,
  // TotalsMonth, TotalsDay and TotalsHour count in the device's time zone, and TotalsAuthor
  // came after libraries already had items: counted again when that changes.
  localTotals: `DELETE FROM TotalsMonth; DELETE FROM TotalsDay; DELETE FROM TotalsHour; DELETE FROM TotalsAuthor;
    INSERT INTO TotalsMonth (Month, Items) SELECT strftime('%Y-%m', PublishedAt / 1000, 'unixepoch', 'localtime'), count(*) FROM Items WHERE NOT InTrash GROUP BY 1;
    INSERT INTO TotalsDay (Day, Items, Unread, Read, Favorites, Saved) SELECT ${local} / 86400, count(*), sum(IsUnread), sum(ReadAt IS NOT NULL),
      sum(FavoritedAt IS NOT NULL), sum(SavedAt IS NOT NULL) FROM Items WHERE NOT InTrash GROUP BY 1;
    INSERT INTO TotalsHour (WeekHour, Items) SELECT (${local} / 3600 + 96) % 168, count(*) FROM Items WHERE NOT InTrash GROUP BY 1;
    INSERT INTO TotalsAuthor (Author, Items) SELECT coalesce(AuthorName, '') COLLATE NOCASE, count(*) FROM Items WHERE NOT InTrash GROUP BY 1`,
  cleanSnapshot,
  searchReset: "INSERT INTO ItemSearch (ItemSearch) VALUES ('delete-all'); INSERT INTO TitleSearch (TitleSearch) VALUES ('delete-all')",
  /** Builds the search entries of items start < ID <= to; last: the final piece. */
  searchBatch(/** @type {any} */ db, /** @type {number} */ start, /** @type {number} */ to, /** @type {boolean} */ last) {
    db.exec({ sql: 'DELETE FROM ItemSearch WHERE rowid > ? AND rowid <= ?', bind: [start, to] });
    db.exec({ sql: `INSERT INTO ItemSearch (rowid, Name, Summary, Content, Transcript)
      SELECT i.ID, i.Name, plain_text(b.Summary), plain_text(coalesce(b.FullContent, b.Content)), b.Transcript
      FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID WHERE i.ID > ? AND i.ID <= ?`, bind: [start, to] });
    if (last) db.exec("INSERT INTO TitleSearch (TitleSearch) VALUES ('delete-all'); INSERT INTO TitleSearch (rowid, Name, Creator, Description) SELECT ID, Name, Creator, Description FROM Titles");
  },
  // A snapshot replacing the library: this device's own rows, moved to the snapshot's numbering.
  sources: 'Feeds',
  sourceColumn: 'FeedID',
  offline: 'OfflineItems',
  sourceState: ['KeepOffline', 'ErrorCount', 'LastFetchedAt', 'LastSuccessAt', 'NextFetchAt', 'HttpETag', 'HttpLastModified', 'OlderItemsCursor'],
  // Columns the page may write directly, never through the merge.
  deviceKeys: { Feeds: 'Key', DeviceSettings: 'SettingKey' },
  deviceColumns: {
    Feeds: new Set(['KeepOffline', 'LastFetchedAt', 'LastSuccessAt', 'ErrorCount', 'NextFetchAt', 'HttpETag', 'HttpLastModified', 'OlderItemsCursor']),
  },
};
