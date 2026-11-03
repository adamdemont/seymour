// The library worker (docs/architecture.md): SQLite in the browser's private file storage,
// run by the tab in charge only (core/library.js). Opens the library, applies the schema
// and its migrations, then answers messages { id, op, args } with { id, ok, result } or
// { id, ok: false, error }. The work itself is in library-ops.js. Syncing reaches the
// cloud storage this library is signed in to, with the sign-in kept in the device's
// encrypted store (sync/cloud/), or the folder on this computer through the handle the
// page kept (sync/folder.js).

import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import SCHEMA from '../db/schema.sql?raw';
import { harden } from '../db/file-check.js';
import { registerPlainText } from '../db/plain-text.js';
import { LibraryOps } from './library-ops.js';
import { LocalFolder, rememberedFolder } from '../sync/folder.js';
import '../modules/queries.js'; // the modules' named queries, beside the core's

const POOL = 'seymour';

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
/** @template T @param {() => Promise<T>} fn */
async function retrying(fn, tries = 8) {
  let error;
  for (let i = 0; i < tries; i += 1) {
    try { return await fn(); } catch (e) { error = e; await new Promise((r) => setTimeout(r, 150 * (i + 1))); }
  }
  throw error;
}

/** @param {{ library?: string, record?: string }} args */
async function open({ library = 'default', record = 'Normal' } = {}) {
  const t0 = performance.now();
  libraryName = library;
  sqlite3 ??= await sqlite3InitModule();
  let attempts = 0;
  pool = await retrying(() => { attempts += 1; return sqlite3.installOpfsSAHPoolVfs({ name: POOL, initialCapacity: 8, ...SAFE_RETRIES }); });
  db = new pool.OpfsSAHPoolDb(`/${library}.db`);
  harden(sqlite3, db);
  db.exec('PRAGMA locking_mode = EXCLUSIVE');
  db.selectValue('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON');
  registerPlainText(db);
  // The schema is all CREATE IF NOT EXISTS, so running it brings any older library up to
  // date; numbered migrations go here as they're needed (docs/data-model.md).
  db.transaction(() => { db.exec(SCHEMA); });
  ops = new LibraryOps(db, { record, version: __APP_VERSION__ });
  return { ms: Math.round(performance.now() - t0), attempts, ...ops.info(), sqlite: sqlite3.version.libVersion };
}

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
  change: ({ requestId, changes }) => ops?.change(requestId, changes),
  deviceWrite: ({ requestId, writes }) => ops?.deviceWrite(requestId, writes),
  logEvent: ({ code, params, extra }) => ops?.logEvent(code, params, extra),
  logProblem: ({ code, params, extra }) => ops?.logProblem(code, params, extra),
  logClear: ({ signal, extra }) => ops?.logClear(signal, extra),
  logRequest: ({ details }) => ops?.logRequest(details),
  logDismiss: ({ problemId }) => ops?.logDismiss(problemId),
  logClose: ({ problemId }) => ops?.logClose(problemId),
  logPurge: ({ opts }) => ops?.logPurge(opts),
  dump: ({ tables }) => ops?.dump(tables),
  // Sync (docs/sync.md): connect to the place the page just kept, sync now, or stop. A
  // library that doesn't sync never looks for a place.
  syncConnect: async ({ provider, deviceName }) => {
    const p = await place();
    return p ? ops?.syncConnect(p, { provider, deviceName }) : { applied: false, tables: [], connected: false, error: { code: 'no-folder', detail: '' } };
  },
  sync: async () => ops?.sync(ops?.syncConfig() ? await place() : null),
  syncDisconnect: () => ops?.syncDisconnect(),
};

self.onmessage = async ({ data }) => {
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
};
