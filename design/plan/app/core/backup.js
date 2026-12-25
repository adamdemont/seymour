// Opening a saved copy: what it would change, putting it back as one step, and the way back. No drawing, no passwords.
/** Kept by the app about itself. A copy may add old lines here, and never writes over them or counts them. */
const OWN = new Set(['RecordChanges', 'ChangeBatches', 'RuleRuns', 'Notifications', 'Logs', 'RecentSearches', 'OutsideRequests']);
const SETUP = new Set(['Settings', 'ModuleSettings', 'Rules', 'RuleActions', 'RecordMarks']);
const cut = (id) => { const i = id.indexOf('|'); return [id.slice(0, i), id.slice(i + 1)]; };
/** One row with its links written as keys, so it means the same on another device. */
export function plainRow(s, table, k) { const r = s.byKey(table, k); if (!r) return null; const t = s.t(table); const o = { ...r }; delete o.ID; for (const c of t.columns) if (c.references && o[c.name]) o[c.name] = `@${s.get(c.references, o[c.name])?.Key}`; return o; }
export function applyRows(s, o) {
  s.recording = false; s.quiet = true; let n = 0;
  try {
    const l = Object.entries(o).filter(([id]) => s.tables.has(cut(id)[0]));
    for (const [id, r] of l) { const [t, k] = cut(id); const d = s.data.get(t); const cur = s.byKey(t, k); if (r === null) { if (cur) { d.rows.delete(cur.ID); d.keys.delete(k); for (const m of [s.records, s.dates, s.money, s.search, s.parts]) m.delete(id); } continue; } const ID = cur?.ID ?? d.next++; d.rows.set(ID, { ...cur, ID, Key: k }); d.keys.set(k, ID); n++; }
    for (const [id, r] of l) { if (r === null) continue; const [name] = cut(id); const t = s.t(name); const row = s.byKey(name, r.Key); for (const c of t.columns) { let v = r[c.name] ?? null; if (c.references && typeof v === 'string') v = s.byKey(c.references, v.slice(1))?.ID ?? null; row[c.name] = v; } row.TrashedAt = r.TrashedAt ?? null; row.CreatedAt = r.CreatedAt; row.UpdatedAt = r.UpdatedAt; }
    for (const [id, r] of l) if (r) { const [name] = cut(id); s.index(s.t(name), s.byKey(name, r.Key)); } s.rev++;
  } finally { s.recording = true; s.quiet = false; }
  return n;
}
const same = (a, b) => { const v = (x) => (x === undefined || x === null || x === '' ? null : typeof x === 'boolean' ? Number(x) : x); return v(a) === v(b); };
/** { changed, back, added, gone, stays, setup, rows, total }: what opening this copy would do here. Lists hold { table, key, title }. rows is only what differs. */
export function compareCopy(s, o) {
  const out = { changed: [], back: [], added: [], gone: [], stays: [], setup: 0, rows: {}, total: 0 }; const has = new Set();
  for (const [id, r] of Object.entries(o)) {
    const [table, key] = cut(id); if (!r || !s.tables.has(table)) continue; has.add(id); const cur = plainRow(s, table, key); if (OWN.has(table)) { if (!cur) out.rows[id] = r; continue; } if (!SETUP.has(table)) out.total++; const cols = cur && s.t(table).columns.filter((c) => !same(cur[c.name], r[c.name])).map((c) => c.name); const binned = cur && !same(cur.TrashedAt, r.TrashedAt); if (cur && !cols.length && !binned) continue; out.rows[id] = r;
    if (SETUP.has(table)) { out.setup++; continue; } const now = s.byKey(table, key); const x = { table, key, title: now ? s.title(table, now) : null, was: r.TrashedAt }; if (!cur) { if (!r.TrashedAt) out.added.push(x); } else if (binned && !r.TrashedAt) out.back.push(x); else if (binned) out.gone.push(x); else if (!r.TrashedAt) out.changed.push({ ...x, cols });
  }
  for (const [table, d] of s.data) if (!OWN.has(table) && !SETUP.has(table)) for (const r of d.rows.values()) if (!r.TrashedAt && !has.has(`${table}|${r.Key}`)) out.stays.push({ table, key: r.Key, title: s.title(table, r) }); return out;
}
/** Everything a copy would write over, as it is now. Kept before anything changes. */
export const keepBefore = (s, plan) => Object.fromEntries(Object.keys(plan.rows).map((id) => [id, plainRow(s, ...cut(id))]));
/** Puts the copy in place as one step with an Undo. Returns the step's ID, or null when nothing differed. */
export function openCopy(s, plan, label) {
  const changes = []; const ids = Object.keys(plan.rows); const snap = new Map(); for (const id of ids) { const [t, k] = cut(id); const cur = s.byKey(t, k); snap.set(id, cur ? { ...cur } : null); }
  applyRows(s, plan.rows); for (const id of ids) { const [table, k] = cut(id); const row = s.byKey(table, k); if (row) changes.push({ table, id: row.ID, old: snap.get(id), row: { ...row }, n: s.seq = (s.seq ?? 0) + 1 }); s.touched?.(table, k); }
  if (changes.length) s.keep({ Label: label, BatchKind: 'Import', changes }); s.changed(null); return changes.length ? s.lastBatch : null;
}
