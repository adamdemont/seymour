// Calendar addresses (4.1.2, 4.1.3): calendars have no directory, so they're added by
// their address, and these turn the ones people paste into what Seymour reads:
//   webcal:// and webcals://      the same address over https
//   Meetup                        a group's page → its calendar file (/events/ical/)
//   The Events Calendar           WordPress's /events/feed/ → the site's calendar file (?ical=1)
//   Mobilizon                     a group's /@group/feed/atom → its calendar file (/feed/ics)
//   Gancio                        /feed/ics, read as it is

/** @returns {URL | null} */
function parse(/** @type {string} */ s) {
  try { return new URL(s); } catch { return null; }
}

/** What Add's box holds, if it's a calendar address that needs turning into its file: webcal, or a Meetup group. */
export function calendarIn(/** @type {string} */ text) {
  const s = String(text ?? '').trim();
  const webcal = /^webcals?:\/\/(.+)$/i.exec(s);
  if (webcal) return `https://${webcal[1]}`;
  const u = parse(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  if (!u) return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const group = /^\/([\w-]+)\/?(?:events\/?)?$/.exec(u.pathname);
  if (host === 'meetup.com' && group && !['find', 'topics', 'cities', 'apps', 'login', 'register', 'lp', 'blog', 'help'].includes(group[1].toLowerCase())) return `https://www.meetup.com/${group[1]}/events/ical/`;
  return null;
}

/** The Events Calendar's site and events path for its RSS feed, as its platform id, or null. */
export function eventsCalendarOf(/** @type {string} */ url) {
  const u = parse(url);
  const m = u && /^(.*\/events)\/feed\/?$/.exec(u.pathname);
  return u && m ? `${u.origin}${m[1]}/` : null;
}

/** A Mobilizon group's Atom feed, as its platform id (the group's address), or null. */
export function mobilizonOf(/** @type {string} */ url) {
  const u = parse(url);
  const m = u && /^\/(@[\w.-]+(?:@[\w.-]+)?)\/feed\/atom$/.exec(u.pathname);
  return u && m ? `${u.origin}/${m[1]}` : null;
}

/** The calendar file a platform id names. */
export const icsOf = {
  EventsCalendar: (/** @type {string} */ id) => `${id}?ical=1`,
  Mobilizon: (/** @type {string} */ id) => `${id}/feed/ics`,
};

/** Which calendar software an address belongs to, if it says, for detection's reason. */
export function softwareOf(/** @type {string} */ url) {
  const u = parse(url);
  if (!u) return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'meetup.com' && /\/events\/ical\/?$/.test(u.pathname)) return 'meetup';
  if (/^\/@[\w.-]+(?:@[\w.-]+)?\/feed\/(ics|atom)$/.test(u.pathname)) return 'mobilizon';
  if (/^\/feed\/ics$/.test(u.pathname)) return 'gancio';
  if (u.searchParams.get('ical') === '1' || eventsCalendarOf(url)) return 'eventsCalendar';
  return null;
}
