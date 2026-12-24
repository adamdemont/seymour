// Shared money math for the Finances modules. Amounts stay in dollars, rounded to the cent at every step a bank would round.
// Spending reads Transactions only (their splits when there are any), so each payment counts once. See schema/d1-finances.schema.
import { today, addTo, asDay, daysBetween, nice } from './dates.js';

export const r2 = (n) => Math.round((Number(n) + (n < 0 ? -1e-9 : 1e-9)) * 100) / 100;
export const sum = (l, f = (x) => x) => r2(l.reduce((s, x) => s + Number(f(x) ?? 0), 0));
export const usd = (n) => { const v = r2(n ?? 0) || 0; return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; };
export const usd0 = (n) => { const v = Math.round(n ?? 0) || 0; return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US')}`; };
export const day = (d) => nice(d, { short: true });
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** A number a person typed, or the fallback when it's empty or not a number. */
export const numOr = (v, d = 0) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? d : Number(v));
export const monthOf = (d) => String(asDay(d)).slice(0, 7);
export const monthEnd = (m) => addTo(addTo(`${m}-01`, 1, 'month'), -1, 'day');
export const monthName = (m) => nice(m);
export const monthList = (n, last = monthOf(today())) => Array.from({ length: n }, (_, i) => addTo(`${last}-01`, i - n + 1, 'month').slice(0, 7));

export const PER_YEAR = { Daily: 365, Weekly: 52, 'Every two weeks': 26, 'Twice a month': 24, 'Every four weeks': 13, Monthly: 12, 'Every two months': 6, Quarterly: 4, 'Twice a year': 2, Yearly: 1, 'Every two years': 0.5, Free: 0, 'One-time': 0, Once: 0, Irregular: 0 };
const STEP = { Daily: [1, 'day'], Weekly: [7, 'day'], 'Every two weeks': [14, 'day'], 'Every four weeks': [28, 'day'], Monthly: [1, 'month'], 'Every two months': [2, 'month'], Quarterly: [3, 'month'], 'Twice a year': [6, 'month'], Yearly: [1, 'year'], 'Every two years': [2, 'year'] };
const onDay = (m, d) => { const end = monthEnd(m); const x = `${m}-${String(d).padStart(2, '0')}`; return x > end ? end : x; };
/** Twice a month: the two days, from the schedule's own second day. The next date may be either of them. */
function twoDays(first, rule) {
  const a = Number(first.slice(8)); const b = Number(rule?.SecondDayOfMonth); if (!b) return null; if (first !== onDay(first.slice(0, 7), b)) return [a, b];
  const start = String(rule.StartDate ?? '').length === 10 ? Number(rule.StartDate.slice(8)) : 0; return [start && start !== b ? start : b > 15 ? b - 15 : b + 15, b];
}
/** Dates of a schedule after its first, always counted from the first so the 31st doesn't drift to the 28th. rule: the schedule, for its second day. */
export function occurrences(first, freq, until, end = null, rule = null) {
  const out = []; if (!first || String(first).length < 10) return out;
  const two = freq === 'Twice a month' ? twoDays(first, rule) : null;
  if (two) { for (let i = 0; i < 400; i++) { const m = addTo(`${first.slice(0, 7)}-01`, i, 'month').slice(0, 7); for (const d of [...new Set(two.map((x) => onDay(m, x)))].sort()) { if (d < first) continue; if (d > until || (end && d > end)) return out; out.push(d); } } return out; }
  for (let i = 0; i < 800; i++) {
    let d; if (freq === 'Twice a month') { d = addTo(first, Math.floor(i / 2), 'month'); if (i % 2) d = addTo(d, 15, 'day'); } else { const s = STEP[freq]; if (!s && i) break; d = s ? addTo(first, i * s[0], s[1]) : first; }
    if (d > until || (end && d > end)) break; out.push(d);
  }
  return out;
}

// ---------------------------------------------------------------- balances
export const CARD = ['Credit card', 'Store card', 'Line of credit'];
export const DEBT = [...CARD, 'Loan', 'Mortgage'];
export const kindOf = (a) => (DEBT.includes(a.AccountType) ? 'Debt' : ['Investment', 'Retirement', 'College savings', 'Custodial', 'Crypto wallet'].includes(a.AccountType) ? 'Investments' : ['Savings', 'Money market', 'CD', 'HSA', 'FSA'].includes(a.AccountType) ? 'Savings' : a.AccountType === 'Money owed to me' ? 'Owed to you' : 'Cash');
export const isOurs = (a) => !!a && a.OwnershipType !== "Someone else's" && !a.OwnerOrganizationID;
export const stated = (store, a, on = today()) => store.where('AccountBalances', (b) => b.AccountID === a.ID && b.BalanceDate <= on).sort((x, y) => (x.BalanceDate < y.BalanceDate ? 1 : -1))[0] ?? null;
/** Transactions that count toward an account's balance, from its opening day. */
export const linesOf = (store, a, on = today()) => store.where('Transactions', (t) => t.AccountID === a.ID && (!a.OpeningDate || t.TransactionDate >= a.OpeningDate) && t.TransactionDate <= on);
export const running = (store, a, on = today()) => r2(Number(a.OpeningBalance ?? 0) + sum(linesOf(store, a, on), (t) => t.Amount));
/** Where a figure comes from, and the day someone checked it. Nothing is called checked without a day. */
/** For a person field: the people on the family list, or only some of them. Use as `where: F.family((m) => m.IsChild)`. */
export const family = (keep = () => true) => ({ store }) => [['Key', 'in', store.where('FamilyMembers', (m) => m.IsActive !== 0 && keep(m)).sort((a, b) => (a.SortOrder ?? 99) - (b.SortOrder ?? 99)).map((m) => store.get('People', m.PersonID)?.Key).concat(store.me()?.Key ?? []).filter((k, i, l) => k && l.indexOf(k) === i && (k !== store.me()?.Key || keep({ FamilyRole: 'Me' })))]];
export const checkedOn = (name, date) => `${name}${date ? `, checked ${day(date)}` : '. Not checked yet'}`;
/** One saved fact, the newest first: its number, its words and where it comes from. */
export function factOf(store, key) { const f = store.where('Facts', { FactKey: key }).sort((x, y) => ((x.AsOfDate ?? '') < (y.AsOfDate ?? '') ? 1 : -1))[0]; return f ? { n: f.ValueNumber === null ? null : Number(f.ValueNumber), text: f.ValueText, url: f.SourceURL, date: f.AsOfDate, from: checkedOn(f.SourceName, f.AsOfDate) } : null; }
/** What one unit of another currency is worth in yours, with the day it was written down. */
export const rateOf = (store, code) => { const f = store.where('Facts', { FactKey: `exchange-rate-${String(code).toLowerCase()}` }).sort((x, y) => (x.AsOfDate < y.AsOfDate ? 1 : -1))[0]; return f?.ValueNumber ? { v: Number(f.ValueNumber), date: f.AsOfDate, source: f.SourceName } : null; };
export const isForeign = (store, a) => !!a?.CurrencyCode && a.CurrencyCode !== (store.one('Settings', { SettingKey: 'currency' })?.SettingValue ?? 'USD');
/** What an account holds, always in your own money. own: the amount in the account's currency. noRate: it can't be turned into yours, so it counts as nothing. */
export function balance(store, a, on = today()) {
  const b = ownBalance(store, a, on); if (!isForeign(store, a)) return b; const rate = rateOf(store, a.CurrencyCode); return { ...b, own: b.value, currency: a.CurrencyCode, rate, noRate: !rate, value: rate ? r2(b.value * rate.v) : 0 };
}
function ownBalance(store, a, on) {
  const said = stated(store, a, on);
  if (a.BalanceFrom === 'Last stated balance') return { value: r2(said?.Balance ?? a.OpeningBalance ?? 0), said, how: 'stated' };
  if (a.BalanceFrom === 'Holdings') {
    const held = sum(store.where('Investments', { AccountID: a.ID }), (i) => Number(i.Quantity ?? 0) * Number(store.get('Securities', i.SecurityID)?.LastPrice ?? 0));
    const cash = held && !store.where('Investments', { AccountID: a.ID }).some((i) => i.CostBasis) ? 0 : running(store, a, on); return { value: r2(held + cash), said, how: 'holdings' };
  }
  return { value: running(store, a, on), said, how: 'transactions' };
}
export const everyday = (store) => store.where('Accounts', (a) => a.IsSpendable && !a.IsClosed);
export const checksOut = (store) => store.where('ChecksAndMoneyOrders', (c) => c.Direction === 'Written' && ['Out', 'Mailed'].includes(c.Status) && c.CheckType !== 'Money order' && (!c.AccountID || store.get('Accounts', c.AccountID)?.IsSpendable));
export const cardsOwed = (store) => store.where('Accounts', (a) => CARD.includes(a.AccountType) && !a.IsClosed && isOurs(a)).map((a) => ({ a, owed: Math.max(0, r2(-balance(store, a).value)) }));

// ---------------------------------------------------------------- what's coming
/** The amount this schedule usually is, signed: its set amount, or the average of its last three when it changes. */
export function usual(store, r, on = today()) {
  if (r.NewAmount !== null && r.NewAmountDate && r.NewAmountDate <= on) return Number(r.NewAmount);
  if (!r.IsVariableAmount && r.Amount !== null) return Number(r.Amount);
  const l = store.where('Transactions', { RecurringTransactionID: r.ID }).sort((a, b) => (a.TransactionDate < b.TransactionDate ? 1 : -1)).slice(0, 3);
  if (l.length) return r2(sum(l, (t) => t.Amount) / l.length);
  return r.LowAmount !== null && r.HighAmount !== null ? r2((r.LowAmount + r.HighAmount) / 2) : Number(r.Amount ?? 0);
}
/** Wraps a tool so a minus typed by mistake is caught before anything is worked out or saved. */
export const noMinus = (run, ...keys) => (v, ctx) => (keys.some((k) => Number(v[k]) < 0) ? { headline: 'Type an amount above zero, with no minus sign' } : run(v, ctx));
const OPEN = ['Upcoming', 'Scheduled', 'Late', 'Extended', 'Partly paid'];
/** The next payment on a schedule: the real bill when it has come, else what it usually is. */
export function nextAmount(store, r, on = today()) { const e = store.where('ExpectedPayments', (x) => x.RecurringTransactionID === r.ID && OPEN.includes(x.Status) && leftOn(store, x)).sort((a, b) => (a.DueDate < b.DueDate ? -1 : 1))[0]; return e ? leftOn(store, e) : usual(store, r, on); }
/** Money moved between your own accounts that nobody has joined yet: one out, one in, the same amount within five days. */
export function findPairs(store) { const free = store.where('Transactions', (x) => !x.TransferTransactionID && !x.RefundOfTransactionID && !x.PayStubID && x.Status !== 'Reconciled' && x.AccountID && !store.one('TransactionSplits', { TransactionID: x.ID }) && !x.InvestmentAction && !x.InvestmentID); const used = new Set(); const out = []; for (const o of free.filter((x) => x.Amount < 0)) { const gap = (x) => Math.abs(daysBetween(o.TransactionDate, x.TransactionDate)); const m = free.filter((i) => i.Amount > 0 && !used.has(i.ID) && r2(i.Amount + o.Amount) === 0 && i.AccountID !== o.AccountID && gap(i) <= 5).sort((a, b) => gap(a) - gap(b))[0]; if (m) { used.add(m.ID); out.push([o, m]); } } return out; }
/** What is still unpaid on one bill, signed like the bill. */
export function leftOn(store, e) { const paid = sum(store.where('Transactions', { ExpectedPaymentID: e.ID }), (t) => t.Amount) || Number(e.AmountPaid ?? 0); return r2(Number(e.AmountDue ?? 0) - paid); }
/** Every payment and deposit due from now until a day: the real bills first, then the schedules carried forward. */
export function comingUp(store, until, { from = today() } = {}) {
  const out = []; const seen = new Set(); const last = new Map();
  for (const e of store.all('ExpectedPayments')) {
    if (e.RecurringTransactionID) { seen.add(`${e.RecurringTransactionID}|${e.DueDate}`); if (!last.get(e.RecurringTransactionID) || last.get(e.RecurringTransactionID) < e.DueDate) last.set(e.RecurringTransactionID, e.DueDate); }
    if (!OPEN.includes(e.Status)) continue; const due = e.PromisedDate && e.PromisedDate > e.DueDate ? e.PromisedDate : e.Status === 'Scheduled' && e.ScheduledDate ? e.ScheduledDate : e.DueDate; if (due > until) continue;
    const r = store.get('RecurringTransactions', e.RecurringTransactionID);
    const left = leftOn(store, e); if (!left) continue;
    out.push({ date: due < from ? from : due, due, name: e.Name, amount: left, account: store.get('Accounts', e.AccountID ?? r?.AccountID), bill: e, rule: r, late: due < from, guess: !!e.IsEstimate });
  }
  for (const r of store.where('RecurringTransactions', (x) => x.IsActive && x.Status === 'Confirmed' && x.NextDueDate)) for (const d of occurrences(r.NextDueDate, r.Frequency, until, r.EndDate, r)) {
    if (d < from || seen.has(`${r.ID}|${d}`) || (last.get(r.ID) && d <= last.get(r.ID)) || (r.PausedUntilDate && d < r.PausedUntilDate)) continue;
    // A bill already on the list for about the same day is this one.
    if (out.some((x) => x.rule?.ID === r.ID && x.bill && Math.abs(daysBetween(x.due, d)) <= 4)) continue;
    out.push({ date: d, due: d, name: billName(store, r), amount: usual(store, r, d), account: store.get('Accounts', r.AccountID), rule: r, bill: null, late: false, guess: !!r.IsVariableAmount });
  }
  return out.filter((x) => x.amount).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : b.amount - a.amount));
}
/** What you call a bill: the name on its latest dated bill, else who is paid. */
export function billName(store, r) { let e = null; for (const x of store.where('ExpectedPayments', { RecurringTransactionID: r.ID })) if (x.Name && (!e || x.DueDate > e.DueDate)) e = x; return e?.Name ?? r.PayeeName; }
/** The account a payment goes into: a card, a loan, savings. Paying one of those is money moved, not spent. */
export const goesTo = (x) => x.bill?.ToAccountID ?? x.rule?.ToAccountID ?? null;
export const paysCard = (store, x) => CARD.includes(store.get('Accounts', goesTo(x))?.AccountType);
/** Does it move everyday money? A bill with no account named is assumed to. */
export const hitsCash = (x) => !x.account || !!x.account.IsSpendable;
export const isPay = (x) => x.amount > 0 && ['Paycheck', 'Other income'].includes(x.rule?.RecurringType ?? 'Other income');
export function nextPay(store, from = today()) { return comingUp(store, addTo(from, 70, 'day')).find((x) => isPay(x) && hitsCash(x) && x.due > from) ?? null; }

// ---------------------------------------------------------------- pots
export const saved = (store, g, on = today()) => r2(Number(g.StartingAmount ?? 0) + sum(store.where('SavingsGoalEntries', (e) => e.SavingsGoalID === g.ID && e.EntryDate <= on), (e) => e.Amount));
/** What you planned to set aside this month (or week) and haven't yet. */
export function setAsideDue(store, on = today()) {
  return store.where('SavingsGoals', (g) => g.Status === 'Active' && g.SetAsideAmount && !g.ForPersonID).map((g) => { const start = g.SetAsideEvery === 'Week' ? addTo(on, -6, 'day') : `${monthOf(on)}-01`; const done = sum(store.where('SavingsGoalEntries', (e) => e.SavingsGoalID === g.ID && e.EntryDate >= start && e.EntryDate <= on && e.Amount > 0 && e.EntryType === 'You'), (e) => e.Amount); return { g, left: Math.max(0, r2(g.SetAsideAmount - done)) }; }).filter((x) => x.left > 0);
}
/** One number after bills, savings, checks and what's already on the cards. */
export function safeToSpend(store, { holdCards = true, now = today() } = {}) {
  const have = everyday(store).map((a) => ({ a, v: balance(store, a).value })); const total = sum(have, (x) => x.v);
  const pay = nextPay(store, now); const until = pay?.due ?? addTo(now, 14, 'day'); const days = Math.max(1, daysBetween(now, until));
  const bills = comingUp(store, until).filter((x) => x.amount < 0 && hitsCash(x) && x.due < until);
  const checks = checksOut(store); const pots = store.where('SavingsGoals', (g) => g.Status === 'Active' && store.get('Accounts', g.AccountID)?.IsSpendable).map((g) => ({ g, v: saved(store, g) })); const aside = setAsideDue(store, now);
  const counted = new Set(bills.map((b) => goesTo(b)).filter(Boolean)); const cards = holdCards ? cardsOwed(store).filter((c) => c.owed > 0 && !counted.has(c.a.ID)) : [];
  const parts = { bills: sum(bills, (b) => -b.amount), checks: sum(checks, (c) => c.Amount), pots: sum(pots, (p) => p.v), aside: sum(aside, (x) => x.left), cards: sum(cards, (c) => c.owed) };
  const left = r2(total - parts.bills - parts.checks - parts.pots - parts.aside - parts.cards);
  return { have, total, pay, until, days, bills, checks, pots, aside, cards, parts, left, perDay: Math.floor((left / days) * 100) / 100 };
}

// ---------------------------------------------------------------- spending
/** Every dollar spent, earned or returned between two days, once each: splits instead of the payment when there are any. */
export function moneyLines(store, { from = '0000', until = today(), hidden = true } = {}) {
  const splits = new Map(); for (const s of store.all('TransactionSplits')) { if (!splits.has(s.TransactionID)) splits.set(s.TransactionID, []); splits.get(s.TransactionID).push(s); }
  const income = store.where('Categories', { Name: 'Income' })[0]?.ID; const out = [];
  for (const t of store.all('Transactions')) {
    if (t.TransactionDate < from || t.TransactionDate > until || (!hidden && t.IsBudgetHidden)) continue;
    const a = store.get('Accounts', t.AccountID); if (a && (!isOurs(a) || !a.IsInNetWorth || ['Loan', 'Mortgage', 'Money owed to me'].includes(a.AccountType))) continue;
    const orig = t.RefundOfTransactionID ? store.get('Transactions', t.RefundOfTransactionID) : null;
    for (const p of splits.get(t.ID) ?? [t]) {
      if (t.IsTransfer || p.IsTransfer) continue; const cat = p.CategoryID ?? orig?.CategoryID ?? null; const pay = p.Amount > 0 && !orig && (cat === income || t.PayStubID || t.IncomeSourceID);
      out.push({ t, date: t.TransactionDate, amount: Number(p.Amount), cat, kind: pay ? 'income' : p.Amount > 0 && !orig && !cat ? 'other in' : 'spend', name: t.PayeeName ?? t.OriginalText ?? 'No name', once: !!t.IsOneTime || !!orig?.IsOneTime });
    }
  }
  // Cash that never touched an account: a cost row with its own category and no bank payment. Only your part of it.
  for (const c of store.where('RecordCosts', (x) => x.CategoryID && !x.TransactionID && !x.IsEstimate && x.CostDate >= from && x.CostDate <= until && String(x.CostDate).length === 10 && (!x.AccountID || store.get('Accounts', x.AccountID)?.AccountType === 'Cash'))) {
    const v = sum((store.money.get(`RecordCosts|${c.Key}`) ?? []).filter((m) => m.MoneyKind === 'Spent'), (m) => m.Amount); if (!v) continue;
    const name = c.Description ?? c.CostKind; const t = { ID: null, Key: c.Key, AccountID: c.AccountID, TransactionDate: c.CostDate, Amount: -v, PayeeName: name, CategoryID: c.CategoryID, IncomeSourceID: c.IncomeSourceID, ScheduleCLine: c.ScheduleCLine, IsTaxDeductible: c.IsTaxRelevant, cost: c };
    out.push({ t, date: c.CostDate, amount: r2(-v), cat: c.CategoryID, kind: 'spend', name, once: false });
  }
  return out;
}
export const catName = (store, id) => store.get('Categories', id)?.Name ?? 'Not sorted yet';
/** Spent per category (refunds taken off), biggest first. */
export function byCategory(store, lines) { const m = new Map(); for (const l of lines) if (l.kind === 'spend') m.set(l.cat, r2((m.get(l.cat) ?? 0) - l.amount)); return [...m].map(([id, v]) => ({ id, name: catName(store, id), v })).sort((a, b) => b.v - a.v); }
/** What a category is, by its own setting and never by its name: a subcategory with nothing set follows its parent. */
export const countsAs = (store, id) => { const c = store.get('Categories', id); return c ? c.CountsAs ?? store.get('Categories', c.ParentID)?.CountsAs ?? null : null; };
/** Full months before this one that have transactions, newest last. */
export function fullMonths(store, n = 3) { const first = store.all('Transactions').filter((t) => store.get('Accounts', t.AccountID)?.BalanceFrom === 'Transactions' && t.OriginalText).map((t) => t.TransactionDate).sort()[0]; if (!first) return []; const now = monthOf(today()); return monthList(n + 1).filter((m) => m < now && `${m}-01` >= first.slice(0, 8) + '01' && (m > monthOf(first) || first.endsWith('-01'))); }

// ---------------------------------------------------------------- loans
/** The level payment that clears a loan in n months. */
export function payment(amount, apr, months) { const i = apr / 1200; if (!(amount > 0) || !(months > 0)) return 0; return r2(i ? (amount * i) / (1 - (1 + i) ** -months) : amount / months); }
/** Month by month to zero. extra: number each month, once: [{ month: 3, amount }]. ok is false when it never ends. */
export function payoff(balance0, apr, pay, { extra = 0, once = [], max = 1200 } = {}) {
  let b = r2(balance0); let interest = 0; let paid = 0; const rows = []; let n = 0;
  if (b <= 0) return { ok: true, months: 0, interest: 0, paid: 0, rows };
  while (b > 0.004 && n < max) {
    n++; const i = r2((b * apr) / 1200); const more = extra + sum(once.filter((o) => o.month === n), (o) => o.amount); let p = r2(pay + more); if (p <= i && !once.some((o) => o.month >= n)) return { ok: false, months: Infinity, interest: Infinity, paid: Infinity, rows, short: r2(i - p) };
    p = Math.min(p, r2(b + i)); b = r2(b + i - p); interest = r2(interest + i); paid = r2(paid + p); rows.push({ n, interest: i, principal: r2(p - i), balance: b });
  }
  return { ok: b <= 0.004, months: n, interest, paid, rows };
}
export const inMonths = (n) => { if (!Number.isFinite(n)) return 'never at this rate'; const y = Math.floor(n / 12); const m = n % 12; return [y && plural(y, 'year'), m && plural(m, 'month')].filter(Boolean).join(' and ') || 'now'; };
export const loanOf = (store, a) => store.one('LoanDetails', { AccountID: a.ID });
/** What a debt needs each month, without escrow or mortgage insurance. */
export function debtPay(store, a) { const d = loanOf(store, a); const p = numOr(d?.PaymentAmount ?? d?.MinimumPayment, 0); return r2(p - numOr(d?.EscrowMonthly) - numOr(d?.MortgageInsuranceMonthly)); }
export const minDue = (store, a, owed) => { const d = loanOf(store, a); return numOr(d?.MinimumPayment ?? d?.PaymentAmount, CARD.includes(a.AccountType) ? Math.min(owed, Math.max(25, r2(owed * 0.01 + (owed * numOr(a.InterestRate)) / 1200))) : 0); };
/** Open debts that are yours, with today's balance as a plus number. */
export const debts = (store) => store.where('Accounts', (a) => DEBT.includes(a.AccountType) && !a.IsClosed && a.IsInNetWorth).map((a) => ({ a, d: loanOf(store, a), owed: r2(-balance(store, a).value), apr: numOr(a.InterestRate) })).filter((x) => x.owed > 0);
/** Runs a payoff plan. list: [{ id, name, owed, apr, pay }] in the order extra money goes. */
export function runPlan(list, { extra = 0, once = [], roll = true, max = 720 } = {}) {
  const s = list.map((x) => ({ ...x, b: r2(x.owed), interest: 0, done: null })); const months = []; let n = 0; let total = 0;
  while (s.some((x) => x.b > 0.004) && n < max) {
    n++; let pool = r2(extra); let i0 = 0;
    for (const x of s) if (x.b > 0) { const i = r2((x.b * x.apr) / 1200); x.b = r2(x.b + i); x.interest = r2(x.interest + i); i0 = r2(i0 + i); }
    for (const x of s) { if (x.b <= 0) { if (roll) pool = r2(pool + x.pay); continue; } const p = Math.min(x.pay, x.b); x.b = r2(x.b - p); if (roll) pool = r2(pool + x.pay - p); }
    for (const o of once.filter((q) => q.month === n)) { const t = s.find((x) => x.id === o.id && x.b > 0); let v = o.amount; if (t) { const p = Math.min(v, t.b); t.b = r2(t.b - p); v = r2(v - p); } pool = r2(pool + v); }
    for (const x of s) if (pool > 0 && x.b > 0) { const p = Math.min(pool, x.b); x.b = r2(x.b - p); pool = r2(pool - p); }
    for (const x of s) if (x.b <= 0.004 && x.done === null) { x.b = 0; x.done = n; }
    total = r2(total + i0); months.push({ n, left: sum(s, (x) => x.b), interest: i0 });
  }
  return { ok: s.every((x) => x.b <= 0.004), months: n, interest: total, list: s, rows: months };
}
export const isOut = (t) => t.Amount < 0;
/** Words of a payee without store numbers, cities and codes, so repeats group together. */
export const cleanName = (s) => String(s ?? '').toUpperCase().replace(/\b(AUTOPAY|EPAY|WEB PMT|PMT|ONLINE|PURCHASE|POS|DEBIT|RECURRING)\b/g, ' ').replace(/[#*]?\d[\d-]*/g, ' ').replace(/[^A-Z& ]/g, ' ').replace(/\s+/g, ' ').trim();
/** Does a bank line belong to this schedule? Matches its words, then the company's name. */
export function fits(rule, text) { const t = cleanName(text); const w = cleanName(rule.MatchText || rule.PayeeName); if (!t || !w) return false; if (t.includes(w) || w.includes(t)) return true; const a = w.split(' ').filter((x) => x.length > 2); const hit = a.filter((x) => t.split(' ').some((y) => y.startsWith(x) || (y.length > 2 && x.startsWith(y)))); return hit.length >= Math.min(2, a.length); }
const NO_COST = ['Paycheck', 'Other income', 'Transfer', 'Savings', 'Loan payment', 'Rent or mortgage', 'Tax'];
/** What paying a bill changes: the bill, its schedule's next date, and one cost line on what it's for. txn is "@n" or an ID. */
export function billPaid(store, { bill, txn, amount, date, confirmation = null }) {
  const r = store.get('RecurringTransactions', bill.RecurringTransactionID); const left = r2(leftOn(store, bill) - amount); const part = Math.abs(left) > 0.009 && left * amount > 0;
  const out = [{ table: 'ExpectedPayments', id: bill.ID, set: { Status: part ? 'Partly paid' : 'Paid', ...(part ? {} : { PaidDate: date }), AmountPaid: r2(Number(bill.AmountDue ?? 0) - (part ? left : 0)), ...(txn ? { TransactionID: txn } : {}), ...(confirmation ? { ConfirmationNumber: confirmation } : {}) } }];
  if (r && !part && r.NextDueDate && r.NextDueDate <= bill.DueDate) { const next = occurrences(bill.DueDate, r.Frequency, addTo(bill.DueDate, 800, 'day'), null, r)[1]; if (next) out.push({ table: 'RecurringTransactions', id: r.ID, set: { NextDueDate: next } }); }
  const sub = store.get('ServiceSubscriptions', r?.ServiceSubscriptionID); const on = sub ? ['ServiceSubscriptions', sub.Key] : (r ?? bill).EntityType ? [(r ?? bill).EntityType, (r ?? bill).EntityKey] : null;
  if (on && amount < 0 && !NO_COST.includes(r?.RecurringType)) out.push({ table: 'RecordCosts', set: { EntityType: on[0], EntityKey: on[1], CostDate: date, Amount: r2(-amount), CostKind: on[0] === 'ServiceSubscriptions' ? 'Subscription' : r?.RecurringType === 'Insurance' ? 'Insurance' : 'Other', Description: bill.Name, ...(txn ? { TransactionID: txn } : {}) } });
  return out;
}
/** The first rule that fits a bank line, tried in order. */
export function ruleFor(store, { text, amount, accountId }, extra = []) {
  const T = String(text ?? '').toUpperCase(); const l = [...store.where('CategoryRules', (r) => r.IsActive), ...extra].sort((a, b) => (a.SortOrder ?? 999) - (b.SortOrder ?? 999));
  return l.find((r) => { const m = String(r.MatchText).toUpperCase(); const v = Math.abs(amount); return (r.MatchType === 'Exactly' ? T === m : r.MatchType === 'Starts with' ? T.startsWith(m) : T.includes(m)) && (r.Direction === 'Either' || (r.Direction === 'Money out') === (amount < 0)) && (r.AmountMin === null || r.AmountMin === undefined || v >= r.AmountMin) && (r.AmountMax === null || r.AmountMax === undefined || v <= r.AmountMax) && (!r.AccountID || r.AccountID === accountId); }) ?? null;
}
