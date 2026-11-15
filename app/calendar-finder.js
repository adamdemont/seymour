// Finding a place's calendar (modules/events.md, Follow a place; 7.3.2): from a site's
// address, the calendar files it names, a Trumba calendar it embeds, its own events pages
// and the addresses the common event plugins and site builders publish iCal at, each read
// to see that it's a calendar with events. And from a name: the places OpenStreetMap knows
// by it (with the website their map entry lists) and the sites Marginalia finds, each
// looked on in turn.

import { calendarCandidates, eventsCalendarIcal } from '@core/calendar-links.js';
import { fetchFeed, fetchPage } from './checker.js';
import { eventFrom } from '@db/v2/from-feed.js';

/** @typedef {{ url: string, feed: any, result: any }} FoundCalendar */
/** @typedef {{ name: string, url: string, where: string | null, from: 'places' | 'sites' }} Site */

/** A calendar with events: iCal, or a feed whose items say when they happen. @param {any} feed */
export function isCalendar(feed) {
  const items = feed?.items ?? [];
  if (!items.length) return false;
  if (feed.format === 'iCal') return true;
  return items.slice(0, 10).some((/** @type {any} */ i) => eventFrom(i, { now: Date.now() }) !== null);
}

/**
 * The calendars a site publishes, at most `limit`. onSlow is called when the relay asks
 * this device to slow down, so some of what it would have looked at wasn't.
 * @param {string} site @param {{ limit?: number, onSlow?: () => void }} [o]
 * @returns {Promise<FoundCalendar[]>}
 */
export async function findCalendars(site, { limit = 3, onSlow } = {}) {
  const slowed = (/** @type {any} */ r) => { if (r?.status === 429 || /too many requests/i.test(String(r?.reason ?? ''))) onSlow?.(); };
  /** @type {Set<string>} */ const tried = new Set();
  /** @type {FoundCalendar[]} */ const found = [];
  const tryFeed = async (/** @type {string} */ url) => {
    if (tried.has(url) || found.length >= limit) return;
    tried.add(url);
    const r = await fetchFeed({ url });
    slowed(r);
    const at = r.finalUrl ?? url;
    if (!r.ok) return;
    // The Events Calendar's RSS gives only each event's day; its iCal, when the site has it, gives the times.
    const ical = eventsCalendarIcal(at, r.feed);
    const before = found.length;
    if (ical) await tryFeed(ical);
    if (found.length > before) return;
    if (isCalendar(r.feed) && !found.some((f) => f.url === at)) found.push({ url: at, feed: r.feed, result: r });
  };
  const page = await fetchPage({ url: site });
  slowed(page);
  const base = page.finalUrl ?? site;
  const first = page.ok && page.html ? calendarCandidates(page.html, base) : { direct: [], pages: [], guesses: [] };
  // What the page names first; the usual addresses only when it names none (each request
  // counts against this device's allowance on the relay).
  await Promise.all(first.direct.slice(0, 3).map(tryFeed));
  if (!found.length && page.ok) {
    /** @type {string[]} */ let guesses = [];
    try { guesses = calendarCandidates('', base).guesses; } catch { /* not a web address */ }
    await Promise.all(guesses.map(tryFeed));
  }
  // Its events pages too, even when a usual address answered: the calendar they name is its own.
  for (const next of first.pages) {
    if (found.length >= limit) break;
    const p = await fetchPage({ url: next });
    if (p.ok && p.html) await Promise.all(calendarCandidates(p.html, p.finalUrl ?? next).direct.slice(0, 3).map(tryFeed));
  }
  return found;
}

/** The place in words like "Seattle events" or "events in Portland": the words that aren't about events. @param {string} words */
export function placeWords(words) {
  const rest = words.replace(/\b(events?|calendars?|things to do|what'?s on|happenings|activities|near me|this (?:week|weekend|month)|today|tonight|in|at|of|the|upcoming|local)\b/gi, ' ')
    .replace(/[,;:]+/g, ' ').replace(/\s+/g, ' ').trim();
  return rest.length >= 2 ? rest : null;
}

const get = async (/** @type {string} */ path) => {
  try {
    const r = await fetch(path, { credentials: 'omit', headers: { accept: 'application/json' } });
    return r.ok ? await r.json() : null;
  } catch { return null; }
};

/**
 * The sites to look on for a name: places first (OpenStreetMap), then sites (Marginalia),
 * one per site.
 * @param {string} q
 * @returns {Promise<{ sites: Site[], credit: string | null, answered: boolean }>}
 */
export async function sitesByName(q) {
  const words = q.trim();
  // "Seattle events" means Seattle's events: the map is asked for the place itself too.
  const place = placeWords(words);
  const [places, marginalia, plain] = await Promise.all([
    get(`/api/svc/places/search?q=${encodeURIComponent(words)}`),
    get(`/api/svc/marginalia/search?q=${encodeURIComponent(words)}`),
    place && place !== words ? get(`/api/svc/places/search?q=${encodeURIComponent(place)}`) : null,
  ]);
  /** @type {Site[]} */ const sites = [];
  const hosts = new Set();
  const add = (/** @type {string} */ name, /** @type {string} */ url, /** @type {string | null} */ where, /** @type {'places' | 'sites'} */ from) => {
    let host;
    try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { return; }
    if (hosts.has(host)) return;
    hosts.add(host);
    sites.push({ name, url, where, from });
  };
  for (const p of [...(plain?.results ?? []), ...(places?.results ?? [])]) add(p.name, p.url, p.where ?? null, 'places');
  for (const s of marginalia?.results ?? []) add(s.title, s.url, null, 'sites');
  const credit = sites.some((x) => x.from === 'places') ? 'places' : null;
  return { sites: sites.slice(0, 6), credit, answered: Boolean(places || marginalia || plain) };
}
