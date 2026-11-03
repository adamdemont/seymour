// What the library worker can do, given an open database: named queries, changes that
// go through the merge and into the outbox, device-only writes, the logbook, and syncing
// with a folder (sync/syncer.js). Pure (no worker or file plumbing), so the tests run it on
// an in-memory library and folder; the worker (library.js) wraps it with the files, the
// folder on this computer and the messages.
//
// Every write takes a request id and applies once however many times it's sent
// (AppliedRequests, spike 6). Every write answers with the tables it changed, so the
// page can re-run the queries that read them.

import { Merger } from '../sync/merge.js';
import { SPEC as SPEC_, columnsOf, linksTo } from '../sync/spec.js';

/** @type {Record<string, any>} */
const SPEC = SPEC_;
import { Clock, newDeviceId } from '../sync/hlc.js';
import { Logbook } from '../db/logbook.js';
import { QUERIES } from '../core/queries.js';
import { DamagedFile, NewerVersion } from '../sync/codec.js';
import { Syncer, newProgress, openLibraryFolder, LibraryRefused } from '../sync/syncer.js';

const DAY = 24 * 60 * 60 * 1000;
// The library a folder holds when this device makes one (docs/flows.md, "Connecting cloud
// storage"); choosing among several comes with that flow.
const FIRST_LIBRARY = 'Personal';
// A change's stamp (sync/hlc.js): 9 characters of time, 5 of counter, the device's 12.
const STAMP = /^[0-9a-z]{14}[a-z2-7]{12}$/;
const TOTALS = ['TotalsFeed', 'TotalsCategory', 'TotalsType', 'TotalsTag', 'TotalsMonth', 'TotalsDay', 'TotalsHour', 'TotalsAuthor'];

/**
 * The tables a change to this table can touch on arrival: its own and its parts, rows
 * that link to it (a feed's items, which go with it), and the totals over items.
 * @type {Map<string, string[]>}
 */
const TOUCHES = new Map(Object.keys(SPEC).map((t) => {
  const out = new Set([t, ...Object.keys(SPEC[t].parts ?? {})]);
  for (const l of linksTo(t)) { out.add(l.table); for (const p of Object.keys(SPEC[l.table].parts ?? {})) out.add(p); }
  if (out.has('Items') || out.has('ItemTags')) for (const x of TOTALS) out.add(x);
  return [t, [...out]];
}));

/** Raised when the library closes during a sync: the sync stops and says nothing. */
class Closed extends Error { constructor() { super('The library closed.'); this.name = 'Closed'; } }

/** @typedef {{ o: 'put' | 'set' | 'del', t: string, k?: string, ks?: string[], v?: Record<string, unknown> }} LocalChange */

export class LibraryOps {
  /**
   * @param {any} db an open sqlite3 oo1 database with the schema applied
   * @param {{ now?: () => number, record?: string, version?: string }} [options] version: Seymour's, for this device's file in the sync folder
   */
  constructor(db, { now = () => Date.now(), record = 'Normal', version = '' } = {}) {
    this.db = db;
    this.now = now;
    this.version = version;
    this.closed = false;
    /** @type {Syncer | null} */ this.syncer = null;
    /** @type {Promise<any> | null} */ this.syncing = null;
    /** @type {Promise<any> | null} */ this.syncQueued = null;
    this.merger = new Merger(db);
    // This device's id and clock live in SyncState, so stamps stay in order across restarts.
    let deviceId = this.state('deviceId');
    if (!deviceId) { deviceId = newDeviceId(); this.setState('deviceId', deviceId); }
    this.deviceId = deviceId;
    const clockState = this.state('clock');
    this.clock = new Clock(deviceId, { now, state: clockState ? JSON.parse(clockState) : null });
    /** @type {any} */ this.log = new Logbook(db, { now, record }); // db/logbook.js isn't typed yet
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
      const tables = new Set(['SyncOutbox']);
      for (const c of changes) {
        if (!SPEC[c.t]) throw new Error(`${c.t} doesn't sync`);
        const change = { h: this.clock.tick(), o: c.o, t: c.t, ...(c.ks ? { ks: c.ks } : { k: c.k }), ...(c.v ? { v: c.v } : {}) };
        // The same check other devices make (applyLog), so this version never sends a
        // change it would refuse itself.
        checkChange(change);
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

  /* ------------------------------------------------------------------ sync (docs/sync.md) */

  // What the syncer needs from the library (sync/syncer.js, Replica). This device's
  // changes are numbered by their outbox Seq. SyncState keeps how far it has sent them
  // (sentSeq); SyncApplied how far it has applied each device's log, its own included.

  /** Stops a sync in flight once the library has closed. */
  ensureOpen() { if (this.closed) throw new Closed(); }

  sentSeq() { this.ensureOpen(); return Number(this.state('sentSeq') ?? 0); }

  /**
   * The next waiting changes, numbered from just after the last one sent. A put queued
   * before changes were checked here could carry a column the merge passed over; it goes
   * without it, so no device refuses what this one applied.
   * @param {number} limit
   */
  outboxBatch(limit) {
    const sent = this.sentSeq();
    const rows = /** @type {{ Seq: number, Change: string }[]} */ (this.db.selectObjects('SELECT Seq, Change FROM SyncOutbox WHERE Seq > ? ORDER BY Seq LIMIT ?', [sent, limit]));
    if (!rows.length) return null;
    const known = (/** @type {any} */ c) => {
      if (c.o !== 'put' || !c.v || !SPEC[c.t]) return c;
      const columns = columnsOf(c.t);
      return Object.keys(c.v).every((k) => columns.has(k)) ? c : { ...c, v: Object.fromEntries(Object.entries(c.v).filter(([k]) => columns.has(k))) };
    };
    return { first: sent + 1, last: rows[rows.length - 1].Seq, changes: rows.map((r) => known(JSON.parse(r.Change))) };
  }

  /** Changes up to `last` are in the folder: their outbox rows go. @param {number} last */
  markSent(last) {
    this.ensureOpen();
    this.tx(() => {
      const sent = Math.max(last, this.sentSeq());
      this.db.exec({ sql: 'DELETE FROM SyncOutbox WHERE Seq <= ?', bind: [sent] });
      this.setState('sentSeq', sent);
      this.db.exec({ sql: 'INSERT OR REPLACE INTO SyncApplied (DeviceID, Seq) VALUES (?, ?)', bind: [this.deviceId, sent] });
    });
  }

  /** @param {string} device */
  applied(device) { this.ensureOpen(); return Number(this.db.selectValue('SELECT Seq FROM SyncApplied WHERE DeviceID = ?', [device]) ?? 0); }

  appliedAll() {
    this.ensureOpen();
    return Object.fromEntries(this.db.selectObjects('SELECT DeviceID, Seq FROM SyncApplied').map((/** @type {any} */ r) => [r.DeviceID, r.Seq]));
  }

  /**
   * One log file from another device, numbered up to `last`, whole or not at all. Every
   * change is checked before any applies, so a change from a newer version refuses the
   * file (NewerVersion); one that won't apply undoes the file (DamagedFile).
   * @param {string} device
   * @param {number} last
   * @param {unknown[]} changes
   */
  applyLog(device, last, changes) {
    this.ensureOpen();
    return this.tx(() => {
      if (this.applied(device) >= last) return { applied: false, tables: /** @type {string[]} */ ([]) };
      for (const c of changes) checkChange(c);
      const tables = new Set(['SyncClock']);
      for (const c of /** @type {any[]} */ (changes)) {
        this.clock.observe(c.h);
        try { this.merger.apply(c); } catch (e) {
          throw new DamagedFile(`a change to ${c.t} ${c.k ?? ''} couldn't be applied: ${/** @type {any} */ (e)?.message ?? e}`);
        }
        for (const t of /** @type {string[]} */ (TOUCHES.get(c.t))) tables.add(t);
      }
      this.db.exec({ sql: 'INSERT OR REPLACE INTO SyncApplied (DeviceID, Seq) VALUES (?, ?)', bind: [device, last] });
      this.setState('clock', JSON.stringify(this.clock.state()));
      return { applied: true, tables: [...tables] };
    });
  }

  /**
   * Where this device syncs, or null: the library's folder, its id, and how to name it.
   * @returns {{ library: string, libraryId: string, provider: string, where: string, deviceName: string, connectedAt: number } | null}
   */
  syncConfig() { return parse(this.state('syncFolder')); }

  /** Whether this device has sent or applied anything in the library it syncs. */
  hasSynced() {
    return this.sentSeq() > 0 || Number(this.db.selectValue('SELECT count(*) FROM SyncApplied WHERE DeviceID <> ?', [this.deviceId])) > 0;
  }

  /**
   * Connects to the library in a place (a folder on this computer), making one if there's
   * none: Personal if it's there, otherwise the first. A device that has synced with one
   * library can't switch to another yet: its changes already sent there would never reach
   * the new one (that needs snapshots, docs/sync.md "For Phase 3").
   * @param {import('../sync/folder.js').Place} place
   * @param {{ provider: string, deviceName?: string }} how provider: how the Logs name it ("Dropbox folder")
   */
  async syncConnect(place, { provider, deviceName = 'This device' }) {
    try {
      const libraries = await place.listLibraries();
      const name = libraries.some((l) => l.name === FIRST_LIBRARY) ? FIRST_LIBRARY : libraries[0]?.name ?? FIRST_LIBRARY;
      const info = await openLibraryFolder(place.library(name), { name, now: this.now });
      this.ensureOpen();
      const before = this.state('syncLibrary');
      if (before && before !== info.id && this.hasSynced()) throw new LibraryRefused('other-library', 'this device already syncs another library');
      const config = { library: name, libraryId: info.id, provider, where: `${place.where}/${name}`, deviceName, connectedAt: this.now() };
      this.tx(() => {
        this.setState('syncLibrary', info.id);
        this.setState('syncFolder', JSON.stringify(config));
        this.db.exec("DELETE FROM SyncState WHERE Key = 'syncError'");
        this.log.event('sync.connected', { provider, library: name });
      });
      this.syncer = null;
      return { applied: true, tables: ['SyncState', 'Logs'], connected: true, library: name };
    } catch (e) {
      if (this.closed) return { applied: false, tables: [], connected: false };
      return { applied: false, tables: [], connected: false, error: syncError(e) };
    }
  }

  /** Stops syncing; this device keeps its library, the folder keeps its files. */
  syncDisconnect() {
    const config = this.syncConfig();
    if (!config) return { applied: false, tables: [] };
    this.tx(() => {
      this.db.exec("DELETE FROM SyncState WHERE Key IN ('syncFolder', 'syncedAt', 'syncError')");
      for (const id of this.db.selectValues("SELECT ID FROM Problems WHERE ResolvedAt IS NULL AND Source = 'Sync'")) this.log.close(id);
      this.log.event('sync.disconnected', { provider: config.provider, kept: 'kept' });
    });
    this.syncer = null;
    return { applied: true, tables: ['SyncState', 'Logs', 'Problems'] };
  }

  /**
   * Syncs with the library's folder: send first, then receive (sync/syncer.js). One sync
   * at a time: a call while one runs waits for it, then runs once more for every caller
   * that waited, so a change made during a sync goes out right after it.
   * @param {import('../sync/folder.js').Place | null} place
   * @returns {Promise<any>}
   */
  sync(place) {
    if (this.syncing) {
      this.syncQueued ??= this.syncing.then(() => { this.syncQueued = null; return /** @type {Promise<any>} */ (this.sync(place)); });
      return this.syncQueued;
    }
    this.syncing = this.syncOnce(place).finally(() => { this.syncing = null; });
    return this.syncing;
  }

  /** @param {import('../sync/folder.js').Place | null} place */
  async syncOnce(place) {
    const config = this.closed ? null : this.syncConfig();
    if (!config) return { applied: false, tables: [], connected: false };
    if (!place) {
      // Connected, but this browser no longer has the folder (its site data was cleared):
      // the Sync settings ask for it again.
      const error = { code: 'no-folder', detail: '' };
      if (parse(this.state('syncError'))?.code === error.code) return { applied: false, tables: [], connected: true, error };
      this.setState('syncError', JSON.stringify({ ...error, at: this.now() }));
      return { applied: true, tables: ['SyncState'], connected: true, error };
    }
    const folder = place.library(config.library);
    if (this.syncer?.libraryId !== config.libraryId) this.syncer = new Syncer({ replica: this, folder, libraryId: config.libraryId, now: this.now });
    const syncer = this.syncer;
    syncer.folder = folder;
    syncer.device = { name: config.deviceName, version: this.version, schema: Number(this.db.selectValue('PRAGMA user_version')) };
    const started = this.now();
    const progress = newProgress();
    /** @type {unknown} */ let failure = null;
    try { await syncer.sync(progress); } catch (e) { failure = e; }
    if (this.closed) return { applied: false, tables: [] };
    /** @type {Map<string, string>} */ const names = new Map();
    for (const s of progress.stopped) if (!names.has(s.device)) names.set(s.device, await syncer.deviceName(s.device));
    if (this.closed) return { applied: false, tables: [] };
    const tables = new Set([...progress.tables, 'SyncState']);
    if (progress.sent) tables.add('SyncOutbox');
    const error = failure ? syncError(failure) : null;
    const { provider } = config;
    const logged = this.tx(() => {
      let wrote = false;
      for (const s of progress.stopped) {
        const device = names.get(s.device) ?? s.device;
        if (s.error instanceof NewerVersion) this.log.problem('sync.newer-version', { device }, { about: s.device, detail: s.error.message });
        else this.log.problem('sync.damaged-file', { device, provider }, { about: s.device, detail: `${s.path}: ${s.error.message}` });
        wrote = true;
      }
      for (const device of progress.clean) {
        if (this.log.clear('sync-ok', { about: device }).length) wrote = true;
        if (this.log.clear('app-updated', { about: device }).length) wrote = true;
      }
      if (error) {
        const waiting = Number(this.db.selectValue('SELECT count(*) FROM SyncOutbox'));
        if (error.code === 'permission') this.log.problem('sync.signed-out', { provider }, { detail: error.detail });
        else if (error.code === 'full') this.log.problem('sync.full', { provider }, { detail: error.detail });
        else this.log.problem('sync.unreachable', { provider, reason: error.detail, waiting }, { detail: error.detail });
        this.setState('syncError', JSON.stringify({ ...error, at: this.now() }));
        wrote = true;
      } else {
        if (this.log.clear('sync-ok').length) wrote = true;
        this.setState('syncedAt', this.now());
        this.db.exec("DELETE FROM SyncState WHERE Key = 'syncError'");
      }
      if (progress.sent || progress.received) {
        this.log.event('sync.synced', { provider, sent: progress.sent, received: progress.received }, { durationMs: this.now() - started });
        wrote = true;
      }
      return wrote;
    });
    if (logged) tables.add('Logs').add('Problems');
    return { applied: true, tables: [...tables], sent: progress.sent, received: progress.received, stopped: progress.stopped.length, error };
  }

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
    this.closed = true;
    for (const e of this.prepared.values()) e.stmt.finalize();
    this.prepared.clear();
    this.merger.close();
  }
}

/**
 * Throws unless this version can apply the change whole: a table, kind or column it
 * doesn't know is from a newer version (docs/sync.md, "Versions"); anything else wrong is
 * damage. Checked for changes made here as well as arriving ones, so a device never sends
 * what it would refuse.
 * @param {any} c
 */
export function checkChange(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw new DamagedFile('a change that isn\'t one');
  if (typeof c.h !== 'string' || !STAMP.test(c.h)) throw new DamagedFile('a change with a broken stamp');
  if (typeof c.t !== 'string' || !SPEC[c.t]) throw new NewerVersion(`the table ${String(c.t)}`);
  if (!['put', 'set', 'del'].includes(c.o)) throw new NewerVersion(`a change of kind ${String(c.o)}`);
  const keys = c.ks ?? [c.k];
  if (!Array.isArray(keys) || keys.some((k) => typeof k !== 'string' || !k)) throw new DamagedFile(`a change to ${c.t} without a key`);
  if (c.v == null) return;
  if (typeof c.v !== 'object' || Array.isArray(c.v)) throw new DamagedFile(`a change to ${c.t} with broken values`);
  const columns = columnsOf(c.t);
  for (const col of Object.keys(c.v)) {
    if (!columns.has(col)) throw new NewerVersion(`the column ${c.t}.${col}`);
    if (c.o === 'set' && columns.get(col) == null) throw new DamagedFile(`a change to ${c.t}.${col}, which only a put can write`);
  }
}

/**
 * What stopped a sync, for the Logs and the Sync settings: permission (the browser asks
 * again, or the cloud sign-in has ended), full, the library refused (its code), or
 * unreachable.
 * @param {unknown} e
 * @returns {{ code: string, detail: string }}
 */
function syncError(e) {
  const err = /** @type {any} */ (e);
  const detail = String(err?.message ?? err).slice(0, 300);
  if (err?.name === 'NeedsPermission' || err?.name === 'SignedOut') return { code: 'permission', detail };
  if (err?.name === 'LibraryRefused') return { code: err.code, detail };
  if (err?.name === 'WrongPassphrase') return { code: 'locked', detail };
  if (err?.status === 507 || err?.name === 'QuotaExceededError') return { code: 'full', detail };
  return { code: 'unreachable', detail };
}

/** JSON kept in SyncState, or null. @param {unknown} raw */
function parse(raw) { try { return raw ? JSON.parse(String(raw)) : null; } catch { return null; } }

/** A row's values under its column names. */
function named(/** @type {string[]} */ names, /** @type {unknown[]} */ values) {
  /** @type {Record<string, unknown>} */ const row = {};
  for (let c = 0; c < names.length; c += 1) row[names[c]] = values[c];
  return row;
}

// Raised when a totals table is added that libraries with items must count once.
const LOCAL_TOTALS = 2;
/** Tables with device-only columns the page may write, and the column that names a row. */
const DEVICE_KEYS = { Feeds: 'Key', Items: 'Key', DeviceSettings: 'SettingKey' };
