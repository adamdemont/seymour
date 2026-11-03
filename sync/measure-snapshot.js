// How should a new device get a library: as the database file itself, or as a stream of
// rows that it inserts one by one (spike 2's way)? Measured at 1,000 feeds and 100,000
// items with SQLite's WebAssembly build.
//   npm run measure:snapshot     (about two minutes)
//
// Database file: copy the library, empty everything that belongs to one device (logs,
// offline items, totals, the search index...), compact it, and compress it. The new
// device writes the file, then rebuilds the search index and totals itself.
//
// Rows: every synced row as a line of JSON, compressed. The new device inserts them into
// an empty library, which builds every index, the search index and totals as it goes.

import { gzipSync, gunzipSync } from 'node:zlib';
import { openLibrary, rebuildTotals, totalsMismatches, sqlite, SCHEMA } from '../db/testing.js';
import { checkLibraryFile } from '../db/file-check.js';
import { registerPlainText } from '../db/plain-text.js';
import { buildLibrary } from '../db/sample-library.js';

const ITEMS = Number(process.env.ITEMS || 100_000);
const sqlite3 = await sqlite();
const { capi, wasm } = sqlite3;
const mb = (n) => `${(n / 1e6).toFixed(1)} MB`;
const s = (ms) => `${(ms / 1000).toFixed(1)} s`;
const timed = (fn) => { const t = performance.now(); const value = fn(); return { ms: performance.now() - t, value }; };

function exportDb(db) { return capi.sqlite3_js_db_export(db.pointer); }
function importDb(bytes) {
  const db = new sqlite3.oo1.DB(':memory:');
  const p = wasm.allocFromTypedArray(bytes);
  const rc = capi.sqlite3_deserialize(db.pointer, 'main', p, bytes.byteLength, bytes.byteLength,
    capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE);
  if (rc) throw new Error(`deserialize failed: ${rc}`);
  db.exec('PRAGMA foreign_keys = ON');
  registerPlainText(db);
  return db;
}

// What a snapshot leaves out: everything that belongs to one device.
const DEVICE_TABLES = ['Logs', 'Problems', 'Requests', 'OfflineItems', 'UndoRows', 'TotalsFeed', 'TotalsCategory', 'TotalsType',
  'TotalsTag', 'TotalsMonth', 'TotalsDay', 'TotalsHour', 'TotalsAuthor', 'EventDates', 'DeviceSettings', 'SyncOutbox', 'SyncState'];
const FEED_DEVICE_COLUMNS = ['LastFetchedAt', 'LastSuccessAt', 'NextFetchAt', 'HttpETag', 'HttpLastModified', 'OlderItemsCursor'];

const REBUILD_SEARCH = `INSERT INTO ItemSearch (rowid, Name, Summary, Content, Transcript)
  SELECT i.ID, i.Name, plain_text(b.Summary), plain_text(coalesce(b.FullContent, b.Content)), b.Transcript
  FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID;
  INSERT INTO TitleSearch (rowid, Name, Creator, Description) SELECT ID, Name, Creator, Description FROM Titles`;

console.log(`Building a library of ${ITEMS.toLocaleString()} items...`);
const source = await openLibrary();
buildLibrary(source, { items: ITEMS });

// The sync stamps a real library carries (docs/sync.md, "Merging"): every row's put, and
// a stamp for each group someone changed (read, favorite, saved, playback, trash).
let tick = Date.UTC(2026, 0, 1);
const stamp = () => `${(tick += 997).toString(36).padStart(9, '0')}00000${'abcdefghijkl'}`;
source.exec('BEGIN');
const addStamp = source.prepare('INSERT INTO SyncClock (TableName, Key, Field, Stamp) VALUES (?, ?, ?, ?)');
for (const t of ['Categories', 'Tags', 'Feeds']) for (const k of source.selectValues(`SELECT Key FROM ${t}`)) addStamp.bind([t, k, '', stamp()]).stepReset();
const each = source.prepare('SELECT Key, ReadAt, FavoritedAt, SavedAt, PlaybackPosition, TrashedAt FROM Items');
while (each.step()) {
  const [k, read, fav, saved, pos, trashed] = each.get([]);
  addStamp.bind(['Items', k, '', stamp()]).stepReset();
  if (read != null) addStamp.bind(['Items', k, 'read', stamp()]).stepReset();
  if (fav != null) addStamp.bind(['Items', k, 'favorite', stamp()]).stepReset();
  if (saved != null) addStamp.bind(['Items', k, 'saved', stamp()]).stepReset();
  if (pos != null) addStamp.bind(['Items', k, 'playback', stamp()]).stepReset();
  if (trashed != null) addStamp.bind(['Items', k, 'trash', stamp()]).stepReset();
}
each.finalize(); addStamp.finalize();
source.exec('COMMIT');
const clockBytes = (db) => db.selectValue("SELECT sum(pgsize) FROM dbstat WHERE name = 'SyncClock'");
const stampRows = source.selectValue('SELECT count(*) FROM SyncClock');
const stampSize = clockBytes(source);
// Once every device has every change older than the horizon, puts' stamps go and old
// sets keep only an empty mark (Merger.prune).
const pruned = (() => {
  const db = importDb(exportDb(source));
  db.exec("DELETE FROM SyncClock WHERE Field = ''; UPDATE SyncClock SET Stamp = '' WHERE Field <> '~'; VACUUM;");
  const bytes = clockBytes(db);
  db.close();
  return bytes;
})();
const full = exportDb(source);
console.log(`The library on the first device: ${mb(full.byteLength)}\n`);

/* ------------------------------------------------------------------ database file */

const make = timed(() => {
  const copy = importDb(full);
  copy.exec('INSERT INTO TotalsPaused VALUES (1)'); // emptying device tables mustn't touch totals logic
  for (const t of DEVICE_TABLES) copy.exec(`DELETE FROM ${t}`);
  copy.exec("INSERT INTO ItemSearch (ItemSearch) VALUES ('delete-all'); INSERT INTO TitleSearch (TitleSearch) VALUES ('delete-all')");
  copy.exec(`UPDATE Feeds SET KeepOffline = 0, ErrorCount = 0, ${FEED_DEVICE_COLUMNS.map((c) => `${c} = NULL`).join(', ')}`);
  copy.exec('VACUUM');
  const bytes = exportDb(copy);
  copy.close();
  return bytes;
});
const clean = make.value;
const zipFile = timed(() => gzipSync(clean, { level: 6 }));

const loadFile = timed(() => {
  const bytes = gunzipSync(zipFile.value);
  const db = importDb(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
  return db;
});
const db2 = loadFile.value;
// The new device checks the file is exactly a Seymour library before using it
// (db/file-check.js): the quick check a snapshot gets, and the full one a backup gets.
const checked = timed(() => checkLibraryFile(sqlite3, db2, { schema: SCHEMA }));
if (!checked.value.ok) throw new Error(`snapshot refused: ${checked.value.problems.join(', ')}`);
const checkedDeep = timed(() => checkLibraryFile(sqlite3, db2, { schema: SCHEMA, deep: true }));
if (!checkedDeep.value.ok) throw new Error(`snapshot refused by the full check: ${checkedDeep.value.problems.join(', ')}`);
const search = timed(() => db2.exec(REBUILD_SEARCH));
const totals = timed(() => rebuildTotals(db2));
if (totalsMismatches(db2).length) throw new Error('totals wrong after loading the file');
const hits = db2.selectValue("SELECT count(*) FROM ItemSearch WHERE ItemSearch MATCH 'podcast'");
const expected = source.selectValue("SELECT count(*) FROM ItemSearch WHERE ItemSearch MATCH 'podcast'");
if (hits !== expected) throw new Error(`search differs after loading: ${hits} vs ${expected}`);
db2.close();

/* ------------------------------------------------------------------ rows */

const ITEM_COLS = ['Key', 'TypeOverride', 'ContentType', 'Name', 'AuthorName', 'PublishedAt', 'StartTime', 'EndTime', 'IsAllDay', 'DurationSeconds', 'WordCount',
  'IsPrerelease', 'ThreadExternalID', 'StoryHash', 'TrackersRemoved', 'FiledBy', 'ReadAt', 'FavoritedAt', 'SavedAt', 'PlaybackPosition', 'Mark', 'TrashedAt', 'TrashedWith', 'CreatedAt'];
const BODY_COLS = ['ExternalID', 'ItemURL', 'Summary', 'Content', 'FullContent', 'ImageURL', 'MediaURL', 'MediaType', 'MediaBytes', 'ChaptersURL',
  'Version', 'LocationText', 'EventTimeZone', 'Recurrence', 'ParentExternalID', 'CommentsURL', 'Notes'];

const writeRows = timed(() => {
  const lines = [];
  for (const r of source.selectObjects('SELECT c.*, p.Key AS ParentKey FROM Categories c LEFT JOIN Categories p ON p.ID = c.ParentID ORDER BY c.ID')) {
    lines.push(JSON.stringify(['Categories', r.Key, r.ParentKey, r.CategoryLevel, r.Name, r.Color, r.Position]));
  }
  for (const r of source.selectObjects('SELECT * FROM Tags')) lines.push(JSON.stringify(['Tags', r.Key, r.Name, r.Color, r.Position]));
  for (const r of source.selectObjects('SELECT f.*, c.Key AS CategoryKey FROM Feeds f LEFT JOIN Categories c ON c.ID = f.CategoryID')) {
    lines.push(JSON.stringify(['Feeds', r.Key, r.FeedType, r.Name, r.FeedURL, r.FeedFormat, r.CategoryKey]));
  }
  const stmt = source.prepare(`SELECT ${ITEM_COLS.map((c) => `p.${c}`).join(', ')}, f.Key AS FeedKey, c.Key AS CategoryKey, ${BODY_COLS.map((c) => `b.${c}`).join(', ')}
    FROM Items p JOIN ItemBodies b ON b.ItemID = p.ID LEFT JOIN Feeds f ON f.ID = p.FeedID LEFT JOIN Categories c ON c.ID = p.CategoryID`);
  while (stmt.step()) lines.push(JSON.stringify(['Items', ...stmt.get([])]));
  stmt.finalize();
  for (const r of source.selectArrays('SELECT p.Key, t.Key FROM ItemTags pt JOIN Items p ON p.ID = pt.ItemID JOIN Tags t ON t.ID = pt.TagID')) {
    lines.push(JSON.stringify(['ItemTags', ...r]));
  }
  for (const r of source.selectArrays('SELECT TableName, Key, Field, Stamp FROM SyncClock')) lines.push(JSON.stringify(['SyncClock', ...r]));
  return Buffer.from(lines.join('\n'));
});
const zipRows = timed(() => gzipSync(writeRows.value, { level: 6 }));

async function loadRows(paused) {
  const db = await openLibrary();
  const lines = gunzipSync(zipRows.value).toString().split('\n');
  const t = performance.now();
  db.exec('BEGIN');
  if (paused) db.exec('INSERT INTO TotalsPaused VALUES (1)');
  const cat = db.prepare('INSERT INTO Categories (Key, ParentID, CategoryLevel, Name, Color, Position) VALUES (?, (SELECT ID FROM Categories WHERE Key = ?), ?, ?, ?, ?)');
  const tag = db.prepare('INSERT INTO Tags (Key, Name, Color, Position) VALUES (?, ?, ?, ?)');
  const feed = db.prepare("INSERT INTO Feeds (Key, FeedType, Name, FeedURL, FeedFormat, CategoryID) VALUES (?, ?, ?, ?, ?, (SELECT ID FROM Categories WHERE Key = ?))");
  const item = db.prepare(`INSERT INTO Items (${ITEM_COLS.join(', ')}, FeedID, CategoryID)
    VALUES (${ITEM_COLS.map(() => '?').join(', ')}, (SELECT ID FROM Feeds WHERE Key = ?), (SELECT ID FROM Categories WHERE Key = ?))`);
  const bodyStmt = db.prepare(`INSERT INTO ItemBodies (ItemID, ${BODY_COLS.join(', ')}) VALUES (last_insert_rowid(), ${BODY_COLS.map(() => '?').join(', ')})`);
  const pt = db.prepare('INSERT INTO ItemTags (ItemID, TagID) VALUES ((SELECT ID FROM Items WHERE Key = ?), (SELECT ID FROM Tags WHERE Key = ?))');
  const clock = db.prepare('INSERT INTO SyncClock (TableName, Key, Field, Stamp) VALUES (?, ?, ?, ?)');
  const n = ITEM_COLS.length;
  for (const line of lines) {
    const r = JSON.parse(line);
    if (r[0] === 'Categories') cat.bind(r.slice(1, 3).concat(r.slice(3))).stepReset();
    else if (r[0] === 'Tags') tag.bind(r.slice(1)).stepReset();
    else if (r[0] === 'Feeds') feed.bind(r.slice(1)).stepReset();
    else if (r[0] === 'Items') {
      item.bind(r.slice(1, n + 3)).stepReset();
      bodyStmt.bind(r.slice(n + 3)).stepReset();
    } else if (r[0] === 'ItemTags') pt.bind(r.slice(1)).stepReset();
    else if (r[0] === 'SyncClock') clock.bind(r.slice(1)).stepReset();
  }
  for (const st of [cat, tag, feed, item, bodyStmt, pt, clock]) st.finalize();
  if (paused) { db.exec('DELETE FROM TotalsPaused'); rebuildTotals(db); }
  db.exec('COMMIT');
  const ms = performance.now() - t;
  if (totalsMismatches(db).length) throw new Error('totals wrong after loading rows');
  const count = db.selectValue('SELECT count(*) FROM Items');
  db.close();
  return { ms, count };
}
const rowsLive = await loadRows(false);
const rowsPaused = await loadRows(true);

/* ------------------------------------------------------------------ results */

console.log(`Sync stamps: ${stampRows.toLocaleString()} rows, ${mb(stampSize)} in the library (${mb(pruned)} once old stamps are pruned)\n`);
console.log('Database file');
console.log(`  Size: ${mb(clean.byteLength)}, compressed ${mb(zipFile.value.byteLength)}`);
console.log(`  Making it on the sending device: ${s(make.ms)} to clean and compact, ${s(zipFile.ms)} to compress`);
console.log(`  New device: ${s(loadFile.ms)} to unpack and open, ${s(checked.ms)} to check it (${s(checkedDeep.ms)} for a backup's full check), ${s(search.ms)} to rebuild search, ${s(totals.ms)} to rebuild totals`);
console.log(`  Ready to read: ${s(loadFile.ms + checked.ms + totals.ms)}; search ready: ${s(loadFile.ms + checked.ms + totals.ms + search.ms)}\n`);
console.log('Rows');
console.log(`  Size: ${mb(writeRows.value.byteLength)}, compressed ${mb(zipRows.value.byteLength)}`);
console.log(`  Making it: ${s(writeRows.ms)} to read the rows, ${s(zipRows.ms)} to compress`);
console.log(`  New device, inserting ${rowsLive.count.toLocaleString()} items: ${s(rowsLive.ms)} with totals kept as it goes, ${s(rowsPaused.ms)} with totals rebuilt at the end`);
source.close();
