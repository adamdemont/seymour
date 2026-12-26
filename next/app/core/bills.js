// Bills that repeat. The schedule (rent, 1,100 a month) keeps one dated payment waiting ahead of it, and that dated payment is what Home, Reminders,
// the calendar, Budgeting and the yearly cost read. Paying it brings the next one. A change to the schedule moves what is waiting; ending it takes it away.
import { addTo, daysBetween, today } from './dates.js';
import { occurrences, usual, PER_YEAR, comingUp, r2 } from './finance.js';

const OPEN = ['Upcoming', 'Scheduled', 'Late', 'Extended', 'Partly paid']; const SETTLED = ['Paid', 'Skipped', 'Canceled']; const full = (d) => String(d ?? '').length === 10;
const going = (r) => !r.TrashedAt && r.IsActive !== 0 && r.Status === 'Confirmed'; const mine = (store, r) => store.where('ExpectedPayments', { RecurringTransactionID: r.ID });
const nextOn = (r, from, after = false) => (full(r.NextDueDate) ? occurrences(r.NextDueDate, r.Frequency, addTo(from, 800, 'day'), r.EndDate, r).find((d) => (after ? d > from : d >= from) && !(r.PausedUntilDate && d < r.PausedUntilDate)) ?? null : null);
const amountOf = (store, r, d) => usual(store, r, d) || null;
const OWED = ['Bill', 'Subscription', 'Loan payment', 'Insurance', 'Rent or mortgage', 'Tax'];
/** Bills that repeat and have no next day yet, so nothing can remind you of them. One that comes at no set time is left alone. */
export function billsUndated(store) {
  if (!store.tables.has('RecurringTransactions')) return []; const hid = store.hidden();
  return store.where('RecurringTransactions', (r) => going(r) && !r.NextDueDate && r.Frequency !== 'Irregular' && !r.PausedUntilDate && OWED.includes(r.RecurringType)).filter((r) => !hid.has(`RecurringTransactions|${r.Key}`) && !store.isShut('RecurringTransactions', r) && !mine(store, r).some((e) => OPEN.includes(e.Status) && !e.TrashedAt));
}
/** Makes the dated payment for one day of a schedule, unless that day (or a day or two beside it) has one. */
function put(store, r, day) {
  if (!day || mine(store, r).some((e) => Math.abs(daysBetween(e.DueDate, day)) <= (['Weekly', 'Daily'].includes(r.Frequency) ? 1 : 4))) return null; const key = `bill-${r.Key}-${day}`; if (store.byKey('ExpectedPayments', key)) return null; const n = amountOf(store, r, day); const named = mine(store, r).sort((a, b) => (a.DueDate < b.DueDate ? 1 : -1))[0]?.Name;
  return store.save('ExpectedPayments', { RecurringTransactionID: r.ID, Name: named ?? r.PayeeName, DueDate: day, AmountDue: n, IsEstimate: !!r.IsVariableAmount, Status: r.IsAutoPay ? 'Scheduled' : 'Upcoming', PayeeOrganizationID: r.PayeeOrganizationID, PayeePersonID: r.PayeePersonID, AccountID: r.AccountID, CategoryID: r.CategoryID, ToAccountID: r.ToAccountID, PaymentMethod: r.PaymentMethod, EntityType: r.EntityType, EntityKey: r.EntityKey }, { key });
}
/** Keeps the dated payments in step with their schedules, inside the same step a person took, so one Undo takes back both. */
export function watchBills(store) {
  if (!store.tables.has('RecurringTransactions') || !store.tables.has('ExpectedPayments')) return; let busy = false; const quietly = (f) => { busy = true; try { store.more(f); } finally { busy = false; } };
  store.after.push((n, row, old) => {
    if (busy || store.recording === false || store.loading) return;
    if (n === 'RecurringTransactions') {
      const was = (c) => !old || (old[c] ?? null) !== (row[c] ?? null); if (!['NextDueDate', 'Amount', 'NewAmount', 'PayeeName', 'IsActive', 'Status', 'IsAutoPay', 'TrashedAt', 'AccountID', 'EndDate', 'PausedUntilDate'].some(was)) return;
      quietly(() => {
        const wait = mine(store, row).filter((e) => ['Upcoming', 'Scheduled'].includes(e.Status) && !e.TransactionID && e.DueDate >= today());
        if (!going(row)) { if (old && going(old)) for (const e of wait) if (row.TrashedAt) store.trash('ExpectedPayments', e.ID); else store.save('ExpectedPayments', { Status: 'Canceled' }, { id: e.ID }); return; }
        const next = nextOn(row, addTo(today(), -1, 'day')); const e = old && wait.find((x) => x.DueDate === old.NextDueDate);
        if (e) {
          const set = {}; if (was('NextDueDate') && full(row.NextDueDate) && row.NextDueDate >= today() && !mine(store, row).some((x) => x !== e && x.DueDate === row.NextDueDate)) set.DueDate = row.NextDueDate;
          if (was('Amount') && e.AmountDue === old.Amount) set.AmountDue = amountOf(store, row, set.DueDate ?? e.DueDate); if (was('PayeeName') && e.Name === old.PayeeName) set.Name = row.PayeeName; if (was('IsAutoPay') && ['Upcoming', 'Scheduled'].includes(e.Status) && !e.ScheduledDate) set.Status = row.IsAutoPay ? 'Scheduled' : 'Upcoming'; if (was('AccountID') && (e.AccountID ?? null) === (old.AccountID ?? null)) set.AccountID = row.AccountID;
          if (Object.keys(set).length) store.save('ExpectedPayments', set, { id: e.ID });
        } else put(store, row, next);
      });
    } else if (n === 'ExpectedPayments' && row.RecurringTransactionID && !row.TrashedAt && SETTLED.includes(row.Status) && row.Status !== 'Canceled' && (!old || !SETTLED.includes(old.Status))) {
      const r = store.get('RecurringTransactions', row.RecurringTransactionID); if (!r || !going(r)) return;
      quietly(() => { const next = nextOn(r, row.DueDate, true); if (!next) return; const now = r.NextDueDate <= row.DueDate ? store.save('RecurringTransactions', { NextDueDate: next }, { id: r.ID }) : r; if (!mine(store, r).some((e) => OPEN.includes(e.Status) && e.DueDate >= next)) put(store, now, next < today() ? nextOn(now, today()) : next); });
    }
  });
}
/** Once a day: every schedule that is still going has its next payment waiting, even when nobody marked the last one. Not one of your steps, so there is nothing to undo. */
export function billsAhead(store) {
  if (!store.tables.has('RecurringTransactions')) return 0; const rec = store.recording; store.recording = false; let n = 0;
  try { for (const r of store.all('RecurringTransactions')) if (going(r) && !mine(store, r).some((e) => OPEN.includes(e.Status) && e.DueDate >= today()) && put(store, r, nextOn(r, today()))) n++; } finally { store.recording = rec; } return n;
}
/** What a bill's own page offers: the payment waiting on it, and whether it still needs a day. Null for money coming in, or a bill that has stopped. */
export function billNow(store, r) {
  if (!going(r) || Number(r.Amount) > 0 || ['Paycheck', 'Other income', 'Transfer', 'Savings'].includes(r.RecurringType)) return null; const open = mine(store, r).filter((e) => OPEN.includes(e.Status)).sort((a, b) => (a.DueDate < b.DueDate ? -1 : 1))[0] ?? null;
  return { open, day: open?.DueDate ?? r.NextDueDate ?? null, ask: !open && !r.NextDueDate, pay: open ? { bill: open.ID } : { noday: r.ID }, amount: Math.abs(open?.AmountDue ?? r.Amount ?? 0) || null };
}
/** Days further out than the one waiting, for the calendar: [{ day, r, amount }]. */
export const billDays = (store, until) => comingUp(store, until).filter((x) => x.rule && !x.bill).map((x) => ({ day: x.date, r: x.rule, amount: x.amount, name: x.name }));
/** What each schedule comes to in a year, biggest first, money out only: { list: [{ r, year }], sum }. */
export function billsAYear(store) { const list = store.where('RecurringTransactions', (r) => going(r) && !['Transfer', 'Savings', 'Paycheck', 'Other income'].includes(r.RecurringType)).map((r) => ({ r, year: r2(-usual(store, r) * (PER_YEAR[r.Frequency] ?? 0)) })).filter((x) => x.year > 0).sort((a, b) => b.year - a.year); return { list, sum: r2(list.reduce((n, x) => n + x.year, 0)) }; }

