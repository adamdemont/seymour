// Schema version 2 for the library worker (workers/library-ops.js, SchemaProfile): its
// sync rules, running totals, search, what a snapshot leaves out, and which rows and
// columns are this device's own. Slice R2 makes it the app's (docs/r2-plan.md); until
// then the tests run the library worker and the syncer on it.

import { SPEC } from './sync-spec.js';
import { rebuildTotals } from './totals.js';
import { QUERIES } from './queries.js';
import { searchLibrary } from './search.js';
import { contextFor } from './context.js';
import { relatedFor } from './related.js';
import { exportOpml } from './opml.js';

const SOURCE_STATE = ['Health', 'ErrorCount', 'LastFetchedAt', 'LastSuccessAt', 'NextFetchAt', 'HttpETag', 'HttpLastModified', 'BackCatalogCursor'];
// A snapshot leaves out this device's own tables: logs, offline copies, Undo, running
// totals, event dates, fetched thread posts, settings, the outbox and sync state.
// ItemOutLinks and EpisodePeople stay: they follow the rows they're kept from, exactly.
export const DEVICE_TABLES = ['Logs', 'Problems', 'Requests', 'OfflineCopies', 'UndoRows', 'Imports', 'TotalsSection', 'TotalsSource', 'TotalsCategory',
  'TotalsTag', 'EventDates', 'ThreadPosts', 'DeviceSettings', 'SyncOutbox', 'SyncState', 'SyncHeldIn', 'AppliedRequests'];

/** @type {import('../../workers/library-ops.js').SchemaProfile} */
export const V2 = {
  version: 2,
  spec: SPEC,
  queries: QUERIES, // the frame's (db/v2/queries.js); each screen adds its own as it's built
  // Reads that take more than one statement, run in the worker by name (library.call):
  // Search's (db/v2/search.js) and the Context panel's (db/v2/context.js).
  calls: {
    search: (/** @type {any} */ db, /** @type {any} */ p) => searchLibrary(db, String(p.text ?? ''), { limit: p.limit ?? 50, section: p.section ?? null }),
    // Settings → Import and export → Take things out: every source you follow, as OPML.
    opmlExport: (/** @type {any} */ db) => exportOpml(db),
    context: (/** @type {any} */ db, /** @type {any} */ p) => {
      const id = db.selectValue('SELECT ID FROM Items WHERE Key = ?', [String(p.key ?? '')]);
      return id == null ? null : contextFor(db, id, { perGroup: p.perGroup ?? 3 });
    },
    // Related (6.2.5): earlier articles of yours that share the title's words.
    related: (/** @type {any} */ db, /** @type {any} */ p) => {
      const id = db.selectValue('SELECT ID FROM Items WHERE Key = ?', [String(p.key ?? '')]);
      return id == null ? [] : relatedFor(db, id, { limit: p.limit ?? 3 });
    },
  },
  itemTotals: ['TotalsSection', 'TotalsSource', 'TotalsCategory', 'TotalsTag'],
  rebuildTotals,
  localTotals: null, // no totals in local time
  cleanSnapshot(db) {
    db.exec('BEGIN');
    try {
      db.exec('INSERT INTO TotalsPaused VALUES (1)');
      for (const t of DEVICE_TABLES) db.exec(`DELETE FROM ${t}`);
      db.exec("INSERT INTO ItemSearch (ItemSearch) VALUES ('delete-all')");
      db.exec(`UPDATE Sources SET Health = 'Fine', ErrorCount = 0, ${SOURCE_STATE.filter((c) => c !== 'Health' && c !== 'ErrorCount').map((c) => `${c} = NULL`).join(', ')}`);
      db.exec("DELETE FROM TotalsPaused; DELETE FROM sqlite_sequence WHERE name IN ('SyncOutbox', 'Logs', 'Problems', 'Requests', 'OfflineCopies', 'UndoRows', 'DeviceSettings', 'Imports')");
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    db.exec('VACUUM');
  },
  // Notes and tasks keep their own search indexes, which travel with their rows; the item
  // index holds only words, so it's built again on the device.
  searchReset: "INSERT INTO ItemSearch (ItemSearch) VALUES ('delete-all')",
  searchBatch(db, start, to) {
    db.exec({ sql: 'DELETE FROM ItemSearch WHERE rowid > ? AND rowid <= ?', bind: [start, to] });
    db.exec({ sql: `INSERT INTO ItemSearch (rowid, Title, Author, Summary, Content, Transcript)
      SELECT i.ID, i.Title, i.Author, plain_text(b.Summary), plain_text(coalesce(b.FullContent, b.Content)), b.Transcript
      FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID WHERE i.ID > ? AND i.ID <= ?`, bind: [start, to] });
  },
  sources: 'Sources',
  sourceColumn: 'SourceID',
  offline: 'OfflineCopies',
  sourceState: SOURCE_STATE,
  deviceKeys: { Sources: 'Key', DeviceSettings: 'SettingKey' },
  deviceColumns: { Sources: new Set(SOURCE_STATE) },
};
