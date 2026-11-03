// What a snapshot holds (docs/sync.md, "New devices"): the library's database file, minus
// everything that belongs to one device. Shared by the library worker, which makes and
// loads snapshots (workers/library-ops.js), and the measurement that chose this way
// (sync/measure-snapshot.js).
//
// Left out: logs, problems, offline items, Undo, running totals, event dates, device
// settings, the outbox, sync state, request ids, the search indexes, and the device-only
// columns of feeds. Kept: every synced row, with the sync stamps, held rows, waiting links
// and how far the library has applied each device's log (SyncApplied), so nothing in
// flight is lost. The device that loads one counts the totals and builds the search
// indexes itself.

/** Tables emptied in a snapshot, each this device's own. */
export const DEVICE_TABLES = ['Logs', 'Problems', 'Requests', 'OfflineItems', 'UndoRows', 'TotalsFeed', 'TotalsCategory', 'TotalsType',
  'TotalsTag', 'TotalsMonth', 'TotalsDay', 'TotalsHour', 'TotalsAuthor', 'EventDates', 'DeviceSettings', 'SyncOutbox', 'SyncState', 'AppliedRequests'];

/** Feeds' columns that stay on each device (db/schema.sql, "This device only"). */
export const FEED_DEVICE_COLUMNS = ['LastFetchedAt', 'LastSuccessAt', 'NextFetchAt', 'HttpETag', 'HttpLastModified', 'OlderItemsCursor'];

/** The search indexes, built again from the items and titles. */
export const REBUILD_SEARCH = `INSERT INTO ItemSearch (ItemSearch) VALUES ('delete-all'); INSERT INTO TitleSearch (TitleSearch) VALUES ('delete-all');
  INSERT INTO ItemSearch (rowid, Name, Summary, Content, Transcript)
  SELECT i.ID, i.Name, plain_text(b.Summary), plain_text(coalesce(b.FullContent, b.Content)), b.Transcript
  FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID;
  INSERT INTO TitleSearch (rowid, Name, Creator, Description) SELECT ID, Name, Creator, Description FROM Titles`;

/**
 * Empties a copy of a library of everything that belongs to its device, then compacts it.
 * The running totals are paused while the device's parts go, so their triggers never run,
 * and the pause goes last, so the file loads with its totals working.
 * @param {any} db the copy, opened on its own
 */
export function cleanSnapshot(db) {
  db.exec('BEGIN');
  try {
    db.exec('INSERT INTO TotalsPaused VALUES (1)');
    for (const t of DEVICE_TABLES) db.exec(`DELETE FROM ${t}`);
    db.exec("INSERT INTO ItemSearch (ItemSearch) VALUES ('delete-all'); INSERT INTO TitleSearch (TitleSearch) VALUES ('delete-all')");
    db.exec(`UPDATE Feeds SET KeepOffline = 0, ErrorCount = 0, ${FEED_DEVICE_COLUMNS.map((c) => `${c} = NULL`).join(', ')}`);
    db.exec("DELETE FROM TotalsPaused; DELETE FROM sqlite_sequence WHERE name IN ('SyncOutbox', 'Logs', 'Problems', 'Requests', 'OfflineItems', 'UndoRows', 'DeviceSettings')");
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  db.exec('VACUUM');
}
