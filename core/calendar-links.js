// Calendar addresses as people paste them (modules/events.md, Add; 7.3): a webcal link, a
// public Google Calendar's page, link or ID, a Meetup group, and the places that don't
// share calendars, each turned into the address Seymour reads, or a reason it can't.

/**
 * What to read for a pasted calendar link: { url }, { error } for a site that doesn't
 * share its events, or null when it's none of these (read it as any other address).
 * @param {string} raw
 * @returns {{ url: string } | { error: 'facebook' | 'eventbrite' } | null}
 */
export function calendarAddress(raw) {
  const s = raw.trim();
  // A Google Calendar's ID on its own: name@group.calendar.google.com, or a person's address.
  if (/^[\w.+-]+@(group\.calendar\.google\.com|import\.calendar\.google\.com|gmail\.com)$/i.test(s)) return { url: googleIcal(s) };
  if (/^webcals?:\/\//i.test(s)) return { url: s.replace(/^webcals?:\/\//i, 'https://') };
  let u;
  try { u = new URL(/^[a-z]+:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
  const host = u.hostname.replace(/^(www|m)\./, '');
  if (host === 'facebook.com' || host === 'fb.me' || host === 'fb.com') return /\/events\//.test(u.pathname) || host !== 'facebook.com' ? { error: 'facebook' } : null;
  if (/(^|\.)eventbrite\.[a-z.]+$/.test(host)) return { error: 'eventbrite' };
  if (host === 'calendar.google.com') {
    if (/\/calendar\/ical\//.test(u.pathname)) return { url: u.href };
    const src = u.searchParams.get('src');
    if (src) return { url: googleIcal(src) };
    const cid = u.searchParams.get('cid');
    if (cid) {
      let id = cid;
      try { const decoded = atob(cid.replace(/-/g, '+').replace(/_/g, '/')); if (decoded.includes('@')) id = decoded; } catch { /* already an ID */ }
      return { url: googleIcal(id) };
    }
    return null;
  }
  // Trumba publishes each calendar as RSS and as iCal; iCal carries the times and places.
  if (host === 'trumba.com') {
    const name = /^\/calendars\/([\w.-]+?)(?:\.(?:rss|xml|json|ics|csv))?$/i.exec(u.pathname)?.[1];
    if (name) return { url: `https://www.trumba.com/calendars/${name}.ics` };
  }
  if (host === 'meetup.com') {
    const group = u.pathname.split('/').filter(Boolean)[0];
    if (group && !['find', 'topics', 'cities', 'apps', 'help', 'login', 'register', 'lp', 'pro'].includes(group.toLowerCase())) return { url: `https://www.meetup.com/${group}/events/ical/` };
  }
  return null;
}

/** A Google Calendar's public calendar file. @param {string} id */
export const googleIcal = (id) => `https://calendar.google.com/calendar/ical/${encodeURIComponent(decodeURIComponent(id))}/public/basic.ics`;

/**
 * The calendar files a page links to: <a href> to an .ics file or a webcal link, in order.
 * @param {string} html @param {string} base
 */
export function calendarLinks(html, base) {
  /** @type {string[]} */ const out = [];
  for (const m of html.slice(0, 400_000).matchAll(/<a\s[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)')/gi)) {
    const href = (m[1] ?? m[2] ?? '').replace(/&amp;/g, '&').trim();
    // A calendar file, a webcal link, or the subscribe links calendar services write:
    // LibCal's ical_subscribe, CivicPlus' iCalendar.aspx, The Events Calendar's ?ical=1,
    // Squarespace's format=ical, and their RSS kin (CivicPlus' calendar RSS).
    if (!/^webcals?:\/\//i.test(href) && !/\.ics(\?|#|$)/i.test(href) && !/ical(_subscribe|endar\.aspx|=1|\b)|format=ical|calendar\.xml/i.test(href)) continue;
    try {
      const url = new URL(href.replace(/^webcals?:\/\//i, 'https://'), base).href;
      if (!out.includes(url)) out.push(url);
    } catch { /* a broken link */ }
  }
  return out.slice(0, 8);
}

/** Trumba calendars a page embeds (its "spuds") or links to, as their iCal addresses. @param {string} html */
export function trumbaCalendars(html) {
  /** @type {Set<string>} */ const names = new Set();
  for (const m of html.matchAll(/webName\s*[:=]\s*["']([\w.-]+)["']/g)) names.add(m[1]);
  for (const m of html.matchAll(/trumba\.com\/calendars\/([\w-]+(?:\.[\w-]+)*?)(?:\.(?:rss|ics|xml|json|csv))?(?=["'?#/\s<])/gi)) names.add(m[1]);
  return [...names].slice(0, 4).map((n) => `https://www.trumba.com/calendars/${n}.ics`);
}

/**
 * Where a site's calendar might be (modules/events.md, Follow a place): calendar files and
 * Trumba calendars the page names, its own pages about events to look on next, and the
 * addresses the common event plugins and site builders publish iCal at.
 * @param {string} html the page @param {string} base its address
 * @returns {{ direct: string[], pages: string[], guesses: string[] }}
 */
export function calendarCandidates(html, base) {
  const origin = new URL(base).origin;
  const site = siteOf(base);
  // A venue's events feed: an RSS or Atom feed the page names whose address or title is about events.
  /** @type {string[]} */ const eventFeeds = [];
  for (const m of html.slice(0, 200_000).matchAll(/<link\s([^>]*?)\/?>/gi)) {
    const a = m[1];
    if (!/rel\s*=\s*["']?alternate/i.test(a) || !/type\s*=\s*["']?application\/(rss|atom)\+xml/i.test(a)) continue;
    const href = /href\s*=\s*(?:"([^"]+)"|'([^']+)')/i.exec(a);
    const title = /title\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(a);
    const words = `${href?.[1] ?? href?.[2] ?? ''} ${title?.[1] ?? title?.[2] ?? ''}`;
    if (!href || !/\b(events?|calendars?|shows?|concerts?)\b/i.test(words)) continue;
    try { eventFeeds.push(new URL((href[1] ?? href[2]).replace(/&amp;/g, '&'), base).href); } catch { /* a broken href */ }
  }
  const direct = [...calendarLinks(html, base), ...trumbaCalendars(html), ...eventFeeds];
  /** @type {string[]} */ const pages = [];
  for (const m of html.slice(0, 400_000).matchAll(/<a\s[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*>([\s\S]{0,200}?)<\/a>/gi)) {
    const href = (m[1] ?? m[2] ?? '').replace(/&amp;/g, '&').trim();
    const words = `${href} ${m[3].replace(/<[^>]+>/g, ' ')}`;
    if (!/\b(events?|calendars?|what'?s on|happenings)\b/i.test(words)) continue;
    try {
      const u = new URL(href, base);
      // The same site, or another part of it (events.example.com from example.com).
      if (siteOf(u.href) !== site || u.href === base || /\.(ics|pdf|jpg|png)(\?|$)/i.test(u.pathname)) continue;
      u.hash = '';
      if (!pages.includes(u.href)) pages.push(u.href);
    } catch { /* a broken link */ }
  }
  // Where the common builders publish one: The Events Calendar (WordPress), Squarespace,
  // plain files, and CivicPlus (many US city and county sites).
  const guesses = ['/RSSFeed.aspx?ModID=58&CID=All-calendar.xml', '/events/?ical=1', '/events?format=ical', '/calendar.ics', '/events/feed/', '/event/rss/'].map((p) => origin + p);
  // A venue whose events live on their own part of the site (events.example.com).
  if (site.includes('.') && !/^[\d.]+$/.test(site) && !/^events\./i.test(new URL(base).hostname)) guesses.push(`https://events.${site}/event/rss/`);
  // A library on BiblioCommons: its events feed.
  for (const m of html.matchAll(/https?:\/\/([a-z0-9-]+)\.bibliocommons\.com/gi)) {
    if (!['gateway', 'www', 'static', 'cdn'].includes(m[1].toLowerCase())) { direct.push(`https://gateway.bibliocommons.com/v2/libraries/${m[1].toLowerCase()}/rss/events`); break; }
  }
  return { direct: [...new Set(direct)], pages: pages.slice(0, 2), guesses };
}

/** A site's name without its subdomains: example.com for events.example.com. @param {string} url */
export function siteOf(url) {
  const host = new URL(url).hostname.toLowerCase();
  if (!host.includes('.') || /^[\d.]+$|^\[/.test(host)) return host;
  const parts = host.split('.');
  // Two-part endings (example.co.uk, example.com.au) keep three.
  const keep = parts.length > 2 && /^(co|com|org|net|gov|ac|edu)$/.test(parts[parts.length - 2]) && parts[parts.length - 1].length === 2 ? 3 : 2;
  return parts.slice(-keep).join('.');
}

/**
 * The Events Calendar (WordPress) publishes RSS whose items have no date in them, and the
 * same events as iCal: its address, for a feed of that plugin's events.
 * @param {string} url the feed's address @param {any} feed
 */
export function eventsCalendarIcal(url, feed) {
  const tribe = (feed?.items ?? []).some((/** @type {any} */ i) => /post_type=tribe_events/.test(String(i.externalId ?? '')));
  if (!tribe) return null;
  const u = new URL(url);
  u.pathname = u.pathname.replace(/\/feed\/?$/, '/');
  u.search = '?ical=1';
  return u.href;
}
