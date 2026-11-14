// Schema version 2 at random: devices on an unreliable folder make random changes through
// the write layer (following, storing, re-storing, reading, favorites, Done, filing, tags,
// Up next, Going, read points, the Trash, deleting for good, people, tasks), sync in random
// order with snapshots, and a late device joins. Every device must end identical, with
// exact totals, one detail row per item for its own section, and each item knowing whether
// its source is in the Trash. sync/simulate.js runs the merge alone the same way.

import test from 'node:test';
import assert from 'node:assert/strict';
import { syncDevice } from './testing.js';
import { MemoryFolder } from '../../sync/testing.js';
import { random, difference } from '../../sync/simulate.js';
import { LIMITS } from '../../sync/syncer.js';
import { totalsMismatches } from './totals.js';
import * as store from './store.js';

const NOW = Date.UTC(2026, 10, 11);
const SOURCES = [
  { section: 'Articles', kind: 'Site', address: 'https://a.example/feed', format: 'RSS' },
  { section: 'Forums', kind: 'Forum', address: 'https://f.example/latest.rss', format: 'RSS' },
  { section: 'Podcasts', kind: 'Show', address: 'https://p.example/feed', format: 'RSS' },
  { section: 'Events', kind: 'Calendar', address: 'https://e.example/cal.ics', format: 'iCal' },
  { section: 'Videos', kind: 'Channel', address: 'https://v.example/feed', format: 'Atom', platform: 'YouTube' },
  { section: 'Social', kind: 'Account', address: 'https://s.example/@ada.rss', format: 'RSS', platform: 'Mastodon' },
];
const DETAILS = {
  Articles: () => ({ WordCount: 900 }), Forums: (/** @type {number} */ v) => ({ Replies: 10 + v }), Podcasts: () => ({ AudioURL: 'https://p.example/1.mp3', People: [{ name: 'Priya Nair', role: 'guest' }] }),
  Events: (/** @type {number} */ v) => ({ StartsAt: NOW + v * 3600_000 }), Videos: () => ({ Platform: 'YouTube', VideoID: 'vid' }), Social: () => ({ Network: 'Mastodon', Account: '@ada@s.example' }),
};
const DETAIL_TABLE = store.DETAIL_TABLE;

async function run(/** @type {number} */ seed, steps = 120) {
  const r = random(seed);
  const pick = (/** @type {any[]} */ xs) => xs[Math.floor(r.next() * xs.length)];
  const folder = new MemoryFolder({ rand: r, lag: 4 });
  const devices = [];
  for (let n = 0; n < 3; n += 1) {
    const d = await syncDevice(n);
    const place = folder.view({ failRate: 0.1 });
    for (let tries = 0; ; tries += 1) {
      const c = await d.ops.syncConnect(place, { provider: 'Test folder', deviceName: `Device ${n}` });
      if (c.connected) break;
      if (tries > 20) throw new Error('could not connect');
    }
    devices.push(Object.assign(d, { place }));
  }
  const keys = { sources: /** @type {{ key: string, section: string }[]} */ ([]), items: /** @type {{ key: string, section: string, source: string }[]} */ ([]), tasks: /** @type {string[]} */ ([]), journal: /** @type {string[]} */ ([]) };
  for (const s of SOURCES) keys.sources.push({ key: (await store.followSource({ ...s, name: s.section, now: NOW })).key, section: s.section });
  const cats = ['c1', 'c2'];
  let version = 0;
  const actions = [
    async () => { const s = pick(SOURCES); const f = await store.followSource({ ...s, name: `${s.section} (followed)`, categoryKey: r.next() < 0.5 ? pick(cats) : null, now: NOW }); return f.changes; },
    async () => { // a source sends an item, maybe one it sent before (a newer put)
      const s = pick(keys.sources);
      const ext = `e${Math.floor(r.next() * 6)}`;
      version += 1;
      const f = await store.storeFetched({ key: s.key, section: s.section }, { externalId: ext, title: `${s.section} ${ext} v${version}`, author: r.next() < 0.3 ? 'Priya Nair' : 'Someone',
        url: `https://x.example/${s.section}/${ext}`, publishedAt: NOW - Math.floor(r.next() * 1e6), details: DETAILS[s.section](version) }, NOW);
      if (!keys.items.some((i) => i.key === f.key)) keys.items.push({ key: f.key, section: s.section, source: s.key });
      return [f.change];
    },
    () => [{ o: 'put', t: 'Categories', k: pick(cats), v: { Name: 'A category', CreatedAt: NOW } }],
    () => keys.items.length ? store.markRead(pick(keys.items).key, r.next() < 0.7 ? NOW : null) : [],
    () => keys.items.length ? store.favorite(pick(keys.items).key, r.next() < 0.6 ? NOW : null) : [],
    () => keys.items.length ? store.done(pick(keys.items).key, r.next() < 0.5 ? NOW : null) : [],
    () => keys.items.length ? store.mute(pick(keys.items).key, r.next() < 0.3 ? NOW : null) : [],
    () => keys.items.length ? store.progress(pick(keys.items).key, Math.floor(r.next() * 3000), NOW + version) : [],
    () => keys.items.length ? store.fileItems(pick(keys.items).key, r.next() < 0.7 ? pick(cats) : null) : [],
    () => (keys.items.length ? [{ o: 'put', t: 'Tags', k: 't1', v: { Name: 'tag', CreatedAt: NOW } }, ...store.tagItem(pick(keys.items).key, 't1', r.next() < 0.6, NOW)] : []),
    () => keys.items.length ? store.queue(pick(keys.items).key, r.next() < 0.6 ? `a${Math.floor(r.next() * 9)}` : null, NOW) : [],
    () => { const e = keys.items.filter((i) => i.section === 'Events'); return e.length ? store.going(pick(e).key, pick(['Going', 'Maybe', null])) : []; },
    () => { const t = keys.items.filter((i) => i.section === 'Forums'); return t.length ? store.readThreadTo(pick(t).key, Math.floor(r.next() * 20), 'p') : []; },
    () => keys.items.length ? store.trash('Items', pick(keys.items).key, NOW) : [],
    () => keys.items.length ? store.restored({ Items: [pick(keys.items).key] }) : [],
    () => store.unfollow(pick(keys.sources).key, NOW),
    () => store.restored({ Sources: [pick(keys.sources).key] }),
    () => keys.items.length ? [{ o: 'del', t: 'Items', k: pick(keys.items).key }] : [], // emptied from the Trash on some device
    () => r.next() < 0.3 ? [{ o: 'del', t: 'Categories', k: pick(cats) }] : [],
    async () => (await store.answerPerson({ personKey: 'priya', newPersonName: undefined, kind: 'Guest', value: 'Priya Nair', answer: r.next() < 0.7 ? 'Yes' : 'No', now: NOW })).changes,
    () => [{ o: 'put', t: 'People', k: 'priya', v: { Name: 'Priya Nair', CreatedAt: NOW } }],
    () => { if (!keys.items.length) return []; const t = store.addTask({ title: 'A task', fromItemKey: pick(keys.items).key, now: NOW }); keys.tasks.push(t.key); return t.changes; },
    () => keys.tasks.length ? store.taskStatus(pick(keys.tasks), pick(['Open', 'Done', 'Waiting']), NOW) : [],
    () => keys.tasks.length > 1 ? (() => { const a = pick(keys.tasks); const b = pick(keys.tasks); return a === b ? [] : store.blockTask(a, b, r.next() < 0.7, NOW); })() : [],
    () => { const e = store.addJournalEntry({ date: `2026-11-${10 + Math.floor(r.next() * 5)}`, body: 'Notes', links: keys.items.length ? [{ table: 'Items', key: pick(keys.items).key }] : [], now: NOW }); keys.journal.push(e.key); return e.changes; },
    () => keys.journal.length ? store.editJournalEntry(pick(keys.journal), { body: `Edited ${version}`, status: pick(['Draft', 'Final']) }) : [],
    () => keys.journal.length && keys.items.length ? store.linkJournal(pick(keys.journal), 'Items', pick(keys.items).key, r.next() < 0.6, NOW) : [],
    () => keys.journal.length ? (r.next() < 0.5 ? store.trash('JournalEntries', pick(keys.journal), NOW) : store.restored({ JournalEntries: [pick(keys.journal)] })) : [],
  ];
  let seq = 0;
  for (let step = 0; step < steps; step += 1) {
    folder.time += 1;
    const d = pick(devices);
    if (r.next() < 0.25) { await d.ops.sync(d.place); continue; }
    const changes = await pick(actions)();
    if (changes.length) d.ops.change(`s${seed}-${(seq += 1)}`, changes);
  }
  // The folder behaves and its listings catch up, as in sync/syncer.test.js.
  folder.lag = 0;
  for (const f of folder.files.values()) f.visibleAt = 0;
  for (const d of devices) d.place.failRate = 0;
  for (let round = 0; round < 4; round += 1) for (const d of devices) await d.ops.sync(d.place);
  // A device joining late, from whatever the folder holds now.
  const late = Object.assign(await syncDevice(3), { place: folder.view() });
  await late.ops.syncConnect(late.place, { provider: 'Test folder', deviceName: 'Device 3' });
  const joined = await late.ops.sync(late.place);
  while (late.ops.buildSearch()) { /* in pieces */ }
  for (let round = 0; round < 2; round += 1) for (const d of [...devices, late]) await d.ops.sync(d.place);
  const all = [...devices, late];
  const first = JSON.stringify(all[0].dump());
  for (const d of all) {
    assert.ok(JSON.stringify(d.dump()) === first, `seed ${seed}: device ${d.n} differs: ${difference(d.dump(), all[0].dump())}`);
    assert.deepEqual(totalsMismatches(d.db), [], `seed ${seed}: device ${d.n} totals`);
    for (const [section, table] of Object.entries(DETAIL_TABLE)) {
      const items = d.db.selectValue('SELECT count(*) FROM Items WHERE Section = ?', [section]);
      const rows = d.db.selectValue(`SELECT count(*) FROM ${table} x JOIN Items i ON i.ID = x.ItemID WHERE i.Section = ?`, [section]);
      const strays = d.db.selectValue(`SELECT count(*) FROM ${table} x JOIN Items i ON i.ID = x.ItemID WHERE i.Section <> ?`, [section]);
      assert.equal(rows, items, `seed ${seed}: device ${d.n}: every ${section} item has its details`);
      assert.equal(strays, 0, `seed ${seed}: device ${d.n}: no ${table} rows for other sections`);
    }
    assert.equal(d.db.selectValue(`SELECT count(*) FROM Items i JOIN Sources s ON s.ID = i.SourceID
      WHERE i.SourceTrashed <> (s.TrashedAt IS NOT NULL)`), 0, `seed ${seed}: device ${d.n}: items know their source's Trash`);
    assert.equal(d.db.selectValue("SELECT count(*) FROM ItemSearch WHERE ItemSearch MATCH 'v1 OR v2 OR v3'") >= 0, true);
  }
  const snapshots = folder.snapshots().length;
  for (const d of all) d.close();
  return { loaded: !!joined.loaded, snapshots };
}

test('version 2 at random: four devices, an unreliable folder, snapshots, a late joiner, end identical', async () => {
  const saved = { ...LIMITS };
  Object.assign(LIMITS, { logsBeforeCompacting: 3, snapshotBytes: 1_500, devicesEvery: 2 });
  try {
    const seeds = Number(process.env.SEEDS || 8);
    const results = [];
    for (let seed = 1; seed <= seeds; seed += 1) results.push(await run(seed, Number(process.env.STEPS || 160)));
    assert.ok(results.some((x) => x.snapshots > 0), 'snapshots were written');
    assert.ok(results.some((x) => x.loaded), 'a late device started from a snapshot');
  } finally {
    Object.assign(LIMITS, saved);
  }
});
