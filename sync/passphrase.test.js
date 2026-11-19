// A library locked with a passphrase (docs/sync.md, "Encryption"): every file in its folder
// encrypted with the library's key, which the passphrase unlocks (Argon2id, 64 MiB, 3
// passes); snapshots in numbered 1 MiB pieces; joining asks for the passphrase; changing
// it keeps every file readable. The devices sync through the same in-memory folder as
// sync/syncer.test.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryFolder, syncDevice, source, item, category } from './testing.js';
import { encodeFile, decodeFile, readHeader, encodeStream, decodeStream, lockLibrary, unlockLibrary, changePassphrase, removalProof, ARGON2, KDF, PIECE, DamagedFile, WrongPassphrase } from './codec.js';
import { render } from '../db/log-catalog.js';

const PASSPHRASE = 'correct horse battery staple';
const libraryFile = (folder) => JSON.parse(new TextDecoder().decode(folder.files.get('Personal/library.json').bytes));
/** Every file in the folder but library.json, with how it's protected. */
const protections = (folder) => [...folder.files].filter(([p]) => p.startsWith('Personal/') && !p.endsWith('library.json')).map(([p, f]) => [p, readHeader(f.bytes).header.encryption]);
const same = (...ds) => { const first = JSON.stringify(ds[0].dump()); for (const d of ds.slice(1)) assert.equal(JSON.stringify(d.dump()), first, `device ${d.n} differs`); };

async function device(n, folder, how = {}) {
  const d = await syncDevice(n);
  d.place = folder.view(how);
  return d;
}
const connect = (d, passphrase) => d.ops.syncConnect(d.place, { provider: 'Test folder', deviceName: `Device ${d.n}`, passphrase });

test('the passphrase: Argon2id at 64 MiB and 3 passes unlocks a random key; a wrong one, or another library\'s, is refused; changing it wraps the same key', async () => {
  assert.deepEqual({ ...ARGON2 }, { name: 'argon2id', memoryKiB: 65536, passes: 3, parallelism: 1 });
  assert.deepEqual({ ...KDF }, { ...ARGON2 });
  const { encryption, key } = await lockLibrary(PASSPHRASE, 'lib1');
  assert.equal(encryption.kdf.name, 'argon2id');
  assert.equal(encryption.kdf.memoryKiB, 65536);
  assert.equal(encryption.kdf.passes, 3);
  assert.equal(key.extractable, false, 'the key can be used, never read out');
  const file = await encodeFile({ kind: 'log', library: 'lib1', device: 'aaaaaaaaaaaa', first: 1, last: 1 }, [{ v: 'an item title' }], key);
  assert.ok(!new TextDecoder().decode(file).includes('an item title'));
  const again = await unlockLibrary(PASSPHRASE, 'lib1', encryption);
  assert.deepEqual((await decodeFile(file, again)).body, [{ v: 'an item title' }]);
  await assert.rejects(unlockLibrary('wrong passphrase', 'lib1', encryption), WrongPassphrase);
  await assert.rejects(unlockLibrary(PASSPHRASE, 'another library', encryption), WrongPassphrase);
  // A new passphrase: the same key, so the file still opens.
  const changed = await changePassphrase(PASSPHRASE, 'a new passphrase', 'lib1', encryption);
  assert.equal(changed.keyId, encryption.keyId);
  assert.notEqual(changed.wrappedKey, encryption.wrappedKey);
  assert.deepEqual((await decodeFile(file, await unlockLibrary('a new passphrase', 'lib1', changed))).body, [{ v: 'an item title' }]);
  await assert.rejects(unlockLibrary(PASSPHRASE, 'lib1', changed), WrongPassphrase);
  await assert.rejects(changePassphrase('wrong passphrase', 'x', 'lib1', encryption), WrongPassphrase);
});

test('a snapshot in pieces: numbered, the last marked, the header bound in; a piece altered, reordered, dropped, added or moved from another file is refused', async () => {
  const { key } = await lockLibrary(PASSPHRASE, 'lib2');
  const data = new Uint8Array(3 * PIECE + 12345); // random, so it doesn't compress away
  for (let at = 0; at < data.length; at += 65536) crypto.getRandomValues(data.subarray(at, at + 65536));
  const header = { kind: 'snapshot', library: 'lib2', device: 'aaaaaaaaaaaa', stamp: '0mvx000000000a', schema: 1 };
  const piecesOf = async (h, bytes, k) => { const out = []; for await (const p of encodeStream(h, [bytes.subarray(0, 100_000), bytes.subarray(100_000)], k)) out.push(p); return out; };
  const read = async (pieces, k = key) => { const parts = []; const { bytes } = await decodeStream(pieces); for await (const b of bytes(k)) parts.push(b); return Uint8Array.from(parts.flatMap((p) => [...p])); };
  const pieces = await piecesOf(header, data, key);
  assert.ok(pieces.length >= 5, 'the start, then a piece per MiB');
  assert.deepEqual(await read(pieces), data);
  assert.equal((await decodeStream(pieces)).header.encryption, 'aes-256-gcm-stream');
  // In any size of chunk the file arrives in.
  const whole = Uint8Array.from(pieces.flatMap((p) => [...p]));
  assert.deepEqual(await read([whole.subarray(0, 7), whole.subarray(7, 1_000_003), whole.subarray(1_000_003)]), data);

  const refused = async (list, why) => assert.rejects(read(list), DamagedFile, why);
  const altered = pieces.map((p) => p.slice());
  altered[2][100] ^= 1;
  await refused(altered, 'altered');
  await refused([pieces[0], pieces[2], pieces[1], ...pieces.slice(3)], 'reordered');
  await refused(pieces.slice(0, -1), 'the last piece dropped');
  await refused([pieces[0], pieces[1], ...pieces.slice(3)], 'a middle piece dropped');
  await refused([...pieces, pieces.at(-1)], 'one added after the last');
  const cut = pieces.map((p) => p.slice());
  cut[cut.length - 1] = cut.at(-1).subarray(0, cut.at(-1).length - 10);
  await refused(cut, 'cut short');
  const other = await piecesOf({ ...header, stamp: '0mvx000000000b' }, data, key);
  await refused([pieces[0], other[1], ...pieces.slice(2)], 'a piece moved from another snapshot');
  const relabeled = [new TextEncoder().encode(new TextDecoder().decode(pieces[0]).replace('aaaaaaaaaaaa', 'bbbbbbbbbbbb')), ...pieces.slice(1)];
  await refused(relabeled, 'its header changed');
  await assert.rejects(read(pieces, (await lockLibrary(PASSPHRASE, 'lib2')).key), DamagedFile, 'another key');
  await assert.rejects(read(pieces, null), WrongPassphrase, 'no key');
  // An unlocked library's snapshot isn't encrypted, and one isn't taken as a locked library's.
  const plain = await piecesOf(header, data, null);
  assert.deepEqual(await read(plain, null), data);
  await assert.rejects(read(plain, key), DamagedFile);
});

test('a library locked from the start: every file encrypted; joining asks for the passphrase and refuses a wrong one; a new device starts from an encrypted snapshot', async () => {
  const folder = new MemoryFolder();
  const a = await device(0, folder);
  let r = await connect(a, PASSPHRASE);
  assert.equal(r.connected, true);
  assert.equal(r.locked, true);
  const info = libraryFile(folder);
  assert.equal(info.encryption.kdf.name, 'argon2id');
  assert.ok(!JSON.stringify(info).includes(PASSPHRASE), 'library.json holds the wrapped key, never the passphrase');
  a.put('Sources', 'F', source('https://x.example/feed'));
  for (let n = 1; n <= 5; n += 1) a.put('Items', `P${n}`, item('F', n));
  await a.ops.sync(a.place);
  assert.ok(protections(folder).every(([, e]) => e === 'aes-256-gcm'), JSON.stringify(protections(folder)));
  assert.ok(![...folder.files.values()].some((f) => new TextDecoder().decode(f.bytes).includes('x.example')), 'nothing readable in the folder');

  const b = await device(1, folder);
  r = await connect(b);
  assert.equal(r.connected, false);
  assert.equal(r.error.code, 'locked', 'asks for the passphrase');
  assert.ok(JSON.parse(b.ops.query('sync.status').needsPassphrase), 'the Sync settings ask for it');
  r = await connect(b, 'not the passphrase');
  assert.equal(r.error.code, 'wrong-passphrase');
  assert.ok(b.ops.query('sync.status').needsPassphrase, 'and still ask');
  r = await connect(b, PASSPHRASE);
  assert.equal(r.connected, true);
  assert.equal(b.ops.query('sync.status').needsPassphrase, null);
  assert.equal((await b.ops.sync(b.place)).received, 6);
  b.put('Categories', 'C', category('News'));
  await b.ops.sync(b.place);
  await a.ops.sync(a.place);
  same(a, b);

  // A planted file anyone could have written: refused.
  folder.files.set(`Personal/logs/${'z'.repeat(12)}-0000000001-0000000001.seylog`, { visibleAt: 0, bytes: await encodeFile({ kind: 'log', library: info.id, device: 'z'.repeat(12), first: 1, last: 1 },
    [{ h: '0mvx00000000000zzzzzzzzzzzz', o: 'del', t: 'Sources', k: 'F' }]) });
  r = await a.ops.sync(a.place);
  assert.equal(r.stopped, 1);
  assert.equal(a.dump().Sources.length, 1, 'the planted delete did nothing');
  folder.files.delete(`Personal/logs/${'z'.repeat(12)}-0000000001-0000000001.seylog`);

  // A snapshot, encrypted in pieces, and a new device that starts from it.
  const made = await a.ops.syncer.writeSnapshot();
  assert.equal(readHeader(folder.files.get(`Personal/${made.path}`).bytes).header.encryption, 'aes-256-gcm-stream');
  assert.equal(readHeader(folder.files.get(`Personal/${made.vectorPath}`).bytes).header.encryption, 'aes-256-gcm');
  const c = await device(2, folder, { pieces: true });
  assert.equal((await connect(c, PASSPHRASE)).connected, true);
  r = await c.ops.sync(c.place);
  assert.equal(r.loaded, true);
  await c.ops.searching;
  same(a, b, c);
  for (const x of [a, b, c]) x.close();
});

test('changing the passphrase keeps every file readable and other devices syncing; the old one no longer unlocks', async () => {
  const folder = new MemoryFolder();
  const [a, b] = [await device(0, folder), await device(1, folder)];
  await connect(a, PASSPHRASE);
  await connect(b, PASSPHRASE);
  a.put('Sources', 'F', source('https://x.example/feed'));
  await a.ops.sync(a.place);
  await b.ops.sync(b.place);
  let r = await a.ops.syncChangePassphrase(a.place, 'not it', 'a new passphrase');
  assert.equal(r.error.code, 'wrong-passphrase');
  r = await a.ops.syncChangePassphrase(a.place, PASSPHRASE, 'a new passphrase');
  assert.equal(r.applied, true);
  const [changed] = a.db.selectObjects("SELECT Code, Params FROM Logs WHERE Code = 'sync.passphrase-changed'");
  assert.ok(changed);
  // B holds the same key: it syncs on without asking, and reads A's files, old and new.
  a.put('Items', 'P', item('F', 1));
  await a.ops.sync(a.place);
  r = await b.ops.sync(b.place);
  assert.equal(r.error, null);
  assert.equal(r.received, 1);
  // A new device needs the new passphrase, and reads every file, written before the change or after.
  const c = await device(2, folder);
  assert.equal((await connect(c)).error.code, 'locked');
  assert.equal((await connect(c, PASSPHRASE)).error.code, 'wrong-passphrase');
  // Choosing another place instead: the question goes.
  assert.equal(c.ops.syncDisconnect().applied, true);
  assert.equal(c.ops.query('sync.status').needsPassphrase, null);
  assert.equal((await connect(c, 'a new passphrase')).connected, true);
  assert.equal((await c.ops.sync(c.place)).received, 2);
  same(a, b, c);
  for (const x of [a, b, c]) x.close();
});

test('locking a library later: files are encrypted again in place; another device asks for the passphrase, then syncs on', async () => {
  const folder = new MemoryFolder();
  const [a, b] = [await device(0, folder), await device(1, folder)];
  await connect(a);
  await connect(b);
  a.put('Sources', 'F', source('https://x.example/feed'));
  await a.ops.sync(a.place);
  b.put('Items', 'P', item('F', 1));
  await b.ops.sync(b.place);
  await a.ops.sync(a.place);
  assert.ok(protections(folder).every(([, e]) => e === 'none'));

  let r = await a.ops.syncLock(a.place, PASSPHRASE);
  assert.equal(r.locked, true);
  assert.ok(libraryFile(folder).encryption);
  assert.equal(JSON.parse(a.ops.query('sync.status').folder).locked, true);
  a.set('Items', 'P', { ReadAt: 3 });
  r = await a.ops.sync(a.place);
  assert.equal(r.error, null);
  const mine = protections(folder).filter(([p]) => p.includes(a.id));
  assert.ok(mine.length >= 3 && mine.every(([p, e]) => e === (p.endsWith('.seysnap') ? 'aes-256-gcm-stream' : 'aes-256-gcm')), JSON.stringify(mine));
  assert.equal(folder.snapshots().length, 2, 'a fresh snapshot, encrypted');

  // B finds A's files locked: it asks for the passphrase, and its own changes wait.
  b.set('Items', 'P', { FavoritedAt: 4 });
  r = await b.ops.sync(b.place);
  assert.equal(r.error.code, 'locked');
  const [problem] = b.problems();
  assert.equal(render(problem.code, JSON.parse(problem.params)), 'This device needs the library\'s passphrase to keep syncing');
  assert.equal(JSON.parse(b.ops.query('sync.status').folder).locked, true);
  assert.equal((await b.ops.syncUnlock(b.place, 'not it')).error.code, 'wrong-passphrase');
  r = await b.ops.syncUnlock(b.place, PASSPHRASE);
  assert.equal(r.applied, true);
  r = await b.ops.sync(b.place);
  assert.equal(r.error, null);
  assert.deepEqual(b.problems(), [], 'the problem ends');
  await a.ops.sync(a.place);
  await b.ops.sync(b.place);
  same(a, b);
  assert.equal(a.dump().Items[0].FavoritedAt, 4);
  assert.ok(protections(folder).every(([, e]) => e !== 'none'), `nothing left unencrypted: ${JSON.stringify(protections(folder))}`);
  for (const x of [a, b]) x.close();
});

test('removing the passphrase: the current one asked for; library.json carries a proof made with the key; every device writes its files again without encryption and carries on; a new device joins without one', async () => {
  const folder = new MemoryFolder();
  const [a, b] = [await device(0, folder), await device(1, folder)];
  await connect(a, PASSPHRASE);
  await connect(b, PASSPHRASE);
  a.put('Sources', 'F', source('https://x.example/feed'));
  for (let n = 1; n <= 3; n += 1) a.put('Items', `P${n}`, item('F', n));
  await a.ops.sync(a.place);
  await b.ops.sync(b.place);
  b.put('Categories', 'C', category('News'));
  await b.ops.sync(b.place);
  await a.ops.sync(a.place);
  await a.ops.syncer.writeSnapshot();
  assert.ok(protections(folder).every(([, e]) => e !== 'none'));

  assert.equal((await a.ops.syncRemovePassphrase(a.place, 'not it')).error.code, 'wrong-passphrase');
  assert.ok(libraryFile(folder).encryption, 'nothing changed');
  const r = await a.ops.syncRemovePassphrase(a.place, PASSPHRASE);
  assert.equal(r.applied, true);
  const info = libraryFile(folder);
  assert.equal(info.encryption, undefined);
  assert.equal(typeof info.unlocked.sealed, 'string', 'the proof');
  assert.equal(JSON.parse(a.ops.query('sync.status').folder).locked, false);
  a.put('Items', 'P4', item('F', 4));
  assert.equal((await a.ops.sync(a.place)).error, null);

  // B checks the proof with its key, says nothing, reads A's new files and writes its own again.
  b.ops.syncer = null;
  let s = await b.ops.sync(b.place);
  assert.equal(s.error, null);
  assert.equal(s.received, 1);
  assert.equal(JSON.parse(b.ops.query('sync.status').folder).locked, false);
  assert.deepEqual(b.problems(), []);
  b.put('Items', 'P5', item('F', 5));
  await b.ops.sync(b.place);
  await a.ops.sync(a.place);
  same(a, b);
  assert.deepEqual(protections(folder).filter(([, e]) => e !== 'none'), [], 'every file written again without encryption');

  // A new device joins without a passphrase, from a snapshot or the logs.
  const c = await device(2, folder);
  assert.equal((await connect(c)).connected, true);
  assert.equal((await c.ops.sync(c.place)).error, null);
  await c.ops.searching;
  same(a, b, c);
  for (const x of [a, b, c]) x.close();
});

test('a passphrase taken away without the proof, or with an old one after it was locked again, is refused: devices holding the key keep refusing files anyone could write', async () => {
  const folder = new MemoryFolder();
  const [a, b] = [await device(0, folder), await device(1, folder)];
  await connect(a, PASSPHRASE);
  await connect(b, PASSPHRASE);
  a.put('Sources', 'F', source('https://x.example/feed'));
  await a.ops.sync(a.place);
  await b.ops.sync(b.place);
  const plant = async (info) => {
    folder.files.set('Personal/library.json', { visibleAt: 0, bytes: new TextEncoder().encode(JSON.stringify(info)) });
    folder.files.set(`Personal/logs/${'z'.repeat(12)}-0000000001-0000000001.seylog`, { visibleAt: 0, bytes: await encodeFile({ kind: 'log', library: info.id, device: 'z'.repeat(12), first: 1, last: 1 },
      [{ h: '0mvx00000000000zzzzzzzzzzzz', o: 'del', t: 'Sources', k: 'F' }]) });
  };
  const locked = libraryFile(folder);
  const { encryption, ...open } = locked;
  // No proof, then a proof sealed with some other key.
  for (const unlocked of [undefined, await removalProof((await lockLibrary('another', locked.id)).key, locked.id, encryption.keyId)]) {
    await plant({ ...open, ...(unlocked ? { unlocked } : {}) });
    b.ops.syncer = null;
    const r = await b.ops.sync(b.place);
    assert.equal(r.stopped, 1, 'the planted file is refused');
    assert.equal(b.dump().Sources.length, 1);
    assert.equal(JSON.parse(b.ops.query('sync.status').folder).locked, true);
  }
  folder.files.set('Personal/library.json', { visibleAt: 0, bytes: new TextEncoder().encode(JSON.stringify(locked)) });
  folder.files.delete(`Personal/logs/${'z'.repeat(12)}-0000000001-0000000001.seylog`);

  // Removed, then locked again with a new key: the old proof can't unlock it a second time.
  await a.ops.syncRemovePassphrase(a.place, PASSPHRASE);
  const oldProof = libraryFile(folder).unlocked;
  await a.ops.sync(a.place);
  b.ops.syncer = null;
  await b.ops.sync(b.place);
  assert.equal((await a.ops.syncLock(a.place, 'a second passphrase')).locked, true);
  await a.ops.sync(a.place);
  assert.equal((await b.ops.syncUnlock(b.place, 'a second passphrase')).locked, true);
  const relocked = libraryFile(folder);
  const { encryption: _e, unlocked: _u, ...open2 } = relocked;
  await plant({ ...open2, unlocked: oldProof });
  b.ops.syncer = null;
  const r = await b.ops.sync(b.place);
  assert.equal(r.stopped, 1);
  assert.equal(b.dump().Sources.length, 1);
  a.close(); b.close();
});
