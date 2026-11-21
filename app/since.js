// New since you were last here (round 9, item 4): what arrived in a content section since
// you last left it, on any of your devices. Leaving a section (going elsewhere, or putting
// Seymour out of sight) notes the time, and the device, in a setting that syncs
// ('seen.<section>'). Coming back, that time is held for the visit, so what arrived after
// it stays marked while you look around: the section says how many, each new row has a
// mark, and a newest-first list draws a line under them (app/Since.jsx).

import { signal, effect, untracked } from '@preact/signals';
import { route } from './router.js';
import { pref, setPref, loaded } from './prefs.js';
import { library } from './library.js';
import { deviceNameGuess } from './sync.js';

export const SINCE_SECTIONS = ['articles', 'events', 'forums', 'social', 'podcasts', 'videos'];

/** @typedef {{ at: number, device?: string }} Seen */

/** For each section you're in or were in this visit: when you'd last left it before. */
export const visitSince = signal(/** @type {Record<string, Seen | null>} */ ({}));

/** This device's name, as sync knows it (or a guess), so a time from another device can say so. */
export let deviceName = typeof navigator !== 'undefined' ? deviceNameGuess() : '';

/** The content section an address is in (a list, an item, a source), if any. @param {string} path */
export const sectionOf = (path) => {
  const first = path.split('/')[1] ?? '';
  return SINCE_SECTIONS.includes(first) ? first : null;
};

/** Whether something that arrived at this time is new on this visit. @param {string} section @param {number | null | undefined} arrivedAt */
export function isNew(section, arrivedAt) {
  const since = visitSince.value[section];
  return Boolean(since && arrivedAt && arrivedAt > since.at);
}

/** ' is-new' for a row's class, or nothing. @param {string} section @param {number | null | undefined} arrivedAt */
export const newClass = (section, arrivedAt) => (isNew(section, arrivedAt) ? ' is-new' : '');

/**
 * Where a newest-first list draws its line: before the first row that isn't new, when every
 * row above it is. -1 for none (nothing new, or everything new).
 * @param {string} section @param {any[]} rows @param {(row: any) => number | null | undefined} arrived
 */
export function lineAt(section, rows, arrived) {
  let i = 0;
  while (i < rows.length && isNew(section, arrived(rows[i]))) i += 1;
  return i > 0 && i < rows.length ? i : -1;
}

let current = /** @type {string | null} */ (null);
const leave = (/** @type {string} */ section, at = Date.now()) => { setPref(`seen.${section}`, { at, device: deviceName }); };

// A page closing or reloading can't wait for the library to note the time, so it's kept
// in this browser's storage at once and noted when Seymour next opens.
const PENDING = 'seymour.sinceLeft';
function keepForLater() {
  if (!current) return;
  try { localStorage.setItem(PENDING, JSON.stringify({ section: current, at: Date.now() })); } catch { /* storage off: the time is lost, nothing else */ }
}
function notePending() {
  try {
    const raw = localStorage.getItem(PENDING);
    if (!raw) return;
    localStorage.removeItem(PENDING);
    const p = JSON.parse(raw);
    const had = pref(`seen.${p.section}`);
    if (SINCE_SECTIONS.includes(p.section) && Number(p.at) > (had?.at ?? 0)) leave(p.section, Number(p.at));
  } catch { /* nothing kept */ }
}
const enter = (/** @type {string} */ section) => { visitSince.value = { ...visitSince.value, [section]: pref(`seen.${section}`) ?? null }; };

/** Starts noting visits: leaving a section, or Seymour going out of sight, ends a visit; coming back starts one. */
export function startSince() {
  library?.query('sync.status').then((/** @type {any} */ s) => { if (s?.folder?.deviceName) deviceName = s.folder.deviceName; }).catch(() => {});
  let first = true;
  effect(() => {
    if (!loaded.value) return; // the synced times are read first
    if (first) { first = false; untracked(notePending); }
    const now = sectionOf(route.value.path);
    if (now === current) return;
    untracked(() => {
      if (current) leave(current);
      current = now;
      if (now) enter(now);
    });
  });
  addEventListener('pagehide', keepForLater);
  document.addEventListener('visibilitychange', () => {
    if (!current || !loaded.value) return;
    if (document.visibilityState === 'hidden') leave(current);
    else enter(current);
  });
}
