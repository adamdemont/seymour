// The count on Seymour's icon (round 10, November 21): once Seymour is installed, the
// number on its icon in a phone's home screen or a computer's dock or taskbar, where the
// browser offers one (the Badging API). Each device chooses (Settings, Notifications):
// what's new since you last left Seymour (the default), everything unread, tasks due
// today, or none. While you're looking at Seymour, "new" is nothing; leaving it starts the
// count. A browser that has no badges is left alone.

import { library } from './library.js';
import { pref, setPref } from './prefs.js';

const CONTENT = new Set(['articles', 'forums', 'social', 'podcasts', 'videos']);

/** The number for this device's choice, or 0. @param {string} mode */
export async function badgeCount(mode) {
  // Sections whose counts you turned off in the panel stay out of the icon's too.
  // So do the sections switched off (Settings, Sections).
  const quiet = new Set([...(/** @type {string[]} */ (pref('panel.quietCounts')) ?? []), ...(/** @type {string[]} */ (pref('sections.off')) ?? [])]);
  if (mode === 'new') {
    if (document.visibilityState === 'visible') return 0;
    return (/** @type {any[]} */ (await library.query('home.new', { since: Number(pref('badge.since')) || Date.now() }))).filter((r) => !quiet.has(r.section)).length;
  }
  if (mode !== 'unread' && mode !== 'due') return 0;
  const now = Date.now();
  const end = new Date(now);
  end.setHours(24, 0, 0, 0);
  const rows = /** @type {{ section: string, count: number }[]} */ (await library.query('panel.sectionCounts', { now, todayEnd: end.getTime() }));
  return rows.filter((r) => !quiet.has(r.section) && (mode === 'due' ? r.section === 'tasks' : CONTENT.has(r.section))).reduce((n, r) => n + (Number(r.count) || 0), 0);
}

/** Sets the icon's count now. */
export async function updateBadge() {
  const nav = /** @type {any} */ (navigator);
  if (typeof nav.setAppBadge !== 'function' || !library.state.value.open) return;
  const n = await badgeCount(String(pref('notify.badge') ?? 'new'));
  try { await (n > 0 ? nav.setAppBadge(n) : nav.clearAppBadge()); } catch { /* not installed, or not allowed: nothing to show */ }
}

/** Keeps the count current: each minute, and when Seymour is left or looked at again. */
export function startBadge() {
  if (typeof (/** @type {any} */ (navigator)).setAppBadge !== 'function') return;
  const update = () => { updateBadge().catch(() => {}); };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') setPref('badge.since', Date.now()).catch(() => {});
    update();
  });
  setInterval(update, 60_000);
  setTimeout(update, 5000);
}
