// An event you add yourself (Add for Events, and Edit on its page): the form's fields as an
// event the library keeps, and an event back as the form's fields. Pure, so the unit tests
// can reach it (core/event-form.test.js).
//
// An all-day event is kept as midnight UTC of its day, as one from a calendar is (so it's
// the same day wherever you are); one with a time is kept at that time here, with this
// device's time zone. Repeats are kept as a calendar's are: RRULE:FREQ=WEEKLY and so on.

import { yearlyFrom } from './yearly.js';

export { yearlyFrom };

/** How often it repeats, as the form offers it. */
export const REPEATS = ['', 'DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'];

/**
 * @typedef {{ title: string, date: string, allDay: boolean, start: string, end: string, place: string, notes: string, repeat: string }} EventFields
 * date: YYYY-MM-DD; start and end: HH:MM, or '' (no time: all day; no end: an hour isn't assumed)
 */

const ymd = (/** @type {string} */ s) => /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
const hm = (/** @type {string} */ s) => /^(\d{1,2}):(\d{2})$/.exec(s);

/**
 * The form as an event, or what's wrong with it.
 * @param {EventFields} f
 * @param {string | null} zone this device's time zone
 * @param {number} [now]
 * @returns {{ error: 'title' | 'date' | 'time' | 'endBeforeStart' } | { title: string, startsAt: number, endsAt: number | null, allDay: boolean, zone: string | null, place: string | null, summary: string | null, recurrence: string | null }}
 */
export function eventFromForm(f, zone, now = Date.now()) {
  const title = f.title.trim().replace(/\s+/g, ' ');
  if (!title) return { error: 'title' };
  const d = ymd(f.date);
  if (!d) return { error: 'date' };
  const [m, day] = [Number(d[2]), Number(d[3])];
  const y = f.repeat === 'YEARLY' ? yearlyFrom(Number(d[1]), m, day, now) : Number(d[1]);
  const place = f.place.trim() || null;
  const summary = f.notes.trim() || null;
  const recurrence = REPEATS.includes(f.repeat) && f.repeat ? `RRULE:FREQ=${f.repeat}` : null;
  const allDay = f.allDay || !f.start;
  if (allDay) return { title, startsAt: Date.UTC(y, m - 1, day), endsAt: null, allDay: true, zone: null, place, summary, recurrence };
  const s = hm(f.start);
  const e = f.end ? hm(f.end) : null;
  if (!s || (f.end && !e)) return { error: 'time' };
  const startsAt = new Date(y, m - 1, day, Number(s[1]), Number(s[2])).getTime();
  const endsAt = e ? new Date(y, m - 1, day, Number(e[1]), Number(e[2])).getTime() : null;
  if (endsAt != null && endsAt <= startsAt) return { error: 'endBeforeStart' };
  return { title, startsAt, endsAt, allDay: false, zone, place, summary, recurrence };
}

const two = (/** @type {number} */ n) => String(n).padStart(2, '0');

/**
 * An event as the form's fields, to edit it.
 * @param {{ title: string, firstStartsAt: number, firstEndsAt?: number | null, allDay?: number | boolean, place?: string | null, summary?: string | null, recurrence?: string | null }} e
 * @returns {EventFields}
 */
export function formFromEvent(e) {
  const allDay = Boolean(e.allDay);
  const s = new Date(e.firstStartsAt);
  const date = allDay ? `${s.getUTCFullYear()}-${two(s.getUTCMonth() + 1)}-${two(s.getUTCDate())}` : `${s.getFullYear()}-${two(s.getMonth() + 1)}-${two(s.getDate())}`;
  const end = !allDay && e.firstEndsAt ? new Date(e.firstEndsAt) : null;
  const freq = /FREQ=([A-Z]+)/.exec(e.recurrence ?? '')?.[1] ?? '';
  return {
    title: e.title ?? '', date, allDay,
    start: allDay ? '' : `${two(s.getHours())}:${two(s.getMinutes())}`,
    end: end ? `${two(end.getHours())}:${two(end.getMinutes())}` : '',
    place: e.place ?? '', notes: e.summary ?? '', repeat: REPEATS.includes(freq) ? freq : '',
  };
}
