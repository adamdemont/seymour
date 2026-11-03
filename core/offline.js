// Offline and storage on the page's side (0.3; docs/screens.md, "Storage"): what every tab
// shows and asks for. Which items are kept (the badge, 0.3.5) and each download's progress,
// which the tab in charge sends to every tab as its download worker reports it; keeping and
// removing copies; reading a saved file back (an episode plays from it, an article's images
// show from it); the space left and its level (0.3.8); protected storage (0.3.11); data
// saver (0.3.12); and saving a file to the device's Downloads folder (0.3.14). The
// downloading itself is the tab in charge's (core/offline-manager.js), loaded there when it
// takes charge, so the first download carries none of it.
//
// Files live in the browser's private file storage under offline/, named by their copy's
// number in OfflineItems: offline/57.media for an episode, offline/58/ for an article's
// images with their list (manifest.json), offline/59.docx for a document kept in Seymour.

import { signal, computed, effect } from '@preact/signals';
import { library } from './library.js';
import { setting, setSetting, loaded } from './settings.js';
import { notify } from './notices.js';
import { t } from './catalog.js';
import { ask } from './dialog.js';
import { formatSize } from '../db/log-catalog.js';
import { scriptURL } from './trusted.js';
import workerUrl from '../workers/download.js?worker&url';

export const MB = 1024 ** 2;
export const GB = 1024 ** 3;
const CHANNEL = 'seymour-offline';
// An episode whose feed gives no size: about 128 kbit/s for its length (spike 4).
const BYTES_PER_SECOND = 16_000;

/* ------------------------------------------------------------------ what's kept */

/** @typedef {{ copies: number, done: number, failed: number, bytes: number, error: string | null }} Kept */
/** Every item kept offline (not the recent-reading cache, not the Trash's), by key. */
export const kept = signal(/** @type {Map<string, Kept>} */ (new Map()));
/** Downloads in progress, by item key: bytes so far and the whole file's, when known. */
export const progress = signal(/** @type {Map<string, { have: number, total: number }>} */ (new Map()));

/** @returns {'kept' | 'saving' | 'failed' | null} */
export function offlineState(/** @type {string} */ key) {
  const k = kept.value.get(key);
  if (!k) return null;
  if (k.failed) return 'failed';
  return k.done >= k.copies ? 'kept' : 'saving';
}

/** A download's share done, 0 to 100, or null when nothing is downloading for the item. */
export function percentOf(/** @type {string} */ key) {
  const p = progress.value.get(key);
  if (!p) return null;
  return p.total ? Math.min(100, Math.floor((p.have / p.total) * 100)) : 0;
}

/** Sets an item's progress here and tells every other tab (the tab in charge calls it). */
export function broadcast(/** @type {string} */ key, /** @type {{ have: number, total: number } | null} */ p) {
  setProgress(key, p);
  try { channel?.postMessage({ key, p }); } catch { /* the channel is closed */ }
}

function setProgress(/** @type {string} */ key, /** @type {{ have: number, total: number } | null} */ p) {
  const next = new Map(progress.value);
  if (p) next.set(key, p); else next.delete(key);
  progress.value = next;
}

/* ------------------------------------------------------------------ data saver (0.3.12) */

// The browser says what the connection is through navigator.connection: Chrome and Edge do
// (type on Android, saveData everywhere); Safari and Firefox don't, so there "On mobile
// data" can't tell and does nothing, and Always is the choice (docs/modules/core.md).
const connectionChanged = signal(0);
const connection = () => /** @type {any} */ (typeof navigator !== 'undefined' ? navigator : {}).connection ?? null;

/** Whether the browser says this connection is mobile data, or asks to save data. */
export function onMobileData() {
  void connectionChanged.value;
  const c = connection();
  return c?.type === 'cellular' || c?.saveData === true;
}

/** Data saver applies now: images and media downloads wait, images load smaller, nothing plays on its own. */
export const dataSaving = computed(() => {
  const mode = setting('data_saver');
  return mode === 'always' || (mode === 'mobile' && onMobileData());
});

/* ------------------------------------------------------------------ space (0.3.7 to 0.3.9) */

/**
 * The space the browser lets Seymour have, from its own estimate (spike 4: fine for what's
 * free, wrong for what's used, which the Storage screen adds up from its files instead).
 * @returns {Promise<{ quota: number, usage: number, free: number, persisted: boolean } | null>}
 */
export async function space() {
  try {
    const e = await navigator.storage?.estimate?.();
    if (!e || !e.quota) return null;
    const persisted = !!(await navigator.storage?.persisted?.());
    const usage = e.usage ?? 0;
    return { quota: e.quota, usage, free: Math.max(0, e.quota - usage), persisted };
  } catch { return null; }
}

/** The meter's level for the space free (0.3.8): green from the green level, red under the red one. */
export function levelOf(/** @type {number} */ free) {
  if (free >= (Number(setting('storage_green_gb')) || 5) * GB) return 'ok';
  if (free < (Number(setting('storage_red_gb')) || 1) * GB) return 'danger';
  return 'warn';
}

/** What downloads leave free (the Storage setting). */
export const stopBytes = () => (Number(setting('storage_stop_mb')) || 0) * MB;

/**
 * The bytes a download may use: what's free above the stop level (the level is for media
 * and other big files; an article's images take what's free), or no limit when the
 * browser won't say.
 */
export async function room({ spare = true } = {}) {
  const s = await space();
  return s ? Math.max(0, s.free - (spare ? stopBytes() : 0)) : Number.POSITIVE_INFINITY;
}

/** What an item's media file will take, as best the feed says (the saved file is exact). */
export function mediaNeeds(/** @type {any} */ item) {
  if (!item?.mediaUrl) return 0;
  if (item.mediaBytes > 1e6) return item.mediaBytes;
  return (item.duration ?? 0) * BYTES_PER_SECOND;
}

/** Sizes as the log catalog writes them: "1.2 GB". */
export const size = (/** @type {number} */ bytes) => formatSize(bytes ?? 0);

/* ------------------------------------------------------------------ protected storage (0.3.11) */

export const isIPhone = () => typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
export const installed = () => typeof matchMedia === 'function' && (matchMedia('(display-mode: standalone)').matches || /** @type {any} */ (navigator).standalone === true);

/** Asks the browser to keep Seymour's storage when space runs low. Resolves whether it will. */
export async function protect() {
  let ok = false;
  try { ok = !!(await navigator.storage?.persist?.()); } catch { ok = false; }
  await setSetting('storage_protect_asked', true).catch(() => {});
  if (ok) await library.logClear('storage-protected', {}).catch(() => {});
  else await library.logProblem('storage.not-protected', {}, {}).catch(() => {});
  return ok;
}

/**
 * Before the first thing kept offline: on iPhone, install first (Safari clears a site's
 * storage that isn't on the Home Screen); then ask the browser, once, to keep it.
 * Resolves false if you'd rather not go on.
 */
async function firstKeep() {
  if (setting('storage_protect_asked') === true) return true;
  if (isIPhone() && !installed()) {
    if (!(await ask({ title: t('offline.iphone.title'), text: t('offline.iphone.text'), yes: t('offline.iphone.anyway') }))) return false;
  }
  const already = await Promise.resolve(navigator.storage?.persisted?.()).catch(() => false);
  if (already) { await setSetting('storage_protect_asked', true).catch(() => {}); return true; }
  await protect();
  return true;
}

/* ------------------------------------------------------------------ keeping and removing */

/**
 * Keeps items offline (0.3.2): their text (the whole article where the feed sends a
 * summary), images and media file, until you remove them. The tab in charge downloads
 * them; this asks it, from any tab. Reason: You, Feed (0.3.3) or Rule.
 * @param {string[]} keys
 * @param {{ reason?: 'You' | 'Feed' | 'Rule', kinds?: string[] }} [opts] kinds: only these (Media for an episode kept in Seymour)
 */
export async function keepOffline(keys, { reason = 'You', kinds } = {}) {
  if (!keys.length) return null;
  if (reason === 'You' && !(await firstKeep())) return null;
  const r = await library.request('offline.keep', { keys, reason, kinds }, { write: true });
  if (reason === 'You' && dataSaving.value && r?.waiting) notify(t('offline.waitingWifi'), { kind: 'warn' });
  return r;
}

/** Every copy of these items that's kept (not the cache's, not in the Trash already). */
async function copiesOf(/** @type {string[]} */ keys) {
  const rows = await Promise.all(keys.map((key) => library.query('offline.forItem', { key }).catch(() => [])));
  return rows.flat().filter((/** @type {any} */ r) => r.reason !== 'Cache' && !r.trashedAt);
}

/**
 * Removes just the offline copies (0.3.10): the items keep their text and filing, and the
 * copies go to the Trash, whose files stay until it's emptied, with Undo, and a way to free
 * the space now. Resolves the copies' size.
 * @param {string[]} keys
 */
export async function removeCopies(keys) {
  const rows = await copiesOf(keys);
  return trashCopies(rows.map((r) => r.id), rows.reduce((n, r) => n + (r.bytes ?? 0), 0), keys.length);
}

/**
 * Moves copies to the Trash: their downloads stop, their files stay until it's emptied.
 * The notice says the space they hold, with Undo and Free it now.
 * @param {number[]} ids
 * @param {number} bytes their size, for the notice
 */
export async function trashCopies(ids, bytes, items = 1) {
  if (!ids.length) return 0;
  await library.request('offline', { writes: [{ o: 'set', ids, v: { TrashedAt: Date.now() } }] }, { write: true });
  await library.request('offline.stop', { ids }, { write: true }).catch(() => {});
  notify(t('offline.removed', { n: items, size: size(bytes) }), {
    undo: async () => { await library.request('offline', { writes: [{ o: 'set', ids, v: { TrashedAt: null } }] }, { write: true }); await library.request('offline.retry', {}, { write: true }).catch(() => {}); },
    action: { label: t('offline.freeNow'), run: () => { deleteCopies(ids); } },
  });
  return bytes;
}

/**
 * Keeps a file made on the device in Seymour (0.3.14): a copy of the kind Download, in the
 * format it was made in, listed and sized on the Storage screen.
 * @param {string} key the item's
 * @param {string} format
 * @param {Blob} blob
 * @param {string} ext
 */
export async function keepDownload(key, format, blob, ext) {
  const put = await library.request('offline', { writes: [{ o: 'put', item: key, kind: 'Download', format, v: { Reason: 'You', Status: 'Downloading', ContentType: blob.type.split(';')[0] || null, TrashedAt: null, Error: null } }] }, { write: true });
  const id = put.ids?.[0];
  if (id == null) throw new Error('The item isn\'t in the library.');
  const path = `${id}.${ext}`;
  const r = await workerCall('write', { path, blob }).done;
  if (r.type !== 'written') {
    await library.request('offline', { writes: [{ o: 'set', ids: [id], v: { Status: 'Failed', Error: r.code === 'no-space' ? 'no-space' : String(r.error ?? '').slice(0, 200) } }] }, { write: true });
    throw new Error(r.error ?? 'It couldn\'t be saved.');
  }
  await library.request('offline', { writes: [{ o: 'set', ids: [id], v: { Status: 'Done', Path: path, Bytes: r.bytes, Error: null, CompletedAt: Date.now() } }] }, { write: true });
  return r.bytes;
}

/** Episodes to save to the device once they've downloaded, and whether to keep them after (0.3.14). */
const saveWhenDone = new Map();

/**
 * Saves an episode to the device's Downloads folder once its file is downloaded, then, if
 * it wasn't to be kept in Seymour, deletes the copy. If this tab closes first, the copy
 * stays kept, listed on the Storage screen.
 * @param {string} key
 * @param {{ name: string, keep: boolean }} how
 */
export function saveToDeviceWhenDone(key, how) {
  saveWhenDone.set(key, how);
  checkSaves();
}

let checkingSaves = false;
let checkSavesAgain = false;

/** One at a time, so an episode is never saved twice when changes come close together. */
async function checkSaves() {
  if (checkingSaves) { checkSavesAgain = true; return; }
  checkingSaves = true;
  try {
    for (const [key, how] of [...saveWhenDone]) {
      const rows = await library.query('offline.forItem', { key }).catch(() => []);
      const media = rows.find((/** @type {any} */ r) => r.kind === 'Media' && !r.trashedAt);
      if (!media || media.status === 'Failed') { saveWhenDone.delete(key); if (media) notify(t('download.failed'), { kind: 'warn' }); continue; }
      if (media.status !== 'Done') continue;
      saveWhenDone.delete(key);
      const file = await savedFile(media.path);
      if (file) saveToDevice(file.type ? file : new Blob([file], { type: media.contentType || 'audio/mpeg' }), how.name);
      if (!how.keep) await deleteCopies([media.id], { quiet: true }).catch(() => {});
      notify(t('download.saved'), { kind: 'ok' });
    }
  } finally {
    checkingSaves = false;
    if (checkSavesAgain) { checkSavesAgain = false; checkSaves(); }
  }
}

/**
 * Removes the items too (0.3.10): to the Trash with their copies, with Undo; the notice
 * says the space their copies hold, which emptying the Trash frees.
 * @param {string[]} keys
 * @param {number} bytes
 */
export async function removeItems(keys, bytes) {
  if (!keys.length) return;
  const set = (/** @type {number | null} */ at) => library.change([{ o: 'set', t: 'Items', ks: keys, v: { TrashedAt: at, TrashedWith: null } }]);
  await set(Date.now());
  await library.logEvent('items.deleted', { count: keys.length }, {}).catch(() => {});
  notify(t('offline.itemsRemoved', { n: keys.length, size: size(bytes) }), { undo: async () => { await set(null); await library.logEvent('trash.restored', { count: keys.length }, {}).catch(() => {}); } });
}

/** Puts copies back from the Trash; the notice counts the items they're of. */
export async function restoreCopies(/** @type {number[]} */ ids, items = ids.length) {
  if (!ids.length) return;
  await library.request('offline', { writes: [{ o: 'set', ids, v: { TrashedAt: null } }] }, { write: true });
  await library.request('offline.retry', {}, { write: true }).catch(() => {});
  notify(t('notice.restored', { n: items }), { kind: 'ok' });
}

/**
 * Deletes copies for good, with their files, and says the space freed (0.3.10). The tab in
 * charge does it, so no download is still writing a file as it goes.
 * @param {number[]} ids
 * @returns {Promise<{ removed: number, bytes: number }>}
 */
export async function deleteCopies(ids, { quiet = false } = {}) {
  if (!ids.length) return { removed: 0, bytes: 0 };
  const r = await library.request('offline.purge', { ids }, { write: true });
  if (!quiet) notify(t('offline.freed', { size: size(r.bytes) }), { kind: 'ok' });
  return r;
}

/** Tries copies again that failed or were cleared by the browser. */
export const retryCopies = (/** @type {number[]} */ ids) => library.request('offline.retry', { ids }, { write: true });

/** Matches the files to the copies now (after the Trash empties; the Storage screen opens). */
export const sweepSoon = () => library.request('offline.reconcile', {}, { write: true }).catch(() => null);

/* ------------------------------------------------------------------ the dialogs */

/** The Download dialog's item (0.3.13), with what it opens set to, or null when it's shut. */
export const downloadDialog = signal(/** @type {{ key: string, format?: string, where?: string } | null} */ (null));

/** @typedef {{ needed: number, free: number, title: string, canSave: boolean, resolve: (answer: 'freed' | 'device' | null) => void }} SpaceQuestion */
/** The not-enough-space question (0.3.9) while it's asked. */
export const spaceQuestion = signal(/** @type {SpaceQuestion | null} */ (null));

/**
 * Asks what to do when a download won't fit: free space by removing the largest offline
 * items (deleted for good, with a running total), save to the device instead, or not.
 * @param {Omit<SpaceQuestion, 'resolve'>} q
 * @returns {Promise<'freed' | 'device' | null>}
 */
export function askSpace(q) {
  return new Promise((resolve) => { spaceQuestion.value = { ...q, resolve: (a) => { spaceQuestion.value = null; resolve(a); } }; });
}

/**
 * Keep offline from the reader or a row (0.3.2, 0.3.9): an episode's file is checked against
 * the space first, and one that won't fit asks before anything is queued.
 * @param {any} item items.one, or a list row with its media fields
 */
export async function keepWithRoom(item) {
  const needed = mediaNeeds(item);
  if (needed) {
    const can = await room();
    if (needed > can) {
      const s = await space();
      const answer = await askSpace({ needed, free: s?.free ?? 0, title: item.name, canSave: true });
      if (answer === 'device') { downloadDialog.value = { key: item.key, format: 'published', where: 'device' }; return null; }
      if (answer !== 'freed') return null;
    }
  }
  return keepOffline([item.key]);
}

/* ------------------------------------------------------------------ the download worker */

/** @type {Worker | null} */ let worker = null;
let workerSeq = 0;
/** @type {Map<number, { resolve: (m: any) => void, onProgress?: (m: any) => void }>} */ const calls = new Map();

function downloader() {
  if (worker) return worker;
  worker = new Worker(scriptURL(workerUrl), { type: 'module', name: 'download' });
  worker.onmessage = ({ data }) => {
    const c = calls.get(data.id);
    if (!c) return;
    if (data.type === 'progress') { c.onProgress?.(data); return; }
    calls.delete(data.id);
    c.resolve(data);
  };
  worker.onerror = (e) => { console.error('download worker', e.message); };
  return worker;
}

/**
 * Asks the download worker (workers/download.js) to do one thing; resolves its answer.
 * @param {string} cmd
 * @param {Record<string, unknown>} args
 * @param {(m: any) => void} [onProgress]
 * @returns {{ id: number, done: Promise<any> }}
 */
export function workerCall(cmd, args, onProgress) {
  const id = (workerSeq += 1);
  const done = new Promise((resolve) => {
    calls.set(id, { resolve, onProgress });
    downloader().postMessage({ ...args, cmd, id });
  });
  return { id, done };
}

/** Stops a download the worker is running. */
export const workerStop = (/** @type {number} */ id) => worker?.postMessage({ cmd: 'stop', id });

/** Ends the worker and everything it was doing (this tab is no longer in charge). */
export function endWorker() {
  worker?.terminate();
  worker = null;
  for (const [, c] of calls) c.resolve({ type: 'failed', code: 'network', error: 'This tab is no longer in charge.' });
  calls.clear();
}

/* ------------------------------------------------------------------ the files */

/** A saved file, by its path under offline/, or null if it isn't there. */
export async function savedFile(/** @type {string} */ path) {
  try {
    let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('offline');
    const parts = path.split('/').filter(Boolean);
    const name = /** @type {string} */ (parts.pop());
    for (const p of parts) dir = await dir.getDirectoryHandle(p);
    return await (await dir.getFileHandle(name)).getFile();
  } catch { return null; }
}

/** An item's copy of a kind that's saved and usable here, from offline.forItem's rows. */
export const savedCopy = (/** @type {any[]} */ rows, /** @type {string} */ kind) => rows.find((r) => r.kind === kind && r.status === 'Done' && r.path && !r.trashedAt) ?? null;

/** An episode's saved file as an address the player can play (blob:, which media-src allows), or null. */
export async function savedMedia(/** @type {string} */ key) {
  const rows = await library.query('offline.forItem', { key }).catch(() => []);
  const row = savedCopy(rows, 'Media');
  if (!row) return null;
  const file = await savedFile(row.path);
  if (!file || !file.size) return null;
  return URL.createObjectURL(file.type ? file : new Blob([file], { type: row.contentType || 'audio/mpeg' }));
}

/** Whether an item's media file is saved here (for data saver: a saved episode uses no data). */
export async function hasSavedMedia(/** @type {string} */ key) {
  const rows = await library.query('offline.forItem', { key }).catch(() => []);
  return !!savedCopy(rows, 'Media');
}

/**
 * An item's saved images as addresses to show them from (blob:), by the address each had
 * in the text, from its copy's list. The caller revokes them.
 * @param {any[]} rows offline.forItem
 * @returns {Promise<Map<string, string>>}
 */
export async function savedImages(rows) {
  const row = savedCopy(rows, 'Images');
  /** @type {Map<string, string>} */ const out = new Map();
  if (!row) return out;
  try {
    const list = JSON.parse(await /** @type {File} */ (await savedFile(`${row.path}manifest.json`)).text());
    for (const [url, m] of Object.entries(list.images ?? {})) {
      const file = await savedFile(`${row.path}${/** @type {any} */ (m).file}`);
      if (file?.size) out.set(url, URL.createObjectURL(file.type ? file : new Blob([file], { type: /** @type {any} */ (m).type || 'image/*' })));
    }
  } catch { /* no list: the images show from their sites */ }
  return out;
}

/**
 * Saves a file to the device's Downloads folder (0.3.14): the browser's own download, so
 * nothing is kept in Seymour.
 * @param {Blob} blob
 * @param {string} name
 */
export function saveToDevice(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/* ------------------------------------------------------------------ starting up */

/** @type {BroadcastChannel | null} */ let channel = null;
let started = false;
/** @type {Promise<typeof import('./offline-manager.js')> | null} */ let managerLoading = null;
const manager = () => (managerLoading ??= import('./offline-manager.js'));

/**
 * Wires offline into this tab: the badge's list, every tab's progress, the requests the tab
 * in charge answers (any tab can ask), and the manager, loaded when this tab takes charge.
 */
export function startOffline() {
  if (started || !library) return;
  started = true;
  channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null;
  if (channel) channel.onmessage = ({ data }) => { if (data?.key) setProgress(data.key, data.p ?? null); };
  library.handle('offline.keep', async (a) => (await manager()).keep(a));
  library.handle('offline.purge', async (a) => (await manager()).purge(a));
  library.handle('offline.retry', async (a) => (await manager()).retry(a));
  library.handle('offline.stop', async (a) => (await manager()).stopCopies(a));
  library.handle('offline.reconcile', async () => (await manager()).sweep());
  // What's kept, for the badge everywhere: read again whenever copies or items change.
  let reading = false;
  let again = false;
  const read = async () => {
    if (reading) { again = true; return; }
    reading = true;
    try {
      const rows = await library.query('offline.states');
      kept.value = new Map(rows.map((/** @type {any} */ r) => [r.key, r]));
    } catch { /* not open yet; the next change reads it */ }
    reading = false;
    if (again) { again = false; read(); }
  };
  library.onChange((tables) => {
    if (tables.includes('OfflineItems') || tables.includes('Items')) read();
    if (tables.includes('OfflineItems') && saveWhenDone.size) checkSaves();
  });
  effect(() => { if (library.state.value.open) read(); });
  // The browser's word on the connection, for data saver.
  connection()?.addEventListener?.('change', () => { connectionChanged.value += 1; });
  // The tab in charge downloads; a tab that stops being in charge stops.
  let leading = false;
  effect(() => {
    const s = library.state.value;
    const lead = s.role === 'leader' && s.open && loaded.value;
    if (lead === leading) return;
    leading = lead;
    if (lead) manager().then((m) => { if (leading) m.lead(); });
    else if (managerLoading) manager().then((m) => m.stop());
  });
}
