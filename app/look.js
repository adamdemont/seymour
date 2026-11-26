// Look again (3.5.3; docs/modules/saved.md): a few of your older notes and highlights, one
// at a time, a different few each day, ending with "That's all for today". Nothing is
// counted or kept about it: no streak, no missed days, no reminders. Its sheet loads the
// first time it's opened (app/LookAgain.jsx); this is its switch and its day.

import { signal } from '@preact/signals';

export const lookOpen = signal(false);
/** How many it shows, unless Settings says otherwise (notes.lookAgain). */
export const LOOK_COUNT = 5;

const DAY = 86_400_000;

/**
 * Today on this device's calendar, as Look again asks for it: seed, the day's number (the
 * shuffle), and before, when today started here (moments from today wait until tomorrow).
 * @param {number} [now]
 */
export function lookDay(now = Date.now()) {
  const d = new Date(now);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return { seed: Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY), before: start };
}
