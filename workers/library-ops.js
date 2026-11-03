// What the library worker can do, given an open database: named queries, changes that
// go through the merge and into the outbox, device-only writes, and the logbook. Pure
// (no worker or file plumbing), so the tests run it on an in-memory library; the worker
// (library.js) wraps it with the files and the messages.
//
// Every write takes a request id and applies once however many times it's sent
// (AppliedRequests, spike 6). Every write answers with the tables it changed, so the
// page can re-run the queries that read them.

import { Merger } from '../sync/merge.js';
import { SPEC as SPEC_, columnsOf } from '../sync/spec.js';

/** @type {Record<string, any>} */
const SPEC = SPEC_;
import { Clock, newDeviceId } from '../sync/hlc.js';
import { Logbook } from '../db/logbook.js';
import { QUERIES } from '../core/queries.js';

const DAY = 24 * 60 * 60 * 1000;

/** @typedef {{ o: 'put' | 'set' | 'del', t: string, k?: string, ks?: string[], v?: Record<string, unknown> }} LocalChange */

export class LibraryOps {
  /**
   * @param {any} db an open sqlite3 oo1 database with the schema applied
   * @param {{ now?: () => number, record?: string }} [options]
   */
  constructor(db, { now = () => Date.now(), record = 'Normal' } = {}) {
    this.db = db;
    this.now = now;
    this.merger = new Merger(db);
    // This device's id and clock live in SyncState, so stamps stay in order across restarts.
    let deviceId = this.state('deviceId');
    if (!deviceId) { deviceId = newDeviceId(); this.setState('deviceId', deviceId); }
    this.deviceId = deviceId;
    const clockState = this.state('clock');
    this.clock = new Clock(deviceId, { now, state: clockState ? JSON.parse(clockState) : null });
    this.log = new Logbook(db, { now, record });
    this.prepared = new Map();
    db.exec({ sql: 'DELETE FROM AppliedRequests WHERE At < ?', bind: [now() - DAY] });
  }

  state(/** @type {string} */ key) { return this.db.selectValue('SELECT Value FROM SyncState WHERE Key = ?', [key]) ?? null; }
  setState(/** @type {string} */ key, /** @type {unknown} */ value) { this.db.exec({ sql: 'INSERT OR REPLACE INTO SyncState (Key, Value) VALUES (?, ?)', bind: [key, value] }); }

  /** @template T @param {() => T} fn */
  tx(fn) {
    this.db.exec('BEGIN');
    try { const r = fn(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  /* ------------------------------------------------------------------ queries */

  /** Runs a named query (core/queries.js). */
  query(/** @type {string} */ name, /** @type {any} */ params = {}) {
    const q = QUERIES[name];
    if (!q) throw new Error(`No query named ${name}`);
    let stmt = this.prepared.get(name);
    if (!stmt) { stmt = this.db.prepare(q.sql); this.prepared.set(name, stmt); }
    const bind = q.bind(params);
    const rows = [];
    try {
      if (bind.length) stmt.bind(bind);
      while (stmt.step()) rows.push(stmt.get({}));
    } finally { stmt.reset(true); }
    if (q.shape === 'row') return rows[0] ?? null;
    if (q.shape === 'value') return rows[0] ? Object.values(rows[0])[0] : null;
    return rows;
  }

  /* ------------------------------------------------------------------ changes */

  /**
   * Applies changes made on this device: through the merge (so they can't differ from
   * the same changes arriving from another device) and into the outbox, in one
   * transaction with the request's record. Returns what changed.
   * @param {string} requestId
   * @param {LocalChange[]} changes
   */
  change(requestId, changes) {
    return this.tx(() => {
      this.db.exec({ sql: 'INSERT INTO AppliedRequests (RequestID, At) VALUES (?, ?) ON CONFLICT DO NOTHING', bind: [requestId, this.now()] });
      if (this.db.changes() === 0) return { applied: false, tables: [] };
      const tables = new Set();
      for (const c of changes) {
        if (!SPEC[c.t]) throw new Error(`${c.t} doesn't sync`);
        const change = { h: this.clock.tick(), o: c.o, t: c.t, ...(c.ks ? { ks: c.ks } : { k: c.k }), ...(c.v ? { v: c.v } : {}) };
        this.merger.apply(change);
        this.outbox(change);
        tables.add(c.t);
        // A change to a row's parts (ItemBodies.*) touches that table too.
        for (const col of Object.keys(c.v ?? {})) if (col.includes('.')) tables.add(col.split('.')[0]);
        if (c.t === 'Items') tables.add('TotalsFeed').add('TotalsCategory').add('TotalsType').add('TotalsTag').add('TotalsMonth');
      }
      this.setState('clock', JSON.stringify(this.clock.state()));
      return { applied: true, tables: [...tables] };
    });
  }

  // A change to an often-changing group replaces an unsent one to the same row and group
  // (SyncOutbox.Coalesce), so one playback position goes per sync.
  outbox(/** @type {any} */ change) {
    const groups = change.v ? [...new Set(Object.keys(change.v).map((col) => columnsOf(change.t).get(col)))] : [];
    const tag = change.o === 'set' && change.k && groups.length === 1 && SPEC[change.t].coalesce?.includes(groups[0]) ? `${change.t} ${change.k} ${groups[0]}` : null;
    if (tag) this.db.exec({ sql: 'DELETE FROM SyncOutbox WHERE Coalesce = ?', bind: [tag] });
    this.db.exec({ sql: 'INSERT INTO SyncOutbox (Change, Coalesce) VALUES (?, ?)', bind: [JSON.stringify(change), tag] });
  }

  /**
   * Writes columns that stay on this device (Feeds.LastFetchedAt, DeviceSettings...),
   * never through the merge. Keys name the rows; table decides the key column.
   * @param {string} requestId
   * @param {{ table: string, key: string, values: Record<string, unknown> }[]} writes
   */
  deviceWrite(requestId, writes) {
    return this.tx(() => {
      this.db.exec({ sql: 'INSERT INTO AppliedRequests (RequestID, At) VALUES (?, ?) ON CONFLICT DO NOTHING', bind: [requestId, this.now()] });
      if (this.db.changes() === 0) return { applied: false, tables: [] };
      const tables = new Set();
      for (const w of writes) {
        const keyColumn = /** @type {Record<string, string>} */ (DEVICE_KEYS)[w.table];
        if (!keyColumn) throw new Error(`${w.table} can't be written directly`);
        const cols = Object.keys(w.values);
        if (w.table === 'DeviceSettings') {
          this.db.exec({ sql: 'INSERT INTO DeviceSettings (SettingKey, SettingValue) VALUES (?, ?) ON CONFLICT (SettingKey) DO UPDATE SET SettingValue = excluded.SettingValue, UpdatedAt = ?', bind: [w.key, JSON.stringify(w.values.value), this.now()] });
        } else if (cols.length) {
          this.db.exec({ sql: `UPDATE ${w.table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE ${keyColumn} = ?`, bind: [...cols.map((c) => w.values[c]), w.key] });
        }
        tables.add(w.table);
      }
      return { applied: true, tables: [...tables] };
    });
  }

  /* ------------------------------------------------------------------ the logbook */

  logEvent(/** @type {string} */ code, /** @type {any} */ params, /** @type {any} */ extra) { this.log.event(code, params, extra); return { applied: true, tables: ['Logs'] }; }
  logProblem(/** @type {string} */ code, /** @type {any} */ params, /** @type {any} */ extra) { const id = this.log.problem(code, params, extra); return { applied: true, tables: ['Logs', 'Problems'], id }; }
  logClear(/** @type {string} */ signal, /** @type {any} */ extra) { this.log.clear(signal, extra); return { applied: true, tables: ['Logs', 'Problems'] }; }
  logRequest(/** @type {any} */ details) { this.log.request(details); return { applied: true, tables: ['Requests'] }; }
  logDismiss(/** @type {number} */ problemId) { this.log.dismiss(problemId); return { applied: true, tables: ['Logs', 'Problems'] }; }
  logPurge(/** @type {any} */ opts) { this.log.purge(opts ?? {}); return { applied: true, tables: ['Logs', 'Problems', 'Requests'] }; }
  logClose(/** @type {number} */ problemId) { this.log.close(problemId); return { applied: true, tables: ['Logs', 'Problems'] }; }

  /* ------------------------------------------------------------------ about this library */

  info() {
    return {
      deviceId: this.deviceId,
      items: this.db.selectValue('SELECT count(*) FROM Items'),
      feeds: this.db.selectValue('SELECT count(*) FROM Feeds'),
      outbox: this.db.selectValue('SELECT count(*) FROM SyncOutbox'),
      schema: this.db.selectValue('PRAGMA user_version'),
    };
  }

  close() {
    for (const s of this.prepared.values()) s.finalize();
    this.prepared.clear();
    this.merger.close();
  }
}

/** Tables with device-only columns the page may write, and the column that names a row. */
const DEVICE_KEYS = { Feeds: 'Key', Items: 'Key', DeviceSettings: 'SettingKey' };
