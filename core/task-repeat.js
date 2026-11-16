// A task's repeat (modules/projects-tasks.md, 5.3.1; R8 step 2): an iCalendar RRULE, as
// Events reads them (core/recurrence.js), plus Seymour's own X-FROM=COMPLETION for "from
// when it's done" rather than "from its due date". Read back as a sentence; the next five
// dates previewed; the next due date when one is completed. Due dates are this device's
// local days, at the task's time of day. Pure.

import { parseRule, ruleDays, dayNo, fromDayNo } from './recurrence.js';

const DAY = 86_400_000;
const WEEKDAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ORDINALS = /** @type {Record<string, string>} */ ({ '1': 'first', '2': 'second', '3': 'third', '4': 'fourth', '5': 'fifth', '-1': 'last' });
const FREQ_UNIT = /** @type {Record<string, [string, string]>} */ ({ DAILY: ['day', 'days'], WEEKLY: ['week', 'weeks'], MONTHLY: ['month', 'months'], YEARLY: ['year', 'years'] });

/** The repeats offered by name (5.3.1), as rules. */
export const REPEATS = /** @type {Record<string, string>} */ ({
  daily: 'FREQ=DAILY', weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'FREQ=WEEKLY', monthly: 'FREQ=MONTHLY', yearly: 'FREQ=YEARLY',
});

/** Whether a rule repeats from when it's done. @param {string | null | undefined} rule */
export const fromCompletion = (rule) => /(^|;)X-FROM=COMPLETION(;|$)/i.test(String(rule ?? ''));
/** A rule with "from completion" on or off. @param {string} rule @param {boolean} on */
export const withFromCompletion = (rule, on) => [...rule.split(';').filter((p) => p && !/^X-FROM=/i.test(p)), ...(on ? ['X-FROM=COMPLETION'] : [])].join(';');

const nth = (/** @type {number} */ n) => (n % 10 === 1 && n % 100 !== 11 ? `${n}st` : n % 10 === 2 && n % 100 !== 12 ? `${n}nd` : n % 10 === 3 && n % 100 !== 13 ? `${n}rd` : `${n}th`);
const listWords = (/** @type {string[]} */ xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/**
 * A rule read back as a sentence (5.3.1): "Every weekday", "Every 2 weeks on Monday and
 * Friday", "Every month on the last Friday", "Every year on November 20, 5 times". English,
 * as the rest of v1.
 * @param {string | null | undefined} text
 */
export function repeatSentence(text) {
  const r = text ? parseRule(text) : null;
  if (!r) return '';
  const [one, many] = FREQ_UNIT[r.freq];
  let s = r.interval > 1 ? `Every ${r.interval} ${many}` : `Every ${one}`;
  const days = r.byDay;
  if (r.freq === 'WEEKLY' && days.length) {
    const wds = days.map((d) => d.wd).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    if (wds.join() === '1,2,3,4,5' && r.interval === 1) s = 'Every weekday';
    else s += ` on ${listWords(wds.map((d) => WEEKDAY_NAMES[d]))}`;
  } else if (r.freq === 'MONTHLY' && days.length) {
    s += ` on the ${listWords(days.map((d) => `${ORDINALS[String(d.n)] ?? nth(d.n)} ${WEEKDAY_NAMES[d.wd]}`))}`;
  } else if (r.freq === 'MONTHLY' && r.byMonthDay.length) {
    s += ` on the ${listWords(r.byMonthDay.map((n) => (n === -1 ? 'last day' : nth(n))))}`;
  }
  if (r.count) s += `, ${r.count} ${r.count === 1 ? 'time' : 'times'}`;
  if (r.until) { const u = /^(\d{4})(\d{2})(\d{2})/.exec(r.until); if (u) s += `, until ${new Date(+u[1], +u[2] - 1, +u[3]).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`; }
  if (fromCompletion(text)) s += ', counted from when it’s done';
  return s;
}

/** A local moment as a day number and the minutes into it. @param {number} ms */
function split(ms) {
  const d = new Date(ms);
  return { day: dayNo(d.getFullYear(), d.getMonth() + 1, d.getDate()), minutes: d.getHours() * 60 + d.getMinutes() };
}
/** A day number and minutes back as a local moment. @param {number} day @param {number} minutes */
function join(day, minutes) {
  const { y, mo, d } = fromDayNo(day);
  return new Date(y, mo - 1, d, Math.floor(minutes / 60), minutes % 60).getTime();
}

/**
 * The dates a repeating task falls on after `after`, at most `n`, at its due time of day:
 * the next five for the preview, the next one when one is done.
 * @param {string} text the rule @param {number} due its due date now @param {number} after @param {number} [n]
 */
export function nextDates(text, due, after, n = 5) {
  const r = parseRule(text);
  if (!r) return [];
  const { day, minutes } = split(due);
  // Without a day of the week named, a weekly or yearly rule keeps the due date's (or, from completion, the day it was done).
  const anchor = fromCompletion(text) ? split(after).day : day;
  const days = ruleDays(r, anchor, split(after).day + 3700, 5000);
  // From completion, the day it was done doesn't count again.
  return days.filter((x) => (!fromCompletion(text) || x > anchor) && join(x, minutes) > after).slice(0, n).map((x) => join(x, minutes));
}

/**
 * When a repeating task is done: its next due date, and the rule the next one carries (a
 * count goes down by one). Null when the rule has run out.
 * @param {string} text @param {number} due @param {number} doneAt
 * @returns {{ dueAt: number, rule: string } | null}
 */
export function nextRepeat(text, due, doneAt) {
  const r = parseRule(text);
  if (!r) return null;
  // From its due date, the next one after both that and when it was done: done late, it doesn't come due in the past.
  const after = fromCompletion(text) ? doneAt : Math.max(due, doneAt);
  const [next] = nextDates(text, due, after, 1);
  if (next == null) return null;
  if (r.until) { const u = /^(\d{4})(\d{2})(\d{2})/.exec(r.until); if (u && split(next).day > dayNo(+u[1], +u[2], +u[3])) return null; }
  if (r.count != null) {
    if (r.count <= 1) return null;
    return { dueAt: next, rule: text.replace(/COUNT=\d+/i, `COUNT=${r.count - 1}`) };
  }
  return { dueAt: next, rule: text };
}

/** A rule's weekday code for a local date ("FR"), for "every Friday". @param {number} ms */
export const weekdayCode = (ms) => WEEKDAY_CODES[new Date(ms).getDay()];
export { WEEKDAY_CODES, DAY };
