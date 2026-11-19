// Backup and Restore (R14 step 4): the whole library as one file, made whether it has
// synced or not; what's in it read before anything changes; restored only after the whole
// file checks out, keeping what's this device's alone; the device then starts again as one
// that never synced, so a library connected afterward starts from what was restored.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryFolder, syncDevice, source, item } from './testing.js';

const strip = (dump) => JSON.stringify(dump);

test('a backup holds the whole library, sent or not, with what\'s in it said first; restoring it brings the library back, and a fresh device gets the same', async () => {
  const a = await syncDevice(0);
  a.put('Sources', 'F', source('https://x.example/feed'));
  for (let n = 1; n <= 4; n += 1) a.put('Items', `P${n}`, item('F', n, n === 2 ? { FavoritedAt: 1_700_000_000_000 } : {}));
  const before = strip(a.dump());
  const r = await a.ops.backupOut({ device: 'The computer' });
  assert.equal(r.applied, true);
  assert.deepEqual(r.counts, { sources: 1, items: 4, favorites: 1, tasks: 0, journal: 0 });
  assert.ok(r.blob.size > 0);
  assert.equal(Number(a.ops.state('lastBackup')), r.made, 'Last backup');
  const head = new TextDecoder().decode(new Uint8Array(await r.blob.slice(0, 600).arrayBuffer()));
  assert.ok(head.includes('"encryption":"none"') && !head.includes('x.example'), 'not encrypted, compressed');

  const peek = await a.ops.backupPeek(r.blob);
  assert.deepEqual(peek.backup, { made: r.made, device: 'The computer', counts: r.counts });
  assert.equal((await a.ops.backupPeek(new Blob(['not a backup at all']))).error.code, 'not-backup');

  // Changed since: restoring the backup takes the library back to it, keeping this device's Logs.
  a.put('Items', 'P9', item('F', 9));
  a.del('Items', 'P1');
  const done = await a.ops.restoreBackup(r.blob);
  assert.equal(done.applied, true, JSON.stringify(done.error));
  assert.equal(strip(a.dump()), before);
  assert.ok(a.db.selectValue("SELECT count(*) FROM Logs WHERE Code = 'backup.made'"), 'its Logs stay');
  assert.equal(a.outbox(), 0, 'nothing waiting: it starts again');
  assert.equal(a.ops.hasSynced(), false);

  // A damaged file is refused whole and nothing changes.
  const bytes = new Uint8Array(await r.blob.arrayBuffer());
  bytes[Math.floor(bytes.length / 2)] ^= 0xff;
  a.put('Items', 'P7', item('F', 7));
  const changed = strip(a.dump());
  const bad = await a.ops.restoreBackup(new Blob([bytes]));
  assert.equal(bad.applied, false);
  assert.equal(bad.error.code, 'damaged-backup');
  assert.equal(strip(a.dump()), changed);

  // A fresh device restores it and has the same library.
  const c = await syncDevice(2);
  assert.equal((await c.ops.restoreBackup(r.blob)).applied, true);
  assert.equal(strip(c.dump()), before);
  a.close(); c.close();
});

test('after a restore, connecting starts a new library from what was restored, and another device joins it; not while it syncs', async () => {
  const a = await syncDevice(0);
  a.put('Sources', 'F', source('https://x.example/feed'));
  for (let n = 1; n <= 3; n += 1) a.put('Items', `P${n}`, item('F', n));
  const { blob } = await a.ops.backupOut();
  a.put('Items', 'P4', item('F', 4));
  await a.ops.restoreBackup(blob);
  const folder = new MemoryFolder();
  a.place = folder.view();
  await a.ops.syncConnect(a.place, { provider: 'Test folder', deviceName: 'Device 0' });
  assert.equal((await a.ops.restoreBackup(blob)).error.code, 'connected', 'not while it syncs');
  assert.equal((await a.ops.sync(a.place)).error, null);
  for (let n = 0; n < 3; n += 1) assert.equal((await a.ops.sync(a.place)).loaded, false, 'it never reloads its own snapshot');
  const b = await syncDevice(1);
  b.place = folder.view();
  await b.ops.syncConnect(b.place, { provider: 'Test folder', deviceName: 'Device 1' });
  const r = await b.ops.sync(b.place);
  assert.equal(r.error, null);
  await b.ops.searching;
  assert.equal(b.dump().Items.length, 3);
  assert.equal(strip(b.dump()), strip(a.dump()));
  a.close(); b.close();
});
