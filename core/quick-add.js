// Quick add (modules/projects-tasks.md, 5.2.2; R8 step 2): a task typed in plain words,
// each part found shown as a chip before Enter. "Order sharpening stones Friday 5pm !high
// #shop ~20m @Workshop every month" is the title "Order sharpening stones", due Friday at
// 5 PM, high priority, tagged shop, an estimate of 20 minutes, in the project Workshop,
// repeating every month. English, as the rest of v1. Dates are this device's local days.
// "Netflix $15.49 every month" has an amount too (5.3.4): $, €, £, ¥ or ₹ before it.
// Pure: `now` is passed in.

import { REPEATS } from './task-repeat.js';
import { SYMBOLS, toMinor } from './money.js';

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const SHORT_DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAY_WORD = `(?:${WEEKDAYS.join('|')}|${SHORT_DAYS.join('|')}|tues|thur|thurs)`;
const MONTH_WORD = `(?:${MONTHS.join('|')}|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)`;
const PRIORITY = /** @type {Record<string, number>} */ ({ low: 1, medium: 2, med: 2, high: 3, urgent: 4, '1': 1, '2': 2, '3': 3, '4': 4 });

/**
 * @typedef {{ title: string, dueAt: number | null, dueHasTime: boolean, someday: boolean, priority: number, tags: string[], estimate: number | null,
 *   project: string | null, repeat: string | null, amount: { minor: number, currency: string } | null,
 *   found: { kind: 'due' | 'priority' | 'tag' | 'estimate' | 'project' | 'repeat' | 'someday' | 'amount', text: string }[] }} Quick
 */

const weekdayIndex = (/** @type {string} */ w) => {
  const s = w.toLowerCase().slice(0, 3);
  return SHORT_DAYS.indexOf(s);
};
const monthIndex = (/** @type {string} */ m) => MONTHS.findIndex((x) => x.startsWith(m.toLowerCase().slice(0, 3)));
const startOf = (/** @type {number} */ ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (/** @type {number} */ ms, /** @type {number} */ n) => { const d = new Date(ms); d.setDate(d.getDate() + n); return d.getTime(); };

/**
 * A task in plain words: its title and what the rest of the words said.
 * @param {string} text @param {number} now @param {{ weekStart?: number, currency?: string }} [o] the first day of the week (0 Sunday, 1 Monday), for "next week"; the currency a $ means (USD unless said)
 * @returns {Quick}
 */
export function parseQuick(text, now, o = {}) {
  let rest = ` ${String(text ?? '')} `;
  /** @type {Quick['found']} */ const found = [];
  /** Takes the first match of a pattern out of the words. @param {RegExp} re */
  const take = (re) => {
    const m = re.exec(rest);
    if (!m) return null;
    rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`;
    return m;
  };
  const today = startOf(now);
  /** @type {number | null} */ let day = null;
  /** @type {number | null} */ let minutes = null;
  let someday = false;
  let priority = 0;
  /** @type {string[]} */ const tags = [];
  /** @type {number | null} */ let estimate = null;
  /** @type {string | null} */ let project = null;
  /** @type {string | null} */ let repeat = null;

  // Repeats first: "every Friday" names a day, and "every month" mustn't read as a date.
  let m = take(new RegExp(`\\s(?:every\\s+(other\\s+|\\d+\\s+)?(day|days|weekday|weekdays|week|weeks|month|months|year|years|${DAY_WORD}s?)|(daily|weekly|monthly|yearly|annually))(?=\\s)`, 'i'));
  if (m) {
    const n = m[1] ? (/other/i.test(m[1]) ? 2 : Number(m[1]) || 1) : 1;
    const word = (m[2] ?? m[3]).toLowerCase();
    const interval = n > 1 ? `;INTERVAL=${n}` : '';
    if (/^(day|days|daily)$/.test(word)) repeat = `FREQ=DAILY${interval}`;
    else if (/^weekdays?$/.test(word)) repeat = REPEATS.weekdays;
    else if (/^(week|weeks|weekly)$/.test(word)) repeat = `FREQ=WEEKLY${interval}`;
    else if (/^(month|months|monthly)$/.test(word)) repeat = `FREQ=MONTHLY${interval}`;
    else if (/^(year|years|yearly|annually)$/.test(word)) repeat = `FREQ=YEARLY${interval}`;
    else {
      const wd = weekdayIndex(word);
      repeat = `FREQ=WEEKLY${interval};BYDAY=${CODES[wd]}`;
      // "every Friday" with no date of its own starts on the next Friday.
      day = addDays(today, (wd - new Date(today).getDay() + 7) % 7);
    }
    found.push({ kind: 'repeat', text: m[0].trim() });
  }
  // An amount: "$15.49", "€9", "£1,200.50". The dollar is the one you use (o.currency).
  /** @type {{ minor: number, currency: string } | null} */ let amount = null;
  if ((m = take(/\s([$€£¥₹])\s?(\d[\d,]*(?:\.\d{1,2})?)(?=\s)/))) {
    const currency = SYMBOLS[m[1]] ?? o.currency ?? 'USD';
    const minor = toMinor(m[2], currency);
    if (minor != null) { amount = { minor, currency }; found.push({ kind: 'amount', text: m[0].trim() }); }
  }
  if ((m = take(/\s(?:!(low|medium|med|high|urgent|[1-4])|(!{1,3}))(?=\s)/i))) {
    priority = m[1] ? PRIORITY[m[1].toLowerCase()] : m[2].length;
    found.push({ kind: 'priority', text: m[0].trim() });
  }
  while ((m = take(/\s#([\p{L}\p{N}_-]+)(?=\s)/u))) { tags.push(m[1]); found.push({ kind: 'tag', text: m[0].trim() }); }
  if ((m = take(/\s~(\d+)\s*(h|hr|hrs|hours?|m|min|mins|minutes?)?(?:\s*(\d+)\s*(?:m|min|mins)?)?(?=\s)/i))) {
    const a = Number(m[1]);
    estimate = m[2] && /^h/i.test(m[2]) ? a * 60 + (Number(m[3]) || 0) : a;
    found.push({ kind: 'estimate', text: m[0].trim() });
  }
  if ((m = take(/\s@([\p{L}\p{N}_-]+)(?=\s)/u))) { project = m[1]; found.push({ kind: 'project', text: m[0].trim() }); }
  if ((m = take(/\ssomeday(?=\s)/i))) { someday = true; found.push({ kind: 'someday', text: m[0].trim() }); }

  // A time: "5pm", "5:30 pm", "17:00", "at noon".
  /** @type {string[]} */ const dueWords = [];
  if ((m = take(/\s(?:at\s+)?(\d{1,2})(?::([0-5]\d))?\s*(am|pm|a\.m\.|p\.m\.)(?=\s)/i))) {
    let h = Number(m[1]) % 12;
    if (/^p/i.test(m[3])) h += 12;
    minutes = h * 60 + (Number(m[2]) || 0);
    dueWords.push(m[0].trim());
  } else if ((m = take(/\s(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)(?=\s)/))) {
    minutes = Number(m[1]) * 60 + Number(m[2]);
    dueWords.push(m[0].trim());
  } else if ((m = take(/\s(?:at\s+)?(noon|midnight)(?=\s)/i))) {
    minutes = /noon/i.test(m[1]) ? 12 * 60 : 0;
    dueWords.push(m[0].trim());
  }
  // A day: today, tonight, tomorrow, a weekday, next week, in N days or weeks, a month and day, 11/20.
  if ((m = take(/\s(today|tonight|tomorrow|tmrw|tmr)(?=\s)/i))) {
    const w = m[1].toLowerCase();
    day = w === 'today' || w === 'tonight' ? today : addDays(today, 1);
    if (w === 'tonight' && minutes == null) minutes = 20 * 60;
    dueWords.unshift(m[0].trim());
  } else if ((m = take(new RegExp(`\\s(next\\s+|this\\s+)?(${DAY_WORD})(?=\\s)`, 'i')))) {
    const wd = weekdayIndex(m[2]);
    let ahead = (wd - new Date(today).getDay() + 7) % 7;
    if (m[1] && /next/i.test(m[1]) && ahead === 0) ahead = 7;
    day = addDays(today, ahead);
    dueWords.unshift(m[0].trim());
  } else if ((m = take(/\snext\s+(week|month)(?=\s)/i))) {
    if (/week/i.test(m[1])) { const ws = o.weekStart ?? 1; day = addDays(today, ((ws - new Date(today).getDay() + 7) % 7) || 7); } // the next week's first day
    else { const d = new Date(today); d.setMonth(d.getMonth() + 1, 1); day = d.getTime(); }
    dueWords.unshift(m[0].trim());
  } else if ((m = take(/\sin\s+(\d+|a|an|one|two|three)\s+(days?|weeks?)(?=\s)/i))) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : ({ a: 1, an: 1, one: 1, two: 2, three: 3 })[m[1].toLowerCase()] ?? 1;
    day = addDays(today, /week/i.test(m[2]) ? n * 7 : n);
    dueWords.unshift(m[0].trim());
  } else if ((m = take(new RegExp(`\\s(?:on\\s+)?(?:(${MONTH_WORD})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?|(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_WORD})\\.?)(?:,?\\s+(\\d{4}))?(?=\\s)`, 'i')))) {
    const mo = monthIndex(m[1] ?? m[4]);
    const d = Number(m[2] ?? m[3]);
    let y = m[5] ? Number(m[5]) : new Date(today).getFullYear();
    let at = new Date(y, mo, d).getTime();
    if (!m[5] && at < today) { y += 1; at = new Date(y, mo, d).getTime(); }
    if (new Date(at).getDate() === d) { day = at; dueWords.unshift(m[0].trim()); }
  } else if ((m = take(/\s(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/))) {
    const mo = Number(m[1]) - 1;
    const d = Number(m[2]);
    let y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : new Date(today).getFullYear();
    let at = new Date(y, mo, d).getTime();
    if (!m[3] && at < today) { y += 1; at = new Date(y, mo, d).getTime(); }
    if (mo >= 0 && mo < 12 && new Date(at).getDate() === d) { day = at; dueWords.unshift(m[0].trim()); }
  }
  // A time on its own is today's, or tomorrow's once it has passed.
  if (day == null && minutes != null) day = today + minutes * 60_000 <= now ? addDays(today, 1) : today;
  if (day == null && repeat) day = today;
  if (dueWords.length) found.unshift({ kind: 'due', text: dueWords.join(' ') });
  const title = rest.replace(/\s+/g, ' ').trim();
  const dueAt = someday || day == null ? null : new Date(day).setHours(Math.floor((minutes ?? 0) / 60), (minutes ?? 0) % 60, 0, 0);
  return { title, dueAt, dueHasTime: !someday && minutes != null, someday, priority, tags, estimate, project, repeat, amount, found };
}

