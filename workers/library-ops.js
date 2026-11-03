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
    this.localTotals();
  }

  state(/** @type {string} */ key) { return this.db.selectValue('SELECT Value FROM SyncState WHERE Key = ?', [key]) ?? null; }
  setState(/** @type {string} */ key, /** @type {unknown} */ value) { this.db.exec({ sql: 'INSERT OR REPLACE INTO SyncState (Key, Value) VALUES (?, ?)', bind: [key, value] }); }

  /**
   * TotalsMonth, TotalsDay and TotalsHour count in the device's time zone (their triggers
   * use 'localtime'), and TotalsAuthor came after libraries already had items. So when the
   * library opens in another zone, or for the first time with these, they are counted
   * again, once: about 0.4 s at 100,000 items. Returns whether it counted them.
   */
  localTotals() {
    const stamp = `${LOCAL_TOTALS} ${Intl.DateTimeFormat().resolvedOptions().timeZone}`;
    if (this.state('localTotals') === stamp) return false;
    const local = "CAST(strftime('%s', PublishedAt / 1000, 'unixepoch', 'localtime') AS INTEGER)";
    this.tx(() => {
      this.db.exec(`DELETE FROM TotalsMonth; DELETE FROM TotalsDay; DELETE FROM TotalsHour; DELETE FROM TotalsAuthor;
        INSERT INTO TotalsMonth (Month, Items) SELECT strftime('%Y-%m', PublishedAt / 1000, 'unixepoch', 'localtime'), count(*) FROM Items WHERE NOT InTrash GROUP BY 1;
        INSERT INTO TotalsDay (Day, Items, Unread, Read, Favorites, Saved) SELECT ${local} / 86400, count(*), sum(IsUnread), sum(ReadAt IS NOT NULL),
          sum(FavoritedAt IS NOT NULL), sum(SavedAt IS NOT NULL) FROM Items WHERE NOT InTrash GROUP BY 1;
        INSERT INTO TotalsHour (WeekHour, Items) SELECT (${local} / 3600 + 96) % 168, count(*) FROM Items WHERE NOT InTrash GROUP BY 1;
        INSERT INTO TotalsAuthor (Author, Items) SELECT coalesce(AuthorName, '') COLLATE NOCASE, count(*) FROM Items WHERE NOT InTrash GROUP BY 1`);
      this.setState('localTotals', stamp);
    });
    return true;
  }

  /** @template T @param {() => T} fn */
  tx(fn) {
    this.db.exec('BEGIN');
    try { const r = fn(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  /* ------------------------------------------------------------------ queries */

  /**
   * Runs a named query (core/queries.js). A query's SQL can depend on its values (one
   * statement per quick view, the filter panel's chosen filters), so statements are
   * kept by their text, the most recently used 64 of them.
   *
   * The rows cross from WebAssembly to JavaScript as one JSON text that SQLite builds
   * in C, parsed once here: copying them value by value cost about 0.35 ms per column
   * for 200 rows, so a 25-column list spent most of its time crossing (8 ms instead of
   * 3.9 here at 100,000 items). A statement that can't be packed that way (a binary
   * column) is read value by value instead.
   * @returns {any}
   */
  query(/** @type {string} */ name, /** @type {any} */ params = {}) {
    const q = QUERIES[name];
    if (!q) throw new Error(`No query named ${name}`);
    const sql = typeof q.sql === 'function' ? q.sql(params) : q.sql;
    const entry = this.statement(sql);
    const bind = q.bind(params);
    const { stmt, names, packed } = entry;
    /** @type {Record<string, unknown>[]} */ let rows = [];
    let fallBack = false;
    try {
      if (bind.length) stmt.bind(bind);
      if (packed) {
        stmt.step();
        const list = JSON.parse(/** @type {string} */ (stmt.get(0)));
        rows = list.map((/** @type {unknown[]} */ values) => named(names, values));
      } else {
        /** @type {unknown[]} */ const values = [];
        while (stmt.step()) rows.push(named(names, stmt.get(values)));
      }
    } catch (e) {
      if (!packed) throw e;
      fallBack = true; // a value JSON can't hold (a binary column)
    } finally { stmt.reset(true); }
    if (fallBack) {
      stmt.finalize();
      this.prepared.set(sql, { stmt: this.db.prepare(sql), names, packed: false });
      return this.query(name, params);
    }
    if (q.shape === 'row') return rows[0] ?? null;
    if (q.shape === 'value') return rows[0] ? Object.values(rows[0])[0] : null;
    return rows;
  }

  /** The prepared statement for a query's text, packed into JSON when it can be. */
  statement(/** @type {string} */ sql) {
    let entry = this.prepared.get(sql);
    if (entry) { this.prepared.delete(sql); this.prepared.set(sql, entry); return entry; } // most recently used last
    const plain = this.db.prepare(sql);
    const names = plain.getColumnNames();
    try {
      const cols = names.map((/** @type {string} */ n) => `"${n.replace(/"/g, '""')}"`).join(', ');
      const stmt = this.db.prepare(`SELECT json_group_array(json_array(${cols})) FROM (${sql})`);
      plain.finalize();
      entry = { stmt, names, packed: true };
    } catch {
      entry = { stmt: plain, names, packed: false };
    }
    if (this.prepared.size >= 64) {
      const [oldest, old] = /** @type {[string, any]} */ (this.prepared.entries().next().value);
      old.stmt.finalize();
      this.prepared.delete(oldest);
    }
    this.prepared.set(sql, entry);
    return entry;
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
        if (c.t === 'Items') tables.add('TotalsFeed').add('TotalsCategory').add('TotalsType').add('TotalsTag').add('TotalsMonth').add('TotalsDay').add('TotalsHour').add('TotalsAuthor');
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

  /* ------------------------------------------------------------------ backups (0.2.5, 0.2.7) */

  /**
   * Every synced row of the tables asked for, with links as keys and parts folded in, so
   * the rows can be put into another library through the merge.
   * @param {string[]} tables
   */
  dump(tables) {
    /** @type {Record<string, Record<string, unknown>[]>} */ const out = {};
    for (const t of tables) {
      const spec = SPEC[t];
      if (!spec) continue;
      const cols = [...columnsOf(t).keys()].filter((c) => c !== 'present');
      const own = cols.filter((c) => !c.includes('.'));
      const parts = cols.filter((c) => c.includes('.'));
      const refs = spec.refs ?? {};
      const select = own.map((c) => (refs[c] ? `(SELECT Key FROM ${refs[c]} r WHERE r.ID = t.${c}) AS "${c}"` : `t.${c} AS "${c}"`));
      let from = `${t} t`;
      for (const [part, col] of Object.entries(spec.parts ?? {})) { from += ` LEFT JOIN ${part} p ON p.${col} = t.ID`; for (const c of parts.filter((x) => x.startsWith(`${part}.`))) select.push(`p.${c.split('.')[1]} AS "${c}"`); }
      // A link row's key is its two parents' keys (sync/spec.js, linkKey).
      const keyExpr = spec.linkKey ? spec.linkKey.map((/** @type {string} */ c) => `(SELECT Key FROM ${refs[c]} r WHERE r.ID = t.${c})`).join(" || ' ' || ") : `t.${spec.key}`;
      const rows = this.db.selectObjects(`SELECT ${keyExpr} AS Key, ${select.join(', ')} FROM ${from}`);
      out[t] = rows.map((/** @type {any} */ r) => { const v = { ...r }; delete v.Key; for (const k of Object.keys(v)) if (v[k] === null) delete v[k]; return { k: r.Key, v }; });
    }
    return out;
  }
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
    for (const e of this.prepared.values()) e.stmt.finalize();
    this.prepared.clear();
    this.merger.close();
  }
}

/** Tables with device-only columns the page may write, and the column that names a row. */
/** A row's values under its column names. */
function named(/** @type {string[]} */ names, /** @type {unknown[]} */ values) {
  /** @type {Record<string, unknown>} */ const row = {};
  for (let c = 0; c < names.length; c += 1) row[names[c]] = values[c];
  return row;
}

// Raised when a totals table is added that libraries with items must count once.
const LOCAL_TOTALS = 2;
const DEVICE_KEYS = { Feeds: 'Key', Items: 'Key', DeviceSettings: 'SettingKey' };
