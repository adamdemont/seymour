// Notifications for what you pick (round 9, item 6): new posts, episodes, videos, threads
// or events from the sources you asked to hear about (a source's page, Notify me), as a
// system notification while Seymour is open in a browser, which each device allows on its
// own. Several at once are one notice ("3 new from what you follow") unless you'd rather
// have each; nothing in quiet hours (the same as event reminders), and what came then
// arrives as one notice after. Or, if you'd rather, once a day: a digest at an hour you pick
// (12.7), what came since in one notice; reminders for events and tasks still come on time.
// Seymour has no server to wake a closed browser.

import { effect } from '@preact/signals';
import { t } from '@core/catalog.js';
import { library } from './library.js';
import { pref, setPref } from './prefs.js';
import { notice } from './notify-log.js';
import { navigate } from './router.js';
import { inQuietHours } from './events.js';
import { isOn } from './sections-on.js';

/** Where a new thing opens. @param {{ key: string, section: string }} x */
export const pathOf = (x) => (x.section === 'articles' ? `/articles/item/${encodeURIComponent(x.key)}` : `/${x.section}/item/${encodeURIComponent(x.key)}`);

/** Whether this device may show notifications: 'granted', 'denied', 'default', or 'unsupported'. */
export const permission = () => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);

/** Asks this device's browser to let Seymour notify. */
export async function allow() {
  if (typeof Notification === 'undefined') return 'unsupported';
  try { return await Notification.requestPermission(); } catch { return Notification.permission; }
}

/**
 * The notices for what's new: one for each, or one for several.
 * @param {{ key: string, title: string, section: string, sourceName: string }[]} rows @param {boolean} grouped
 * @returns {{ title: string, body: string, path: string, tag: string }[]}
 */
export function noticesFor(rows, grouped) {
  if (!rows.length) return [];
  if (rows.length === 1 || !grouped) return rows.map((r) => ({ title: r.sourceName || t(`frame.section.${r.section}`), body: r.title || t('frame.notify.untitled'), path: pathOf(r), tag: `new:${r.key}` }));
  const names = [...new Set(rows.map((r) => r.sourceName).filter(Boolean))];
  return [{
    title: t('frame.notify.several', { n: rows.length }),
    body: rows.slice(0, 3).map((r) => `${r.sourceName ? `${r.sourceName}: ` : ''}${r.title}`).join('\n') + (rows.length > 3 ? `\n${t('frame.notify.more', { n: rows.length - 3, from: names.length })}` : ''),
    path: `/${rows[rows.length - 1].section}`,
    tag: 'new:several',
  }];
}

/**
 * The latest time a daily digest was due at this hour, on this device's clock, up to now.
 * @param {number} hour @param {number} now
 */
export function digestSlot(hour, now) {
  const d = new Date(now);
  const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour).getTime();
  return at <= now ? at : new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, hour).getTime();
}

/** Shows what's new, if anything (every half minute; the tests call it directly). */
export async function checkNotify(now = Date.now()) {
  if (permission() !== 'granted') return;
  const since = Number(pref('notify.since')) || 0;
  if (!since) { await setPref('notify.since', now); return; } // from now on, not what was already here
  if (inQuietHours(pref('events.quietHours'), now)) return; // held: they arrive together after
  // Once a day: nothing until the hour picked, then what came since, in one notice.
  const hour = Number(pref('notify.digest'));
  const daily = pref('notify.digest') !== 'now' && Number.isFinite(hour);
  if (daily) {
    const slot = digestSlot(hour, now);
    if ((Number(pref('notify.digestShown')) || 0) >= slot) return;
    await setPref('notify.digestShown', now);
  }
  // Nothing from a section switched off (Settings, Sections).
  const found = /** @type {any[]} */ (await library.query('notify.new', { since, podcasts: Boolean(pref('podcasts.notify')), videos: Boolean(pref('videos.notify')) })).filter((r) => isOn(r.section));
  if (!found.length) return;
  // From a private category (0.19): only that something's new, not what or from where.
  const rows = found.map((r) => (r.private ? { ...r, title: t('frame.notify.private'), sourceName: t('frame.notify.privateFrom'), sourceKey: 'private' } : r));
  await setPref('notify.since', Math.max(...rows.map((r) => Number(r.arrivedAt) || 0), since));
  if (daily) {
    show({ title: t('frame.notify.digest', { n: rows.length }), body: rows.slice(0, 3).map((r) => `${r.sourceName ? `${r.sourceName}: ` : ''}${r.title}`).join('\n') + (rows.length > 3 ? `\n${t('frame.notify.more', { n: rows.length - 3, from: new Set(rows.map((r) => r.sourceName)).size })}` : ''), path: '/home', tag: 'new:digest' });
    return;
  }
  for (const n of noticesFor(rows, pref('notify.group') !== 'each')) show(n);
}

/** One notice, opening its screen when tapped. @param {{ title: string, body: string, path: string, tag: string }} n */
function show(n) {
  try {
    const shown = notice(n.title, { body: n.body, tag: n.tag, icon: '/icon-192.png' }, n.path);
    shown.onclick = () => { window.focus(); navigate(n.path); shown.close(); };
  } catch { /* this browser shows them only from a service worker: nothing to do while open */ }
}

/** Checks every half minute while this tab is in charge, and once something new arrives. */
export function startNotify() {
  let timer = 0;
  effect(() => {
    if (library.state.value.role !== 'leader') { clearInterval(timer); timer = 0; return; }
    if (timer) return;
    checkNotify().catch((e) => console.warn('Notifications', e));
    timer = window.setInterval(() => { checkNotify().catch((e) => console.warn('Notifications', e)); }, 30_000);
  });
}
