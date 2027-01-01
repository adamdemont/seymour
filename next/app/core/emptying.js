// What leaves the Trash for good: after the days you chose, or when you empty it. Not a screen.
// A record takes its own parts along (the steps of a recipe, the posts of a feed you left), its marks, tags and history. It stays when something you
// still have can't be without it, such as an account with payments in it. A link that may be empty is emptied, and nothing else is touched.
import { clock } from './dates.js';
import { readyMade } from './yours.js';
import { OWN_COPY } from '../../library/stays.js';

/** About another record and nothing by themselves. */
const ABOUT = new Set(['RecordChanges', 'RecordMarks', 'RecordTags', 'RecordLinks', 'RecordReminders', 'Notifications']);
const idOf = (t, r) => `${t}|${r.Key}`;
/** Ready-made rows would come back with the next opening, and what an outside site sent (its Key has a colon) with the next answer. Both stay listed, so they stay away. */
const returns = (s, t, r) => readyMade(s.t(t), r) || Number(r.ID) < 100001 || String(r.Key).includes(':');
const saved = (r) => !!(r.SavedAt || r.WhySaved || r.KeepApart);
/** Can't this row be without the one it points to? */
const needs = (s, from, col, r) => { const t = s.t(from); const only = (l) => l.includes(col) && l.every((c) => c === col || r[c] === null || r[c] === undefined); return !!t.byName.get(col).required || t.oneOf.some(only) || t.checks.some((x) => /^\w+ IS NOT NULL(?: OR \w+ IS NOT NULL)+$/.test(x) && only(x.split(' OR ').map((y) => y.split(' ')[0]))); };
/** Does this row go when the one it points to through this column goes? */
function along(s, from, col, to, r) {
  const t = s.t(from); if (OWN_COPY.has(from)) return needs(s, from, col, r); if (from === 'Posts' && col === 'FeedID') return !saved(r);
  return t.meta.partOf === to && t.columns.find((c) => c.references === to)?.name === col;
}

/** What can go now: { go: Map("Table|Key" -> { table, row }), stay: [{ table, row, by }] }, stay being what is in the Trash long enough and has to wait, and by the record that needs it. days: 0 for all of it. */
export function leaving(s, { days = 0, only = null } = {}) {
  const until = clock.now() - days * 864e5; const asked = []; for (const [table, d] of s.data) if (!OWN_COPY.has(table)) for (const row of d.rows.values()) if (row.TrashedAt && row.TrashedAt <= until && (!only || only === idOf(table, row))) asked.push({ table, row });
  const links = new Map(); const wanted = new Set(asked.map((x) => x.table)); const into = (table) => { // rows by what they point to, worked out once for each table
    if (!links.has(table)) links.set(table, (s.incoming.get(table) ?? []).map(({ table: from, col }) => { const m = new Map(); for (const r of s.data.get(from).rows.values()) if (r[col] !== null && r[col] !== undefined) (m.get(r[col]) ?? m.set(r[col], []).get(r[col])).push(r); return { from, col, m }; }).filter((x) => x.m.size)); return links.get(table); };
  for (const t of wanted) into(t); const about = new Map(); for (const { table, type, key } of s.poly) for (const r of s.data.get(table).rows.values()) if (r[type] && r[key]) { const k = `${r[type]}|${r[key]}`; (about.get(k) ?? about.set(k, []).get(k)).push({ table, type, key, row: r }); }
  const pointing = (table, row) => into(table).flatMap(({ from, col, m }) => (m.get(row.ID) ?? []).map((r) => ({ from, col, r })));
  const clings = (x) => ABOUT.has(x.table) || !!s.t(x.table).byName.get(x.key).required;
  // One at a time with everything that goes along, so one that has to stay never holds up the others.
  const all = (x) => { const l = new Map([[idOf(x.table, x.row), x]]); for (const [id, y] of l) { for (const { from, col, r } of pointing(y.table, y.row)) if (along(s, from, col, y.table, r)) l.set(idOf(from, r), { table: from, row: r }); for (const a of about.get(id) ?? []) if (clings(a)) l.set(idOf(a.table, a.row), { table: a.table, row: a.row }); } return l; };
  let sets = asked.filter((x) => !returns(s, x.table, x.row)).map((x) => ({ x, l: all(x) })); const held = new Map(); let go;
  for (;;) { go = new Map(); for (const { l } of sets) for (const [id, y] of l) go.set(id, y); const ok = sets.filter(({ x, l }) => { for (const y of l.values()) for (const { from, col, r } of pointing(y.table, y.row)) if (!go.has(idOf(from, r)) && needs(s, from, col, r)) { held.set(x, { table: from, row: r }); return false; } return true; }); if (ok.length === sets.length) break; sets = ok; }
  return { go, stay: asked.filter((x) => !go.has(idOf(x.table, x.row))).map((x) => ({ ...x, by: held.get(x) ?? null })) };
}
/** Someone whose details you erased has no name here any more, but the history still knows it, and so does that of the notes it was taken out of. After the days, that history goes, too. */
function forgotten(s, days) {
  const until = clock.now() - days * 864e5; const who = new Set(); for (const p of s.data.get('People').rows.values()) if (p.FirstName === 'Someone' && !p.LastName && p.UpdatedAt <= until) who.add(p.Key); const before = new Map(); if (!who.size) return { before, l: [] };
  const all = [...s.data.get('RecordChanges').rows.values()]; const steps = new Map(); for (const c of all) if (c.EntityType === 'People' && who.has(c.EntityKey)) { before.set(`People|${c.EntityKey}`, Infinity); if (c.FieldName === 'FirstName' && c.NewValue === 'Someone') steps.set(c.ChangeBatchID, c.CreatedAt); }
  for (const c of all) if (c.EntityType !== 'People' && steps.has(c.ChangeBatchID)) before.set(`${c.EntityType}|${c.EntityKey}`, steps.get(c.ChangeBatchID)); return { before, l: all.filter((c) => before.has(`${c.EntityType}|${c.EntityKey}`) && (steps.has(c.ChangeBatchID) || c.CreatedAt <= before.get(`${c.EntityType}|${c.EntityKey}`))) };
}
/** Lets them go for good. Returns { gone, stayed }: how many of the things in the Trash went, and how many had to stay. */
export function empty(s, o) {
  const { go, stay } = leaving(s, o); const gone = [...go.values()].filter((x) => x.row.TrashedAt).length; const old = o?.only ? { before: new Map(), l: [] } : forgotten(s, o?.days ?? 0); for (const row of old.l) go.set(idOf('RecordChanges', row), { table: 'RecordChanges', row }); if (!go.size) return { gone: 0, stayed: stay.length }; const was = [s.recording, s.quiet]; s.recording = false; s.quiet = true;
  const ids = new Map(); for (const { table, row } of go.values()) (ids.get(table) ?? ids.set(table, new Set()).get(table)).add(row.ID);
  try {
    const clear = (table, r, cols) => { const d = s.data.get(table); const next = { ...r, UpdatedAt: clock.now() }; for (const c of cols) next[c] = null; s.touched?.(table, r.Key); s.rev++; d.rows.set(r.ID, next); s.index(s.t(table), next); };
    for (const [to, l] of ids) for (const { table, col } of s.incoming.get(to) ?? []) for (const r of [...s.data.get(table).rows.values()]) if (l.has(r[col]) && !go.has(idOf(table, r))) clear(table, r, [col]);
    for (const { table, type, key } of s.poly) for (const r of [...s.data.get(table).rows.values()]) if (r[key] && go.has(`${r[type]}|${r[key]}`) && !go.has(idOf(table, r))) clear(table, r, s.t(table).byName.get(type).required ? [key] : [type, key]);
    // A step that could bring one of them back can't be undone any more, and a step that was only about them says nothing now.
    for (const [b, changes] of s.undoable ?? []) if (changes.some((c) => go.has(`${c.table}|${c.row.Key}`) || old.before.has(`${c.table}|${c.row.Key}`))) s.undoable.delete(b);
    const steps = new Set([...go.values()].filter((x) => x.table === 'RecordChanges').map((x) => x.row.ChangeBatchID)); for (const { table, row } of go.values()) s.drop(table, row.ID);
    for (const r of s.data.get('RecordChanges').rows.values()) steps.delete(r.ChangeBatchID); const used = (id) => (s.incoming.get('ChangeBatches') ?? []).some(({ table, col }) => { for (const r of s.data.get(table).rows.values()) if (r[col] === id) return true; return false; });
    for (const b of steps) if (b && s.get('ChangeBatches', b) && !used(b)) s.drop('ChangeBatches', b); else if (b && s.get('ChangeBatches', b)) s.save('ChangeBatches', { Label: 'Something deleted for good' }, { id: b });
  } finally { [s.recording, s.quiet] = was; }
  s.changed(null); return { gone, stayed: stay.length };
}
