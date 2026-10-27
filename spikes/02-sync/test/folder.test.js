// The folder adapter (a folder your own sync app keeps up to date), run against a stand-in for
// the browser's folder handles that behaves as the File System Access API is documented:
// a new file exists, empty, from the moment it's created, and its contents arrive in one
// step when the writer closes. folder.browser.test.js runs the same adapter against
// Chromium's real implementation.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, random } from './harness.js';
import { Replica } from '../engine/replica.js';
import { Syncer } from '../engine/syncer.js';
import { createLibrary, readLibrary } from '../engine/library.js';
import { FolderCloud, shownName } from '../cloud/folder.js';

const dom = (name) => Object.assign(new Error(name), { name });
const concat = (chunks) => {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
};

class FakeFileHandle {
  constructor(dir, name) { this.kind = 'file'; this.dir = dir; this.name = name; }
  async getFile() {
    const bytes = this.dir.files.get(this.name);
    if (!bytes) throw dom('NotFoundError');
    return { size: bytes.length, arrayBuffer: async () => bytes.slice().buffer };
  }
  async createWritable() {
    const { dir, name } = this;
    const swap = `${name}.crswap`;
    const chunks = [];
    dir.files.set(swap, new Uint8Array(0));
    return {
      write: async (c) => { chunks.push(new Uint8Array(c)); dir.files.set(swap, concat(chunks)); },
      close: async () => { dir.files.delete(swap); dir.files.set(name, concat(chunks)); dir.writes += 1; },
      abort: async () => { dir.files.delete(swap); },
    };
  }
}

class FakeDir {
  constructor(name, permission = { state: 'granted' }) { this.kind = 'directory'; this.name = name; this.files = new Map(); this.dirs = new Map(); this.permission = permission; this.writes = 0; }
  async queryPermission() { return this.permission.state; }
  async getDirectoryHandle(name, { create = false } = {}) {
    if (this.files.has(name)) throw dom('TypeMismatchError');
    if (!this.dirs.has(name)) {
      if (!create) throw dom('NotFoundError');
      this.dirs.set(name, new FakeDir(name, this.permission));
    }
    return this.dirs.get(name);
  }
  async getFileHandle(name, { create = false } = {}) {
    if (this.dirs.has(name)) throw dom('TypeMismatchError');
    if (!this.files.has(name)) {
      if (!create) throw dom('NotFoundError');
      this.files.set(name, new Uint8Array(0)); // the browser creates the file at once
    }
    return new FakeFileHandle(this, name);
  }
  async removeEntry(name) {
    if (!this.files.delete(name) && !this.dirs.delete(name)) throw dom('NotFoundError');
  }
  async* entries() {
    for (const [n, d] of this.dirs) yield [n, d];
    for (const n of [...this.files.keys()]) yield [n, new FakeFileHandle(this, n)];
  }
  // Test helper: the folder at a path.
  at(path) { return path.split('/').reduce((d, p) => d.dirs.get(p), this); }
}

test('folder adapter: libraries, two devices syncing, and what sync apps leave behind', async (t) => {
  const icloud = new FakeDir('iCloudDrive'); // iCloud for Windows' folder, as one example
  const provider = new FolderCloud({ handle: icloud });
  assert.equal(provider.label, 'A folder on this computer');
  assert.equal(provider.where, 'iCloud Drive/Seymour');
  assert.deepEqual(await provider.account(), { name: 'iCloud Drive', email: '' });
  assert.deepEqual(await provider.listLibraries(), []);
  assert.equal(icloud.dirs.size, 0, 'listing creates nothing');

  const cloud = provider.library('Personal');
  const { info, key } = await createLibrary(cloud, { name: 'Personal', passphrase: 'correct horse battery', kdf: { name: 'pbkdf2-sha256', iterations: 1000 } });
  await assert.rejects(createLibrary(cloud, { name: 'Personal' }), { name: 'LibraryExists' });
  assert.ok(icloud.at('Seymour/Personal').files.has('library.json'));
  // A folder that isn't a library, and a stray file, are passed over.
  await (await icloud.at('Seymour').getDirectoryHandle('Photos', { create: true })).getFileHandle('cat.jpg', { create: true });
  await icloud.at('Seymour').getFileHandle('.DS_Store', { create: true });
  assert.deepEqual((await provider.listLibraries()).map((l) => l.name), ['Personal']);
  assert.equal((await readLibrary(cloud)).id, info.id);

  const time = { now: 1_800_000_000_000 };
  const device = async (id) => new Syncer({ replica: new Replica(await openDb(), { deviceId: id, now: () => time.now }), cloud: provider.library('Personal'), libraryId: info.id, key });
  const a = await device('aaaaaaaaaaaa');
  const b = await device('bbbbbbbbbbbb');
  const rand = random(11);
  a.replica.batch(({ put }) => {
    for (let i = 0; i < 6000; i += 1) put('posts', `p${i}`, { feed: 'f', title: `Item ${i}`, author: 'A', link: `https://x/${i}`, published_at: i, content: rand.id(60), is_read: 0, is_favorite: 0 });
  });
  await a.sync();
  await a.writeDeviceInfo();
  const snap = await a.writeSnapshot();
  await b.bootstrap();
  await b.writeDeviceInfo();
  b.replica.set('posts', 'p5', { is_read: 1 });
  await b.sync(); await a.sync();
  assert.equal(a.replica.row('posts', 'p5').is_read, 1);
  assert.deepEqual(b.replica.dump(), a.replica.dump());
  assert.equal((await a.readDevicesInfo()).length, 2);

  // What sync apps and the browser leave in the folders is never listed: hidden files,
  // the browser's temporary copies, empty files still arriving, and conflict copies
  // (listed, but the sync engine's names don't match them).
  const logs = icloud.at('Seymour/Personal/logs');
  logs.files.set('.syncthing.tmp', new Uint8Array([1]));
  logs.files.set('half-written.seylog.crswap', new Uint8Array([1]));
  logs.files.set('aaaaaaaaaaaa-0000000099-0000000099.seylog', new Uint8Array(0));
  const files = await cloud.list();
  assert.ok(files.every((f) => !f.path.includes('.crswap') && !f.path.includes('/.') && f.size > 0));
  assert.ok(files.some((f) => f.path.startsWith('logs/')) && files.some((f) => f.path.startsWith('snapshots/')) && files.some((f) => f.path.startsWith('devices/')));
  await assert.rejects(cloud.read('logs/aaaaaaaaaaaa-0000000099-0000000099.seylog'), { status: 503 });
  logs.files.delete('aaaaaaaaaaaa-0000000099-0000000099.seylog');
  await a.sync();
  assert.deepEqual(b.replica.dump(), a.replica.dump());

  // In iCloud Drive on an older Mac, a file moved off the disk shows as on its way, not missing.
  const devices = icloud.at('Seymour/Personal/devices');
  const moved = 'bbbbbbbbbbbb.json';
  devices.files.set(`.${moved}.icloud`, new Uint8Array([1]));
  const bytes = devices.files.get(moved);
  devices.files.delete(moved);
  assert.ok((await cloud.list()).some((f) => f.path === `devices/${moved}` && f.offline));
  assert.equal(await cloud.exists(`devices/${moved}`), true);
  await assert.rejects(cloud.read(`devices/${moved}`), (e) => e.status === 503 && /still in iCloud/.test(e.message));
  devices.files.delete(`.${moved}.icloud`);
  devices.files.set(moved, bytes);

  // Missing and removed files.
  await cloud.remove('logs/does-not-exist.seylog');
  await assert.rejects(cloud.read('logs/does-not-exist.seylog'), { status: 404 });
  assert.equal(await cloud.exists('logs/does-not-exist.seylog'), false);

  // Large files are written piece by piece in one go.
  const before = icloud.at('Seymour/Personal/snapshots').writes;
  await cloud.writePieces('snapshots/test.bin', [new Uint8Array([1, 2]), new Uint8Array([3])], 3);
  assert.deepEqual([...await cloud.read('snapshots/test.bin')], [1, 2, 3]);
  assert.equal(icloud.at('Seymour/Personal/snapshots').writes, before + 1);
  t.diagnostic(`${files.length} files, snapshot ${snap.bytes.toLocaleString()} bytes`);
});

test('folder adapter: permission, and a folder already called Seymour', async () => {
  const permission = { state: 'granted' };
  const chosen = new FakeDir('Seymour', permission);
  const provider = new FolderCloud({ handle: chosen });
  assert.equal(provider.label, 'A folder on this computer');
  assert.equal(provider.where, 'Seymour');
  await createLibrary(provider.library('Work'), { name: 'Work' });
  assert.ok(chosen.dirs.has('Work'), 'no Seymour folder inside Seymour');

  // After a reload the browser can ask again; until then nothing is read or written.
  permission.state = 'prompt';
  await assert.rejects(provider.account(), { name: 'NeedsPermission' });
  await assert.rejects(provider.listLibraries(), { name: 'NeedsPermission' });
  await assert.rejects(provider.library('Work').read('library.json'), { name: 'NeedsPermission' });
  permission.state = 'granted';
  assert.deepEqual((await provider.listLibraries()).map((l) => l.name), ['Work']);

  assert.equal(shownName({ name: 'com~apple~CloudDocs' }), 'iCloud Drive');
  assert.equal(shownName({ name: 'Dropbox' }), 'Dropbox');
});
