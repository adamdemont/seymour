// Demo mode (Adam, December 20: "sample data in every nook and cranny, so the user can explore
// how things work before they start entering data of their own"; docs/demo.md). While it's on,
// this device opens a separate library, `demo`, filled with made-up rows (app/demo/build.js),
// never the person's own: its own file in the browser's storage, its own lock and channel, its
// own settings, and nothing in it syncs, backs up, fetches or notifies. Leaving it reopens the
// person's library exactly as they left it.
//
// Small on purpose: it's in the first download. Turning it on or off reloads every Seymour tab on
// this device, so no tab is ever left talking to the other library.

import { signal } from '@preact/signals';

const KEY = 'seymour.demo';
const CHANNEL = 'seymour-demo-mode';

const read = () => { try { return globalThis.localStorage?.getItem(KEY) === '1'; } catch { return false; } };

/** Whether this page opened the demo library. Fixed for the page's life: switching reloads. */
export const DEMO = typeof document !== 'undefined' && read();

/** The library file and the lock its tabs share: the demo's are never the person's own. */
export const LIBRARY = DEMO ? { library: 'demo', name: 'seymour-library-v2-demo' } : { library: 'default', name: 'seymour-library-v2' };

/** Every Seymour tab on this device reloads when demo mode changes in any of them. */
// One channel for both: a message never comes back to the channel that sent it, so the tab that
// switched goes where it was sent instead of reloading in the middle of going there.
const channel = typeof BroadcastChannel !== 'undefined' && typeof document !== 'undefined' ? new BroadcastChannel(CHANNEL) : null;
if (channel) channel.onmessage = () => { if (read() !== DEMO) location.reload(); };

/** Turns demo mode on or off on this device, then reloads every tab (this one at `to`). @param {boolean} on @param {string} [to] */
export function setDemo(on, to = '/home') {
  try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { return; }
  try { channel?.postMessage(on); } catch { /* one tab */ }
  location.assign(to);
}

/** How filling the demo library is going, for the banner: null when it's not filling. @type {import('@preact/signals').Signal<{ done: number, total: number } | null>} */
export const demoFilling = signal(null);
