// Usage counts (beta, December 2026; relay/src/feedback.js): off unless the person turns on
// Send usage counts (Settings, Privacy, offered only once the relay is set up for them).
// Then, once a day, this device sends one report of the day before: the day, the version,
// phone, tablet or computer, installed or in a browser, the browser's name, and which parts
// of Seymour were opened (the section or screen, never what was in it). No device number, no
// time of day, nothing from the library; the relay keeps only totals. The day so far is kept
// in this browser's storage until it's sent, and is cleared when the switch goes off.
// Loaded a few seconds after the app opens (app/main.jsx), not in the first download.

import { effect } from '@preact/signals';
import { browserWords } from '@core/feedback.js';
import { cleanUsage, USAGE_BROWSERS } from '@core/feedback-check.js';
import { route } from './router.js';
import { pref, loaded } from './prefs.js';

const KEY = 'seymour.usage';

/** This device's day, as YYYY-MM-DD. @param {number} [now] */
export const localDay = (now = Date.now()) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Which part of Seymour a screen is: its section, or the screen's own name, in lowercase words. @param {import('./router.js').Route} r */
export const placeOf = (r) => {
  const name = String((r.screen === 'section' || r.screen === 'item') && r.params.section ? r.params.section : r.screen);
  const words = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  return /^[a-z][a-z-]{0,23}$/.test(words) ? words : null;
};

const formNow = () => (matchMedia('(max-width: 599px)').matches ? 'phone' : matchMedia('(pointer: coarse)').matches && innerWidth <= 1024 ? 'tablet' : 'computer');
const browserNow = () => USAGE_BROWSERS.find((b) => browserWords(navigator.userAgent).startsWith(b)) ?? 'Another browser';
const installedNow = () => Boolean(matchMedia('(display-mode: standalone)').matches || /** @type {any} */ (navigator).standalone);

const read = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } };
const write = (/** @type {any} */ v) => { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* storage refused: nothing kept, nothing sent */ } };

/** Whether the relay takes counts (asked once a page). @type {Promise<boolean> | null} */
let ready = null;
export const usageReady = () => (ready ??= fetch('/api/config', { credentials: 'omit', headers: { accept: 'application/json' } })
  .then((r) => (r.ok ? r.json() : {})).then((/** @type {any} */ c) => Boolean(c?.usage?.ready)).catch(() => { ready = null; return false; }));

/** Sends a finished day's report, if the relay takes them. @param {any} day */
async function send(day) {
  if (!(await usageReady())) return;
  const report = cleanUsage(day);
  if (!report) return;
  await fetch('/api/usage', { method: 'POST', credentials: 'omit', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(report) }).catch(() => {});
}

/**
 * Notes that a part of Seymour was opened today; a day that's over is sent first.
 * @param {string | null} place @param {number} [now]
 */
export function notePlace(place, now = Date.now()) {
  const today = localDay(now);
  let day = read();
  if (day && day.day !== today) { send(day); day = null; }
  day ??= { day: today, version: `${__APP_VERSION__}+${new Date(__BUILT_AT__).toISOString().slice(0, 10).replace(/-/g, '')}`, form: formNow(), installed: installedNow(), browser: browserNow(), places: [] };
  if (place && !day.places.includes(place) && day.places.length < 40) day.places.push(place);
  write(day);
}

export function startUsage() {
  effect(() => {
    const r = route.value;
    if (!loaded.value) return;
    if (pref('privacy.usageCounts') !== true) { write(null); return; }
    notePlace(placeOf(r));
  });
}
