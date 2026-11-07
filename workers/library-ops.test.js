// The library worker's operations on an in-memory library: changes go through the merge
// and the outbox, apply once per request id, and report the tables they touched; queries
// see them; device-only writes stay out of the outbox.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openLibrary } from '../db/testing.js';
import { LibraryOps } from './library-ops.js';

const feed = (key) => ({ o: 'put', t: 'Feeds', k: key, v: { FeedType: 'Blogs', Name: 'Field Notes', FeedURL: 'https://fieldnotes.example/feed.xml', FeedFormat: 'RSS', Status: 'Active', CreatedAt: 1_700_000_000_000 } });
const item = (key, feedKey, n) => ({ o: 'put', t: 'Items', k: key, v: { FeedID: feedKey, Name: `Item ${n}`, PublishedAt: 1_700_000_000_000 + n, 'ItemBodies.ExternalID': `e${n}`, 'ItemBodies.Content': '<p>Hello</p>', FiledBy: 'Feed', CreatedAt: 1_700_000_000_000 } });

test('a feed and its items arrive, count, list and read, through the merge', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db);
  assert.equal(ops.deviceId.length, 12);
  let r = ops.change('r1', [feed('f1'), item('i1', 'f1', 1), item('i2', 'f1', 2)]);
  assert.equal(r.applied, true);
  assert.ok(r.tables.includes('Items') && r.tables.includes('TotalsFeed'));
  const rows = ops.query('items.view', { view: 'unread' });
  assert.deepEqual(rows.map((x) => x.name), ['Item 2', 'Item 1']);
  assert.equal(rows[0].feedName, 'Field Notes');
  const totals = ops.query('totals.sidebar');
  assert.equal(totals.find((t) => t.kind === 'unread').unread, 2);
  assert.equal(ops.query('feeds.list')[0].unread, 2);
  // Marking read is a set on the item's read group.
  r = ops.change('r2', [{ o: 'set', t: 'Items', k: 'i2', v: { ReadAt: 1_700_000_000_500 } }]);
  assert.equal(ops.query('items.view', { view: 'unread' }).length, 1);
  assert.equal(ops.query('items.one', { key: 'i2' }).read, 1);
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
  ops.change('r1', [feed('f1'), { ...item('i1', 'f1', 1), v: { ...item('i1', 'f1', 1).v, ContentType: 'Video', VideoKind: 'Short', DurationSeconds: 61, 'ItemBodies.ImageURL': 'https://i.ytimg.com/old.jpg', 'ItemBodies.ItemURL': 'https://www.youtube.com/shorts/aaaaaaaaaaa' } }]);
  ops.change('r2', [{ o: 'set', t: 'Items', k: 'i1', v: { ReadAt: 5, FavoritedAt: 6 } }, { o: 'set', t: 'Items', k: 'i1', v: { 'ItemBodies.Notes': '<p>mine</p>' } }]);
  const before = db.selectValue('SELECT count(*) FROM SyncOutbox');
  const r = ops.change('r3', [
    { o: 'put', again: true, t: 'Items', k: 'i1', v: { Name: 'Renamed on YouTube', DurationSeconds: 62, 'ItemBodies.ImageURL': 'https://i.ytimg.com/new.jpg', 'ItemBodies.Details': '{"platformAt":7}' } },
    { o: 'put', again: true, t: 'Items', k: 'gone-since', v: { Name: 'x' } },
  ]);
  assert.equal(r.applied, true);
  const one = db.selectObject(`SELECT i.Name, i.ContentType, i.VideoKind, i.DurationSeconds, i.ReadAt, i.FavoritedAt, i.CreatedAt, b.ImageURL, b.ItemURL, b.Content, b.Notes, b.Details, b.ExternalID
    FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID WHERE i.Key = 'i1'`);
  assert.deepEqual(one, {
    Name: 'Renamed on YouTube', ContentType: 'Video', VideoKind: 'Short', DurationSeconds: 62, ReadAt: 5, FavoritedAt: 6, CreatedAt: 1_700_000_000_000,
    ImageURL: 'https://i.ytimg.com/new.jpg', ItemURL: 'https://www.youtube.com/shorts/aaaaaaaaaaa', Content: '<p>Hello</p>', Notes: '<p>mine</p>', Details: '{"platformAt":7}', ExternalID: 'e1',
  });
  // One change went out, for the row that's here: a whole put, its feed by key, as any device's put.
  const sent = db.selectValues('SELECT Change FROM SyncOutbox ORDER BY Seq').slice(before).map((c) => JSON.parse(c));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].o, 'put');
  assert.equal(sent[0].v.FeedID, 'f1');
  assert.equal(sent[0].v['ItemBodies.Content'], '<p>Hello</p>');
  assert.equal(sent[0].v.CreatedAt, 1_700_000_000_000);
  assert.ok(!('again' in sent[0]) && !('ReadAt' in sent[0].v) && !('ItemBodies.Notes' in sent[0].v), 'only the put\'s own columns');
  // On another device it lands as any put: the fresh details, and the marks it already had.
  const db2 = await openLibrary();
  const other = new LibraryOps(db2);
  for (const c of db.selectValues('SELECT Change FROM SyncOutbox ORDER BY Seq').map((x) => JSON.parse(x))) other.merger.apply(c);
  assert.deepEqual(db2.selectObject("SELECT i.Name, i.FavoritedAt, b.ImageURL, b.Notes FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID WHERE i.Key = 'i1'"),
    { Name: 'Renamed on YouTube', FavoritedAt: 6, ImageURL: 'https://i.ytimg.com/new.jpg', Notes: '<p>mine</p>' });
  assert.throws(() => ops.change('r4', [{ o: 'set', again: true, t: 'Items', k: 'i1', v: { ReadAt: 1 } }]), /Only a put/);
  ops.close(); db.close(); other.close(); db2.close();
});

test('a request sent twice applies once', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db);
  ops.change('r1', [feed('f1'), item('i1', 'f1', 1)]);
  const again = ops.change('r1', [feed('f1'), item('i1', 'f1', 1)]);
  assert.equal(again.applied, false);
  assert.equal(db.selectValue('SELECT count(*) FROM SyncOutbox'), 2);
  ops.close(); db.close();
});

test('a playback position replaces the unsent one in the outbox', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db);
  ops.change('r1', [feed('f1'), item('i1', 'f1', 1)]);
  ops.change('r2', [{ o: 'set', t: 'Items', k: 'i1', v: { PlaybackPosition: 10 } }]);
  ops.change('r3', [{ o: 'set', t: 'Items', k: 'i1', v: { PlaybackPosition: 20 } }]);
  const positions = db.selectValues("SELECT Change FROM SyncOutbox WHERE Coalesce IS NOT NULL").map((c) => JSON.parse(c).v.PlaybackPosition);
  assert.deepEqual(positions, [20]);
  assert.equal(ops.query('items.one', { key: 'i1' }).position, 20);
  ops.close(); db.close();
});

test('device-only writes change the row and nothing in the outbox', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db);
  ops.change('r1', [feed('f1')]);
  const r = ops.deviceWrite('r2', [{ table: 'Feeds', key: 'f1', values: { LastFetchedAt: 5, HttpETag: 'abc' } }, { table: 'DeviceSettings', key: 'theme', values: { value: 'daylight' } }]);
  assert.deepEqual(r.tables.sort(), ['DeviceSettings', 'Feeds']);
  assert.equal(ops.query('feeds.one', { key: 'f1' }).lastFetchedAt, 5);
  assert.deepEqual(ops.query('settings.all'), [{ key: 'theme', value: '"daylight"', device: 1 }]);
  assert.equal(db.selectValue('SELECT count(*) FROM SyncOutbox'), 1);
  assert.throws(() => ops.deviceWrite('r3', [{ table: 'Categories', key: 'c', values: { Name: 'x' } }]));
  // A synced column of a table with device-only ones goes through the merge, never here.
  assert.throws(() => ops.deviceWrite('r4', [{ table: 'Feeds', key: 'f1', values: { Name: 'Renamed' } }]), /through the merge/);
  assert.throws(() => ops.deviceWrite('r5', [{ table: 'Items', key: 'i1', values: { ReadAt: 1 } }]));
  ops.close(); db.close();
});

test('the clock survives a reopen, and the device id is kept', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db, { now: () => 1_800_000_000_000 });
  ops.change('r1', [feed('f1')]);
  const id = ops.deviceId;
  ops.close();
  const again = new LibraryOps(db, { now: () => 1_700_000_000_000 }); // a clock set back
  assert.equal(again.deviceId, id);
  again.change('r2', [feed('f2')]);
  const stamps = db.selectValues('SELECT Change FROM SyncOutbox ORDER BY Seq').map((c) => JSON.parse(c).h);
  assert.ok(stamps[1] > stamps[0], 'a later change has a later stamp even with the clock set back');
  again.close(); db.close();
});

test('the logbook writes through the same database', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db);
  ops.change('r1', [feed('f1')]);
  const feedId = db.selectValue("SELECT ID FROM Feeds WHERE Key = 'f1'");
  const r = ops.logProblem('feed.gone', { name: 'Field Notes', status: 404 }, { feedId });
  assert.ok(r.tables.includes('Problems'));
  const open = ops.query('problems.open');
  assert.equal(open.length, 1);
  assert.equal(open[0].feedKey, 'f1');
  ops.close(); db.close();
});

test('every named query gives the same rows packed as JSON as read value by value, with unique column names', async () => {
  const { buildLibrary } = await import('../db/sample-library.js');
  const { QUERIES } = await import('../core/queries.js');
  const db = await openLibrary();
  buildLibrary(db, { items: 600, feeds: 30 });
  db.exec("UPDATE Items SET Mark = 'Watched' WHERE ID % 7 = 0; UPDATE ItemBodies SET Notes = '<p>a note with \"quotes\" and ünïcode</p>' WHERE ItemID % 11 = 0");
  const ops = new LibraryOps(db);
  const params = { view: 'all', feedKey: 'f1', categoryKey: 'c0', tagKey: 't0', type: 'Article', key: 'p5', url: 'https://site5.example/feed', match: '"podcast"', feedId: 1, since: 0, from: 0, before: Date.UTC(2030, 0, 1), now: Date.UTC(2030, 0, 1), all: true };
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

test('offline copies: one per item, kind and format, made or updated; set by number; deleted for good; progress re-runs nothing', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db, { now: () => 1_800_000_000_000 });
  ops.change('r1', [feed('f1'), item('i1', 'f1', 1), item('i2', 'f1', 2)]);
  let r = ops.offline('o1', [
    { o: 'put', item: 'i1', kind: 'Text', v: { Reason: 'You', Status: 'Done', Bytes: 120 } },
    { o: 'put', item: 'i1', kind: 'Media', v: { Status: 'Queued' } },
    { o: 'put', item: 'nobody', kind: 'Text' },
  ]);
  assert.deepEqual(r.tables, ['OfflineItems']);
  const [text, media, none] = r.ids;
  assert.ok(text && media && text !== media);
  assert.equal(none, null, 'an item that isn\'t there gets no copy');
  // The same item and kind again is the same copy, updated; a column it doesn't take is ignored.
  r = ops.offline('o2', [{ o: 'put', item: 'i1', kind: 'Media', v: { Status: 'Downloading', Path: `${media}.media`, TotalBytes: 900, Nonsense: 1 } }]);
  assert.deepEqual(r.ids, [media]);
  let rows = ops.query('offline.forItem', { key: 'i1' });
  assert.deepEqual(rows.map((x) => [x.kind, x.reason, x.status]), [['Text', 'You', 'Done'], ['Media', 'You', 'Downloading']]);
  assert.equal(rows[1].path, `${media}.media`);
  // A document kept in Seymour is its own copy for each format.
  ops.offline('o3', [{ o: 'put', item: 'i1', kind: 'Download', format: 'pdf', v: { Status: 'Done', Bytes: 5000 } }, { o: 'put', item: 'i1', kind: 'Download', format: 'md', v: { Status: 'Done', Bytes: 300 } }]);
  assert.equal(ops.query('offline.forItem', { key: 'i1' }).length, 4);
  // Progress only: no list needs to run again.
  r = ops.offline('o4', [{ o: 'set', ids: [media], v: { Bytes: 450 }, quiet: true }]);
  assert.deepEqual(r.tables, []);
  ops.offline('o5', [{ o: 'set', ids: [media], v: { Status: 'Done', Bytes: 900, CompletedAt: 1 } }]);
  assert.deepEqual(ops.query('offline.states'), [{ key: 'i1', copies: 4, done: 4, failed: 0, bytes: 6320, error: null }]);
  assert.equal(ops.query('totals.sidebar').find((x) => x.kind === 'offline').items, 1);
  assert.deepEqual(ops.query('items.offline', {}).map((x) => x.key), ['i1']);
  const summary = ops.query('offline.summary');
  assert.equal(summary.files, 6200, 'a Text copy is the library\'s own text, not a file');
  assert.equal(summary.kept, 1);
  // To the Trash: the item leaves the badge, the list and the count; its size is the Trash's.
  ops.offline('o6', [{ o: 'set', ids: [text, media], v: { TrashedAt: 5 } }]);
  assert.equal(ops.query('offline.trash')[0].bytes, 1020);
  assert.equal(ops.query('trash.counts').offline, 1);
  assert.equal(ops.query('offline.summary').trashedBytes, 1020);
  // Deleted for good.
  ops.offline('o7', [{ o: 'del', ids: [text, media] }]);
  assert.deepEqual(ops.query('offline.copies', { ids: [text, media] }), []);
  assert.equal(ops.query('offline.forItem', { key: 'i1' }).length, 2);
  assert.equal(db.selectValue('SELECT count(*) FROM SyncOutbox'), 3, 'offline copies never sync');
  // Copies of an item in the Trash are the Trash's too.
  ops.change('r2', [{ o: 'set', t: 'Items', k: 'i1', v: { TrashedAt: 9, TrashedWith: null } }]);
  assert.deepEqual(ops.query('offline.states'), []);
  assert.equal(ops.query('offline.summary').trashed, 1);
  ops.close(); db.close();
});

test('the recent-reading cache keeps the newest unread items\' text, as many as set, and leaves the rest alone', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db, { now: () => 1_800_000_000_000 });
  ops.change('r1', [feed('f1'), ...[1, 2, 3, 4, 5].map((n) => item(`i${n}`, 'f1', n))]);
  ops.offline('o1', [{ o: 'put', item: 'i5', kind: 'Text', v: { Reason: 'You', Status: 'Done', Bytes: 12 } }]);
  const cached = () => db.selectValues("SELECT i.Key FROM OfflineItems o JOIN Items i ON i.ID = o.ItemID WHERE o.Reason = 'Cache' ORDER BY i.PublishedAt DESC");
  let r = ops.offlineCache('c1', { limit: 3 });
  assert.deepEqual(cached(), ['i4', 'i3'], 'the newest three are i5 to i3; i5 is kept offline already');
  assert.equal(r.added, 2);
  assert.equal(db.selectValue("SELECT Reason FROM OfflineItems WHERE ItemID = (SELECT ID FROM Items WHERE Key = 'i5')"), 'You');
  assert.equal(db.selectValue("SELECT Bytes FROM OfflineItems WHERE Reason = 'Cache' LIMIT 1"), 12, "the text's size: <p>Hello</p>");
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
  assert.equal(ops.query('offline.summary').cached, 0);
  assert.equal(ops.query('offline.forItem', { key: 'i5' }).length, 1, 'what you kept stays');
  ops.close(); db.close();
});

test('event dates (4.1.1): each write replaces one event\'s dates, stays out of the outbox, and passes over an item that isn\'t there', async () => {
  const db = await openLibrary();
  const ops = new LibraryOps(db, { now: () => 1_800_000_000_000 });
  ops.change('r1', [feed('f1'), item('i1', 'f1', 1), item('i2', 'f1', 2)]);
  const outbox = db.selectValue('SELECT count(*) FROM SyncOutbox');
  let r = ops.eventDates('d1', [{ item: 'i1', dates: [[100, 200], [300, null]] }, { item: 'i2', dates: [[150, 160]] }, { item: 'nobody', dates: [[1, 2]] }]);
  assert.deepEqual(r.tables, ['EventDates']);
  const rows = () => db.selectArrays('SELECT i.Key, d.StartTime, d.EndTime FROM EventDates d JOIN Items i ON i.ID = d.ItemID ORDER BY d.StartTime');
  assert.deepEqual(rows(), [['i1', 100, 200], ['i2', 150, 160], ['i1', 300, null]]);
  r = ops.eventDates('d2', [{ item: 'i1', dates: [[400, 500]] }]);
  assert.deepEqual(rows(), [['i2', 150, 160], ['i1', 400, 500]]);
  assert.equal(ops.eventDates('d2', [{ item: 'i1', dates: [] }]).applied, false, 'a request sent twice applies once');
  assert.equal(db.selectValue('SELECT count(*) FROM SyncOutbox'), outbox, 'nothing to sync');
});
