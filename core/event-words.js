// An event in plain words (Add for Events, Type it in yourself; the module research, Events
// top idea 5): "Dinner with Sam Friday 7-9pm at Luigi's" fills the form: what it is, the
// day, its times, where, and a repeat ("every year"). The day and time come from Quick
// add's reading of dates (core/quick-add.js); this adds a place after "at" (or "@"), and a
// time range ("7-9pm", "7pm to 9pm"). English, as the rest of v1. Pure: `now` is passed in.

import { parseQuick } from './quick-add.js';

const two = (/** @type {number} */ n) => String(n).padStart(2, '0');
const TIME = '(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)?';
const RANGE = new RegExp(`\\b(?:from\\s+)?${TIME}\\s*(?:-|–|—|to|until|till)\\s*${TIME}(?=\\s|$|,)`, 'i');

/** A clock time, 24-hour, from its parts. @param {string} h @param {string | undefined} m @param {string | undefined} ap */
function clockOf(h, m, ap) {
  let hour = Number(h);
  const pm = ap ? /^p/i.test(ap) : null;
  if (pm === true && hour < 12) hour += 12;
  if (pm === false && hour === 12) hour = 0;
  return hour <= 23 && Number(m ?? 0) <= 59 ? `${two(hour)}:${two(Number(m ?? 0))}` : null;
}

/**
 * Morning or afternoon for a range's start said without one, from its end's: "7-9pm" is
 * 7 PM, "11-1pm" and "10-12pm" start in the morning, "11-1am" the evening before.
 * @param {number} start @param {number} end @param {string} endAp
 */
function startHalf(start, end, endAp) {
  const s = start % 12;
  const e = end % 12;
  const pm = /^p/i.test(endAp);
  if (pm) return e === 0 || s > e ? 'am' : 'pm';
  return s > e ? 'pm' : 'am';
}

/**
 * The form's fields from a line of words, or null when there's nothing to go on.
 * @param {string} text
 * @param {number} now
 * @returns {{ title: string, date: string | null, allDay: boolean, start: string, end: string, place: string, repeat: string } | null}
 */
export function eventFromWords(text, now) {
  let words = ` ${String(text ?? '').trim()} `;
  if (!words.trim()) return null;
  // A range: its end kept, its start left for Quick add (with the end's am or pm when it has none).
  let end = '';
  const r = RANGE.exec(words);
  if (r) {
    const endAp = r[6] ?? r[3];
    const startAp = r[3] ?? (endAp ? startHalf(Number(r[1]), Number(r[4]), endAp) : undefined);
    end = clockOf(r[4], r[5], endAp) ?? '';
    const start = `${r[1]}${r[2] ? `:${r[2]}` : ''}${startAp ? startAp.replace(/\./g, '') : (endAp ? '' : ':00')}`;
    words = `${words.slice(0, r.index)} ${start} ${words.slice(r.index + r[0].length)}`;
  }
  const q = parseQuick(words, now);
  let title = q.title.trim();
  let place = q.project ?? '';
  // "at Luigi's", not "at 7pm" (Quick add took any time already).
  const at = /\s(?:at|@)\s+(?!\d)(.+)$/i.exec(` ${title}`);
  if (at && !place) { place = at[1].trim(); title = ` ${title}`.slice(0, at.index).trim(); }
  const freq = /FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)/.exec(q.repeat ?? '')?.[1] ?? '';
  const due = q.dueAt != null ? new Date(q.dueAt) : null;
  return {
    title: title.replace(/\s+/g, ' '),
    date: due ? `${due.getFullYear()}-${two(due.getMonth() + 1)}-${two(due.getDate())}` : null,
    allDay: !q.dueHasTime,
    start: due && q.dueHasTime ? `${two(due.getHours())}:${two(due.getMinutes())}` : '',
    end: due && q.dueHasTime ? end : '',
    place: place.replace(/\s+/g, ' '),
    repeat: freq,
  };
}
