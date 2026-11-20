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

/**
 * Many events as one calendar file (Take it all out's events.ics, the events feed), each
 * date of a repeating one its own event.
 * @param {Exported[]} events @param {number} [now] @param {string} [name] the calendar's name in a calendar app
 */
export function calendarFile(events, now = Date.now(), name = 'Seymour') {
  return `${[...HEAD, `X-WR-CALNAME:${esc(name)}`, ...events.flatMap((e) => vevent(e, now)), 'END:VCALENDAR'].map(fold).join('\r\n')}\r\n`;
}

/**
 * Dated tasks as a calendar file (the tasks feed, R15 step 6): each open task with a due
 * date as an event on that day, or at its time for as long as its estimate (half an hour
 * when it has none), with its project, its notes and a link back to it. Calendar apps
 * that subscribe to a link read events, not to-dos, so tasks go in as events.
 * @param {{ key: string, title: string, dueAt: number, dueHasTime?: number | boolean, estimate?: number | null, project?: string | null, notes?: string | null, status?: string }[]} tasks
 * @param {{ now?: number, name: string, link: (key: string) => string }} o
 */
export function tasksCalendar(tasks, { now = Date.now(), name, link }) {
  const lines = [...HEAD, `X-WR-CALNAME:${esc(name)}`];
  for (const x of tasks) {
    if (x.dueAt == null || x.status === 'Done' || x.status === 'Dropped') continue;
    const timed = Boolean(x.dueHasTime);
    const end = timed ? x.dueAt + Math.max(5, x.estimate || 30) * 60_000 : null;
    const day = (/** @type {number} */ ms) => { const d = new Date(ms); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`; };
    lines.push('BEGIN:VEVENT', `UID:task-${x.key}@seymourfeeds.com`, `DTSTAMP:${utc(now)}`,
      timed ? `DTSTART:${utc(x.dueAt)}` : `DTSTART;VALUE=DATE:${day(x.dueAt)}`,
      timed ? `DTEND:${utc(/** @type {number} */ (end))}` : `DTEND;VALUE=DATE:${day(new Date(x.dueAt).setDate(new Date(x.dueAt).getDate() + 1))}`,
      `SUMMARY:${esc(x.title)}`, 'TRANSP:TRANSPARENT');
    const words = [x.project ?? '', x.notes ?? '', link(x.key)].filter(Boolean).join('\n\n');
    if (words) lines.push(`DESCRIPTION:${esc(words)}`);
    lines.push(`URL:${link(x.key)}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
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
