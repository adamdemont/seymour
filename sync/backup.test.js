// Backup and Restore (R14 step 4): the whole library as one file, made whether it has
// synced or not; what's in it read before anything changes; restored only after the whole
// file checks out, keeping what's this device's alone; the device then starts again as one
// that never synced, so a library connected afterward starts from what was restored.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryFolder, syncDevice, source, item } from './testing.js';
import { KDF, ARGON2 } from './codec.js';

const strip = (dump) => JSON.stringify(dump);

test('a backup holds the whole library, sent or not, with what\'s in it said first; restoring it brings the library back, and a fresh device gets the same', async () => {
  const a = await syncDevice(0);
  a.put('Feeds', 'F', source('https://x.example/feed'));
  for (let n = 1; n <= 4; n += 1) a.put('Posts', `P${n}`, item('F', n, n === 2 ? { FavoritedAt: 1_700_000_000_000 } : {}));
  const before = strip(a.dump());
  const r = await a.ops.backupOut({ device: 'The computer' });
  assert.equal(r.applied, true);
  assert.deepEqual(r.counts, { sources: 1, items: 4, favorites: 1, tasks: 0, journal: 0 });
  assert.ok(r.blob.size > 0);
  assert.equal(Number(a.ops.state('lastBackup')), r.made, 'Last backup');
  const head = new TextDecoder().decode(new Uint8Array(await r.blob.slice(0, 600).arrayBuffer()));
  assert.ok(head.includes('"encryption":"none"') && !head.includes('x.example'), 'not encrypted, compressed');

  const peek = await a.ops.backupPeek(r.blob);
  assert.deepEqual(peek.backup, { made: r.made, device: 'The computer', locked: false, counts: r.counts });
  assert.equal((await a.ops.backupPeek(new Blob(['not a backup at all']))).error.code, 'not-backup');

  // Changed since: restoring the backup takes the library back to it, keeping this device's Logs.
  a.put('Posts', 'P9', item('F', 9));
  a.del('Posts', 'P1');
  const done = await a.ops.restoreBackup(r.blob);
  assert.equal(done.applied, true, JSON.stringify(done.error));
  assert.equal(strip(a.dump()), before);
  assert.ok(a.db.selectValue("SELECT count(*) FROM Logs WHERE Code = 'backup.made'"), 'its Logs stay');
  assert.equal(a.outbox(), 0, 'nothing waiting: it starts again');
  assert.equal(a.ops.hasSynced(), false);

  // A damaged file is refused whole and nothing changes.
  const bytes = new Uint8Array(await r.blob.arrayBuffer());
  bytes[Math.floor(bytes.length / 2)] ^= 0xff;
  a.put('Posts', 'P7', item('F', 7));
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
  a.put('Feeds', 'F', source('https://x.example/feed'));
  for (let n = 1; n <= 3; n += 1) a.put('Posts', `P${n}`, item('F', n));
  const { blob } = await a.ops.backupOut();
  a.put('Posts', 'P4', item('F', 4));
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
  assert.equal(b.dump().Posts.length, 3);
  assert.equal(strip(b.dump()), strip(a.dump()));
  a.close(); b.close();
});

test('restoring on a device that syncs restores every device: the cloud\'s library becomes the restored one, the others start again from it, and a removed device stays removed', async () => {
  const PASS = 'correct horse battery staple';
  const folder = new MemoryFolder();
  const make = async (n) => { const d = await syncDevice(n); d.place = folder.view(); return d; };
  const [a, b, c] = [await make(0), await make(1), await make(2)];
  const connect = (d) => d.ops.syncConnect(d.place, { provider: 'Test folder', deviceName: `Device ${d.n}`, passphrase: PASS });
  await connect(a);
  a.put('Feeds', 'F', source('https://x.example/feed'));
  for (let n = 1; n <= 3; n += 1) a.put('Posts', `P${n}`, item('F', n));
  await a.ops.sync(a.place);
  for (const d of [b, c]) { await connect(d); await d.ops.sync(d.place); }
  const { blob } = await a.ops.backupOut({ device: 'Device 0' });
  const backedUp = strip(a.dump());
  // Since the backup: an item on B, one deleted on A; C removed on A.
  b.put('Posts', 'P8', item('F', 8));
  await b.ops.sync(b.place);
  a.del('Posts', 'P1');
  a.ops.syncRemoveDevice(c.id);
  await a.ops.sync(a.place);
  await a.ops.sync(a.place);
  b.put('Posts', 'P9', item('F', 9)); // not sent: gone everywhere, as Restore says

  assert.equal((await a.ops.restoreBackup(blob)).error.code, 'connected', 'the place is needed');
  const r = await a.ops.restoreBackup(blob, a.place);
  assert.equal(r.applied, true, JSON.stringify(r.error));
  assert.equal(r.everywhere, true);
  assert.equal(strip(a.dump()), backedUp);
  const info = JSON.parse(new TextDecoder().decode(folder.files.get('Personal/library.json').bytes));
  assert.equal(info.epoch, 1);
  assert.equal(info.restored.device, 'Device 0');
  assert.ok(info.encryption, 'still locked');
  assert.deepEqual([...folder.files.keys()].filter((p) => p.startsWith('Personal/')), ['Personal/library.json'], 'the old library\'s files are gone');

  // B, before A's snapshot is up: it waits, sending nothing.
  let s = await b.ops.sync(b.place);
  assert.equal(s.error, null);
  assert.equal(b.outbox(), 0, 'what it hadn\'t sent is gone');
  assert.ok(b.db.selectValue("SELECT count(*) FROM Logs WHERE Code = 'sync.restored-elsewhere'"));
  assert.deepEqual([...folder.files.keys()].filter((p) => p.startsWith('Personal/')), ['Personal/library.json']);
  // A writes the restored library's snapshot; B starts from it.
  assert.equal((await a.ops.sync(a.place)).error, null);
  s = await b.ops.sync(b.place);
  assert.equal(s.error, null);
  assert.equal(s.loaded, true);
  await b.ops.searching;
  assert.equal(strip(b.dump()), backedUp, 'B has the restored library');
  // And they carry on from there, both ways.
  b.put('Posts', 'P20', item('F', 20));
  await b.ops.sync(b.place);
  a.put('Posts', 'P21', item('F', 21));
  await a.ops.sync(a.place);
  await b.ops.sync(b.place);
  assert.equal(strip(a.dump()), strip(b.dump()));
  assert.equal(a.dump().Posts.length, 5);
  // C was removed before the restore: it stays removed.
  c.ops.syncer = null;
  assert.equal((await c.ops.sync(c.place)).error.code, 'removed');
  for (const x of [a, b, c]) x.close();
});

test('a backup protected with its own passphrase (December 16): unreadable without it, refused with a wrong one, restored with it on a fresh device', async () => {
  Object.assign(KDF, { memoryKiB: 64, passes: 1 }); // fast for the test; real files use Argon2id at 64 MiB
  const a = await syncDevice(0);
  a.put('Feeds', 'F', source('https://secret.example/feed'));
  a.put('Posts', 'P1', item('F', 1));
  const before = strip(a.dump());
  const r = await a.ops.backupOut({ device: 'The computer', passphrase: 'correct horse battery' });
  assert.equal(r.applied, true);
  assert.equal(r.locked, true);
  const all = new Uint8Array(await r.blob.arrayBuffer());
  const head = new TextDecoder().decode(all.slice(0, 600));
  assert.ok(head.includes('"encryption":"aes-256-gcm-stream"') && head.includes('"kdf"') && head.includes('argon2id'), 'encrypted, with how its key is made');
  assert.ok(!head.includes('correct horse'), 'the passphrase is never in the file');
  assert.equal((await a.ops.backupPeek(r.blob)).backup.locked, true);
  const c = await syncDevice(2);
  const empty = strip(c.dump());
  assert.equal((await c.ops.restoreBackup(r.blob)).error.code, 'needs-passphrase');
  assert.equal((await c.ops.restoreBackup(r.blob, null, 'wrong horse battery')).error.code, 'wrong-passphrase');
  assert.equal(strip(c.dump()), empty, 'nothing changed');
  const done = await c.ops.restoreBackup(r.blob, null, 'correct horse battery');
  assert.equal(done.applied, true, JSON.stringify(done.error));
  assert.equal(strip(c.dump()), before);
  a.close(); c.close();
  Object.assign(KDF, ARGON2);
});
