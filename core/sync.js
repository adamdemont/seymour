// Sync, from the page's side (docs/sync.md, "When devices sync"). The library worker does
// the syncing (workers/library-ops.js, sync/syncer.js); the tab in charge asks it to when
// Seymour opens, about 2 seconds after a change, when the connection returns, and every 60
// seconds while it's open (Settings → Sync and data: 30 seconds to 5 minutes). Any tab can
// choose where to sync, ask for a sync, set or change the passphrase, or stop syncing: a
// request reaches the tab in charge like any other.
//
// The folder on this computer is chosen here, in the page, since only a click can choose
// one or allow it again; its handle is kept in this browser (sync/folder.js), where the
// worker finds it. Signing in to cloud storage starts here too: the page goes to the
// provider's own sign-in page and comes back to /connect/done, where the sign-in is
// finished and kept in the device's encrypted store (sync/cloud/signin.js), where the
// worker finds it. The providers' own code loads only when it's needed. A passphrase goes
// to the library worker, which unlocks the library's key and keeps the key, never the
// passphrase, in the device's encrypted store.

import { effect } from '@preact/signals';
import { library } from './library.js';
import { t } from './catalog.js';
import { setting } from './settings.js';
import { folderSupported, pickFolder, allowFolder, rememberFolder, rememberedFolder, forgetFolder, shownName } from '../sync/folder.js';
import { KINDS, startSignIn, takeReturn, finishSignIn, saveSignIn, signInFor, forgetSignIn } from '../sync/cloud/signin.js';

const OPENING_WAIT = 1500;
const AFTER_CHANGE = 2000;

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
 * one if there's none, locked if a passphrase is given; a locked one needs it). Null if
 * they closed the picker.
 * @param {string} [passphrase]
 * @returns {Promise<any>}
 */
export async function chooseFolder(passphrase = '') {
  const handle = await pickFolder();
  if (!handle) return null;
  await forgetSignIn(library.library).catch(() => {}); // a folder instead of cloud storage
  await rememberFolder(library.library, handle);
  return connectFolder(passphrase, shownName(handle));
}

/**
 * Connects to the library in the folder or cloud storage already chosen: again with its
 * passphrase, when the first try found it locked.
 * @param {string} passphrase @param {string} [name] how the folder is shown
 */
export async function connectFolder(passphrase, name = '') {
  const signedIn = name ? null : await cloudSignIn();
  const handle = name || signedIn ? null : await rememberedFolder(library.library);
  const provider = signedIn ? t(`data.sync.cloud.${signedIn.kind}`) : t('data.sync.provider', { name: name || shownName(handle) });
  const r = await library.request('syncConnect', { provider, deviceName: deviceName(), passphrase });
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
    // Not connected: the sign-in isn't kept, unless the library there only needs its
    // passphrase (Settings → Sync and data asks for it, then connects again).
    else if (r?.error?.code !== 'locked') await forgetSignIn(name).catch(() => {});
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
  // The sign-in and the folder go first, so the Sync settings never show this device as
  // stopped while either is still kept.
  await forgetSignIn(library.library).catch(() => {});
  await forgetFolder(library.library).catch(() => {});
  await library.request('syncDisconnect', {});
}

/** Locks the library this device syncs with a passphrase. @param {string} passphrase */
export async function lockLibrary(passphrase) {
  const r = await library.request('syncLock', { passphrase });
  if (r?.applied) syncNow().catch(() => {});
  return r;
}

/** Unlocks the library on this device, when another device locked it. @param {string} passphrase */
export async function unlockLibrary(passphrase) {
  const r = await library.request('syncUnlock', { passphrase });
  if (r?.applied) syncNow().catch(() => {});
  return r;
}

/** @param {string} current @param {string} next */
export const changePassphrase = (current, next) => library.request('syncChangePassphrase', { current, next });

let started = false;

/** Starts the schedule in this tab: it syncs only while this tab is in charge. */
export function startSyncing() {
  if (started || !library) return;
  started = true;
  /** @type {ReturnType<typeof setInterval> | null} */ let timer = null;
  /** @type {ReturnType<typeof setTimeout> | null} */ let soon = null;
  let inCharge = false;
  let every = 0;
  const go = () => { soon = null; syncNow().catch(() => {}); };
  const later = (/** @type {number} */ ms) => { if (soon) clearTimeout(soon); soon = setTimeout(go, ms); };
  // A change made on this device: the tab in charge hears which operation wrote it.
  library.onChange((_tables, op) => { if (inCharge && op === 'change') later(AFTER_CHANGE); });
  // Back online: changes made offline go out, and others' come in.
  addEventListener('online', () => { if (inCharge) later(OPENING_WAIT); });
  effect(() => {
    const s = library.state.value;
    const seconds = Math.min(300, Math.max(30, Number(setting('sync_interval_seconds')) || 60));
    const wasInCharge = inCharge;
    inCharge = s.role === 'leader' && s.open;
    if (inCharge && (!timer || every !== seconds)) {
      if (timer) clearInterval(timer);
      if (!wasInCharge) later(OPENING_WAIT);
      timer = setInterval(go, seconds * 1000);
      every = seconds;
    } else if (!inCharge && timer) {
      clearInterval(timer);
      timer = null;
      if (soon) { clearTimeout(soon); soon = null; }
    }
  });
}
