// The folder on this computer (sync/folder.js), run against a stand-in for the browser's
// folder handles that behaves as the File System Access API is documented, as spike 2's
// folder test did: a new file exists, empty, from the moment it's created, and its
// contents arrive in one step when the writer closes. app/app.test.js runs the same code
// against Chromium's real handles.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LocalFolder, shownName } from './folder.js';
import { syncDevice, source, item } from './testing.js';
import { render } from '../db/log-catalog.js';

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
    if (dir.full.on) throw dom('QuotaExceededError');
    const swap = `${name}.crswap`;
    const chunks = [];
    dir.files.set(swap, new Uint8Array(0));
    return {
      write: async (c) => { chunks.push(new Uint8Array(c)); dir.files.set(swap, concat(chunks)); },
      close: async () => { dir.files.delete(swap); dir.files.set(name, concat(chunks)); },
      abort: async () => { dir.files.delete(swap); },
    };
  }
}

class FakeDir {
  constructor(name, permission = { state: 'granted' }, full = { on: false }) {
    this.kind = 'directory'; this.name = name; this.files = new Map(); this.dirs = new Map(); this.permission = permission; this.full = full;
  }
  async queryPermission() { return this.permission.state; }
  async getDirectoryHandle(name, { create = false } = {}) {
    if (this.files.has(name)) throw dom('TypeMismatchError');
    if (!this.dirs.has(name)) {
      if (!create) throw dom('NotFoundError');
      this.dirs.set(name, new FakeDir(name, this.permission, this.full));
    }
    return this.dirs.get(name);
  }
  async getFileHandle(name, { create = false } = {}) {
    if (this.dirs.has(name)) throw dom('TypeMismatchError');
    if (!this.files.has(name)) {
      if (!create) throw dom('NotFoundError');
      this.files.set(name, new Uint8Array(0)); // the browser makes the file at once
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
  at(path) { return path.split('/').reduce((d, p) => d.dirs.get(p), this); }
}

test('the folder on this computer: libraries go in its Seymour folder, and what sync apps leave behind is passed over', async () => {
  const chosen = new FakeDir('iCloudDrive'); // iCloud for Windows' folder, as one example
  const place = new LocalFolder({ handle: chosen });
  assert.equal(place.where, 'iCloud Drive/Seymour');
  assert.deepEqual(await place.listLibraries(), []);
  assert.equal(chosen.dirs.size, 0, 'listing makes nothing');
  const lib = place.library('Personal');
  await lib.write('library.json', new TextEncoder().encode('{}'), { ifAbsent: true });
  await assert.rejects(lib.write('library.json', new TextEncoder().encode('{}'), { ifAbsent: true }), { name: 'Conflict' });
  await (await chosen.at('Seymour').getDirectoryHandle('Photos', { create: true })).getFileHandle('cat.jpg', { create: true });
  assert.deepEqual(await place.listLibraries(), [{ name: 'Personal' }]);

  await lib.write('logs/aaaaaaaaaaaa-0000000001-0000000001.seylog', new Uint8Array([1, 2, 3]));
  const logs = chosen.at('Seymour/Personal/logs');
  logs.files.set('.syncthing.tmp', new Uint8Array([1]));
  logs.files.set('half-written.seylog.crswap', new Uint8Array([1]));
  logs.files.set('bbbbbbbbbbbb-0000000001-0000000001.seylog', new Uint8Array(0)); // still arriving
  logs.files.set('.cccccccccccc-0000000001-0000000001.seylog.icloud', new Uint8Array([1])); // moved off the disk
  assert.deepEqual((await lib.list()).sort((a, b) => a.path.localeCompare(b.path)), [
    { path: 'logs/aaaaaaaaaaaa-0000000001-0000000001.seylog', size: 3 },
    { path: 'logs/cccccccccccc-0000000001-0000000001.seylog', size: 0, offline: true },
  ]);
  await assert.rejects(lib.read('logs/bbbbbbbbbbbb-0000000001-0000000001.seylog'), { status: 503, code: 'Empty' });
  await assert.rejects(lib.read('logs/cccccccccccc-0000000001-0000000001.seylog'), (e) => e.status === 503 && /still in iCloud/.test(e.message));
  await assert.rejects(lib.read('logs/nothing.seylog'), { status: 404 });
  await lib.remove('logs/nothing.seylog'); // already gone is fine
  assert.equal(shownName({ name: 'com~apple~CloudDocs' }), 'iCloud Drive');
  assert.equal(new LocalFolder({ handle: new FakeDir('Seymour') }).where, 'Seymour');
});

test('two devices sync through the folder on this computer; a permission the browser takes back, and a full disk, are problems until fixed', async () => {
  const permission = { state: 'granted' };
  const full = { on: false };
  const chosen = new FakeDir('Dropbox', permission, full);
  const [a, b] = [await syncDevice(0), await syncDevice(1)];
  for (const d of [a, b]) {
    d.place = new LocalFolder({ handle: chosen });
    assert.equal((await d.ops.syncConnect(d.place, { provider: 'Dropbox folder', deviceName: `Computer ${d.n}` })).connected, true);
  }
  a.put('Sources', 'F', source('https://x.example/feed'));
  a.put('Items', 'P', item('F', 1));
  assert.equal((await a.ops.sync(a.place)).sent, 2);
  assert.equal((await b.ops.sync(b.place)).received, 2);
  assert.ok(chosen.at('Seymour/Personal').files.has('library.json'));
  assert.ok(chosen.at('Seymour/Personal/devices').files.has(`${a.id}.json`));

  permission.state = 'prompt'; // after a restart, until the person allows it again
  b.set('Items', 'P', { ReadAt: 5 });
  let r = await b.ops.sync(b.place);
  assert.equal(r.error.code, 'permission');
  assert.equal(b.outbox(), 1);
  let [problem] = b.problems();
  assert.equal(render(problem.code, JSON.parse(problem.params)), 'Seymour can\'t reach your Dropbox folder any more: access has expired');
  permission.state = 'granted';
  r = await b.ops.sync(b.place);
  assert.equal(r.sent, 1);
  assert.deepEqual(b.problems(), []);

  full.on = true;
  a.set('Items', 'P', { FavoritedAt: 3 });
  r = await a.ops.sync(a.place);
  assert.equal(r.error.code, 'full');
  [problem] = a.problems();
  assert.equal(render(problem.code, JSON.parse(problem.params)), 'Your Dropbox folder is full, so changes can\'t be saved there');
  full.on = false;
  await a.ops.sync(a.place);
  await b.ops.sync(b.place);
  assert.deepEqual(a.problems(), []);
  assert.equal(JSON.stringify(a.dump()), JSON.stringify(b.dump()));
  a.close(); b.close();
});

test('before connecting, a place shows what it holds: nothing, then a named library with its devices, locked or not (R14)', async () => {
  const { peekPlace, libraryNameOf } = await import('../workers/library-ops.js');
  const chosen = new FakeDir('Dropbox', { state: 'granted' }, { on: false });
  const place = new LocalFolder({ handle: chosen });
  assert.deepEqual(await peekPlace(place), []);
  const a = await syncDevice(0);
  assert.equal((await a.ops.syncConnect(place, { provider: 'Dropbox folder', deviceName: 'Pixel', name: ' Home / Work ' })).connected, true);
  a.put('Sources', 'F', source('https://x.example/feed'));
  await a.ops.sync(place);
  const [lib] = await peekPlace(place);
  assert.equal(lib.name, 'Home Work', 'a name a folder can hold');
  assert.equal(lib.locked, false);
  assert.deepEqual(lib.devices.map((d) => d.name), ['Pixel']);
  // A second device joins the library that's there, whatever name it asks for.
  const b = await syncDevice(1);
  const r = await b.ops.syncConnect(place, { provider: 'Dropbox folder', deviceName: 'Edge on Windows', name: 'Another' });
  assert.equal(r.library, 'Home Work');
  assert.equal(libraryNameOf(''), 'Personal');
  assert.equal(libraryNameOf('..secret'), 'secret');
  assert.equal(libraryNameOf('a'.repeat(80)).length, 60);
  a.close(); b.close();
});
