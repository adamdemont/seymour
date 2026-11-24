// Occasions (7.3.4; db/v2/occasions.js): things in other sections that happen on a date,
// brought into Events while their switch in Settings, Sections is on and taken out again
// when it's off (those you answered or favorited stay). Premieres and streams from Videos,
// the anniversaries of favorites, and (R13) the air dates of the shows you follow and the
// release days of movies on your watchlist: whole days, moved when TMDB's date moves; and
// (7.8) public holidays, worked out on the device (core/holidays.js). Each has a key from where it came from, so every
// device makes the same one. Run by the tab in charge after it checks sources, and when a
// switch changes.

import { effect } from '@preact/signals';
import { t } from '@core/catalog.js';
import { localDay } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { pref } from './prefs.js';
import { refreshEventDates } from './event-dates.js';
import { DAY, startOfDay, dayWords } from './events.js';
import { country } from './tmdb.js';

/** Movies and shows look this far ahead. */
const AHEAD = 30 * DAY;
/** A day (YYYY-MM-DD) as an all-day event keeps it: midnight UTC. @param {string} day */
const utcDay = (day) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d); };
/** A public holiday (7.8): its own mark where an occasion keeps where it came from. */
const HOLIDAY = 'holiday:';
const isHoliday = (/** @type {any} */ m) => String(m.externalId ?? '').startsWith(HOLIDAY);
/** Holidays look this far ahead. */
const HOLIDAYS_AHEAD = 90 * DAY;
/** Made from Movies and shows: a show's episode (from no item) or a movie's release. @param {any} m */
const fromScreen = (m) => !isHoliday(m) && (m.originKey == null || m.originKind === 'Movie' || m.originKind === 'Special');

/**
 * A favorite's next anniversary, within the coming week: a whole day (kept as midnight
 * UTC), and how many years.
 * @param {number} favoritedAt @param {number} now
 */
export function anniversaryOf(favoritedAt, now) {
  const saved = new Date(favoritedAt);
  const today = startOfDay(now);
  for (const y of [new Date(now).getFullYear(), new Date(now).getFullYear() + 1]) {
    const local = new Date(y, saved.getMonth(), saved.getDate()).getTime();
    if (local >= today && local < today + 7 * DAY && y > saved.getFullYear()) return { day: Date.UTC(y, saved.getMonth(), saved.getDate()), years: y - saved.getFullYear() };
  }
  return null;
}

let running = false;

/** Brings occasions in, or takes them out, as the switches say. Returns how many changed. */
export async function syncOccasions(now = Date.now()) {
  if (running) return 0;
  running = true;
  try {
    const made = /** @type {any[]} */ (await library.query('occasions.made'));
    const have = new Set(made.map((m) => m.key));
    /** @type {any[]} */ const changes = [];
    /** @type {string[]} */ const added = [];
    const kept = (/** @type {any} */ m) => Boolean(m.going || m.favoritedAt || m.reminders);
    // Premieres and streams.
    if (pref('events.occasions.premieres') !== false) {
      for (const p of /** @type {any[]} */ (await library.query('occasions.premieres', { now }))) {
        const key = await store.occasionKey('premiere', p.key);
        if (have.has(key)) continue;
        changes.push(store.occasion({ key, originKey: p.key, title: p.title, startsAt: p.startsAt, onlineUrl: p.url, now }).change);
        added.push(key);
      }
    } else {
      for (const m of made) if (m.originSection === 'Videos' && !fromScreen(m) && !kept(m)) changes.push(...store.emptied({ Items: [m.key] }));
    }
    // Air dates and releases from Movies and shows.
    const screen = made.filter(fromScreen);
    if (pref('movies.inEvents') !== false) {
      const today = localDay(now);
      const coming = /** @type {any[]} */ (await library.query('screen.coming', { country: country(), today, now: utcDay(today) }));
      /** @type {Set<string>} */ const wanted = new Set();
      for (const c of coming) {
        if (!c.day || utcDay(c.day) > now + AHEAD) continue;
        const episode = c.what === 'episode';
        const key = await store.occasionKey(episode ? `airs-s${c.season}e${c.episode}` : c.what === 'credit' ? 'credit' : 'release', c.key);
        wanted.add(key);
        const startsAt = utcDay(c.day);
        const was = made.find((m) => m.key === key);
        if (was && (was.startsAt === startsAt || kept(was))) continue;
        const title = !episode ? t('frame.watch.event.out', { name: c.name })
          : c.episode === 1 ? t('frame.watch.event.premieres', { name: c.name, s: c.season })
            : t('frame.watch.event.airs', { name: c.name, code: `S${c.season} E${c.episode}` });
        changes.push(store.occasion({ key, originKey: episode || c.what === 'credit' ? null : c.key, title, startsAt, allDay: true, now }).change);
        added.push(key);
      }
      // One no longer coming (a show unfollowed, a movie watched) leaves, unless you answered it.
      for (const m of screen) if (!wanted.has(m.key) && m.startsAt >= utcDay(today) && !kept(m)) changes.push(...store.emptied({ Items: [m.key] }));
    } else {
      for (const m of screen) if (!kept(m)) changes.push(...store.emptied({ Items: [m.key] }));
    }
    // Anniversaries of favorites.
    if (pref('events.occasions.anniversaries')) {
      for (const f of /** @type {any[]} */ (await library.query('occasions.favorites', { now }))) {
        const a = anniversaryOf(f.favoritedAt, now);
        if (!a) continue;
        const key = await store.occasionKey(`anniversary-${a.years}`, f.key);
        if (have.has(key)) continue;
        changes.push(store.occasion({ key, originKey: f.key, title: t('frame.events.anniversary', { n: a.years, title: f.title }), startsAt: a.day, allDay: true, now }).change);
        added.push(key);
      }
    } else {
      for (const m of made) if (m.originSection && m.originSection !== 'Videos' && !kept(m)) changes.push(...store.emptied({ Items: [m.key] }));
    }
    // Public holidays (7.8): the coming three months', as Settings, Sections, Events says.
    const country_ = String(pref('events.holidays') ?? 'off');
    const holidays = made.filter(isHoliday);
    if (country_ !== 'off') {
      const today = localDay(now);
      /** @type {Set<string>} */ const wanted = new Set();
      // The rules load only when a country is chosen, out of the first download.
      const { holidaysBetween } = await import('@core/holidays.js');
      for (const h of holidaysBetween(country_, today, localDay(now + HOLIDAYS_AHEAD))) {
        const externalId = `${HOLIDAY}${country_}:${h.day}`;
        wanted.add(externalId);
        if (holidays.some((m) => m.externalId === externalId)) continue;
        const key = await store.occasionKey(`holiday-${country_}-${h.day}`, 'holidays');
        if (have.has(key)) continue;
        const [oy, om, od] = (h.observed ?? '').split('-').map(Number);
        const title = h.observed ? t('frame.events.holidayObserved', { name: h.name, day: dayWords(new Date(oy, om - 1, od).getTime(), now) }) : h.name;
        changes.push(store.occasion({ key, originKey: null, title, startsAt: utcDay(h.day), allDay: true, externalId, now }).change);
        added.push(key);
      }
      // Another country's, chosen before, leave (those you answered stay).
      for (const m of holidays) if (!wanted.has(m.externalId) && m.startsAt >= utcDay(today) && !kept(m)) changes.push(...store.emptied({ Items: [m.key] }));
    } else {
      for (const m of holidays) if (!kept(m)) changes.push(...store.emptied({ Items: [m.key] }));
    }
    if (changes.length) await library.change(changes);
    if (added.length) await refreshEventDates(added);
    return changes.length;
  } finally { running = false; }
}

/** Runs when the tab in charge starts and whenever a switch changes. */
export function startOccasions() {
  effect(() => {
    const leader = library.state.value.role === 'leader';
    // Read the switches so a change runs it again.
    const on = [pref('events.occasions.premieres'), pref('events.occasions.anniversaries'), pref('movies.inEvents'), pref('movies.country'), pref('events.holidays')];
    if (leader && on) syncOccasions().catch((e) => console.warn('Occasions', e));
  });
}
