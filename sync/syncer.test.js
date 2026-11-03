// Syncing through a folder (sync/syncer.js) with the library worker's own operations
// (workers/library-ops.js): each device is its own in-memory library, and they share a
// folder that loses requests and lists files late (sync/testing.js, MemoryFolder).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryFolder, syncDevice, makeDevice, feed, item, category } from './testing.js';
import { act, random } from './simulate.js';
import { totalsMismatches } from '../db/testing.js';
import { LIMITS } from './syncer.js';
import { encodeFile, decodeFile, readHeader, DamagedFile, NewerVersion, FORMAT } from './codec.js';
import { encode } from './hlc.js';
import { render } from '../db/log-catalog.js';

const MINUTE = 60_000;

/** Devices connected to one folder. */
async function connected(folder, count, { from = 0, failRate = 0 } = {}) {
  const out = [];
  for (let n = from; n < from + count; n += 1) {
    const d = await syncDevice(n);
    d.place = folder.view({ failRate });
    const r = await d.ops.syncConnect(d.place, { provider: 'Test folder', deviceName: `Device ${n}` });
    assert.equal(r.connected, true, JSON.stringify(r.error));
    out.push(d);
  }
  return out;
}

function same(...ds) {
  const first = JSON.stringify(ds[0].dump());
  for (const d of ds.slice(1)) assert.equal(JSON.stringify(d.dump()), first, `device ${d.n} differs from device ${ds[0].n}`);
  for (const d of ds) assert.deepEqual(totalsMismatches(d.db), [], `device ${d.n}: running totals`);
}

const waiting = (d) => d.db.selectValue('SELECT count(*) FROM SyncWaiting') + d.db.selectValue("SELECT count(*) FROM SyncHeld WHERE Reason = 'parent'");

/* ------------------------------------------------------------------ everything at random */

// Three devices make random changes of every kind sync/simulate.js makes, and sync in
// random order, sometimes twice in a row and sometimes twice at once, through a folder
// that loses one request in sixteen (some after they worked) and shows new files up to
// three ticks late. Devices go offline and come back, and merge their small log files.
// Then everything is delivered, and a fourth device joins late from the logs alone.
async function converge(seed, steps) {
  const r = random(seed);
  const folder = new MemoryFolder({ rand: r, lag: 12 });
  let t = Date.UTC(2026, 10, 1);
  const offsets = [];
  const devices = [];
  const join = async (n, failRate) => {
    offsets[n] = Math.round((r.next() * 2 - 1) * 120 * MINUTE); // clocks up to two hours wrong
    const d = await syncDevice(n, { now: () => t + offsets[n] });
    d.place = folder.view({ failRate });
    d.online = true;
    for (let tries = 1; ; tries += 1) {
      const c = await d.ops.syncConnect(d.place, { provider: 'Test folder', deviceName: `Device ${n}` });
      if (c.connected) break;
      assert.ok(tries < 50 && c.error.code === 'unreachable', JSON.stringify(c.error));
    }
    devices.push(d);
    return d;
  };
  for (let n = 0; n < 3; n += 1) await join(n, 1 / 16);
  const stats = { syncs: 0, failed: 0, together: 0 };
  for (let step = 0; step < steps; step += 1) {
    t += r.int(5 * MINUTE);
    folder.time += 1;
    const d = r.pick(devices);
    const roll = r.next();
    if (roll < 0.55) act(d, r, stats);
    else if (roll < 0.95) {
      if (!d.online) continue;
      const how = r.int(10);
      const results = how === 0 ? await Promise.all([d.ops.sync(d.place), d.ops.sync(d.place)]) // one at a time even so
        : how === 1 ? [await d.ops.sync(d.place), await d.ops.sync(d.place)] : [await d.ops.sync(d.place)];
      if (how === 0) stats.together += 1;
      stats.syncs += results.length;
      stats.failed += results.filter((x) => x.error).length;
    } else d.online = !d.online;
  }
  // Everyone comes back, the folder behaves, and its listings catch up.
  folder.lag = 0;
  for (const f of folder.files.values()) f.visibleAt = 0;
  for (const d of devices) { d.place.failRate = 0; d.online = true; }
  for (let round = 0; round < 3; round += 1) for (const d of [...devices].sort(() => r.next() - 0.5)) await d.ops.sync(d.place);
  const late = await join(3, 0);
  await late.ops.sync(late.place);

  // And a device that applies every log file in the folder, shuffled a few files at a time,
  // straight through the merge.
  const replay = await makeDevice(30);
  const files = folder.logs().map((p) => folder.files.get(`Personal/${p}`).bytes).sort(() => r.next() - 0.5);
  for (const bytes of files) replay.receive((await decodeFile(bytes)).body);

  const reference = JSON.stringify(replay.dump());
  for (const d of devices) {
    assert.equal(JSON.stringify(d.dump()), reference, `seed ${seed}: device ${d.n} differs from a replay of every log`);
    assert.deepEqual(totalsMismatches(d.db), [], `seed ${seed}: device ${d.n}'s running totals`);
    assert.equal(d.outbox(), 0, `seed ${seed}: device ${d.n} still has changes waiting`);
    assert.equal(waiting(d), 0, `seed ${seed}: device ${d.n} has rows waiting`);
    assert.deepEqual(d.problems(), [], `seed ${seed}: device ${d.n} has sync problems open`);
  }
  const summary = { ...stats, files: folder.logs().length, changes: files.length };
  for (const d of [...devices, replay]) d.close();
  return summary;
}

test('three devices sharing an unreliable folder end identical, and a fourth catches up from the logs', async (t) => {
  const kept = LIMITS.logsBeforeCompacting;
  LIMITS.logsBeforeCompacting = 4; // so devices merge their logs often
  try {
    const totals = { syncs: 0, failed: 0, together: 0, files: 0 };
    for (let seed = 1; seed <= 8; seed += 1) {
      const s = await converge(seed, 260);
      for (const k of Object.keys(totals)) totals[k] += s[k];
    }
    t.diagnostic(`8 runs: ${totals.syncs} syncs, ${totals.failed} cut short by the folder, ${totals.together} started twice at once, ${totals.files} log files left`);
  } finally {
    LIMITS.logsBeforeCompacting = kept;
  }
});

/* ------------------------------------------------------------------ one thing at a time */

test('connecting makes the library in format 2 and a device file that says how far this device is', async () => {
  const folder = new MemoryFolder();
  const [a] = await connected(folder, 1);
  const info = JSON.parse(new TextDecoder().decode(folder.files.get('Personal/library.json').bytes));
  assert.equal(info.app, 'Seymour');
  assert.equal(info.format, 2);
  assert.equal(info.name, 'Personal');
  a.put('Feeds', 'F', feed('https://x.example/feed'));
  const r = await a.ops.sync(a.place);
  assert.equal(r.sent, 1);
  assert.deepEqual(folder.logs(), [`logs/${a.id}-0000000001-0000000001.seylog`]);
  const { header, body } = await decodeFile(folder.files.get(`Personal/devices/${a.id}.json`).bytes);
  assert.equal(header.kind, 'device');
  assert.equal(header.format, FORMAT);
  assert.equal(body.name, 'Device 0');
  assert.equal(body.version, 'test');
  assert.deepEqual(body.applied, { [a.id]: 1 });
  assert.equal(typeof body.lastSeen, 'number');
  // The status the Sync settings show.
  const status = a.ops.query('sync.status');
  assert.equal(JSON.parse(status.folder).where, 'Test folder/Seymour/Personal');
  assert.equal(status.outbox, 0);
  assert.ok(status.syncedAt > 0);
  a.close();
});

test('a device offline keeps its changes in the outbox, and sends them when the folder is back', async () => {
  const folder = new MemoryFolder();
  const [a, b] = await connected(folder, 2);
  a.put('Feeds', 'F', feed('https://x.example/feed'));
  a.put('Items', 'P', item('F', 1));
  a.place.failRate = 1; // every request fails
  let r = await a.ops.sync(a.place);
  assert.equal(r.error.code, 'unreachable');
  assert.equal(a.outbox(), 2);
  a.set('Items', 'P', { ReadAt: 5 });
  r = await a.ops.sync(a.place);
  assert.equal(a.outbox(), 3);
  const [problem] = a.problems();
  assert.equal(problem.code, 'sync.unreachable');
  assert.equal(problem.count, 2);
  assert.match(render(problem.code, JSON.parse(problem.params)), /^Couldn't sync with Test folder: .+; 3 changes waiting on this device$/);
  assert.equal(JSON.parse(a.ops.query('sync.status').error).code, 'unreachable');

  a.place.failRate = 0;
  r = await a.ops.sync(a.place);
  assert.equal(r.error, null);
  assert.equal(r.sent, 3);
  assert.equal(a.outbox(), 0);
  assert.deepEqual(a.problems(), [], 'the problem ends once a sync works');
  assert.equal(a.ops.query('sync.status').error, null);
  r = await b.ops.sync(b.place);
  assert.equal(r.received, 3);
  same(a, b);
  assert.equal(b.dump().Items[0].ReadAt, 5);
  a.close(); b.close();
});

test('a delivery repeated, or a log sent again with more in it, applies once', async () => {
  const folder = new MemoryFolder();
  const [a, b] = await connected(folder, 2);
  a.put('Feeds', 'F', feed('https://x.example/feed'));
  a.put('Items', 'P', item('F', 1));
  a.place.loseAnswer = true; // the file is saved, but A hears it failed
  let r = await a.ops.sync(a.place);
  assert.ok(r.error);
  assert.equal(a.outbox(), 2, 'A sends them again');
  assert.equal((await b.ops.sync(b.place)).received, 2);
  a.set('Items', 'P', { FavoritedAt: 9 });
  r = await a.ops.sync(a.place);
  assert.equal(r.sent, 3);
  assert.deepEqual(folder.logs(), [`logs/${a.id}-0000000001-0000000002.seylog`, `logs/${a.id}-0000000001-0000000003.seylog`]);
  const before = b.merger.stats.olderIgnored;
  r = await b.ops.sync(b.place);
  assert.equal(r.received, 3, 'the whole new file');
  assert.ok(b.merger.stats.olderIgnored - before >= 2, 'the two it had already were recognized');
  same(a, b);
  assert.equal((await b.ops.sync(b.place)).received, 0);
  // The same file delivered once more changes nothing.
  const { body } = await decodeFile(folder.files.get(`Personal/logs/${a.id}-0000000001-0000000003.seylog`).bytes);
  assert.equal(b.ops.applyLog(a.id, 3, body).applied, false);
  same(a, b);
  a.close(); b.close();
});

test('a change from a newer version stops that device\'s log there, whole, and nothing else', async () => {
  const folder = new MemoryFolder();
  const [b, c] = await connected(folder, 2);
  const library = JSON.parse(new TextDecoder().decode(folder.files.get('Personal/library.json').bytes)).id;
  const x = 'xxxxxxxxxxxx';
  const stamp = (n) => encode(Date.UTC(2026, 10, 1) + n, 0, x);
  const write = async (path, header, body) => folder.files.set(`Personal/${path}`, { bytes: await encodeFile({ library, device: x, ...header }, body), visibleAt: 0 });
  await write(`devices/${x}.json`, { kind: 'device' }, { device: x, name: 'Galaxy S21', version: '9.0', applied: {} });
  await write(`logs/${x}-0000000001-0000000002.seylog`, { kind: 'log', first: 1, last: 2 }, [
    { h: stamp(1), o: 'put', t: 'Feeds', k: 'F', v: { ...feed('https://f.example/feed'), CreatedAt: 1 } }, // fine on its own
    { h: stamp(2), o: 'put', t: 'Highlights', k: 'H', v: { Text: 'a table this version does not know' } },
  ]);
  await write(`logs/${x}-0000000003-0000000003.seylog`, { kind: 'log', first: 3, last: 3 }, [
    { h: stamp(3), o: 'put', t: 'Feeds', k: 'G', v: { ...feed('https://g.example/feed'), CreatedAt: 1 } },
  ]);
  c.put('Categories', 'C', category('News'));
  await c.ops.sync(c.place);
  b.put('Tags', 'T', { Name: 'Later', Position: 'a' });

  let r = await b.ops.sync(b.place);
  assert.equal(r.error, null);
  assert.equal(r.sent, 1, 'its own changes still go out');
  assert.equal(r.stopped, 1);
  assert.deepEqual(b.dump().Feeds, [], 'nothing from the refused file, nor after it');
  assert.equal(b.dump().Categories.length, 1, 'other devices\' logs still apply');
  assert.equal(b.ops.applied(x), 0, 'it carries on from there after updating');
  let [problem] = b.problems();
  assert.equal(problem.code, 'sync.newer-version');
  assert.equal(render(problem.code, JSON.parse(problem.params)), 'Galaxy S21 uses a newer version of Seymour');
  r = await b.ops.sync(b.place);
  assert.equal(r.stopped, 1);
  [problem] = b.problems();
  assert.equal(problem.count, 2);
  assert.deepEqual(b.dump().Feeds, []);

  // A column this version doesn't know is refused the same way.
  const y = 'yyyyyyyyyyyy';
  folder.files.set(`Personal/logs/${y}-0000000001-0000000001.seylog`, { visibleAt: 0, bytes: await encodeFile({ kind: 'log', library, device: y, first: 1, last: 1 },
    [{ h: encode(Date.UTC(2026, 10, 2), 0, y), o: 'put', t: 'Feeds', k: 'Y', v: { ...feed('https://y.example/feed'), Mood: 'sunny', CreatedAt: 1 } }]) });
  r = await b.ops.sync(b.place);
  assert.equal(r.stopped, 2);
  assert.equal(b.ops.applied(y), 0);
  assert.deepEqual(b.problems().map((p) => p.subject).sort(), [`sync:${x}`, `sync:${y}`]);
  b.close(); c.close();
});

test('changes made here are checked as other devices will check them; one queued before that goes without what it can\'t carry', async () => {
  const folder = new MemoryFolder();
  const [a, b] = await connected(folder, 2);
  assert.throws(() => a.put('Feeds', 'G', { ...feed('https://g.example/feed'), Mood: 'sunny' }), NewerVersion);
  assert.equal(a.outbox(), 0, 'refused whole');
  a.put('Feeds', 'F', feed('https://x.example/feed'));
  const queued = JSON.parse(a.db.selectValue('SELECT Change FROM SyncOutbox'));
  a.db.exec({ sql: 'UPDATE SyncOutbox SET Change = ?', bind: [JSON.stringify({ ...queued, v: { ...queued.v, Mood: 'sunny' } })] });
  await a.ops.sync(a.place);
  const r = await b.ops.sync(b.place);
  assert.equal(r.received, 1);
  assert.equal(r.stopped, 0);
  same(a, b);
  a.close(); b.close();
});

test('a damaged log stops that device\'s log until a readable copy arrives', async () => {
  const folder = new MemoryFolder();
  const [a, b] = await connected(folder, 2);
  a.put('Feeds', 'F', feed('https://x.example/feed'));
  await a.ops.sync(a.place);
  const path = `Personal/logs/${a.id}-0000000001-0000000001.seylog`;
  const good = folder.files.get(path).bytes;
  folder.files.get(path).bytes = good.slice(0, good.length - 6); // a sync app still copying it
  let r = await b.ops.sync(b.place);
  assert.equal(r.stopped, 1);
  assert.equal(b.problems()[0].code, 'sync.damaged-file');
  folder.files.get(path).bytes = good;
  r = await b.ops.sync(b.place);
  assert.equal(r.received, 1);
  assert.deepEqual(b.problems(), []);
  same(a, b);
  a.close(); b.close();
});

test('a fourth device that joins late catches up from the logs, and its own changes reach the rest', async () => {
  const folder = new MemoryFolder();
  const [a, b, c] = await connected(folder, 3);
  a.put('Feeds', 'F', feed('https://x.example/feed'));
  for (let n = 1; n <= 30; n += 1) a.put('Items', `P${n}`, item('F', n));
  await a.ops.sync(a.place);
  await b.ops.sync(b.place);
  b.set('Items', 'P3', { ReadAt: 7 });
  b.put('Categories', 'C', category('News'));
  await b.ops.sync(b.place);
  c.set('Items', 'P4', { FavoritedAt: 8 });
  await c.ops.sync(c.place); // C hadn't seen the items: its change waits for them, then applies
  const d = await syncDevice(3);
  d.put('Tags', 'T', { Name: 'Mine', Position: 'a' }); // made before it connected
  d.place = folder.view();
  assert.equal((await d.ops.syncConnect(d.place, { provider: 'Test folder', deviceName: 'Device 3' })).library, 'Personal');
  const r = await d.ops.sync(d.place);
  assert.equal(r.sent, 1);
  assert.equal(r.received, 31 + 2 + 1);
  for (const x of [a, b, c]) await x.ops.sync(x.place);
  same(a, b, c, d);
  assert.equal(d.dump().Items.find((i) => i.key === 'P4').FavoritedAt, 8);
  assert.equal(a.dump().Tags.length, 1);
  for (const x of [a, b, c, d]) x.close();
});

test('a device merges its own small logs; devices that read some of them already, or none, still match', async () => {
  const kept = LIMITS.logsBeforeCompacting;
  LIMITS.logsBeforeCompacting = 5;
  try {
    const folder = new MemoryFolder();
    const [a, b, c] = await connected(folder, 3);
    a.put('Feeds', 'F', feed('https://x.example/feed'));
    for (let n = 1; n <= 4; n += 1) { a.put('Items', `P${n}`, item('F', n)); await a.ops.sync(a.place); }
    await b.ops.sync(b.place); // B has read the four small files
    for (let n = 1; n <= 3; n += 1) { a.set('Items', `P${n}`, { PlaybackPosition: 10 }); a.set('Items', `P${n}`, { PlaybackPosition: 20 * n }); }
    await a.ops.sync(a.place);
    assert.deepEqual(folder.logs(), [`logs/${a.id}-0000000001-0000000011.seylog`], 'one file, with a gap where positions were replaced');
    await b.ops.sync(b.place);
    await c.ops.sync(c.place);
    same(a, b, c);
    assert.equal(c.dump().Items.find((i) => i.key === 'P3').PlaybackPosition, 60);
    for (const x of [a, b, c]) x.close();
  } finally {
    LIMITS.logsBeforeCompacting = kept;
  }
});

test('merging never covers a log file a late listing hides', async () => {
  const kept = LIMITS.logsBeforeCompacting;
  LIMITS.logsBeforeCompacting = 3;
  try {
    const folder = new MemoryFolder();
    const [a, b, c] = await connected(folder, 3);
    a.put('Feeds', 'F', feed('https://x.example/feed'));
    await a.ops.sync(a.place);
    for (let n = 1; n <= 4; n += 1) {
      a.put('Items', `P${n}`, item('F', n));
      await a.ops.sync(a.place);
      if (n === 1) folder.files.get(`Personal/logs/${a.id}-0000000002-0000000002.seylog`).visibleAt = 99; // listed late, even to A
    }
    await b.ops.sync(b.place); // B stops before the hidden file
    assert.deepEqual(folder.logs(), [`logs/${a.id}-0000000001-0000000001.seylog`, `logs/${a.id}-0000000002-0000000002.seylog`, `logs/${a.id}-0000000003-0000000005.seylog`]);
    folder.time = 99;
    for (const x of [b, c]) await x.ops.sync(x.place);
    same(a, b, c);
    assert.equal(b.dump().Items.length, 4);
    for (const x of [a, b, c]) x.close();
  } finally {
    LIMITS.logsBeforeCompacting = kept;
  }
});

test('one sync at a time: a sync asked for during one runs once more after it', async () => {
  const folder = new MemoryFolder();
  const [a, b] = await connected(folder, 2);
  a.put('Feeds', 'F', feed('https://x.example/feed'));
  const first = a.ops.sync(a.place);
  a.put('Items', 'P', item('F', 1)); // made while the first sync is under way
  const [r1, r2, r3] = await Promise.all([first, a.ops.sync(a.place), a.ops.sync(a.place)]);
  assert.equal(r1.sent + r2.sent, 2);
  assert.strictEqual(r2, r3, 'two asked while one ran share the next one');
  await b.ops.sync(b.place);
  same(a, b);
  a.close(); b.close();
});

test('which libraries a device can connect to', async () => {
  // A folder holding spike 2's test library (format 1) isn't opened.
  const old = new MemoryFolder();
  old.files.set('Personal/library.json', { visibleAt: 0, bytes: new TextEncoder().encode(JSON.stringify({ app: 'Seymour', format: 1, id: 'abc', name: 'Personal' })) });
  const d = await syncDevice(0);
  let r = await d.ops.syncConnect(old.view(), { provider: 'Test folder' });
  assert.equal(r.connected, false);
  assert.equal(r.error.code, 'old-format');
  // A device that synced with one library can't move to another yet: its changes sent
  // there would never reach the new one.
  const first = new MemoryFolder();
  d.place = first.view();
  assert.equal((await d.ops.syncConnect(d.place, { provider: 'Test folder' })).connected, true);
  d.put('Feeds', 'F', feed('https://x.example/feed'));
  await d.ops.sync(d.place);
  r = await d.ops.syncConnect(new MemoryFolder().view(), { provider: 'Another folder' });
  assert.equal(r.error.code, 'other-library');
  // The same library, moved to another folder, is fine.
  const moved = new MemoryFolder();
  for (const [p, f] of first.files) moved.files.set(p, { ...f });
  assert.equal((await d.ops.syncConnect(moved.view(), { provider: 'Moved folder' })).connected, true);
  // A browser that lost the folder's handle (its site data cleared) asks for the folder again.
  assert.equal((await d.ops.sync(null)).error.code, 'no-folder');
  assert.equal(JSON.parse(d.ops.query('sync.status').error).code, 'no-folder');
  assert.equal((await d.ops.sync(moved.view())).error, null);
  // Disconnecting keeps the library on this device and stops syncing.
  d.ops.syncDisconnect();
  assert.equal(d.ops.syncConfig(), null);
  assert.equal((await d.ops.sync(moved.view())).applied, false);
  assert.equal(d.dump().Feeds.length, 1);
  d.close();
});

test('sync files: format 2, readable only whole, and locked ones open with their key alone', async () => {
  const bytes = await encodeFile({ kind: 'log', library: 'L', device: 'aaaaaaaaaaaa', first: 1, last: 1 }, [{ h: 'x' }]);
  assert.equal(readHeader(bytes).header.format, 2);
  assert.deepEqual((await decodeFile(bytes)).body, [{ h: 'x' }]);
  await assert.rejects(decodeFile(bytes.slice(0, bytes.length - 4)), DamagedFile);
  await assert.rejects(decodeFile(new TextEncoder().encode('not a file at all')), DamagedFile);
  // Spike 2's files are format 1, and aren't read; a newer Seymour's are refused as such.
  const framed = (header) => {
    const h = new TextEncoder().encode(JSON.stringify(header));
    const out = new Uint8Array(8 + h.length);
    out.set(bytes.subarray(0, 4));
    new DataView(out.buffer).setUint32(4, h.length, true);
    out.set(h, 8);
    return out;
  };
  assert.throws(() => readHeader(framed({ kind: 'log', format: 1 })), DamagedFile);
  assert.throws(() => readHeader(framed({ kind: 'log', format: 3 })), NewerVersion);
  // Ready for the passphrase: with a key, the body can't be read without it.
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const locked = await encodeFile({ kind: 'log' }, [{ secret: 'an item title' }], key);
  assert.ok(!new TextDecoder().decode(locked).includes('an item title'));
  assert.deepEqual((await decodeFile(locked, key)).body, [{ secret: 'an item title' }]);
  await assert.rejects(decodeFile(locked), { name: 'WrongPassphrase' });
  const altered = locked.slice(); altered[altered.length - 3] ^= 1;
  await assert.rejects(decodeFile(altered, key), DamagedFile);
});
