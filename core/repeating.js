// Repeating payments in your bank files (Bills, December 16): the same payee paid on a steady
// beat (weekly to yearly) in the transactions Budget imported, offered as bills or
// subscriptions you don't have yet. Worked out on this device from what's already in your
// library; nothing is sent. A payee is offered only when most of its gaps fit one beat and it
// was paid lately enough that it hasn't stopped.

import { payeeKey } from './bank-csv.js';

/** @typedef {{ payee: string | null, date: string, amount: number }} Tx */
/** @typedef {{ key: string, payee: string, amount: number, variable: boolean, frequency: string, last: string, due: string, times: number }} Repeating */

/** Each beat: the days between payments it allows, and how many payments it takes to believe it. */
const BEATS = /** @type {const} */ ([
  ['Weekly', 6, 8, 4], ['Biweekly', 13, 16, 3], ['Monthly', 26, 35, 3], ['Quarterly', 85, 98, 3], ['Semiannually', 175, 190, 2], ['Annually', 350, 380, 2],
]);
const DAY = 86_400_000;
const dayNumber = (/** @type {string} */ d) => Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY);
const iso = (/** @type {number} */ n) => new Date(n * DAY).toISOString().slice(0, 10);

/** The date one beat after `d`; months keep the day, or the month's last. @param {string} d @param {string} beat */
export function after(d, beat) {
  if (beat === 'Weekly' || beat === 'Biweekly') return iso(dayNumber(d) + (beat === 'Weekly' ? 7 : 14));
  const months = { Monthly: 1, Quarterly: 3, Semiannually: 6, Annually: 12 }[beat] ?? 1;
  const [y, m, dd] = d.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(dd, last))).toISOString().slice(0, 10);
}

/**
 * Payees paid on a steady beat that aren't among your bills yet, most often first.
 * @param {Tx[]} txs money out is negative, as Budget keeps it
 * @param {{ payee: string }[]} bills what's on Bills already (any status)
 * @param {string[]} dismissed payee keys you said aren't bills
 * @param {string} today YYYY-MM-DD
 * @returns {Repeating[]}
 */
export function repeating(txs, bills, dismissed, today) {
  const have = new Set(bills.map((b) => payeeKey(b.payee)).filter(Boolean));
  const no = new Set(dismissed);
  /** @type {Map<string, Tx[]>} */ const by = new Map();
  for (const t of txs) {
    if (!(t.amount < 0) || !t.payee || !/^\d{4}-\d{2}-\d{2}$/.test(t.date)) continue;
    const k = payeeKey(t.payee);
    if (!k || have.has(k) || no.has(k)) continue;
    by.set(k, [...(by.get(k) ?? []), t]);
  }
  const now = dayNumber(today);
  /** @type {Repeating[]} */ const out = [];
  for (const [key, list] of by) {
    // One payment a day at most (a split charge reads as one).
    const days = [...new Map(list.map((t) => [t.date, t])).values()].sort((a, b) => a.date.localeCompare(b.date));
    if (days.length < 2) continue;
    const gaps = days.slice(1).map((t, i) => dayNumber(t.date) - dayNumber(days[i].date));
    const beat = BEATS.find(([, lo, hi, need]) => days.length >= need && gaps.filter((g) => g >= lo && g <= hi).length >= Math.ceil(gaps.length * 0.75));
    if (!beat) continue;
    const last = days[days.length - 1];
    // Stopped: no payment for a beat and a half.
    if (now - dayNumber(last.date) > beat[2] * 1.5) continue;
    let due = after(last.date, beat[0]);
    for (let i = 0; i < 60 && due < today; i += 1) due = after(due, beat[0]);
    const amounts = days.map((t) => Math.abs(t.amount));
    out.push({ key, payee: last.payee ?? key, amount: Math.abs(last.amount), variable: Math.max(...amounts) > Math.min(...amounts) * 1.1, frequency: beat[0], last: last.date, due, times: days.length });
  }
  return out.sort((a, b) => b.times - a.times || a.payee.localeCompare(b.payee));
}
