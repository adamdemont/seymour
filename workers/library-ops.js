// What the library worker can do, given an open database: named queries, changes that
// go through the merge and into the outbox, device-only writes, the logbook, and syncing
// with a folder (sync/syncer.js). Pure (no worker or file plumbing), so the tests run it on
// an in-memory library and folder; the worker (library.js) wraps it with the files, the
// folder on this computer and the messages.
//
// Every write takes a request id and applies once however many times it's sent
// (AppliedRequests, spike 6). Every write answers with the tables it changed, so the
// page can re-run the queries that read them.

import { Merger, DEL } from '../sync/merge.js';
import { columnsOf, linksTo } from '../sync/spec.js';
import { kindOf, knownKinds } from '../sync/kinds.js';
import { V2 } from '../db/v2/profile.js';
import { COUNTED, conflictKey, differs, clash } from '../db/v2/conflicts.js';

import { Clock, newDeviceId, encode } from '../sync/hlc.js';
import { Logbook } from '../db/logbook.js';
import { DamagedFile, NewerVersion, WrongPassphrase, lockLibrary, unlockLibrary, changePassphrase, decodeFile, removalProof, checkRemovalProof, encodeStream, decodeStream, fileKey } from '../sync/codec.js';
import { Syncer, newProgress, openLibraryFolder, readLibraryFile, checkLibrary, writeLibraryFile, LibraryRefused, takeOverLibrary } from '../sync/syncer.js';
import { checkAndUpgrade } from '../db/file-check.js';
import { writeInPieces } from '../sync/folder.js';

const DAY = 24 * 60 * 60 * 1000;
/** Where Files keeps a file's bytes on the device (app/file-store.js). */
const FILES_CACHE = 'seymour-files';
/**
 * Lets go of kept bytes on this device that no Attachments row names, once they're a day old
 * (a file is kept a moment before its row is saved, and the day covers that).
 * @param {Set<string>} named @param {number} now
 */
async function dropUnnamed(named, now) {
  const cache = await caches.open(FILES_CACHE);
  for (const req of await cache.keys()) {
    const sum = new URL(req.url, 'https://seymour.invalid').pathname.replace(/^\/files\//, '');
    if (named.has(sum)) continue;
    const at = Number((await cache.match(req))?.headers.get('x-kept-at') ?? 0);
    if (now - at > DAY) await cache.delete(req);
  }
}
/** Bytes in 1 MiB pieces, for encodeStream. @param {Uint8Array} bytes */
function* pieces(bytes) { for (let at = 0; at < bytes.length || at === 0; at += 1 << 20) { yield bytes.subarray(at, at + (1 << 20)); if (!bytes.length) return; } }
/** An automatic backup's file, by its day (cloudBackups). */
const BACKUP_FILE = /^backups\/Seymour backup (\d{4}-\d{2}-\d{2})\.seymour$/;
// The search indexes are built again in pieces of this many items after a snapshot loads,
// so the library answers in between (docs/sync.md, "New devices").
const SEARCH_BATCH = 2000;
// How many of its sending floors a device keeps and reports (see checkpoint()).
const FLOORS_KEPT = 32;
// The library a folder holds when this device makes one (docs/flows.md, "Connecting cloud
// storage"); choosing among several comes with that flow.
const FIRST_LIBRARY = 'Personal';
/** An outbox row's mark for a change to a kind this device keeps to itself (What syncs, as switches). */
const HELD = 'held:';
const NOT_HELD = "(Coalesce IS NULL OR Coalesce NOT LIKE 'held:%')";
/** A new library's name as its folder can hold it: no characters a file system refuses, 60 at most. @param {string} name */
export const libraryNameOf = (name) => String(name ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 60).trim() || FIRST_LIBRARY;

/**
 * What a place holds before connecting to it (R14, Connect a cloud): each library's name,
 * whether it's locked, and its devices with when each was last seen, newest first, so the
 * Sync settings can say "a library is already there" before asking for a passphrase.
 * @param {import('../sync/folder.js').Place} place
 * @returns {Promise<{ name: string, locked: boolean, devices: { name: string, lastSeen: number }[] }[]>}
 */
export async function peekPlace(place) {
  const out = [];
  for (const { name } of await place.listLibraries()) {
    const folder = place.library(name);
    let info;
    try { info = checkLibrary(await readLibraryFile(folder), { locked: true }); } catch { continue; }
    if (!info) continue;
    const devices = [];
    // A locked library's device files are encrypted: they're counted, unnamed, until it's unlocked.
    for (const f of (await folder.list()).filter((x) => /^devices\/[^/]+\.json$/.test(x.path))) {
      if (info.encryption) { devices.push({ name: '', lastSeen: 0 }); continue; }
      try {
        const { body } = await decodeFile(await folder.read(f.path));
        devices.push({ name: String(body?.name ?? '').slice(0, 80), lastSeen: Number(body?.lastSeen) || 0 });
      } catch { /* a device file that can't be read: left out */ }
    }
    devices.sort((a, b) => b.lastSeen - a.lastSeen);
    out.push({ name, locked: !!info.encryption, devices });
  }
  return out;
}
// A change's stamp (sync/hlc.js): 9 characters of time, 5 of counter, the device's 12.
const STAMP = /^[0-9a-z]{14}[a-z2-7]{12}$/;

/**
 * The tables a change to this table can touch on arrival: its own and its parts, rows
 * that link to it (a feed's items, which go with it), and the totals over items.
 * @type {Map<string, string[]>}
 */
/** @type {WeakMap<object, Map<string, string[]>>} */
const touchesByProfile = new WeakMap();
function touches(/** @type {SchemaProfile} */ profile) {
  let m = touchesByProfile.get(profile);
  if (m) return m;
  const SPEC = profile.spec;
  m = new Map(Object.keys(SPEC).map((t) => {
    const out = new Set([t, ...Object.keys(SPEC[t].parts ?? {})]);
    for (const l of linksTo(t, SPEC)) { out.add(l.table); for (const p of Object.keys(SPEC[l.table].parts ?? {})) out.add(p); }
    if (out.has('Posts') || out.has('PostTags')) for (const x of profile.itemTotals) out.add(x);
    return [t, [...out]];
  }));
  touchesByProfile.set(profile, m);
  return m;
}

/**
 * What the library worker needs to know about a schema (db/v2/profile.js).
 * @typedef {object} SchemaProfile
 * @property {number} version PRAGMA user_version
 * @property {Record<string, any>} spec the sync rules
 * @property {Record<string, any>} queries the named queries
 * @property {Record<string, (db: any, params: any) => any>} [calls] reads of more than one statement, by name
 * @property {string[]} itemTotals the totals a change to an item can move
 * @property {(db: any) => void} rebuildTotals
 * @property {string | null} localTotals SQL counting again the totals kept in local time; null if there are none
 * @property {(db: any) => void} cleanSnapshot
 * @property {string} searchReset SQL emptying the search indexes
 * @property {(db: any, start: number, to: number, last: boolean) => void} searchBatch
 * @property {string} sources the sources table
 * @property {string} sourceColumn what the log and offline tables call a source
 * @property {string} offline the offline copies table
 * @property {string[]} sourceState the sources' columns that are this device's own
 * @property {Record<string, string>} deviceKeys
 * @property {Record<string, Set<string>>} deviceColumns
 */

/** Raised when the library closes during a sync: the sync stops and says nothing. */
class Closed extends Error { constructor() { super('The library closed.'); this.name = 'Closed'; } }

/**
 * again: a put to a row that's here already, carrying only what changed (a video's details
 * fetched again, core/platform-refresh.js): the rest of its fixed columns are filled in from the row as it
 * stands, so the put that goes out is a whole one, like any other. Nothing goes when the
 * row isn't here any more.
 * @typedef {{ o: 'put' | 'set' | 'del', t: string, k?: string, ks?: string[], v?: Record<string, unknown>, again?: boolean }} LocalChange
 */

/**
 * Where the library worker keeps database files besides the library itself: a snapshot
 * being made or loaded. workers/library.js keeps them in the same storage pool as the
 * library; the tests keep them in memory (sync/testing.js).
 * @typedef {object} LibraryFiles
 * @property {any} sqlite3 SQLite's module: the backup API and the file check
 * @property {string} schema db/v2/schema.sql, which a snapshot must match
 * @property {(name: string) => string} path what VACUUM INTO writes to
 * @property {(name: string) => any} open opens one as a database, hardened, with plain_text()
 * @property {(name: string, next: () => Promise<Uint8Array | undefined>) => Promise<unknown>} write writes one from its bytes, a piece at a time
 * @property {(name: string) => void} remove deletes one; one already gone is fine
 */
/**
 * The unlocked keys of locked libraries, kept outside the library (security/secrets.js in
 * the worker, memory in the tests).
 * @typedef {object} KeyStore
 * @property {(libraryId: string) => Promise<CryptoKey | null>} get
 * @property {(libraryId: string, key: CryptoKey) => Promise<void>} set
 * @property {(libraryId: string) => Promise<void>} remove
 */

/** @returns {KeyStore} keys kept only while this runs */
const memoryKeys = () => {
  const keys = new Map();
  return { get: async (id) => keys.get(id) ?? null, set: async (id, key) => { keys.set(id, key); }, remove: async (id) => { keys.delete(id); } };
};

export class LibraryOps {
  /**
   * @param {any} db an open sqlite3 oo1 database with the schema applied
   * @param {{ now?: () => number, record?: string, version?: string, files?: LibraryFiles | null, keys?: KeyStore, profile?: SchemaProfile }} [options]
   *   version: Seymour's, for this device's file in the sync folder; files: where snapshots are made and loaded (none: no snapshots)
   */
  constructor(db, { now = () => Date.now(), record = 'Normal', version = '', files = null, keys = memoryKeys(), profile = V2 } = {}) {
    this.db = db;
    this.profile = profile;
    this.now = now;
    this.version = version;
    this.record = record;
    this.files = files;
    this.keys = keys;
    this.closed = false;
    /** @type {Syncer | null} */ this.syncer = null;
    /** @type {Promise<any> | null} */ this.syncing = null;
    /** @type {Promise<any> | null} */ this.syncQueued = null;
    /** @type {Set<any>} snapshot files open while they upload, closed with the library */
    this.copies = new Set();
    this.prepared = new Map();
    this.merger = new Merger(db, profile.spec);
    // This device's id and clock live in SyncState, so stamps stay in order across restarts.
    let deviceId = this.state('deviceId');
    if (!deviceId) { deviceId = newDeviceId(); this.setState('deviceId', deviceId); }
    this.deviceId = deviceId;
    this.clock = this.loadClock();
    /** @type {any} */ this.log = new Logbook(db, { now, record, sourceColumn: profile.sourceColumn }); // db/logbook.js isn't typed yet
    db.exec({ sql: 'DELETE FROM AppliedRequests WHERE At < ?', bind: [now() - DAY] });
    this.localTotals();
    /** @type {Promise<void> | null} */ this.searching = null;
    this.buildSearchSoon();
  }

  loadClock() {
    const clockState = this.state('clock');
    return new Clock(this.deviceId, { now: this.now, state: clockState ? JSON.parse(clockState) : null });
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
    if (!this.profile.localTotals) return false;
    this.tx(() => {
      this.db.exec(/** @type {string} */ (this.profile.localTotals));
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

  /** A read that takes more than one statement (the profile's calls: Search, the Context panel). @param {string} name @param {any} params @returns {any} */
  call(name, params = {}) {
    const fn = this.profile.calls?.[name];
    if (!fn) throw new Error(`No call named ${name}`);
    return fn(this.db, params);
  }

  /**
   * Runs a named query (db/v2/queries.js). A query's SQL can depend on its values (one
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
    const q = this.profile.queries[name];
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
    return this.tx(() => this.applyChanges(requestId, changes));
  }

  /** change() without its own transaction, for an operation that writes more beside it (importRun). @param {string} requestId @param {LocalChange[]} changes */
  applyChanges(requestId, changes) {
    this.db.exec({ sql: 'INSERT INTO AppliedRequests (RequestID, At) VALUES (?, ?) ON CONFLICT DO NOTHING', bind: [requestId, this.now()] });
    if (this.db.changes() === 0) return { applied: false, tables: [] };
    const tables = new Set(['SyncOutbox']);
    const held = this.heldKinds();
    for (const c of changes) {
      if (!this.profile.spec[c.t]) throw new Error(`${c.t} doesn't sync`);
      let v = c.v;
      if (c.again) {
        if (c.o !== 'put' || !c.k || c.ks) throw new Error('Only a put to one row can be sent again');
        const stands = this.fixedOf(c.t, c.k);
        if (!stands) continue; // deleted since: nothing to send again
        v = { ...stands, ...c.v };
      }
      // A set naming only some of a group's columns goes out with the whole group, the rest
      // as they stand here: each group shows its newest set (docs/sync.md, rule 2), so a part
      // of one would leave other devices with their own values for the rest.
      if (c.o === 'set' && c.k && !c.ks && v) v = this.wholeGroups(c.t, c.k, v);
      const change = { h: this.clock.tick(), o: c.o, t: c.t, ...(c.ks ? { ks: c.ks } : { k: c.k }), ...(v ? { v } : {}) };
      // The same check other devices make (applyLog), so this version never sends a
      // change it would refuse itself.
      checkChange(change, this.profile.spec);
      this.merger.apply(change);
      this.outbox(change, held);
      tables.add(c.t);
      // A change to a row's parts (PostBodies.*) touches that table too.
      for (const col of Object.keys(c.v ?? {})) if (col.includes('.')) tables.add(col.split('.')[0]);
      if (c.t === 'Posts') for (const x of this.profile.itemTotals) tables.add(x);
      // Changing something that two devices disagreed about settles it (R16).
      if (c.o === 'set' && COUNTED[c.t] && this.endClashes(c.t, c.ks ?? [/** @type {string} */ (c.k)], Object.keys(c.v ?? {}))) tables.add('Conflicts');
    }
    this.setState('clock', JSON.stringify(this.clock.state()));
    return { applied: true, tables: [...tables] };
  }

  /**
   * A row's fixed columns as they stand here, the way a put carries them (links as keys),
   * or null when the row isn't here.
   * @param {string} t
   * @param {string} k
   * @returns {Record<string, unknown> | null}
   */
  fixedOf(t, k) {
    const spec = this.profile.spec[t];
    if (spec.linkKey) return null;
    const row = this.db.selectObject(`SELECT * FROM ${t} WHERE ${spec.key} = ?`, [k]);
    if (!row) return null;
    /** @type {Record<string, any>} */ const parts = {};
    for (const [table, fk] of Object.entries(spec.parts ?? {})) parts[table] = this.db.selectObject(`SELECT * FROM ${table} WHERE ${fk} = ?`, [row.ID]) ?? {};
    /** @type {Record<string, unknown>} */ const out = {};
    for (const col of spec.fixed) {
      const dot = col.indexOf('.');
      let value = dot > 0 ? parts[col.slice(0, dot)]?.[col.slice(dot + 1)] : row[col];
      const ref = spec.refs?.[col];
      if (ref && value != null) value = this.db.selectValue(`SELECT Key FROM ${ref} WHERE ID = ?`, [value]) ?? null;
      out[col] = value ?? null;
    }
    return out;
  }

  /**
   * A set's values with every group it touches made whole from the row as it stands here
   * (links as keys); unchanged when the row isn't here or the groups are whole already.
   * @param {string} t @param {string} k @param {Record<string, unknown>} v
   * @returns {Record<string, unknown>}
   */
  wholeGroups(t, k, v) {
    const spec = this.profile.spec[t];
    if (spec.linkKey) return v;
    const columns = columnsOf(t, this.profile.spec);
    const missing = new Set();
    for (const col of Object.keys(v)) {
      const group = columns.get(col);
      if (!group || group === 'present') continue;
      for (const other of spec.groups[group] ?? []) if (!(other in v)) missing.add(other);
    }
    if (!missing.size) return v;
    const row = this.db.selectObject(`SELECT * FROM ${t} WHERE ${spec.key} = ?`, [k]);
    if (!row) return v;
    /** @type {Record<string, any>} */ const parts = {};
    /** @type {Record<string, unknown>} */ const out = { ...v };
    for (const col of missing) {
      const dot = col.indexOf('.');
      let value;
      if (dot > 0) {
        const table = col.slice(0, dot);
        const fk = spec.parts?.[table];
        if (!fk) continue;
        parts[table] ??= this.db.selectObject(`SELECT * FROM ${table} WHERE ${fk} = ?`, [row.ID]) ?? {};
        value = parts[table][col.slice(dot + 1)];
      } else value = row[col];
      const ref = spec.refs?.[col];
      if (ref && value != null) value = this.db.selectValue(`SELECT Key FROM ${ref} WHERE ID = ?`, [value]) ?? null;
      out[col] = value ?? null;
    }
    return out;
  }

  // A change to an often-changing group replaces an unsent one to the same row and group
  // (SyncOutbox.Coalesce), so one playback position goes per sync.
  // A change to a kind this device keeps to itself (What syncs, as switches; sync/kinds.js)
  // waits here marked held ("held:<kind>"), is never sent, and goes once the kind is back on.
  outbox(/** @type {any} */ change, /** @type {Set<string>} */ held = this.heldKinds()) {
    const groups = change.v ? [...new Set(Object.keys(change.v).map((col) => columnsOf(change.t, this.profile.spec).get(col)))] : [];
    const coalesced = change.o === 'set' && change.k && groups.length === 1 && this.profile.spec[change.t].coalesce?.includes(groups[0]) ? `${change.t} ${change.k} ${groups[0]}` : null;
    const kind = held.size ? kindOf(change, this.rowTab(change)) : null;
    const tag = kind && held.has(kind) ? `${HELD}${kind}${coalesced ? ` ${coalesced}` : ''}` : coalesced;
    // Only a change to an often-changing group replaces the one before it: every other held change stays.
    if (coalesced && tag) this.db.exec({ sql: 'DELETE FROM SyncOutbox WHERE Coalesce = ?', bind: [tag] });
    this.db.exec({ sql: 'INSERT INTO SyncOutbox (Change, Coalesce) VALUES (?, ?)', bind: [JSON.stringify(change), tag] });
  }

  /* ------------------------------------------------------------------ what syncs, as switches (docs/sync.md) */

  /**
   * The tab a change's row belongs to, for a table the design's tabs share (RowTab): from a
   * put, or as this device has the row. Null for other tables.
   * @param {any} change
   */
  rowTab(change) {
    if (!this.profile.spec[change.t] || !columnsOf(change.t, this.profile.spec).has('RowTab')) return null;
    if (change.v && 'RowTab' in change.v) return change.v.RowTab;
    if (!change.k) return null;
    try { return this.db.selectValue(`SELECT RowTab FROM ${change.t} WHERE Key = ?`, [change.k]) ?? null; } catch { return null; }
  }

  /** The kinds this device keeps to itself for now. @returns {Set<string>} */
  heldKinds() {
    try { return new Set(knownKinds(JSON.parse(String(this.state('heldKinds') ?? '[]')))); } catch { return new Set(); }
  }

  /**
   * Which kinds this device keeps to itself (sync/kinds.js). A kind turned back on settles:
   * its changes made here go out, numbered after everything sent so far, and the changes
   * other devices made to it merge here, oldest first, as they would have on time.
   * Returns the tables that changed.
   * @param {string[]} kinds
   */
  syncHold(kinds) {
    this.ensureOpen();
    const next = new Set(knownKinds(kinds));
    const was = this.heldKinds();
    if ([...next].sort().join() === [...was].sort().join()) return { applied: false, tables: /** @type {string[]} */ ([]) };
    return this.tx(() => {
      const tables = new Set(['SyncOutbox', 'SyncState']);
      for (const kind of was) {
        if (next.has(kind)) continue;
        const mine = /** @type {{ Seq: number, Change: string }[]} */ (this.db.selectObjects('SELECT Seq, Change FROM SyncOutbox WHERE Coalesce = ? OR Coalesce LIKE ? ORDER BY Seq', [`${HELD}${kind}`, `${HELD}${kind} %`]));
        for (const r of mine) {
          this.db.exec({ sql: 'DELETE FROM SyncOutbox WHERE Seq = ?', bind: [r.Seq] });
          this.db.exec({ sql: 'INSERT INTO SyncOutbox (Change, Coalesce) VALUES (?, NULL)', bind: [r.Change] });
        }
        const theirs = /** @type {{ ID: number, Change: string }[]} */ (this.db.selectObjects('SELECT ID, Change FROM SyncHeldIn WHERE Kind = ? ORDER BY Stamp, ID', [kind]));
        for (const r of theirs) {
          const c = JSON.parse(r.Change);
          this.clock.observe(c.h);
          this.merger.apply(c);
          for (const t of /** @type {string[]} */ (touches(this.profile).get(c.t) ?? [c.t])) tables.add(t);
        }
        this.db.exec({ sql: 'DELETE FROM SyncHeldIn WHERE Kind = ?', bind: [kind] });
      }
      this.setState('heldKinds', JSON.stringify([...next]));
      this.setState('clock', JSON.stringify(this.clock.state()));
      return { applied: true, tables: [...tables] };
    });
  }

  /* ------------------------------------------------------------------ changed on two devices (R16; docs/r16-plan.md) */

  /** The newest change this library has applied from each other device: what its log files say it had seen. @returns {Record<string, string>} */
  seenVector() {
    this.ensureOpen();
    return Object.fromEntries(this.db.selectObjects('SELECT DeviceID, Stamp FROM SyncSeen WHERE DeviceID <> ?', [this.deviceId]).map((/** @type {any} */ r) => [r.DeviceID, r.Stamp]));
  }

  /** A row's values for some columns, as a change carries them: links as the linked row's key. @param {string} t @param {string} k @param {string[]} cols */
  changeValues(t, k, cols) {
    const spec = this.profile.spec[t];
    const row = /** @type {any} */ (this.db.selectObject(`SELECT ${cols.map((c) => `"${c}"`).join(', ')} FROM ${t} WHERE ${spec.key} = ?`, [k]));
    if (!row) return null;
    /** @type {Record<string, unknown>} */ const out = {};
    for (const c of cols) {
      const ref = spec.refs?.[c];
      out[c] = ref && row[c] != null ? this.db.selectValue(`SELECT ${this.profile.spec[ref].key} FROM ${ref} WHERE ID = ?`, [row[c]]) ?? null : row[c] ?? null;
    }
    return out;
  }

  /**
   * Before another device's set to counted groups is applied: each group whose newest change
   * is this device's own, with its stamp and values then.
   * @param {any} c
   */
  watchClashes(c) {
    const columns = columnsOf(c.t, this.profile.spec);
    const groups = [...new Set(Object.keys(c.v ?? {}).map((col) => columns.get(col)))].filter((g) => g && COUNTED[c.t].includes(g));
    /** @type {{ k: string, group: string, cols: string[], stamp: string, values: Record<string, unknown> }[]} */ const out = [];
    for (const k of c.ks ?? [c.k]) {
      for (const group of groups) {
        const stamp = /** @type {string | null} */ (this.db.selectValue('SELECT Stamp FROM SyncClock WHERE TableName = ? AND Key = ? AND Field = ?', [c.t, k, group]));
        if (!stamp || !stamp.endsWith(this.deviceId)) continue;
        const cols = /** @type {string[]} */ (this.profile.spec[c.t].groups[group]);
        const values = this.changeValues(c.t, k, cols);
        if (values) out.push({ k, group, cols, stamp, values });
      }
    }
    return out;
  }

  /**
   * After it's applied: a clash for each watched group where the two disagree and neither had
   * seen the other's change (db/v2/conflicts.js). Made here as a change of this device's, so
   * it syncs; the other device that notices it makes the same row. Returns whether any was made.
   * @param {any} c @param {ReturnType<LibraryOps['watchClashes']>} watched @param {{ isNew: boolean | null, seenMine: string | null }} known
   */
  noteClashes(c, watched, known) {
    let made = false;
    for (const w of watched) {
      if (!differs(c.v, w.values, w.cols)) continue;
      const stays = clash({ mine: w.stamp, incoming: c.h, ...known });
      if (!stays) continue;
      const theirs = Object.fromEntries(w.cols.filter((col) => col in c.v).map((col) => [col, c.v[col] ?? null]));
      const values = { ...w.values, ...theirs };
      const [kept, other] = stays === 'mine' ? [[w.stamp, w.values], [c.h, values]] : [[c.h, values], [w.stamp, w.values]];
      const key = conflictKey(c.t, w.k, w.group, w.stamp, c.h);
      if (this.db.selectValue('SELECT 1 FROM Conflicts WHERE Key = ?', [key])) continue;
      const now = this.now();
      this.localChange({ o: 'put', t: 'Conflicts', k: key, v: {
        TableName: c.t, RowKey: w.k, GroupName: w.group, KeptStamp: kept[0], KeptValues: JSON.stringify(kept[1]), OtherStamp: other[0], OtherValues: JSON.stringify(other[1]),
        FoundAt: now, CreatedAt: now, Resolution: null, ResolvedAt: null,
      } });
      made = true;
    }
    return made;
  }

  /**
   * A change this device makes on its own, inside a transaction already open (a clash noted
   * while a log is applied; a clash settled by a change): stamped, merged and sent.
   * @param {LocalChange} c
   */
  localChange(c) {
    const change = { h: this.clock.tick(), o: c.o, t: c.t, ...(c.ks ? { ks: c.ks } : { k: c.k }), ...(c.v ? { v: c.v } : {}) };
    checkChange(change, this.profile.spec);
    this.merger.apply(change);
    this.outbox(change);
  }

  /** Changing a row's counted group again settles any clash about it. Returns whether any was. @param {string} t @param {string[]} keys @param {string[]} cols */
  endClashes(t, keys, cols) {
    const columns = columnsOf(t, this.profile.spec);
    const groups = [...new Set(cols.map((col) => columns.get(col)))].filter((g) => g && COUNTED[t].includes(g));
    if (!groups.length) return false;
    const open = /** @type {string[]} */ (keys.flatMap((k) => this.db.selectValues(
      `SELECT Key FROM Conflicts WHERE TableName = ? AND RowKey = ? AND ResolvedAt IS NULL AND GroupName IN (${groups.map(() => '?').join(', ')})`, [t, k, ...groups])));
    for (const key of open) this.localChange({ o: 'set', t: 'Conflicts', k: key, v: { Resolution: 'edited', ResolvedAt: this.now() } });
    return open.length > 0;
  }

  /* ------------------------------------------------------------------ imports (R15; docs/r15-plan.md) */

  /**
   * Brings an import in: its changes applied like any others, and what it made (the rows
   * that weren't here before, in the tables with a Trash) kept on this device so Undo can
   * take exactly those out (Imports). An import older than 30 days is forgotten.
   * @param {string} requestId @param {{ app: string, what: string, file?: string, changes: LocalChange[] }} run
   */
  importRun(requestId, { app, what, file = '', changes }) {
    this.ensureOpen();
    /** @type {Record<string, Set<string>>} */ const made = {};
    for (const c of changes) {
      if (c.o !== 'put' || !c.k || !IMPORT_LEDGER.includes(c.t)) continue;
      if ((made[c.t] ??= new Set()).has(c.k)) continue;
      const key = this.profile.spec[c.t].key;
      if (!this.db.selectValue(`SELECT 1 FROM ${c.t} WHERE ${key} = ?`, [c.k])) made[c.t].add(c.k);
    }
    const list = Object.fromEntries(Object.entries(made).filter(([, keys]) => keys.size).map(([t, keys]) => [t, [...keys]]));
    // What it brought and the record Undo reads are saved together, so no import is ever
    // in the library without its Undo (review, November 20).
    return this.tx(() => {
      const r = this.applyChanges(requestId, changes);
      if (!r.applied) return r;
      this.db.exec({ sql: 'DELETE FROM Imports WHERE MadeAt < ?', bind: [this.now() - IMPORT_DAYS * DAY] });
      this.db.exec({ sql: 'INSERT INTO Imports (App, What, FileName, MadeAt, Made) VALUES (?, ?, ?, ?, ?)', bind: [String(app).slice(0, 80), String(what).slice(0, 300), String(file).slice(0, 200) || null, this.now(), JSON.stringify(list)] });
      const id = Number(this.db.selectValue('SELECT last_insert_rowid()'));
      this.log.event('import.brought', { app: String(app).slice(0, 80), what: String(what).slice(0, 300) });
      return { ...r, tables: [...r.tables, 'Imports', 'Logs'], id, made: Object.values(list).reduce((n, keys) => n + keys.length, 0) };
    });
  }

  /**
   * Undoes an import: what it made goes to the Trash (restorable there, as anything
   * deleted is), and nothing else changes: states it set on things already here, and
   * anything since, stay. Rows already in the Trash or gone are left as they are.
   * @param {string} requestId @param {number} id
   */
  importUndo(requestId, id) {
    this.ensureOpen();
    const row = /** @type {any} */ (this.db.selectObject('SELECT App, Made, UndoneAt FROM Imports WHERE ID = ?', [id]));
    if (!row || row.UndoneAt) return { applied: false, tables: [], trashed: 0 };
    const now = this.now();
    /** @type {LocalChange[]} */ const changes = [];
    let trashed = 0;
    for (const [t, keys] of Object.entries(/** @type {Record<string, string[]>} */ (JSON.parse(row.Made)))) {
      if (!IMPORT_LEDGER.includes(t)) continue;
      const key = this.profile.spec[t].key;
      const still = /** @type {string[]} */ (keys.filter((k) => this.db.selectValue(`SELECT 1 FROM ${t} WHERE ${key} = ? AND TrashedAt IS NULL`, [k])));
      if (!still.length) continue;
      trashed += still.length;
      changes.push({ o: 'set', t, ...(still.length === 1 ? { k: still[0] } : { ks: still }), v: TRASHED_WITH_TABLES.has(t) ? { TrashedAt: now, TrashedWith: null } : { TrashedAt: now } });
    }
    const r = changes.length ? this.change(requestId, changes) : { applied: true, tables: [] };
    this.tx(() => {
      this.db.exec({ sql: 'UPDATE Imports SET UndoneAt = ? WHERE ID = ?', bind: [now, id] });
      this.log.event('import.undone', { app: row.App, trashed });
    });
    return { ...r, applied: true, tables: [...(r.tables ?? []), 'Imports', 'Logs'], trashed };
  }

  /**
   * Writes columns that stay on this device (Feeds.LastFetchedAt, DeviceSettings...),
   * never through the merge. Keys name the rows; table decides the key column. A synced
   * column is refused, so nothing skips the merge and goes unsynced.
   * @param {string} requestId
   * @param {{ table: string, key: string, values: Record<string, unknown> }[]} writes
   */
  deviceWrite(requestId, writes) {
    return this.tx(() => {
      this.db.exec({ sql: 'INSERT INTO AppliedRequests (RequestID, At) VALUES (?, ?) ON CONFLICT DO NOTHING', bind: [requestId, this.now()] });
      if (this.db.changes() === 0) return { applied: false, tables: [] };
      const tables = new Set();
      for (const w of writes) {
        const keyColumn = this.profile.deviceKeys[w.table];
        if (!keyColumn) throw new Error(`${w.table} can't be written directly`);
        const cols = Object.keys(w.values);
        const bad = w.table === 'DeviceSettings' ? null : cols.find((c) => !this.profile.deviceColumns[w.table]?.has(c));
        if (bad) throw new Error(`${w.table}.${bad} isn't this device's own; it changes through the merge`);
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

  /* ------------------------------------------------------------------ event dates (4.1.1) */

  /**
   * Writes the dates events happen on (EventDates), worked out on this device from their
   * repeat rules (modules/4.1-calendars), so never through the merge. Each write replaces
   * one event's dates; an item that isn't in the library is passed over.
   * @param {string} requestId
   * @param {{ item: string, dates: [number, number | null][] }[]} writes
   */
  eventDates(requestId, writes) {
    return this.tx(() => {
      this.db.exec({ sql: 'INSERT INTO AppliedRequests (RequestID, At) VALUES (?, ?) ON CONFLICT DO NOTHING', bind: [requestId, this.now()] });
      if (this.db.changes() === 0) return { applied: false, tables: [] };
      for (const w of writes) {
        const itemId = this.db.selectValue('SELECT ID FROM Posts WHERE Key = ?', [w.item]);
        if (itemId == null) continue;
        this.db.exec({ sql: 'DELETE FROM EventDates WHERE PostID = ?', bind: [itemId] });
        for (const [start, end] of w.dates.slice(0, 1000)) {
          if (!Number.isFinite(start)) continue;
          this.db.exec({ sql: 'INSERT INTO EventDates (PostID, StartsAt, EndsAt) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', bind: [itemId, Math.round(start), end != null && Number.isFinite(end) ? Math.round(end) : null] });
        }
      }
      return { applied: true, tables: ['EventDates'] };
    });
  }

  /**
   * What TVmaze and Wikidata sent about a show or a movie (Watchlist), kept on this device
   * only; a cached entry not refreshed in half a year goes.
   * @param {string} requestId
   * @param {{ source: string, id: string, body: unknown }[]} writes
   */
  workCache(requestId, writes) {
    return this.tx(() => {
      this.db.exec({ sql: 'INSERT INTO AppliedRequests (RequestID, At) VALUES (?, ?) ON CONFLICT DO NOTHING', bind: [requestId, this.now()] });
      if (this.db.changes() === 0) return { applied: false, tables: [] };
      const now = this.now();
      for (const w of writes.slice(0, 200)) {
        const ok = (w.source === 'tvmaze' && /^\d{1,9}$/.test(String(w.id))) || (w.source === 'wikidata' && /^Q\d{1,12}$/.test(String(w.id)));
        if (!ok) continue;
        this.db.exec({ sql: `INSERT INTO WorkCache (Source, ExternalID, Body, FetchedAt) VALUES (?, ?, ?, ?)
          ON CONFLICT (Source, ExternalID) DO UPDATE SET Body = excluded.Body, FetchedAt = excluded.FetchedAt`,
        bind: [w.source, String(w.id), JSON.stringify(w.body ?? null), now] });
      }
      this.db.exec({ sql: 'DELETE FROM WorkCache WHERE FetchedAt < ?', bind: [now - 182 * 86_400_000] });
      return { applied: true, tables: ['WorkCache'] };
    });
  }

  /* ------------------------------------------------------------------ a thread's posts (8.2) */

  /**
   * Writes a thread's posts as this device read them from its forum (ThreadPosts), which
   * never sync, so never go through the merge. Each write replaces one thread's posts; an
   * item that isn't in the library is passed over.
   * @param {string} requestId
   * @param {{ item: string, posts: { id: string, parent: string | null, author: string | null, at: number, html: string, likes: number | null, original: number, position: number }[] }[]} writes
   */
  threadPosts(requestId, writes) {
    return this.tx(() => {
      this.db.exec({ sql: 'INSERT INTO AppliedRequests (RequestID, At) VALUES (?, ?) ON CONFLICT DO NOTHING', bind: [requestId, this.now()] });
      if (this.db.changes() === 0) return { applied: false, tables: [] };
      for (const w of writes) {
        const itemId = this.db.selectValue('SELECT ID FROM Posts WHERE Key = ?', [w.item]);
        if (itemId == null) continue;
        this.db.exec({ sql: 'DELETE FROM ThreadPosts WHERE PostID = ?', bind: [itemId] });
        for (const p of w.posts.slice(0, 1500)) {
          if (!p?.id) continue;
          this.db.exec({ sql: `INSERT INTO ThreadPosts (PostID, ForumPostID, ParentPostID, Author, PostedAt, Body, Likes, IsOriginal, Position)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
          bind: [itemId, String(p.id), p.parent ?? null, p.author ?? null, Math.round(Number(p.at) || 0), p.html ?? null, Number.isFinite(p.likes) ? p.likes : null, p.original ? 1 : 0, Math.round(Number(p.position) || 0)] });
        }
      }
      return { applied: true, tables: ['ThreadPosts'] };
    });
  }

  /* ------------------------------------------------------------------ offline copies (0.3) */

  /**
   * Writes this device's offline copies (OfflineCopies), which never sync, so never go
   * through the merge. put: an item's copy of one kind, made or updated (one per item and
   * kind, OfflineCopiesItem); set: columns of copies by id; del: copies
   * removed for good (core/offline-manager.js removes their files). A write marked quiet
   * (a download's progress) re-runs no list. Returns the ids of the copies put, null for an
   * item that isn't in the library.
   * @param {string} requestId
   * @param {({ o: 'put', item: string, kind: string, v?: Record<string, unknown>, quiet?: boolean }
   *   | { o: 'set', ids: number[], v: Record<string, unknown>, quiet?: boolean } | { o: 'del', ids: number[] })[]} writes
   */
  offline(requestId, writes) {
    return this.tx(() => {
      this.db.exec({ sql: 'INSERT INTO AppliedRequests (RequestID, At) VALUES (?, ?) ON CONFLICT DO NOTHING', bind: [requestId, this.now()] });
      if (this.db.changes() === 0) return { applied: false, tables: [], ids: [] };
      /** @type {(number | null)[]} */ const ids = [];
      let loud = false;
      const values = (/** @type {Record<string, unknown> | undefined} */ v) => Object.entries(v ?? {}).filter(([c]) => OFFLINE_COLUMNS.has(c));
      const list = (/** @type {number[]} */ xs) => xs.map(Number).filter(Number.isInteger);
      for (const w of writes) {
        if (!('quiet' in w && w.quiet)) loud = true;
        if (w.o === 'put') {
          const itemId = this.db.selectValue('SELECT ID FROM Posts WHERE Key = ?', [w.item]);
          if (itemId == null) { ids.push(null); continue; }
          const cols = values(w.v);
          const at = this.now();
          const existing = this.db.selectValue('SELECT ID FROM OfflineCopies WHERE PostID = ? AND Kind = ?', [itemId, w.kind]);
          if (existing == null) {
            const names = ['PostID', 'Kind', 'CreatedAt', 'UpdatedAt', ...cols.map(([c]) => c)];
            if (!cols.some(([c]) => c === 'Reason')) { names.push('Reason'); cols.push(['Reason', 'You']); }
            this.db.exec({ sql: `INSERT INTO OfflineCopies (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`, bind: [itemId, w.kind, at, at, ...cols.map(([, v]) => v)] });
            ids.push(Number(this.db.selectValue('SELECT last_insert_rowid()')));
          } else {
            if (cols.length) this.db.exec({ sql: `UPDATE OfflineCopies SET ${cols.map(([c]) => `${c} = ?`).join(', ')}, UpdatedAt = ? WHERE ID = ?`, bind: [...cols.map(([, v]) => v), at, existing] });
            ids.push(Number(existing));
          }
        } else if (w.o === 'set') {
          const cols = values(w.v);
          const which = list(w.ids);
          if (!cols.length || !which.length) continue;
          this.db.exec({ sql: `UPDATE OfflineCopies SET ${cols.map(([c]) => `${c} = ?`).join(', ')}, UpdatedAt = ? WHERE ID IN (${which.map(() => '?').join(', ')})`, bind: [...cols.map(([, v]) => v), this.now(), ...which] });
        } else if (w.o === 'del') {
          const which = list(w.ids);
          if (which.length) this.db.exec({ sql: `DELETE FROM OfflineCopies WHERE ID IN (${which.map(() => '?').join(', ')})`, bind: which });
        } else {
          throw new Error(`An offline write of kind ${/** @type {any} */ (w).o}`);
        }
      }
      return { applied: true, tables: loud ? ['OfflineCopies'] : [], ids };
    });
  }

  /**
   * The recent-reading cache (0.3.4): the text of the newest unread items, up to the
   * Storage setting's number (0 is off), as copies of the kind Text with the reason Cache.
   * Posts that fall out of the newest, are read, or are deleted leave it; an item already
   * kept another way keeps its own copy. The text itself is the library's: a copy here
   * says it's kept, counts its size, and keeps housekeeping away from it. Answers with the
   * cached items that have only their feed's text, so the page can get the whole article
   * for those that want one (core/full-text-wants.js).
   * @param {string} requestId
   * @param {{ limit?: number }} opts
   */
  offlineCache(requestId, { limit = 200 } = {}) {
    return this.tx(() => {
      this.db.exec({ sql: 'INSERT INTO AppliedRequests (RequestID, At) VALUES (?, ?) ON CONFLICT DO NOTHING', bind: [requestId, this.now()] });
      if (this.db.changes() === 0) return { applied: false, tables: [], added: 0, removed: 0, articles: [] };
      const n = Math.max(0, Math.floor(Number(limit) || 0));
      const newest = 'SELECT ID FROM Posts WHERE IsUnread ORDER BY PublishedAt DESC LIMIT ?';
      const size = "length(CAST(coalesce(b.FullContent, b.Content, b.Summary, '') AS BLOB))";
      this.db.exec({ sql: `DELETE FROM OfflineCopies WHERE Reason = 'Cache' AND PostID NOT IN (${newest})`, bind: [n] });
      const removed = this.db.changes();
      const at = this.now();
      this.db.exec({
        sql: `INSERT INTO OfflineCopies (PostID, Kind, Reason, Status, Bytes, CreatedAt, UpdatedAt, CompletedAt)
          SELECT i.ID, 'Text', 'Cache', 'Done', ${size}, ?, ?, ? FROM (${newest}) w JOIN Posts i ON i.ID = w.ID LEFT JOIN PostBodies b ON b.PostID = i.ID
          WHERE NOT EXISTS (SELECT 1 FROM OfflineCopies o WHERE o.PostID = i.ID AND o.Kind = 'Text')`,
        bind: [at, at, at, n],
      });
      const added = this.db.changes();
      // A whole article fetched since makes the copy bigger.
      this.db.exec(`UPDATE OfflineCopies SET Bytes = (SELECT ${size} FROM PostBodies b WHERE b.PostID = OfflineCopies.PostID)
        WHERE Reason = 'Cache' AND Bytes IS NOT (SELECT ${size} FROM PostBodies b WHERE b.PostID = OfflineCopies.PostID)`);
      const resized = this.db.changes();
      const articles = this.db.selectObjects(`SELECT i.Key AS key, i.PostURL AS url, a.WordCount AS words, json_extract(s.Options, '$.fullText') AS sourceFullText
        FROM OfflineCopies o JOIN Posts i ON i.ID = o.PostID JOIN PostBodies b ON b.PostID = i.ID LEFT JOIN ArticleDetails a ON a.PostID = i.ID
        LEFT JOIN Feeds s ON s.ID = i.FeedID
        WHERE o.Reason = 'Cache' AND b.FullContent IS NULL AND i.PostURL IS NOT NULL ORDER BY i.PublishedAt DESC LIMIT 50`);
      return { applied: true, tables: added || removed || resized ? ['OfflineCopies'] : [], added, removed, articles };
    });
  }

  /**
   * Lets fetched words go on this device (Settings, Storage; 12.10): every transcript, and
   * the whole text of articles you've read, except a favorite's or one with a highlight or
   * note. They're fetched again when wanted. Written straight to this device's library, not
   * as changes, so other devices keep theirs; the file is compacted after, so the room shows.
   * @param {string} requestId
   * @param {{ transcripts?: boolean, wholeText?: boolean }} what
   */
  clearFetched(requestId, { transcripts = false, wholeText = false } = {}) {
    const out = this.tx(() => {
      this.db.exec({ sql: 'INSERT INTO AppliedRequests (RequestID, At) VALUES (?, ?) ON CONFLICT DO NOTHING', bind: [requestId, this.now()] });
      if (this.db.changes() === 0) return { applied: false, tables: [], cleared: 0, bytes: 0 };
      const kept = `PostID NOT IN (SELECT ID FROM Posts WHERE IsFavorite)
        AND PostID NOT IN (SELECT PostID FROM Highlights WHERE PostID IS NOT NULL AND TrashedAt IS NULL)`;
      let cleared = 0;
      let bytes = 0;
      if (transcripts) {
        bytes += Number(this.db.selectValue(`SELECT coalesce(sum(length(CAST(Transcript AS BLOB))), 0) FROM PostBodies WHERE Transcript IS NOT NULL AND ${kept}`)) || 0;
        this.db.exec(`UPDATE PostBodies SET Transcript = NULL WHERE Transcript IS NOT NULL AND ${kept}`);
        cleared += this.db.changes();
      }
      if (wholeText) {
        const read = `${kept} AND PostID IN (SELECT ID FROM Posts WHERE NOT IsUnread)`;
        bytes += Number(this.db.selectValue(`SELECT coalesce(sum(length(CAST(FullContent AS BLOB))), 0) FROM PostBodies WHERE FullContent IS NOT NULL AND ${read}`)) || 0;
        this.db.exec(`UPDATE PostBodies SET FullContent = NULL WHERE FullContent IS NOT NULL AND ${read}`);
        cleared += this.db.changes();
        this.db.exec(`DELETE FROM OfflineCopies WHERE Reason = 'Cache' AND Kind = 'Text' AND PostID NOT IN (SELECT PostID FROM PostBodies WHERE FullContent IS NOT NULL)
          AND PostID IN (SELECT ID FROM Posts WHERE NOT IsUnread)`);
      }
      return { applied: true, tables: cleared ? ['PostBodies', 'Posts', 'OfflineCopies'] : [], cleared, bytes };
    });
    // The pages freed go back to the device.
    if (out.cleared) { try { this.db.exec('VACUUM'); } catch { /* the room comes back as the library grows into it */ } }
    return out;
  }

  /* ------------------------------------------------------------------ the logbook */

  logEvent(/** @type {string} */ code, /** @type {any} */ params, /** @type {any} */ extra) { this.log.event(code, params, extra); return { applied: true, tables: ['Logs'] }; }
  logProblem(/** @type {string} */ code, /** @type {any} */ params, /** @type {any} */ extra) { const id = this.log.problem(code, params, extra); return { applied: true, tables: ['Logs', 'Problems'], id }; }
  logClear(/** @type {string} */ signal, /** @type {any} */ extra) { this.log.clear(signal, extra); return { applied: true, tables: ['Logs', 'Problems'] }; }
  logRequest(/** @type {any} */ details) { this.log.request(details); return { applied: true, tables: ['Requests'] }; }
  logDismiss(/** @type {number} */ problemId) { this.log.dismiss(problemId); return { applied: true, tables: ['Logs', 'Problems'] }; }
  logPurge(/** @type {any} */ opts) { this.log.purge(opts ?? {}); return { applied: true, tables: ['Logs', 'Problems', 'Requests'] }; }
  /** The requests log emptied (Settings, Privacy; 0.18.2): the developer log keeps its entries. */
  logClearRequests() { this.db.exec('DELETE FROM Requests'); return { applied: true, tables: ['Requests'] }; }
  /** What to record (0.14.3): the Logs setting's lowest level, kept for the logbook a snapshot starts again. */
  logRecord(/** @type {string} */ record) { this.record = record; this.log.setRecord(record); return { record }; }

  /* ------------------------------------------------------------------ backups (0.2.5, 0.2.7) */

  /**
   * Every synced row of the tables asked for, with links as keys and parts folded in, so
   * the rows can be put into another library through the merge.
   * @param {string[]} tables
   */
  dump(tables) {
    /** @type {Record<string, Record<string, unknown>[]>} */ const out = {};
    for (const t of tables) {
      const spec = this.profile.spec[t];
      if (!spec) continue;
      const cols = [...columnsOf(t, this.profile.spec).keys()].filter((c) => c !== 'present');
      const own = cols.filter((c) => !c.includes('.'));
      const parts = cols.filter((c) => c.includes('.'));
      const refs = spec.refs ?? {};
      const select = own.map((c) => (refs[c] ? `(SELECT Key FROM ${refs[c]} r WHERE r.ID = t.${c}) AS "${c}"` : `t.${c} AS "${c}"`));
      let from = `${t} t`;
      // One alias per part: version 2's items have seven (db/v2/sync-spec.js).
      Object.entries(spec.parts ?? {}).forEach(([part, col], n) => { from += ` LEFT JOIN ${part} p${n} ON p${n}.${col} = t.ID`; for (const c of parts.filter((x) => x.startsWith(`${part}.`))) select.push(`p${n}.${c.split('.')[1]} AS "${c}"`); });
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
  // (sentSeq); SyncApplied how far it has applied each device's log, its own included:
  // after loading a snapshot that holds less of this device's log than it has sent, its own
  // log files bring the rest.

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
    const rows = /** @type {{ Seq: number, Change: string }[]} */ (this.db.selectObjects(`SELECT Seq, Change FROM SyncOutbox WHERE Seq > ? AND ${NOT_HELD} ORDER BY Seq LIMIT ?`, [sent, limit]));
    if (!rows.length) return null;
    const known = (/** @type {any} */ c) => {
      if (c.o !== 'put' || !c.v || !this.profile.spec[c.t]) return c;
      const columns = columnsOf(c.t, this.profile.spec);
      return Object.keys(c.v).every((k) => columns.has(k)) ? c : { ...c, v: Object.fromEntries(Object.entries(c.v).filter(([k]) => columns.has(k))) };
    };
    return { first: sent + 1, last: rows[rows.length - 1].Seq, changes: rows.map((r) => known(JSON.parse(r.Change))), seqs: rows.map((r) => r.Seq) };
  }

  /**
   * Changes up to `last` are in the folder: their outbox rows go. This device's own log
   * counts as applied that far too, unless it's still reading part of it back after loading
   * a snapshot (spike 2).
   * @param {number} last
   */
  markSent(last) {
    this.ensureOpen();
    this.tx(() => {
      const before = this.sentSeq();
      const sent = Math.max(last, before);
      this.db.exec({ sql: `DELETE FROM SyncOutbox WHERE Seq <= ? AND ${NOT_HELD}`, bind: [sent] });
      this.setState('sentSeq', sent);
      if (this.applied(this.deviceId) >= before) this.db.exec({ sql: 'INSERT OR REPLACE INTO SyncApplied (DeviceID, Seq) VALUES (?, ?)', bind: [this.deviceId, sent] });
    });
  }

  /** @param {string} device */
  applied(device) { this.ensureOpen(); return Number(this.db.selectValue('SELECT Seq FROM SyncApplied WHERE DeviceID = ?', [device]) ?? 0); }

  appliedAll() {
    this.ensureOpen();
    return Object.fromEntries(this.db.selectObjects('SELECT DeviceID, Seq FROM SyncApplied').map((/** @type {any} */ r) => [r.DeviceID, r.Seq]));
  }

  /** Whether this library has applied anything from another device: a new device starts from a snapshot. */
  hasApplied() { this.ensureOpen(); return Number(this.db.selectValue('SELECT count(*) FROM SyncApplied WHERE DeviceID <> ? AND Seq > 0', [this.deviceId])) > 0; }

  /**
   * One log file from another device, numbered up to `last`, whole or not at all. Every
   * change is checked before any applies, so a change from a newer version refuses the
   * file (NewerVersion); one that won't apply undoes the file (DamagedFile).
   * @param {string} device
   * @param {number} last
   * @param {unknown[]} changes
   * @param {{ first?: number, seqs?: number[], seen?: Record<string, string> }} [info] what the file's header says (R16)
   */
  applyLog(device, last, changes, info = {}) {
    this.ensureOpen();
    return this.tx(() => {
      const before = this.applied(device);
      if (before >= last) return { applied: false, tables: /** @type {string[]} */ ([]) };
      for (const c of changes) checkChange(c, this.profile.spec);
      const tables = new Set(['SyncClock']);
      // What the file says about itself (R16): each change's number, so a change applied
      // before (a file read again) is told from a new one, and what its writer had seen.
      const seqs = Array.isArray(info.seqs) && info.seqs.length === changes.length ? info.seqs
        : Number.isInteger(info.first) && last - Number(info.first) + 1 === changes.length ? changes.map((_, i) => Number(info.first) + i) : null;
      const seen = info.seen && typeof info.seen === 'object' ? /** @type {Record<string, string>} */ (info.seen) : null;
      let newest = '';
      const held = this.heldKinds();
      for (const [i, c] of /** @type {[number, any][]} */ ([...changes.entries()])) {
        this.clock.observe(c.h);
        if (c.h > newest) newest = c.h;
        // A kind this device keeps to itself: kept as it came, merged when it's back on.
        const kind = held.size ? kindOf(c, this.rowTab(c)) : null;
        if (kind && held.has(kind)) {
          this.db.exec({ sql: 'INSERT INTO SyncHeldIn (Kind, Stamp, Change) VALUES (?, ?, ?)', bind: [kind, c.h, JSON.stringify(c)] });
          continue;
        }
        const watched = c.o === 'set' && COUNTED[c.t] ? this.watchClashes(c) : null;
        try { this.merger.apply(c); } catch (e) {
          throw new DamagedFile(`a change to ${c.t} ${c.k ?? ''} couldn't be applied: ${/** @type {any} */ (e)?.message ?? e}`);
        }
        for (const t of /** @type {string[]} */ (touches(this.profile).get(c.t))) tables.add(t);
        if (watched?.length && this.noteClashes(c, watched, { isNew: seqs ? seqs[i] > before : null, seenMine: seen ? String(seen[this.deviceId] ?? '') : null })) tables.add('Conflicts');
      }
      if (newest) this.db.exec({ sql: 'INSERT INTO SyncSeen (DeviceID, Stamp) VALUES (?, ?) ON CONFLICT (DeviceID) DO UPDATE SET Stamp = max(Stamp, excluded.Stamp)', bind: [device, newest] });
      this.db.exec({ sql: 'INSERT OR REPLACE INTO SyncApplied (DeviceID, Seq) VALUES (?, ?)', bind: [device, last] });
      this.setState('clock', JSON.stringify(this.clock.state()));
      return { applied: true, tables: [...tables] };
    });
  }

  /** A new stamp from this device's clock, kept: a snapshot's name. */
  newStamp() {
    this.ensureOpen();
    const h = this.clock.tick();
    this.setState('clock', JSON.stringify(this.clock.state()));
    return h;
  }

  /* ------------------------------------------------------------------ the horizon */

  // Old stamps go once every device has every change older than the library's horizon
  // (docs/sync.md, "Cleaning up"; sync/merge.js, prune). Each device can vouch for its own
  // log: every change it will still send has a stamp above its sending floor, the lowest
  // stamp waiting in its outbox, or its clock if none is. Its device file reports the floor
  // each time it's written, with how much it had sent then (checkpoint()), so any device
  // can work out, from how far it has applied another's log, a stamp below which it has
  // every change that device made (sync/syncer.js, horizon).

  /** The stamp below which this device will never send another change. */
  sendFloor() {
    this.ensureOpen();
    const clock = encode(this.clock.ms, this.clock.counter, '');
    const waiting = this.db.selectValue("SELECT min(json_extract(Change, '$.h')) FROM SyncOutbox");
    return waiting && waiting < clock ? String(waiting) : clock;
  }

  /**
   * This device's sending floors, newest last, as [sent, floor]: once it had sent `sent`
   * changes, every later one has a stamp above `floor`. A new one is added each time the
   * device file is written.
   * @returns {[number, string][]}
   */
  checkpoint() {
    const floors = /** @type {[number, string][]} */ (parse(this.state('floors')) ?? []);
    const next = /** @type {[number, string]} */ ([this.sentSeq(), this.sendFloor()]);
    const last = floors.at(-1);
    if (!last || last[0] !== next[0] || last[1] !== next[1]) {
      floors.push(next);
      while (floors.length > FLOORS_KEPT) floors.shift();
      this.setState('floors', JSON.stringify(floors));
    }
    return floors;
  }

  /** The horizon this library's stamps were last pruned to. */
  pruned() { this.ensureOpen(); return this.merger.horizon ?? ''; }

  /** Drops stamps older than the library's horizon (sync/merge.js). Returns whether it did. @param {string} horizon */
  prune(horizon) {
    this.ensureOpen();
    // Never past a change held here, either way: once merged or sent, it must still count as
    // made when it was (What syncs, as switches).
    for (const held of [this.db.selectValue('SELECT min(Stamp) FROM SyncHeldIn'), this.db.selectValue("SELECT min(json_extract(Change, '$.h')) FROM SyncOutbox WHERE Coalesce LIKE 'held:%'")]) {
      if (held && horizon > held) horizon = String(held);
    }
    if (!horizon || horizon <= this.merger.horizon) return false;
    this.tx(() => this.merger.prune(horizon));
    return true;
  }

  /**
   * Gives waiting changes older than `before` new stamps, in order, so devices that have
   * pruned past them still take them: a device that joins with changes made before it
   * connected, or that was away while the library's horizon passed its changes. Nobody has
   * seen the old stamps, so this is the same as having made them now. Returns how many.
   * @param {string} before
   */
  restamp(before) {
    this.ensureOpen();
    if (!before) return 0;
    const rows = /** @type {{ Seq: number, Change: string }[]} */ (this.db.selectObjects("SELECT Seq, Change FROM SyncOutbox WHERE json_extract(Change, '$.h') < ? ORDER BY Seq", [before]));
    if (!rows.length) return 0;
    this.tx(() => this.restampIn(this.db, this.merger, rows));
    return rows.length;
  }

  /**
   * @param {any} db the library the outbox rows are in
   * @param {Merger} merger its merge
   * @param {{ Seq: number, Change: string }[]} rows
   */
  restampIn(db, merger, rows) {
    for (const r of rows) {
      const old = JSON.parse(r.Change);
      const change = { ...old, h: this.clock.tick() };
      // A delete keeps the oldest stamp that reached its row (rule 7): this one, now newer.
      if (change.o === 'del') for (const k of change.ks ?? [change.k]) db.exec({ sql: "UPDATE SyncClock SET Stamp = ? WHERE TableName = ? AND Key = ? AND Field = '~' AND Stamp = ?", bind: [change.h, change.t, k, old.h] });
      merger.apply(change);
      db.exec({ sql: 'UPDATE SyncOutbox SET Change = ? WHERE Seq = ?', bind: [JSON.stringify(change), r.Seq] });
    }
    db.exec({ sql: "INSERT OR REPLACE INTO SyncState (Key, Value) VALUES ('clock', ?)", bind: [JSON.stringify(this.clock.state())] });
  }

  /* ------------------------------------------------------------------ snapshots (docs/sync.md, "New devices") */

  schema() { return Number(this.db.selectValue('PRAGMA user_version')); }

  /**
   * Makes a snapshot of this library: VACUUM INTO a new file, emptied of everything that
   * belongs to this device (sync/snapshot.js) and compacted. Returns how far it includes
   * each device's log, its horizon, and its bytes, read a megabyte at a time as they're
   * sent; close() lets the file go. Null when snapshots can't be made here, or while this
   * device has changes waiting: a snapshot holds only what the folder's logs hold.
   */
  snapshotOut({ backup = false } = {}) {
    this.ensureOpen();
    if (!this.files) return null;
    // A backup is what this device has, sent or not; a snapshot only what the folder's logs hold.
    if (!backup && Number(this.db.selectValue('SELECT count(*) FROM SyncOutbox'))) return null;
    // Nor while it keeps a kind to itself: its copy of that kind isn't everyone's.
    if (!backup && (this.heldKinds().size || Number(this.db.selectValue('SELECT count(*) FROM SyncHeldIn')))) return null;
    const files = this.files;
    const name = 'snapshot-out.db';
    files.remove(name);
    this.db.exec(`VACUUM INTO '${files.path(name)}'`);
    const copy = files.open(name);
    this.copies.add(copy);
    let open = true;
    const close = () => {
      if (!open) return;
      open = false;
      this.copies.delete(copy);
      copy.close();
      files.remove(name);
    };
    try {
      copy.exec('PRAGMA journal_mode = MEMORY'); // a copy: it needs no journal of its own
      this.profile.cleanSnapshot(copy);
      // A device that starts from this snapshot has seen every change of this device's up
      // to now: its own log files will say so (R16).
      copy.exec({ sql: 'INSERT OR REPLACE INTO SyncSeen (DeviceID, Stamp) VALUES (?, ?)', bind: [this.deviceId, this.newStamp()] });
    } catch (e) { close(); throw e; }
    const vector = Object.fromEntries(copy.selectObjects('SELECT DeviceID, Seq FROM SyncApplied').map((/** @type {any} */ r) => [r.DeviceID, r.Seq]));
    const horizon = String(copy.selectValue("SELECT Stamp FROM SyncClock WHERE TableName = '*' AND Key = '*' AND Field = 'horizon'") ?? '');
    const pageSize = Number(copy.selectValue('PRAGMA page_size'));
    const pageCount = Number(copy.selectValue('PRAGMA page_count'));
    const per = Math.max(1, Math.floor((1 << 20) / pageSize));
    const self = this;
    const count = (/** @type {string} */ sql) => Number(copy.selectValue(sql) ?? 0);
    const counts = {
      sources: count('SELECT count(*) FROM Feeds WHERE TrashedAt IS NULL'),
      items: count('SELECT count(*) FROM Posts WHERE NOT InTrash'),
      favorites: count('SELECT count(*) FROM Posts WHERE IsFavorite AND TrashedAt IS NULL'),
      tasks: count('SELECT count(*) FROM Tasks WHERE TrashedAt IS NULL'),
      journal: count('SELECT count(*) FROM JournalEntries WHERE TrashedAt IS NULL'),
    };
    return {
      vector, horizon, counts, schema: Number(copy.selectValue('PRAGMA user_version')), bytes: pageSize * pageCount,
      /** The file's bytes, read from it a megabyte at a time (sqlite_dbpage). */
      async* pages() {
        for (let first = 1; first <= pageCount; first += per) {
          if (!open || self.closed) throw new Closed();
          /** @type {Uint8Array[]} */ const rows = copy.selectValues('SELECT data FROM sqlite_dbpage WHERE pgno >= ? AND pgno < ? ORDER BY pgno', [first, first + per]);
          const out = new Uint8Array(rows.reduce((n, r) => n + r.length, 0));
          let at = 0;
          for (const r of rows) { out.set(r, at); at += r.length; }
          yield out;
        }
      },
      close,
    };
  }

  /**
   * Writes a snapshot's bytes, as they arrive, into a file beside the library. Nothing in
   * the library changes yet. @param {AsyncIterable<Uint8Array>} bytes
   */
  async snapshotIn(bytes) {
    this.ensureOpen();
    if (!this.files) throw new Error('Snapshots can\'t be loaded here.');
    const name = 'snapshot-in.db';
    this.files.remove(name);
    const it = bytes[Symbol.asyncIterator]();
    try {
      await this.files.write(name, async () => { const { value, done } = await it.next(); return done ? undefined : value; });
    } catch (e) {
      this.files.remove(name);
      throw /** @type {any} */ (e)?.name === 'DamagedFile' || /** @type {any} */ (e)?.name === 'WrongPassphrase' ? e : new DamagedFile(`the snapshot isn't a database: ${/** @type {any} */ (e)?.message ?? e}`);
    }
    return name;
  }

  /**
   * Replaces this library with the snapshot snapshotIn() wrote, keeping what belongs to this
   * device: its changes not yet sent (applied again on top, in order, with new stamps if the
   * snapshot's horizon has passed them), its sync state, settings, Logs, offline items and
   * request ids, and its feeds' fetching state, all moved to the snapshot's numbering.
   *
   * The snapshot is checked first: exactly a Seymour library (db/file-check.js), brought up
   * to date if it's from an older version. Its running totals are counted, and everything
   * of this device's is put in it. Only then does it replace the library, in one step
   * (SQLite's backup, a single transaction), with no wait in between, so nothing this device
   * does meanwhile is lost and no tab ever sees half of it. The library's own file is
   * never removed: until that step commits, it is exactly as it was. The search indexes are
   * built afterward, a piece at a time (buildSearch()).
   * @param {string} name what snapshotIn() returned
   * @param {{ before?: string, fresh?: boolean }} [about] before: give waiting changes older than this new stamps too (the library's horizon as other devices have pruned it); fresh: a restored backup, so nothing waiting is kept and this device starts again as one that never synced
   * @returns {{ kept: number, restamped: number }}
   */
  replaceLibrary(name, { before = '', fresh = false } = {}) {
    const deep = fresh; // a backup, opened rarely: every page and every link between rows checked too
    this.ensureOpen();
    const files = /** @type {LibraryFiles} */ (this.files);
    const next = files.open(name);
    try {
      const check = checkAndUpgrade(files.sqlite3, next, { schema: files.schema, deep });
      if (!check.ok) {
        if (check.reason === 'newer') throw new NewerVersion(check.problems.join('; '));
        throw new DamagedFile(`the snapshot isn't exactly a Seymour library: ${check.problems.slice(0, 3).join('; ')}`);
      }
      next.exec('PRAGMA journal_mode = MEMORY'); // a file on its way in: it needs no journal of its own
      const size = Number(this.db.selectValue('PRAGMA page_size'));
      if (Number(next.selectValue('PRAGMA page_size')) !== size) next.exec(`PRAGMA page_size = ${size}; VACUUM`);
      next.exec('PRAGMA foreign_keys = ON');
      next.exec('BEGIN');
      try {
        this.profile.rebuildTotals(next);
        next.exec(this.profile.searchReset);
        next.exec('COMMIT');
      } catch (e) { next.exec('ROLLBACK'); throw e; }
      // From here to the swap, nothing waits: no change made here can fall between them.
      const kept = this.carryOver(next, before, fresh);
      this.swap(next);
      return kept;
    } finally {
      next.close();
      files.remove(name);
    }
  }

  /**
   * Puts what belongs to this device into the snapshot that will replace its library.
   * @param {any} next the snapshot, opened
   * @param {string} before
   * @param {boolean} [fresh] replaceLibrary's
   */
  carryOver(next, before, fresh = false) {
    const old = this.db;
    const stmt = (/** @type {any} */ db, /** @type {string} */ sql) => db.prepare(sql);
    const P = this.profile;
    const keyOf = { Feeds: stmt(old, `SELECT Key FROM ${P.sources} WHERE ID = ?`), Posts: stmt(old, 'SELECT Key FROM Posts WHERE ID = ?') };
    const idOf = { Feeds: stmt(next, `SELECT ID FROM ${P.sources} WHERE Key = ?`), Posts: stmt(next, 'SELECT ID FROM Posts WHERE Key = ?') };
    const one = (/** @type {any} */ s, /** @type {unknown} */ v) => { try { s.bind([v]); return s.step() ? s.get(0) : null; } finally { s.reset(true); } };
    /** This device's number for a feed or item, in the snapshot's numbering; null if it isn't there. */
    const moved = (/** @type {'Feeds' | 'Posts'} */ t, /** @type {unknown} */ id) => {
      if (id == null) return null;
      const key = one(keyOf[t], id);
      return key == null ? null : one(idOf[t], key);
    };
    /** @param {string} table @param {(row: any) => any} [fix] a row to insert, or null to leave it out */
    const copy = (table, fix = (r) => r) => {
      const rows = old.selectObjects(`SELECT * FROM ${table}`);
      if (!rows.length) return;
      const cols = Object.keys(rows[0]);
      const insert = next.prepare(`INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`);
      try {
        for (const r of rows) { const row = fix(r); if (row) insert.bind(cols.map((c) => row[c] ?? null)).stepReset(); }
      } finally { insert.finalize(); }
    };
    const at = this.now();
    /** Feed and item numbers in a log row, moved; a problem about something not in the snapshot ends. */
    const logRow = (/** @type {any} */ r) => {
      const out = { ...r, [P.sourceColumn]: moved('Feeds', r[P.sourceColumn]), PostID: moved('Posts', r.PostID) };
      if (typeof r.Subject === 'string') {
        const m = /^(feed|item):(\d+)$/.exec(r.Subject);
        if (m) {
          const id = moved(m[1] === 'feed' ? 'Feeds' : 'Posts', Number(m[2]));
          out.Subject = id == null ? `${m[1]}:gone-${m[2]}` : `${m[1]}:${id}`;
          if (id == null && r.ResolvedAt == null) Object.assign(out, { ResolvedAt: at, ResolvedBy: 'Seymour' });
        }
      }
      return out;
    };
    const waiting = fresh ? [] : /** @type {{ Seq: number, Change: string, Coalesce: string | null }[]} */ (old.selectObjects('SELECT Seq, Change, Coalesce FROM SyncOutbox ORDER BY Seq'));
    const sequence = fresh ? 0 : Number(old.selectValue("SELECT seq FROM sqlite_sequence WHERE name = 'SyncOutbox'") ?? 0);
    let restamped = 0;
    next.exec('BEGIN');
    try {
      copy('SyncState');
      copy('SyncHeldIn');
      copy('DeviceSettings');
      copy('AppliedRequests');
      copy('Imports');
      copy('Problems', logRow);
      copy('Logs', logRow);
      copy('Requests', logRow);
      copy(P.offline, (r) => { const PostID = moved('Posts', r.PostID); return PostID == null ? null : { ...r, PostID }; });
      // Offline files are named by their copy's number, so the numbering carries on from
      // this device's own: a new copy never takes the number of one left out above, whose
      // file waits for the next sweep (core/offline-manager.js).
      next.exec({ sql: 'DELETE FROM sqlite_sequence WHERE name = ?', bind: [P.offline] });
      next.exec({ sql: 'INSERT INTO sqlite_sequence (name, seq) VALUES (?, ?)', bind: [P.offline, Number(old.selectValue('SELECT coalesce(max(seq), 0) FROM sqlite_sequence WHERE name = ?', [P.offline]) ?? 0)] });
      // Each feed's fetching state, by key.
      const feedState = next.prepare(`UPDATE ${P.sources} SET ${P.sourceState.map((c) => `${c} = ?`).join(', ')} WHERE Key = ?`);
      try {
        for (const f of old.selectArrays(`SELECT ${P.sourceState.join(', ')}, Key FROM ${P.sources}`)) feedState.bind(f).stepReset();
      } finally { feedState.finalize(); }
      // The waiting changes, under the same numbers, and the numbering carries on from this device's own.
      const outbox = next.prepare('INSERT INTO SyncOutbox (Seq, Change, Coalesce) VALUES (?, ?, ?)');
      try { for (const w of waiting) outbox.bind([w.Seq, w.Change, w.Coalesce]).stepReset(); } finally { outbox.finalize(); }
      next.exec({ sql: "DELETE FROM sqlite_sequence WHERE name = 'SyncOutbox'" });
      next.exec({ sql: "INSERT INTO sqlite_sequence (name, seq) VALUES ('SyncOutbox', ?)", bind: [fresh ? 0 : Math.max(sequence, Number(this.state('sentSeq') ?? 0), ...waiting.map((w) => w.Seq))] });
      // The clock goes past everything in the snapshot; changes the snapshot's horizon has
      // passed get new stamps; then every waiting change applies on top, in order.
      const newest = next.selectValue("SELECT max(Stamp) FROM SyncClock WHERE TableName <> '*' AND Stamp <> ''");
      if (newest) this.clock.observe(String(newest));
      const merger = new Merger(next, P.spec);
      try {
        const horizon = merger.horizon > before ? merger.horizon : before;
        const stale = waiting.filter((w) => JSON.parse(w.Change).h < horizon);
        restamped = stale.length;
        this.restampIn(next, merger, stale);
        for (const w of waiting) if (!stale.includes(w)) merger.apply(JSON.parse(w.Change));
      } finally { merger.close(); }
      const set = (/** @type {string} */ key, /** @type {unknown} */ value) => next.exec({ sql: 'INSERT OR REPLACE INTO SyncState (Key, Value) VALUES (?, ?)', bind: [key, value] });
      set('clock', JSON.stringify(this.clock.state()));
      if (fresh) {
        // As a device that never synced: nothing sent, nothing applied from anyone, and the
        // first library it connects to gets a snapshot of what it has (no log holds it).
        next.exec("DELETE FROM SyncState WHERE Key IN ('sentSeq', 'syncLibrary', 'published', 'encryptedFor', 'unlockedFrom', 'syncDevices', 'removedBy', 'awaitingRestore', 'restoring')");
        next.exec('DELETE FROM SyncApplied');
        set('snapshotWanted', 1);
      }
      set('localTotals', `${LOCAL_TOTALS} ${Intl.DateTimeFormat().resolvedOptions().timeZone}`); // counted just now
      set('searchFrom', 0);
      next.exec('COMMIT');
    } catch (e) {
      next.exec('ROLLBACK');
      throw e;
    } finally {
      for (const s of [...Object.values(keyOf), ...Object.values(idOf)]) s.finalize();
    }
    return { kept: waiting.length, restamped };
  }

  /**
   * Copies the snapshot over the library in one transaction (SQLite's backup API). If it
   * fails, the library is as it was. Either way the library's statements, merge, clock and
   * logbook start again on what's there.
   * @param {any} next
   */
  swap(next) {
    for (const e of this.prepared.values()) e.stmt.finalize();
    this.prepared.clear();
    this.merger.close();
    const { capi } = /** @type {LibraryFiles} */ (this.files).sqlite3;
    let rc = -1;
    let finished = -1;
    try {
      const backup = capi.sqlite3_backup_init(this.db.pointer, 'main', next.pointer, 'main');
      if (!backup) throw new Error(`Couldn't start replacing the library: ${capi.sqlite3_errmsg(this.db.pointer)}`);
      rc = capi.sqlite3_backup_step(backup, -1);
      finished = capi.sqlite3_backup_finish(backup);
      if (rc !== capi.SQLITE_DONE || finished !== 0) throw new Error(`Couldn't replace the library (${capi.sqlite3_js_rc_str?.(rc) ?? rc})`);
      try { this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch { /* a library in memory has no log to fold in */ }
    } finally {
      this.merger = new Merger(this.db, this.profile.spec);
      this.clock = this.loadClock();
      this.log = new Logbook(this.db, { now: this.now, record: this.record, sourceColumn: this.profile.sourceColumn });
    }
  }

  /**
   * Builds the search indexes again after a snapshot loads, a piece at a time, until
   * they're whole: the worker calls it between other requests until it says it's done.
   * Changes meanwhile keep their own items' entries current (the schema's triggers), and
   * building an item again is harmless.
   * @returns {boolean} whether there's more to build
   */
  buildSearch() {
    if (this.closed) return false;
    const from = this.state('searchFrom');
    if (from == null) return false;
    const start = Number(from);
    const to = Number(this.db.selectValue('SELECT ID FROM Posts WHERE ID > ? ORDER BY ID LIMIT 1 OFFSET ?', [start, SEARCH_BATCH - 1]) ?? Number.MAX_SAFE_INTEGER);
    this.tx(() => {
      this.profile.searchBatch(this.db, start, to, to === Number.MAX_SAFE_INTEGER);
      if (to === Number.MAX_SAFE_INTEGER) {
        this.db.exec("DELETE FROM SyncState WHERE Key = 'searchFrom'");
      } else {
        this.setState('searchFrom', to);
      }
    });
    return to !== Number.MAX_SAFE_INTEGER;
  }

  /**
   * Builds the search indexes in the background, a piece at a time with other requests in
   * between, when a snapshot has loaded (or the library reopens before they were done).
   * @returns {Promise<void> | null} when they're whole
   */
  buildSearchSoon() {
    if (this.searching || this.closed || this.state('searchFrom') == null) return this.searching;
    this.searching = (async () => {
      try { while (this.buildSearch()) await new Promise((r) => setTimeout(r, 0)); } finally { this.searching = null; }
    })();
    return this.searching;
  }

  /* ------------------------------------------------------------------ connecting */

  /**
   * Where this device syncs, or null: the library's folder, its id, and how to name it.
   * @returns {{ library: string, libraryId: string, provider: string, where: string, deviceName: string, connectedAt: number, locked?: boolean } | null}
   */
  syncConfig() { return parse(this.state('syncFolder')); }

  /** Whether this device has sent or applied anything in the library it syncs. */
  hasSynced() {
    return this.sentSeq() > 0 || Number(this.db.selectValue('SELECT count(*) FROM SyncApplied WHERE DeviceID <> ?', [this.deviceId])) > 0;
  }

  /**
   * The key that opens this library's files, or null for one that isn't locked. A locked
   * library this device holds no key for (or an older key for) is refused as locked: the
   * Sync settings ask for the passphrase. A key kept for a library whose library.json no
   * longer says it's locked is still used, so a file changed by someone with access to the
   * folder can't make this device accept files anyone could have written; unless
   * library.json carries the proof, made with that key, that a device holding it removed
   * the passphrase (sync/codec.js removalProof). Then the key is kept only to open the
   * files written before (oldLibraryKey).
   * @param {any} info library.json
   */
  async libraryKey(info) {
    const key = await this.keys.get(info.id);
    if (!info.encryption) {
      const keyId = this.state('keyId');
      if (!key || !keyId) return null;
      if (info.unlocked?.keyId !== keyId || !(await checkRemovalProof(key, info.id, info.unlocked))) return key;
      this.ensureOpen();
      const config = this.syncConfig();
      this.tx(() => {
        this.setState('unlockedFrom', keyId);
        this.db.exec("DELETE FROM SyncState WHERE Key = 'keyId'");
        if (config) this.setState('syncFolder', JSON.stringify({ ...config, locked: false }));
        this.log.event('sync.passphrase-removed', {});
      });
      return null;
    }
    if (!key || this.state('keyId') !== info.encryption.keyId) throw new LibraryRefused('locked', 'the library is locked with a passphrase');
    return key;
  }

  /**
   * Connects to the library in a place (a folder on this computer), making one if there's
   * none: Personal if it's there, otherwise the first. A new library is locked if a
   * passphrase is given; a locked one needs its passphrase, which unlocks its key here. A
   * device that has synced with one library can't switch to another yet: its changes
   * already sent there would never reach the new one (docs/sync.md "For Phase 3").
   * @param {import('../sync/folder.js').Place} place
   * @param {{ provider: string, deviceName?: string, passphrase?: string, name?: string }} how provider: how the Logs name it ("Dropbox folder"); name: a new library's (Personal unless given)
   */
  async syncConnect(place, { provider, deviceName = 'This device', passphrase = '', name: newName = '' }) {
    try {
      const libraries = await place.listLibraries();
      /** @type {{ key: CryptoKey, keyId: string } | null} */ let made = null;
      const opening = (/** @type {string} */ n) => openLibraryFolder(place.library(n), {
        name: n, now: this.now,
        lock: passphrase ? async (/** @type {string} */ id) => { const l = await lockLibrary(passphrase, id); made = { key: l.key, keyId: l.encryption.keyId }; return l.encryption; } : null,
      });
      // The first library there (Personal first), as always. One this version can't use at
      // all (an early test version's, or a folder that isn't Seymour's) is left as it is and
      // the next is tried, then a new library is made beside them under the name given (or
      // the next free one), as Connect a cloud's look at the place already said (peekPlace).
      // One a newer version made still stops here, so a library is never split in two.
      const order = [...libraries.filter((l) => l.name === FIRST_LIBRARY), ...libraries.filter((l) => l.name !== FIRST_LIBRARY)].map((l) => l.name);
      let name = '';
      let info = null;
      for (const n of order) {
        try { info = await opening(n); name = n; break; } catch (e) {
          if (!(e instanceof LibraryRefused) || (e.code !== 'old-format' && e.code !== 'not-seymour')) throw e;
        }
      }
      if (!info) {
        const taken = new Set(libraries.map((l) => l.name.toLowerCase()));
        const fresh = libraryNameOf(newName);
        name = fresh;
        for (let n = 2; taken.has(name.toLowerCase()); n += 1) name = `${fresh} ${n}`;
        info = await opening(name);
      }
      this.ensureOpen();
      const before = this.state('syncLibrary');
      if (before && before !== info.id && this.hasSynced()) throw new LibraryRefused('other-library', 'this device already syncs another library');
      /** @type {{ key: CryptoKey, keyId: string } | null} */ let unlocked = made;
      if (info.encryption && (!unlocked || /** @type {any} */ (unlocked).keyId !== info.encryption.keyId)) {
        const held = await this.keys.get(info.id);
        if (held && this.state('keyId') === info.encryption.keyId) unlocked = { key: held, keyId: info.encryption.keyId };
        else if (!passphrase) throw new LibraryRefused('locked', 'the library is locked with a passphrase');
        else unlocked = { key: await unlockLibrary(passphrase, info.id, info.encryption), keyId: info.encryption.keyId };
      }
      if (unlocked) await this.keys.set(info.id, unlocked.key);
      this.ensureOpen();
      const config = { library: name, libraryId: info.id, provider, where: `${place.where}/${name}`, deviceName, connectedAt: this.now(), locked: !!info.encryption };
      this.tx(() => {
        this.setState('syncLibrary', info.id);
        this.setState('syncFolder', JSON.stringify(config));
        if (unlocked) this.setState('keyId', unlocked.keyId);
        this.db.exec("DELETE FROM SyncState WHERE Key IN ('syncError', 'connectLocked', 'removedBy', 'unlockedFrom', 'restoring')");
        // The library's epoch (docs/sync.md, "Restoring a backup"): a device back in a library
        // restored since it last synced there starts again from the restored one. ('epoch'
        // outlives Disconnect for this.)
        const epoch = Number(info.epoch) || 0;
        if (before === info.id && this.hasSynced() && epoch > Number(this.state('epoch') ?? 0)) this.restartEpoch(epoch, info.restored ?? null);
        else { this.setState('epoch', epoch); this.db.exec("DELETE FROM SyncState WHERE Key = 'awaitingRestore'"); }
        this.log.event('sync.connected', { provider, library: name });
      });
      this.syncer = null;
      return { applied: true, tables: ['SyncState', 'Logs'], connected: true, library: name, locked: !!info.encryption };
    } catch (e) {
      if (this.closed) return { applied: false, tables: [], connected: false };
      const error = syncError(e);
      // The place chosen holds a locked library: the Sync settings ask for its passphrase,
      // then connect again (connectLocked, until it connects or the person chooses another).
      if (error.code === 'locked' || (error.code === 'wrong-passphrase' && this.state('connectLocked'))) {
        this.setState('connectLocked', JSON.stringify({ provider, at: this.now() }));
        return { applied: true, tables: ['SyncState'], connected: false, error };
      }
      return { applied: false, tables: [], connected: false, error };
    }
  }

  /** The key a library was locked with before a device removed its passphrase, for its files from then. @param {any} info library.json */
  async oldLibraryKey(info) {
    if (info.encryption || !this.state('unlockedFrom')) return null;
    return (await this.keys.get(info.id)) ?? null;
  }

  /** Stops syncing; this device keeps its library, the folder keeps its files. The library's key goes. */
  syncDisconnect() {
    const config = this.syncConfig();
    if (!config) {
      if (!this.state('connectLocked')) return { applied: false, tables: [] };
      this.db.exec("DELETE FROM SyncState WHERE Key = 'connectLocked'"); // choosing another place instead
      return { applied: true, tables: ['SyncState'] };
    }
    this.keys.remove(config.libraryId).catch(() => {});
    this.tx(() => {
      this.db.exec("DELETE FROM SyncState WHERE Key IN ('syncFolder', 'syncedAt', 'syncError', 'keyId', 'syncDevices', 'unlockedFrom', 'awaitingRestore', 'restoring')");
      for (const id of this.db.selectValues("SELECT ID FROM Problems WHERE ResolvedAt IS NULL AND Source = 'Sync'")) this.log.close(id);
      this.log.event('sync.disconnected', { provider: config.provider, kept: 'kept' });
    });
    this.syncer = null;
    return { applied: true, tables: ['SyncState', 'Logs', 'Problems'] };
  }

  /* ------------------------------------------------------------------ Backup and Restore (R14 step 4) */

  /**
   * The whole library as one file (Settings → Import and export → Backup): a copy made as a
   * snapshot is (what's this device's alone left out: Logs, offline copies, sync state,
   * sign-ins never being in the library at all), with everything made here whether it has
   * synced or not, in Seymour's file format, compressed and not encrypted. Its header says
   * when and where it was made and what's in it, so Restore can show that first.
   * With a passphrase (December 16), the file is encrypted with a key made from it alone
   * (sync/codec.js fileKey), so it opens on any device with that passphrase and nothing else.
   * @param {{ device?: string, passphrase?: string }} [about] this device's name, for the header
   */
  async backupOut({ device = '', passphrase = '' } = {}) {
    const locked = passphrase ? await fileKey(passphrase) : null;
    const s = this.snapshotOut({ backup: true });
    if (!s) return { applied: false, tables: [], error: { code: 'not-here', detail: 'backups can\'t be made here' } };
    const made = this.now();
    /** @type {Uint8Array[]} */ const parts = [];
    try {
      const header = { kind: 'backup', app: 'Seymour', made, device: String(device).slice(0, 80), version: this.version, schema: s.schema, counts: s.counts, ...(locked ? { kdf: locked.kdf } : {}) };
      for await (const p of encodeStream(header, s.pages(), locked?.key ?? null)) parts.push(p);
    } finally { s.close(); }
    this.ensureOpen();
    this.tx(() => {
      this.setState('lastBackup', made);
      this.setState('lastBackupFile', made); // a file kept elsewhere, which outlives the cloud folder (syncDeleteFolder)
      this.log.event('backup.made', { size: parts.reduce((n, p) => n + p.length, 0) });
    });
    return { applied: true, tables: ['SyncState', 'Logs'], made, counts: s.counts, locked: Boolean(locked), blob: new Blob(/** @type {BlobPart[]} */ (parts), { type: 'application/octet-stream' }) };
  }

  /**
   * What a backup file says it holds, before anything changes: when and where it was made,
   * and its counts. Null for a file that isn't a Seymour backup. (Restore checks the file
   * itself, whole, before it replaces anything.)
   * @param {Blob} file
   */
  async backupPeek(file) {
    try {
      const { header } = await decodeStream(chunksOf(file));
      if (header.kind !== 'backup' || header.app !== 'Seymour') return { backup: null, error: { code: 'not-backup', detail: String(header.kind) } };
      if (Number(header.schema) > this.schema()) return { backup: null, error: { code: 'newer-backup', detail: String(header.version ?? '') } };
      const c = header.counts ?? {};
      return { backup: { made: Number(header.made) || 0, device: String(header.device ?? '').slice(0, 80), locked: Boolean(header.kdf), counts: { sources: Number(c.sources) || 0, items: Number(c.items) || 0, favorites: Number(c.favorites) || 0, tasks: Number(c.tasks) || 0, journal: Number(c.journal) || 0 } } };
    } catch (e) {
      return { backup: null, error: { code: 'not-backup', detail: String(/** @type {any} */ (e)?.message ?? e).slice(0, 200) } };
    }
  }

  /**
   * Replaces this library with a backup: checked first, whole, as a snapshot is
   * (db/file-check.js: exactly a Seymour library, or nothing changes), then put in place in
   * one step, keeping what's this device's alone (its Logs, settings, offline copies of
   * what's still there). What was made here since is gone. On a device that doesn't sync,
   * it starts again as one that never synced, so connecting it later starts a new library
   * from the restored one, or joins one already there. On one that syncs, the place is
   * needed: the cloud's library becomes the restored one, on every device (restoreHere).
   * @param {Blob} file @param {import('../sync/folder.js').Place | null} [place] where the library syncs, if it does
   * @param {string} [passphrase] for a file locked with its own passphrase
   */
  async restoreBackup(file, place = null, passphrase = '') {
    const config = this.syncConfig();
    if (config) {
      if (!place) return { applied: false, tables: [], error: { code: 'connected', detail: '' } };
      return this.withLibrary(place, (folder, info) => this.restoreHere(file, { folder, info, config }, passphrase));
    }
    return this.restoreHere(file, undefined, passphrase);
  }

  /**
   * Restore's work: the file checked and put in place; then, for a library that syncs, the
   * cloud's library becomes the restored one, one epoch on (sync/syncer.js takeOverLibrary),
   * and every other device starts again from it at its next sync.
   * @param {Blob} file @param {{ folder: import('../sync/folder.js').LibraryFolder, info: any, config: any }} [cloud] @param {string} [passphrase]
   */
  async restoreHere(file, cloud, passphrase = '') {
    let ownLock = false;
    try {
      const { header, bytes } = await decodeStream(chunksOf(file));
      if (header.kind !== 'backup' || header.app !== 'Seymour') throw new DamagedFile('not a Seymour backup');
      // A file locked with its own passphrase (Back up now); an automatic backup of a library
      // with a passphrase is locked with the library's key (cloudBackups).
      ownLock = Boolean(header.kdf);
      if (ownLock && !passphrase) return { applied: false, tables: [], error: { code: 'needs-passphrase', detail: '' } };
      const key = ownLock ? (await fileKey(passphrase, header.kdf)).key
        : header.encryption === 'aes-256-gcm-stream' ? await this.keys.get(String(header.library ?? cloud?.info.id ?? '')) : null;
      const name = await this.snapshotIn(bytes(key));
      this.ensureOpen();
      this.replaceLibrary(name, { fresh: true });
      this.buildSearchSoon();
      this.log.event('backup.restored', { made: Number(header.made) || 0, device: String(header.device ?? '') });
      if (cloud) {
        const epoch = (Number(cloud.info.epoch) || 0) + 1;
        this.tx(() => { this.setState('restoring', epoch); this.setState('epoch', epoch); this.setState('syncLibrary', cloud.config.libraryId); });
        this.syncer = null;
        // If the cloud can't be told now, the next sync tells it (Syncer.prepare).
        await this.finishRestore(cloud.folder, cloud.info, epoch).catch(() => {});
      }
      const tables = this.db.selectValues("SELECT name FROM sqlite_schema WHERE type = 'table'").map(String);
      return { applied: true, tables, everywhere: Boolean(cloud) };
    } catch (e) {
      if (this.closed) return { applied: false, tables: [] };
      const err = /** @type {any} */ (e);
      // A wrong passphrase and a damaged file look the same to the cipher: said as either.
      const code = err?.name === 'NewerVersion' ? 'newer-backup' : ownLock && (err?.name === 'DamagedFile' || err?.name === 'WrongPassphrase') ? 'wrong-passphrase'
        : err?.name === 'DamagedFile' || err?.name === 'WrongPassphrase' ? 'damaged-backup' : 'unreadable';
      return { applied: false, tables: [], error: { code, detail: String(err?.message ?? err).slice(0, 300) } };
    }
  }

  /**
   * Tells the cloud this device restored a backup on every device: library.json one epoch
   * on, the old files gone, every device's removals kept here so a removed device stays
   * removed. Then this device's next sync writes the restored library's snapshot.
   * @param {import('../sync/folder.js').LibraryFolder} folder @param {any} info @param {number} epoch
   */
  async finishRestore(folder, info, epoch) {
    const config = this.syncConfig();
    const key = info.encryption ? await this.libraryKey(info) : null;
    const removes = await takeOverLibrary(folder, info, epoch, { device: config?.deviceName ?? '', at: this.now(), key });
    this.ensureOpen();
    this.tx(() => {
      const mine = parse(this.state('removedDevices')) ?? {};
      for (const [d, at] of Object.entries(removes)) if (d !== this.deviceId && Number(at) > Number(mine[d] ?? 0)) mine[d] = Number(at);
      this.setState('removedDevices', JSON.stringify(mine));
      this.setState('snapshotWanted', 1);
      this.db.exec("DELETE FROM SyncState WHERE Key IN ('restoring', 'syncDevices')");
      this.log.event('sync.restored-everywhere', { epoch });
    });
  }

  /**
   * Another device restored a backup on every device: what this device hadn't sent is gone
   * and it forgets where it was in the old library; it waits for the restored library's
   * snapshot and starts from it (sync/syncer.js restartEpoch).
   * @param {number} epoch @param {any} restored who restored it, and when
   */
  restartEpoch(epoch, restored) {
    this.tx(() => {
      this.db.exec('DELETE FROM SyncOutbox');
      this.db.exec("DELETE FROM sqlite_sequence WHERE name = 'SyncOutbox'");
      this.db.exec('DELETE FROM SyncHeldIn');
      this.db.exec('DELETE FROM SyncApplied');
      this.db.exec("DELETE FROM SyncState WHERE Key IN ('sentSeq', 'published', 'snapshotWanted', 'syncDevices', 'restoring')");
      this.setState('epoch', epoch);
      this.setState('awaitingRestore', 1);
      this.log.event('sync.restored-elsewhere', { device: String(restored?.device ?? '') || 'Another device' });
    });
  }

  /* ------------------------------------------------------------------ Disconnect's choices (prototype round 6) */

  /**
   * Deletes the library's files from the place it syncs with (Disconnect, "Also delete
   * Seymour's folder"): library.json first, so every other device stops at its next sync
   * instead of reading a library half gone, then every other file. This device stays
   * connected until syncDisconnect, which comes next.
   * @param {import('../sync/folder.js').Place | null} place
   */
  syncDeleteFolder(place) {
    return this.withLibrary(place, async (folder) => {
      await folder.remove('library.json');
      let removed = 1;
      // Everything Seymour put there: the library's own folders, automatic backups and calendar feeds.
      for (const f of await folder.list(['devices', 'logs', 'snapshots', 'backups', 'calendar', 'shared', 'files'])) {
        if (f.path === 'library.json') continue;
        try { await folder.remove(f.path); removed += 1; } catch (e) { if (/** @type {any} */ (e)?.status !== 404 && /** @type {any} */ (e)?.name !== 'NotFound') throw e; }
      }
      this.ensureOpen();
      this.tx(() => {
        // The backups went with the folder: the last one left is one downloaded, if any (Needs attention's reminder).
        const file = Number(this.state('lastBackupFile')) || 0;
        if (file) this.setState('lastBackup', file); else this.db.exec("DELETE FROM SyncState WHERE Key = 'lastBackup'");
        this.log.event('sync.folder-deleted', { files: removed });
      });
      return { applied: true, tables: ['Logs', 'SyncState'], removed };
    });
  }

  /**
   * Clears what this library holds from syncing, keeping what was made here and not yet
   * sent (Disconnect, "Clear what came from other devices"): the library is replaced with
   * an empty one, and what's this device's alone is carried over as when a snapshot loads
   * (replaceLibrary): its unsent changes applied again on top, its settings, Logs and
   * offline copies of what's still there. Only once it isn't connected.
   */
  clearSynced() {
    if (this.syncConfig()) return { applied: false, tables: [], error: { code: 'connected', detail: '' } };
    const files = /** @type {LibraryFiles} */ (this.files);
    const name = `cleared-${this.now()}`;
    const empty = files.open(name);
    try { empty.exec(files.schema); } finally { empty.close(); }
    const { kept } = this.replaceLibrary(name);
    this.buildSearchSoon();
    this.log.event('sync.cleared', { kept });
    const tables = this.db.selectValues("SELECT name FROM sqlite_schema WHERE type = 'table'").map(String);
    return { applied: true, tables, kept };
  }

  /* ------------------------------------------------------------------ devices (docs/sync.md, "Removing a device") */

  /**
   * Removes another device from the library: kept here and written into this device's
   * own device file at the next sync. That device stops syncing the next time it opens
   * (or within a few syncs if it's open), keeping its own copy; it can connect again later.
   * @param {string} device its id, from Settings' list
   */
  syncRemoveDevice(device) {
    const config = this.syncConfig();
    if (!config || !device || device === this.deviceId) return { applied: false, tables: [] };
    const removes = { ...(parse(this.state('removedDevices')) ?? {}), [device]: this.now() };
    const list = /** @type {any[]} */ (parse(this.state('syncDevices')) ?? []);
    const name = list.find((d) => d.id === device)?.name || device;
    this.tx(() => {
      this.setState('removedDevices', JSON.stringify(removes));
      this.setState('syncDevices', JSON.stringify(list.map((d) => (d.id === device ? { ...d, removed: true, removedBy: config.deviceName } : d))));
      this.log.event('sync.device-removed', { device: name });
    });
    if (this.syncer) this.syncer.device = { ...this.syncer.device, removes };
    return { applied: true, tables: ['SyncState', 'Logs'] };
  }

  /**
   * Another device removed this one: it stops syncing as Disconnect does, keeping its
   * library, and Needs attention says which device did it.
   * @param {any} config @param {string} by the remover's name
   */
  removedHere(config, by) {
    this.keys.remove(config.libraryId).catch(() => {});
    this.tx(() => {
      this.db.exec("DELETE FROM SyncState WHERE Key IN ('syncFolder', 'syncedAt', 'syncError', 'keyId', 'syncDevices', 'unlockedFrom', 'awaitingRestore', 'restoring')");
      for (const id of this.db.selectValues("SELECT ID FROM Problems WHERE ResolvedAt IS NULL AND Source = 'Sync'")) this.log.close(id);
      this.log.problem('sync.removed', { device: by || 'Another device' }, { detail: config.where });
      this.setState('removedBy', JSON.stringify({ by, at: this.now(), provider: config.provider }));
    });
    this.syncer = null;
    return { applied: true, tables: ['SyncState', 'Logs', 'Problems'], connected: false, error: { code: 'removed', detail: by } };
  }

  /* ------------------------------------------------------------------ the passphrase (docs/sync.md, "Encryption") */

  /**
   * One of the passphrase's actions, with the library's folder and library.json: one at a
   * time with syncing, so a sync never runs with half of it done.
   * @template T
   * @param {import('../sync/folder.js').Place | null} place
   * @param {(folder: import('../sync/folder.js').LibraryFolder, info: any, config: any) => Promise<T>} fn
   */
  async withLibrary(place, fn) {
    const config = this.syncConfig();
    if (!config || !place) return { applied: false, tables: [], error: { code: place ? 'not-connected' : 'no-folder', detail: '' } };
    while (this.syncing) await this.syncing.catch(() => {});
    const run = (async () => {
      const folder = place.library(config.library);
      const info = checkLibrary(await readLibraryFile(folder), { locked: true });
      if (info?.id !== config.libraryId) throw new LibraryRefused('other-library', 'the folder holds another library now');
      return fn(folder, info, config);
    })();
    this.syncing = run.catch(() => {}).then(() => { this.syncing = null; });
    try {
      return await run;
    } catch (e) {
      if (this.closed) return { applied: false, tables: [] };
      return { applied: false, tables: [], error: syncError(e) };
    }
  }

  /* ------------------------------------------------------------------ files kept in Seymour (December 20) */

  /**
   * Files' bytes through the library's own cloud folder (Core > Files; app/file-store.js keeps
   * them on the device in the 'seymour-files' cache, by SHA-256). Each Attachments row with a
   * Checksum has its file at files/<row key>.seyfile, framed and, with a passphrase, encrypted
   * with the library's key like every other file there. Named by the row's random key, not the
   * checksum, and with nothing about the file in its header, so the folder never says what a file is. A file this device has and the folder
   * lacks goes up; one the folder has and this device lacks comes down, checked against its
   * checksum before it's kept. At most `most` files each way a sync, so a big first upload
   * spreads over a few syncs. A row in the Trash keeps its file, so Restore finds it; once a
   * row is deleted for good (its delete stamp, which sync keeps forever), its cloud copy goes,
   * and so do bytes on this device that no row names any more.
   * @param {import('../sync/folder.js').Place | null} place @param {{ most?: number }} [o]
   */
  async cloudFiles(place, { most = 12 } = {}) {
    if (typeof caches === 'undefined') return { applied: false, tables: [], sent: 0, got: 0, left: 0 };
    const rows = /** @type {{ Key: string, Checksum: string, MediaType: string | null }[]} */ (this.db.selectObjects(
      "SELECT Key, Checksum, MediaType FROM Attachments WHERE length(Checksum) = 64 AND Checksum NOT GLOB '*[^0-9a-f]*'"));
    const gone = new Set(/** @type {string[]} */ (this.db.selectValues(
      "SELECT c.Key FROM SyncClock c WHERE c.TableName = 'Attachments' AND c.Field = ? AND NOT EXISTS (SELECT 1 FROM Attachments a WHERE a.Key = c.Key)", [DEL])));
    await dropUnnamed(new Set(rows.map((r) => r.Checksum)), this.now());
    if (!rows.length && !gone.size) return { applied: false, tables: [], sent: 0, got: 0, left: 0 };
    return this.withLibrary(place, async (folder, info) => {
      const key = info.encryption ? await this.keys.get(info.id) : null;
      if (info.encryption && !key) return { applied: false, tables: [], error: { code: 'locked', detail: '' } };
      const cache = await caches.open(FILES_CACHE);
      const there = new Set((await folder.list(['files'])).map((f) => f.path).filter((p) => p.startsWith('files/')));
      let sent = 0;
      let got = 0;
      let left = 0;
      let removed = 0;
      for (const k of gone) {
        const path = `files/${k}.seyfile`;
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(k) || !there.has(path)) continue;
        await folder.remove(path);
        there.delete(path);
        removed += 1;
      }
      for (const r of rows) {
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(r.Key)) continue;
        const path = `files/${r.Key}.seyfile`;
        const here = await cache.match(`/files/${r.Checksum}`);
        if (here && !there.has(path)) {
          if (sent >= most) { left += 1; continue; }
          const bytes = new Uint8Array(await here.arrayBuffer());
          /** @type {Uint8Array[]} */ const parts = [];
          for await (const p of encodeStream({ kind: 'file', app: 'Seymour', library: info.id }, pieces(bytes), key)) parts.push(p);
          try {
            await writeInPieces(folder, path, parts, parts.reduce((n, p) => n + p.length, 0), { ifAbsent: true });
          } catch (e) { if (/** @type {any} */ (e)?.name !== 'Conflict') throw e; }
          sent += 1;
        } else if (!here && there.has(path)) {
          if (got >= most) { left += 1; continue; }
          const { header, bytes } = await decodeStream([await folder.read(path)]);
          if (header.kind !== 'file' || header.library !== info.id) continue;
          /** @type {Uint8Array[]} */ const parts = [];
          let size = 0;
          for await (const p of bytes(key)) { parts.push(p); size += p.length; }
          const whole = new Uint8Array(size);
          let at = 0;
          for (const p of parts) { whole.set(p, at); at += p.length; }
          const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', whole))].map((b) => b.toString(16).padStart(2, '0')).join('');
          if (sum !== r.Checksum) continue; // not the file the row names: left alone
          await cache.put(`/files/${sum}`, new Response(whole, { headers: { 'content-type': String(r.MediaType || 'application/octet-stream'), 'content-length': String(size), 'x-kept-at': String(this.now()) } }));
          got += 1;
        }
      }
      if (sent || got || removed) {
        this.ensureOpen();
        this.tx(() => this.log.event('files.synced', { sent, got, left, removed }));
      }
      return { applied: false, tables: sent || got || removed ? ['Logs'] : [], sent, got, left, removed };
    });
  }

  /* ------------------------------------------------------------------ backups in the cloud (round 9, item 2) */

  /**
   * Automatic backups: the whole library as a backup file (backupOut's), in backups/ beside
   * the library's own folders in its cloud folder, encrypted with the library's key when it
   * has a passphrase, as sync's files are. Lists them, newest first; makes one when asked
   * (Back up now) or when the newest is older than `every` days; and keeps `keep`, deleting
   * the oldest. One a day at most: a second the same day replaces the first. Whichever
   * device notices first makes it; two at once write the same name. One at a time with
   * syncing.
   * @param {import('../sync/folder.js').Place | null} place
   * @param {{ make?: 'due' | 'now' | false, every?: number, keep?: number, device?: string }} o
   */
  async cloudBackups(place, { make = false, every = 7, keep = 4, device = '' } = {}) {
    return this.withLibrary(place, async (folder, info) => {
      const list = async () => (await folder.list(['backups'])).map((f) => {
        const m = BACKUP_FILE.exec(f.path);
        return m ? { name: f.path.slice('backups/'.length), size: f.size, day: m[1] } : null;
      }).filter((x) => x !== null).sort((a, b) => (a.day < b.day ? 1 : -1));
      let backups = await list();
      let made = 0;
      const newest = backups[0] ? Date.parse(`${backups[0].day}T00:00:00Z`) : 0;
      // A day's slack, so a weekly one made Sunday evening is due again the next Sunday, whatever the hour.
      if (make === 'now' || (make === 'due' && this.now() - newest >= (Math.max(1, every) - 1) * DAY)) {
        const s = this.snapshotOut({ backup: true });
        if (!s) return { applied: false, tables: [], error: { code: 'not-here', detail: '' } };
        made = this.now();
        const key = info.encryption ? await this.keys.get(info.id) : null;
        if (info.encryption && !key) return { applied: false, tables: [], error: { code: 'locked', detail: '' } };
        /** @type {Uint8Array[]} */ const parts = [];
        try {
          const header = { kind: 'backup', app: 'Seymour', made, device: String(device).slice(0, 80), version: this.version, schema: s.schema, counts: s.counts, library: info.id };
          for await (const p of encodeStream(header, s.pages(), key)) parts.push(p);
        } finally { s.close(); }
        const name = `Seymour backup ${new Date(made).toISOString().slice(0, 10)}.seymour`;
        await writeInPieces(folder, `backups/${name}`, parts, parts.reduce((n, p) => n + p.length, 0));
        this.ensureOpen();
        this.tx(() => {
          this.setState('lastBackup', made);
          this.log.event('backup.made', { size: parts.reduce((n, p) => n + p.length, 0), cloud: true });
        });
        backups = await list();
        for (const old of backups.slice(Math.max(1, keep))) await folder.remove(`backups/${old.name}`);
        backups = backups.slice(0, Math.max(1, keep));
      }
      return { applied: Boolean(made), tables: made ? ['SyncState', 'Logs'] : [], made, backups };
    });
  }

  /**
   * Automatic backups locked with a new key (a passphrase set) or unlocked (one removed),
   * so they match the library's files. Each is read, its pieces opened and written again.
   * @param {import('../sync/folder.js').LibraryFolder} folder @param {CryptoKey | null} from @param {CryptoKey | null} to @param {string} library
   */
  async rekeyBackups(folder, from, to, library) {
    for (const f of await folder.list(['backups', 'files'])) {
      if (!BACKUP_FILE.test(f.path) && !/^files\/[A-Za-z0-9_-]{1,64}\.seyfile$/.test(f.path)) continue; // Files' kept files too (cloudFiles)
      const { header, bytes } = await decodeStream([await folder.read(f.path)]);
      if ((header.encryption === 'aes-256-gcm-stream') === Boolean(to)) continue; // already as it should be
      const { format: _f, compression: _c, encryption: _e, streamed: _s, iv: _iv, ...kept } = header;
      /** @type {Uint8Array[]} */ const parts = [];
      for await (const p of encodeStream({ ...kept, library }, bytes(from), to)) parts.push(p);
      await writeInPieces(folder, f.path, parts, parts.reduce((n, p) => n + p.length, 0));
    }
  }

  /** One of the cloud's backups, as a file for Restore. @param {import('../sync/folder.js').Place | null} place @param {string} name */
  async cloudBackupRead(place, name) {
    if (!BACKUP_FILE.test(`backups/${name}`)) return { applied: false, tables: [], error: { code: 'not-backup', detail: '' } };
    return this.withLibrary(place, async (folder) => ({ applied: false, tables: [], file: new Blob([/** @type {BlobPart} */ (await folder.read(`backups/${name}`))], { type: 'application/octet-stream' }) }));
  }

  /* ------------------------------------------------------------------ calendar feeds (R15 step 6) */

  /**
   * Calendar feeds: the page's calendar files written to calendar/ in the library's folder
   * (beside the library's own files, which syncing never lists, so it never touches these),
   * and, when asked, each one's link from the cloud, which anyone with it can open. They
   * aren't encrypted, even in a library with a passphrase: a calendar app has to read them.
   * Taking one away deletes its file, which ends its link. One at a time with syncing.
   * @param {import('../sync/folder.js').Place | null} place
   * @param {{ write?: { name: string, text: string }[], share?: boolean, remove?: string[] }} o
   */
  async calendarFeeds(place, { write = [], share = false, remove = [] }) {
    return this.publicFiles(place, 'calendar', (n) => /^[a-z][a-z-]{0,40}\.ics$/.test(n), { write, share, remove });
  }

  /**
   * Shared reading lists (round 9, item 5): each list's file, written to shared/ beside the
   * library as calendar feeds are, with a link anyone can open (the page at
   * seymourfeeds.com/list reads it), or taken away, which ends the link. Never encrypted.
   * @param {import('../sync/folder.js').Place | null} place
   * @param {{ write?: { name: string, text: string }[], share?: boolean, remove?: string[] }} o
   */
  async sharedLists(place, { write = [], share = false, remove = [] }) {
    return this.publicFiles(place, 'shared', (n) => /^[a-z0-9][a-z0-9-]{0,80}\.json$/.test(n), { write, share, remove });
  }

  /**
   * Files meant for others, in a folder of their own beside the library's (which syncing
   * never lists, so it never touches these): written, linked where the cloud can, removed.
   * @param {import('../sync/folder.js').Place | null} place @param {string} dir
   * @param {(name: string) => boolean} ok only names like these @param {{ write?: { name: string, text: string }[], share?: boolean, remove?: string[] }} o
   */
  async publicFiles(place, dir, ok, { write = [], share = false, remove = [] }) {
    return this.withLibrary(place, async (folder) => {
      /** @type {Record<string, string>} */ const links = {};
      // A cloud that can't make a link gets nothing written to it.
      if (share && typeof folder.share !== 'function') return { applied: false, tables: [], error: { code: 'unsupported', detail: '' } };
      const enc = new TextEncoder();
      for (const f of write.filter((x) => ok(x.name))) await folder.write(`${dir}/${f.name}`, enc.encode(String(f.text)));
      for (const n of remove.filter(ok)) await folder.remove(`${dir}/${n}`);
      if (share && folder.share) {
        for (const f of write.filter((x) => ok(x.name))) {
          try { links[f.name] = await folder.share(`${dir}/${f.name}`); } catch (e) {
            if (/** @type {any} */ (e)?.code === 'scope') return { applied: false, tables: [], error: { code: 'scope', detail: String(/** @type {any} */ (e).message) } };
            throw e;
          }
        }
      }
      return { applied: true, tables: [], links };
    });
  }

  /** @param {any} config @param {boolean} locked @param {string} keyId */
  connectedLocked(config, locked, keyId) {
    this.tx(() => {
      this.setState('syncFolder', JSON.stringify({ ...config, locked }));
      this.setState('keyId', keyId);
      this.db.exec("DELETE FROM SyncState WHERE Key = 'unlockedFrom'");
      this.db.exec("DELETE FROM SyncState WHERE Key = 'syncError'");
      this.log.clear('sync-unlocked');
    });
    this.syncer = null;
    return { applied: true, tables: ['SyncState', 'Logs', 'Problems'] };
  }

  /**
   * Locks the library this device syncs with a passphrase: a new random key, wrapped with
   * it in library.json. From the next sync every file this device writes is encrypted, its
   * earlier files are encrypted again in place, and a fresh snapshot replaces the old
   * ones; other devices ask for the passphrase when they next sync.
   * @param {import('../sync/folder.js').Place | null} place @param {string} passphrase
   */
  syncLock(place, passphrase) {
    return this.withLibrary(place, async (folder, info, config) => {
      if (info.encryption) throw new LibraryRefused('already-locked', 'the library already has a passphrase');
      const { encryption, key } = await lockLibrary(passphrase, info.id);
      await writeLibraryFile(folder, { ...info, encryption });
      await this.keys.set(info.id, key);
      await this.rekeyBackups(folder, null, key, info.id).catch(() => {}); // automatic backups locked too; one that can't be is left as it was
      this.ensureOpen();
      this.setState('snapshotWanted', 1);
      return { ...this.connectedLocked(config, true, encryption.keyId), locked: true };
    });
  }

  /** Unlocks a locked library on this device, keeping its key in the device's encrypted store. @param {import('../sync/folder.js').Place | null} place @param {string} passphrase */
  syncUnlock(place, passphrase) {
    return this.withLibrary(place, async (_folder, info, config) => {
      if (!info.encryption) return { ...this.connectedLocked(config, false, this.state('keyId') ?? ''), locked: false };
      const key = await unlockLibrary(passphrase, info.id, info.encryption);
      await this.keys.set(info.id, key);
      this.ensureOpen();
      return { ...this.connectedLocked(config, true, info.encryption.keyId), locked: true };
    });
  }

  /**
   * Changes the passphrase: the same key, wrapped again, so every file stays readable and
   * other devices keep their unlocked key. Asks for the current passphrase, since even
   * Seymour can't read the unlocked key back out (security/secrets.js).
   * @param {import('../sync/folder.js').Place | null} place @param {string} current @param {string} next
   */
  syncChangePassphrase(place, current, next) {
    return this.withLibrary(place, async (folder, info) => {
      if (!info.encryption) throw new LibraryRefused('not-locked', 'the library has no passphrase');
      const encryption = await changePassphrase(current, next, info.id, info.encryption);
      await writeLibraryFile(folder, { ...info, encryption });
      this.ensureOpen();
      this.log.event('sync.passphrase-changed', {});
      return { applied: true, tables: ['Logs'], locked: true };
    });
  }

  /**
   * Removes the passphrase: asks for the current one, then writes library.json without the
   * wrapped key and with the proof, made with the key, that a device holding it did this
   * (sync/codec.js removalProof). From the next sync this device writes its files without
   * encryption, writes its encrypted ones again without it and a fresh snapshot; each
   * other device checks the proof with the key it holds and does the same, without asking.
   * @param {import('../sync/folder.js').Place | null} place @param {string} current
   */
  syncRemovePassphrase(place, current) {
    return this.withLibrary(place, async (folder, info, config) => {
      if (!info.encryption) throw new LibraryRefused('not-locked', 'the library has no passphrase');
      const key = await unlockLibrary(current, info.id, info.encryption);
      const { encryption, ...rest } = info;
      await writeLibraryFile(folder, { ...rest, unlocked: await removalProof(key, info.id, encryption.keyId) });
      await this.keys.set(info.id, key);
      await this.rekeyBackups(folder, key, null, info.id).catch(() => {}); // automatic backups readable without it again
      this.ensureOpen();
      this.tx(() => {
        this.setState('syncFolder', JSON.stringify({ ...config, locked: false }));
        this.setState('unlockedFrom', encryption.keyId);
        this.setState('snapshotWanted', 1);
        this.db.exec("DELETE FROM SyncState WHERE Key IN ('keyId', 'syncError')");
        this.log.event('sync.passphrase-removed', {});
      });
      this.syncer = null;
      return { applied: true, tables: ['SyncState', 'Logs'], locked: false };
    });
  }

  /* ------------------------------------------------------------------ syncing */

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
    syncer.device = { name: config.deviceName, version: this.version, schema: this.schema(), connectedAt: config.connectedAt, removes: parse(this.state('removedDevices')) ?? {} };
    const started = this.now();
    const progress = newProgress();
    const syncedBefore = Number(this.state('syncedAt') ?? 0);
    /** @type {unknown} */ let failure = null;
    try { await syncer.sync(progress); } catch (e) { failure = e; }
    if (this.closed) return { applied: false, tables: [] };
    if (/** @type {any} */ (failure)?.code === 'removed') return this.removedHere(config, String(/** @type {any} */ (failure).by ?? ''));
    /** @type {Map<string, string>} */ const names = new Map();
    for (const s of progress.stopped) if (!names.has(s.device)) names.set(s.device, await syncer.deviceName(s.device));
    if (this.closed) return { applied: false, tables: [] };
    // Disconnected, or connected afresh, while this run was out: what it ran into belongs to
    // a connection that's gone, so it reports nothing (docs/quality-plan.md, "A late 'access
    // has expired'"). What it brought in is in the library already, so its tables are told.
    if (!sameConnection(config, this.syncConfig())) return { applied: progress.tables.size > 0, tables: [...progress.tables] };
    const tables = new Set([...progress.tables, 'SyncState']);
    if (progress.sent) tables.add('SyncOutbox');
    const error = failure ? syncError(failure) : null;
    const { provider } = config;
    const logged = this.tx(() => {
      let wrote = false;
      for (const s of progress.stopped) {
        const device = names.get(s.device) ?? s.device;
        if (s.error instanceof NewerVersion) this.log.problem('sync.newer-version', { device }, { about: s.device, detail: s.error.message });
        else if (s.error instanceof WrongPassphrase) continue; // the library was locked: library.json says so next
        else this.log.problem('sync.damaged-file', { device, provider }, { about: s.device, detail: `${s.path}: ${s.error.message}` });
        wrote = true;
      }
      for (const device of progress.clean) {
        if (this.log.clear('sync-ok', { about: device }).length) wrote = true;
        if (this.log.clear('app-updated', { about: device }).length) wrote = true;
      }
      if (progress.loaded) {
        const since = progress.loaded.synced || syncedBefore;
        const days = since ? Math.max(0, Math.floor((this.now() - since) / DAY)) : 0;
        if (progress.loaded.reload) this.log.event('sync.reloaded', { days, kept: progress.loaded.kept }, { detail: progress.loaded.path });
        else this.log.event('sync.started', { provider, kept: progress.loaded.kept }, { detail: progress.loaded.path });
        wrote = true;
      }
      if (error) {
        const waiting = Number(this.db.selectValue(`SELECT count(*) FROM SyncOutbox WHERE ${NOT_HELD}`));
        if (error.code === 'permission') this.log.problem('sync.signed-out', { provider }, { detail: error.detail });
        else if (error.code === 'full') this.log.problem('sync.full', { provider }, { detail: error.detail });
        else if (error.code === 'locked') this.log.problem('sync.locked', {}, { detail: error.detail });
        else if (error.code === 'gone') this.log.problem('sync.gone', { provider }, { detail: error.detail });
        else this.log.problem('sync.unreachable', { provider, reason: error.detail, waiting }, { detail: error.detail });
        this.setState('syncError', JSON.stringify({ ...error, at: this.now() }));
        if (error.code === 'locked' && config.locked !== true) this.setState('syncFolder', JSON.stringify({ ...config, locked: true }));
        wrote = true;
      } else {
        if (this.log.clear('sync-ok').length) wrote = true;
        if (this.log.clear('sync-unlocked').length) wrote = true;
        const devices = JSON.stringify(syncer.devices().filter((d) => !d.here));
        if (devices !== this.state('syncDevices')) this.setState('syncDevices', devices);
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
    // A snapshot replaced the library: everything may have changed. Search follows.
    if (progress.loaded) {
      for (const t of this.db.selectValues("SELECT name FROM sqlite_schema WHERE type = 'table'")) tables.add(String(t));
      this.buildSearchSoon();
    }
    return { applied: true, tables: [...tables], sent: progress.sent, received: progress.received, stopped: progress.stopped.length, error, loaded: !!progress.loaded, restartedBy: progress.restartedBy };
  }

  /* ------------------------------------------------------------------ about this library */

  info() {
    return {
      deviceId: this.deviceId,
      items: this.db.selectValue('SELECT count(*) FROM Posts'),
      feeds: this.db.selectValue(`SELECT count(*) FROM ${this.profile.sources}`),
      outbox: this.db.selectValue(`SELECT count(*) FROM SyncOutbox WHERE ${NOT_HELD}`),
      // Changes kept on this device while a kind is off (What syncs, as switches): made here, and come in.
      held: Number(this.db.selectValue(`SELECT count(*) FROM SyncOutbox WHERE NOT ${NOT_HELD}`)) + Number(this.db.selectValue('SELECT count(*) FROM SyncHeldIn')),
      schema: this.db.selectValue('PRAGMA user_version'),
    };
  }

  close() {
    this.closed = true;
    for (const copy of this.copies) { try { copy.close(); } catch { /* already gone */ } }
    this.copies.clear();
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
 * @param {Record<string, any>} [SPEC] the sync rules (version 2's unless given)
 */
export function checkChange(c, SPEC = V2.spec) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw new DamagedFile('a change that isn\'t one');
  if (typeof c.h !== 'string' || !STAMP.test(c.h)) throw new DamagedFile('a change with a broken stamp');
  if (typeof c.t !== 'string' || !SPEC[c.t]) throw new NewerVersion(`the table ${String(c.t)}`);
  if (!['put', 'set', 'del'].includes(c.o)) throw new NewerVersion(`a change of kind ${String(c.o)}`);
  const keys = c.ks ?? [c.k];
  if (!Array.isArray(keys) || keys.some((k) => typeof k !== 'string' || !k)) throw new DamagedFile(`a change to ${c.t} without a key`);
  if (c.v == null) return;
  if (typeof c.v !== 'object' || Array.isArray(c.v)) throw new DamagedFile(`a change to ${c.t} with broken values`);
  // Switching a link row on or off is a set of its own: combined with other columns it can
  // leave a device that had the row switched off with old values (db/v2/simulate.test.js).
  if (c.o === 'set' && 'present' in c.v && Object.keys(c.v).length > 1) throw new DamagedFile(`a change to ${c.t} that switches it and sets more at once`);
  const columns = columnsOf(c.t, SPEC);
  for (const col of Object.keys(c.v)) {
    if (!columns.has(col)) throw new NewerVersion(`the column ${c.t}.${col}`);
    if (c.o === 'set' && columns.get(col) == null) throw new DamagedFile(`a change to ${c.t}.${col}, which only a put can write`);
  }
}

/** Whether two sync settings are the same connection: the same library, connected at the same moment. @param {any} a @param {any} b */
const sameConnection = (a, b) => Boolean(a && b) && a.libraryId === b.libraryId && a.connectedAt === b.connectedAt;

/**
 * What stopped a sync, for the Logs and the Sync settings: permission (the browser asks
 * again, or the cloud sign-in has ended), full, the library refused (its code: locked when
 * it needs the passphrase), a passphrase that doesn't unlock it, or unreachable.
 * @param {unknown} e
 * @returns {{ code: string, detail: string }}
 */
export function syncError(e) {
  const err = /** @type {any} */ (e);
  const detail = String(err?.message ?? err).slice(0, 300);
  if (err?.name === 'NeedsPermission' || err?.name === 'SignedOut') return { code: 'permission', detail };
  if (err?.name === 'LibraryRefused') return { code: err.code, detail };
  if (err?.name === 'WrongPassphrase') return { code: 'wrong-passphrase', detail };
  if (err?.status === 507 || err?.name === 'QuotaExceededError') return { code: 'full', detail };
  // The library on this device refused a change (November 23: an episode's audio left
  // empty): not the cloud's doing, so it isn't said to be.
  if (/^SQLITE_/.test(detail) || err?.name === 'SQLite3Error') return { code: 'local', detail };
  return { code: 'unreachable', detail };
}

/** The tables an import's Undo takes rows out of: those with a Trash. */
const IMPORT_LEDGER = ['Feeds', 'Posts', 'Tasks', 'Projects', 'JournalEntries', 'Highlights', 'Tags', 'Categories', 'People', 'SavedViews', 'MutedWords', 'Habits', 'HabitCheckIns'];
/** Those whose Trash says what a row went with (db/v2/store.js trash). */
const TRASHED_WITH_TABLES = new Set(['Categories', 'Feeds', 'Posts', 'Tasks']);
/** How long Recent imports keeps an import, and its Undo. */
const IMPORT_DAYS = 30;

/** A file's bytes, a piece at a time. @param {Blob} file */
async function* chunksOf(file) {
  const reader = file.stream().getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      yield value;
    }
  } finally { reader.releaseLock(); }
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
/** The columns of an offline copy the page may write (LibraryOps.offline). */
const OFFLINE_COLUMNS = new Set(['Reason', 'Status', 'Path', 'SourceURL', 'ContentType', 'Bytes', 'TotalBytes', 'Error', 'CompletedAt']);
