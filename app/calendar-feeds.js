// Calendar feeds (R15 step 6; prototype round 7): your dated tasks and the events you're
// going to, as calendar files kept in the library's cloud folder (calendar/), written
// again after a sync whenever they change, and subscribed to by the link the cloud makes.
// Google Drive and Box make one with the permission Seymour already has; Dropbox needs
// sharing.write, asked for the first time a feed is turned on; OneDrive and a folder on
// this computer can't make one, so they (and a library that doesn't sync) get a calendar
// file to download instead, which doesn't update. Anyone with a link can read what's in
// it; turning a feed off deletes its file, which ends the link.

import { t } from '@core/catalog.js';
import { library } from './library.js';
import { pref, setPref } from './prefs.js';
import { calendarFile, tasksCalendar } from './calendar-export.js';
import { taskPath } from './tasks.js';

/** The feeds, by name, and each one's file in calendar/. */
export const FEEDS = /** @type {const} */ (['tasks', 'events']);
const FILE = { tasks: 'seymour-tasks.ics', events: 'seymour-events.ics' };

/**
 * An event in a private category (Settings, Privacy, 0.19), as a feed shows it: Busy at its
 * time, with no title, place or link, since anyone with a feed's link (or the calendar the
 * file goes into) can read it. Take it all out, your own copy, keeps everything.
 * @param {any} e
 */
export const asFeedEvent = (e) => (e.private ? { ...e, title: t('frame.cal.busy'), place: null, address: null, onlineUrl: null, url: null } : e);

/** A feed's calendar file, as it is now. @param {'tasks' | 'events'} which */
export async function feedText(which, now = Date.now()) {
  if (which === 'tasks') {
    const rows = /** @type {any[]} */ (await library.query('tasks.export', { done: false }));
    return tasksCalendar(rows.filter((r) => r.dueAt != null), { now, name: t('frame.cal.name.tasks'), link: (k) => new URL(taskPath(k), location.origin).href });
  }
  return calendarFile(/** @type {any[]} */ (await library.query('takeout.events')).map(asFeedEvent), now, t('frame.cal.name.events'));
}

/** What a feed holds, leaving out when it was written, which changes every time. @param {string} text */
async function hashOf(text) {
  const bytes = new TextEncoder().encode(text.replace(/^DTSTAMP:.*$/gm, ''));
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The feeds that are on, and their links. @returns {Record<string, string>} */
export const feedsOn = () => /** @type {Record<string, string>} */ (pref('calendar.feeds') ?? {});

/**
 * Turns a feed on: its file written to the cloud folder and its link made.
 * @param {'tasks' | 'events'} which
 * @returns {Promise<{ url: string } | { error: string }>} error: 'unsupported' (OneDrive, a folder here), 'scope' (Dropbox asks for permission), 'not-connected', or another sync problem's code
 */
export async function turnOn(which) {
  const text = await feedText(which);
  const r = /** @type {any} */ (await library.calendarFeeds({ write: [{ name: FILE[which], text }], share: true }).catch(() => ({ error: { code: 'unreachable' } })));
  if (r?.error || !r?.links?.[FILE[which]]) return { error: r?.error?.code ?? 'unreachable' };
  const url = String(r.links[FILE[which]]);
  await setPref('calendar.feeds', { ...feedsOn(), [which]: url });
  await setPref('calendar.written', { ...(pref('calendar.written') ?? {}), [which]: await hashOf(text) });
  return { url };
}

/** Turns a feed off: its file deleted, which ends its link. @param {'tasks' | 'events'} which */
export async function turnOff(which) {
  const { [which]: _gone, ...rest } = feedsOn();
  await setPref('calendar.feeds', Object.keys(rest).length ? rest : null);
  await library.calendarFeeds({ remove: [FILE[which]] }).catch(() => null); // a device that syncs later deletes it if this one couldn't
}

/** After a sync: each feed that's on written again if it changed (on any device), and one turned off elsewhere deleted. */
export async function keepFeeds() {
  const on = feedsOn();
  const written = /** @type {Record<string, string>} */ (pref('calendar.written') ?? {});
  /** @type {{ name: string, text: string }[]} */ const write = [];
  /** @type {Record<string, string>} */ const next = {};
  for (const which of FEEDS) {
    if (!on[which]) continue;
    const text = await feedText(which);
    const hash = await hashOf(text);
    next[which] = hash;
    if (written[which] !== hash) write.push({ name: FILE[which], text });
  }
  const remove = FEEDS.filter((w) => !on[w] && written[w]).map((w) => FILE[w]);
  if (!write.length && !remove.length) return;
  const r = /** @type {any} */ (await library.calendarFeeds({ write, remove }).catch(() => null));
  if (r?.applied) await setPref('calendar.written', next);
}

/** Every dated task and every event you're going to, as one calendar file to download: today's, which doesn't update. */
export async function oneOffFile() {
  const now = Date.now();
  const [tasks, events] = await Promise.all([feedText('tasks', now), feedText('events', now)]);
  // One calendar of both: the events' file with the tasks' events added before its end.
  const body = (/** @type {string} */ s) => s.split('\r\n').filter((l) => l && !/^(BEGIN|END):VCALENDAR$|^(VERSION|PRODID|CALSCALE|METHOD|X-WR-CALNAME):/.test(l));
  const lines = [...events.split('\r\n').filter((l) => l && l !== 'END:VCALENDAR'), ...body(tasks), 'END:VCALENDAR'];
  return `${lines.join('\r\n')}\r\n`;
}

/** The ways to subscribe to a link: Google Calendar, Apple Calendar (webcal) and Outlook. @param {string} url @param {string} name */
export function subscribeLinks(url, name) {
  const webcal = url.replace(/^https?:\/\//, 'webcal://');
  return {
    google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
    apple: webcal,
    outlook: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(url)}&name=${encodeURIComponent(name)}`,
  };
}
