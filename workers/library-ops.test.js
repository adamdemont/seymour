// The library worker's operations on an in-memory library (schema version 2): changes go
// through the merge and the outbox, apply once per request id, and report the tables they
// touched; queries see them; device-only writes stay out of the outbox.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openLibrary } from '../db/testing.js';
import { LibraryOps, syncError } from './library-ops.js';

const source = (key) => ({ o: 'put', t: 'Sources', k: key, v: { Section: 'Articles', SourceKind: 'Site', Name: 'Field Notes', Address: 'https://fieldnotes.example/feed.xml', Format: 'RSS', CreatedAt: 1_700_000_000_000 } });
const item = (key, sourceKey, n) => ({ o: 'put', t: 'Items', k: key, v: { SourceID: sourceKey, Section: 'Articles', Kind: 'Post', Title: `Item ${n}`, PublishedAt: 1_700_000_000_000 + n,
  'ItemBodies.ExternalID': `e${n}`, 'ItemBodies.Content': '<p>Hello</p>', CreatedAt: 1_700_000_000_000 } });
const NOW = 1_800_000_000_000;

test('a source and its items arrive, count and read, through the merge', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db);
  assert.equal(ops.deviceId.length, 12);
  let r = ops.change('r1', [source('f1'), item('i1', 'f1', 1), item('i2', 'f1', 2)]);
  assert.equal(r.applied, true);
  assert.ok(r.tables.includes('Items') && r.tables.includes('TotalsSection'));
  const counts = () => Object.fromEntries(ops.query('panel.sectionCounts', { now: NOW, todayEnd: NOW }).map((x) => [x.section, x.count]));
  assert.equal(counts().articles, 2);
  assert.equal(ops.query('panel.sources')[0].unread, 2);
  // Marking read is a set on the item's read group.
  r = ops.change('r2', [{ o: 'set', t: 'Items', k: 'i2', v: { ReadAt: 1_700_000_000_500 } }]);
  assert.equal(counts().articles, 1);
  // Everything went to the outbox, stamped by this device.
  const outbox = db.selectValues('SELECT Change FROM SyncOutbox ORDER BY Seq').map((c) => JSON.parse(c));
  assert.equal(outbox.length, 4);
  assert.ok(outbox.every((c) => c.h.endsWith(ops.deviceId)));
  assert.equal(ops.info().outbox, 4);
  ops.close(); db.close();
});

test('a put sent again carries the rest of the row as it stands, so it goes out whole; your own changes stay; a row gone since sends nothing', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db);
  const video = { ...source('f1'), v: { ...source('f1').v, Section: 'Videos', SourceKind: 'Channel', Platform: 'YouTube' } };
  const short = { ...item('i1', 'f1', 1), v: { ...item('i1', 'f1', 1).v, Section: 'Videos', Kind: 'Short', 'VideoDetails.Platform': 'YouTube', 'VideoDetails.VideoID': 'aaaaaaaaaaa',
    'VideoDetails.DurationSeconds': 61, 'ItemBodies.ImageURL': 'https://i.ytimg.com/old.jpg', URL: 'https://www.youtube.com/shorts/aaaaaaaaaaa' } };
  ops.change('r1', [video, short]);
  ops.change('r2', [{ o: 'set', t: 'Items', k: 'i1', v: { ReadAt: 5 } }, { o: 'set', t: 'Items', k: 'i1', v: { FavoritedAt: 6 } }, { o: 'set', t: 'Items', k: 'i1', v: { Title: 'My name for it', Author: null } }]);
  const before = db.selectValue('SELECT count(*) FROM SyncOutbox');
  const r = ops.change('r3', [
    { o: 'put', again: true, t: 'Items', k: 'i1', v: { 'VideoDetails.DurationSeconds': 62, 'ItemBodies.ImageURL': 'https://i.ytimg.com/new.jpg' } },
    { o: 'put', again: true, t: 'Items', k: 'gone-since', v: { Title: 'x' } },
  ]);
  assert.equal(r.applied, true);
  const one = db.selectObject(`SELECT i.Title, i.Kind, v.DurationSeconds, i.ReadAt, i.FavoritedAt, i.CreatedAt, b.ImageURL, i.URL, b.Content, b.ExternalID
    FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID JOIN VideoDetails v ON v.ItemID = i.ID WHERE i.Key = 'i1'`);
  assert.deepEqual(one, {
    Title: 'My name for it', Kind: 'Short', DurationSeconds: 62, ReadAt: 5, FavoritedAt: 6, CreatedAt: 1_700_000_000_000,
    ImageURL: 'https://i.ytimg.com/new.jpg', URL: 'https://www.youtube.com/shorts/aaaaaaaaaaa', Content: '<p>Hello</p>', ExternalID: 'e1',
  });
  // One change went out, for the row that's here: a whole put, its source by key, as any device's put.
  const sent = db.selectValues('SELECT Change FROM SyncOutbox ORDER BY Seq').slice(before).map((c) => JSON.parse(c));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].o, 'put');
  assert.equal(sent[0].v.SourceID, 'f1');
  assert.equal(sent[0].v['ItemBodies.Content'], '<p>Hello</p>');
  assert.equal(sent[0].v.CreatedAt, 1_700_000_000_000);
  assert.ok(!('again' in sent[0]) && !('ReadAt' in sent[0].v) && !('Title' in sent[0].v), 'only the put\'s own columns');
  // On another device it lands as any put: the fresh details, and the marks it already had.
  const db2 = await openLibrary();
  const other = new LibraryOps(db2);
  for (const c of db.selectValues('SELECT Change FROM SyncOutbox ORDER BY Seq').map((x) => JSON.parse(x))) other.merger.apply(c);
  assert.deepEqual(db2.selectObject("SELECT i.Title, i.FavoritedAt, b.ImageURL FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID WHERE i.Key = 'i1'"),
    { Title: 'My name for it', FavoritedAt: 6, ImageURL: 'https://i.ytimg.com/new.jpg' });
  assert.throws(() => ops.change('r4', [{ o: 'set', again: true, t: 'Items', k: 'i1', v: { ReadAt: 1 } }]), /Only a put/);
  ops.close(); db.close(); other.close(); db2.close();
});

test('a request sent twice applies once', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db);
  ops.change('r1', [source('f1'), item('i1', 'f1', 1)]);
  const again = ops.change('r1', [source('f1'), item('i1', 'f1', 1)]);
  assert.equal(again.applied, false);
  assert.equal(db.selectValue('SELECT count(*) FROM SyncOutbox'), 2);
  ops.close(); db.close();
});

test('progress replaces the unsent progress in the outbox', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db);
  ops.change('r1', [source('f1'), item('i1', 'f1', 1)]);
  ops.change('r2', [{ o: 'set', t: 'Items', k: 'i1', v: { Progress: 10, ProgressAt: 1 } }]);
  ops.change('r3', [{ o: 'set', t: 'Items', k: 'i1', v: { Progress: 20, ProgressAt: 2 } }]);
  const positions = db.selectValues('SELECT Change FROM SyncOutbox WHERE Coalesce IS NOT NULL').map((c) => JSON.parse(c).v.Progress);
  assert.deepEqual(positions, [20]);
  assert.equal(db.selectValue("SELECT Progress FROM Items WHERE Key = 'i1'"), 20);
  ops.close(); db.close();
});

test('device-only writes change the row and nothing in the outbox', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db);
  ops.change('r1', [source('f1')]);
  const r = ops.deviceWrite('r2', [{ table: 'Sources', key: 'f1', values: { LastFetchedAt: 5, HttpETag: 'abc' } }, { table: 'DeviceSettings', key: 'theme', values: { value: 'daylight' } }]);
  assert.deepEqual(r.tables.sort(), ['DeviceSettings', 'Sources']);
  assert.equal(ops.query('frame.following', { now: NOW })[0].lastFetchedAt, 5);
  assert.deepEqual(ops.query('settings.all'), [{ key: 'theme', value: '"daylight"', device: 1 }]);
  assert.equal(db.selectValue('SELECT count(*) FROM SyncOutbox'), 1);
  assert.throws(() => ops.deviceWrite('r3', [{ table: 'Categories', key: 'c', values: { Name: 'x' } }]));
  // A synced column of a table with device-only ones goes through the merge, never here.
  assert.throws(() => ops.deviceWrite('r4', [{ table: 'Sources', key: 'f1', values: { Name: 'Renamed' } }]), /through the merge/);
  assert.throws(() => ops.deviceWrite('r5', [{ table: 'Items', key: 'i1', values: { ReadAt: 1 } }]));
  ops.close(); db.close();
});

test('the clock survives a reopen, and the device id is kept', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db, { now: () => 1_800_000_000_000 });
  ops.change('r1', [source('f1')]);
  const id = ops.deviceId;
  ops.close();
  const again = new LibraryOps(db, { now: () => 1_700_000_000_000 }); // a clock set back
  assert.equal(again.deviceId, id);
  again.change('r2', [source('f2')]);
  const stamps = db.selectValues('SELECT Change FROM SyncOutbox ORDER BY Seq').map((c) => JSON.parse(c).h);
  assert.ok(stamps[1] > stamps[0], 'a later change has a later stamp even with the clock set back');
  again.close(); db.close();
});

test('the logbook writes through the same database, with the source it\'s about', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db);
  ops.change('r1', [source('f1')]);
  const sourceId = db.selectValue("SELECT ID FROM Sources WHERE Key = 'f1'");
  const r = ops.logProblem('feed.gone', { name: 'Field Notes', status: 404 }, { feedId: sourceId });
  assert.ok(r.tables.includes('Problems'));
  assert.deepEqual(db.selectObjects('SELECT Code, SourceID FROM Problems').map((x) => ({ ...x })), [{ Code: 'feed.gone', SourceID: sourceId }]);
  ops.close(); db.close();
});

test('every named query gives the same rows packed as JSON as read value by value, with unique column names', async () => {
  const { buildLibrary } = await import('../db/v2/sample-library.js');
  const { QUERIES } = await import('../db/v2/queries.js');
  const db = await openLibrary();
  buildLibrary(db, { items: 600, sources: 30 });
  db.exec("UPDATE Items SET Title = 'a title with \"quotes\" and ünïcode' WHERE ID % 11 = 0; UPDATE Sources SET Health = 'Broken' WHERE ID % 7 = 0; UPDATE Items SET TrashedAt = 5 WHERE ID % 13 = 0");
  const ops = new LibraryOps(db);
  const params = { now: Date.UTC(2026, 10, 11), todayEnd: Date.UTC(2026, 10, 12), key: 'src5', address: 'https://s5.example/feed', before: Date.UTC(2030, 0, 1), keys: ['i1', 'i2'] };
  for (const [name, q] of Object.entries(QUERIES)) {
    const sql = typeof q.sql === 'function' ? q.sql(params) : q.sql;
    const plain = db.prepare(sql);
    const names = plain.getColumnNames();
    assert.equal(new Set(names).size, names.length, `${name}: column names repeat (${names.join(', ')})`);
    const bind = q.bind(params);
    if (bind.length) plain.bind(bind);
    const expected = [];
    while (plain.step()) { const o = {}; const v = plain.get([]); names.forEach((n, i) => { o[n] = v[i]; }); expected.push(o); }
    plain.finalize();
    const got = ops.query(name, params);
    const want = q.shape === 'row' ? expected[0] ?? null : q.shape === 'value' ? (expected[0] ? Object.values(expected[0])[0] : null) : expected;
    assert.deepEqual(got, want, name);
  }
  ops.close(); db.close();
});

test('offline copies: one per item and kind, made or updated; set by number; deleted for good; progress re-runs nothing', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db, { now: () => NOW });
  ops.change('r1', [source('f1'), item('i1', 'f1', 1), item('i2', 'f1', 2)]);
  let r = ops.offline('o1', [
    { o: 'put', item: 'i1', kind: 'Text', v: { Reason: 'You', Status: 'Done', Bytes: 120 } },
    { o: 'put', item: 'i1', kind: 'Media', v: { Status: 'Queued' } },
    { o: 'put', item: 'nobody', kind: 'Text' },
  ]);
  assert.deepEqual(r.tables, ['OfflineCopies']);
  const [text, media, none] = r.ids;
  assert.ok(text && media && text !== media);
  assert.equal(none, null, 'an item that isn\'t there gets no copy');
  // The same item and kind again is the same copy, updated; a column it doesn't take is ignored.
  r = ops.offline('o2', [{ o: 'put', item: 'i1', kind: 'Media', v: { Status: 'Downloading', Path: `${media}.media`, TotalBytes: 900, Nonsense: 1 } }]);
  assert.deepEqual(r.ids, [media]);
  const rows = () => db.selectObjects("SELECT Kind, Reason, Status, Path, Bytes FROM OfflineCopies WHERE ItemID = (SELECT ID FROM Items WHERE Key = 'i1') ORDER BY ID");
  assert.deepEqual(rows().map((x) => [x.Kind, x.Reason, x.Status]), [['Text', 'You', 'Done'], ['Media', 'You', 'Downloading']]);
  assert.equal(rows()[1].Path, `${media}.media`);
  // Progress only: no list needs to run again.
  r = ops.offline('o4', [{ o: 'set', ids: [media], v: { Bytes: 450 }, quiet: true }]);
  assert.deepEqual(r.tables, []);
  ops.offline('o5', [{ o: 'set', ids: [media], v: { Status: 'Done', Bytes: 900, CompletedAt: 1 } }]);
  assert.equal(rows()[1].Bytes, 900);
  // Deleted for good.
  ops.offline('o7', [{ o: 'del', ids: [text, media] }]);
  assert.deepEqual(rows(), []);
  assert.equal(db.selectValue('SELECT count(*) FROM SyncOutbox'), 3, 'offline copies never sync');
  ops.close(); db.close();
});

test('the recent-reading cache keeps the newest unread items\' text, as many as set, and leaves the rest alone', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db, { now: () => NOW });
  ops.change('r1', [source('f1'), ...[1, 2, 3, 4, 5].map((n) => item(`i${n}`, 'f1', n))]);
  ops.offline('o1', [{ o: 'put', item: 'i5', kind: 'Text', v: { Reason: 'You', Status: 'Done', Bytes: 12 } }]);
  const cached = () => db.selectValues("SELECT i.Key FROM OfflineCopies o JOIN Items i ON i.ID = o.ItemID WHERE o.Reason = 'Cache' ORDER BY i.PublishedAt DESC");
  let r = ops.offlineCache('c1', { limit: 3 });
  assert.deepEqual(cached(), ['i4', 'i3'], 'the newest three are i5 to i3; i5 is kept offline already');
  assert.equal(r.added, 2);
  assert.equal(db.selectValue("SELECT Reason FROM OfflineCopies WHERE ItemID = (SELECT ID FROM Items WHERE Key = 'i5')"), 'You');
  assert.equal(db.selectValue("SELECT Bytes FROM OfflineCopies WHERE Reason = 'Cache' LIMIT 1"), 12, "the text's size: <p>Hello</p>");
  // Reading one moves the newest along; a bigger number takes more; the same again changes nothing.
  ops.change('r2', [{ o: 'set', t: 'Items', k: 'i4', v: { ReadAt: 1 } }]);
  r = ops.offlineCache('c2', { limit: 3 });
  assert.deepEqual(cached(), ['i3', 'i2']);
  assert.deepEqual([r.added, r.removed], [1, 1]);
  ops.offlineCache('c3', { limit: 50 });
  assert.deepEqual(cached(), ['i3', 'i2', 'i1']);
  r = ops.offlineCache('c4', { limit: 50 });
  assert.deepEqual(r.tables, [], 'nothing moved');
  // Off.
  ops.offlineCache('c5', { limit: 0 });
  assert.deepEqual(cached(), []);
  assert.equal(db.selectValue("SELECT count(*) FROM OfflineCopies WHERE ItemID = (SELECT ID FROM Items WHERE Key = 'i5')"), 1, 'what you kept stays');
  ops.close(); db.close();
});

test('Storage (12.10): only the newest few favorites of a section keep their downloads; a finished one lets them go after the days set, or never', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db, { now: () => NOW });
  ops.change('r1', [source('f1'), ...[1, 2, 3, 4].map((n) => item(`i${n}`, 'f1', n)),
    ...[1, 2, 3, 4].map((n) => ({ o: 'set', t: 'Items', k: `i${n}`, v: { FavoritedAt: NOW - 10_000 + n } }))]);
  ops.offline('o1', [1, 2, 3, 4].map((n) => ({ o: 'put', item: `i${n}`, kind: 'Text', v: { Reason: 'Favorite', Status: 'Done', Bytes: 12 } })));
  const toFree = (/** @type {any} */ p) => ops.query('offline.toFree', { articles: true, episodes: true, ...p }).map((/** @type {any} */ c) => db.selectValue('SELECT i.Key FROM OfflineCopies o JOIN Items i ON i.ID = o.ItemID WHERE o.ID = ?', [c.id])).sort();
  const wanted = (/** @type {any} */ p) => ops.query('offline.wanted', { articles: true, episodes: true, since: 0, retryAfter: NOW, ...p }).map((/** @type {any} */ x) => x.key);
  assert.deepEqual(toFree({ doneBefore: NOW - 30 * 86_400_000 }), [], 'no limit: all four keep theirs');
  assert.deepEqual(toFree({ doneBefore: NOW - 30 * 86_400_000, keep: 2 }), ['i1', 'i2'], 'the newest two keep theirs');
  // A finished one: after a day, not yet at 30 days, never with 0.
  ops.change('r2', [{ o: 'set', t: 'Items', k: 'i4', v: { DoneAt: NOW - 2 * 86_400_000 } }]);
  assert.deepEqual(toFree({ doneBefore: NOW - 86_400_000 }), ['i4']);
  assert.deepEqual(toFree({ doneBefore: NOW - 30 * 86_400_000 }), []);
  assert.deepEqual(toFree({ doneBefore: 0 }), []);
  // Let go, a finished one no longer counts among the newest: i2 is in the newest two again.
  assert.deepEqual(toFree({ doneBefore: NOW - 86_400_000, keep: 2 }), ['i1', 'i4']);
  // What's wanted: a newer favorite within the ceiling, not one past it.
  ops.offline('o2', [{ o: 'del', ids: db.selectValues("SELECT o.ID FROM OfflineCopies o JOIN Items i ON i.ID = o.ItemID WHERE i.Key IN ('i1', 'i3')") }]);
  assert.deepEqual(wanted({ doneBefore: 0 }).sort(), ['i1', 'i3']);
  assert.deepEqual(wanted({ doneBefore: 0, keep: 2 }), ['i3'], 'i1 is past the newest two (i4 and i3)');
  ops.close(); db.close();
});

test('Storage (12.10): Clear transcripts and the whole text of articles read lets them go on this device only, keeping a favorite\'s and a highlighted one\'s', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db, { now: () => NOW });
  ops.change('r1', [source('f1'), ...[1, 2, 3, 4].map((n) => item(`i${n}`, 'f1', n)),
    ...[1, 2, 3, 4].map((n) => ({ o: 'set', t: 'Items', k: `i${n}`, v: { 'ItemBodies.FullContent': `<p>The whole of ${n}, owls</p>`, 'ItemBodies.Transcript': `0||Words of ${n}` } })),
    { o: 'set', t: 'Items', k: 'i1', v: { ReadAt: 1 } }, { o: 'set', t: 'Items', k: 'i2', v: { ReadAt: 1, FavoritedAt: 2 } },
    { o: 'set', t: 'Items', k: 'i3', v: { ReadAt: 1 } },
    { o: 'put', t: 'Highlights', k: 'm1', v: { Kind: 'Highlight', ItemID: 'i3', Quote: 'owls', CreatedAt: 1 } }]);
  const before = db.selectValue('SELECT count(*) FROM SyncOutbox');
  assert.deepEqual(ops.query('storage.fetched', {}), { transcripts: 2, transcriptBytes: 26, articles: 1, articleBytes: 27 });
  let r = ops.clearFetched('x1', { transcripts: true });
  assert.equal(r.cleared, 2);
  assert.equal(r.bytes, 26);
  const bodies = () => db.selectObjects("SELECT i.Key AS k, b.FullContent IS NOT NULL AS whole, b.Transcript IS NOT NULL AS transcript FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID ORDER BY i.Key");
  assert.deepEqual(bodies().map((b) => [b.k, b.transcript]), [['i1', 0], ['i2', 1], ['i3', 1], ['i4', 0]], 'the favorite and the highlighted one keep theirs');
  r = ops.clearFetched('x2', { wholeText: true });
  assert.equal(r.cleared, 1);
  assert.deepEqual(bodies().map((b) => [b.k, b.whole]), [['i1', 0], ['i2', 1], ['i3', 1], ['i4', 1]], 'only the read one, unfavorited and unmarked; i4 is unread');
  assert.equal(db.selectValue("SELECT Content FROM ItemBodies WHERE ItemID = (SELECT ID FROM Items WHERE Key = 'i1')"), '<p>Hello</p>', 'its feed’s text stays');
  // Search no longer finds the words that went; nothing went to the outbox; the same request again does nothing.
  assert.equal(db.selectValue("SELECT count(*) FROM ItemSearch WHERE ItemSearch MATCH 'Transcript:words'"), 2);
  assert.equal(db.selectValue('SELECT count(*) FROM SyncOutbox'), before, 'other devices keep theirs');
  assert.equal(ops.clearFetched('x2', { wholeText: true }).applied, false);
  ops.close(); db.close();
});

test('event dates (4.1.1): each write replaces one event\'s dates, stays out of the outbox, and passes over an item that isn\'t there', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db, { now: () => NOW });
  ops.change('r1', [source('f1'), item('i1', 'f1', 1), item('i2', 'f1', 2)]);
  const outbox = db.selectValue('SELECT count(*) FROM SyncOutbox');
  let r = ops.eventDates('d1', [{ item: 'i1', dates: [[100, 200], [300, null]] }, { item: 'i2', dates: [[150, 160]] }, { item: 'nobody', dates: [[1, 2]] }]);
  assert.deepEqual(r.tables, ['EventDates']);
  const rows = () => db.selectArrays('SELECT i.Key, d.StartsAt, d.EndsAt FROM EventDates d JOIN Items i ON i.ID = d.ItemID ORDER BY d.StartsAt');
  assert.deepEqual(rows(), [['i1', 100, 200], ['i2', 150, 160], ['i1', 300, null]]);
  r = ops.eventDates('d2', [{ item: 'i1', dates: [[400, 500]] }]);
  assert.deepEqual(rows(), [['i2', 150, 160], ['i1', 400, 500]]);
  assert.equal(ops.eventDates('d2', [{ item: 'i1', dates: [] }]).applied, false, 'a request sent twice applies once');
  assert.equal(db.selectValue('SELECT count(*) FROM SyncOutbox'), outbox, 'nothing to sync');
});

test('a thread\'s posts (8.2): each write replaces one thread\'s, stays out of the outbox, and passes over an item that isn\'t there', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db, { now: () => NOW });
  ops.change('r1', [source('f1'), item('i1', 'f1', 1)]);
  const outbox = db.selectValue('SELECT count(*) FROM SyncOutbox');
  const post = (/** @type {string} */ id, /** @type {number} */ position, parent = null) => ({ id, parent, author: 'mara_k', at: 1000 + position, html: `<p>${id}</p>`, likes: null, original: position === 0 ? 1 : 0, position });
  let r = ops.threadPosts('p1', [{ item: 'i1', posts: [post('a', 0), post('b', 1), post('c', 2, 'b')] }, { item: 'nobody', posts: [post('x', 0)] }]);
  assert.deepEqual(r.tables, ['ThreadPosts']);
  const rows = () => db.selectArrays('SELECT PostID, ParentPostID, IsOriginal, Position FROM ThreadPosts ORDER BY Position');
  assert.deepEqual(rows(), [['a', null, 1, 0], ['b', null, 0, 1], ['c', 'b', 0, 2]]);
  r = ops.threadPosts('p2', [{ item: 'i1', posts: [post('a', 0)] }]);
  assert.deepEqual(rows(), [['a', null, 1, 0]]);
  assert.equal(ops.threadPosts('p2', [{ item: 'i1', posts: [] }]).applied, false, 'a request sent twice applies once');
  assert.equal(db.selectValue('SELECT count(*) FROM SyncOutbox'), outbox, 'nothing to sync');
});

test('what TMDB knows (R13): kept on this device, replaced when asked again, never synced, gone after six months', async () => {
  const db = await openLibrary();
  let now = NOW;
  const ops = new LibraryOps(db, { now: () => now });
  const outbox = db.selectValue('SELECT count(*) FROM SyncOutbox');
  const r = ops.titleCache('t1', [{ kind: 'tv', id: '7', country: 'US', body: { name: 'Keepers' } }, { kind: 'season', id: '7/2', body: { n: 2 } }, { kind: 'book', id: '1', body: {} }, { kind: 'movie', id: '../x', body: {} }]);
  assert.deepEqual(r.tables, ['TitleCache']);
  assert.deepEqual(db.selectArrays('SELECT Kind, TmdbID, Country FROM TitleCache ORDER BY Kind'), [['season', '7/2', ''], ['tv', '7', 'US']], 'only movies, shows, seasons and people, by number');
  now += 1000;
  ops.titleCache('t2', [{ kind: 'tv', id: '7', country: 'US', body: { name: 'The Keepers' } }]);
  assert.equal(JSON.parse(db.selectValue("SELECT Body FROM TitleCache WHERE Kind = 'tv'")).name, 'The Keepers');
  assert.equal(db.selectValue('SELECT count(*) FROM SyncOutbox'), outbox, 'nothing to sync');
  now += 200 * 86_400_000;
  ops.titleCache('t3', [{ kind: 'person', id: '3', body: { name: 'Mae' } }]);
  assert.deepEqual(db.selectValues('SELECT Kind FROM TitleCache'), ['person'], 'older than six months, gone');
});

test('a sync stopped by this device\'s own library says so, not that the cloud couldn\'t be reached (November 23)', () => {
  assert.equal(syncError(new Error('SQLITE_CONSTRAINT_NOTNULL: sqlite3 result code 1299: NOT NULL constraint failed: EpisodeDetails.AudioURL')).code, 'local');
  assert.equal(syncError(Object.assign(new Error('Google Drive answered 400'), { status: 503 })).code, 'unreachable');
  assert.equal(syncError(Object.assign(new Error('signed out'), { name: 'SignedOut' })).code, 'permission');
});
