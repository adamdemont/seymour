// Sync and devices (R14; docs/r14-plan.md, prototype round 6): the page's side of the
// engine in sync/ and workers/library-ops.js. Connecting a cloud signs in on the
// provider's own page and comes back to /connect/done (sync/cloud/signin.js); a folder on
// this computer is picked here and remembered for the library worker (sync/folder.js).
// Then the place is looked at (what libraries it holds, locked or not), and the library
// connects: a new one, named, with or without a passphrase, or the one already there.
//
// When it syncs (docs/sync.md, "When devices sync"): as Seymour opens, about 2 seconds
// after a change, every minute while it's open, when the connection comes back and when
// you come back to it; never in Device-only mode. Only the tab in charge of the library
// syncs, one sync at a time (the worker queues them).

import { signal, effect } from '@preact/signals';
import { t } from '@core/catalog.js';
import { library, useQuery } from './library.js';
import { pref, setPref, loaded, DEVICE_DEFAULTS } from './prefs.js';
import { say } from './toast.jsx';
import { online } from './app-shell.js';
import { syncWaits } from './mobile-data.js';
import { KINDS } from '@sync/kinds.js';
import { isOn } from './sections-on.js';

/** The library this browser keeps (core/library-tab.js), whose sign-in and folder are kept under its name. */
export const LIBRARY = 'default';
/** In the order Connect a cloud offers them (decided with round 6). */
export const PLACES = ['google', 'dropbox', 'microsoft', 'folder'];
/** A sign-in or folder chosen, waiting for its library to connect (this tab's session storage). */
const PENDING = 'seymour-sync-pending';
const MINUTE = 60_000;

/** Whether a sync is running now, for the status line. */
export const syncing = signal(false);
/** The Connect a cloud sheet: closed (null), or where it's got to. */
export const connectSheet = signal(/** @type {null | { step: string, provider: string, libraries?: any[] | null, error?: string }} */ (null));

/** A name for this device until you give it one: its browser and system. */
export function deviceNameGuess(ua = navigator.userAgent) {
  const browser = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'A browser';
  const system = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone or iPad' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'a Mac' : /Linux/.test(ua) ? 'Linux' : 'this device';
  return `${browser} on ${system}`;
}

/** The relay's settings: which clouds are set up. */
async function relayConfig() {
  try { const r = await fetch('/api/config', { credentials: 'omit', headers: { accept: 'application/json' } }); return r.ok ? await r.json() : {}; } catch { return {}; }
}

/** The clouds the relay is set up for, and whether this browser can use a folder. */
export async function availablePlaces() {
  const [cfg, folder] = await Promise.all([relayConfig(), import('@sync/folder.js')]);
  return PLACES.filter((p) => (p === 'folder' ? folder.folderSupported() : Boolean(cfg?.[p]?.ready)));
}

/**
 * Starts signing in to a cloud: off to its own sign-in page, back at /connect/done.
 * @param {string} kind @param {'sharing'} [more] a permission beyond syncing's (Dropbox's, for a calendar feed's link)
 */
export async function signInTo(kind, more) {
  const [{ startSignIn }, config] = await Promise.all([import('@sync/cloud/signin.js'), relayConfig()]);
  const url = await startSignIn(kind, { library: LIBRARY, config, more });
  try { sessionStorage.setItem(PENDING, JSON.stringify({ provider: kind, at: Date.now() })); } catch { /* the return still works */ }
  location.assign(url);
}

/**
 * The return from a cloud's sign-in page: the code taken out of the address at once,
 * swapped for tokens, and kept (encrypted) for the library worker. Then Connect a cloud
 * carries on, in Settings, Sync and devices.
 */
export async function finishCloudReturn() {
  const { takeReturn, finishSignIn, saveSignIn } = await import('@sync/cloud/signin.js');
  const search = takeReturn();
  const { kind, signIn } = await finishSignIn(search);
  const account = await import('@sync/cloud/places.js').then((m) => m.accountOf(kind, /** @type {string} */ (signIn.access_token))).catch(() => null);
  await saveSignIn(LIBRARY, { ...signIn, account: account ?? null });
  try { sessionStorage.setItem(PENDING, JSON.stringify({ provider: kind, at: Date.now() })); } catch { /* opened below anyway */ }
  return kind;
}

/** Picks a folder on this computer (Chrome and Edge) and keeps it for the library worker; false if none was picked. */
export async function pickLocalFolder() {
  const { pickFolder, rememberFolder } = await import('@sync/folder.js');
  const handle = await pickFolder();
  if (!handle) return false;
  await rememberFolder(LIBRARY, handle);
  return true;
}

/** A sign-in or folder chosen and not yet connected, from this tab's session storage. */
export function pendingPlace() {
  try {
    const p = JSON.parse(sessionStorage.getItem(PENDING) ?? 'null');
    return p && Date.now() - p.at < 30 * MINUTE ? /** @type {{ provider: string }} */ (p) : null;
  } catch { return null; }
}
export function forgetPending() { try { sessionStorage.removeItem(PENDING); } catch { /* nothing kept */ } }

/** Looks at the place chosen and opens Connect a cloud at the right step: a new library, or the one there. @param {string} provider */
export async function lookAt(provider) {
  connectSheet.value = { step: 'looking', provider };
  const r = await library.syncPeek().catch((e) => ({ libraries: null, error: { code: 'unreachable', detail: String(e) } }));
  if (!r?.libraries) { connectSheet.value = { step: 'problem', provider, error: r?.error?.code ?? 'unreachable' }; return; }
  connectSheet.value = { step: r.libraries.length ? 'join' : 'new', provider, libraries: r.libraries };
}

/**
 * Connects the library: a new one in the place, or the one there (with its passphrase).
 * Returns null when it connected, or the problem's code (wrong-passphrase, locked, ...).
 * @param {{ provider: string, deviceName: string, passphrase?: string, name?: string }} how
 */
export async function connect(how) {
  const r = await library.syncConnect(how).catch((e) => ({ connected: false, error: { code: 'unreachable', detail: String(e) } }));
  if (!r?.connected) return r?.error?.code ?? 'unreachable';
  forgetPending();
  syncNow();
  return null;
}

/**
 * Stops syncing on this device (Disconnect's choices, round 6): keeping everything, or
 * clearing what came from other devices (what was made here and not yet synced stays), or
 * clearing everything Seymour keeps on this device; and, if asked, deleting the library
 * from the cloud first, which stops every other device too. The sign-in is ended where
 * the cloud allows, the folder forgotten. Returns null, or the problem's code.
 * @param {{ keep?: 'keep' | 'synced' | 'all', deleteFolder?: boolean }} [how]
 */
export async function disconnect({ keep = 'keep', deleteFolder = false } = {}) {
  if (deleteFolder) {
    const r = await library.syncDeleteFolder().catch((e) => ({ error: { code: 'unreachable', detail: String(e) } }));
    if (r?.error) return r.error.code ?? 'unreachable';
  }
  await library.syncDisconnect();
  await forgetPlace();
  if (keep === 'synced') await library.clearSynced();
  if (keep === 'all') await clearThisDevice();
  return null;
}

/** Other tabs reload when this one clears the device. */
const CLEARED = 'seymour-cleared';
export function startClearListening() {
  try { new BroadcastChannel(CLEARED).onmessage = () => location.replace('/'); } catch { /* one tab only */ }
}

/**
 * Clears everything Seymour keeps on this device: the library and the files beside it,
 * the device's encrypted store (sign-ins, keys), remembered folders, downloads, the
 * offline copy of the app and what's kept for this tab; then every tab starts afresh.
 */
export async function clearThisDevice() {
  await library.wipe().catch(() => {});
  try { localStorage.clear(); sessionStorage.clear(); } catch { /* nothing kept */ }
  const listed = /** @type {{ name?: string }[]} */ (await indexedDB.databases?.().catch(() => []) ?? []);
  for (const name of new Set([...listed.map((d) => d.name ?? '').filter(Boolean), 'seymour-secrets', 'seymour-folders'])) indexedDB.deleteDatabase(name);
  for (const k of await caches.keys().catch(() => /** @type {string[]} */ ([]))) await caches.delete(k).catch(() => false);
  try {
    const root = /** @type {any} */ (await navigator.storage.getDirectory());
    for await (const [name] of root.entries()) await root.removeEntry(name, { recursive: true }).catch(() => {});
  } catch { /* no private folder here */ }
  for (const r of await navigator.serviceWorker?.getRegistrations?.().catch(() => []) ?? []) await r.unregister().catch(() => false);
  try { new BroadcastChannel(CLEARED).postMessage('reload'); } catch { /* one tab only */ }
  location.replace('/');
}

/** Forgets the cloud's sign-in (ended where the cloud allows) and the folder picked. */
async function forgetPlace() {
  const [{ forgetSignIn }, { forgetFolder }] = await Promise.all([import('@sync/cloud/signin.js'), import('@sync/folder.js')]);
  await Promise.all([forgetSignIn(LIBRARY).catch(() => {}), forgetFolder(LIBRARY).catch(() => {})]);
  forgetPending();
}

/** Removes another device: it stops syncing the next time it opens (docs/sync.md, "Removing a device"). @param {string} id */
export async function removeDevice(id) {
  const r = await library.syncRemoveDevice(id).catch(() => null);
  if (r?.applied) syncNow();
  return Boolean(r?.applied);
}

/**
 * Copy to my other devices: what this device keeps for itself alone (its views, columns,
 * Home, the panel, the theme, the opening screen), sent once through the library; each
 * other device takes it the next time its settings arrive (startDeviceCopy). What's about
 * this device and no other stays: snoozes, recent searches, reminders shown, Device-only
 * mode, the recent-searches switch.
 */
const NOT_COPIED = new Set(['attention.snoozed', 'search.recent', 'tasks.timer', 'podcasts.skipped', 'settings.history', 'events.reminded', 'home.lastLooked', 'home.sharedSeen', 'device.sharedSeen', 'sync.deviceOnly', 'privacy.recentSearches', 'calendar.written', 'share.written']);
export const COPIED = Object.keys(DEVICE_DEFAULTS).filter((k) => !NOT_COPIED.has(k));

/** @param {string} from this device's name */
export async function copyToOtherDevices(from) {
  const at = Date.now();
  await setPref('device.shared', { values: Object.fromEntries(COPIED.map((k) => [k, pref(k)])), from, at });
  await setPref('device.sharedSeen', at);
}

/** Takes a copy another device sent, once: its settings and layouts become this device's. */
export function startDeviceCopy() {
  effect(() => {
    if (!loaded.value) return;
    const shared = /** @type {any} */ (pref('device.shared'));
    if (!shared?.at || shared.at <= Number(pref('device.sharedSeen'))) return;
    queueMicrotask(async () => {
      await setPref('device.sharedSeen', shared.at);
      for (const k of COPIED) if (k in (shared.values ?? {})) await setPref(k, shared.values[k]);
      say(t('frame.sync.copied', { device: String(shared.from || t('frame.sync.anotherDevice')) }));
    });
  });
}

/** Four or more words, or 16 characters: shorter ones are much easier to guess (round 6). @param {string} p */
export const shortPassphrase = (p) => p.trim().split(/\s+/).length < 4 && p.length < 16;

/**
 * The passphrase's actions on the library this device syncs (docs/sync.md, "Encryption"):
 * set one (every file encrypted from the next sync), change it (the same key, wrapped
 * again, so other devices carry on), remove it (with a proof the others check), or unlock
 * here (another device set it). Each syncs at once after, and returns null when it worked
 * or the problem's code (wrong-passphrase, ...).
 * @param {'set' | 'change' | 'remove' | 'unlock'} what @param {string} passphrase the new one (set, change, unlock) @param {string} [current] the current one (change, remove)
 */
export async function passphrase(what, passphrase, current = '') {
  const run = what === 'set' ? library.syncLock(passphrase) : what === 'unlock' ? library.syncUnlock(passphrase) : what === 'remove' ? library.syncRemovePassphrase(current) : library.syncChangePassphrase(current, passphrase);
  const r = await run.catch((e) => ({ applied: false, error: { code: 'unreachable', detail: String(e) } }));
  if (r?.error) return r.error.code ?? 'unreachable';
  syncNow();
  return null;
}

/** When this tab last started a sync, so a tab out of sight syncs less often. */
let lastSyncAt = 0;

/** Syncs now, unless this device is in Device-only mode or offline. */
export async function syncNow() {
  if (pref('sync.deviceOnly') || !online.value || library?.state.value.role !== 'leader') return null;
  lastSyncAt = Date.now();
  syncing.value = true;
  try {
    const r = await library.sync();
    // What follows needs the cloud: with none connected, a sync does nothing, and neither do they
    // (found November 23: an automatic backup was asked for, and refused, after every change).
    if (r && r.connected === false) return r;
    // Events another device added or changed get their dates here, which never sync
    // (app/event-dates.js): without this they stayed off Events until the next start.
    if (r && !r.error && r.tables?.includes('EventDetails')) import('./event-dates.js').then((m) => m.refreshEventDates()).catch(() => {});
    // Calendar feeds that are on are written again when they changed (app/calendar-feeds.js).
    if (r && !r.error && pref('calendar.feeds')) import('./calendar-feeds.js').then((m) => m.keepFeeds()).catch(() => {});
    if (r && !r.error && (pref('share.lists') || Object.keys(pref('share.written') ?? {}).length)) import('./reading-lists.js').then((m) => m.keepLists()).catch(() => {});
    // An automatic backup, when one is due (round 9; app/cloud-backups.js).
    if (r && !r.error && pref('backup.auto') !== false) {
      Promise.all([import('./cloud-backups.js'), library.query('sync.status')])
        .then(([m, st]) => m.backupIfDue(/** @type {any} */ (st)?.folder?.deviceName || deviceNameGuess())).catch(() => {});
    }
    // Files kept in Seymour: their bytes up and down through the cloud folder, a few at a time
    // (workers/library-ops.js cloudFiles), every few minutes, or straight on while some wait.
    if (r && !r.error && (filesLeft || Date.now() - filesAt > 5 * 60_000)) {
      filesAt = Date.now();
      library.cloudFiles().then((f) => { filesLeft = Number(/** @type {any} */ (f)?.left) || 0; if (filesLeft) setTimeout(() => syncNow(), 1000); }, () => { filesLeft = 0; });
    }
    if (r?.restartedBy != null) say(t('frame.sync.restoredElsewhere', { device: r.restartedBy || t('frame.sync.anotherDevice') }));
    if (r?.error?.code === 'removed') { // another device removed this one: Sync and devices says so
      await forgetPlace();
      say(t('frame.sync.removedHere', { device: r.error.detail || t('frame.sync.anotherDevice') }));
    }
    return r;
  } catch { return null; } finally { syncing.value = false; }
}

/** When Files' bytes last went through the cloud, and how many waited then. */
let filesAt = 0;
let filesLeft = 0;

/** An automatic sync: not while on mobile data when Settings says to wait for Wi-Fi (app/mobile-data.js). Sync now always syncs. */
const autoSync = () => (syncWaits(pref('sync.mobileData'), /** @type {any} */ (navigator).connection) ? null : syncNow());

/** Syncs whenever this tab is in charge: at once, after changes, every minute, back online and back in view. */
export function startSyncing() {
  let timer = 0;
  let soon = 0;
  effect(() => {
    if (library?.state.value.role !== 'leader') { clearInterval(timer); timer = 0; return; }
    if (timer) return;
    autoSync();
    // Every minute while Seymour is in view; out of sight, every 10 minutes, so a tab left
    // open all day doesn't ask the cloud 1,440 times (review, November 20). What you change
    // still goes out 2 seconds later, and coming back into view syncs at once.
    timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden' && Date.now() - lastSyncAt < 10 * MINUTE) return;
      autoSync();
    }, MINUTE);
  });
  library?.onChange((_tables, op) => {
    if (op !== 'change') return; // what you changed goes out about 2 seconds later, gathered
    clearTimeout(soon);
    soon = window.setTimeout(autoSync, 2000);
  });
  effect(() => { if (online.value) autoSync(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') autoSync(); });
  // What syncs, as switches (Settings, Sync and devices): the kinds turned off here are kept
  // here, both ways; one turned back on settles, and goes out at once.
  let holding = '';
  effect(() => {
    if (!loaded.value || library?.state.value.role !== 'leader') return;
    // Reproductive health is kept here until you turn it on, from the first time its module is
    // on here (a device keeping a kind makes no snapshots, so it isn't held for everyone, and
    // turning the module off again keeps holding what it made).
    if (isOn('reproductive') && !pref('sync.reproductiveSeen')) setPref('sync.reproductiveSeen', true);
    const off = KINDS.filter((k) => (k === 'reproductive' ? (isOn('reproductive') || pref('sync.reproductiveSeen') === true) && pref('sync.reproductive') !== true : pref(`sync.${k}`) === false));
    const key = off.join();
    if (key === holding) return;
    const released = holding.split(',').filter((k) => k && !off.includes(/** @type {any} */ (k))).length > 0;
    holding = key;
    library.syncHold(off).then(() => { if (released) autoSync(); }).catch((e) => console.warn('What syncs', e));
  });
  // Back on Wi-Fi after waiting for it: what changed goes out then. Only then: the
  // connection also changes on going offline, and a sync tried there would be lost.
  /** @type {any} */ (navigator).connection?.addEventListener?.('change', () => { if (online.value && pref('sync.mobileData') === 'wifi') autoSync(); });
}

/** The engine's sync.status, read: connected or not, and how. */
export function useSync() {
  const s = /** @type {any} */ (useQuery('sync.status').result.value);
  /** @type {any} */ let folder = null;
  /** @type {any} */ let error = null;
  try { folder = s?.folder ? JSON.parse(s.folder) : null; } catch { /* unreadable: as not connected */ }
  try { error = s?.error ? JSON.parse(s.error) : null; } catch { /* none */ }
  /** @type {{ id: string, name: string, version: string, lastSeen: number, removed: boolean, removedBy: string }[]} */ let devices = [];
  try { devices = s?.devices ? JSON.parse(s.devices) : []; } catch { /* none yet */ }
  /** @type {{ by: string, at: number } | null} */ let removedBy = null;
  try { removedBy = s?.removedBy ? JSON.parse(s.removedBy) : null; } catch { /* none */ }
  // searchBuilding: the search indexes are being built again after a snapshot loaded (workers/library-ops.js, buildSearch).
  return { loaded: s != null, connected: Boolean(folder), folder, error, syncedAt: Number(s?.syncedAt) || 0, outbox: Number(s?.outbox) || 0, held: Number(s?.held) || 0, needsPassphrase: Boolean(s?.needsPassphrase), devices, removedBy,
    searchBuilding: s?.searchFrom != null };
}

/** A cloud's or the folder's name. @param {string} p */
export const placeName = (p) => t(`frame.sync.place.${p}`);

