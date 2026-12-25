// What a thing costs, counting every payment once. The rules are written at the top of schema/d1-finances.schema.
import { today, addTo, daysBetween } from './dates.js';

const cents = (n) => Math.round(n * 100) / 100;
const whole = (d) => (d ? `${d}${'-01-01'.slice(d.length - 4)}`.slice(0, 10) : null); // 2026 counts from January 1, 2026-05 from May 1
/** Two records about the same payment and the same amount are one cost when one of them points at the other. */
function tied(store, a, b) {
  const points = (x, y) => (x.row.EntityType === y.table && x.row.EntityKey === y.row.Key) || store.t(x.table).columns.some((c) => c.references === y.table && x.row[c.name] === y.row.ID);
  return points(a, b) || points(b, a);
}
/** Several records can name one bank payment. Together they never count for more than it was: the biggest keeps its amount, the rest share what is left. */
function capped(store, recs) {
  const first = recs[0].lines[0]; const t = store.byKey('Transactions', first.TransactionKey);
  const list = recs.map((r) => ({ ...r, amt: cents(Math.abs(r.lines.reduce((s, l) => s + l.Amount, 0))) })).sort((a, b) => b.amt - a.amt);
  let left = Math.max(Math.abs(Number(t?.Amount ?? 0)), list[0].amt); const parts = new Map(); const kept = [];
  for (const r of list) {
    if (kept.some((k) => k.amt === r.amt && tied(store, k, r))) continue;
    const s = store.get('TransactionSplits', r.row.TransactionSplitID); let room = left;
    if (s) { if (!parts.has(s.ID)) parts.set(s.ID, Math.max(Math.abs(Number(s.Amount)), r.amt)); room = Math.min(room, parts.get(s.ID)); }
    let take = cents(Math.min(r.amt, room)); if (take <= 0) continue; left = cents(left - take); if (s) parts.set(s.ID, cents(parts.get(s.ID) - take));
    const lines = []; for (const l of r.lines) { const v = cents(Math.min(Math.abs(l.Amount), take)); take = cents(take - v); if (v) lines.push(v === Math.abs(l.Amount) ? l : { ...l, Amount: Math.sign(l.Amount) * v, WholeAmount: l.Amount }); }
    kept.push({ ...r, lines });
  }
  return kept.flatMap((r) => r.lines);
}
/** Spent and Refunded lines of these records, with double entries taken out. keys: Set of "Table|Key". A cost that covers a stretch of
 *  time (a year of insurance) counts for the days of it that fall between from and until; WholeAmount then holds what was paid. */
export function costLines(store, keys, { from = null, until = null } = {}) {
  const covered = new Set();
  // A cost row may say it pays an amount already on the record: then only the cost row counts.
  for (const c of store.all('RecordCosts')) if (c.CoversField && !c.IsEstimate) covered.add(`${c.EntityType}|${c.EntityKey}|${c.CoversField}`);
  const pays = new Map(); const all = [];
  for (const k of new Set(keys)) for (const m of store.money.get(k) ?? []) {
    if ((m.MoneyKind !== 'Spent' && m.MoneyKind !== 'Refunded') || !m.Amount || covered.has(`${k}|${m.MoneyField}`)) continue;
    const row = store.byKey(m.EntityType, m.EntityKey); if (!row || row.IsEstimate) continue;
    if (!m.TransactionKey) { all.push({ ...m }); continue; }
    const g = `${m.TransactionKey}|${m.MoneyKind}|${m.Amount < 0}`; if (!pays.has(g)) pays.set(g, new Map());
    const recs = pays.get(g); if (!recs.has(k)) recs.set(k, { table: m.EntityType, row, lines: [] }); recs.get(k).lines.push(m);
  }
  for (const recs of pays.values()) all.push(...(recs.size > 1 ? capped(store, [...recs.values()]) : [...recs.values()][0].lines.map((l) => ({ ...l }))));
  const out = [];
  for (const l of all) {
    const c = l.EntityType === 'RecordCosts' ? store.byKey('RecordCosts', l.EntityKey) : null; const a = whole(c?.CoversFromDate); const z = whole(c?.CoversUntilDate);
    if (from && until && a && z && z > a) {
      const d0 = a > from ? a : from; const d1 = addTo(z, -1, 'day') < until ? addTo(z, -1, 'day') : until; if (d1 < d0) continue;
      const share = (daysBetween(d0, d1) + 1) / daysBetween(a, z); const d = l.MoneyDate;
      if (share < 1) Object.assign(l, { WholeAmount: l.WholeAmount ?? l.Amount, Amount: cents(l.Amount * share), CountedFrom: d0, CountedUntil: d1 }); l.MoneyDate = d >= from && d <= until ? d : d < from ? from : until;
    } else { const d = whole(l.MoneyDate); if ((from && !(d >= from)) || (until && !(d <= until))) continue; }
    out.push({ ...l, Signed: l.MoneyKind === 'Spent' ? l.Amount : -l.Amount });
  }
  return out;
}
export const total = (lines) => cents(lines.reduce((s, l) => s + l.Signed, 0));

/** Everything whose cost belongs to one thing: its own row, its parts, and rows that point to it. */
export function costKeys(store, table, row) {
  const keys = new Set([`${table}|${row.Key}`]);
  const parts = (n, r, depth) => { for (const { table: t, col } of store.incoming.get(n) ?? []) if (store.t(t).meta.partOf === n && col === store.t(t).columns.find((c) => c.references === n)?.name) for (const x of store.where(t, { [col]: r.ID })) { keys.add(`${t}|${x.Key}`); if (depth < 2) parts(t, x, depth + 1); } };
  parts(table, row, 0);
  for (const { table: t, row: r, how } of store.related(table, row)) if (how === 'to' || how === 'about') { keys.add(`${t}|${r.Key}`); parts(t, r, 1); }
  // Money that came back belongs with what it was for: a friend's part of a gift, a refund on something you kept.
  const spent = (k) => (store.money.get(k) ?? []).some((m) => m.MoneyKind === 'Spent');
  for (const [k, l] of store.money) {
    if (keys.has(k) || !(l.reduce((s, m) => s + (m.MoneyKind === 'Spent' ? m.Amount : m.MoneyKind === 'Refunded' ? -m.Amount : 0), 0) < 0)) continue;
    const [t, key] = k.split('|'); const r = store.byKey(t, key); if (r && store.t(t).columns.some((c) => { if (!c.references || !r[c.name]) return false; const x = `${c.references}|${store.get(c.references, r[c.name])?.Key}`; return keys.has(x) && spent(x); })) keys.add(k);
  }
  // A car isn't charged for the meal or the hotel at the end of the drive, only for what the drive cost.
  const away = (c) => table === 'Vehicles' && c.EntityType !== 'Vehicles' && ['Food', 'Travel', 'Purchase', 'Medical', 'Lesson', 'Tuition', 'Donation'].includes(c.CostKind);
  for (const k of [...keys]) { const [t, key] = k.split('|'); for (const c of store.where('RecordCosts', { EntityType: t, EntityKey: key })) if (away(c)) keys.delete(`RecordCosts|${c.Key}`); else keys.add(`RecordCosts|${c.Key}`); }
  return keys;
}
/** The year up to a day: 365 or 366 days, so a payment made on the same day each year counts once. */
export function yearlyCost(store, table, row, until = today()) {
  const lines = costLines(store, costKeys(store, table, row), { from: addTo(addTo(until, -12, 'months'), 1, 'day'), until });
  return { total: total(lines), lines };
}
/** Amounts that can't be placed in time, or say they were spent on a day that hasn't come. */
export function oddDates(store, on = today()) {
  const noDate = []; const later = [];
  for (const [k, l] of store.money) for (const m of l) {
    if (!m.Amount || !['Spent', 'Refunded', 'Earned'].includes(m.MoneyKind) || store.byKey(m.EntityType, m.EntityKey)?.IsEstimate) continue;
    if (!m.MoneyDate) noDate.push({ k, ...m }); else if (whole(m.MoneyDate) > on) later.push({ k, ...m });
  }
  return { noDate, later };
}
/** Bank payments that several records name, with what each asked for and what counts in all. */
export function sharedPayments(store) {
  const by = new Map(); for (const l of store.money.values()) for (const m of l) if (m.MoneyKind === 'Spent' && m.TransactionKey && m.Amount) { if (!by.has(m.TransactionKey)) by.set(m.TransactionKey, []); by.get(m.TransactionKey).push(m); }
  return [...by].map(([k, l]) => ({ t: store.byKey('Transactions', k), lines: l, asked: cents(l.reduce((s, m) => s + m.Amount, 0)), counted: total(costLines(store, l.map((m) => `${m.EntityType}|${m.EntityKey}`)).filter((m) => m.TransactionKey === k)) })).filter((x) => new Set(x.lines.map((m) => `${m.EntityType}|${m.EntityKey}`)).size > 1);
}
/** Where a record keeps the bank payment behind one of its amounts. */
export const payColumn = (t, col) => t.meta.paid?.[col] ?? (t.byName.has('TransactionID') ? 'TransactionID' : null);
/** Costs you wrote down that no bank payment is tied to yet. */
export function openCosts(store) {
  const out = []; for (const l of store.money.values()) for (const m of l) { if (m.MoneyKind !== 'Spent' || m.TransactionKey || !m.Amount || !m.MoneyDate) continue; const t = store.t(m.EntityType); const col = payColumn(t, m.MoneyField); const row = col && store.byKey(m.EntityType, m.EntityKey); if (row && !row[col] && !row.IsEstimate) out.push({ m, row, col, amount: cents(m.Amount), date: whole(m.MoneyDate) }); }
  return out;
}
/** The one record that fits a payment: the same amount to the cent, within five days. Two that fit are no answer. */
export function costFor(open, amount, date) { const l = open.filter((o) => o.amount === cents(-amount) && Math.abs(daysBetween(o.date, date)) <= 5); return l.length === 1 ? l[0] : null; }
/** Money of these kinds between two days, each payment counted once. */
export const spentBetween = (store, kinds, a, b) => { let x = 0; for (const l of store.money.values()) for (const m of l) if (kinds.includes(m.MoneyKind) && m.MoneyDate >= a && m.MoneyDate <= b && !(m.TransactionKey && m.EntityType !== 'Transactions')) x += m.Amount; return cents(x); };
/** Payments no record stands behind ("paid electric 92.40"): money out, less refunds, never a transfer, a card bill's payment or a surprise. A cost written down for the same amount within five days is the same money. */
export function otherPayments(store, from, until) {
  const tied = new Set(); for (const l of store.money.values()) for (const m of l) if (m.TransactionKey) tied.add(m.TransactionKey); const open = openCosts(store); const hid = store.hidden(); let x = 0; const rows = [];
  for (const t of store.all('Transactions')) { const n = Number(t.Amount ?? 0); if (!n || !(t.TransactionDate >= from && t.TransactionDate <= until) || tied.has(t.Key) || t.IsTransfer || t.TransferTransactionID || hid.has(`Transactions|${t.Key}`) || (n > 0 && !t.RefundOfTransactionID)) continue; const i = open.indexOf(costFor(open, n, t.TransactionDate)); if (i >= 0) { open.splice(i, 1); continue; } x -= n; rows.push(t); }
  return { sum: cents(x), rows };
}
