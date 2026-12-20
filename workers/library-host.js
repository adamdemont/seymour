// The library worker's host (docs/architecture.md), run by the entry for the schema it opens
// (workers/library-v2.js): SQLite in the browser's private file storage,
// run by the tab in charge only (core/library.js). Opens the library, applies the schema
// and its migrations, then answers messages { id, op, args } with { id, ok, result } or
// { id, ok: false, error }. The work itself is in library-ops.js. Syncing reaches the
// cloud storage this library is signed in to, with the sign-in kept in the device's
// encrypted store (sync/cloud/), or the folder on this computer through the handle the
// page kept (sync/folder.js).
//
// Snapshots (docs/sync.md, "New devices") are made and loaded in the same storage pool as
// the library, beside it, so only this worker, which holds the files, ever touches them:
// a snapshot is checked there, and only then copied over the open library in one
// transaction (LibraryOps.replaceLibrary). The library's own file is never removed. A
// locked library's key is kept in the device's encrypted store (security/secrets.js),
// never in the library.

import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { harden } from '../db/file-check.js';
import { registerPlainText } from '../db/plain-text.js';
import { LibraryOps, peekPlace, syncError as syncErrorOf } from './library-ops.js';
import { LocalFolder, rememberedFolder } from '../sync/folder.js';
import { openSecrets } from '../security/secrets.js';

/** @type {string} */ let SCHEMA = '';
/** The library format this schema makes (its PRAGMA user_version). */
let FORMAT = 0;
/** @type {string} */ let POOL = 'seymour';
/** @type {import('./library-ops.js').SchemaProfile | undefined} */ let PROFILE;
// The library, its write-ahead log, and a snapshot going out and one coming in, with room.
const POOL_FILES = 12;

/** @type {any} */ let sqlite3 = null;
/** @type {any} */ let pool = null;
/** @type {any} */ let db = null;
/** @type {LibraryOps | null} */ let ops = null;
let libraryName = 'default';

// The pool's files can be held by a tab that is closing or frozen; a few tries, a little
// apart, cover the hand-over (spike 6). Out of the box, sqlite-wasm answers every try after
// a failed one with that first failure, so the tries never tried again; and a pool that
// fails to open deletes its own files (removeVfs()), which a tab letting go of them at
// that moment would allow. These two options make a failed try let go and change nothing,
// and the next one try afresh (checked by workers/pool.test.js).
const SAFE_RETRIES = { preserveOnInitFailure: true, forceReinitIfPreviouslyFailed: true };
/** @template T @param {(last: boolean) => Promise<T>} fn */
async function retrying(fn, tries = 8) {
  let error;
  for (let i = 0; i < tries; i += 1) {
    try { return await fn(i === tries - 1); } catch (e) { error = e; await new Promise((r) => setTimeout(r, 150 * (i + 1))); }
  }
  throw error;
}

/** The library's file, hardened, in its locking and journal modes. @param {string} library */
function openFile(library) {
  const file = new pool.OpfsSAHPoolDb(`/${library}.db`);
  harden(sqlite3, file);
  file.exec('PRAGMA locking_mode = EXCLUSIVE');
  file.selectValue('PRAGMA journal_mode = WAL');
  file.exec('PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON');
  return file;
}

/** @param {{ library?: string, record?: string }} args */
async function open({ library = 'default', record = 'Normal' } = {}) {
  const t0 = performance.now();
  libraryName = library;
  sqlite3 ??= await sqlite3InitModule();
  let attempts = 0;
  // A page going away (a reload, another address) lets go of the files a moment after the next
  // page's worker starts: the tries before the last say nothing of a file still held (verbosity 0),
  // so the console only hears of a hand-over that never came.
  pool = await retrying((last) => { attempts += 1; return sqlite3.installOpfsSAHPoolVfs({ name: POOL, initialCapacity: 8, verbosity: last ? 1 : 0, ...SAFE_RETRIES }); });
  // Room beside every file already there: the demo library (app/demo-mode.js) shares the pool
  // with the person's own, so its files and theirs never compete for the same few slots.
  await pool.reserveMinimumCapacity(Math.max(POOL_FILES, pool.getFileCount() + POOL_FILES));
  db = openFile(library);
  // A library in an older format starts afresh (format 3, December 15: Seymour's tables moved
  // onto commons, and Seymour has one tester, so there's no migration; docs/commons.md). Read
  // after the locking mode: a WAL library can't be read without it in this VFS.
  const was = Number(db.selectValue('PRAGMA user_version'));
  if (was > 0 && was < FORMAT) {
    db.close();
    for (const end of ['', '-wal', '-journal']) pool.unlink(`/${library}.db${end}`);
    db = openFile(library);
  }
  registerPlainText(db);
  // The schema is all CREATE IF NOT EXISTS, so running it brings a library of this format up
  // to date (docs/data-model.md).
  db.transaction(() => { db.exec(SCHEMA); });
  // The planner's statistics (Quality step 2): without them it can read every item for a
  // list an index answers in a moment. Brief, and only where they've gone stale.
  try { db.exec('PRAGMA analysis_limit = 1000; PRAGMA optimize = 0x10002'); } catch { /* the library still works, only slower */ }
  ops = new LibraryOps(db, { record, version: __APP_VERSION__, files: poolFiles(library), keys: KEYS, profile: PROFILE });
  return { ms: Math.round(performance.now() - t0), attempts, ...ops.info(), sqlite: sqlite3.version.libVersion };
}

/**
 * Snapshot files beside the library in its pool, named after it (LibraryFiles in
 * library-ops.js). @param {string} library
 */
function poolFiles(library) {
  const path = (/** @type {string} */ name) => `/${library}-${name}`;
  return {
    sqlite3, schema: SCHEMA, path,
    open(/** @type {string} */ name) {
      const file = new pool.OpfsSAHPoolDb(path(name));
      harden(sqlite3, file);
      registerPlainText(file);
      return file;
    },
    write: (/** @type {string} */ name, /** @type {() => Promise<Uint8Array | undefined>} */ next) => pool.importDb(path(name), next),
    remove(/** @type {string} */ name) { pool.unlink(path(name)); },
  };
}

/** Unlocked library keys, in the device's encrypted store: never in the library. @type {import('./library-ops.js').KeyStore} */
const KEYS = (() => {
  /** @type {Promise<any> | null} */ let store = null;
  const secrets = () => (store ??= openSecrets());
  return {
    get: async (id) => (await secrets()).getKey(`library:${id}`),
    set: async (id, key) => (await secrets()).setKey(`library:${id}`, key),
    remove: async (id) => (await secrets()).delete(`library:${id}`),
  };
})();

// Lets go of the files so another tab can open them; the page ends this worker after.
function close() {
  const t0 = performance.now();
  ops?.close();
  ops = null;
  db?.close();
  db = null;
  pool?.pauseVfs?.();
  return { ms: Math.round(performance.now() - t0) };
}

/**
 * Where this library syncs, or null: the cloud storage it's signed in to (its code loads
 * the first time it's needed), or the folder on this computer the page chose.
 * @returns {Promise<import('../sync/folder.js').Place | null>}
 */
async function place() {
  const cloud = await import('../sync/cloud/places.js').then((m) => m.placeFor(libraryName)).catch(() => null);
  if (cloud) return cloud;
  const handle = await rememberedFolder(libraryName).catch(() => null);
  return handle ? new LocalFolder({ handle }) : null;
}

/** @type {Record<string, (args: any) => any>} */
const OPS = {
  open,
  close,
  info: () => ops?.info(),
  query: ({ name, params }) => ops?.query(name, params),
  call: ({ name, params }) => ops?.call(name, params),
  change: ({ requestId, changes }) => ops?.change(requestId, changes),
  deviceWrite: ({ requestId, writes }) => ops?.deviceWrite(requestId, writes),
  offline: ({ requestId, writes }) => ops?.offline(requestId, writes),
  clearFetched: ({ requestId, what }) => ops?.clearFetched(requestId, what),
  eventDates: ({ requestId, writes }) => ops?.eventDates(requestId, writes),
  threadPosts: ({ requestId, writes }) => ops?.threadPosts(requestId, writes),
  workCache: ({ requestId, writes }) => ops?.workCache(requestId, writes),
  offlineCache: ({ requestId, limit }) => ops?.offlineCache(requestId, { limit }),
  logEvent: ({ code, params, extra }) => ops?.logEvent(code, params, extra),
  logProblem: ({ code, params, extra }) => ops?.logProblem(code, params, extra),
  logClear: ({ signal, extra }) => ops?.logClear(signal, extra),
  logRequest: ({ details }) => ops?.logRequest(details),
  logDismiss: ({ problemId }) => ops?.logDismiss(problemId),
  logClose: ({ problemId }) => ops?.logClose(problemId),
  logPurge: ({ opts }) => ops?.logPurge(opts),
  logClearRequests: () => ops?.logClearRequests(),
  logRecord: ({ record }) => ops?.logRecord(record),
  dump: ({ tables }) => ops?.dump(tables),
  // Sync (docs/sync.md): connect to the place the page just kept (with a passphrase, for a
  // library locked with one or one made locked), sync now, or stop; lock the library, unlock
  // it on this device, or change its passphrase. A library that doesn't sync never looks
  // for a place.
  syncConnect: async ({ provider, deviceName, passphrase }) => {
    const p = await place();
    return p ? ops?.syncConnect(p, { provider, deviceName, passphrase }) : { applied: false, tables: [], connected: false, error: { code: 'no-folder', detail: '' } };
  },
  // What the place just chosen holds, before connecting: its libraries, locked or not, and their devices.
  syncPeek: async () => {
    const p = await place();
    if (!p) return { libraries: null, error: { code: 'no-folder', detail: '' } };
    try { return { libraries: await peekPlace(p) }; } catch (e) { return { libraries: null, error: syncErrorOf(e) }; }
  },
  sync: async () => ops?.sync(ops?.syncConfig() ? await place() : null),
  syncDisconnect: () => ops?.syncDisconnect(),
  // What syncs, as switches: the kinds this device keeps to itself (sync/kinds.js).
  syncHold: ({ kinds }) => ops?.syncHold(kinds),
  syncRemoveDevice: async ({ device }) => ops?.syncRemoveDevice(device),
  syncLock: async ({ passphrase }) => ops?.syncLock(await place(), passphrase),
  syncUnlock: async ({ passphrase }) => ops?.syncUnlock(await place(), passphrase),
  syncChangePassphrase: async ({ current, next }) => ops?.syncChangePassphrase(await place(), current, next),
  syncRemovePassphrase: async ({ current }) => ops?.syncRemovePassphrase(await place(), current),
  // Disconnect's choices: delete the library from the cloud first, clear what came from
  // syncing after, or clear everything this device keeps (the page clears the rest and reloads).
  syncDeleteFolder: async () => ops?.syncDeleteFolder(await place()),
  // Calendar feeds (R15 step 6): the files written to the cloud folder, links made, or taken away.
  calendarFeeds: async ({ write, share, remove }) => ops?.calendarFeeds(ops?.syncConfig() ? await place() : null, { write, share, remove }),
  // Shared reading lists (round 9, item 5): the same, in shared/.
  sharedLists: async ({ write, share, remove }) => ops?.sharedLists(ops?.syncConfig() ? await place() : null, { write, share, remove }),
  clearSynced: () => ops?.clearSynced(),
  importRun: ({ requestId, run }) => ops?.importRun(requestId, run),
  readAntennaPod: ({ file }) => readAntennaPod(file),
  importUndo: ({ requestId, id }) => ops?.importUndo(requestId, id),
  // Backup and Restore (R14 step 4): the file goes to the page as a Blob, and comes back as one.
  backupOut: ({ device, passphrase }) => ops?.backupOut({ device, passphrase: typeof passphrase === 'string' ? passphrase.slice(0, 1024) : '' }),
  backupPeek: ({ file }) => ops?.backupPeek(file),
  // Automatic backups in the cloud (round 9, item 2): listed, made when due or asked, and one read back for Restore.
  cloudBackups: async ({ make, every, keep, device }) => ops?.cloudBackups(ops?.syncConfig() ? await place() : null, { make, every, keep, device }),
  // Files kept in Seymour (December 20): their bytes through the cloud folder, a few each sync.
  cloudFiles: async () => ops?.cloudFiles(ops?.syncConfig() ? await place() : null),
  cloudBackupRead: async ({ name }) => ops?.cloudBackupRead(ops?.syncConfig() ? await place() : null, name),
  restoreBackup: async ({ file, passphrase }) => ops?.restoreBackup(file, ops?.syncConfig() ? await place() : null, typeof passphrase === 'string' ? passphrase.slice(0, 1024) : ''),
  wipe,
};

/**
 * AntennaPod's database export, read for its listening history (R15 step 2;
 * core/history-io.js): a SQLite file from outside, so it's opened in memory, hardened
 * (db/file-check.js) and read-only, and only its own tables are read by name, which runs
 * none of its triggers or views. Null for any other file.
 * @param {Blob} file
 */
async function readAntennaPod(file) {
  if (!file || file.size > 300 * 1024 * 1024) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.subarray(0, 15)) !== 'SQLite format 3') return null;
  const { capi, wasm } = sqlite3;
  const foreign = new sqlite3.oo1.DB(':memory:');
  try {
    const p = wasm.allocFromTypedArray(bytes);
    const rc = capi.sqlite3_deserialize(foreign.pointer, 'main', p, bytes.byteLength, bytes.byteLength, capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_READONLY);
    if (rc) return null;
    harden(sqlite3, foreign);
    foreign.exec('PRAGMA query_only = 1');
    const tables = new Set(foreign.selectValues("SELECT name FROM sqlite_schema WHERE type = 'table'"));
    if (!['Feeds', 'FeedItems', 'FeedMedia'].every((t) => tables.has(t))) return null;
    return {
      feeds: foreign.selectObjects('SELECT id, title, download_url, link FROM Feeds'),
      items: foreign.selectObjects('SELECT id, feed, title, link, pubDate, read, item_identifier FROM FeedItems'),
      media: foreign.selectObjects('SELECT feeditem, download_url, position, last_played_time, playback_completion_date FROM FeedMedia'),
      queue: tables.has('Queue') ? foreign.selectObjects('SELECT feeditem FROM Queue ORDER BY id') : [],
    };
  } catch { return null; } finally { foreign.close(); }
}

/** Clear everything: the library and every file beside it in the pool go; the page reloads after. */
async function wipe() {
  ops?.close();
  ops = null;
  db?.close();
  db = null;
  await pool?.wipeFiles?.();
  return { applied: false, tables: [], wiped: true };
}

/**
 * Runs this worker for one schema: its SQL, the storage pool its files live in, and the
 * profile LibraryOps reads it by (version 2's when none is given).
 * @param {{ schema: string, pool: string, profile?: import('./library-ops.js').SchemaProfile }} options
 */
export function hostLibrary({ schema, pool: poolName, profile }) {
  SCHEMA = schema;
  FORMAT = Number(/PRAGMA user_version = (\d+)/.exec(schema)?.[1] ?? 0);
  POOL = poolName;
  PROFILE = profile;
  self.onmessage = onMessage;
}

/** @param {MessageEvent} event */
async function onMessage({ data }) {
  const { id, op, args } = data;
  const t0 = performance.now();
  try {
    if (!OPS[op]) throw new Error(`Unknown operation: ${op}`);
    if (!db && op !== 'open' && op !== 'close') throw new Error('The library is not open in this tab.');
    const result = await OPS[op](args || {});
    self.postMessage({ id, ok: true, result, ms: performance.now() - t0 });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(/** @type {any} */ (err)?.message || err), ms: performance.now() - t0 });
  }
}
