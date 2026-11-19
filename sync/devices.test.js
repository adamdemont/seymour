// Removing a device from a library (docs/sync.md, "Removing a device"): kept in the
// remover's own device file, so only a device that can write the library's files can
// remove one; the removed device stops syncing the next time it opens, keeps its own
// copy, says so in Needs attention, and can connect again. Removed devices don't hold
// back the library's horizon or the cleaning up.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryFolder, syncDevice, source, item, category, deviceId } from './testing.js';
import { encodeFile } from './codec.js';
import { LIMITS } from './syncer.js';

const PASSPHRASE = 'correct horse battery staple';
let clock = 1_800_000_000_000;
const now = () => clock;

async function device(n, folder) {
  const d = await syncDevice(n, { now });
  d.place = folder.view();
  return d;
}
const connect = (d, passphrase) => d.ops.syncConnect(d.place, { provider: 'Test folder', deviceName: `Device ${d.n}`, passphrase });
const devices = (d) => JSON.parse(d.ops.query('sync.status').devices ?? '[]');
/** Syncs until a sync reads every device's file again, as one does when Seymour opens and every few after. */
async function syncScanning(d) {
  let r;
  for (let n = 0; n <= LIMITS.devicesEvery; n += 1) {
    clock += 1000;
    r = await d.ops.sync(d.place);
    if (r.error) return r;
  }
  return r;
}

test('a device removed on another stops syncing the next time it opens, keeps its copy, says who removed it, and can connect again', async () => {
  const folder = new MemoryFolder();
  const [a, b] = [await device(0, folder), await device(1, folder)];
  await connect(a);
  a.put('Sources', 'F', source('https://x.example/feed'));
  a.put('Items', 'P1', item('F', 1));
  await a.ops.sync(a.place);
  clock += 1000;
  await connect(b);
  await b.ops.sync(b.place);
  await a.ops.sync(a.place);
  await syncScanning(a);
  assert.deepEqual(devices(a).map((d) => [d.id, d.name, d.removed]), [[deviceId(1), 'Device 1', false]], 'Settings lists the other device');
  assert.ok(devices(a)[0].lastSeen > 0);

  clock += 1000;
  assert.equal(a.ops.syncRemoveDevice(deviceId(0)).applied, false, 'not itself');
  assert.equal(a.ops.syncRemoveDevice(deviceId(1)).applied, true);
  assert.deepEqual(devices(a).map((d) => [d.name, d.removed, d.removedBy]), [['Device 1', true, 'Device 0']], 'marked at once');
  assert.ok(a.db.selectValue("SELECT count(*) FROM Logs WHERE Code = 'sync.device-removed'"));
  await a.ops.sync(a.place);

  // B opens again: its first sync reads every device's file, finds itself removed, and stops.
  b.ops.syncer = null;
  const r = await b.ops.sync(b.place);
  assert.equal(r.error.code, 'removed');
  assert.equal(b.ops.query('sync.status').folder, null, 'not connected any more');
  assert.deepEqual(b.problems().map((p) => [p.code, JSON.parse(p.params).device]), [['sync.removed', 'Device 0']]);
  assert.equal(b.dump().Items.length, 1, 'it keeps its own copy');
  const before = folder.files.size;
  await b.ops.sync(b.place);
  assert.equal(folder.files.size, before, 'and writes nothing more');
  await syncScanning(a);
  assert.equal(devices(a)[0].removed, true, 'still removed for the others');

  // B connects again later: its removal was before, so it syncs, and the others list it again.
  clock += 1000;
  assert.equal((await connect(b)).connected, true);
  assert.equal((await b.ops.sync(b.place)).error, null);
  assert.deepEqual(b.problems(), [], 'Needs attention clears');
  await syncScanning(b);
  await syncScanning(a);
  assert.equal(devices(a)[0].removed, false);
  a.close(); b.close();
});

test('a device open when it\'s removed stops within a few syncs; a removed device that never comes back doesn\'t hold back the cleaning up', async () => {
  const folder = new MemoryFolder();
  const [a, b, c] = [await device(0, folder), await device(1, folder), await device(2, folder)];
  for (const d of [a, b, c]) { await connect(d); await d.ops.sync(d.place); }
  for (const d of [a, b, c]) await syncScanning(d);
  clock += 1000;
  a.ops.syncRemoveDevice(deviceId(2));
  await a.ops.sync(a.place);
  // B hears of it from A's file, and C stops.
  await syncScanning(b);
  assert.equal(devices(b).find((d) => d.id === deviceId(2)).removed, true);
  assert.equal(devices(b).find((d) => d.id === deviceId(2)).removedBy, 'Device 0');
  assert.equal((await syncScanning(c)).error.code, 'removed');
  // C's file stays as it was, its horizon never moving: it no longer counts for A's.
  assert.notEqual(a.ops.syncer.libraryHorizon(), '');
  for (const x of [a, b, c]) x.close();
});

test('in a locked library a removal only counts from a device that holds the key: a device file planted without it is refused', async () => {
  const folder = new MemoryFolder();
  const [a, b] = [await device(0, folder), await device(1, folder)];
  await connect(a, PASSPHRASE);
  await a.ops.sync(a.place);
  await connect(b, PASSPHRASE);
  await b.ops.sync(b.place);
  const info = JSON.parse(new TextDecoder().decode(folder.files.get('Personal/library.json').bytes));
  const planted = 'z'.repeat(12);
  folder.files.set(`Personal/devices/${planted}.json`, { visibleAt: 0, bytes: await encodeFile({ kind: 'device', library: info.id, device: planted },
    { device: planted, name: 'Planted', lastSeen: now(), applied: {}, removes: { [deviceId(1)]: now() + 10_000 } }) });
  b.ops.syncer = null;
  assert.equal((await b.ops.sync(b.place)).error, null, 'B keeps syncing');
  assert.ok(b.ops.query('sync.status').folder);
  a.close(); b.close();
});

test('Disconnect\'s choices: clearing what came from other devices keeps only what was made here and not yet synced; deleting the folder stops the other devices', async () => {
  const folder = new MemoryFolder();
  const [a, b] = [await device(0, folder), await device(1, folder)];
  await connect(a);
  a.put('Sources', 'F', source('https://x.example/feed'));
  for (let n = 1; n <= 3; n += 1) a.put('Items', `P${n}`, item('F', n));
  await a.ops.sync(a.place);
  await connect(b);
  await b.ops.sync(b.place);
  assert.equal(b.dump().Items.length, 3);
  b.put('Categories', 'MINE', category('Made here, not synced'));
  assert.equal(b.ops.clearSynced().error.code, 'connected', 'only once disconnected');
  b.ops.syncDisconnect();
  const r = b.ops.clearSynced();
  assert.equal(r.applied, true);
  assert.equal(r.kept, 1);
  const left = b.dump();
  assert.equal(left.Items.length, 0);
  assert.equal(left.Sources.length, 0);
  assert.deepEqual(left.Categories.map((c) => c.Name), ['Made here, not synced']);
  assert.ok(b.db.selectValue("SELECT count(*) FROM Logs WHERE Code = 'sync.cleared'"), 'its Logs stay, and say so');

  // Delete Seymour's folder: library.json first, then the rest; another device then stops.
  const c = await device(2, folder);
  await connect(c);
  await c.ops.sync(c.place);
  const d = await a.ops.syncDeleteFolder(a.place);
  assert.equal(d.applied, true);
  assert.deepEqual([...folder.files.keys()].filter((p) => p.startsWith('Personal/')), [], 'nothing left of the library');
  a.ops.syncDisconnect();
  c.ops.syncer = null;
  assert.equal((await c.ops.sync(c.place)).error.code, 'gone');
  assert.equal(c.dump().Items.length, 3, 'its copy stays');
  for (const x of [a, b, c]) x.close();
});
