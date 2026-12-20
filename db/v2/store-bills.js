// Bills changes (Finances; modules redesign, December 15), on commons 1.20.0's
// RecurringTransactions: the bills and subscriptions you pay, added by hand (no bank login).
// Amounts are entered as you'd say them and stored signed as commons has them (money out is
// negative). Marking one paid moves its next due date on by its frequency; a price change you
// were told about takes over once its date comes.

import { randomKey } from '../keys.js';

/** @typedef {import('./store.js').Change} Change */

export const FREQUENCIES = /** @type {const} */ (['Weekly', 'Biweekly', 'Monthly', 'Quarterly', 'Semiannually', 'Annually']);
export const BILL_TYPES = /** @type {const} */ (['Bill', 'Subscription']);
/** How many times a year each frequency comes. */
export const PER_YEAR = /** @type {const} */ ({ Weekly: 52, Biweekly: 26, Monthly: 12, Quarterly: 4, Semiannually: 2, Annually: 1 });

const cut = (/** @type {unknown} */ v, /** @type {number} */ max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const oneOf = (/** @type {readonly string[]} */ list, /** @type {unknown} */ v, /** @type {string} */ fallback) => (typeof v === 'string' && list.includes(v) ? v : fallback);
const day = (/** @type {unknown} */ d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
/** Money as you'd say it, to cents; null for anything else. @param {unknown} n */
const money = (n) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n < 1e9 ? Math.round(n * 100) / 100 : null);

/** The date a frequency after `d`; month steps keep the day, or the month's last. @param {string} d YYYY-MM-DD @param {string} frequency */
export function nextDate(d, frequency) {
  const [y, m, dd] = d.split('-').map(Number);
  const iso = (/** @type {Date} */ x) => x.toISOString().slice(0, 10);
  if (frequency === 'Weekly' || frequency === 'Biweekly') return iso(new Date(Date.UTC(y, m - 1, dd + (frequency === 'Weekly' ? 7 : 14))));
  const months = { Monthly: 1, Quarterly: 3, Semiannually: 6, Annually: 12 }[frequency] ?? 1;
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m - 1 + months, Math.min(dd, last))));
}

/** What it costs a month and a year, from the amount each time. @param {number} amount @param {string} frequency */
export const costs = (amount, frequency) => {
  const year = Math.abs(amount) * (PER_YEAR[/** @type {keyof typeof PER_YEAR} */ (frequency)] ?? 12);
  return { month: Math.round((year / 12) * 100) / 100, year: Math.round(year * 100) / 100 };
};

/**
 * @typedef {{ payee: string, type: string, amount: number, variable?: boolean, frequency: string, due: string, autopay?: boolean, notes?: string | null,
 *   newAmount?: number | null, newAmountDate?: string | null }} Bill
 */
/** @param {Bill} b */
function columns(b) {
  const amount = money(b.amount);
  const due = day(b.due);
  if (amount === null || !due) throw new Error('Bills: an amount and a due date (YYYY-MM-DD) are needed');
  const newAmount = money(b.newAmount);
  const newAmountDate = newAmount === null ? null : day(b.newAmountDate);
  return {
    PayeeName: cut(b.payee, 200) ?? '?', RecurringType: oneOf(BILL_TYPES, b.type, 'Bill'), Amount: -amount, IsVariableAmount: b.variable ? 1 : 0,
    Frequency: oneOf(FREQUENCIES, b.frequency, 'Monthly'), NextDueDate: due, IsAutoPay: b.autopay ? 1 : 0, Notes: cut(b.notes, 2000),
    NewAmount: newAmountDate ? -/** @type {number} */ (newAmount) : null, NewAmountDate: newAmountDate,
  };
}

/** A bill or subscription you pay. @param {Bill} b @param {number} now */
export function addBill(b, now) {
  const key = randomKey();
  return { key, changes: /** @type {Change[]} */ ([{ o: 'put', t: 'RecurringTransactions', k: key, v: { ...columns(b), IsActive: 1, CreatedAt: now } }]) };
}
/** Changes to one. @param {string} key @param {Bill} b */
export const editBill = (key, b) => /** @type {Change[]} */ ([{ o: 'set', t: 'RecurringTransactions', k: key, v: columns(b) }]);

/**
 * Paid: the next due date moves on; a price change whose date has come takes over.
 * Returns the changes and the ones that undo them.
 * @param {{ key: string, due: string, frequency: string, amount: number, newAmount: number | null, newAmountDate: string | null }} b amounts as stored (signed)
 */
export function markPaid(b) {
  const due = nextDate(b.due, b.frequency);
  const takesOver = b.newAmount !== null && b.newAmountDate !== null && due >= b.newAmountDate;
  /** @type {Record<string, unknown>} */
  const v = { NextDueDate: due };
  if (takesOver) Object.assign(v, { Amount: b.newAmount, NewAmount: null, NewAmountDate: null });
  /** @type {Record<string, unknown>} */
  const back = { NextDueDate: b.due };
  if (takesOver) Object.assign(back, { Amount: b.amount, NewAmount: b.newAmount, NewAmountDate: b.newAmountDate });
  return { due, changes: /** @type {Change[]} */ ([{ o: 'set', t: 'RecurringTransactions', k: b.key, v }]), undo: /** @type {Change[]} */ ([{ o: 'set', t: 'RecurringTransactions', k: b.key, v: back }]) };
}

/** Stopped (canceled, or paid off) or going again. @param {string} key @param {boolean} active */
export const setActive = (key, active) => /** @type {Change[]} */ ([{ o: 'set', t: 'RecurringTransactions', k: key, v: { IsActive: active ? 1 : 0 } }]);
/** To the Trash. @param {string} key @param {number} now */
export const trashBill = (key, now) => /** @type {Change[]} */ ([{ o: 'set', t: 'RecurringTransactions', k: key, v: { TrashedAt: now } }]);
