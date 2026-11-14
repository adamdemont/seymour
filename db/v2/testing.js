// Opens an in-memory library with schema version 2, the way the app will (hardened, foreign
// keys on, plain_text() registered), and devices that merge changes with version 2's sync
// rules, for the tests in this folder.

import { Merger } from '../../sync/merge.js';
import { columnsOf } from '../../sync/spec.js';
import { Clock } from '../../sync/hlc.js';
import { SPEC } from './sync-spec.js';

export { SCHEMA, openLibrary } from '../testing.js';
import { openLibrary } from '../testing.js';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';

/** A device exchanging changes by hand, as sync/testing.js's makeDevice, on schema version 2. */
export async function makeDevice(/** @type {number} */ n) {
  const db = await openLibrary();
  const merger = new Merger(db, SPEC);
  const clock = new Clock(ALPHABET[n % 32].repeat(12), { now: () => Date.now() });
  const tx = (/** @type {() => any} */ fn) => {
    db.exec('BEGIN');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  /** @type {any} */
  const device = {
    n, db, merger,
    change(/** @type {string} */ o, /** @type {string} */ t, /** @type {string} */ k, /** @type {any} */ v) {
      const c = { h: clock.tick(), o, t, k, ...(v ? { v } : {}) };
      tx(() => merger.apply(c));
      return c;
    },
    put(/** @type {string} */ t, /** @type {string} */ k, /** @type {any} */ v) { return device.change('put', t, k, { CreatedAt: 1_700_000_000_000, ...v }); },
    set(/** @type {string} */ t, /** @type {string} */ k, /** @type {any} */ v) { return device.change('set', t, k, v); },
    del(/** @type {string} */ t, /** @type {string} */ k) { return device.change('del', t, k); },
    // Changes made on this device (db/v2/store.js), each stamped now; returns them stamped, to send.
    make(/** @type {any[]} */ changes) {
      return changes.map((c) => {
        const stamped = { ...c, h: clock.tick() };
        tx(() => merger.apply(stamped));
        return stamped;
      });
    },
    receive(/** @type {any[]} */ changes) { tx(() => { for (const c of changes) { clock.observe(c.h); merger.apply(c); } }); },
    dump() { return merger.dump(); },
  };
  return device;
}

export { columnsOf };

/** Where a test device makes and loads snapshots (sync/testing.js). */
export async function memoryFiles() {
  const { memoryFiles: files } = await import('../../sync/testing.js');
  return files();
}

/**
 * A whole version 2 device: its library worker operations (workers/library-ops.js) on
 * schema version 2, syncing through a folder like any other, snapshots included.
 * @param {number} n
 * @param {{ now?: () => number }} [options]
 */
export async function syncDevice(n, { now = () => Date.now() } = {}) {
  const { LibraryOps } = await import('../../workers/library-ops.js');
  const { V2 } = await import('./profile.js');
  const db = await openLibrary();
  db.exec({ sql: "INSERT INTO SyncState (Key, Value) VALUES ('deviceId', ?)", bind: [ALPHABET[n % 32].repeat(12)] });
  const ops = new LibraryOps(db, { now, version: 'test', files: await memoryFiles(), profile: V2 });
  let seq = 0;
  return {
    n, db, ops,
    /** Changes from db/v2/store.js, as the page sends them. */
    change(/** @type {any[]} */ changes) { return ops.change(`device${n}-${(seq += 1)}`, changes); },
    dump() { return ops.merger.dump(); },
    close() { ops.close(); db.close(); },
  };
}
