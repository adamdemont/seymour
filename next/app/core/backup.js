// Opening a saved copy: what it would change, putting it back as one step, and the way back. No drawing, no passwords.
import { titleOf } from './registry.js';

/** Kept by the app about itself. A copy may add old lines here, and never writes over them or counts them. */
const OWN = new Set(['RecordChanges', 'ChangeBatches', 'RuleRuns', 'Notifications', 'Logs', 'RecentSearches', 'OutsideRequests']);
const SETUP = new Set(['Settings', 'ModuleSettings', 'Rules', 'RuleActions', 'RecordMarks']);
const cut = (id) => { const i = id.indexOf('|'); return [id.slice(0, i), id.slice(i + 1)]; };
/** One row with its links written as keys, so it means the same on another device. */
export function plainRow(s, table, k) { const r = s.byKey(table, k); if (!r) return null; const t = s.t(table); const o = { ...r }; delete o.ID; for (const c of t.columns) if (c.references && o[c.name]) o[c.name] = `@${s.get(c.references, o[c.name])?.Key}`; return o; }
/** A copy is a file, so it may hold anything. Only rows shaped like ours go on: plain values under their own Key, and a number that is one. The rest is left out. */
export function cleanCopy(o) {
  const out = {}; if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  for (const [id, r] of Object.entries(o)) {
    const [t, k] = cut(id); if (!id.includes('|') || !/^\w+$/.test(t) || !k || k.length > 1000 || !r || typeof r !== 'object' || Array.isArray(r)) continue; const y = {};
    for (const [c, v] of Object.entries(r)) if (/^[A-Za-z]\w*$/.test(c) && (v === null || typeof v === 'string' || typeof v === 'boolean' || Number.isFinite(v))) y[c] = v;
    y.Key = k; if (!(Number.isInteger(y.ID) && y.ID > 0 && y.ID < 1e12)) delete y.ID; for (const c of ['CreatedAt', 'UpdatedAt', 'TrashedAt']) if (y[c] !== undefined && typeof y[c] !== 'number') y[c] = null; out[id] = y;
  }
  return out;
}
export function applyRows(s, o) {
  s.recording = false; s.quiet = true; let n = 0;
  try {
    const l = Object.entries(o).filter(([id]) => s.tables.has(cut(id)[0]));
    for (const [id, r] of l) { const [t, k] = cut(id); const d = s.data.get(t); const cur = s.byKey(t, k); if (r === null) { if (cur) { d.rows.delete(cur.ID); d.keys.delete(k); for (const m of [s.records, s.dates, s.money, s.search, s.parts]) m.delete(id); } continue; } const ID = cur?.ID ?? (r.ID && !d.rows.has(r.ID) ? r.ID : d.next); d.next = Math.max(d.next, ID + 1); d.rows.set(ID, { ...cur, ID, Key: k }); d.keys.set(k, ID); n++; }
    for (const [id, r] of l) { if (r === null) continue; const [name] = cut(id); const t = s.t(name); const row = s.byKey(name, r.Key); for (const c of t.columns) { let v = r[c.name] ?? null; if (c.references && typeof v === 'string') v = s.byKey(c.references, v.slice(1))?.ID ?? null; row[c.name] = v; } row.TrashedAt = r.TrashedAt ?? null; row.CreatedAt = r.CreatedAt; row.UpdatedAt = r.UpdatedAt; }
    for (const [id, r] of l) if (r) { const [name] = cut(id); s.index(s.t(name), s.byKey(name, r.Key)); } s.rev++;
  } finally { s.recording = true; s.quiet = false; }
  return n;
}
const same = (a, b) => { const v = (x) => (x === undefined || x === null || x === '' ? null : typeof x === 'boolean' ? Number(x) : x); return v(a) === v(b); }; const blank = (v) => v === null || v === undefined || v === '';
/** Rows the app makes by itself (a step of a ready-made list, a rule's memory, a setting) are the same row on every device, whatever key an older copy gave them. */
const NATURAL = { TaskTemplateItems: [['TaskTemplateID', 'ParentItemID', 'Name']], RuleRuns: [['DedupeKey']], Settings: [['SettingKey']], ModuleSettings: [['ModuleCode']], RecordMarks: [['EntityType', 'EntityKey']], People: [['IsMe']], Rules: [['RuleKey']] };
const naturals = (t) => [...(NATURAL[t.name] ?? []), ...t.columns.filter((c) => c.unique || c.uniqueWhenPresent).map((c) => [c.name]), ...(t.unique ?? []), ...(t.uniqueWhenPresent ?? [])];
const LOOSE = new Set(['ParentItemID']); const byRule = (list) => { const l = new Set(); for (const r of list) if (r && r.ChangeType === 'Added' && r.ChangedBy === 'Rule') l.add(`${r.EntityType}|${r.EntityKey}`); return l; };
/** The copy with its rows named as they are here. A row is matched by its Key first, then by what makes it one of a kind. Returns the rows, and the ones that had another key. */
export function matchCopy(s, o) {
  const swap = new Map(); const wait = []; const taken = new Map(); const tables = new Set();
  for (const [id, r] of Object.entries(o)) { if (!r) continue; const [n, k] = cut(id); if (!s.tables.has(n)) continue; if (s.byKey(n, k)) { if (!taken.has(n)) taken.set(n, new Set()); taken.get(n).add(k); } else { wait.push([id, n, k, r]); tables.add(n); } }
  if (!wait.length) return { rows: o, swap };
  const ruleThere = byRule(Object.entries(o).filter(([id]) => id.startsWith('RecordChanges|')).map(([, r]) => r)); const ruleHere = byRule(s.data.get('RecordChanges')?.rows.values() ?? []);
  const keyOf = (n, k) => swap.get(`${n}|${k}`) ?? k; const read = (n, r, c) => { const v = r[c.name]; return c.references && typeof v === 'string' && v[0] === '@' ? `@${keyOf(c.references, v.slice(1))}` : typeof v === 'boolean' ? Number(v) : v; };
  const sign = (t, row, cols) => { const l = []; for (const n of cols) { const c = t.byName.get(n); if (!c) return null; let v = read(t.name, row, c); if (n === 'EntityKey' && row.EntityType) v = keyOf(row.EntityType, v); if (blank(v) && !LOOSE.has(n)) return null; if (n === 'IsMe' && !v) return null; l.push(typeof v === 'string' ? v.trim().toLowerCase() : v ?? ''); } return `${cols}=${JSON.stringify(l)}`; };
  // What a rule made is matched by what it says, what it is about and its day.
  const said = (t) => [...new Set([...(t.meta.title ?? []).filter((c) => t.byName.has(c)), 'Name', 'Title', 'EntityType', 'EntityKey', ...t.columns.filter((c) => c.references || c.type === 'DATE').map((c) => c.name)])].filter((c) => t.byName.has(c)); const loud = (t, row) => JSON.stringify(said(t).map((n) => { const v = read(t.name, row, t.byName.get(n)); return blank(v) ? '' : n === 'EntityKey' ? keyOf(row.EntityType, v) : v; }));
  const here = new Map(); for (const n of tables) { const t = s.t(n); const m = new Map(); for (const r of s.data.get(n).rows.values()) { if (taken.get(n)?.has(r.Key)) continue; const row = plainRow(s, n, r.Key); const put = (k) => { if (k) (m.get(k) ?? m.set(k, []).get(k)).push(r.Key); }; for (const cols of naturals(t)) put(sign(t, row, cols)); if (ruleHere.has(`${n}|${r.Key}`)) put(`rule=${loud(t, row)}`); } here.set(n, m); }
  let left = wait; const used = new Set(); for (let turn = 0; turn < 6 && left.length; turn++) {
    const next = []; for (const w of left) { const [id, n, , r] = w; const t = s.t(n); const m = here.get(n); let hit = null; if (m.size) { for (const cols of [...naturals(t), ...(ruleThere.has(id) ? [null] : [])]) { const k = cols ? sign(t, r, cols) : `rule=${loud(t, r)}`; hit = k && m.get(k)?.find((x) => !used.has(`${n}|${x}`)); if (hit) break; } } if (hit) { swap.set(id, hit); used.add(`${n}|${hit}`); } else next.push(w); }
    if (next.length === left.length) break; left = next;
  }
  if (!swap.size) return { rows: o, swap }; const rows = {}; const poly = new Map(); for (const p of s.poly) (poly.get(p.table) ?? poly.set(p.table, []).get(p.table)).push(p);
  for (const [id, r] of Object.entries(o)) { const [n, k] = cut(id); if (!r || !s.tables.has(n)) { rows[id] = r; continue; } const y = { ...r, Key: keyOf(n, k) }; for (const c of s.t(n).columns) if (c.references) y[c.name] = read(n, r, c); for (const p of poly.get(n) ?? []) if (r[p.type] && r[p.key]) y[p.key] = keyOf(r[p.type], r[p.key]); rows[`${n}|${y.Key}`] = y; }
  return { rows, swap: new Set([...swap].map(([id, k]) => `${cut(id)[0]}|${k}`)) };
}
/** When a person last changed each field of each record: { "Table|Key": { field: time, "*": added } }. What rules did, and what an earlier copy brought, is not theirs. */
function edits(changes, undone) {
  const out = new Map(); for (const r of changes) { if (!r || r.ChangedBy === 'Rule' || r.ChangedBy === 'Sync' || undone(r)) continue; const k = `${r.EntityType}|${r.EntityKey}`; const e = out.get(k) ?? out.set(k, {}).get(k); const f = r.ChangeType === 'Added' ? '*' : r.FieldName ?? '?'; e[f] = Math.max(e[f] ?? 0, Number(r.ChangedAt ?? r.CreatedAt) || 0); } return out;
}
const touched = (r) => (r.UpdatedAt ?? 0) - (r.CreatedAt ?? 0) > 50 && Math.abs((r.UpdatedAt ?? 0) - (r.LastRanAt ?? 0)) > 50;
/**
 * What opening this copy would do here. Lists hold { table, key, title, own }; own is something a person put in, and those come first. rows is only what gets written.
 * keep "newest" (the usual way): each field stays as whoever changed it last left it, so nothing entered on either side is lost. keep "copy": everything goes back to how the copy has it.
 * kept lists what was changed here later than in the copy, and so stays.
 */
export function compareCopy(s, o0, { keep = 'newest' } = {}) {
  const out = { changed: [], back: [], added: [], gone: [], stays: [], kept: [], setup: 0, rows: {}, total: 0, mine: 0, keep }; const has = new Set(); const { rows: o, swap } = matchCopy(s, o0); const newest = keep === 'newest';
  const log = Object.entries(o).filter(([id]) => id.startsWith('RecordChanges|')).map(([, r]) => r); const there = edits(log, (r) => !!o[`ChangeBatches|${String(r.ChangeBatchID ?? '').slice(1)}`]?.UndoneAt); const here = edits(s.data.get('RecordChanges')?.rows.values() ?? [], (r) => !!s.get('ChangeBatches', r.ChangeBatchID)?.UndoneAt);
  const get = (n, v) => (typeof v === 'string' && v[0] === '@' ? o[`${n}|${v.slice(1)}`] ?? s.byKey(n, v.slice(1)) : typeof v === 'number' ? s.get(n, v) : null); const nameOf = (t, r) => { try { return titleOf(t, r, s.tables, get) || null; } catch { return null; } };
  for (const [id, r] of Object.entries(o)) {
    const [table, key] = cut(id); if (!r || !s.tables.has(table)) continue; has.add(id); const cur = plainRow(s, table, key); if (OWN.has(table)) { if (!cur) out.rows[id] = r; continue; } const C = there.get(id) ?? {}; const L = here.get(id) ?? {}; const own = !!Object.keys(C).length; const t = s.t(table);
    if (!SETUP.has(table)) { out.total++; if (own && !r.TrashedAt) out.mine++; } const cols = cur ? t.columns.filter((c) => !same(cur[c.name], r[c.name])).map((c) => c.name) : []; const binned = !!cur && !same(cur.TrashedAt, r.TrashedAt); if (cur && !cols.length && !binned) continue;
    if (SETUP.has(table)) { const put = cur && !cols.filter((c) => !/^(?:LastRanAt|AcceptedCount|DeclinedCount|OpenCount|LastOpenedAt)$/.test(c)).length && !binned ? null : cur && newest && touched(cur) && !(touched(r) && r.UpdatedAt > cur.UpdatedAt) ? null : r; if (put) { out.rows[id] = put; out.setup++; } continue; }
    const row = s.byKey(table, key); const x = { table, key, title: row ? s.title(table, row) : nameOf(t, r), own: own || !!Object.keys(L).length, was: r.TrashedAt };
    if (!cur) { out.rows[id] = r; if (!r.TrashedAt) out.added.push({ ...x, own }); continue; }
    const at = (e, c) => Math.max(e[c] ?? 0, e['*'] ?? 0); const last = (e) => Math.max(0, ...Object.values(e)); const put = { ...cur }; const took = []; const left = [];
    for (const c of cols) { const a = at(C, c); const b = at(L, c); const take = !newest || (a || b ? a >= b : blank(cur[c]) || (swap.size && swap.has(id))); if (take) { put[c] = r[c]; took.push(c); } else if (b) left.push(c); }
    let bin = false; if (binned) { if (!r.TrashedAt) { put.TrashedAt = null; bin = true; } else if (cur.TrashedAt || !newest || last(L) <= r.TrashedAt) { put.TrashedAt = r.TrashedAt; bin = !cur.TrashedAt; } }
    if (left.length && !r.TrashedAt && !cur.TrashedAt) out.kept.push({ ...x, cols: left, copy: nameOf(t, r) }); if (!took.length && same(put.TrashedAt, cur.TrashedAt)) continue;
    put.UpdatedAt = Math.max(cur.UpdatedAt ?? 0, r.UpdatedAt ?? 0); out.rows[id] = put; if (bin && !put.TrashedAt) out.back.push(x); else if (bin) out.gone.push(x); else if (!put.TrashedAt) out.changed.push({ ...x, cols: took });
  }
  for (const [table, d] of s.data) if (!OWN.has(table) && !SETUP.has(table) && table !== 'LibraryExports') for (const r of d.rows.values()) if (!r.TrashedAt && !has.has(`${table}|${r.Key}`)) out.stays.push({ table, key: r.Key, title: s.title(table, r), own: here.has(`${table}|${r.Key}`) });
  for (const k of ['changed', 'back', 'added', 'gone', 'stays', 'kept']) out[k].sort((a, b) => Number(b.own) - Number(a.own) || rank(s, a.table) - rank(s, b.table)); return out;
}
/** People and things before the papers about them, and lines that live inside something else last. */
const FIRST = ['People', 'Pets', 'Homes', 'Vehicles', 'Organizations', 'CalendarEvents', 'Tasks', 'PersonMedications', 'Allergies', 'Transactions', 'RecurringTransactions', 'Notes']; const rank = (s, n) => { const i = FIRST.indexOf(n); return i >= 0 ? i : s.t(n).meta.part ? 99 : 50; };
/** Everything a copy would write over, as it is now. Kept before anything changes. */
export const keepBefore = (s, plan) => Object.fromEntries(Object.keys(plan.rows).map((id) => [id, plainRow(s, ...cut(id))]));
/** Puts the copy in place as one step with an Undo. Returns the step's ID, or null when nothing differed. */
export function openCopy(s, plan, label) {
  const changes = []; const ids = Object.keys(plan.rows); const snap = new Map(); for (const id of ids) { const [t, k] = cut(id); const cur = s.byKey(t, k); snap.set(id, cur ? { ...cur } : null); }
  applyRows(s, plan.rows); for (const id of ids) { const [table, k] = cut(id); const row = s.byKey(table, k); if (row) changes.push({ table, id: row.ID, old: snap.get(id), row: { ...row }, n: s.seq = (s.seq ?? 0) + 1 }); s.touched?.(table, k); }
  if (changes.length) { const who = s.who; s.who = 'Sync'; try { s.keep({ Label: label, BatchKind: 'Import', changes }); } finally { s.who = who; } } s.changed(null); return changes.length ? s.lastBatch : null;
}
