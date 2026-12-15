// Schema version 2 through the whole sync path: the library worker's operations
// (workers/library-ops.js with db/v2/profile.js), the outbox, the syncer and a shared
// folder, then a new device that starts from a snapshot. What slice R2 switches the app to.

import test from 'node:test';
import assert from 'node:assert/strict';
import { syncDevice } from './testing.js';
import { MemoryFolder } from '../../sync/testing.js';
import { LIMITS } from '../../sync/syncer.js';
import { totalsMismatches } from './totals.js';
import { contextFor } from './context.js';
import * as store from './store.js';

const NOW = Date.UTC(2026, 10, 11);
const same = (/** @type {any[]} */ ...ds) => {
  const first = JSON.stringify(ds[0].dump());
  for (const d of ds.slice(1)) assert.ok(JSON.stringify(d.dump()) === first, `device ${d.n} differs from device ${ds[0].n}`);
  for (const d of ds) assert.deepEqual(totalsMismatches(d.db), [], `device ${d.n}: running totals`);
};
async function connect(/** @type {MemoryFolder} */ folder, /** @type {number} */ n) {
  const d = await syncDevice(n);
  const place = folder.view();
  const r = await d.ops.syncConnect(place, { provider: 'Test folder', deviceName: `Device ${n}` });
  assert.equal(r.connected, true, JSON.stringify(r.error));
  return Object.assign(d, { place, sync: () => d.ops.sync(place) });
}

test('version 2 libraries sync through a folder, and a new device starts from a snapshot', async () => {
  const saved = { ...LIMITS };
  Object.assign(LIMITS, { logsBeforeCompacting: 2, snapshotBytes: 100, devicesEvery: 1 });
  try {
    const folder = new MemoryFolder();
    const a = await connect(folder, 0);
    const b = await connect(folder, 1);

    // A follows a forum and a channel; a reply links to a video.
    const forum = await store.followSource({ section: 'Forums', kind: 'Forum', name: 'Self-Hosted Forum', address: 'https://forum.example/latest.rss', format: 'RSS', now: NOW });
    const channel = await store.followSource({ section: 'Videos', kind: 'Channel', name: 'Home Lab Diaries', address: 'https://yt.example/feed', format: 'Atom', platform: 'YouTube', now: NOW });
    const thread = await store.storeFetched({ key: forum.key, section: 'Forums' }, { externalId: 't1', title: 'What are you backing up to?', publishedAt: NOW - 3600_000,
      content: '<p><a href="https://youtu.be/vid1">this</a></p>', details: { Replies: 41 } }, NOW);
    const video = await store.storeFetched({ key: channel.key, section: 'Videos' }, { externalId: 'v1', title: 'Backups that restore', author: 'Rowan Hale',
      url: 'https://www.youtube.com/watch?v=vid1', publishedAt: NOW - 7200_000, details: { Platform: 'YouTube', VideoID: 'vid1' } }, NOW);
    assert.equal(a.change([...forum.changes, ...channel.changes, thread.change, video.change]).applied, true);
    await a.sync();
    // B, meanwhile, favorites what it can see once synced, and answers about a person.
    await b.sync();
    const person = await store.answerPerson({ newPersonName: 'Rowan Hale', kind: 'Byline', value: 'Rowan Hale', sourceKey: channel.key, answer: 'Yes', now: NOW });
    b.change([...store.favorite(video.key, NOW), ...store.readThreadTo(thread.key, 35, 'p35'), ...person.changes]);
    // A marks both read; a task from the thread.
    const task = store.addTask({ title: 'Set up a restore test', fromItemKey: thread.key, now: NOW });
    a.change([...store.markRead([thread.key, video.key], NOW), ...task.changes]);
    for (let round = 0; round < 4; round += 1) { await a.sync(); await b.sync(); }
    same(a, b);
    const vid = b.db.selectObject('SELECT ID, IsFavorite, IsUnread FROM Posts WHERE Key = ?', [video.key]);
    assert.deepEqual([vid.IsFavorite, vid.IsUnread], [1, 0]);
    const tid = a.db.selectValue('SELECT ID FROM Posts WHERE Key = ?', [thread.key]);
    const ctx = contextFor(a.db, tid);
    assert.deepEqual(ctx?.mentions.out.map((r) => r.title), ['Backups that restore']);
    assert.deepEqual(ctx?.yours.tasks.map((t) => t.title), ['Set up a restore test']);
    assert.equal(contextFor(a.db, vid.ID)?.people[0]?.name, 'Rowan Hale');

    // A third device joins after snapshots have been written, and starts from one.
    assert.ok(folder.snapshots().length > 0, 'a snapshot was written');
    const c = await connect(folder, 2);
    const joined = await c.sync();
    assert.equal(joined.loaded, true, 'the new device loaded a snapshot');
    while (c.ops.buildSearch()) { /* the search index is built again in pieces */ }
    same(a, b, c);
    assert.deepEqual(c.db.selectValues("SELECT rowid FROM ItemSearch WHERE ItemSearch MATCH 'restore'"), [c.db.selectValue('SELECT ID FROM Posts WHERE Key = ?', [video.key])]);
    assert.equal(c.db.selectValue('SELECT count(*) FROM ItemOutLinks'), 1, 'links travel with their items');
    assert.deepEqual(contextFor(c.db, c.db.selectValue('SELECT ID FROM Posts WHERE Key = ?', [thread.key]))?.mentions.out.map((r) => r.title), ['Backups that restore']);
    assert.equal(c.db.selectValue('SELECT RepliesRead FROM ThreadDetails'), 35);
    for (const d of [a, b, c]) d.close();
  } finally {
    Object.assign(LIMITS, saved);
  }
});

test('a version 2 backup read into an empty library gives the same library (0.1.4)', async () => {
  const { backupBatches } = await import('../../core/backup-tables.js');
  const { SPEC, ORDER } = await import('./sync-spec.js');
  const a = await syncDevice(0);
  const forum = await store.followSource({ section: 'Forums', kind: 'Forum', name: 'F', address: 'https://forum.example/rss', format: 'RSS', categoryKey: null, now: NOW });
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'S', address: 'https://pod.example/feed', format: 'RSS', now: NOW });
  const thread = await store.storeFetched({ key: forum.key, section: 'Forums' }, { externalId: 't', title: 'T', publishedAt: NOW, details: { Replies: 4 } }, NOW);
  const ep = await store.storeFetched({ key: show.key, section: 'Podcasts' }, { externalId: 'e', title: 'E', publishedAt: NOW,
    details: { AudioURL: 'https://pod.example/e.mp3', People: [{ name: 'Priya Nair', role: 'guest' }] } }, NOW);
  const person = await store.answerPerson({ newPersonName: 'Priya Nair', kind: 'Guest', value: 'Priya Nair', answer: 'Yes', now: NOW });
  const task = store.addTask({ title: 'Listen', fromItemKey: ep.key, now: NOW });
  const t2 = store.addTask({ title: 'Then this', now: NOW });
  a.change([{ o: 'put', t: 'Categories', k: 'c', v: { Name: 'C', CreatedAt: NOW } }, { o: 'put', t: 'Tags', k: 'tag', v: { Name: 'tag', CreatedAt: NOW } },
    ...forum.changes, ...show.changes, thread.change, ep.change, ...store.favorite(ep.key, NOW), ...store.fileItems(thread.key, 'c'), ...store.tagItem(thread.key, 'tag', true, NOW),
    ...store.queue(ep.key, 'a0', NOW), ...store.readThreadTo(thread.key, 3, 'p3'), ...person.changes, ...task.changes, ...t2.changes, ...store.blockTask(t2.key, task.key, true, NOW)]);
  const file = { seymour: 'backup', version: 2, tables: a.ops.dump(ORDER) };
  const fresh = await syncDevice(1);
  let n = 0;
  for (const b of backupBatches(JSON.parse(JSON.stringify(file)), SPEC, ORDER)) fresh.change(b.changes), (n += b.rows);
  assert.ok(n > 10);
  assert.equal(JSON.stringify(fresh.dump()), JSON.stringify(a.dump()));
  assert.deepEqual(totalsMismatches(fresh.db), []);
  assert.equal(contextFor(fresh.db, fresh.db.selectValue('SELECT ID FROM Posts WHERE Key = ?', [ep.key]))?.people[0]?.name, 'Priya Nair');
  a.close(); fresh.close();
});
