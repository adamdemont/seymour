// Opens an in-memory library with schema version 2, the way the app will (hardened, foreign
// keys on, plain_text() registered), and devices that merge changes with version 2's sync
// rules, for the tests in this folder.

import { readFileSync } from 'node:fs';
import { sqlite } from '../testing.js';
import { harden } from '../file-check.js';
import { registerPlainText } from '../plain-text.js';
import { Merger } from '../../sync/merge.js';
import { columnsOf } from '../../sync/spec.js';
import { Clock } from '../../sync/hlc.js';
import { SPEC } from './sync-spec.js';

export const SCHEMA = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

export async function openLibrary() {
  const sqlite3 = await sqlite();
  const db = new sqlite3.oo1.DB(':memory:');
  harden(sqlite3, db);
  db.exec('PRAGMA foreign_keys = ON');
  registerPlainText(db);
  db.exec(SCHEMA);
  return db;
}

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

/** Where a version 2 test device makes and loads snapshots: sync/testing.js's, on this schema. */
export async function memoryFiles() {
  const { memoryFiles: v1Files } = await import('../../sync/testing.js');
  return { ...(await v1Files()), schema: SCHEMA };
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
