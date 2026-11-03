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
