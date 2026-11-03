// Devices for the sync tests: each has its own library database, clock and change log.
// makeDevice is the merge alone, exchanging changes by hand (merge.test.js, simulate.js);
// syncDevice is a whole library worker's operations (workers/library-ops.js), syncing
// through a MemoryFolder (syncer.test.js).

import { openLibrary } from '../db/testing.js';
import { Merger } from './merge.js';
import { SPEC, columnsOf } from './spec.js';
import { Clock } from './hlc.js';
import { LibraryOps } from '../workers/library-ops.js';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';
export const deviceId = (n) => ALPHABET[n % 32].repeat(12);

// db: an existing library (a device joining from a copy); clockState: where its clock starts.
export async function makeDevice(n, { now = () => Date.now(), db: given = null, clockState = null } = {}) {
  const db = given ?? await openLibrary();
  const merger = new Merger(db);
  const clock = new Clock(deviceId(n), { now, state: clockState });
  const tx = (fn) => {
    db.exec('BEGIN');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  return {
    n, db, merger, clock, log: [],
    sent: 0, // how much of the log some other device has already received
    tags: [], // per log entry: what a newer change to the same often-changing group replaces
    // A change made on this device: applied here and added to its log. A change to an
    // often-changing group (SPEC coalesce) replaces an unsent one to the same row and
    // group in place, like SyncOutbox does, instead of queuing behind it.
    change(o, t, keys, v) {
      const c = { h: clock.tick(), o, t, ...(Array.isArray(keys) ? { ks: keys } : { k: keys }), ...(v ? { v } : {}) };
      tx(() => merger.apply(c));
      const groups = v ? [...new Set(Object.keys(v).map((col) => columnsOf(t).get(col)))] : [];
      const tag = o === 'set' && !Array.isArray(keys) && groups.length === 1 && SPEC[t].coalesce?.includes(groups[0]) ? `${t} ${keys} ${groups[0]}` : null;
      const earlier = tag ? this.tags.lastIndexOf(tag) : -1;
      if (earlier >= this.sent) { this.log[earlier] = c; this.coalesced = (this.coalesced ?? 0) + 1; return c; }
      this.log.push(c);
      this.tags.push(tag);
      return c;
    },
    // A put carries every fixed column; when it's created is part of the row.
    put(t, k, v) { return this.change('put', t, k, { CreatedAt: 1_700_000_000_000, ...v }); },
    set(t, k, v) { return this.change('set', t, k, v); },
    del(t, k) { return this.change('del', t, k); },
    // Changes from other devices, in the order given.
    receive(changes) {
      tx(() => { for (const c of changes) { clock.observe(c.h); merger.apply(c); } });
    },
    dump() { return merger.dump(); },
    close() { merger.close(); db.close(); },
  };
}

/* ------------------------------------------------------------------ through a folder */

export class NetworkError extends Error { constructor(/** @type {string} */ what) { super(`the connection failed during ${what}`); this.name = 'NetworkError'; } }

const anyRandom = { chance: (/** @type {number} */ p) => Math.random() < p, int: (/** @type {number} */ n) => Math.floor(Math.random() * n) };

// A place for libraries that behaves like the real ones at their worst (spike 2's
// harness): time moves in ticks, and a new file shows in listings after a random delay of
// up to `lag` ticks, though anyone who knows its name can read it at once; any request can
// fail; and a write can work even though the device was told it failed.
export class MemoryFolder {
  constructor({ rand = anyRandom, lag = 0 } = {}) {
    this.rand = rand;
    this.lag = lag;
    this.time = 0;
    /** @type {Map<string, { bytes: Uint8Array, visibleAt: number }>} */ this.files = new Map();
    this.counts = { list: 0, read: 0, write: 0, remove: 0 };
  }

  // One device's way in. failRate: the share of requests that fail; loseAnswer: the next
  // write is saved, then reported as failed.
  view({ failRate = 0, where = 'Test folder/Seymour' } = {}) {
    const folder = this;
    const view = {
      failRate, where, loseAnswer: false,
      fail(what) { if (folder.rand.chance(view.failRate)) throw new NetworkError(what); },
      async listLibraries() {
        view.fail('listing libraries');
        return [...new Set([...folder.files.keys()].filter((p) => p.endsWith('/library.json')).map((p) => p.split('/')[0]))].sort().map((name) => ({ name }));
      },
      library(name) {
        const root = `${name}/`;
        return {
          async list() {
            view.fail('list');
            folder.counts.list += 1;
            return [...folder.files].filter(([p, f]) => p.startsWith(root) && p.slice(root.length).includes('/') && f.visibleAt <= folder.time)
              .map(([p, f]) => ({ path: p.slice(root.length), size: f.bytes.length }));
          },
          async read(path) {
            view.fail('read');
            folder.counts.read += 1;
            const f = folder.files.get(root + path);
            if (!f) throw Object.assign(new Error(`${path} not found`), { name: 'NotFound', status: 404 });
            return f.bytes.slice();
          },
          async write(path, bytes, { ifAbsent = false } = {}) {
            view.fail('write');
            if (ifAbsent && folder.files.has(root + path)) throw Object.assign(new Error(`${path} already exists`), { name: 'Conflict' });
            folder.counts.write += 1;
            const old = folder.files.get(root + path);
            const delay = folder.lag ? folder.rand.int(folder.lag + 1) : 0;
            folder.files.set(root + path, { bytes: new Uint8Array(bytes), visibleAt: old ? old.visibleAt : folder.time + delay });
            if (view.loseAnswer) { view.loseAnswer = false; throw new NetworkError('write (after saving)'); }
            view.fail('write (after saving)'); // saved, but the answer was lost
          },
          async remove(path) {
            view.fail('remove');
            folder.counts.remove += 1;
            folder.files.delete(root + path);
          },
        };
      },
    };
    return view;
  }

  /** Every log file of a library, by path. */
  logs(library = 'Personal') { return [...this.files.keys()].filter((p) => p.startsWith(`${library}/logs/`)).map((p) => p.slice(library.length + 1)).sort(); }
}

/**
 * A device with its own library and library worker operations, for syncing. It makes
 * changes as the app does (ops.change), with the same helpers as makeDevice, so
 * simulate.js's act() can drive it.
 * @param {number} n
 * @param {{ now?: () => number }} [options]
 */
export async function syncDevice(n, { now = () => Date.now() } = {}) {
  const db = await openLibrary();
  db.exec({ sql: "INSERT INTO SyncState (Key, Value) VALUES ('deviceId', ?)", bind: [deviceId(n)] });
  const ops = new LibraryOps(db, { now, version: 'test' });
  let seq = 0;
  return {
    n, db, ops, merger: ops.merger, clock: ops.clock, id: deviceId(n),
    change(o, t, keys, v) { return ops.change(`device${n}-${(seq += 1)}`, [{ o, t, ...(Array.isArray(keys) ? { ks: keys } : { k: keys }), ...(v ? { v } : {}) }]); },
    put(t, k, v) { return this.change('put', t, k, { CreatedAt: 1_700_000_000_000, ...v }); },
    set(t, k, v) { return this.change('set', t, k, v); },
    del(t, k) { return this.change('del', t, k); },
    dump() { return ops.merger.dump(); },
    outbox() { return db.selectValue('SELECT count(*) FROM SyncOutbox'); },
    problems() { return db.selectObjects("SELECT Code AS code, Subject AS subject, Params AS params, Count AS count FROM Problems WHERE ResolvedAt IS NULL AND Source = 'Sync'"); },
    close() { ops.close(); db.close(); },
  };
}

// Typical rows, with links as keys.
export const feed = (url, extra = {}) => ({ FeedType: 'Blogs', Name: url, FeedURL: url, FeedFormat: 'RSS', Status: 'Active', ...extra });
export const item = (feedKey, n, extra = {}) => ({
  FeedID: feedKey, Name: `Item ${n}`, PublishedAt: 1_000_000 + n, 'ItemBodies.ExternalID': `item-${n}`,
  'ItemBodies.Content': `<p>Words for item ${n}</p>`, FiledBy: 'Feed', ...extra,
});
export const category = (name, extra = {}) => ({ CategoryLevel: 'Category', Name: name, Position: 'a', ...extra });
export const tag = (name) => ({ Name: name, Position: 'a' });
