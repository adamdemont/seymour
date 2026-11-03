// Spike 2's worker: the library database, the sync engine and the cloud connection.
// The page sends commands; everything slow happens here so the screen never stalls.

import sqlite3InitModule from '../01-database/vendor/index.mjs';
import './vendor/argon2.umd.min.js';
import { useArgon2, WrongPassphrase, ARGON2_DEFAULTS, createEncryption } from './engine/codec.js';
import { Replica } from './engine/replica.js';
import { Syncer } from './engine/syncer.js';
import { newDeviceId } from './engine/hlc.js';
import { readLibrary, createLibrary, unlockLibrary } from './engine/library.js';
import { tokensFor, kvGet, kvSet } from './cloud/auth.js';
import { DropboxCloud } from './cloud/dropbox.js';
import { GoogleCloud } from './cloud/google.js';
import { OneDriveCloud } from './cloud/onedrive.js';
import { LocalCloud } from './cloud/local.js';
import { FolderCloud } from './cloud/folder.js';

useArgon2(globalThis.hashwasm.argon2id);

const CLOUDS = { dropbox: DropboxCloud, google: GoogleCloud, microsoft: OneDriveCloud, local: LocalCloud };
const NO_SIGN_IN = ['local', 'folder']; // nothing to sign in to: the folder's handle is kept instead
const DB_FILE = '/seymour-spike2.db';
// ?device=N (testing only) gives this tab its own database and settings, so two tabs can
// act as two devices.
const DEVICE = new URL(self.location.href).searchParams.get('device') || '';
const K = (key) => (DEVICE ? `device${DEVICE}:${key}` : key);

let sqlite3 = null;
let pool = null;
let replica = null;
let provider = null; // { id, cloud }
let syncer = null;
let library = null; // { info, key }
let deviceName = 'This device';
const net = { requests: 0, ms: 0 };
const syncLog = [];

const post = (type, data = {}) => self.postMessage({ type, ...data });
const log = (text) => post('log', { text });

// Only one tab at a time can hold the database's files. Waits for this tab's turn (telling
// the page if another tab has it), then keeps the turn until this tab closes.
function takeTurn(name, onWait) {
  return new Promise((resolve) => {
    let got = false;
    const timer = setTimeout(() => { if (!got) onWait(); }, 300);
    navigator.locks.request(name, () => {
      got = true;
      clearTimeout(timer);
      resolve();
      return new Promise(() => {}); // held for the life of this worker
    });
  });
}

// A tab that was just closed or reloaded can take a moment to let go of the files.
async function retrying(fn) {
  for (let attempt = 0; ; attempt += 1) {
    try { return await fn(); } catch (e) {
      if (attempt >= 10 || !/Access Handle/i.test(String(e?.message))) throw e;
      await new Promise((r) => setTimeout(r, 300));
    }
  }
}

async function openDb() {
  sqlite3 ??= await sqlite3InitModule();
  if (!pool) {
    const name = `seymour-spike2${DEVICE ? `-${DEVICE}` : ''}`;
    await takeTurn(name, () => post('busy'));
    pool = await retrying(() => sqlite3.installOpfsSAHPoolVfs({ name, initialCapacity: 6, preserveOnInitFailure: true, forceReinitIfPreviouslyFailed: true }));
  }
  const db = new pool.OpfsSAHPoolDb(DB_FILE);
  db.exec('PRAGMA locking_mode = EXCLUSIVE; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
  return db;
}

async function connectProvider() {
  const id = await kvGet(K('provider'));
  if (!id || (!NO_SIGN_IN.includes(id) && !(await kvGet(`tokens:${id}`)))) { provider = null; return null; }
  if (id === 'folder') {
    const folder = await kvGet(K('folder'));
    if (!folder?.handle) { provider = null; return null; }
    provider = { id, cloud: new FolderCloud({ handle: folder.handle, stats: net }) };
    return provider;
  }
  provider = { id, cloud: new CLOUDS[id]({ tokens: tokensFor(id), stats: net }) };
  return provider;
}

// The library this device is part of, if any, and its key (kept on this device as a key
// that can't be read back out, so the passphrase isn't needed again).
async function restore() {
  replica ??= new Replica(await openDb(), { deviceId: newDeviceId() });
  deviceName = (await kvGet(K('device-name'))) || deviceName;
  await connectProvider();
  const saved = await kvGet(K('library'));
  if (!saved || !provider || saved.provider !== provider.id) { library = null; syncer = null; return; }
  library = { info: saved.info, key: (await kvGet(K('library-key'))) || null };
  makeSyncer();
}

function makeSyncer() {
  syncer = new Syncer({
    replica, cloud: provider.cloud.library(library.info.name), libraryId: library.info.id, key: library.key,
    deviceName, log,
  });
}

async function status() {
  let account = null;
  if (provider) {
    try { account = await provider.cloud.account(); } catch (e) { account = { error: e.message, signedOut: e.name === 'SignedOut', needsPermission: e.name === 'NeedsPermission', status: e.status }; }
  }
  return {
    provider: provider ? { id: provider.id, label: provider.cloud.label, where: provider.cloud.where } : null,
    account,
    library: library ? { name: library.info.name, id: library.info.id, locked: Boolean(library.info.encryption), created: library.info.created } : null,
    deviceId: replica?.deviceId,
    deviceName,
    waiting: replica ? replica.pending().length : 0,
  };
}

/* ------------------------------------------------------------- the library */

async function joinOrCreate({ name, passphrase, create, googleParent }) {
  if (provider.id === 'google' && googleParent) await provider.cloud.root({ parentId: googleParent });
  const cloud = provider.cloud.library(name);
  const t0 = performance.now();
  let info;
  let key;
  if (create) {
    ({ info, key } = await createLibrary(cloud, { name, passphrase }));
  } else {
    info = await readLibrary(cloud);
    if (info.encryption && !passphrase) throw new Error(`${name} is encrypted. Enter its passphrase, then tap Join.`);
    try { key = await unlockLibrary(info, passphrase); } catch (e) {
      if (e instanceof WrongPassphrase) throw new Error('That passphrase does not unlock this library.');
      throw e;
    }
  }
  const unlockMs = performance.now() - t0;
  // Starting fresh: this device's database becomes a copy of the library.
  replica.close();
  replica.db.close();
  await pool.wipeFiles();
  replica = new Replica(await openDb(), { deviceId: newDeviceId() });
  library = { info, key };
  await kvSet(K('library'), { provider: provider.id, info });
  await kvSet(K('library-key'), key || undefined);
  makeSyncer();
  const t1 = performance.now();
  await syncer.writeDeviceInfo();
  const arrived = create ? 0 : await syncer.bootstrap();
  await syncer.writeDeviceInfo();
  return { unlockMs, joinMs: performance.now() - t1, arrived };
}

async function leave() {
  replica.close();
  replica.db.close();
  await pool.wipeFiles();
  replica = new Replica(await openDb(), { deviceId: newDeviceId() });
  library = null;
  syncer = null;
  await kvSet(K('library'), undefined);
  await kvSet(K('library-key'), undefined);
}

/* --------------------------------------------------------- test changes */

const pad = (n) => String(n).padStart(2, '0');
const clock = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };

function ensureBasics(b) {
  if (!replica.row('categories', 'test-category')) b.put('categories', 'test-category', { name: 'Test category', color: '#267937', position: 'a' });
  if (!replica.row('feeds', 'test-feed')) b.put('feeds', 'test-feed', { url: 'https://example.com/feed.xml', title: 'Test feed', feed_type: 'blog', category: 'test-category', position: 'a' });
  if (!replica.row('settings', 'theme')) b.put('settings', 'theme', { value: 'Midnight' });
}

function act(what) {
  const name = deviceName;
  return replica.batch((b) => {
    ensureBasics(b);
    if (what === 'add') {
      const now = Date.now();
      for (let i = 0; i < 5; i += 1) {
        const key = `test-feed-${now}-${i}`;
        b.put('posts', key, { feed: 'test-feed', title: `Item ${i + 1} fetched on ${name} at ${clock()}`, author: name, link: `https://example.com/${key}`, published_at: now + i, content: '<p>Test item</p>', is_read: 0, is_favorite: 0 });
      }
      return 'Added 5 items.';
    }
    if (what === 'read') {
      const rows = replica.all('SELECT key FROM posts WHERE is_read = 0 ORDER BY published_at LIMIT 3');
      for (const r of rows) b.set('posts', r.key, { is_read: 1 });
      return `Marked ${rows.length} items read.`;
    }
    if (what === 'unread') {
      const rows = replica.all('SELECT key FROM posts WHERE is_read = 1 ORDER BY published_at DESC LIMIT 3');
      for (const r of rows) b.set('posts', r.key, { is_read: 0 });
      return `Marked ${rows.length} items unread.`;
    }
    if (what === 'favorite') {
      const r = replica.all('SELECT key, is_favorite FROM posts ORDER BY published_at DESC LIMIT 1')[0];
      if (r) b.set('posts', r.key, { is_favorite: r.is_favorite ? 0 : 1 });
      return r ? 'Changed the newest item\'s favorite.' : 'No items yet.';
    }
    if (what === 'rename') {
      b.set('categories', 'test-category', { name: `Renamed on ${name} at ${clock()}` });
      return 'Renamed the category.';
    }
    if (what === 'theme') {
      const now = replica.row('settings', 'theme')?.value;
      b.set('settings', 'theme', { value: now === 'Midnight' ? 'Daylight' : 'Midnight' });
      return 'Switched the theme setting.';
    }
    if (what === 'delete') {
      const r = replica.all('SELECT key FROM posts ORDER BY published_at DESC LIMIT 1')[0];
      if (r) b.del('posts', r.key);
      return r ? 'Deleted the newest item.' : 'No items yet.';
    }
    return 'Nothing to do.';
  });
}

function view() {
  const one = (sql) => replica.all(sql)[0];
  return {
    category: replica.row('categories', 'test-category')?.name ?? '—',
    theme: replica.row('settings', 'theme')?.value ?? '—',
    posts: one('SELECT count(*) AS n, sum(is_read = 0) AS unread, sum(is_favorite) AS favorites FROM posts'),
    newest: replica.all('SELECT key, title, is_read, is_favorite FROM posts ORDER BY published_at DESC LIMIT 12'),
    waiting: replica.pending().length,
  };
}

/* ------------------------------------------------------------------ sync */

let syncing = null;
let syncCount = 0;
async function syncNow(reason) {
  if (!syncer) return null;
  if (syncing) return syncing;
  syncing = (async () => {
    const before = { ...net };
    const t0 = performance.now();
    const result = { reason, at: new Date().toISOString() };
    try {
      const { sent, arrived } = await syncer.sync();
      Object.assign(result, { sent, arrived });
      syncCount += 1;
      if (syncCount % 5 === 1) await syncer.writeDeviceInfo();
      if (syncCount % 20 === 0) result.tidied = (await syncer.compact()) + (await syncer.collectGarbage());
      if (syncCount % 10 === 0) await syncer.helpStuckDevices();
    } catch (e) {
      result.error = e.message;
      result.signedOut = e.name === 'SignedOut';
      result.needsPermission = e.name === 'NeedsPermission';
    }
    result.ms = Math.round(performance.now() - t0);
    result.requests = net.requests - before.requests;
    syncLog.push(result);
    if (syncLog.length > 50) syncLog.shift();
    return result;
  })();
  try { return await syncing; } finally { syncing = null; }
}

async function devices() {
  if (!syncer) return [];
  return (await syncer.readDevicesInfo()).map((d) => ({ id: d.device, name: d.name, lastSeen: d.lastSeen, stuck: d.stuck, self: d.device === replica.deviceId }));
}

/* ---------------------------------------------------------- big library */

// Builds a library of `total` posts here, uploads it, and writes a snapshot, timing each
// step: the same made-up posts as spike 1.
async function bigTest(total) {
  const times = {};
  const t = async (name, fn) => { const t0 = performance.now(); const v = await fn(); times[name] = Math.round(performance.now() - t0); return v; };
  // Spike 1's made-up vocabulary, so sizes compare with its results.
  const syllables = ['ka', 'lo', 'mi', 'ter', 'van', 'su', 'ra', 'pel', 'no', 'dis', 'qua', 'ber', 'ton', 'li', 'ex', 'mar', 'go', 'fen', 'ru', 'sa', 'tic', 'pro', 'den', 'al', 'ves', 'cor', 'um', 'zi', 'hal', 'ost'];
  const vocab = new Set();
  while (vocab.size < 4000) {
    let w = '';
    for (let i = 0, n = 1 + Math.floor(Math.random() * 3); i < n; i += 1) w += syllables[Math.floor(Math.random() * syllables.length)];
    vocab.add(w);
  }
  const words = [...vocab];
  const sentence = (n) => Array.from({ length: n }, () => { const r = Math.random(); return words[Math.floor(r * r * words.length)]; }).join(' ');
  const stamp = Date.now();
  // In batches of 5,000, as a real import would, so syncing isn't held up for long.
  await t('record', async () => {
    for (let start = 0; start < total; start += 5000) {
      replica.batch((b) => {
        ensureBasics(b);
        for (let i = start; i < Math.min(total, start + 5000); i += 1) {
          b.put('posts', `big-${stamp}-${i}`, { feed: 'test-feed', title: sentence(6 + Math.floor(Math.random() * 6)), author: `Author ${1 + Math.floor(Math.random() * 400)}`, link: `https://example.com/big/${i}`, published_at: stamp - (total - i) * 60_000, content: `<p>${sentence(80 + Math.floor(Math.random() * 140))}</p>`, is_read: 0, is_favorite: 0 });
        }
      });
      post('progress', { text: `Recorded ${Math.min(total, start + 5000).toLocaleString()} of ${total.toLocaleString()} items…` });
      await new Promise((r) => setTimeout(r, 0)); // let other messages through
    }
  });
  post('progress', { text: 'Uploading the changes…' });
  const before = { ...net, bytes: syncer.stats.bytesWritten };
  await t('upload', () => syncer.push());
  const uploaded = syncer.stats.bytesWritten - before.bytes;
  post('progress', { text: 'Writing a snapshot…' });
  const snap = await t('snapshot', () => syncer.writeSnapshot());
  return { total, times, uploadedBytes: uploaded, snapshotBytes: snap.bytes, requests: net.requests - before.requests };
}

// Throws away this device's copy and rebuilds it from the newest snapshot, timing it.
async function restart() {
  const info = library.info;
  const key = library.key;
  replica.close();
  replica.db.close();
  await pool.wipeFiles();
  replica = new Replica(await openDb(), { deviceId: newDeviceId() });
  library = { info, key };
  makeSyncer();
  const t0 = performance.now();
  await syncer.writeDeviceInfo();
  const arrived = await syncer.bootstrap();
  const ms = Math.round(performance.now() - t0);
  await syncer.writeDeviceInfo();
  return { ms, arrived, posts: replica.all('SELECT count(*) AS n FROM posts')[0].n };
}

async function kdfTest() {
  const out = {};
  let t0 = performance.now();
  await createEncryption('a test passphrase', 'kdf-test', ARGON2_DEFAULTS);
  out.argon2idMs = Math.round(performance.now() - t0);
  t0 = performance.now();
  await createEncryption('a test passphrase', 'kdf-test', { name: 'pbkdf2-sha256', iterations: 600_000 });
  out.pbkdf2Ms = Math.round(performance.now() - t0);
  return out;
}

/* ---------------------------------------------------------------- inbox */

const handlers = {
  async init() { await restore(); return status(); },
  status,
  async listLibraries() { await connectProvider(); return provider.cloud.listLibraries(); },
  async join(data) { await connectProvider(); return joinOrCreate(data); },
  leave,
  async setName({ name }) {
    deviceName = name.trim().slice(0, 40) || 'This device';
    await kvSet(K('device-name'), deviceName);
    if (syncer) { syncer.deviceName = deviceName; await syncer.writeDeviceInfo(); }
    return status();
  },
  async act({ what }) { return { message: act(what), view: view() }; },
  view,
  async sync({ reason }) { return syncNow(reason); },
  devices,
  syncLog: () => syncLog,
  async bigTest({ total }) { return bigTest(total); },
  restart,
  kdfTest,
  async disconnect() { await leave(); await kvSet(K('provider'), undefined); await kvSet(K('folder'), undefined); provider = null; return status(); },
  async useLocal() { await kvSet(K('provider'), 'local'); await connectProvider(); return status(); },
  // The page passes the folder the person chose; its handle is kept for next time.
  async useFolder({ handle }) { await kvSet(K('folder'), { handle }); await kvSet(K('provider'), 'folder'); await connectProvider(); return status(); },
  // For the page to ask again for permission, which needs a tap there.
  async folderHandle() { return (await kvGet(K('folder')))?.handle ?? null; },
};

self.onmessage = async ({ data }) => {
  const { id, command, args } = data;
  try {
    const result = await handlers[command](args || {});
    self.postMessage({ id, ok: true, result });
  } catch (e) {
    self.postMessage({ id, ok: false, error: e.message, name: e.name });
  }
};
