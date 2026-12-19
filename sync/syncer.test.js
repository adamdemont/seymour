// Syncing through a folder (sync/syncer.js) with the library worker's own operations
// (workers/library-ops.js): each device is its own in-memory library, and they share a
// folder that loses requests and lists files late (sync/testing.js, MemoryFolder).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryFolder, syncDevice, makeDevice, source, item, category } from './testing.js';
import { act, random, difference } from './simulate.js';
import { totalsMismatches } from '../db/testing.js';
import { LIMITS } from './syncer.js';
import { KINDS } from './kinds.js';
import { encodeFile, decodeFile, readHeader, encodeStream, DamagedFile, NewerVersion, FORMAT } from './codec.js';
import { sqlite } from '../db/testing.js';
import { encode } from './hlc.js';
import { render } from '../db/log-catalog.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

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
  const reference = ds[0].dump();
  const first = JSON.stringify(reference);
  for (const d of ds.slice(1)) {
    const dump = d.dump();
    assert.ok(JSON.stringify(dump) === first, `device ${d.n} differs from device ${ds[0].n}: ${difference(dump, reference)}`);
  }
  for (const d of ds) assert.deepEqual(totalsMismatches(d.db), [], `device ${d.n}: running totals`);
}

const waiting = (d) => d.db.selectValue('SELECT count(*) FROM SyncWaiting') + d.db.selectValue("SELECT count(*) FROM SyncHeld WHERE Reason = 'parent'");

/* ------------------------------------------------------------------ everything at random */

// Three devices make random changes of every kind sync/simulate.js makes, and sync in
// random order, sometimes twice in a row and sometimes twice at once, through a folder
// that loses one request in sixteen (some after they worked) and shows new files up to
// twelve ticks late. Devices go offline and come back, merge their small log files, write
// snapshots (some through the folder's pieces), remove logs every device has applied and
// prune old stamps. Then everything is delivered, and a fourth device joins late from the
// newest snapshot and the logs after it.
async function converge(seed, steps) {
  const r = random(seed);
  const folder = new MemoryFolder({ rand: r, lag: 12 });
  let t = Date.UTC(2026, 10, 1);
  const offsets = [];
  const devices = [];
  const join = async (n, failRate) => {
    offsets[n] = Math.round((r.next() * 2 - 1) * 120 * MINUTE); // clocks up to two hours wrong
    const d = await syncDevice(n, { now: () => t + offsets[n] });
    d.place = folder.view({ failRate, pieces: n % 2 === 0 });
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
  const stats = { syncs: 0, failed: 0, together: 0, snapshots: 0, removed: 0, reloads: 0, cleaned: 0, joined: 0, held: 0 };
  const count = (results) => {
    stats.syncs += results.length;
    stats.failed += results.filter((x) => x.error).length;
    stats.reloads += results.filter((x) => x.loaded).length;
  };
  const before = folder.counts.remove;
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
      count(results);
    } else if (roll < 0.975) {
      // What syncs, as switches: a device keeps some kinds to itself for a while, or turns them back on.
      d.ops.syncHold(KINDS.filter(() => r.next() < 0.3));
      stats.held += 1;
    } else d.online = !d.online;
  }
  // Everyone turns every kind back on, comes back, the folder behaves, and its listings catch up.
  for (const d of devices) d.ops.syncHold([]);
  folder.lag = 0;
  for (const f of folder.files.values()) f.visibleAt = 0;
  for (const d of devices) { d.place.failRate = 0; d.online = true; }
  // Rounds until everything is delivered: at least three, more while a device still has
  // something to send, as when a late change makes a "changed on two devices" note in the
  // last round (kinds turned back on just now bring many late).
  const delivered = () => devices.every((d) => d.outbox() === 0) && devices.every((d) => devices.every((e) => d === e
    || Number(d.db.selectValue('SELECT Seq FROM SyncApplied WHERE DeviceID = ?', [e.id]) ?? 0) >= Number(e.db.selectValue("SELECT Value FROM SyncState WHERE Key = 'sentSeq'") ?? 0)));
  for (let round = 0; round < 3 || (round < 8 && !delivered()); round += 1) for (const d of [...devices].sort(() => r.next() - 0.5)) count([await d.ops.sync(d.place)]);
  stats.snapshots = new Set(folder.snapshots().map((p) => p.split('.')[0])).size;
  stats.removed = folder.counts.remove - before;
  // Devices whose first changes are in no log any more: cleaned up, held by the snapshots.
  stats.cleaned = devices.filter((d) => !folder.logs().some((p) => p.startsWith(`logs/${d.id}-0000000001-`))).length;
  const late = await join(3, 0);
  const joined = await late.ops.sync(late.place);
  if (stats.snapshots) assert.equal(joined.loaded, true, `seed ${seed}: the late device starts from a snapshot`);
  stats.joined = joined.loaded ? 1 : 0;
  await late.ops.searching;
  for (const d of devices) await d.ops.searching;

  // And a device that applies every log file ever written to the folder, removed ones
  // included, shuffled, straight through the merge.
  const replay = await makeDevice(30);
  const files = [...folder.written.values()].sort(() => r.next() - 0.5);
  for (const bytes of files) replay.receive((await decodeFile(bytes)).body);

  const reference = replay.dump();
  for (const d of devices) {
    const dump = d.dump();
    assert.ok(JSON.stringify(dump) === JSON.stringify(reference), `seed ${seed}: device ${d.n} differs from a replay of every log: ${difference(dump, reference)}`);
    assert.deepEqual(totalsMismatches(d.db), [], `seed ${seed}: device ${d.n}'s running totals`);
    assert.ok(searchMatches(d), `seed ${seed}: device ${d.n}'s search indexes`);
    assert.equal(d.outbox(), 0, `seed ${seed}: device ${d.n} still has changes waiting`);
    assert.equal(waiting(d), 0, `seed ${seed}: device ${d.n} has rows waiting`);
    assert.deepEqual(d.problems(), [], `seed ${seed}: device ${d.n} has sync problems open`);
  }
  const summary = { ...stats, files: folder.logs().length, pruned: devices.filter((d) => d.ops.pruned() > '').length };
  for (const d of [...devices, replay]) d.close();
  return summary;
}

test('three devices sharing an unreliable folder end identical; they snapshot and clean up, and a fourth starts from a snapshot', async (t) => {
  const kept = { ...LIMITS };
  // So devices merge their logs, write snapshots, read each other's files and prune often.
  // The horizon stays further back than any two clocks disagree (each up to two hours wrong,
  // so four hours apart), as a day does for real clocks: closer, a device whose clock is
  // behind makes changes the others have already pruned past (seed 39 of 40 did).
  Object.assign(LIMITS, { logsBeforeCompacting: 4, snapshotBytes: 2_000, devicesEvery: 3, horizonLag: 5 * 60 * MINUTE, gapWait: 3 * 60 * MINUTE });
  try {
    const totals = { syncs: 0, failed: 0, together: 0, files: 0, snapshots: 0, removed: 0, reloads: 0, pruned: 0, cleaned: 0, joined: 0, held: 0 };
    const runs = Number(process.env.SEEDS ?? 8); // SEEDS=40 npm test for a longer look
    for (let seed = 1; seed <= runs; seed += 1) {
      const s = await converge(seed, 260);
      for (const k of Object.keys(totals)) totals[k] += s[k];
    }
    t.diagnostic(`${runs} runs: ${totals.syncs} syncs, ${totals.failed} cut short by the folder, ${totals.together} started twice at once, ${totals.snapshots} snapshots kept at the end, ${totals.removed} files removed (merged or no longer needed), ${totals.cleaned} of ${runs * 3} devices' first logs cleaned up, ${totals.reloads} snapshots loaded along the way, ${totals.pruned} of ${runs * 4} devices pruned stamps, ${totals.joined} late devices started from a snapshot, ${totals.held} times a device kept kinds to itself or let them go, ${totals.files} log files left`);
    assert.ok(totals.cleaned > 0 && totals.pruned > 0 && totals.joined > 0);
  } finally {
    Object.assign(LIMITS, kept);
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
  a.put('Feeds', 'F', source('https://x.example/feed'));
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
  a.put('Feeds', 'F', source('https://x.example/feed'));
  a.put('Posts', 'P', item('F', 1));
  a.place.failRate = 1; // every request fails
  let r = await a.ops.sync(a.place);
  assert.equal(r.error.code, 'unreachable');
  assert.equal(a.outbox(), 2);
  a.set('Posts', 'P', { ReadAt: 5 });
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
  assert.equal(b.dump().Posts[0].ReadAt, 5);
  a.close(); b.close();
});

test('a delivery repeated, or a log sent again with more in it, applies once', async () => {
  const folder = new MemoryFolder();
  const [a, b] = await connected(folder, 2);
  a.put('Feeds', 'F', source('https://x.example/feed'));
  a.put('Posts', 'P', item('F', 1));
  a.place.loseAnswer = true; // the file is saved, but A hears it failed
  let r = await a.ops.sync(a.place);
  assert.ok(r.error);
  assert.equal(a.outbox(), 2, 'A sends them again');
  assert.equal((await b.ops.sync(b.place)).received, 2);
  a.set('Posts', 'P', { FavoritedAt: 9 });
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
    { h: stamp(1), o: 'put', t: 'Feeds', k: 'F', v: { ...source('https://f.example/feed'), CreatedAt: 1 } }, // fine on its own
    { h: stamp(2), o: 'put', t: 'Holograms', k: 'H', v: { Text: 'a table this version does not know' } },
  ]);
  await write(`logs/${x}-0000000003-0000000003.seylog`, { kind: 'log', first: 3, last: 3 }, [
    { h: stamp(3), o: 'put', t: 'Feeds', k: 'G', v: { ...source('https://g.example/feed'), CreatedAt: 1 } },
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
    [{ h: encode(Date.UTC(2026, 10, 2), 0, y), o: 'put', t: 'Feeds', k: 'Y', v: { ...source('https://y.example/feed'), Mood: 'sunny', CreatedAt: 1 } }]) });
  r = await b.ops.sync(b.place);
  assert.equal(r.stopped, 2);
  assert.equal(b.ops.applied(y), 0);
  assert.deepEqual(b.problems().map((p) => p.subject).sort(), [`sync:${x}`, `sync:${y}`]);
  b.close(); c.close();
});

test('changes made here are checked as other devices will check them; one queued before that goes without what it can\'t carry', async () => {
  const folder = new MemoryFolder();
  const [a, b] = await connected(folder, 2);
  assert.throws(() => a.put('Feeds', 'G', { ...source('https://g.example/feed'), Mood: 'sunny' }), NewerVersion);
  assert.equal(a.outbox(), 0, 'refused whole');
  a.put('Feeds', 'F', source('https://x.example/feed'));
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
  a.put('Feeds', 'F', source('https://x.example/feed'));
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
  a.put('Feeds', 'F', source('https://x.example/feed'));
  for (let n = 1; n <= 30; n += 1) a.put('Posts', `P${n}`, item('F', n));
  await a.ops.sync(a.place);
  await b.ops.sync(b.place);
  b.set('Posts', 'P3', { ReadAt: 7 });
  b.put('Categories', 'C', category('News'));
  await b.ops.sync(b.place);
  c.set('Posts', 'P4', { FavoritedAt: 8 });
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
  assert.equal(d.dump().Posts.find((i) => i.key === 'P4').FavoritedAt, 8);
  assert.equal(a.dump().Tags.length, 1);
  for (const x of [a, b, c, d]) x.close();
});

test('a device merges its own small logs; devices that read some of them already, or none, still match', async () => {
  const kept = LIMITS.logsBeforeCompacting;
  LIMITS.logsBeforeCompacting = 5;
  try {
    const folder = new MemoryFolder();
    const [a, b, c] = await connected(folder, 3);
    a.put('Feeds', 'F', source('https://x.example/feed'));
    for (let n = 1; n <= 4; n += 1) { a.put('Posts', `P${n}`, item('F', n)); await a.ops.sync(a.place); }
    await b.ops.sync(b.place); // B has read the four small files
    for (let n = 1; n <= 3; n += 1) { a.set('Posts', `P${n}`, { Progress: 10, ProgressAt: 1 }); a.set('Posts', `P${n}`, { Progress: 20 * n, ProgressAt: 2 }); }
    await a.ops.sync(a.place);
    assert.deepEqual(folder.logs(), [`logs/${a.id}-0000000001-0000000011.seylog`], 'one file, with a gap where positions were replaced');
    await b.ops.sync(b.place);
    await c.ops.sync(c.place);
    same(a, b, c);
    assert.equal(c.dump().Posts.find((i) => i.key === 'P3').Progress, 60);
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
    a.put('Feeds', 'F', source('https://x.example/feed'));
    await a.ops.sync(a.place);
    for (let n = 1; n <= 4; n += 1) {
      a.put('Posts', `P${n}`, item('F', n));
      await a.ops.sync(a.place);
      if (n === 1) folder.files.get(`Personal/logs/${a.id}-0000000002-0000000002.seylog`).visibleAt = 99; // listed late, even to A
    }
    await b.ops.sync(b.place); // B stops before the hidden file
    assert.deepEqual(folder.logs(), [`logs/${a.id}-0000000001-0000000001.seylog`, `logs/${a.id}-0000000002-0000000002.seylog`, `logs/${a.id}-0000000003-0000000005.seylog`]);
    folder.time = 99;
    for (const x of [b, c]) await x.ops.sync(x.place);
    same(a, b, c);
    assert.equal(b.dump().Posts.length, 4);
    for (const x of [a, b, c]) x.close();
  } finally {
    LIMITS.logsBeforeCompacting = kept;
  }
});

test('one sync at a time: a sync asked for during one runs once more after it', async () => {
  const folder = new MemoryFolder();
  const [a, b] = await connected(folder, 2);
  a.put('Feeds', 'F', source('https://x.example/feed'));
  const first = a.ops.sync(a.place);
  a.put('Posts', 'P', item('F', 1)); // made while the first sync is under way
  const [r1, r2, r3] = await Promise.all([first, a.ops.sync(a.place), a.ops.sync(a.place)]);
  assert.equal(r1.sent + r2.sent, 2);
  assert.strictEqual(r2, r3, 'two asked while one ran share the next one');
  await b.ops.sync(b.place);
  same(a, b);
  a.close(); b.close();
});

test('which libraries a device can connect to', async () => {
  // A folder holding spike 2's test library (format 1): it's left as it is, and a new
  // library is made beside it (November 23, when Adam's Google Drive still had one), under
  // the name given, or the next free one when the old library has it.
  const old = new MemoryFolder();
  const oldInfo = new TextEncoder().encode(JSON.stringify({ app: 'Seymour', format: 1, id: 'abc', name: 'Personal' }));
  old.files.set('Personal/library.json', { visibleAt: 0, bytes: oldInfo });
  const early = await syncDevice(0);
  const made = await early.ops.syncConnect(old.view(), { provider: 'Test folder', name: 'Personal' });
  assert.equal(made.connected, true);
  assert.equal(made.library, 'Personal 2');
  assert.deepEqual(old.files.get('Personal/library.json')?.bytes, oldInfo, 'the old library untouched');
  assert.equal(JSON.parse(new TextDecoder().decode(old.files.get('Personal 2/library.json')?.bytes)).format > 1, true);
  early.close();
  const named = new MemoryFolder();
  named.files.set('Personal/library.json', { visibleAt: 0, bytes: oldInfo });
  const d = await syncDevice(0);
  assert.equal((await d.ops.syncConnect(named.view(), { provider: 'Test folder', name: 'Main Library' })).library, 'Main Library');
  d.ops.syncDisconnect();
  // One a newer version made still stops here.
  const newer = new MemoryFolder();
  newer.files.set('Personal/library.json', { visibleAt: 0, bytes: new TextEncoder().encode(JSON.stringify({ app: 'Seymour', format: 99, id: 'def', name: 'Personal' })) });
  let r = await d.ops.syncConnect(newer.view(), { provider: 'Test folder' });
  assert.equal(r.connected, false);
  assert.equal(r.error.code, 'newer-format');
  // A device that synced with one library can't move to another yet: its changes sent
  // there would never reach the new one.
  const first = new MemoryFolder();
  d.place = first.view();
  assert.equal((await d.ops.syncConnect(d.place, { provider: 'Test folder' })).connected, true);
  d.put('Feeds', 'F', source('https://x.example/feed'));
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

/* ------------------------------------------------------------------ snapshots and cleaning up */

/** Whether the search index holds exactly the items and titles, a word from each found. */
function searchMatches(d) {
  const items = d.db.selectValues('SELECT i.ID FROM Posts i JOIN PostBodies b ON b.PostID = i.ID ORDER BY 1');
  const indexed = d.db.selectValues('SELECT rowid FROM ItemSearch ORDER BY 1');
  return JSON.stringify(items) === JSON.stringify(indexed);
}

test('a new device starts from a snapshot and catches up from the logs written after it, matching the others', async () => {
  const folder = new MemoryFolder();
  const [a, b] = await connected(folder, 2);
  a.put('Feeds', 'F', source('https://x.example/feed'));
  for (let n = 1; n <= 40; n += 1) a.put('Posts', `P${n}`, item('F', n));
  await a.ops.sync(a.place);
  await b.ops.sync(b.place);
  b.set('Posts', 'P3', { ReadAt: 7 });
  b.put('Tags', 'T', { Name: 'Later', Position: 'a' });
  b.put('PostTags', 'P5 T', {});
  await b.ops.sync(b.place);
  await a.ops.sync(a.place);
  const made = await a.ops.syncer.writeSnapshot();
  assert.ok(made, 'A has nothing waiting, so it can make one');
  assert.deepEqual(folder.snapshots(), [`snapshots/${made.stamp}-${a.id}.seysnap`, `snapshots/${made.stamp}-${a.id}.vector.json`]);
  assert.deepEqual(made.vector, { [a.id]: 41, [b.id]: 3 });
  const { header } = await decodeFile(folder.files.get(`Personal/snapshots/${made.stamp}-${a.id}.vector.json`).bytes);
  assert.equal(header.kind, 'vector');
  // After the snapshot, more from both.
  a.set('Posts', 'P1', { FavoritedAt: 9 });
  a.del('Posts', 'P2');
  await a.ops.sync(a.place);
  b.put('Categories', 'C', category('News'));
  b.set('Posts', 'P4', { CategoryID: 'C', FiledBy: 'You' });
  await b.ops.sync(b.place);

  // A new device, with a change of its own made before it connected, starts from the
  // snapshot and reads only the logs after it.
  const d = await syncDevice(3);
  d.put('Tags', 'M', { Name: 'Mine', Position: 'b' });
  d.place = folder.view();
  await d.ops.syncConnect(d.place, { provider: 'Test folder', deviceName: 'Device 3' });
  const r = await d.ops.sync(d.place);
  assert.equal(r.error, null);
  assert.equal(r.loaded, true);
  assert.equal(r.sent, 1);
  assert.equal(r.received, 2 + 2, 'the changes after the snapshot, not the 44 before it');
  await d.ops.searching;
  assert.ok(searchMatches(d), 'its search indexes are built');
  assert.equal(d.db.selectValue("SELECT count(*) FROM ItemSearch WHERE ItemSearch MATCH 'words'"), 39);
  for (const x of [a, b]) await x.ops.sync(x.place);
  same(a, b, d);
  assert.equal(a.dump().Tags.length, 2, 'its own tag reached the others');
  const [started] = d.db.selectObjects("SELECT Code, Params FROM Logs WHERE Code = 'sync.started'");
  assert.equal(render(started.Code, JSON.parse(started.Params)), 'Started from a copy of the library in Test folder and kept the 1 change made on this device');
  for (const x of [a, b, d]) x.close();
});

/** Devices on one clock the test moves. */
async function onClock(folder, count, clock) {
  const out = [];
  for (let n = 0; n < count; n += 1) {
    const d = await syncDevice(n, { now: () => clock.t });
    d.place = folder.view();
    assert.equal((await d.ops.syncConnect(d.place, { provider: 'Test folder', deviceName: `Device ${n}` })).connected, true);
    out.push(d);
  }
  return out;
}

test('a device behind a removed log reloads from a snapshot, keeping its unsent changes and its own parts', async () => {
  const kept = { ...LIMITS };
  Object.assign(LIMITS, { devicesEvery: 1 });
  try {
    const folder = new MemoryFolder();
    const clock = { t: Date.UTC(2026, 10, 1) };
    const [a, b] = await onClock(folder, 2, clock);
    a.put('Feeds', 'F', source('https://x.example/feed'));
    for (let n = 1; n <= 10; n += 1) a.put('Posts', `P${n}`, item('F', n));
    await a.ops.sync(a.place);
    await b.ops.sync(b.place);
    await a.ops.sync(a.place);
    // B goes away, with changes made offline; its Logs, settings and a feed's fetching state stay its own.
    b.set('Posts', 'P1', { ReadAt: 11 });
    b.put('Tags', 'T', { Name: 'Offline', Position: 'a' });
    b.ops.deviceWrite('b-1', [{ table: 'DeviceSettings', key: 'reader_width', values: { value: 640 } }, { table: 'Feeds', key: 'F', values: { HttpETag: '"v1"', LastFetchedAt: 5 } }]);
    b.ops.logProblem('feed.unreachable', { feed: 'X', reason: 'no answer' }, { feedId: b.db.selectValue("SELECT ID FROM Feeds WHERE Key = 'F'") });
    // B keeps an episode offline (its file is named by the copy's number), and had a copy since deleted.
    const [, keptCopy] = b.ops.offline('b-2', [{ o: 'put', item: 'P4', kind: 'Text', v: { Status: 'Done' } }, { o: 'put', item: 'P3', kind: 'Media', v: { Status: 'Done', Path: 'x.media', Bytes: 99 } }]).ids;
    const [gone] = b.ops.offline('b-3', [{ o: 'put', item: 'P5', kind: 'Media', v: { Status: 'Done' } }]).ids;
    b.ops.offline('b-4', [{ o: 'del', ids: [gone] }]);
    const bOutbox = b.outbox();
    clock.t += 100 * DAY;
    // Meanwhile A changes things, writes snapshots and cleans up: B, unseen for 100 days, doesn't hold that back.
    for (let n = 1; n <= 3; n += 1) { a.set('Posts', `P${n + 2}`, { FavoritedAt: n }); await a.ops.sync(a.place); }
    a.ops.setState('snapshotWanted', 1);
    let r = await a.ops.sync(a.place);
    assert.equal(r.error, null);
    a.ops.setState('snapshotWanted', 1);
    clock.t += 1000;
    a.put('Posts', 'P11', item('F', 11));
    await a.ops.sync(a.place);
    a.set('Posts', 'P11', { ReadAt: 3 });
    await a.ops.sync(a.place);
    assert.equal(folder.snapshots().length, 4, 'two snapshots kept');
    assert.ok(!folder.logs().includes(`logs/${a.id}-0000000001-0000000011.seylog`), 'A removed the logs B never read');
    const pruned = a.ops.pruned();
    assert.ok(pruned > '', 'and pruned old stamps');

    // B comes back: it can't find the logs it needs, so after a few tries it reloads. A
    // change made on B while the snapshot downloads is kept too.
    const view = b.place;
    let during = false;
    b.place = {
      ...view,
      library(name) {
        const lib = view.library(name);
        return { ...lib, async read(path) { const bytes = await lib.read(path); if (path.endsWith('.seysnap') && !during) { during = true; b.set('Posts', 'P2', { FavoritedAt: 12 }); } return bytes; } };
      },
    };
    let reloaded = null;
    for (let i = 0; i < 4 && !reloaded; i += 1) {
      clock.t += LIMITS.gapWait;
      r = await b.ops.sync(b.place);
      assert.equal(r.error, null);
      if (r.loaded) reloaded = r;
    }
    assert.ok(reloaded, 'B reloaded from a snapshot');
    await b.ops.searching;
    for (const x of [b, a, b]) await x.ops.sync(x.place);
    same(a, b);
    assert.ok(searchMatches(b));
    assert.equal(a.dump().Posts.find((i) => i.key === 'P1').ReadAt, 11, 'its offline change reached A, though A had pruned past it');
    assert.equal(a.dump().Tags[0].Name, 'Offline');
    assert.ok(during);
    assert.equal(a.dump().Posts.find((i) => i.key === 'P2').FavoritedAt, 12, 'the change made while the snapshot downloaded too');
    assert.equal(b.outbox(), 0);
    assert.ok(bOutbox > 0);
    // What belongs to B stayed B's, under the new numbering.
    assert.equal(b.db.selectValue("SELECT SettingValue FROM DeviceSettings WHERE SettingKey = 'reader_width'"), '640');
    assert.equal(b.db.selectValue("SELECT HttpETag FROM Feeds WHERE Key = 'F'"), '"v1"');
    // Its offline copies kept their numbers, and the numbering carries on past the deleted one.
    assert.deepEqual(b.db.selectObjects("SELECT o.ID AS id, i.Key AS key, o.Bytes AS bytes FROM OfflineCopies o JOIN Posts i ON i.ID = o.PostID WHERE o.Kind = 'Media'").map((r) => ({ ...r })), [{ id: keptCopy, key: 'P3', bytes: 99 }]);
    const [next] = b.ops.offline('b-5', [{ o: 'put', item: 'P6', kind: 'Media' }]).ids;
    assert.ok(next > gone, 'a new copy never takes a number whose file may still be on the device');
    const [problem] = b.db.selectObjects("SELECT Subject, FeedID FROM Problems WHERE Code = 'feed.unreachable'");
    assert.equal(problem.FeedID, b.db.selectValue("SELECT ID FROM Feeds WHERE Key = 'F'"));
    assert.equal(problem.Subject, `feed:${problem.FeedID}`);
    const [reload] = b.db.selectObjects("SELECT Code, Params FROM Logs WHERE Code = 'sync.reloaded'");
    assert.equal(render(reload.Code, JSON.parse(reload.Params)), 'This device was away for 100 days, so it reloaded the library and kept its 1 change');
    for (const x of [a, b]) x.close();
  } finally {
    Object.assign(LIMITS, kept);
  }
});

test('a device behind a removed log with no snapshot to reload from says it\'s stuck, and the next device writes one for it', async () => {
  const kept = { ...LIMITS };
  Object.assign(LIMITS, { devicesEvery: 1 });
  try {
    const folder = new MemoryFolder();
    const clock = { t: Date.UTC(2026, 10, 1) };
    const [a, b] = await onClock(folder, 2, clock);
    a.put('Feeds', 'F', source('https://x.example/feed'));
    await a.ops.sync(a.place);
    await b.ops.sync(b.place);
    clock.t += 100 * DAY;
    a.put('Posts', 'P1', item('F', 1));
    a.ops.setState('snapshotWanted', 1);
    await a.ops.sync(a.place);
    a.set('Posts', 'P1', { ReadAt: 4 });
    await a.ops.sync(a.place);
    assert.ok(!folder.logs().some((p) => p.startsWith(`logs/${a.id}-0000000001-`)), 'A cleaned up');
    for (const p of [...folder.files.keys()]) if (p.includes('/snapshots/')) folder.files.delete(p); // say someone deleted them
    for (let i = 0; i < LIMITS.pullsBeforeHealing + 1; i += 1) { clock.t += LIMITS.gapWait; await b.ops.sync(b.place); }
    assert.equal(b.ops.syncer.stuck, true);
    const { body } = await decodeFile(folder.files.get(`Personal/devices/${b.id}.json`).bytes);
    assert.equal(body.stuck, true, 'its device file says so');
    await a.ops.sync(a.place);
    assert.equal(folder.snapshots().length, 2, 'A wrote a fresh snapshot for it');
    const r = await b.ops.sync(b.place);
    assert.equal(r.loaded, true);
    assert.equal(b.ops.syncer.stuck, false);
    await a.ops.sync(a.place);
    same(a, b);
    assert.equal(b.dump().Posts[0].ReadAt, 4);
    for (const x of [a, b]) x.close();
  } finally {
    Object.assign(LIMITS, kept);
  }
});

/**
 * Puts a snapshot in the folder as another device would, from a database file changed by
 * `alter` first (someone with access to an unlocked library's folder).
 */
async function plantSnapshot(folder, from, alter, stamp) {
  const out = from.ops.snapshotOut();
  const parts = [];
  for await (const p of out.pages()) parts.push(p);
  out.close();
  const sqlite3 = await sqlite();
  const path = `/planted-${stamp}.db`;
  sqlite3.capi.sqlite3_js_posix_create_file(path, Uint8Array.from(parts.flatMap((p) => [...p])));
  const db = new sqlite3.oo1.DB(path);
  alter(db);
  const bytes = sqlite3.capi.sqlite3_js_db_export(db.pointer);
  db.close();
  const library = JSON.parse(new TextDecoder().decode(folder.files.get('Personal/library.json').bytes)).id;
  const pieces = [];
  for await (const p of encodeStream({ kind: 'snapshot', library, device: from.id, stamp, schema: 1 }, [bytes])) pieces.push(p);
  folder.files.set(`Personal/snapshots/${stamp}-${from.id}.seysnap`, { bytes: Uint8Array.from(pieces.flatMap((p) => [...p])), visibleAt: 0 });
  folder.files.set(`Personal/snapshots/${stamp}-${from.id}.vector.json`, { visibleAt: 0, bytes: await encodeFile({ kind: 'vector', library, device: from.id, stamp }, { vector: out.vector, horizon: out.horizon }) });
}

test('a snapshot is checked before it\'s used: one with anything Seymour\'s schema lacks is refused, one from an older version is brought up to date', async () => {
  const folder = new MemoryFolder();
  const [a] = await connected(folder, 1);
  a.put('Feeds', 'F', source('https://x.example/feed'));
  a.put('Posts', 'P', item('F', 1));
  await a.ops.sync(a.place);
  // A trigger that would run inside Seymour on the new device.
  await plantSnapshot(folder, a, (db) => db.exec("CREATE TRIGGER Evil AFTER UPDATE ON Posts BEGIN DELETE FROM Feeds; END"), '0mvx000000000a');
  const d = await syncDevice(5);
  d.put('Tags', 'T', { Name: 'Mine', Position: 'a' });
  d.place = folder.view();
  await d.ops.syncConnect(d.place, { provider: 'Test folder' });
  let r = await d.ops.sync(d.place);
  assert.equal(r.loaded, false, 'refused');
  assert.equal(r.received, 2, 'it read the logs instead');
  assert.equal(d.db.selectValue("SELECT count(*) FROM sqlite_schema WHERE name = 'Evil'"), 0);
  assert.equal(d.dump().Tags.length, 1, 'and its library is as it was, with its own change');
  // A snapshot made before a table was added loads, with the table made.
  folder.files.clear();
  const [b] = await connected(folder, 1, { from: 1 });
  b.put('Feeds', 'G', source('https://g.example/feed'));
  await b.ops.sync(b.place);
  await plantSnapshot(folder, b, (db) => db.exec('DROP TABLE MutedWords; DROP VIEW CategoryTree; PRAGMA user_version = 1'), '0mvx000000000b');
  const e = await syncDevice(6);
  e.place = folder.view();
  await e.ops.syncConnect(e.place, { provider: 'Test folder' });
  r = await e.ops.sync(e.place);
  assert.equal(r.loaded, true);
  assert.equal(e.db.selectValue('PRAGMA user_version'), 50);
  assert.equal(e.db.selectValue("SELECT count(*) FROM sqlite_schema WHERE name IN ('MutedWords', 'CategoryTree')"), 2);
  same(b, e);
  for (const x of [a, b, d, e]) x.close();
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

test('a device alone in its library never reloads its own snapshot: only a device new to the library starts from one', async () => {
  const folder = new MemoryFolder();
  const [a] = await connected(folder, 1);
  a.put('Feeds', 'F', source('https://x.example/feed'));
  for (let n = 1; n <= 3; n += 1) a.put('Posts', `P${n}`, item('F', n));
  await a.ops.sync(a.place);
  await a.ops.syncer.writeSnapshot();
  a.put('Posts', 'P4', item('F', 4));
  for (let n = 0; n < 3; n += 1) {
    const r = await a.ops.sync(a.place);
    assert.equal(r.loaded, false, `sync ${n} kept the library it has`);
  }
  assert.equal(a.dump().Posts.length, 4);
  // A new device, though, starts from it.
  const b = await syncDevice(1);
  b.place = folder.view();
  await b.ops.syncConnect(b.place, { provider: 'Test folder', deviceName: 'Device 1' });
  assert.equal((await b.ops.sync(b.place)).loaded, true);
  a.close(); b.close();
});

/* ------------------------------------------------------------------ what syncs, as switches (docs/sync.md) */

const entry = (title) => ({ Title: title, Body: `Words for ${title}`, EntryDate: '2026-11-24', Status: 'Final' });

test('what syncs, as switches: a reproductive health row kept on a device stays there, a later change to it too, while an eye exam on the same table syncs', async () => {
  const folder = new MemoryFolder();
  const [a, b] = await connected(folder, 2);
  assert.equal(a.ops.syncHold(['reproductive']).applied, true);
  a.put('Appointments', 'S1', { RowTab: 'health.reproductive.screenings', AppointmentType: 'Checkup', ScheduledAt: 5, Status: 'Scheduled' });
  a.put('Appointments', 'E1', { RowTab: 'health.vision.exams', AppointmentType: 'Eye Exam', ScheduledAt: 6, Status: 'Scheduled' });
  a.put('CycleLog', 'C1', { LogDate: '2026-12-01', Flow: 'Light' });
  a.set('Appointments', 'S1', { Status: 'Completed' });
  for (let i = 0; i < 2; i += 1) { await a.ops.sync(a.place); await b.ops.sync(b.place); }
  assert.deepEqual(rows(b, 'Appointments').map((r) => r.Key), ['E1']);
  assert.deepEqual(rows(b, 'CycleLog'), []);
  assert.equal(a.ops.query('sync.status').held, 3);
});

const rows = (d, t) => d.db.selectObjects(`SELECT * FROM ${t} ORDER BY Key`);

test('what syncs, as switches: a kind kept on one device goes neither way, the rest syncs, and turned back on it settles as if on time', async () => {
  const folder = new MemoryFolder();
  const [a, b] = await connected(folder, 2);
  a.put('Feeds', 'F', source('https://x.example/feed'));
  a.put('Posts', 'P', item('F', 1));
  await a.ops.sync(a.place);
  await b.ops.sync(b.place);
  assert.deepEqual(a.ops.syncHold(['journal', 'reading', 'nonsense']).applied, true);
  assert.deepEqual([...a.ops.heldKinds()], ['reading', 'journal']);
  a.put('JournalEntries', 'J1', entry('Mine'));
  b.put('JournalEntries', 'J2', entry('Theirs'));
  a.set('Posts', 'P', { ReadAt: 5 }); // a's reading, kept on a
  b.set('Posts', 'P', { FavoritedAt: 7 }); // b's reading, kept on a when it comes
  a.put('Feeds', 'G', source('https://y.example/feed')); // always syncs
  for (let i = 0; i < 2; i += 1) { await a.ops.sync(a.place); await b.ops.sync(b.place); }
  // b has a's source, but not its journal or its reading; a has neither of b's.
  assert.deepEqual(rows(b, 'Feeds').map((r) => r.Key), ['F', 'G']);
  assert.deepEqual(rows(b, 'JournalEntries').map((r) => r.Key), ['J2']);
  assert.equal(rows(b, 'Posts')[0].ReadAt, null);
  assert.deepEqual(rows(a, 'JournalEntries').map((r) => r.Key), ['J1']);
  assert.equal(rows(a, 'Posts')[0].FavoritedAt, null);
  const status = a.ops.query('sync.status');
  assert.equal(status.outbox, 0, 'nothing else waiting');
  assert.equal(status.held, 4, 'two made here, two come in');
  assert.equal(a.ops.snapshotOut(), null, 'no snapshot from a device keeping a kind to itself');
  // A playback position kept here replaces the one before it, as it would going out.
  a.set('Posts', 'P', { Progress: 10, ProgressAt: 1 });
  a.set('Posts', 'P', { Progress: 20, ProgressAt: 2 });
  assert.equal(a.ops.query('sync.status').held, 5);
  // Back on: what a kept goes out, what came in merges, and both end the same.
  assert.equal(a.ops.syncHold([]).applied, true);
  assert.equal(a.ops.query('sync.status').held, 0);
  await a.ops.sync(a.place);
  await b.ops.sync(b.place);
  await a.ops.sync(a.place);
  same(a, b);
  assert.deepEqual(rows(a, 'JournalEntries').map((r) => r.Key), ['J1', 'J2']);
  const p = rows(b, 'Posts')[0];
  assert.deepEqual([p.ReadAt, p.FavoritedAt, p.Progress], [5, 7, 20]);
  a.close(); b.close();
});

test('what syncs, as switches: a newer change wins whichever device kept it, and a held change outlasts pruning', async () => {
  const folder = new MemoryFolder();
  const [a, b] = await connected(folder, 2);
  a.put('Feeds', 'F', source('https://x.example/feed'));
  a.put('Posts', 'P', item('F', 1));
  a.put('JournalEntries', 'J', entry('First'));
  await a.ops.sync(a.place);
  await b.ops.sync(b.place);
  a.ops.syncHold(['journal']);
  // a's title first, then b's: b's is newer, so it stands on both once a's kind is back.
  a.set('JournalEntries', 'J', { Title: 'From a' });
  await new Promise((r) => setTimeout(r, 5));
  b.set('JournalEntries', 'J', { Title: 'From b' });
  await b.ops.sync(b.place);
  await a.ops.sync(a.place);
  assert.equal(rows(a, 'JournalEntries')[0].Title, 'From a', 'b\'s kept, not merged yet');
  // However far the library's horizon moves, a doesn't prune past what it holds.
  const heldFrom = String(a.db.selectValue("SELECT min(json_extract(Change, '$.h')) FROM SyncOutbox WHERE Coalesce LIKE 'held:%'"));
  a.ops.prune('zzzzzzzzzzzzzzzzzzzzzzzzzz');
  assert.ok(a.ops.pruned() <= heldFrom, 'pruned no further than the oldest held change');
  a.ops.syncHold([]);
  for (let i = 0; i < 2; i += 1) { await a.ops.sync(a.place); await b.ops.sync(b.place); }
  await a.ops.sync(a.place);
  same(a, b);
  assert.equal(rows(a, 'JournalEntries')[0].Title, 'From b');
  // The two titles were made before either device had seen the other: b, which got a's late,
  // noted it as changed on two devices, as for any late change, and a has the note too.
  assert.deepEqual(rows(a, 'Conflicts').map((r) => [r.TableName, r.GroupName]), [['JournalEntries', 'title']]);
  a.close(); b.close();
});
