// Reads a screen's block (which table, which rows, which order) and a module's headline numbers. No drawing here.
import { near } from './near.js';
import { pick, steps, test } from './rules.js';
import { addTo, today, asDay } from './dates.js';
import { yearlyCost } from './money.js';

const ctxOf = (store) => ({ store, vars: { row: { table: null, row: null } }, old: null });
/** Does a row fit saved filters? {"Status": ["Sent", "No answer"], "PurchasePrice": {"over": 100}, "AnsweredAt": null}. A link is matched by the other record's Key. */
/** A day in a saved filter: a date, or "@today" with days added, so "the next 30 days" keeps moving. */
const dayAt = (x) => { const m = /^@today([+-]\d+)?$/.exec(x); return m ? addTo(today(), Number(m[1] ?? 0), 'days') : x; };
export function fits(store, table, row, filters) {
  const f = typeof filters === 'string' ? (() => { try { return JSON.parse(filters); } catch { return {}; } })() : filters ?? {};
  return Object.entries(f).every(([path, want]) => {
    let t = store.t(table); let v = row; let id = null; const ps = path.split('.'); for (const [i, p] of ps.entries()) { const c = t?.byName.get(p); v = v?.[p] ?? null; if (c?.references && v !== null) { const r = store.get(c.references, v); if (i < ps.length - 1) { v = r; t = store.t(c.references); } else { v = r?.Key ?? null; id = r?.ID ?? null; } } }
    const one = (w) => (w === null || w === 'empty' ? v === null || v === '' : w === 'filled' ? v !== null && v !== '' : typeof w === 'object' ? Object.entries(w).every(([k, x]) => (v === null ? false : k === 'over' ? Number(v) > x : k === 'under' ? Number(v) < x : k === 'atLeast' ? Number(v) >= x : k === 'atMost' ? Number(v) <= x : k === 'after' ? asDay(v) > dayAt(x) : k === 'before' ? asDay(v) < dayAt(x) : k === 'year' ? asDay(v)?.slice(0, 4) === String(Number(today().slice(0, 4)) + x) : k === 'not' ? v !== x : true)) : typeof w === 'boolean' ? !!v === w : String(v) === String(w) || (id !== null && String(id) === String(w)));
    return Array.isArray(want) ? want.some(one) : one(want);
  });
}
/** The rows of a saved view, in its order. */
export function viewRows(store, view) {
  const l = store.all(view.TableName).filter((r) => !store.secret(view.TableName, r) && (!view.CustomModuleID || r.CustomModuleID === view.CustomModuleID) && fits(store, view.TableName, r, view.Filters)); const m = /^(\w+)(?:\s+(asc|desc))?$/i.exec(view.Sort ?? ''); if (m && store.t(view.TableName).byName.has(m[1])) l.sort((a, b) => ((a[m[1]] ?? '') < (b[m[1]] ?? '') ? -1 : 1) * (/desc/i.test(m[2] ?? '') ? -1 : 1)); return l;
}
const open = (store, table, l) => (l.some((r) => store.secret(table, r)) ? l.filter((r) => !store.secret(table, r)) : l);
export const rowsFor = (store, block) => { const l = open(store, block.table, pick(ctxOf(store), { table: block.table, where: (typeof block.where === 'function' ? block.where({ store }) : block.where) ?? [], sort: block.sort ?? null, limit: block.limit ?? 2000 })); return block.type === 'row' || block.everywhere ? l : near(store, block.table, l); };
/** One headline number: { label, kind, table, where, field, ... } gives { value, note, table, row }. */
/** Whose job, visit or bill a record is, when it says so itself or through the job it belongs to. */
const personOf = (store, r) => { const id = r.PersonID ?? r.PatientPersonID ?? (r.PersonOrganizationID ? store.get('PersonOrganizations', r.PersonOrganizationID)?.PersonID : null); return id ? store.get('People', id) : null; };
export function glance(store, g, tools = {}) {
  if (g.kind === 'tool') { const r = runTool(store, tools[g.tool]); return { value: r.headline ?? null, note: g.note ?? null }; }
  const rows = rowsFor(store, g);
  if (g.kind === 'count') return { value: rows.length, note: g.note ?? null };
  if (g.kind === 'sum') return { value: Math.round(rows.reduce((s, r) => s + Number(r[g.field] ?? 0), 0) * 100) / 100, money: g.money !== false, unit: g.unit, note: g.note ?? null };
  if (g.kind === 'cost') return { value: Math.round(rows.reduce((s, r) => s + yearlyCost(store, g.table, r).total, 0) * 100) / 100, money: true, note: 'last 12 months' };
  if (g.kind === 'next' || g.kind === 'latest') {
    const now = today(); const l = rows.filter((r) => r[g.field] && (g.kind === 'next' ? asDay(r[g.field]) >= now : asDay(r[g.field]) <= now)).sort((a, b) => (asDay(a[g.field]) < asDay(b[g.field]) ? -1 : 1) * (g.kind === 'next' ? 1 : -1));
    // A payday or a review on your own page is yours first; anybody else's says whose it is.
    const job = store.t(g.table).byName.has('PersonOrganizationID'); const me = store.me?.()?.ID ?? null; const top = (job && l.find((r) => { const p = personOf(store, r); return !p || p.ID === me; })) || l[0];
    if (!top) return { value: null }; const who = job ? personOf(store, top) : null; const name = store.title(g.table, top);
    return { date: top[g.field], value: who && who.ID !== me ? `${store.title('People', who)}, ${name}` : name, table: g.table, row: top };
  }
  throw new Error(`glance kind ${g.kind}`);
}
const call = (v, ctx) => (typeof v === 'function' ? v(ctx) : v);
export const toolCtx = (store) => ({ store, today: today() });
/** The tool's fields with their choices and first values worked out. */
export function toolFields(store, tool) {
  const ctx = toolCtx(store);
  return (tool.fields ?? []).map((f) => {
    const o = { ...f, options: call(f.options, ctx), default: call(f.default, ctx) };
    // Example words show in gray inside the empty box, and are never read or saved. A long one shows its first lines.
    o.sample = call(f.sample, ctx) ?? null; if (o.sample !== null && f.type !== 'date') { const l = String(o.sample).split('\n'); const few = l.slice(0, 3).join('\n'); o.placeholder ??= `Such as ${few.length > 160 ? `${few.slice(0, 150).trim()}...` : `${few}${l.length > 3 ? '\n...' : ''}`}`; }
    if (f.type === 'row') { o.rows = rowsFor(store, f); if (o.default === undefined || o.default === null) o.default = f.optional ? null : o.rows[0]?.ID ?? null; }
    if (f.type === 'date' && o.default === 'today') o.default = today();
    if (f.type === 'select' && o.default === undefined) o.default = (typeof o.options?.[0] === 'object' ? o.options[0].value : o.options?.[0]) ?? null;
    if (f.type === 'checkbox') o.default ??= false;
    if (o.default === undefined) o.default = null;
    // The one thing a tool has to be told before it answers (first: [keys, 'what to ask']) is never filled in with a guess.
    if (tool.first?.[0].split(' ').includes(f.key) && (typeof f.default !== 'function' || (call(f.default, ctx) ?? null) === null)) o.default = null;
    // A list with nothing chosen says so, instead of showing its first choice as if it were picked. Few short choices are buttons, and none is pressed.
    if (f.type === 'select' && o.default === null && o.options?.length > (f.buttons ? 9 : 5) && !o.options.some((x) => ['', null, undefined].includes(x !== null && typeof x === 'object' ? x.value : x))) o.options = [{ value: null, label: 'Pick one' }, ...o.options];
    return o;
  });
}
/** What a tool's boxes hold when its gray examples are typed in: for checks and tests. */
export const tryValues = (store, tool) => Object.fromEntries(toolFields(store, tool).map((f) => [f.key, f.default ?? f.sample ?? null]));
export function runTool(store, tool, values = null) {
  const v = values ?? Object.fromEntries(toolFields(store, tool).map((f) => [f.key, f.default]));
  return tool.run(v, toolCtx(store)) ?? {};
}
export const canDo = (store, table, row, a) => !(store.hideLocked && store.isShut(table, row)) && (!a.if || test({ store, vars: { row: { table, row } }, old: null }, a.if));
/** Runs a button on a record as one step that can be undone. */
export function doAction(store, table, row, a) {
  const did = { rows: [], counts: {} };
  store.group(a.label, 'Edit', () => steps({ store, vars: { row: { table, row } }, old: null }, a.do, did));
  return did;
}
/** Saves what a tool offers: [{ table, set }]. A set value "@0" means the row saved by step 0. */
export function saveFrom(store, tool, list) {
  const out = [];
  store.group(tool.name, 'Edit', () => { for (const s of list) { const set = Object.fromEntries(Object.entries(s.set).map(([k, v]) => [k, typeof v === 'string' && /^@\d+(\.Key)?$/.test(v) ? out[Number.parseInt(v.slice(1), 10)].row[v.endsWith('.Key') ? 'Key' : 'ID'] : v])); out.push({ table: s.table, row: store.save(s.table, set, { id: s.id ?? null }) }); } });
  return out;
}
