// Language and formats (0.12.2; General settings): the languages Seymour is translated
// into, and how dates, times and numbers are written. With formats following the device,
// they're written as the language is in the device's region; with your own, by the clock,
// first day of the week and date order chosen. Applied to the catalog (core/catalog.js),
// the dates (core/time.js) and the log's messages (db/log-catalog.js) together, and
// again whenever one changes, in every tab.

import { signal, effect } from '@preact/signals';
import { setting } from './settings.js';
import { setFormats, num } from './catalog.js';
import { setNumberFormat } from '../db/log-catalog.js';

/** The languages there's a catalog for: American English only, so far. */
export const LANGUAGES = ['en-US'];

/** Bumped whenever the formats change, so the screens draw their dates and numbers again. */
export const formatsChanged = signal(0);

const FIRST_DAY = /** @type {Record<string, number>} */ ({ monday: 1, saturday: 6, sunday: 7 });

/** The device's own locale: the browser's first language. */
export const deviceLocale = () => (typeof navigator !== 'undefined' ? navigator.languages?.[0] ?? navigator.language ?? null : null);

/**
 * The formats the settings ask for.
 * @param {(key: string) => unknown} get a setting's value
 * @returns {Parameters<typeof setFormats>[0]}
 */
export function formatsFrom(get, device = deviceLocale()) {
  if (get('formats') !== 'own') return { device };
  const clock = get('clock') === 'h23' ? 'h23' : 'h12';
  const order = String(get('date_order'));
  return { device, clock, dateOrder: order === 'dmy' || order === 'ymd' ? order : 'mdy', firstDay: FIRST_DAY[String(get('week_start'))] ?? 7 };
}

export function startLanguage(/** @type {Document} */ doc = document) {
  setNumberFormat((/** @type {number} */ n, /** @type {Intl.NumberFormatOptions | undefined} */ o) => num(n, o));
  let last = '';
  effect(() => {
    const f = formatsFrom(setting);
    const language = String(setting('language') ?? 'en-US');
    const key = JSON.stringify([language, f]);
    if (key === last) return;
    last = key;
    setFormats(f);
    doc.documentElement.lang = language;
    formatsChanged.value = formatsChanged.peek() + 1;
  });
}
