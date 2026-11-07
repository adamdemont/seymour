// Where an event can go from the reader (4.1.1, 4.1.5): its place on a map (the phone's
// maps app on a phone, OpenStreetMap elsewhere), and into Google Calendar or Outlook on
// the web, each a link that opens there with the event filled in. Nothing is sent until
// you follow one.

const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
/** 20261110T180000Z */
const utcStamp = (/** @type {number} */ ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`; };
/** 20261110 */
const dateStamp = (/** @type {number} */ ms) => { const d = new Date(ms); return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`; };
const HOUR = 3_600_000;
const DAY = 86_400_000;

/** @typedef {{ name: string, start: number, end: number | null, allDay: boolean, location: string | null, url: string | null }} Event */

/** An event's end: its own, or an hour on (a day, all day). */
const endOf = (/** @type {Event} */ e) => e.end ?? e.start + (e.allDay ? DAY : HOUR);

/** Add to Google Calendar. */
export function googleLink(/** @type {Event} */ e) {
  const dates = e.allDay ? `${dateStamp(e.start)}/${dateStamp(Math.max(endOf(e), e.start + DAY))}` : `${utcStamp(e.start)}/${utcStamp(endOf(e))}`;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: e.name, dates, ...(e.location ? { location: e.location } : {}), ...(e.url ? { details: e.url } : {}) });
  return `https://calendar.google.com/calendar/render?${q}`;
}

/** Add to Outlook (on the web). */
export function outlookLink(/** @type {Event} */ e) {
  const iso = (/** @type {number} */ ms) => (e.allDay ? new Date(ms).toISOString().slice(0, 10) : new Date(ms).toISOString());
  const q = new URLSearchParams({ path: '/calendar/action/compose', rru: 'addevent', subject: e.name, startdt: iso(e.start), enddt: iso(endOf(e)), allday: e.allDay ? 'true' : 'false', ...(e.location ? { location: e.location } : {}), ...(e.url ? { body: e.url } : {}) });
  return `https://outlook.live.com/calendar/0/deeplink/compose?${q}`;
}

/**
 * A place on a map: on a phone, its maps app (Apple Maps on an iPhone or iPad, the geo:
 * address Android hands to any maps app); elsewhere OpenStreetMap.
 * @param {string} place
 * @param {{ phone: boolean, apple: boolean }} device
 */
export function mapLink(place, { phone, apple }) {
  const q = encodeURIComponent(place);
  if (phone && apple) return `https://maps.apple.com/?q=${q}`;
  if (phone) return `geo:0,0?q=${q}`;
  return `https://www.openstreetmap.org/search?query=${q}`;
}

/** What device this is, for the map link. */
export function deviceKind() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  return { phone, apple: /iPhone|iPad|iPod|Macintosh/.test(ua) };
}
