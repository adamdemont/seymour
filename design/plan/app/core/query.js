// Reads a screen's block (which table, which rows, which order) and a module's headline numbers. No drawing here.
import { pick, steps, test } from './rules.js';
import { today, asDay } from './dates.js';
import { yearlyCost } from './money.js';

const ctxOf = (store) => ({ store, vars: { row: { table: null, row: null } }, old: null });
export const rowsFor = (store, block) => pick(ctxOf(store), { table: block.table, where: block.where ?? [], sort: block.sort ?? null, limit: block.limit ?? 2000 });
/** One headline number: { label, kind, table, where, field, ... } gives { value, note, table, row }. */
export function glance(store, g, tools = {}) {
  if (g.kind === 'tool') { const r = runTool(store, tools[g.tool]); return { value: r.headline ?? null, note: g.note ?? null }; }
  const rows = rowsFor(store, g);
  if (g.kind === 'count') return { value: rows.length, note: g.note ?? null };
  if (g.kind === 'sum') return { value: Math.round(rows.reduce((s, r) => s + Number(r[g.field] ?? 0), 0) * 100) / 100, money: g.money !== false, unit: g.unit, note: g.note ?? null };
  if (g.kind === 'cost') return { value: Math.round(rows.reduce((s, r) => s + yearlyCost(store, g.table, r).total, 0) * 100) / 100, money: true, note: 'last 12 months' };
  if (g.kind === 'next' || g.kind === 'latest') {
    const now = today(); const l = rows.filter((r) => r[g.field] && (g.kind === 'next' ? asDay(r[g.field]) >= now : asDay(r[g.field]) <= now)).sort((a, b) => (asDay(a[g.field]) < asDay(b[g.field]) ? -1 : 1) * (g.kind === 'next' ? 1 : -1));
    return l[0] ? { date: l[0][g.field], value: store.title(g.table, l[0]), table: g.table, row: l[0] } : { value: null };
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
    if (f.type === 'row') { o.rows = rowsFor(store, f); if (o.default === undefined || o.default === null) o.default = f.optional ? null : o.rows[0]?.ID ?? null; }
    if (f.type === 'date' && o.default === 'today') o.default = today();
    if (f.type === 'select' && o.default === undefined) o.default = (typeof o.options?.[0] === 'object' ? o.options[0].value : o.options?.[0]) ?? null;
    if (f.type === 'checkbox') o.default ??= false;
    if (o.default === undefined) o.default = null;
    return o;
  });
}
export function runTool(store, tool, values = null) {
  const v = values ?? Object.fromEntries(toolFields(store, tool).map((f) => [f.key, f.default]));
  return tool.run(v, toolCtx(store)) ?? {};
}
export const canDo = (store, table, row, a) => !a.if || test({ store, vars: { row: { table, row } }, old: null }, a.if);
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
