// Follow anything (December 16): Add hands a module what was typed, and the module opens its
// own add form with it filled in. One request at a time; the screen that takes it clears it.
import { signal } from '@preact/signals';

/** @typedef {{ module: string, tab: string | null, values: { [col: string]: any } }} StartAdd */

/** What Add asked a module to start adding, until that module's screen takes it. */
export const startAdd = signal(/** @type {StartAdd | null} */ (null));

/** Takes the request when it's for this module. @param {string} module @returns {StartAdd | null} */
export function takeStart(module) {
  const s = startAdd.peek();
  if (!s || s.module !== module) return null;
  startAdd.value = null;
  return s;
}
