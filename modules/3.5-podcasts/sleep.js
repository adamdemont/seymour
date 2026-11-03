// The sleep timer (3.5.4): pauses the player after the minutes chosen, or stops at the end
// of the episode playing instead of going on to the next. It lives in this tab only: a
// timer started on the phone has nothing to do with the desktop.

import { signal } from '@preact/signals';
import { pause } from '../../core/player.js';

/** @typedef {{ mode: 'off' | 'minutes' | 'end', until: number }} Sleep */

/** @type {import('@preact/signals').Signal<Sleep>} */
export const sleep = signal({ mode: 'off', until: 0 });
/** @type {ReturnType<typeof setTimeout> | null} */ let timer = null;

/** Off, a number of minutes ('15'...), or 'end' (of this episode). */
export function setSleep(/** @type {string} */ choice) {
  if (timer) { clearTimeout(timer); timer = null; }
  if (choice === 'end') { sleep.value = { mode: 'end', until: 0 }; return; }
  const minutes = Number(choice);
  if (!Number.isFinite(minutes) || minutes <= 0) { sleep.value = { mode: 'off', until: 0 }; return; }
  const ms = minutes * 60_000;
  sleep.value = { mode: 'minutes', until: Date.now() + ms };
  timer = setTimeout(() => { timer = null; sleep.value = { mode: 'off', until: 0 }; pause(); }, ms);
}

/** What the timer is set to, as one of the choices. */
export function sleepChoice() {
  const s = sleep.value;
  if (s.mode === 'end') return 'end';
  if (s.mode === 'minutes') return 'running';
  return 'off';
}
