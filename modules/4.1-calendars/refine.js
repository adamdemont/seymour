// What this module reads from events as they arrive (core/modules.js, refine), 4.1.1:
//   - a calendar file's event at its own zone's time: the core reads a time with a zone
//     (DTSTART;TZID=America/New_York) as the device's, so it's placed again here from
//     what the core kept (extra.ical), its end too, or its start plus its DURATION; the
//     zone (ItemBodies.EventTimeZone) and repeat rules (ItemBodies.Recurrence) are kept;
//   - an RSS feed's events (the RSS 1.0 event module: ev:startdate, ev:enddate,
//     ev:location), which the core doesn't read itself.
// A calendar's events are refreshed when the file changes them (a moved meeting), so
// each is marked to be compared with the one already here.

import { toMs } from '../../core/feed-parse.js';
import { zoneOf, instantOf } from './zones.js';
import { wallOfValue } from './recurrence.js';

/** An iCalendar DURATION (P1DT2H, PT90M, P1W) in ms, or null. */
export function durationMs(/** @type {string | undefined} */ v) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(v ?? '').trim());
  if (!m || !m.slice(2).some(Boolean)) return null;
  const [, sign, w, d, h, mi, s] = m;
  const ms = ((+(w ?? 0) * 7 + +(d ?? 0)) * 86_400 + +(h ?? 0) * 3600 + +(mi ?? 0) * 60 + +(s ?? 0)) * 1000;
  return sign === '-' ? -ms : ms;
}

const text = (/** @type {unknown} */ v) => (typeof v === 'string' ? v : v && typeof v === 'object' ? String(/** @type {any} */ (v)['#'] ?? /** @type {any} */ (v)['#cdata'] ?? '') : '').trim();

/**
 * @param {import('../../core/feed-parse.js').ParsedItem} item
 * @param {import('../../core/feed-parse.js').ParsedFeed} _feed
 * @param {import('../../core/modules.js').RefineAbout} _about
 * @returns {Partial<import('../../core/feed-parse.js').ParsedItem> | null}
 */
export default function refine(item, _feed, _about) {
  const ical = /** @type {Record<string, any> | undefined} */ (item.extra?.ical);
  if (ical) {
    /** @type {Partial<import('../../core/feed-parse.js').ParsedItem>} */ const out = { refresh: true };
    const zone = zoneOf(ical.zone);
    const start = wallOfValue(ical.start ?? '');
    if (zone && start && !start.utc && !start.date) {
      out.startTime = instantOf(start.wall, zone);
      out.timeZone = zone;
    } else if (start?.utc && zoneOf(ical.zone)) {
      out.timeZone = zone;
    }
    const end = wallOfValue(ical.end ?? '');
    const endZone = zoneOf(ical.endZone) ?? zone;
    if (end && endZone && !end.utc && !end.date) out.endTime = instantOf(end.wall, endZone);
    const lasts = durationMs(ical.duration);
    if (!end && lasts !== null && (out.startTime ?? item.startTime) != null) out.endTime = /** @type {number} */ (out.startTime ?? item.startTime) + lasts;
    if (Array.isArray(ical.recurrence) && ical.recurrence.length) out.recurrence = ical.recurrence.join('\n');
    return out;
  }
  const ev = item.extra ?? {};
  const startText = text(ev['ev:startdate']);
  if (!startText || item.startTime) return null;
  const startTime = toMs(startText);
  if (startTime === null) return null;
  const endTime = toMs(text(ev['ev:enddate']));
  const location = text(ev['ev:location']) || null;
  return { startTime, ...(endTime !== null ? { endTime } : {}), ...(location && !item.location ? { location } : {}), allDay: !/T\d/.test(startText) && /^\d{4}-\d{2}-\d{2}$/.test(startText) };
}
