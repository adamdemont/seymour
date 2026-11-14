// The dates events happen on, on this device (modules/events.md; 7.1): worked out from each
// event's start, zone and repeat rules (core/recurrence.js) for the range Events shows,
// about a year back and a year ahead, and kept in EventDates, which never syncs. Run
// when the tab in charge starts, after it checks sources, and when events arrive.

import { occurrences } from '@core/recurrence.js';
import { library } from './library.js';

const DAY = 86_400_000;
const BACK = 400 * DAY;
const AHEAD = 400 * DAY;
const BATCH = 200;

/**
 * The dates for some events, as EventDates writes.
 * @param {{ key: string, startsAt: number, endsAt: number | null, allDay: number, zone: string | null, recurrence: string | null }[]} rows
 * @param {number} now
 */
export function datesFor(rows, now) {
  return rows.map((r) => ({
    item: r.key,
    dates: occurrences({ startsAt: r.startsAt, endsAt: r.endsAt, allDay: Boolean(r.allDay), zone: r.zone, recurrence: r.recurrence }, now - BACK, now + AHEAD),
  }));
}

let running = /** @type {Promise<number> | null} */ (null);
let again = false;

/** Works out every event's dates again (or only these). Returns how many events. @param {string[] | null} [keys] */
export function refreshEventDates(keys = null) {
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      const rows = /** @type {any[]} */ (await library.query('events.forDates', { keys }));
      const writes = datesFor(rows, Date.now());
      for (let i = 0; i < writes.length; i += BATCH) await library.eventDates(writes.slice(i, i + BATCH));
      return rows.length;
    } finally {
      running = null;
      if (again) { again = false; refreshEventDates(); }
    }
  })();
  return running;
}
