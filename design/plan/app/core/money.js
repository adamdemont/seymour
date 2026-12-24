// What a thing costs, counting every payment once. The rules are written at the top of schema/d1-finances.schema.
import { today, addTo } from './dates.js';

/** Spent and Refunded lines of these records, with double entries taken out. keys: Set of "Table|Key". */
export function costLines(store, keys, { from = null, until = null } = {}) {
  const covered = new Set();
  // A cost row may say it pays an amount already on the record: then only the cost row counts.
  for (const c of store.all('RecordCosts')) if (c.CoversField && !c.IsEstimate) covered.add(`${c.EntityType}|${c.EntityKey}|${c.CoversField}`);
  const paid = new Map(); const out = [];
  for (const k of keys) for (const m of store.money.get(k) ?? []) {
    if (m.MoneyKind !== 'Spent' && m.MoneyKind !== 'Refunded') continue;
    if (covered.has(`${k}|${m.MoneyField}`)) continue;
    if ((from && !(m.MoneyDate >= from)) || (until && !(m.MoneyDate <= until))) continue;
    const row = store.byKey(m.EntityType, m.EntityKey);
    if (row?.IsEstimate) continue;
    // Two records naming the same payment (and the same part of it) are one payment. Parts of one row all count.
    const pay = m.TransactionKey ? `${m.TransactionKey}|${row?.TransactionSplitID ?? ''}|${m.MoneyKind}|${m.Amount}` : null;
    if (pay) { const by = paid.get(pay); if (by && by !== k) continue; paid.set(pay, k); }
    out.push({ ...m, Signed: m.MoneyKind === 'Spent' ? m.Amount : -m.Amount });
  }
  return out;
}
export const total = (lines) => Math.round(lines.reduce((s, l) => s + l.Signed, 0) * 100) / 100;

/** Everything whose cost belongs to one thing: its own row, its parts, and rows that point to it. */
export function costKeys(store, table, row) {
  const keys = new Set([`${table}|${row.Key}`]);
  const parts = (n, r, depth) => { for (const { table: t, col } of store.incoming.get(n) ?? []) if (store.t(t).meta.partOf === n && col === store.t(t).columns.find((c) => c.references === n)?.name) for (const x of store.where(t, { [col]: r.ID })) { keys.add(`${t}|${x.Key}`); if (depth < 2) parts(t, x, depth + 1); } };
  parts(table, row, 0);
  for (const { table: t, row: r, how } of store.related(table, row)) if (how === 'to' || how === 'about') { keys.add(`${t}|${r.Key}`); parts(t, r, 1); }
  for (const k of [...keys]) { const [t, key] = k.split('|'); for (const c of store.where('RecordCosts', { EntityType: t, EntityKey: key })) keys.add(`RecordCosts|${c.Key}`); }
  return keys;
}
export function yearlyCost(store, table, row, until = today()) {
  const lines = costLines(store, costKeys(store, table, row), { from: addTo(until, -12, 'months'), until });
  return { total: total(lines), lines };
}
