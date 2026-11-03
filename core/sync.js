// Sync, from the page's side (docs/sync.md, "When devices sync"). The library worker does
// the syncing (workers/library-ops.js, sync/syncer.js); the tab in charge asks it to when
// Seymour opens, about 2 seconds after a change, and every 60 seconds while it's open. Any
// tab can choose where to sync, ask for a sync, or stop syncing: a request reaches the tab
// in charge like any other.
//
// The folder on this computer is chosen here, in the page, since only a click can choose
// one or allow it again; its handle is kept in this browser (sync/folder.js), where the
// worker finds it. Signing in to cloud storage starts here too: the page goes to the
// provider's own sign-in page and comes back to /connect/done, where the sign-in is
// finished and kept in the device's encrypted store (sync/cloud/signin.js), where the
// worker finds it. The providers' own code loads only when it's needed.

import { effect } from '@preact/signals';
import { library } from './library.js';
import { t } from './catalog.js';
import { folderSupported, pickFolder, allowFolder, rememberFolder, rememberedFolder, forgetFolder, shownName } from '../sync/folder.js';
import { KINDS, startSignIn, takeReturn, finishSignIn, saveSignIn, signInFor, forgetSignIn } from '../sync/cloud/signin.js';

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
  await forgetSignIn(library.library).catch(() => {}); // a folder instead of cloud storage
  await rememberFolder(library.library, handle);
  const r = await library.request('syncConnect', { provider: t('data.sync.provider', { name: shownName(handle) }), deviceName: deviceName() });
  if (r?.connected) syncNow().catch(() => {});
  return r;
}

/* ------------------------------------------------------------------ cloud storage */

/** @type {Promise<any> | null} */ let config = null;
/** What the relay says about each provider (/api/config), asked once per page. */
function relayConfig() {
  config ??= fetch('/api/config').then((r) => (r.ok ? r.json() : {})).then((c) => (c && typeof c === 'object' ? c : {}), () => {
    config = null; // asked again next time
    return {};
  });
  return config;
}

/** The cloud storage this device can sync with: what the relay says is ready, in Settings' order. */
export async function cloudChoices() {
  const c = await relayConfig();
  return KINDS.filter((k) => c?.[k]?.ready === true);
}

/** Which cloud storage and account this library is signed in to, or null (a folder, or nothing). */
export const cloudSignIn = () => signInFor(library.library).catch(() => null);

/** Goes to the provider's own sign-in page; it sends the person back to /connect/done. @param {string} kind */
export async function connectCloud(kind) {
  location.assign(await startSignIn(kind, { library: library.library, config: await relayConfig() }));
}

// The return from a provider's sign-in page, taken out of the address bar as Seymour
// starts (app/main.jsx), before anything else runs or the page is drawn.
let signInReturn = '';
/** @type {Promise<any> | null} */ let finishing = null;

/** On /connect/done: the code and state leave the address bar at once. */
export function takeSignInReturn() {
  if (location.pathname === '/connect/done') signInReturn = takeReturn();
}

/**
 * Back from the provider's sign-in page: checks the return, keeps the sign-in (encrypted),
 * connects to the library there (making one if there's none) and syncs. Throws
 * SignInRefused when the return isn't accepted. Once per page, however often it's asked.
 * @returns {Promise<{ kind: string, connected: boolean, library?: string, error?: { code: string, detail: string } }>}
 */
export function finishConnecting() {
  finishing ??= (async () => {
    const { kind, library: name, signIn } = await finishSignIn(signInReturn);
    signInReturn = '';
    const { accountOf } = await import('../sync/cloud/places.js');
    signIn.account = await accountOf(kind, /** @type {string} */ (signIn.access_token)).catch(() => null);
    await saveSignIn(name, signIn);
    await forgetFolder(name).catch(() => {}); // cloud storage instead of a folder
    const r = await library.request('syncConnect', { provider: t(`data.sync.cloud.${kind}`), deviceName: deviceName() });
    if (r?.connected) syncNow().catch(() => {});
    else await forgetSignIn(name).catch(() => {}); // not connected: the sign-in isn't kept
    return { ...r, kind };
  })();
  return finishing;
}

/**
 * Lets Seymour sync again after access ended: signs in to the cloud storage again (the
 * page goes to its sign-in page), or asks the browser again for permission to use the
 * folder, then syncs. Needs a click. False if there's nothing to reconnect.
 */
export async function reconnect() {
  const signedIn = await cloudSignIn();
  if (signedIn) { await connectCloud(signedIn.kind); return true; }
  const handle = await rememberedFolder(library.library);
  if (!handle || !(await allowFolder(handle))) return false;
  await syncNow();
  return true;
}

/**
 * Stops syncing: this device keeps its library, and the folder or the cloud storage keeps
 * its files. A cloud sign-in is ended and deleted from this device.
 */
export async function stopSyncing() {
  await library.request('syncDisconnect', {});
  await forgetFolder(library.library).catch(() => {});
  await forgetSignIn(library.library).catch(() => {});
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
