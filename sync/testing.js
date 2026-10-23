// Devices for the sync tests: each has its own library database, clock and change log.

import { openLibrary } from '../db/testing.js';
import { Merger } from './merge.js';
import { SPEC, columnsOf } from './spec.js';
import { Clock } from './hlc.js';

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

// Typical rows, with links as keys.
export const feed = (url, extra = {}) => ({ FeedType: 'Blog', Name: url, FeedURL: url, FeedFormat: 'RSS', Status: 'Active', ...extra });
export const post = (feedKey, n, extra = {}) => ({
  FeedID: feedKey, PostType: 'Article', Name: `Post ${n}`, PublishedAt: 1_000_000 + n, 'PostBodies.ExternalID': `item-${n}`,
  'PostBodies.Content': `<p>Words for post ${n}</p>`, FiledBy: 'Feed', ...extra,
});
export const category = (name, extra = {}) => ({ CategoryLevel: 'Category', Name: name, Position: 'a', ...extra });
export const tag = (name) => ({ Name: name, Position: 'a' });
