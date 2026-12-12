// Watches (December 11; docs/modules/watches.md): "tell me when", checked while Seymour is
// open, every five minutes and when it opens. Two kinds so far: Weather's warnings for one
// of your places (the National Weather Service, US places), and new titles with some words
// in the sections you pick. What a watch finds is kept on it (Hits) and told once, as a
// notification where this device allows them, in quiet hours held for the next check. What
// it has told (Seen) syncs, so another device doesn't tell it again. Loaded a few seconds
// after Seymour opens (app/main.jsx); never in the first download.

import { t } from '@core/catalog.js';
import * as store from '@db/v2/store-more.js';
import { library } from './library.js';
import { isOn } from './sections-on.js';
import { permission, pathOf } from './notify.js';
import { notice } from './notify-log.js';
import { inQuietHours } from './events.js';
import { wordsFor } from './words.js';
import { pref } from './prefs.js';
import { likeOf, sectionsOf } from './watch-match.js';

export { likeOf, sectionsOf };

/** @typedef {{ key: string, kind: 'Weather' | 'Words', name: string, target: string, pausedAt: number | null, seen: string | null, hits: string | null, checkedAt: number | null, createdAt: number }} WatchRow */
/** @typedef {{ at: number, title: string, path: string, id: string }} Hit */

const EVERY = 5 * 60_000;
const json = (/** @type {string | null} */ s, /** @type {any} */ fallback) => { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } };

/** What's new for one watch: hits not yet told, newest last. @param {WatchRow} w @param {number} now @returns {Promise<Hit[]>} */
export async function findFor(w, now) {
  const target = json(w.target, {});
  const seen = new Set(/** @type {string[]} */ (json(w.seen, [])));
  if (w.kind === 'Words') {
    if (typeof target.words !== 'string' || !target.words.trim()) return [];
    const rows = /** @type {{ key: string, title: string, section: string, at: number }[]} */ (await library.query('watches.words', { since: (w.checkedAt ?? w.createdAt) - 60_000, like: likeOf(target.words), sections: sectionsOf(target.sections) }));
    return rows.filter((r) => !seen.has(r.key) && isOn(r.section)).map((r) => ({ at: r.at, title: r.title, path: pathOf(r), id: r.key }));
  }
  if (w.kind === 'Weather') {
    if (!isOn('weather')) return [];
    const places = /** @type {{ key: string, lat: number, lon: number, country: string | null }[]} */ (await library.query('places.list'));
    const place = places.find((p) => p.key === target.place);
    if (!place || place.country !== 'US') return [];
    const r = await fetch(`/api/svc/weather/alerts?lat=${place.lat.toFixed(2)}&lon=${place.lon.toFixed(2)}`, { credentials: 'omit', headers: { accept: 'application/json', 'x-seymour-device': library.info?.deviceId ?? '' } });
    if (!r.ok) return [];
    const body = await r.json();
    const alerts = /** @type {{ id: string, event: string, headline: string | null }[]} */ (Array.isArray(body?.alerts) ? body.alerts : []);
    return alerts.filter((a) => !seen.has(a.id)).map((a) => ({ at: now, title: a.event, path: `/weather/${place.key}`, id: a.id }));
  }
  return [];
}

/** Checks every watch that's on, keeps what each found and tells it. @param {number} [now] */
export async function checkWatches(now = Date.now()) {
  // Only the tab in charge checks, so two tabs never tell the same thing.
  if (library.state.value.open !== true || library.state.value.role !== 'leader') return;
  const watches = /** @type {WatchRow[]} */ (await library.query('watches.list'));
  const quiet = inQuietHours(pref('events.quietHours'), now);
  for (const w of watches) {
    if (w.pausedAt) continue;
    let found;
    try { found = await findFor(w, now); } catch { continue; }
    if (!found.length) {
      // Words watches move their starting point on; a weather watch's warnings are its own.
      if (w.kind === 'Words' && now - (w.checkedAt ?? 0) > EVERY) library.change(store.watchChecked(w.key, json(w.seen, []), json(w.hits, []), now));
      continue;
    }
    // In quiet hours, nothing is told yet: the next check after them finds it again.
    if (quiet && permission() === 'granted') continue;
    const seen = [...json(w.seen, []), ...found.map((f) => f.id)];
    const hits = [...found.slice().reverse().map(({ at, title, path }) => ({ at, title, path })), ...json(w.hits, [])];
    library.change(store.watchChecked(w.key, seen, hits, now));
    if (permission() === 'granted') {
      await wordsFor('watches');
      try {
        notice(found.length === 1 ? w.name : t('frame.watches.notifySeveral', { name: w.name, n: found.length }),
          { body: found.slice(0, 3).map((f) => f.title).join('\n'), tag: `watch:${w.key}` }, found.length === 1 ? found[0].path : '/watches');
      } catch { /* this browser shows them only from a service worker */ }
    }
  }
}

let timer = 0;
/** Starts checking: now, then every five minutes while the page is open. */
export function startWatches() {
  if (timer) return;
  const run = () => {
    checkWatches().catch((e) => console.warn('Watches', e));
    // Products' prices (December 11), four times a day: only when Products is on.
    if (isOn('products')) import('./products.js').then((m) => m.checkProducts()).catch((e) => console.warn('Products', e));
    // Jobs' saved searches (December 11), four times a day: only when Jobs is on.
    if (isOn('jobs')) import('./job-watch.js').then((m) => m.checkJobSearches()).catch((e) => console.warn('Jobs', e));
  };
  run();
  timer = window.setInterval(run, EVERY);
}
