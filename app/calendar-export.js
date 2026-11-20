// Add to calendar (7.2.1): an event as an .ics file for any calendar app, or as Google
// Calendar's and Outlook's add-event links, which need no sign-in. The file carries the
// reminder you set as its alarm, so the calendar reminds you even when Seymour is closed.

const DAY = 86_400_000;
const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
/** A moment as iCalendar UTC: 20261117T190000Z. @param {number} ms */
const utc = (ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`; };
/** An all-day date (kept as midnight UTC): 20261117. @param {number} ms */
const date = (ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`; };
const esc = (/** @type {string} */ s) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
/** Lines over 75 bytes fold, as the format asks. @param {string} line */
const fold = (line) => { const out = []; let rest = line; while (rest.length > 74) { out.push(rest.slice(0, 74)); rest = ` ${rest.slice(74)}`; } out.push(rest); return out.join('\r\n'); };

/** @typedef {{ key: string, title: string, startsAt: number, endsAt?: number | null, allDay?: number | boolean, place?: string | null, address?: string | null, onlineUrl?: string | null, url?: string | null, summary?: string | null, reminders?: number[] }} Exported */

const whereOf = (/** @type {Exported} */ e) => [e.place, e.address].filter(Boolean).join(', ') || e.onlineUrl || '';
const endOf = (/** @type {Exported} */ e) => (e.endsAt && e.endsAt > e.startsAt ? e.endsAt : e.startsAt + (e.allDay ? DAY : 3_600_000));

/** The event's lines in a calendar file. @param {Exported} e @param {number} now */
function vevent(e, now) {
  const lines = ['BEGIN:VEVENT',
    `UID:${e.key}-${e.startsAt}@seymourfeeds.com`, `DTSTAMP:${utc(now)}`,
    e.allDay ? `DTSTART;VALUE=DATE:${date(e.startsAt)}` : `DTSTART:${utc(e.startsAt)}`,
    e.allDay ? `DTEND;VALUE=DATE:${date(endOf(e))}` : `DTEND:${utc(endOf(e))}`,
    `SUMMARY:${esc(e.title)}`];
  if (whereOf(e)) lines.push(`LOCATION:${esc(whereOf(e))}`);
  const words = [e.summary ?? '', e.onlineUrl ?? '', e.url ?? ''].filter(Boolean).join('\n\n');
  if (words) lines.push(`DESCRIPTION:${esc(words)}`);
  if (e.url) lines.push(`URL:${e.url}`);
  for (const m of e.reminders ?? []) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, `TRIGGER:-PT${Math.max(0, Math.round(m))}M`, 'END:VALARM');
  lines.push('END:VEVENT');
  return lines;
}

const HEAD = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Seymour//Events//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];

/** The event as a calendar file. @param {Exported} e @param {number} [now] */
export function icsFor(e, now = Date.now()) {
  return `${[...HEAD, ...vevent(e, now), 'END:VCALENDAR'].map(fold).join('\r\n')}\r\n`;
}

/** Many events as one calendar file (Take it all out's events.ics), each date of a repeating one its own event. @param {Exported[]} events @param {number} [now] */
export function calendarFile(events, now = Date.now()) {
  return `${[...HEAD, 'X-WR-CALNAME:Seymour', ...events.flatMap((e) => vevent(e, now)), 'END:VCALENDAR'].map(fold).join('\r\n')}\r\n`;
}

/** Google Calendar's add-event page. @param {Exported} e */
export function googleLink(e) {
  const dates = e.allDay ? `${date(e.startsAt)}/${date(endOf(e))}` : `${utc(e.startsAt)}/${utc(endOf(e))}`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates, details: [e.summary ?? '', e.onlineUrl ?? '', e.url ?? ''].filter(Boolean).join('\n\n').slice(0, 1500), location: whereOf(e) });
  return `https://calendar.google.com/calendar/render?${q}`;
}

/** Outlook's add-event page. @param {Exported} e */
export function outlookLink(e) {
  const iso = (/** @type {number} */ ms) => (e.allDay ? new Date(ms).toISOString().slice(0, 10) : new Date(ms).toISOString());
  const q = new URLSearchParams({ path: '/calendar/action/compose', rru: 'addevent', subject: e.title, startdt: iso(e.startsAt), enddt: iso(endOf(e)),
    allday: e.allDay ? 'true' : 'false', body: [e.summary ?? '', e.onlineUrl ?? '', e.url ?? ''].filter(Boolean).join('\n\n').slice(0, 1500), location: whereOf(e) });
  return `https://outlook.live.com/calendar/0/action/compose?${q}`;
}

/** Directions to a place, in the device's maps. @param {{ place?: string | null, address?: string | null, lat?: number | null, lon?: number | null }} e */
export function directionsLink(e) {
  const q = e.lat != null && e.lon != null ? `${e.lat},${e.lon}` : [e.place, e.address].filter(Boolean).join(', ');
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : null;
}
