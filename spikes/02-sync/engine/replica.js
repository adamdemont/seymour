// One device's copy of a library, and the rules for merging changes into it.
//
// Every synced row has a key that is the same on every device (a random id, or for
// posts a hash of the feed and the item's id). Changes come in three kinds:
//
//   put  creates a row, or re-creates it after a delete, with every field. Its values
//        for changeable fields (read, favorite, name...) are defaults: they never undo
//        a deliberate change. So a second device fetching the same post can't mark it
//        unread again.
//   set  deliberately changes some changeable fields.
//   del  deletes a row.
//
// Merging, for each row:
//   - A row exists when its newest put is newer than its newest delete.
//   - Each changeable field shows its newest set, unless that set is older than the
//     newest delete; otherwise it shows the newest put's default.
//   - Fixed fields (a post's text) come from the newest put.
//
// "Newer" compares hybrid-clock stamps (hlc.js). These rules give the same result
// whatever order changes arrive in, and applying a change twice does nothing, which is
// what lets devices sync through plain files with no server deciding the order.

import { Clock, ZERO } from './hlc.js';

// The synced tables in this spike: a cut-down version of Seymour's data.
export const TABLES = {
  categories: {
    fields: { name: 'TEXT NOT NULL', color: 'TEXT', position: 'TEXT' },
    changeable: ['name', 'color', 'position'],
  },
  feeds: {
    fields: { url: 'TEXT NOT NULL', title: 'TEXT', feed_type: 'TEXT NOT NULL', category: 'TEXT', position: 'TEXT' },
    changeable: ['title', 'category', 'position'],
  },
  posts: {
    fields: {
      feed: 'TEXT NOT NULL', title: 'TEXT', author: 'TEXT', link: 'TEXT', published_at: 'INTEGER',
      content: 'TEXT', is_read: 'INTEGER NOT NULL DEFAULT 0', is_favorite: 'INTEGER NOT NULL DEFAULT 0',
    },
    changeable: ['is_read', 'is_favorite'],
    indexes: ['CREATE INDEX IF NOT EXISTS posts_feed ON posts(feed, published_at DESC)'],
  },
  post_tags: {
    fields: { post: 'TEXT NOT NULL', tag: 'TEXT NOT NULL' },
    changeable: [],
  },
  settings: {
    fields: { value: 'TEXT' },
    changeable: ['value'],
  },
};

const PUT = ''; // clock row for a table row's newest put; its value holds the put's defaults
const DEL = '~'; // clock row for its newest delete

const SCHEMA = `
-- Stamps: one row per table row for its newest put and delete, and one per changeable
-- field that has been deliberately set. While a row doesn't exist, a set newer than its
-- delete keeps its value here, ready if the row comes back.
CREATE TABLE IF NOT EXISTS sync_clock (
  tbl TEXT NOT NULL, key TEXT NOT NULL, field TEXT NOT NULL,
  hlc TEXT NOT NULL, value ANY,
  PRIMARY KEY (tbl, key, field)
) WITHOUT ROWID;
-- This device's changes, numbered, until they're uploaded.
CREATE TABLE IF NOT EXISTS sync_outbox (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  change TEXT NOT NULL
);
-- How far this device has applied each other device's changes.
CREATE TABLE IF NOT EXISTS sync_applied (
  device TEXT PRIMARY KEY, seq INTEGER NOT NULL
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS sync_state (
  key TEXT PRIMARY KEY, value ANY
) WITHOUT ROWID;
`;

function tableSql(name, def) {
  const cols = Object.entries(def.fields).map(([c, type]) => `  ${c} ${type}`).join(',\n');
  return `CREATE TABLE IF NOT EXISTS ${name} (\n  id INTEGER PRIMARY KEY,\n  key TEXT NOT NULL UNIQUE,\n${cols}\n);\n${(def.indexes || []).join(';\n')}`;
}

export class Replica {
  constructor(db, { deviceId, now } = {}) {
    this.db = db;
    this.stmts = new Map();
    db.exec(SCHEMA);
    for (const [name, def] of Object.entries(TABLES)) db.exec(tableSql(name, def));
    const stored = this.state('device_id');
    this.deviceId = stored || deviceId;
    if (!this.deviceId) throw new Error('A new replica needs a device id');
    if (!stored) this.setState('device_id', this.deviceId);
    this.clock = new Clock(this.deviceId, { now, state: JSON.parse(this.state('clock') || 'null') });
  }

  /* ---------------------------------------------------------------- plumbing */

  stmt(sql) {
    let s = this.stmts.get(sql);
    if (!s) { s = this.db.prepare(sql); this.stmts.set(sql, s); }
    return s;
  }

  one(sql, bind) {
    const s = this.stmt(sql);
    try {
      s.bind(bind);
      return s.step() ? s.get({}) : undefined;
    } finally { s.reset(true); }
  }

  all(sql, bind) {
    const s = this.stmt(sql);
    const rows = [];
    try {
      if (bind) s.bind(bind);
      while (s.step()) rows.push(s.get({}));
    } finally { s.reset(true); }
    return rows;
  }

  run(sql, bind) {
    const s = this.stmt(sql);
    try { if (bind) s.bind(bind); s.step(); } finally { s.reset(true); }
  }

  state(key) { return this.one('SELECT value FROM sync_state WHERE key = ?', [key])?.value; }
  setState(key, value) { this.run('INSERT OR REPLACE INTO sync_state (key, value) VALUES (?, ?)', [key, value]); }

  transaction(fn) {
    this.db.exec('BEGIN');
    try { const r = fn(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  close() { for (const s of this.stmts.values()) s.finalize(); this.stmts.clear(); }

  /* ---------------------------------------------------------------- merging */

  clocks(t, k) {
    const out = { put: ZERO, del: ZERO, defaults: null, fields: new Map() };
    for (const r of this.all('SELECT field, hlc, value FROM sync_clock WHERE tbl = ? AND key = ?', [t, k])) {
      if (r.field === PUT) { out.put = r.hlc; out.defaults = r.value === null ? {} : JSON.parse(r.value); }
      else if (r.field === DEL) out.del = r.hlc;
      else out.fields.set(r.field, { hlc: r.hlc, value: r.value });
    }
    return out;
  }

  setClock(t, k, field, hlc, value = null) {
    this.run('INSERT OR REPLACE INTO sync_clock (tbl, key, field, hlc, value) VALUES (?, ?, ?, ?, ?)', [t, k, field, hlc, value]);
  }

  row(t, k) { return this.one(`SELECT * FROM ${t} WHERE key = ?`, [k]); }

  writeRow(t, k, values) {
    const cols = Object.keys(TABLES[t].fields);
    const sql = `INSERT INTO ${t} (key, ${cols.join(', ')}) VALUES (?${', ?'.repeat(cols.length)})
      ON CONFLICT (key) DO UPDATE SET ${cols.map((c) => `${c} = excluded.${c}`).join(', ')}`;
    this.run(sql, [k, ...cols.map((c) => values[c] ?? null)]);
  }

  // Applies one change (from this device or another). Safe to repeat, in any order.
  apply(change) {
    const { h, t, k, o, f } = change;
    const def = TABLES[t];
    if (!def) return; // a table from a newer Seymour: ignore
    const c = this.clocks(t, k);
    const alive = c.put > c.del;

    if (o === 'put') {
      if (h <= c.put || h <= c.del) return; // older than the row's creation or its deletion
      const values = { ...f };
      const current = alive ? this.row(t, k) : null;
      for (const [field, s] of c.fields) {
        if (!def.changeable.includes(field)) continue;
        values[field] = alive ? current[field] : s.value; // deliberate changes stay
        if (!alive) this.setClock(t, k, field, s.hlc, null); // the value now lives in the row
      }
      const defaults = {};
      for (const field of def.changeable) defaults[field] = f[field] ?? null;
      this.writeRow(t, k, values);
      this.setClock(t, k, PUT, h, JSON.stringify(defaults));
    } else if (o === 'set') {
      if (h <= c.del) return; // made before the row was deleted
      for (const [field, value] of Object.entries(f)) {
        if (!def.changeable.includes(field)) continue;
        if (h <= (c.fields.get(field)?.hlc ?? ZERO)) continue;
        if (alive) {
          this.run(`UPDATE ${t} SET ${field} = ? WHERE key = ?`, [value, k]);
          this.setClock(t, k, field, h, null);
        } else {
          this.setClock(t, k, field, h, value);
        }
      }
    } else if (o === 'del') {
      if (h <= c.del) return;
      this.setClock(t, k, DEL, h);
      // A delete wipes out every deliberate change made before it.
      const wiped = [...c.fields].filter(([, s]) => s.hlc <= h).map(([field]) => field);
      if (wiped.length) {
        this.run(`DELETE FROM sync_clock WHERE tbl = ? AND key = ? AND field NOT IN ('${PUT}', '${DEL}') AND hlc <= ?`, [t, k, h]);
      }
      if (alive && h > c.put) {
        // The row goes; changes made after the delete are kept in case it comes back.
        const current = this.row(t, k);
        for (const [field, s] of c.fields) {
          if (s.hlc > h) this.setClock(t, k, field, s.hlc, current[field]);
        }
        this.run(`DELETE FROM ${t} WHERE key = ?`, [k]);
      } else if (alive && wiped.length) {
        // A newer put keeps the row; fields whose changes were wiped go back to its defaults.
        const sets = wiped.filter((field) => def.changeable.includes(field));
        if (sets.length) {
          this.run(`UPDATE ${t} SET ${sets.map((s) => `${s} = ?`).join(', ')} WHERE key = ?`,
            [...sets.map((s) => c.defaults?.[s] ?? null), k]);
        }
      }
    }
  }

  /* ---------------------------------------------------------- local changes */

  // Records a change made on this device: applies it and queues it for upload.
  local(o, t, k, f) {
    const change = { h: this.clock.tick(), t, k, o };
    if (f) change.f = f;
    this.apply(change);
    this.run('INSERT INTO sync_outbox (change) VALUES (?)', [JSON.stringify(change)]);
    return change;
  }

  put(t, k, values) { return this.transaction(() => { const c = this.local('put', t, k, values); this.saveClock(); return c; }); }
  set(t, k, fields) { return this.transaction(() => { const c = this.local('set', t, k, fields); this.saveClock(); return c; }); }
  del(t, k) { return this.transaction(() => { const c = this.local('del', t, k); this.saveClock(); return c; }); }

  // Many changes in one transaction (marking a category read, adding fetched posts).
  batch(fn) {
    return this.transaction(() => {
      const r = fn({
        put: (t, k, v) => this.local('put', t, k, v),
        set: (t, k, v) => this.local('set', t, k, v),
        del: (t, k) => this.local('del', t, k),
      });
      this.saveClock();
      return r;
    });
  }

  saveClock() { this.setState('clock', JSON.stringify(this.clock.state())); }

  lastLocalSeq() { return this.one("SELECT seq FROM sqlite_sequence WHERE name = 'sync_outbox'")?.seq ?? 0; }
  uploadedSeq() { return Number(this.state('uploaded_seq') ?? 0); }

  // Changes not yet uploaded, oldest first, up to a limit.
  pending(limit = 1e9) {
    return this.all('SELECT seq, change FROM sync_outbox WHERE seq > ? ORDER BY seq LIMIT ?', [this.uploadedSeq(), limit])
      .map((r) => ({ seq: r.seq, change: JSON.parse(r.change) }));
  }

  markUploaded(seq) {
    this.transaction(() => {
      const before = this.uploadedSeq();
      this.setState('uploaded_seq', seq);
      this.run('DELETE FROM sync_outbox WHERE seq <= ?', [seq]);
      // This device's own changes count as applied, so pulling skips its own files...
      if (this.applied(this.deviceId) >= before) {
        this.run('INSERT OR REPLACE INTO sync_applied (device, seq) VALUES (?, ?)', [this.deviceId, seq]);
      }
    });
  }

  /* --------------------------------------------------------- remote changes */

  applied(device) { return this.one('SELECT seq FROM sync_applied WHERE device = ?', [device])?.seq ?? 0; }
  appliedAll() { return Object.fromEntries(this.all('SELECT device, seq FROM sync_applied').map((r) => [r.device, r.seq])); }

  // Applies a batch of another device's changes, numbered first..last. (Or, after
  // loading a snapshot that didn't include all of this device's own uploaded changes,
  // this device's own, read back from its files.)
  applyRemote(device, last, changes) {
    return this.transaction(() => {
      if (this.applied(device) >= last) return false;
      for (const change of changes) {
        this.clock.observe(change.h);
        this.apply(change);
      }
      this.run('INSERT OR REPLACE INTO sync_applied (device, seq) VALUES (?, ?)', [device, last]);
      this.saveClock();
      return true;
    });
  }

  /* ------------------------------------------------------------- snapshots */

  // Everything needed to start a device, as a stream of records: how far each device's
  // changes are included, then every row and every stamp. Read straight from the
  // database, so even a huge library never sits in memory whole.
  *snapshotRecords() {
    const vector = this.appliedAll();
    // All of this device's own changes are included, unless it's still reading some back
    // after loading a snapshot.
    const own = this.applied(this.deviceId);
    vector[this.deviceId] = own < this.uploadedSeq() ? own : this.lastLocalSeq();
    yield ['meta', { vector, clock: this.clock.state() }];
    for (const [t, def] of Object.entries(TABLES)) {
      const cols = Object.keys(def.fields);
      yield ['table', t, cols];
      const order = t === 'posts' ? 'published_at DESC' : 'key';
      const s = this.db.prepare(`SELECT key, ${cols.join(', ')} FROM ${t} ORDER BY ${order}`);
      try { while (s.step()) yield ['row', s.get([])]; } finally { s.finalize(); }
    }
    const s = this.db.prepare('SELECT tbl, key, field, hlc, value FROM sync_clock');
    try { while (s.step()) yield ['clock', ...s.get([])]; } finally { s.finalize(); }
  }

  // Replaces this replica's library with a snapshot: for a new device, or one that has
  // been away so long that the changes it missed have been cleaned up. Changes made here
  // and not yet uploaded are kept and applied again on top. All or nothing.
  async importSnapshot(records) {
    this.db.exec('BEGIN');
    try {
      const unsent = this.pending().map((p) => p.change);
      for (const t of Object.keys(TABLES)) this.run(`DELETE FROM ${t}`);
      this.run('DELETE FROM sync_clock');
      this.run('DELETE FROM sync_applied');
      let meta = null;
      let insert = null;
      let map = null;
      const clock = this.db.prepare('INSERT OR REPLACE INTO sync_clock (tbl, key, field, hlc, value) VALUES (?, ?, ?, ?, ?)');
      try {
        for await (const r of records) {
          if (r[0] === 'meta') meta = r[1];
          else if (r[0] === 'table') {
            insert?.finalize();
            insert = null;
            const def = TABLES[r[1]];
            if (!def) continue; // a table from a newer Seymour
            const cols = r[2].filter((c) => c in def.fields);
            map = cols.map((c) => r[2].indexOf(c) + 1);
            insert = this.db.prepare(`INSERT OR REPLACE INTO ${r[1]} (key, ${cols.join(', ')}) VALUES (?${', ?'.repeat(cols.length)})`);
          } else if (r[0] === 'row') {
            if (insert) insert.bind([r[1][0], ...map.map((i) => r[1][i])]).stepReset();
          } else if (r[0] === 'clock') {
            if (TABLES[r[1]]) clock.bind(r.slice(1)).stepReset();
          }
        }
      } finally {
        insert?.finalize();
        clock.finalize();
      }
      if (!meta) throw new Error('Snapshot has no header record');
      // Own changes from the snapshot onward are read back from this device's files.
      for (const [device, seq] of Object.entries(meta.vector)) {
        this.run('INSERT OR REPLACE INTO sync_applied (device, seq) VALUES (?, ?)', [device, seq]);
      }
      const { ms, counter } = meta.clock;
      if (ms > this.clock.ms || (ms === this.clock.ms && counter > this.clock.counter)) Object.assign(this.clock, { ms, counter });
      for (const change of unsent) this.apply(change);
      this.setState('snapshot_vector', JSON.stringify(meta.vector));
      this.saveClock();
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  /* ---------------------------------------------------------------- checks */

  // What a person would see: every row of every synced table, by key.
  dump() {
    const out = {};
    for (const [t, def] of Object.entries(TABLES)) {
      const cols = Object.keys(def.fields);
      out[t] = this.all(`SELECT key, ${cols.join(', ')} FROM ${t} ORDER BY key`);
    }
    return out;
  }
}
