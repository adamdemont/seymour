// Sync, from the page's side (docs/sync.md, "When devices sync"). The library worker does
// the syncing (workers/library-ops.js, sync/syncer.js); the tab in charge asks it to when
// Seymour opens, about 2 seconds after a change, and every 60 seconds while it's open. Any
// tab can choose the folder, ask for a sync, or stop syncing: a request reaches the tab
// in charge like any other.
//
// The folder on this computer is chosen here, in the page, since only a click can choose
// one or allow it again; its handle is kept in this browser (sync/folder.js), where the
// worker finds it.

import { effect } from '@preact/signals';
import { library } from './library.js';
import { t } from './catalog.js';
import { folderSupported, pickFolder, allowFolder, rememberFolder, rememberedFolder, forgetFolder, shownName } from '../sync/folder.js';

const OPENING_WAIT = 1500;
const AFTER_CHANGE = 2000;
const EVERY = 60_000;

export { folderSupported };

/** What this device is called in the folder and on other devices' Logs: "Chrome on Windows". */
export function deviceName() {
  const ua = /** @type {any} */ (navigator).userAgentData;
  /** @type {string[]} */ const brands = (ua?.brands ?? []).map((/** @type {any} */ b) => String(b.brand));
  const text = navigator.userAgent;
  const browser = brands.find((b) => /Edge/.test(b)) ?? brands.find((b) => /Chrome/.test(b))
    ?? (/Edg\//.test(text) ? 'Microsoft Edge' : /Firefox\//.test(text) ? 'Firefox' : /Chrome\//.test(text) ? 'Google Chrome' : /Safari\//.test(text) ? 'Safari' : 'Browser');
  const platform = ua?.platform || (/Windows/.test(text) ? 'Windows' : /Mac OS/.test(text) ? 'macOS' : /Android/.test(text) ? 'Android' : /Linux/.test(text) ? 'Linux' : '');
  return platform ? t('data.sync.deviceName', { browser, platform }) : browser;
}

/** Syncs now. Resolves with what the sync did (sent, received, error). */
export const syncNow = () => library.request('sync', {});

/**
 * Asks the person to choose a folder, keeps it, and connects to the library there (making
 * one if there's none). Null if they closed the picker.
 * @returns {Promise<any>}
 */
export async function chooseFolder() {
  const handle = await pickFolder();
  if (!handle) return null;
  await rememberFolder(library.library, handle);
  const r = await library.request('syncConnect', { provider: t('data.sync.provider', { name: shownName(handle) }), deviceName: deviceName() });
  if (r?.connected) syncNow().catch(() => {});
  return r;
}

/** Asks the browser again for permission to use the folder, then syncs. Needs a click. */
export async function reconnectFolder() {
  const handle = await rememberedFolder(library.library);
  if (!handle || !(await allowFolder(handle))) return false;
  await syncNow();
  return true;
}

/** Stops syncing: this device keeps its library, and the folder keeps its files. */
export async function stopSyncing() {
  await library.request('syncDisconnect', {});
  await forgetFolder(library.library).catch(() => {});
}

let started = false;

/** Starts the schedule in this tab: it syncs only while this tab is in charge. */
export function startSyncing() {
  if (started || !library) return;
  started = true;
  /** @type {ReturnType<typeof setInterval> | null} */ let timer = null;
  /** @type {ReturnType<typeof setTimeout> | null} */ let soon = null;
  let inCharge = false;
  const go = () => { soon = null; syncNow().catch(() => {}); };
  const later = (/** @type {number} */ ms) => { if (soon) clearTimeout(soon); soon = setTimeout(go, ms); };
  // A change made on this device: the tab in charge hears which operation wrote it.
  library.onChange((_tables, op) => { if (inCharge && op === 'change') later(AFTER_CHANGE); });
  effect(() => {
    const s = library.state.value;
    inCharge = s.role === 'leader' && s.open;
    if (inCharge && !timer) {
      later(OPENING_WAIT);
      timer = setInterval(go, EVERY);
    } else if (!inCharge && timer) {
      clearInterval(timer);
      timer = null;
      if (soon) { clearTimeout(soon); soon = null; }
    }
  });
}
