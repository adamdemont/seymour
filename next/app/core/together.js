// Between the library you see and the one your devices share (library/sync.js). It says what changed here, and puts in what changed
// elsewhere. No drawing, no network, no keys.
import { applyRows, plainRow } from './backup.js';

const cut = (id) => { const i = id.indexOf('|'); return [id.slice(0, i), id.slice(i + 1)]; };
const plain = (v) => (v === undefined || v === '' ? null : typeof v === 'boolean' ? Number(v) : v);

/** Nobody looks these up in a record's history. */
const UNSEEN = new Set(['Settings', 'ModuleSettings', 'RecordMarks', 'Rules', 'RuleActions', 'RuleRuns', 'OutsideServices', 'AppDevices', 'RecordChanges', 'ChangeBatches']);

export class Together {
  /**
   * @param {{ store: any, sync: any, stays: any, shipped?: Map<string, any> }} o
   * shipped: ready-made rows as they come, by "Table|Key", so an untouched one is never sent.
   */
  constructor({ store, sync, stays, shipped = new Map() }) { this.store = store; this.sync = sync; this.stays = stays; this.shipped = shipped; this.had = new Set(sync.merge.view().rows.keys()); }
  rows() { const m = new Map(); for (const [n, d] of this.store.data) for (const k of d.keys.keys()) m.set(`${n}|${k}`, plainRow(this.store, n, k)); return m; }

  /**
   * What changed here, ready for sync.add(). touched: the rows written to here since the last time. Only those are compared, so a device
   * that stopped before it had put in what came from elsewhere can't take it back. Of those, the ones no longer there were deleted for
   * good. A row that is missing and wasn't touched comes back instead.
   */
  out(touched = new Set()) {
    const rows = this.rows(); const { on } = this.stays.choices(rows); this.sync.merge.leave = this.stays.leaves(on); const stay = this.staying = this.stays.all(rows); const { merge, clock } = this.sync; const seen = this.base ?? merge.view(); const list = [];
    for (const [id, r] of rows) {
      const o = this.stays.out(id, r, stay, on); const there = seen.rows.has(id);
      // It went before and is private now: the others let go of it. It stays here. A ready-made row has nothing to take back but the changes.
      if (!o) { if (there && merge.rows.get(id)?.p) { list.push(...merge.tell(id, null, clock, seen)); this.had.delete(id); } continue; }
      if (merge.rows.has(id) ? !touched.has(id) : this.shipped.has(id) && this.untouched(id, o)) continue; if (there || !merge.rows.get(id)?.d) list.push(...merge.tell(id, o, clock, seen));
    }
    for (const id of touched) if (!rows.has(id) && seen.rows.has(id)) { list.push(...merge.tell(id, null, clock, seen)); this.had.delete(id); }
    this.base = merge.view(); return list; // while a round is under way, what comes in must not look like something changed here
  }
  untouched(id, r) { const b = this.shipped.get(id); return this.store.t(cut(id)[0]).columns.every((c) => this.sync.merge.leave(cut(id)[0], c.name) || plain(b[c.name]) === plain(r[c.name])) && !r.TrashedAt; }

  /** Puts in what changed elsewhere. Call it right after out(), with nothing in between, so nothing typed meanwhile is written over. Returns the rows it changed: { "Table|Key": row or null }. */
  in() {
    const { store } = this; const { merge } = this.sync; const { rows: view, into } = merge.view(); const here = this.rows(); const { on, tables } = this.stays.choices(here); const o = {};
    for (const [id, r] of view) {
      const [t] = cut(id); const cur = here.get(id); if (this.staying?.has(id) || tables.has(t) || (this.shipped.has(id) && !merge.rows.has(id))) continue; const kind = merge.kinds.get(t); let same = !!cur; const row = { ...cur, Key: r.Key };
      for (const c of kind.groups.keys()) { if (merge.leave(t, c)) { if (!cur) row[c] = this.start(t, c); continue; } if (same && plain(cur[c]) !== r[c] && c !== 'CreatedAt') same = false; row[c] = r[c]; }
      if (same) continue; row.UpdatedAt = r.UpdatedAt ?? row.UpdatedAt; row.CreatedAt ??= row.UpdatedAt; o[id] = row;
    }
    // Deleted elsewhere, or now shown as another row. Only what came through here before: a row made again since then is this device's own.
    for (const id of this.had) if (!view.has(id) && here.has(id) && !this.staying?.has(id)) { if (merge.rows.get(id)?.d || into.has(id) || merge.view().waiting.has(id)) o[id] = null; } for (const id of into.keys()) if (here.has(id) && !this.staying?.has(id)) o[id] = null;
    // What stays here may point to a row that is now another one.
    if (into.size) for (const id of this.staying ?? []) { const r = here.get(id); if (!r) continue; let y = null; for (const c of store.t(cut(id)[0]).columns) { const v = r[c.name]; const to = c.references && typeof v === 'string' ? into.get(`${c.references}|${v.slice(1)}`) : null; if (to) (y ??= { ...r })[c.name] = `@${cut(to)[1]}`; } if (y) for (const p of store.poly) if (p.table === cut(id)[0] && y[p.type]) { const to = into.get(`${y[p.type]}|${y[p.key]}`); if (to) y[p.key] = cut(to)[1]; } if (y) o[id] = y; }
    this.had = new Set(view.keys()); this.base = null; if (!Object.keys(o).length) return o; this.steady(o); applyRows(store, o); return o;
  }
  /**
   * Two devices changed the same field, and neither had seen the other: the newer one counts. The other goes in the record's history here,
   * with its Put back button, instead of vanishing. lost: what sync.round() gave. Call it after in(). Returns the records: [{ table, key, title }].
   */
  remember(lost) {
    const s = this.store; const by = new Map(); const was = s.recording;
    for (const { id, values } of lost) {
      const [t, k] = cut(id); if (UNSEEN.has(t) || !s.tables.has(t)) continue; const row = s.byKey(t, k); if (!row) continue;
      for (const [c, v] of Object.entries(values)) {
        const col = s.t(t).byName.get(c); if (!col || c === 'CreatedAt' || c === 'TrashedAt' || this.sync.merge.leave(t, c)) continue; const old = plain(col.references && typeof v === 'string' ? s.byKey(col.references, v.slice(1))?.ID : v); const now = plain(row[c]);
        if (old === now || (old === null && v !== null)) continue; if (!by.has(id)) by.set(id, { table: t, key: k, title: s.title(t, row), fields: new Map() }); by.get(id).fields.set(c, [old, now]);
      }
    }
    const l = [...by.values()]; if (!l.length) return []; const text = (v) => (v === null ? null : String(v));
    try {
      s.recording = false; const b = s.save('ChangeBatches', { Label: `Changed on two devices: ${l[0].title}${l.length > 1 ? ` and ${l.length - 1} more` : ''}`, BatchKind: 'Sync', RowCount: l.reduce((n, r) => n + r.fields.size, 0), WhyNoUndo: 'Open the record and use Put back in its history.' });
      for (const r of l) for (const [c, [old, now]] of r.fields) s.save('RecordChanges', { ChangeBatchID: b.ID, EntityType: r.table, EntityKey: r.key, ChangeType: 'Changed', FieldName: c, OldValue: text(old), NewValue: text(now), ChangedBy: 'Sync', ConflictResult: 'Lost' });
    } finally { s.recording = was; }
    return l.map(({ table, key, title }) => ({ table, key, title }));
  }
  /** What a field this device keeps to itself starts as. */
  start(t, c) { const x = this.store.t(t).byName.get(c); return x?.type === 'BOOLEAN' && x.required ? 0 : null; }
  /** Undoing a step of yours must not undo what someone else changed on the same record since. */
  steady(o) {
    for (const changes of this.store.undoable?.values() ?? []) for (const c of changes) {
      const r = o[`${c.table}|${c.row.Key}`]; if (!r) continue; const cur = this.store.byKey(c.table, c.row.Key); if (!cur) continue;
      for (const col of this.store.t(c.table).columns) { let v = r[col.name] ?? null; if (col.references && typeof v === 'string') v = this.store.byKey(col.references, v.slice(1))?.ID ?? null; if (v !== (cur[col.name] ?? null)) { if (c.old) c.old = { ...c.old, [col.name]: v }; c.row = { ...c.row, [col.name]: v }; } }
      if ((r.TrashedAt ?? null) !== (cur.TrashedAt ?? null)) { if (c.old) c.old = { ...c.old, TrashedAt: r.TrashedAt ?? null }; c.row = { ...c.row, TrashedAt: r.TrashedAt ?? null }; }
    }
  }
}
