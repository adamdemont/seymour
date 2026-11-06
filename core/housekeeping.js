// Housekeeping, once a day in the tab in charge: items older than the Storage setting
// go for good (favorites, saved and offline ones stay), the Trash empties what has sat
// there past its days if that's turned on (offline copies included, with their files), the files are matched
// to their copies again (core/offline-manager.js), YouTube's details are fetched again
// before they're too old to keep (core/platform-refresh.js), and the logbook purges by the
// Logs settings: entries older than Keep log entries for, request details and debug
// entries older than Keep request details for (0.14.3). Each deletion of an item, feed or
// the like is a change every device honors; offline copies and the log are this device's own.
//
// It runs a few seconds after the library opens if a day has passed since the last time
// (kept in this browser), then every day for as long as this tab stays in charge.

import { effect } from '@preact/signals';
import { library } from './library.js';
import { setting, loaded } from './settings.js';
import { deleteCopies, sweepSoon } from './offline.js';
import { refreshPlatforms } from './platform-refresh.js';

const DAY = 24 * 3600_000;
const LAST = 'seymour.housekeeping';

/** How often it runs, and the least wait after the library opens (the tests shorten them). */
export const HOUSEKEEPING = { everyMs: DAY, firstAfterMs: 5_000 };

/** How long to wait for the next run, from when the last one was. */
export const nextRunIn = (/** @type {number} */ last, /** @type {number} */ now, every = HOUSEKEEPING.everyMs, first = HOUSEKEEPING.firstAfterMs) => Math.max(first, last + every - now);

/** What the Logs settings ask the logbook to keep (db/logbook.js, purge). */
export function logKeeping() {
  const days = Number(setting('log_retention_days')) || 0;
  const requests = Math.min(30, Math.max(1, Math.round(Number(setting('log_request_days')) || 7)));
  return { keepDays: days > 0 ? days : null, keepRequestDays: requests };
}

/** @param {number} [now] @param {{ pace?: number }} [opts] the wait between YouTube's batches (the tests' is 0) */
export async function runHousekeeping(now = Date.now(), opts = {}) {
  /** @type {{ cleaned: number, emptied: number, refreshed?: number, gone?: number }} */ const done = { cleaned: 0, emptied: 0 };
  const retention = Number(setting('item_retention_days')) || 0;
  if (retention > 0) {
    const old = await library.query('housekeeping.oldItems', { before: now - retention * DAY });
    if (old.length) {
      await library.change([{ o: 'del', t: 'Items', ks: old.map((/** @type {any} */ r) => r.key) }]);
      await library.logEvent('items.cleaned-up', { count: old.length, age: `${retention} days` }, {});
      done.cleaned = old.length;
    }
  }
  // Nothing leaves the Trash on its own unless that's been turned on (never by default).
  const trashDays = Number(setting('trash_empty_after_days')) || 0;
  const due = trashDays > 0 ? await library.query('housekeeping.trashDue', { before: now - trashDays * DAY }) : [];
  if (due.length) {
    /** @type {Record<string, string[]>} */ const byTable = {};
    for (const r of due) (byTable[r.t] ??= []).push(r.key);
    await library.change(Object.entries(byTable).map(([t, ks]) => ({ o: /** @type {const} */ ('del'), t, ks })));
    await library.logEvent('trash.emptied', { count: due.length }, {});
    done.emptied = due.length;
  }
  const copies = trashDays > 0 ? await library.query('offline.trashDue', { before: now - trashDays * DAY }).catch(() => []) : [];
  if (copies.length) {
    await deleteCopies(copies.map((/** @type {any} */ r) => r.id), { quiet: true }).catch(() => {});
    done.emptied += copies.length;
  }
  await sweepSoon();
  await library.request('logPurge', { opts: logKeeping() }, { write: true }).catch(() => {});
  try { localStorage.setItem(LAST, String(now)); } catch { /* private window */ }
  // Last, since it can take a few minutes: YouTube's details, fetched again before its
  // rules say they're too old to keep. What isn't done today is done tomorrow.
  const fresh = await refreshPlatforms(now, opts).catch(() => ({ refreshed: 0, gone: 0 }));
  if (fresh.refreshed || fresh.gone) Object.assign(done, fresh);
  return done;
}

/**
 * What to record (0.14.3): the tab in charge tells its logbook the Logs setting as the
 * library opens and whenever it changes, on any tab of this device.
 */
export function startLogRecording() {
  if (!library) return;
  let sent = /** @type {string | null} */ (null);
  effect(() => {
    const s = library.state.value;
    const record = String(setting('log_level') ?? 'Debug');
    if (!(s.role === 'leader' && s.open && loaded.value)) { sent = null; return; }
    if (sent === record) return;
    sent = record;
    library.request('logRecord', { record }).catch(() => { sent = null; });
  });
}

/** Runs once a day, a little after the library opens in the tab in charge, and every day after while it stays in charge. */
export function startHousekeeping() {
  if (!library) return;
  let timer = /** @type {ReturnType<typeof setTimeout> | null} */ (null);
  let inCharge = false;
  let ranAt = 0; // in case this browser keeps nothing (a private window)
  const schedule = () => {
    let last = ranAt;
    try { last = Math.max(last, Number(localStorage.getItem(LAST)) || 0); } catch { /* none */ }
    timer = setTimeout(async () => {
      timer = null;
      ranAt = Date.now();
      await runHousekeeping(ranAt).catch(() => {});
      if (inCharge && !timer) schedule();
    }, nextRunIn(last, Date.now()));
  };
  effect(() => {
    const s = library.state.value;
    inCharge = s.role === 'leader' && s.open && loaded.value;
    if (!inCharge) { if (timer) { clearTimeout(timer); timer = null; } return; }
    if (!timer) schedule();
  });
}
