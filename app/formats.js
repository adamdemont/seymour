// How dates and times are written (12.2; Settings, General): as in the United States (the
// default, with the catalog's language), or as this device's region writes them, with a
// 12- or 24-hour clock and a date order if chosen, and the week starting as Tasks' setting says. core/catalog.js does the writing; a
// change shows on the screens at once (formatsShown, the frame's key for the screen).

import { signal } from '@preact/signals';
import { setFormats } from '@core/catalog.js';
import { pref } from './prefs.js';

/** Changes each time the formats do, so the screen showing is drawn again with them. */
export const formatsShown = signal(0);

let last = '';
/** Applies General's choices; run in an effect, so it follows them. */
export function applyFormats() {
  const region = pref('general.formats') === 'device';
  const clock = /** @type {any} */ (['h12', 'h23'].includes(String(pref('general.clock'))) ? pref('general.clock') : null);
  const dateOrder = /** @type {any} */ (['mdy', 'dmy', 'ymd'].includes(String(pref('general.dateOrder'))) ? pref('general.dateOrder') : null);
  // The week starts as Tasks' setting says, in Events' calendar too: 0 Sunday, 1 Monday, 6 Saturday.
  const week = Number(pref('tasks.weekStart')) || 0;
  const firstDay = week === 0 ? 7 : week;
  const key = [region, clock, dateOrder, firstDay].join('|');
  if (key === last) return;
  const first = !last;
  last = key;
  setFormats({ device: region && typeof navigator !== 'undefined' ? navigator.language : null, clock, dateOrder, firstDay });
  if (!first) formatsShown.value += 1;
}
