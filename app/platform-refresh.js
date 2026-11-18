// YouTube's details fetched again within 30 days (core/platform-refresh.js says how), once
// a day by the tab in charge, after a check. Through the relay with Seymour's key: 50
// videos a question, 1 unit each. When YouTube can't be asked (over the day's units, or
// no connection), the day isn't marked done, so it's tried again at the next check.

import { library } from './library.js';
import { cleanForLibrary } from '@core/clean.js';
import { groupsDue, refreshChanges, dayOf } from '@core/platform-refresh.js';

/** This device's last day refreshed, in localStorage (nothing else needs it). */
const LAST = 'seymour-refreshed-day';
const BATCH = 50;

/** @param {string} [v] */
function stored(v) {
  try { if (v === undefined) return localStorage.getItem(LAST); localStorage.setItem(LAST, v); } catch { /* asked again next time */ }
  return null;
}

let running = false;
/** Fetches the due groups' details again; returns how many videos were asked about, or null when it couldn't finish. */
export async function refreshPlatforms(now = Date.now()) {
  if (running) return 0;
  running = true;
  try {
    const today = dayOf(now);
    const last = stored();
    const groups = groupsDue(last == null ? null : Number(last), today);
    if (!groups.length) return 0;
    const due = /** @type {import('@core/platform-refresh.js').Stored[]} */ (await library.query('checker.refreshDue', { groups }));
    const clean = (/** @type {string} */ html) => cleanForLibrary(html, null).html ?? '';
    let changed = 0;
    let gone = 0;
    for (let i = 0; i < due.length; i += BATCH) {
      const batch = due.slice(i, i + BATCH);
      /** @type {any} */ let body;
      try {
        const r = await fetch(`/api/svc/youtube/videos?full=1&ids=${batch.map((x) => encodeURIComponent(x.id)).join(',')}`, { credentials: 'omit', headers: { accept: 'application/json' } });
        if (!r.ok) return null;
        body = await r.json();
      } catch { return null; }
      if (!Array.isArray(body?.videos)) return null;
      const changes = refreshChanges(batch, body.videos, clean);
      const answered = new Set(body.videos.map((/** @type {any} */ v) => v?.id));
      gone += changes.filter((c) => !answered.has(batch.find((b) => b.key === c.k)?.id)).length;
      changed += changes.length;
      if (changes.length) await library.change(changes);
    }
    stored(String(today));
    if (changed) await library.logEvent('items.refreshed', { platform: 'YouTube', count: due.length, gone }, {}).catch(() => {});
    return due.length;
  } finally { running = false; }
}
