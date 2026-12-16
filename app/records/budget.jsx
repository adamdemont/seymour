// Budget (Finances; modules redesign, December 16; prototype "Budget"): where your money goes
// against a simple monthly plan. Transactions come from your bank's own CSV files (or are typed);
// Seymour never signs in to a bank and keeps only an account number's last four digits. Commons
// Accounts, Transactions, Budgets and BudgetLines: one budget, budget:monthly, repeats every month,
// and each of its lines is a spending line with a month's plan. Spending is negative, as a bank
// shows it; the screens say "spent" and "came in" instead of using a minus.

import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import { payeeKey } from '@core/bank-csv.js';
import { today } from '@db/v2/records.js';
import { orgKey } from '@db/v2/store-career.js';
import { RecordsScreen, SummaryList, day, dollars } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { BankImport } from './BankImport.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('@db/v2/store.js').Change} Change */

export const BUDGET_KEY = 'budget:monthly';
/** Whether the bank file import is open. */
export const importOpen = signal(false);

/** This month, YYYY-MM. */
const thisMonth = () => today().slice(0, 7);
/** The n months before a month, newest first. @param {string} month @param {number} n */
export function monthsBefore(month, n) {
  const [y, m] = month.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 2 - i, 1));
    return d.toISOString().slice(0, 7);
  });
}
/** A form's amount as a number, or what was typed when it isn't one (records.js then says so). @param {unknown} x */
const num = (x) => {
  const n = typeof x === 'number' ? x : Number(String(x ?? '').replace(/[$,\s]/g, ''));
  return Number.isFinite(n) && String(x ?? '').trim() !== '' ? n : x;
};
/** Positive dollars: "$64.20". @param {number} n */
const usd = (n) => dollars(Math.abs(n));
/** Whole positive dollars, for the stats at the top: "$2,124". @param {number} n */
const whole = (n) => Math.abs(n).toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
/** @param {string | null} json */
const months = (json) => { try { return /** @type {Record<string, number>} */ (JSON.parse(json ?? '{}') ?? {}); } catch { return {}; } };

/**
 * A spending line this month: its plan (with what carried over, when it rolls over), what it
 * spent, and what's left. Plans and spending come in negative and go out positive.
 * @param {any} r
 */
export function lineMonth(r, month = thisMonth()) {
  const plan = Math.abs(r.PlannedAmount ?? 0);
  const by = months(r.Months);
  const spent = -(by[month] ?? 0);
  let carry = 0;
  if (r.RollsOver && plan > 0) {
    const started = typeof r.CreatedAt === 'number' ? today(new Date(r.CreatedAt)).slice(0, 7) : month;
    for (const m of monthsBefore(month, 12)) if (m >= started) carry += plan - -(by[m] ?? 0);
  }
  const budget = plan + carry;
  return { plan, carry, budget, spent, left: Math.round((budget - spent) * 100) / 100, alert: (r.AlertPercent ?? 90) / 100, last: -(by[monthsBefore(month, 1)[0]] ?? 0) };
}

/** A transaction's amount in words: "Spent $64.20", "Came in $2,000.00". @param {number} a */
const amountWords = (a) => t(0 > a ? 'frame.budget.spent' : 'frame.budget.cameIn', { amount: usd(a) });

/** Unsorted spending whose payee was sorted before, with the line it was sorted under. @param {any[]} rows */
export function sortable(rows) {
  /** @type {Map<string, string>} */ const lineOf = new Map();
  for (const r of rows.slice().reverse()) if (r.BudgetLineID && r.PayeeName) lineOf.set(payeeKey(r.PayeeName), r.BudgetLineID);
  return rows.filter((r) => !r.BudgetLineID && 0 > r.Amount && r.PayeeName && lineOf.has(payeeKey(r.PayeeName))).map((r) => ({ r, line: /** @type {string} */ (lineOf.get(payeeKey(r.PayeeName))) }));
}
/** What the last Sort by payee sorted, for Undo. @type {string[]} */
let lastSorted = [];

/** The budget itself, put when a spending line is made. @param {{ [q: string]: { key: string }[] }} picks @param {string | null} [line] */
function budgetRow(picks, line) {
  const lines = picks['budget.lineNames'] ?? [];
  if (line !== undefined && (!line || lines.some((p) => p.key === line))) return [];
  if (line === undefined && lines.length) return [];
  return [/** @type {Change} */ ({ o: 'put', t: 'Budgets', k: BUDGET_KEY, v: { Name: 'Monthly', PeriodType: 'Monthly', StartDate: thisMonth(), IsActive: 1, TrashedAt: null, CreatedAt: Date.now() } })];
}

/** Transactions: what was spent and what came in, typed or from a bank's file. @type {import('../RecordsScreen.jsx').RecordTab} */
const TX = {
    id: 'tx', table: 'Transactions', query: 'budget.tx', icon: 'receipt',
    fields: [
      { col: 'TransactionDate' }, { col: 'Direction', virtual: { type: 'choice', options: ['out', 'in'], required: true }, words: true, table: false },
      { col: 'Amount' }, { col: 'PayeeName' },
      { col: 'BudgetLineID', pick: 'budget.lineNames', hint: true, create: { table: 'BudgetLines', col: 'Name', prefix: 'line', extra: { BudgetID: BUDGET_KEY, PlannedAmount: 0 } } },
      { col: 'AccountID', pick: 'budget.accountNames', hint: true, addOnly: true, create: { table: 'Accounts', col: 'Name', prefix: 'acct', extra: { AccountType: 'Other' } } },
      { col: 'IsTaxDeductible', hint: true }, { col: 'Notes', table: false }, { col: 'ReceiptURL', hint: true, table: false },
    ],
    defaults: (rows) => ({ TransactionDate: today(), Direction: 'out', AccountID: rows[0]?.AccountName ?? null }),
    toForm: (row) => ({ Direction: 0 > row.Amount ? 'out' : 'in', Amount: Math.abs(row.Amount) }),
    before: (v, row) => {
      const a = num(v.Amount);
      return { ...v, Amount: typeof a === 'number' ? (v.Direction === 'in' ? Math.abs(a) : -Math.abs(a)) : a, ...(row ? {} : { Status: 'Cleared' }) };
    },
    first: (v, row, picks) => budgetRow(picks, v.BudgetLineID ?? null),
    title: (r, typed) => r.PayeeName || typed?.PayeeName || t(0 > r.Amount ? 'frame.budget.moneyOut' : 'frame.budget.moneyIn'),
    meta: (r) => [amountWords(r.Amount), day(r.TransactionDate), r.AccountName, r.LineName],
    badges: (r) => [
      !r.BudgetLineID && 0 > r.Amount && { text: t('frame.budget.unsorted') },
      r.IsTaxDeductible === 1 && { text: t('frame.budget.deductible'), tone: /** @type {const} */ ('going') },
    ],
    text: (r) => r.Notes,
    stats: (rows) => {
      const m = thisMonth();
      const now = rows.filter((r) => r.TransactionDate.startsWith(m));
      return [
        { label: t('frame.budget.stat.spent'), value: whole(now.filter((r) => 0 > r.Amount).reduce((s, r) => s + r.Amount, 0)), note: t('frame.budget.stat.thisMonth') },
        { label: t('frame.budget.stat.in'), value: whole(now.filter((r) => r.Amount > 0).reduce((s, r) => s + r.Amount, 0)), note: t('frame.budget.stat.thisMonth') },
        { label: t('frame.budget.stat.unsorted'), value: rows.filter((r) => !r.BudgetLineID && 0 > r.Amount).length },
      ];
    },
    tools: [
      { id: 'import', icon: 'upload', label: 'frame.budget.import', when: () => true, open: () => { importOpen.value = true; } },
      {
        id: 'sort', icon: 'sort', label: 'frame.budget.sortByPayee', when: (rows) => sortable(rows).length > 0,
        run: (rows) => {
          const s = sortable(rows);
          lastSorted = s.map((x) => x.r.key);
          return s.map(({ r, line }) => /** @type {Change} */ ({ o: 'set', t: 'Transactions', k: r.key, v: { BudgetLineID: line } }));
        },
        said: () => t('frame.budget.sortedSaid', { n: lastSorted.length }),
        undo: () => lastSorted.map((k) => /** @type {Change} */ ({ o: 'set', t: 'Transactions', k, v: { BudgetLineID: null } })),
      },
    ],
  };

/** The months of this year so far, January first. */
const yearMonths = () => { const m = thisMonth(); return [...monthsBefore(m, Number(m.slice(5)) - 1).reverse(), m]; };

/**
 * Spending (prototype "Spending"): this month at a glance, what's spent, what's left in the plan
 * and what this year has saved, then each spending line's share of the month, biggest first.
 * @type {import('../RecordsScreen.jsx').RecordTab}
 */
const SPENDING = {
  ...TX, id: 'spending', addTo: 'tx', count: () => /** @type {any} */ (undefined), actions: [],
  tools: [{ id: 'import', icon: 'upload', label: 'frame.budget.import', when: () => true, open: () => { importOpen.value = true; } }],
  stats: (rows, all) => {
    const m = thisMonth();
    const total = (/** @type {string} */ mm) => -rows.filter((r) => r.TransactionDate.startsWith(mm) && 0 > r.Amount).reduce((s, r) => s + r.Amount, 0);
    const plan = (all.categories ?? []).reduce((s, r) => s + lineMonth(r).budget, 0);
    const spent = total(m);
    const year = m.slice(0, 4);
    const mine = rows.filter((r) => r.TransactionDate.startsWith(year));
    const came = mine.filter((r) => r.Amount > 0).reduce((s, r) => s + r.Amount, 0);
    const out = -mine.filter((r) => 0 > r.Amount).reduce((s, r) => s + r.Amount, 0);
    const now = new Date(`${m}-15T12:00`);
    const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return [
      { label: t('frame.budget.stat.spentIn', { month: now.toLocaleDateString(undefined, { month: 'long' }) }), value: whole(spent), note: t('frame.budget.stat.dayOf', { day: String(new Date().getDate()), days: String(days) }), spark: yearMonths().slice(-6).map(total) },
      ...(plan > 0 ? [{ label: t('frame.budget.stat.left'), value: plan - spent >= 0 ? whole(plan - spent) : t('frame.budget.stat.overBy', { amount: whole(plan - spent) }), bad: spent > plan, note: t('frame.budget.stat.ofPlan', { amount: whole(plan) }) }] : []),
      ...(came > 0 ? [{ label: t('frame.budget.stat.saved', { year }), value: (out > came ? '-' : '') + whole(came - out), bad: out > came, note: t('frame.budget.stat.ofIncome', { n: String(Math.round(((came - out) / came) * 100)) }) }] : []),
    ];
  },
  view: (rows, all) => {
    const m = thisMonth();
    /** @type {Map<string, { name: string, spent: number, n: number, plan: number }>} */ const by = new Map();
    const lines = new Map((all.categories ?? []).map((r) => [r.key, r]));
    for (const r of rows) {
      if (!r.TransactionDate.startsWith(m) || r.Amount >= 0) continue;
      const k = r.BudgetLineID ?? '';
      const x = by.get(k) ?? { name: r.LineName ?? t('frame.budget.unsorted'), spent: 0, n: 0, plan: k && lines.has(k) ? lineMonth(lines.get(k)).budget : 0 };
      x.spent += -r.Amount; x.n += 1;
      by.set(k, x);
    }
    const list = [...by.entries()].sort((a, b) => b[1].spent - a[1].spent);
    const top = list[0]?.[1].spent ?? 0;
    if (!list.length) return <p class="fr-hint fr-records__none">{t('frame.budget.nothingThisMonth')}</p>;
    return (
      <>
        <h2 class="fr-records__h">{t('frame.budget.byLine')}</h2>
        <SummaryList label={t('frame.budget.byLine')} items={list.map(([k, x]) => ({
          key: k || '-', title: x.name, tone: x.plan > 0 && x.spent > x.plan ? 'bad' : null,
          meta: [t('frame.budget.nTx', { n: x.n }), x.plan > 0 ? t('frame.budget.stat.ofPlan', { amount: usd(x.plan) }) : null],
          meter: { value: x.spent, max: top, label: t('frame.budget.spentAmount', { amount: usd(x.spent) }), tone: x.plan > 0 && x.spent > x.plan ? 'bad' : null },
          badge: x.plan > 0 && x.spent > x.plan ? { text: t('frame.budget.over'), tone: 'bad' } : null,
        }))} />
      </>
    );
  },
};

/** @type {RecordModule} */
export const BUDGET = {
  id: 'budget', group: 'finances', icon: 'wallet', picks: ['budget.lineNames', 'budget.accountNames', 'career.orgs'], note: 'frame.budget.note',
  sub: (all) => {
    if (!all.tx.length && !all.categories.length) return t('frame.budget.subEmpty');
    const m = thisMonth();
    const spent = -all.tx.filter((r) => r.TransactionDate.startsWith(m) && 0 > r.Amount).reduce((s, r) => s + r.Amount, 0);
    const plan = all.categories.reduce((s, r) => s + lineMonth(r).budget, 0);
    const month = new Date(`${m}-15T12:00`).toLocaleDateString(undefined, { month: 'long' });
    return plan > 0 ? t('frame.budget.sub', { month, spent: usd(spent), plan: usd(plan) }) : t('frame.budget.subNoPlan', { month, spent: usd(spent) });
  },
  tabs: [
    SPENDING,
    {
      id: 'categories', table: 'BudgetLines', query: 'budget.lines', icon: 'piggy',
      fields: [{ col: 'Name', hint: true }, { col: 'PlannedAmount', hint: true }, { col: 'RollsOver', hint: true, table: false }, { col: 'AlertPercent', hint: true, table: false }],
      toForm: (row) => ({ PlannedAmount: Math.abs(row.PlannedAmount ?? 0) }),
      before: (v, row) => {
        const a = num(v.PlannedAmount);
        return { ...v, PlannedAmount: typeof a === 'number' ? -Math.abs(a) : a, ...(row ? {} : { BudgetID: BUDGET_KEY }) };
      },
      first: (v, row, picks) => (row ? [] : budgetRow(picks)),
      title: (r) => r.Name,
      meta: (r) => {
        const x = lineMonth(r);
        return [t('frame.budget.perMonth', { amount: usd(x.plan) }), x.carry ? t(x.carry > 0 ? 'frame.budget.carried' : 'frame.budget.carriedOver', { amount: usd(x.carry) }) : null,
          x.last ? t('frame.budget.lastMonth', { amount: usd(x.last) }) : null];
      },
      meter: (r) => {
        const x = lineMonth(r);
        if (!x.budget && !x.spent) return null;
        const label = x.left >= 0 ? t('frame.budget.meter', { spent: usd(x.spent), budget: usd(x.budget) }) : t('frame.budget.meterOver', { spent: usd(x.spent), over: usd(x.left) });
        return { value: x.spent, max: x.budget, label, tone: 0 > x.left ? 'bad' : x.spent >= x.budget * x.alert ? 'warn' : null };
      },
      badges: (r) => {
        const x = lineMonth(r);
        return [0 > x.left && x.budget > 0 && { text: t('frame.budget.over'), tone: /** @type {const} */ ('bad') }];
      },
      stats: (rows, all) => {
        const m = thisMonth();
        const xs = rows.map((r) => lineMonth(r));
        const plan = xs.reduce((s, x) => s + x.budget, 0), spent = xs.reduce((s, x) => s + x.spent, 0);
        const total = (/** @type {string} */ mm) => -all.tx.filter((r) => r.TransactionDate.startsWith(mm) && 0 > r.Amount).reduce((s, r) => s + r.Amount, 0);
        const back = monthsBefore(m, 5).reverse();
        return [
          { label: t('frame.budget.stat.spent'), value: whole(total(m)), note: t('frame.budget.stat.thisMonth'), spark: [...back, m].map(total) },
          { label: t('frame.budget.stat.left'), value: plan - spent >= 0 ? whole(plan - spent) : t('frame.budget.stat.overBy', { amount: whole(plan - spent) }), bad: spent > plan, note: t('frame.budget.stat.ofPlan', { amount: whole(plan) }) },
        ];
      },
    },
    TX,
    {
      id: 'accounts', table: 'Accounts', query: 'budget.accounts', icon: 'bank',
      fields: [
        { col: 'Name' }, { col: 'AccountType', words: true },
        { col: 'OrganizationID', pick: 'career.orgs', hint: true, create: { table: 'Organizations', col: 'Name', prefix: 'org', key: orgKey } },
        { col: 'LastFour', hint: true, typeMax: 40, table: false }, { col: 'OpeningBalance', hint: true }, { col: 'OpeningDate', table: false },
        { col: 'CreditLimit', show: (v) => v.AccountType === 'Credit Card' }, { col: 'InterestRate', hint: true, table: false },
        { col: 'IsClosed' }, { col: 'Notes', table: false },
      ],
      defaults: () => ({ AccountType: 'Checking' }),
      // Only an account number's last four digits are kept, whatever is typed.
      before: (v) => ({ ...v, LastFour: String(v.LastFour ?? '').replace(/\D/g, '').slice(-4) || null }),
      title: (r) => r.Name,
      meta: (r) => [
        0 > r.Balance && ['Credit Card', 'Loan', 'Mortgage'].includes(r.AccountType) ? t('frame.budget.owed', { amount: usd(r.Balance) }) : t('frame.budget.balance', { amount: dollars(r.Balance) }),
        t(`frame.budget.o.AccountType.${r.AccountType}`), r.LastFour ? t('frame.budget.ending', { four: r.LastFour }) : null,
        r.TxCount ? t('frame.budget.nTx', { n: r.TxCount }) : null, r.LastDate ? t('frame.budget.newest', { date: day(r.LastDate) }) : null,
      ],
      badges: (r) => [r.IsClosed === 1 && { text: t('frame.budget.closed') }],
      text: (r) => r.Notes,
      stats: (rows) => {
        const open = rows.filter((r) => r.IsClosed !== 1);
        const have = open.filter((r) => r.Balance > 0).reduce((s, r) => s + r.Balance, 0);
        const owe = open.filter((r) => 0 > r.Balance).reduce((s, r) => s + r.Balance, 0);
        return [
          { label: t('frame.budget.stat.have'), value: whole(have) },
          { label: t('frame.budget.stat.owe'), value: whole(owe) },
          { label: t('frame.budget.stat.net'), value: (0 > have + owe ? '-' : '') + whole(have + owe) },
        ];
      },
    },
  ],
};

export function BudgetScreen() {
  useWords('budget');
  return (
    <>
      <RecordsScreen m={BUDGET} />
      {importOpen.value && <BankImport onClose={() => { importOpen.value = false; }} />}
    </>
  );
}
