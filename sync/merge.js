// @ts-nocheck: Phase 1 code, proven by its tests; typed as it is touched.
// Applies changes to a library, so that every device that applies the same changes, in
// any order, any number of times, ends up with the same library (docs/sync.md, "Merging").
//
// A change is { h, o, t, k | ks, v }:
//   h   its stamp (hlc.js): which of two changes is newer
//   o   put (create a row), set (change some of its groups) or del (delete it, for good)
//   t   the table
//   k   the row's key, or ks: several keys sharing one change (marking many items read)
//   v   column values; links to other rows as keys
//
// The rules:
//   - A row exists once it has been put and never deleted. A put after a delete does
//     nothing, so a deleted item can't be brought back by a device that fetches it again.
//     A row's delete stamp is the oldest delete that reached it, so it ends up the same
//     on every device. (Resubscribing can bring deleted items back under new keys:
//     db/keys.js, itemKeyToFetch.)
//   - Each group shows its newest set. Until there is one, it shows the newest put's
//     value: a put's values are defaults that never undo a deliberate change.
//   - Fixed columns come from the newest put.
//   - A row with a parent link (an item's feed) exists only while its parent does. If it
//     arrives first, it waits in SyncHeld; if the parent is deleted, it goes too.
//   - A plain link to a row that was deleted reads as empty. A link to a row not yet
//     received is recorded in SyncWaiting and filled in when it arrives.
//
// SyncClock keeps, per row, the newest put ('' field), the delete ('~') and each group's
// newest set. A set for a row not yet received keeps its values there until the put
// arrives; everything else lives in the row itself or in SyncHeld.

import { SPEC, columnsOf, linksTo } from './spec.js';

const PUT = '';
const DEL = '~';
const SEP = ' '; // between the parts of a link row's key; keys never contain spaces

export class Merger {
  // spec: which tables sync and how (spec.js); the library's own unless a test or a new
  // schema passes another.
  /** @param {any} db @param {Record<string, any>} [spec] */
  constructor(db, spec = SPEC) {
    this.db = db;
    this.spec = spec;
    this.stmts = new Map();
    // How often each rule came into play, for the simulation's report and the Logs tab's
    // debug detail.
    this.stats = { puts: 0, sets: 0, dels: 0, refusedAfterDelete: 0, olderIgnored: 0, held: 0, linksWaited: 0, removedWithParent: 0 };
    // What a fixed column a put leaves out becomes: the schema's constant default, the same
    // on every device. A default that depends on the moment (CreatedAt) must be sent.
    this.defaults = new Map();
    for (const [t, spec] of Object.entries(this.spec)) {
      const d = new Map();
      for (const col of spec.fixed) {
        const dot = col.indexOf('.');
        const [table, name] = dot > 0 ? [col.slice(0, dot), col.slice(dot + 1)] : [t, col];
        const info = db.selectObject('SELECT dflt_value FROM pragma_table_info(?) WHERE name = ?', [table, name]);
        const dflt = info?.dflt_value;
        if (dflt == null) d.set(col, { value: null });
        else if (/[a-z_]+\s*\(/i.test(dflt)) d.set(col, { required: true });
        else d.set(col, { value: db.selectValue(`SELECT ${dflt}`) });
      }
      this.defaults.set(t, d);
    }
    // Each part's columns that can't be empty: a put that leaves one out (an episode's
    // audio, from a put made when the item was an article) leaves it as it is (write).
    /** @type {Map<string, Set<string>>} */ this.required = new Map();
    for (const spec of Object.values(this.spec)) {
      for (const part of Object.keys(spec.parts ?? {})) {
        if (this.required.has(part)) continue;
        const cols = /** @type {{ name: string }[]} */ (db.selectObjects('SELECT name FROM pragma_table_info(?) WHERE "notnull" = 1 AND dflt_value IS NULL AND pk = 0', [part]));
        this.required.set(part, new Set(cols.map((c) => c.name)));
      }
    }
    // Every change older than this has been applied everywhere (see prune).
    this.horizon = db.selectValue("SELECT Stamp FROM SyncClock WHERE TableName = '*' AND Key = '*' AND Field = 'horizon'") ?? '';
  }

  /* ---------------------------------------------------------------- plumbing */

  stmt(sql) {
    let s = this.stmts.get(sql);
    if (!s) { s = this.db.prepare(sql); this.stmts.set(sql, s); }
    return s;
  }

  one(sql, bind = []) {
    const s = this.stmt(sql);
    try { if (bind.length) s.bind(bind); return s.step() ? s.get({}) : undefined; } finally { s.reset(true); }
  }

  all(sql, bind = []) {
    const s = this.stmt(sql);
    const rows = [];
    try { if (bind.length) s.bind(bind); while (s.step()) rows.push(s.get({})); } finally { s.reset(true); }
    return rows;
  }

  run(sql, bind = []) {
    const s = this.stmt(sql);
    try { if (bind.length) s.bind(bind); s.step(); } finally { s.reset(true); }
  }

  close() { for (const s of this.stmts.values()) s.finalize(); this.stmts.clear(); }

  /* ---------------------------------------------------------------- state of a row */

  clock(t, k) {
    const out = { put: null, del: null, groups: new Map() };
    for (const r of this.all('SELECT Field, Stamp, Value FROM SyncClock WHERE TableName = ? AND Key = ?', [t, k])) {
      if (r.Field === PUT) out.put = r.Stamp;
      else if (r.Field === DEL) out.del = r.Stamp;
      else out.groups.set(r.Field, { stamp: r.Stamp, value: r.Value == null ? null : JSON.parse(r.Value) });
    }
    return out;
  }

  setClock(t, k, field, stamp, value = null) {
    this.run('INSERT OR REPLACE INTO SyncClock (TableName, Key, Field, Stamp, Value) VALUES (?, ?, ?, ?, ?)',
      [t, k, field, stamp, value == null ? null : JSON.stringify(value)]);
  }

  // This device's ID for a row, or null.
  idOf(t, k) {
    if (k == null) return null;
    const spec = this.spec[t];
    if (!spec.linkKey) return this.one(`SELECT ID FROM ${t} WHERE ${spec.key} = ?`, [k])?.ID ?? null;
    const ids = this.linkIds(t, k);
    if (!ids) return null;
    const where = spec.linkKey.map((c) => `${c} = ?`).join(' AND ');
    return this.one(`SELECT 1 AS x FROM ${t} WHERE ${where}`, spec.linkKey.map((c) => ids[c])) ? ids : null;
  }

  // A link row's parent IDs, from its key, if they all exist here.
  linkIds(t, k) {
    const spec = this.spec[t];
    const keys = k.split(SEP);
    const ids = {};
    for (const [i, col] of spec.linkKey.entries()) {
      const id = this.idOf(spec.refs[col], keys[i]);
      if (id == null) return null;
      ids[col] = id;
    }
    return ids;
  }

  linkParentKeys(t, k) {
    const spec = this.spec[t];
    const keys = k.split(SEP);
    return Object.fromEntries(spec.linkKey.map((c, i) => [c, keys[i]]));
  }

  held(t, k) {
    const r = this.one('SELECT Data, Reason FROM SyncHeld WHERE TableName = ? AND Key = ?', [t, k]);
    return r ? { data: JSON.parse(r.Data), reason: r.Reason } : null;
  }

  hold(t, k, data, reason) {
    this.run('INSERT OR REPLACE INTO SyncHeld (TableName, Key, Data, Reason) VALUES (?, ?, ?, ?)', [t, k, JSON.stringify(data), reason]);
  }

  release(t, k) {
    this.run('DELETE FROM SyncHeld WHERE TableName = ? AND Key = ?', [t, k]);
    this.run("DELETE FROM SyncWaiting WHERE TableName = ? AND Key = ? AND Field = '*'", [t, k]);
  }

  // Is a row gone for good: deleted, or gone with a deleted parent?
  dead(t, k) {
    return this.deleteStamp(t, k) != null;
  }

  deleteStamp(t, k) {
    return this.one('SELECT Stamp FROM SyncClock WHERE TableName = ? AND Key = ? AND Field = ?', [t, k, DEL])?.Stamp ?? null;
  }

  /* ---------------------------------------------------------------- applying */

  apply(change) {
    const { t, o, h, v } = change;
    const spec = this.spec[t];
    if (!spec) throw new Error(`Unknown table ${t}: a change from a newer version of Seymour`);
    // Already applied here and everywhere, and its stamps since pruned: applying it again
    // could only do harm.
    if (h < this.horizon) { this.stats.olderIgnored += 1; return; }
    for (const k of change.ks ?? [change.k]) {
      if (o === 'put') this.put(t, k, h, v ?? {});
      else if (o === 'set') this.set(t, k, h, v ?? {});
      else if (o === 'del') this.del(t, k, h);
      else throw new Error(`Unknown change ${o}`);
    }
  }

  put(t, k, h, v) {
    this.stats.puts += 1;
    const c = this.clock(t, k);
    if (c.del) { this.stats.refusedAfterDelete += 1; return; } // deleted for good
    if (c.put && h <= c.put) { this.stats.olderIgnored += 1; return; }
    this.setClock(t, k, PUT, h);
    const columns = columnsOf(t, this.spec);
    const id = this.idOf(t, k);
    const held = id == null ? this.held(t, k) : null;
    // Groups with a deliberate change keep it; the rest take this put's values. Fixed
    // columns a put leaves out are empty, never a device's own default.
    const fresh = {};
    for (const [col, group] of columns) {
      if (!(col in v)) {
        if (group || col === 'present') continue;
        const d = this.defaults.get(t).get(col);
        if (d.required) throw new Error(`A put to ${t} must carry ${col}`);
        fresh[col] = d.value;
        continue;
      }
      if (group && c.groups.has(group)) continue;
      fresh[col] = v[col];
    }
    if (id != null) { this.write(t, k, id, fresh); return; }
    if (held) { this.hold(t, k, { ...held.data, ...fresh }, held.reason); return; }
    // A new row: its put's values, then any changes that arrived before it.
    const data = { ...fresh };
    if (this.spec[t].toggle && !('present' in data)) data.present = true;
    for (const [group, s] of c.groups) {
      if (s.value) Object.assign(data, s.value);
      this.setClock(t, k, group, s.stamp); // the value now lives with the row
    }
    this.create(t, k, data, h);
  }

  set(t, k, h, v) {
    this.stats.sets += 1;
    const c = this.clock(t, k);
    if (c.del) return;
    const columns = columnsOf(t, this.spec);
    const byGroup = new Map();
    for (const [col, value] of Object.entries(v)) {
      const group = columns.get(col);
      if (!group) throw new Error(`${t}.${col} can't be set: it isn't in a group`);
      if (!byGroup.has(group)) byGroup.set(group, {});
      byGroup.get(group)[col] = value;
    }
    const id = this.idOf(t, k);
    const held = id == null ? this.held(t, k) : null;
    for (const [group, values] of byGroup) {
      if (h <= (c.groups.get(group)?.stamp ?? '')) { this.stats.olderIgnored += 1; continue; } // an older change
      if (id != null) {
        this.setClock(t, k, group, h);
        if (group === 'present' && !values.present) this.switchOff(t, k, id);
        else this.write(t, k, id, values);
      } else if (held) {
        this.setClock(t, k, group, h);
        const data = { ...held.data, ...values };
        this.hold(t, k, data, held.reason);
        if (held.reason === 'off' && data.present) { this.release(t, k); this.create(t, k, data, h); }
      } else if (c.put) {
        // Put here earlier, and gone with a parent since: nothing to change.
        this.setClock(t, k, group, h);
      } else {
        // Not received yet: keep the values until its put arrives.
        this.setClock(t, k, group, h, values);
      }
    }
  }

  del(t, k, h) {
    this.stats.dels += 1;
    const deleted = this.deleteStamp(t, k);
    if (deleted != null) {
      // Deleted already. Two devices deleting the same row leave the older stamp, whichever
      // arrives first, so every device agrees on it.
      if (h < deleted) this.setClock(t, k, DEL, h);
      return;
    }
    this.setClock(t, k, DEL, h);
    this.run('DELETE FROM SyncClock WHERE TableName = ? AND Key = ? AND Field NOT IN (?, ?)', [t, k, PUT, DEL]);
    this.remove(t, k, h);
  }

  /* ---------------------------------------------------------------- rows coming and going */

  // Creates a row from its values if its parents exist; otherwise holds it.
  create(t, k, data, h) {
    const spec = this.spec[t];
    if (spec.toggle && !data.present) { this.hold(t, k, data, 'off'); return; }
    const parentKeys = spec.linkKey ? this.linkParentKeys(t, k) : Object.fromEntries((spec.parents ?? []).map((c) => [c, data[c]]));
    for (const [col, key] of Object.entries(parentKeys)) {
      if (key == null) continue;
      const target = spec.refs[col];
      if (this.dead(target, key)) { this.bury(t, k, h); return; }
      if (this.idOf(target, key) == null) {
        this.hold(t, k, data, 'parent');
        this.stats.held += 1;
        this.run("INSERT OR IGNORE INTO SyncWaiting (TargetTable, TargetKey, TableName, Key, Field) VALUES (?, ?, ?, ?, '*')", [target, key, t, k]);
        return;
      }
    }
    this.release(t, k);
    this.insert(t, k, data);
  }

  insert(t, k, data) {
    const spec = this.spec[t];
    const main = {}; const parts = {};
    for (const [col, value] of Object.entries(data)) {
      if (col === 'present') continue;
      const dot = col.indexOf('.');
      if (dot > 0) (parts[col.slice(0, dot)] ??= {})[col.slice(dot + 1)] = value;
      else main[col] = value;
    }
    if (spec.linkKey) Object.assign(main, this.linkIds(t, k));
    else main[spec.key] = k;
    for (const [col, target] of Object.entries(spec.refs ?? {})) {
      if (col in main && !(spec.linkKey ?? []).includes(col)) main[col] = this.resolve(target, main[col], t, k, col);
    }
    const cols = Object.keys(main);
    this.run(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => main[c] ?? null));
    if (spec.linkKey) return;
    const id = this.idOf(t, k);
    for (const [part, link] of Object.entries(spec.parts ?? {})) {
      const when = spec.optionalParts?.[part]; // [column, value]: created only for rows with that value (an item's own section's details)
      if (when && main[when[0]] !== when[1]) continue;
      const values = { [link]: id, ...(parts[part] ?? {}) };
      const pcols = Object.keys(values);
      this.run(`INSERT INTO ${part} (${pcols.join(', ')}) VALUES (${pcols.map(() => '?').join(', ')})`, pcols.map((c) => values[c] ?? null));
    }
    this.arrived(t, k, id);
  }

  // Changes columns of a row that exists here.
  write(t, k, id, values) {
    const spec = this.spec[t];
    const main = {}; const parts = {};
    for (const [col, value] of Object.entries(values)) {
      if (col === 'present') continue;
      if ((spec.linkKey ?? []).includes(col)) continue;
      const dot = col.indexOf('.');
      if (dot > 0) (parts[col.slice(0, dot)] ??= {})[col.slice(dot + 1)] = value;
      else main[col] = spec.refs?.[col] ? this.resolve(spec.refs[col], value, t, k, col) : value;
    }
    const where = spec.linkKey ? spec.linkKey.map((c) => `${c} = ?`).join(' AND ') : 'ID = ?';
    const whereBind = spec.linkKey ? spec.linkKey.map((c) => id[c]) : [id];
    const cols = Object.keys(main);
    if (cols.length) this.run(`UPDATE ${t} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE ${where}`, [...cols.map((c) => main[c] ?? null), ...whereBind]);
    // A row now of a kind whose details it didn't have (an item whose source moved to
    // another section): those details made, as a new row's would be. A part already there
    // stays, and one a put can't fill (a required column empty) isn't made.
    for (const [part, link] of Object.entries(spec.parts ?? {})) {
      const when = spec.optionalParts?.[part];
      if (!when || !(when[0] in main) || main[when[0]] !== when[1] || !parts[part]) continue;
      const pv = { [link]: id, ...parts[part] };
      const pcols = Object.keys(pv);
      this.run(`INSERT OR IGNORE INTO ${part} (${pcols.join(', ')}) VALUES (${pcols.map(() => '?').join(', ')})`, pcols.map((c) => pv[c] ?? null));
    }
    for (const [part, pv] of Object.entries(parts)) {
      // A column that can't be empty, left out of this put (it's null here), stays as it is.
      const must = this.required.get(part);
      const pcols = Object.keys(pv).filter((c) => !(pv[c] == null && must?.has(c)));
      if (!pcols.length) continue;
      this.run(`UPDATE ${part} SET ${pcols.map((c) => `${c} = ?`).join(', ')} WHERE ${spec.parts[part]} = ?`, [...pcols.map((c) => pv[c] ?? null), id]);
    }
  }

  // A link's key to this device's ID: empty if that row was deleted, and filled in later
  // if it hasn't arrived yet.
  resolve(target, key, t, k, col) {
    this.run('DELETE FROM SyncWaiting WHERE TableName = ? AND Key = ? AND Field = ?', [t, k, col]);
    if (key == null) return null;
    const id = this.idOf(target, key);
    if (id != null) return id;
    if (!this.dead(target, key)) {
      this.stats.linksWaited += 1;
      this.run('INSERT OR IGNORE INTO SyncWaiting (TargetTable, TargetKey, TableName, Key, Field) VALUES (?, ?, ?, ?, ?)', [target, key, t, k, col]);
    }
    return null;
  }

  // A row arrived: rows and links waiting for it can now be filled in.
  arrived(t, k, id) {
    for (const w of this.all('SELECT TableName, Key, Field FROM SyncWaiting WHERE TargetTable = ? AND TargetKey = ?', [t, k])) {
      this.run('DELETE FROM SyncWaiting WHERE TargetTable = ? AND TargetKey = ? AND TableName = ? AND Key = ? AND Field = ?', [t, k, w.TableName, w.Key, w.Field]);
      if (w.Field === '*') {
        const held = this.held(w.TableName, w.Key);
        if (held && held.reason === 'parent') this.create(w.TableName, w.Key, held.data, null);
      } else {
        const wid = this.idOf(w.TableName, w.Key);
        if (wid != null) this.run(`UPDATE ${w.TableName} SET ${w.Field} = ? WHERE ID = ?`, [id, wid]);
      }
    }
  }

  // A link row switched off: kept aside, with its values, until it's switched on again.
  switchOff(t, k, ids) {
    const spec = this.spec[t];
    const where = spec.linkKey.map((c) => `${c} = ?`).join(' AND ');
    const row = this.one(`SELECT * FROM ${t} WHERE ${where}`, spec.linkKey.map((c) => ids[c]));
    const data = { present: false };
    for (const col of columnsOf(t, this.spec).keys()) if (col !== 'present' && !spec.linkKey.includes(col) && row && col in row) data[col] = row[col];
    this.run(`DELETE FROM ${t} WHERE ${where}`, spec.linkKey.map((c) => ids[c]));
    this.hold(t, k, data, 'off');
  }

  // A row is deleted: it goes, with every row that can't exist without it. Links to it
  // from other rows become empty.
  remove(t, k, h) {
    const id = this.idOf(t, k);
    // Rows that need this one go first, and are marked gone for good too.
    for (const link of linksTo(t, this.spec)) {
      if (!link.parent) {
        this.run('DELETE FROM SyncWaiting WHERE TargetTable = ? AND TargetKey = ? AND Field = ?', [t, k, link.column]);
        continue;
      }
      if (id != null && !this.spec[t].linkKey) {
        const keyCol = this.spec[link.table].linkKey ? null : this.spec[link.table].key;
        if (keyCol) {
          for (const r of this.all(`SELECT ${keyCol} AS k FROM ${link.table} WHERE ${link.column} = ?`, [id])) this.bury(link.table, r.k, h);
        } else {
          for (const r of this.all(`SELECT * FROM ${link.table} WHERE ${link.column} = ?`, [id])) {
            this.bury(link.table, this.linkKeyOf(link.table, r), h);
          }
        }
      }
    }
    for (const w of this.all("SELECT TableName, Key FROM SyncWaiting WHERE TargetTable = ? AND TargetKey = ? AND Field = '*'", [t, k])) {
      this.bury(w.TableName, w.Key, h);
    }
    for (const r of this.all("SELECT TableName, Key FROM SyncHeld WHERE Reason = 'off' AND TableName IN (SELECT TableName FROM SyncHeld) AND Key LIKE ?", [`%${k}%`])) {
      const spec = this.spec[r.TableName];
      if (spec.linkKey && r.Key.split(SEP).includes(k) && spec.linkKey.some((c, i) => spec.refs[c] === t && r.Key.split(SEP)[i] === k)) this.bury(r.TableName, r.Key, h);
    }
    this.release(t, k);
    if (id != null) {
      const spec = this.spec[t];
      if (spec.linkKey) this.run(`DELETE FROM ${t} WHERE ${spec.linkKey.map((c) => `${c} = ?`).join(' AND ')}`, spec.linkKey.map((c) => id[c]));
      else this.run(`DELETE FROM ${t} WHERE ID = ?`, [id]);
    }
  }

  // Gone for good because something it needs was deleted.
  bury(t, k, h) {
    const deleted = this.deleteStamp(t, k);
    if (deleted != null) {
      if ((h ?? '') < deleted) this.setClock(t, k, DEL, h ?? '');
      return;
    }
    this.stats.removedWithParent += 1;
    this.setClock(t, k, DEL, h ?? '');
    this.run('DELETE FROM SyncClock WHERE TableName = ? AND Key = ? AND Field NOT IN (?, ?)', [t, k, PUT, DEL]);
    this.remove(t, k, h);
  }

  linkKeyOf(t, row) {
    const spec = this.spec[t];
    return spec.linkKey.map((c) => this.one(`SELECT ${this.spec[spec.refs[c]].key} AS k FROM ${spec.refs[c]} WHERE ID = ?`, [row[c]]).k).join(SEP);
  }

  /* ---------------------------------------------------------------- keeping it small */

  // Every device has applied every change older than the horizon, so those changes can't
  // arrive anywhere for the first time again, and any change still to come is newer.
  // That makes older stamps unnecessary, with two exceptions:
  //   - Deletes are kept: they stop a deleted row from being created again.
  //   - A group's old set leaves a mark (an empty stamp): a device that created the same
  //     row before hearing of it may still send a put, and a put's values must never
  //     undo a deliberate change, however old.
  // The horizon is kept with the library, so a change older than it that turns up again
  // (a log file delivered twice) is recognized and ignored.
  prune(horizon) {
    if (horizon <= this.horizon) return;
    this.run("DELETE FROM SyncClock WHERE Field = ? AND Stamp < ? AND TableName <> '*'", [PUT, horizon]);
    this.run("UPDATE SyncClock SET Stamp = '' WHERE Field NOT IN (?, ?) AND Stamp < ? AND Stamp <> '' AND Value IS NULL AND TableName <> '*'", [PUT, DEL, horizon]);
    this.run("INSERT OR REPLACE INTO SyncClock (TableName, Key, Field, Stamp) VALUES ('*', '*', 'horizon', ?)", [horizon]);
    this.horizon = horizon;
  }

  /* ---------------------------------------------------------------- checks */

  // The synced part of the library, by key, links as keys: what must match on every device.
  dump() {
    const keyOf = new Map();
    const key = (table, id) => {
      if (id == null) return null;
      if (!keyOf.has(table)) {
        keyOf.set(table, new Map(this.all(`SELECT ID, ${this.spec[table].key} AS k FROM ${table}`).map((r) => [r.ID, r.k])));
      }
      return keyOf.get(table).get(id) ?? `missing ${table} ${id}`;
    };
    const out = {};
    for (const [t, spec] of Object.entries(this.spec)) {
      const cols = [...columnsOf(t, this.spec).keys()].filter((c) => c !== 'present');
      const rows = this.all(`SELECT * FROM ${t}`);
      const parts = Object.fromEntries(Object.entries(spec.parts ?? {}).map(([p, link]) => [p, new Map(this.all(`SELECT * FROM ${p}`).map((r) => [r[link], r]))]));
      out[t] = rows.map((r) => {
        const k = spec.linkKey ? spec.linkKey.map((c) => key(spec.refs[c], r[c])).join(SEP) : r[spec.key];
        const o = { key: k };
        for (const c of cols) {
          const dot = c.indexOf('.');
          const value = dot > 0 ? parts[c.slice(0, dot)].get(r.ID)?.[c.slice(dot + 1)] : r[c];
          o[c] = spec.refs?.[c] ? key(spec.refs[c], value) : value;
        }
        return o;
      }).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    }
    return out;
  }
}

export { SEP, PUT, DEL };
