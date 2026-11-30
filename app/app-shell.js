// Seymour opening without a connection (Quality step 1): the service worker (app/sw.js)
// keeps the app's own files on this device. A new version waits, and a notice offers
// Reload, so nothing changes under you while you read or write; another notice says when
// you're offline and what still works. Seymour looks for a new version when it opens,
// when you come back to it, and every hour.

import { signal } from '@preact/signals';
import { scriptURL } from '@core/trusted.js';

const HOUR = 3_600_000;

/** Whether this device has a connection, as the browser knows it. */
export const online = signal(typeof navigator === 'undefined' || navigator.onLine !== false);
/** A new version of Seymour is ready, waiting for Reload. */
export const updateReady = signal(false);
/** How full this device's storage for Seymour is, 0 to 1; null while unknown. */
export const storageFull = signal(/** @type {number | null} */ (null));
/** Past this share, every screen warns before the browser runs out of room, unless Settings, Storage says another (12.10). */
export const STORAGE_WARN = 0.85;
/** The warning's share, as Settings, Storage says. @param {unknown} percent the storage.warnAt setting */
export const warnAt = (percent) => (Number(percent) > 0 && Number(percent) < 100 ? Number(percent) / 100 : STORAGE_WARN);

/** What the browser says Seymour uses of what it allows. */
export async function checkStorage() {
  try {
    const e = await navigator.storage?.estimate?.();
    if (e?.quota) storageFull.value = (e.usage ?? 0) / e.quota;
    return e ?? null;
  } catch { return null; }
}

let keeping = false;
/**
 * Asks the browser to keep Seymour's storage even when the device runs short of space or
 * Seymour goes unused for a while (Safari otherwise clears a site's storage after 7 days
 * without a visit), once the library holds something: the first time a check brings
 * items in. Chrome and Safari decide by themselves; Firefox asks you.
 */
export async function keepStorage() {
  if (keeping) return;
  keeping = true;
  try { if (!(await navigator.storage?.persisted?.())) await navigator.storage?.persist?.(); } catch { /* the browser decides */ }
}

/** @type {ServiceWorker | null} */ let waiting = null;
let asked = false;

/**
 * Starts the worker, and watches the connection and for new versions. On a first visit the
 * worker waits until the library is open: installing it fetches every one of the app's
 * files, which on a slow connection would share the line with the library's own download
 * (speed pass, November 30).
 * @param {Promise<unknown>} [libraryOpen]
 */
export function startAppShell(libraryOpen = Promise.resolve()) {
  checkStorage();
  setInterval(checkStorage, HOUR);
  addEventListener('online', () => { online.value = true; });
  addEventListener('offline', () => { online.value = false; });
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  // Only Reload, chosen here or in another tab, swaps the version this tab runs. The very
  // first worker taking charge of a page it didn't load isn't a new version.
  const had = Boolean(sw.controller);
  sw.addEventListener('controllerchange', () => {
    if (asked) location.reload();
    else if (had) updateReady.value = true;
  });
  const register = () => sw.register(scriptURL('/sw.js')).then((reg) => {
    if (!reg) return; // a test browser that blocks workers answers with nothing
    /** @param {ServiceWorker | null} w */
    const watch = (w) => {
      if (!w) return;
      const ready = () => {
        // A first install has nothing to replace: it just starts keeping the files.
        if (w.state === 'installed' && sw.controller) { waiting = w; updateReady.value = true; }
      };
      w.addEventListener('statechange', ready);
      ready();
    };
    watch(reg.waiting);
    reg.addEventListener('updatefound', () => watch(reg.installing));
    const look = () => { if (navigator.onLine !== false) reg.update().catch(() => {}); };
    setInterval(look, HOUR);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') look(); });
  }).catch((e) => console.warn('The service worker', e));
  if (had) register();
  else libraryOpen.then(register, register);
}

/** Reload into the new version. */
export function reloadNow() {
  asked = true;
  if (waiting) waiting.postMessage('skip-waiting');
  else location.reload();
}
