// Files kept in Seymour (December 20): their bytes go through the library's cloud folder,
// encrypted with the library's key when it has a passphrase, named by the row's random key,
// and checked against the row's checksum before another device keeps them
// (workers/library-ops.js cloudFiles).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { MemoryFolder, syncDevice } from './testing.js';
import { readHeader } from './codec.js';

const PASSPHRASE = 'correct horse battery staple';
let clock = 1_800_000_000_000;
const now = () => clock;

/** The browser's Cache Storage, as much of it as cloudFiles uses, one per device. */
class FakeCaches {
  constructor() { /** @type {Map<string, Map<string, Response>>} */ this.stores = new Map(); }
  async open(/** @type {string} */ name) {
    const m = this.stores.get(name) ?? new Map();
    this.stores.set(name, m);
    const at = (/** @type {string | Request} */ k) => (typeof k === 'string' ? k : new URL(k.url).pathname);
    return {
      match: async (/** @type {string | Request} */ k) => m.get(at(k))?.clone(),
      put: async (/** @type {string | Request} */ k, /** @type {Response} */ r) => { m.set(at(k), r); },
      delete: async (/** @type {string | Request} */ k) => m.delete(at(k)),
      keys: async () => [...m.keys()].map((k) => new Request(`https://seymourfeeds.com${k}`)),
    };
  }
}

async function device(/** @type {number} */ n, /** @type {MemoryFolder} */ folder) {
  const d = /** @type {any} */ (await syncDevice(n, { now }));
  d.place = folder.view();
  d.caches = new FakeCaches();
  return d;
}
const on = async (/** @type {any} */ d, /** @type {() => Promise<any>} */ run) => {
  /** @type {any} */ (globalThis).caches = d.caches;
  try { return await run(); } finally { delete (/** @type {any} */ (globalThis)).caches; }
};

test('a file kept on one device reaches another through the cloud, encrypted, named by its row and checked against its checksum', async () => {
  const folder = new MemoryFolder();
  const [a, b] = [await device(0, folder), await device(1, folder)];
  await a.ops.syncConnect(a.place, { provider: 'Test folder', deviceName: 'Device 0', passphrase: PASSPHRASE });
  const text = 'Sample lease, page 1. Rent is due on the first of the month.';
  const bytes = new TextEncoder().encode(text);
  const sum = createHash('sha256').update(bytes).digest('hex');
  a.put('Attachments', 'rowKey1', { FileName: 'Sample lease.txt', MediaType: 'text/plain', SizeBytes: bytes.length, Checksum: sum });
  await (await a.caches.open('seymour-files')).put(`/files/${sum}`, new Response(bytes));
  clock += 1000;
  assert.ok(!(await a.ops.sync(a.place)).error);

  const up = await on(a, () => a.ops.cloudFiles(a.place));
  assert.deepEqual([up.sent, up.got, up.left], [1, 0, 0]);
  const files = (await a.place.library('Personal').list(['files'])).map((/** @type {any} */ f) => f.path).filter((/** @type {string} */ p) => p.startsWith('files/'));
  assert.deepEqual(files, ['files/rowKey1.seyfile']);
  const stored = await a.place.library('Personal').read('files/rowKey1.seyfile');
  const { header } = readHeader(stored);
  assert.equal(header.encryption, 'aes-256-gcm-stream', 'encrypted with the library key');
  assert.deepEqual(Object.keys(header).filter((k) => /sum|type|name/i.test(k)), [], 'nothing about the file in the clear');
  assert.ok(!Buffer.from(stored).toString('latin1').includes(sum), 'not even its checksum');
  // Nothing to send the second time.
  assert.equal((await on(a, () => a.ops.cloudFiles(a.place))).sent, 0);

  // The other device joins, gets the row, then the file.
  await b.ops.syncConnect(b.place, { provider: 'Test folder', deviceName: 'Device 1', passphrase: PASSPHRASE });
  clock += 1000;
  await b.ops.sync(b.place);
  const down = await on(b, () => b.ops.cloudFiles(b.place));
  assert.deepEqual([down.sent, down.got], [0, 1]);
  const kept = await (await b.caches.open('seymour-files')).match(`/files/${sum}`);
  assert.equal(await kept?.text(), text);
  a.close(); b.close();
});

test('a file whose bytes don\'t match its row\'s checksum is left alone, and a library with no kept files asks the cloud nothing', async () => {
  const folder = new MemoryFolder();
  const [a, b] = [await device(2, folder), await device(3, folder)];
  await a.ops.syncConnect(a.place, { provider: 'Test folder', deviceName: 'Device 2' });
  assert.deepEqual(await on(a, () => a.ops.cloudFiles(a.place)), { applied: false, tables: [], sent: 0, got: 0, left: 0 });
  const bytes = new TextEncoder().encode('the real file');
  const sum = createHash('sha256').update(bytes).digest('hex');
  a.put('Attachments', 'rowKey2', { FileName: 'real.txt', MediaType: 'text/plain', Checksum: sum });
  // This device holds other bytes under that checksum (a damaged copy): what goes up won't match.
  await (await a.caches.open('seymour-files')).put(`/files/${sum}`, new Response(new TextEncoder().encode('something else')));
  clock += 1000;
  await a.ops.sync(a.place);
  assert.equal((await on(a, () => a.ops.cloudFiles(a.place))).sent, 1);
  await b.ops.syncConnect(b.place, { provider: 'Test folder', deviceName: 'Device 3' });
  clock += 1000;
  await b.ops.sync(b.place);
  assert.equal((await on(b, () => b.ops.cloudFiles(b.place))).got, 0);
  assert.equal(await (await b.caches.open('seymour-files')).match(`/files/${sum}`), undefined);
  a.close(); b.close();
});

test('setting a passphrase later locks files already in the cloud, and removing it unlocks them', async () => {
  const folder = new MemoryFolder();
  const a = await device(4, folder);
  await a.ops.syncConnect(a.place, { provider: 'Test folder', deviceName: 'Device 4' });
  const bytes = new TextEncoder().encode('a receipt');
  const sum = createHash('sha256').update(bytes).digest('hex');
  a.put('Attachments', 'rowKey3', { FileName: 'receipt.txt', MediaType: 'text/plain', Checksum: sum });
  await (await a.caches.open('seymour-files')).put(`/files/${sum}`, new Response(bytes));
  clock += 1000;
  await a.ops.sync(a.place);
  await on(a, () => a.ops.cloudFiles(a.place));
  const lib = a.place.library('Personal');
  const enc = async () => readHeader(await lib.read('files/rowKey3.seyfile')).header.encryption;
  assert.equal(await enc(), 'none');
  assert.ok(!(await a.ops.syncLock(a.place, PASSPHRASE)).error);
  assert.equal(await enc(), 'aes-256-gcm-stream');
  assert.ok(!(await a.ops.syncRemovePassphrase(a.place, PASSPHRASE)).error);
  assert.equal(await enc(), 'none');
  a.close();
});

test('once a file\'s row is deleted for good, its cloud copy goes, and so do its bytes on each device a day later', async () => {
  const folder = new MemoryFolder();
  const [a, b] = [await device(5, folder), await device(6, folder)];
  await a.ops.syncConnect(a.place, { provider: 'Test folder', deviceName: 'Device 5' });
  const bytes = new TextEncoder().encode('an old pay stub');
  const sum = createHash('sha256').update(bytes).digest('hex');
  a.put('Attachments', 'rowKey4', { FileName: 'stub.txt', MediaType: 'text/plain', Checksum: sum });
  await (await a.caches.open('seymour-files')).put(`/files/${sum}`, new Response(bytes, { headers: { 'x-kept-at': String(clock) } }));
  clock += 1000;
  await a.ops.sync(a.place);
  await on(a, () => a.ops.cloudFiles(a.place));
  await b.ops.syncConnect(b.place, { provider: 'Test folder', deviceName: 'Device 6' });
  clock += 1000;
  await b.ops.sync(b.place);
  assert.equal((await on(b, () => b.ops.cloudFiles(b.place))).got, 1);
  const cloud = async () => (await a.place.library('Personal').list(['files'])).map((/** @type {any} */ f) => f.path).filter((/** @type {string} */ p) => p.startsWith('files/'));

  // A Trash row keeps its file; deleting it for good (emptying the Trash) lets it go.
  a.del('Attachments', 'rowKey4');
  clock += 1000;
  await a.ops.sync(a.place);
  const gone = await on(a, () => a.ops.cloudFiles(a.place));
  assert.equal(gone.removed, 1);
  assert.deepEqual(await cloud(), []);
  assert.ok(await (await a.caches.open('seymour-files')).match(`/files/${sum}`), 'kept a day, in case its row is being saved');
  clock += 2 * 86_400_000;
  await on(a, () => a.ops.cloudFiles(a.place));
  assert.equal(await (await a.caches.open('seymour-files')).match(`/files/${sum}`), undefined);
  // The other device learns of the delete by syncing, and lets its copy go too.
  await b.ops.sync(b.place);
  await on(b, () => b.ops.cloudFiles(b.place));
  assert.equal(await (await b.caches.open('seymour-files')).match(`/files/${sum}`), undefined);
  a.close(); b.close();
});
