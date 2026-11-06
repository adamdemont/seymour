// Keeping things offline, in the tab in charge (0.3.2 to 0.3.4, 0.3.9; spike 4): the queue
// of copies to save, the download worker that saves them, the sweep that matches files to
// copies, and the recent-reading cache. Any tab asks through the library's requests
// (core/offline.js); only this tab downloads, so two tabs never write one file. Loaded when
// this tab takes charge, and stopped when it hands over: the next tab in charge carries on
// from what's in the files.
//
// A copy is a row in OfflineItems: Queued, then Downloading, then Done, or Paused (the
// connection dropped: tried again when it's back) or Failed (with why, in Error). Kinds:
//   Text    the item's text, with the whole article fetched where the feed sends a summary
//           (1.1.2's extractor); it stays in the library, so it has no file
//   Images  every image in the text and the lead image, in offline/<copy>/ with a list
//   Media   the episode's file, as published, in offline/<copy>.media; resumable
// Two at a time: text and images in one lane, media in the other, so a long episode never
// holds up an article. Data saver keeps images and media waiting off Wi-Fi.

import { library } from './library.js';
import { setting } from './settings.js';
import { imageProxyOn } from './services.js';
import { playerPart } from './modules.js';
import { wantsFullText } from './full-text-wants.js';
import { sanitizer$ } from './clean.js';
import { GB, broadcast, dataSaving, room, space, stopBytes, workerCall, workerStop, endWorker } from './offline.js';
import { effect } from '@preact/signals';

const IMAGES_AT_MOST = 40;
const IMAGE_MAX_BYTES = 20 * 1024 * 1024;
const SAVE_PROGRESS_MS = 15_000;
// Paused copies are tried again after these waits, then every 10 minutes; at once when the connection returns.
const RETRY_MS = [2_000, 10_000, 60_000, 300_000];
const STRENGTH = { Cache: 0, Feed: 1, Rule: 2, You: 3 };

let leading = false;
/** Copies being saved now: copy id → the worker's job id (0 for text). */
const active = new Map();
/** Paused copies: when to try each again, and how many times it's been tried. */
const retryAt = new Map();
const tries = new Map();
/** @type {ReturnType<typeof setTimeout> | null} */ let retryTimer = null;
/** @type {ReturnType<typeof setTimeout> | null} */ let cacheTimer = null;
/** Items whose whole article the cache already tried this session. */
const articlesTried = new Set();
/** @type {(() => void)[]} */ let stops = [];

const write = (/** @type {any[]} */ writes) => library.request('offline', { writes }, { write: true });
const set = (/** @type {number} */ id, /** @type {Record<string, unknown>} */ v, quiet = false) => write([{ o: 'set', ids: [id], v, quiet }]);
const itemOf = (/** @type {string} */ key) => library.query('items.one', { key });
const textOf = (/** @type {any} */ item) => item?.fullContent ?? item?.content ?? item?.summary ?? '';
const bytesOf = (/** @type {string} */ s) => new TextEncoder().encode(s).length;

/* ------------------------------------------------------------------ being in charge */

/** This tab took charge: match files to copies, refresh the cache, carry on with the queue. */
export function lead() {
  if (leading) return;
  leading = true;
  const online = () => { retryAt.clear(); pump(); };
  addEventListener('online', online);
  stops.push(() => removeEventListener('online', online));
  // Data saver lifting, or the setting changing, lets waiting copies go.
  stops.push(effect(() => { void dataSaving.value; if (leading) pump(); }));
  stops.push(effect(() => { void setting('recent_cache_items'); if (leading) cacheSoon(1000); }));
  // New, read and deleted items move the recent-reading cache, a few seconds after the last.
  stops.push(library.onChange((tables) => { if (tables.includes('Items')) cacheSoon(); }));
  sweep().catch((e) => console.error('offline sweep', e)).finally(() => { cache().catch(() => {}); pump(); });
}

/** This tab handed over: its downloads stop where they are, for the next tab to carry on. */
export function stop() {
  leading = false;
  for (const s of stops) s();
  stops = [];
  if (retryTimer) clearTimeout(retryTimer);
  if (cacheTimer) clearTimeout(cacheTimer);
  retryTimer = null; cacheTimer = null;
  endWorker();
  for (const id of active.keys()) broadcastFor(id, null);
  active.clear();
  lanes.light = null; lanes.heavy = null;
}

/** Keys of items being saved, by copy, so progress reaches the right rows. */
const keyOf = new Map();
const broadcastFor = (/** @type {number} */ id, /** @type {{ have: number, total: number } | null} */ p) => { const key = keyOf.get(id); if (key) broadcast(key, p); };

/* ------------------------------------------------------------------ what a request asks */

/**
 * Keeps items offline. Each kind it has gets a copy, queued unless it's already saved; a
 * copy kept for a stronger reason keeps that reason (You over Rule over Feed over the
 * cache). Resolves how many copies are queued and how many wait for Wi-Fi.
 * @param {{ keys: string[], reason?: string, kinds?: string[] }} args
 */
export async function keep({ keys, reason = 'You', kinds }) {
  let queued = 0, waiting = 0;
  for (const key of keys) {
    const item = await itemOf(key);
    if (!item) continue;
    const have = await library.query('offline.forItem', { key });
    /** @type {any[]} */ const writes = [];
    for (const kind of kinds ?? kindsOf(item)) {
      const row = have.find((/** @type {any} */ r) => r.kind === kind && !r.format);
      const mine = row && row.reason !== 'Cache' && !row.trashedAt && /** @type {any} */ (STRENGTH)[row.reason] > /** @type {any} */ (STRENGTH)[reason] ? row.reason : reason;
      // Saved already, and not just the cache's text: kept as it is (back from the Trash if it was there).
      if (row && row.status === 'Done' && !(kind === 'Text' && row.reason === 'Cache')) {
        if (row.reason !== mine || row.trashedAt) writes.push({ o: 'set', ids: [row.id], v: { Reason: mine, TrashedAt: null } });
        continue;
      }
      writes.push({ o: 'put', item: key, kind, v: { Reason: mine, Status: 'Queued', TrashedAt: null, Error: null } });
      queued += 1;
      if (kind !== 'Text' && dataSaving.value) waiting += 1;
    }
    if (writes.length) await write(writes);
  }
  pump();
  return { queued, waiting };
}

/** The kinds an item has to keep: its text always, its images if it has any, its media file. */
function kindsOf(/** @type {any} */ item) {
  const kinds = ['Text'];
  if (imagesIn(item).length) kinds.push('Images');
  if (item.mediaUrl) kinds.push('Media');
  return kinds;
}

/**
 * Deletes copies for good: their downloads stop, their rows go, then their files.
 * @param {{ ids: number[] }} args
 */
export async function purge({ ids }) {
  const rows = await library.query('offline.copies', { ids });
  for (const r of rows) await stopOne(r.id);
  await write([{ o: 'del', ids }]);
  for (const r of rows) if (r.path) await workerCall('remove', { path: r.path }).done;
  const bytes = rows.reduce((/** @type {number} */ n, /** @type {any} */ r) => n + (r.bytes ?? 0), 0);
  if (rows.length) await library.logEvent('offline.removed', { count: rows.length, size: bytes }, {}).catch(() => {});
  checkSpace({ raise: false });
  return { removed: rows.length, bytes };
}

/** Tries copies again (none named: whatever waits); a copy the browser cleared starts over. */
export async function retry(/** @type {{ ids?: number[] }} */ { ids = [] } = {}) {
  if (ids.length) await write([{ o: 'set', ids, v: { Status: 'Queued', Error: null } }]);
  for (const id of ids) { retryAt.delete(id); tries.delete(id); }
  pump();
  return { queued: ids.length };
}

/** Stops the downloads of copies (removed to the Trash): they wait as they are. */
export async function stopCopies(/** @type {{ ids?: number[] }} */ { ids = [] }) {
  for (const id of ids) await stopOne(id);
  return { stopped: ids.length };
}

async function stopOne(/** @type {number} */ id) {
  const job = active.get(id);
  if (job) workerStop(job);
  active.delete(id);
  broadcastFor(id, null);
}

/* ------------------------------------------------------------------ the queue */

/** @type {{ light: Promise<void> | null, heavy: Promise<void> | null }} */
const lanes = { light: null, heavy: null };

/** Starts each lane that's idle; a lane works through what's waiting for it, then stops. */
export function pump() {
  if (!leading) return;
  for (const lane of /** @type {const} */ (['light', 'heavy'])) {
    if (lanes[lane]) continue;
    lanes[lane] = run(lane).catch((e) => console.error('offline queue', e)).finally(() => { lanes[lane] = null; });
  }
}

/** @param {'light' | 'heavy'} lane */
async function run(lane) {
  for (;;) {
    if (!leading || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    const waiting = /** @type {any[]} */ (await library.query('offline.waiting'));
    const now = Date.now();
    const next = waiting.find((r) => (r.kind === 'Media') === (lane === 'heavy') && !active.has(r.id) && r.status !== 'Failed'
      && (retryAt.get(r.id) ?? 0) <= now && !(r.kind !== 'Text' && dataSaving.value));
    // Waiting for Wi-Fi says so on its row, once.
    for (const r of waiting) if (r.kind !== 'Text' && dataSaving.value && r.error !== 'wifi' && r.status !== 'Failed') await set(r.id, { Error: 'wifi' });
    if (!next) {
      const still = new Set(waiting.map((r) => r.id));
      for (const id of [...retryAt.keys()]) if (!still.has(id)) retryAt.delete(id); // removed, or saved since
      scheduleRetry();
      return;
    }
    retryAt.delete(next.id); // tried now: if it pauses again, later() sets the next time
    keyOf.set(next.id, next.key);
    active.set(next.id, 0);
    try {
      if (next.kind === 'Text') await saveText(next);
      else if (next.kind === 'Images') await saveImages(next);
      else if (next.kind === 'Media') await saveMedia(next);
      else await set(next.id, { Status: 'Failed', Error: 'unknown kind' });
    } catch (e) {
      console.error(`saving ${next.name} offline`, e);
      await set(next.id, { Status: 'Paused', Error: String(/** @type {any} */ (e)?.message ?? e).slice(0, 200) }).catch(() => {});
      later(next.id);
    } finally {
      active.delete(next.id);
      broadcastFor(next.id, null);
    }
  }
}

/** A paused copy waits a little longer each time before it's tried again. */
function later(/** @type {number} */ id) {
  const n = (tries.get(id) ?? 0) + 1;
  tries.set(id, n);
  retryAt.set(id, Date.now() + RETRY_MS[Math.min(n - 1, RETRY_MS.length - 1)] * (n > RETRY_MS.length ? 2 : 1));
}

/**
 * Wakes the queue for the next retry still ahead. One whose time has passed but can't run
 * (data saver holds it) waits for what lets it go instead: the connection or the setting.
 */
function scheduleRetry() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  const ahead = [...retryAt.values()].filter((at) => at > Date.now());
  if (!ahead.length || !leading) return;
  retryTimer = setTimeout(() => { retryTimer = null; pump(); }, Math.max(500, Math.min(...ahead) - Date.now()));
}

/* ------------------------------------------------------------------ each kind */

/** The text: the whole article where the feed sends only a summary, then its size. */
async function saveText(/** @type {any} */ row) {
  let item = await itemOf(row.key);
  if (!item) { await set(row.id, { Status: 'Failed', Error: 'gone' }); return; }
  const minWords = Number(setting('full_text_min_words')) || 300;
  if (item.url && !item.fullContent && (item.words ?? 0) < minWords && item.feedFullText !== 'Never') {
    const { fetchFullText } = await import('./full-text.js');
    const words = await fetchFullText({ key: item.key, url: item.url }).catch(() => 0);
    if (words) item = await itemOf(row.key);
  }
  await set(row.id, { Status: 'Done', Bytes: bytesOf(textOf(item)), Error: null, CompletedAt: Date.now() });
  await library.logEvent('offline.kept', { count: 1, size: bytesOf(textOf(item)) }, {}).catch(() => {});
}

/**
 * Every image in an item's text (after the whole article, when there is one) and its lead
 * image, as the addresses the sanitizer gives them, which is how the reader finds them.
 * @returns {string[]}
 */
export function imagesIn(/** @type {any} */ item) {
  /** @type {Set<string>} */ const urls = new Set();
  const html = textOf(item);
  if (html) {
    const clean = sanitizer$().item(html, { base: item.url ?? null, image: (/** @type {string} */ u) => u }).html;
    const doc = new DOMParser().parseFromString(/** @type {any} */ (clean), 'text/html');
    for (const img of doc.querySelectorAll('img[src]')) {
      const src = img.getAttribute('src') ?? '';
      if (/^https?:/i.test(src)) urls.add(src);
    }
  }
  if (item.imageUrl && /^https?:/i.test(item.imageUrl)) urls.add(item.imageUrl);
  return [...urls].slice(0, IMAGES_AT_MOST);
}

/** The images, each in the copy's folder, with the list the reader reads them back by. */
async function saveImages(/** @type {any} */ row) {
  const item = await itemOf(row.key);
  if (!item) { await set(row.id, { Status: 'Failed', Error: 'gone' }); return; }
  const urls = imagesIn(item);
  const dir = `${row.id}/`;
  // With the image proxy on (Connections settings), the images' sites never see this device: they come through the relay, as they would to show.
  const via = imageProxyOn() ? 'relay' : 'auto';
  await set(row.id, { Status: 'Downloading', Path: dir, Error: null });
  /** @type {Record<string, { file: string, type: string, bytes: number }>} */ const images = {};
  let bytes = 0, missed = 0;
  for (let n = 0; n < urls.length; n += 1) {
    if (!leading) return;
    const { done } = workerCall('download', { url: urls[n], path: `${dir}${n}`, fresh: true, max: IMAGE_MAX_BYTES, room: await room({ spare: false }), via, device: library.info?.deviceId ?? '' });
    const r = await done;
    if (r.type === 'done') { images[urls[n]] = { file: String(n), type: r.contentType.split(';')[0], bytes: r.have }; bytes += r.have; }
    else if (r.code === 'no-space') { await noSpace(row, item, IMAGE_MAX_BYTES); return; }
    else missed += 1;
  }
  const list = new Blob([JSON.stringify({ version: 1, images })], { type: 'application/json' });
  const listed = await workerCall('write', { path: `${dir}manifest.json`, blob: list }).done;
  if (listed.type !== 'written') { await set(row.id, { Status: 'Paused', Error: listed.error ?? 'the list of images' }); later(row.id); return; }
  bytes += listed.bytes;
  await set(row.id, { Status: 'Done', Bytes: bytes, Error: missed ? `missed ${missed} of ${urls.length}` : null, CompletedAt: Date.now() });
  await library.logEvent('offline.kept', { count: 1, size: bytes }, {}).catch(() => {});
}

/**
 * The episode's file, through the download worker with progress, resuming from what's in
 * the file already (spike 4). Its address is the one the player would play (the item
 * type's part decides: privacy-enhanced mode skips measurement services), then the final
 * address after the redirects. Sizes come from the file, not the feed.
 */
async function saveMedia(/** @type {any} */ row) {
  const item = await itemOf(row.key);
  if (!item?.mediaUrl) { await set(row.id, { Status: 'Failed', Error: 'no file' }); return; }
  const part = await playerPart(item.type);
  const url = part?.address?.(item.mediaUrl, item) ?? item.mediaUrl;
  const path = `${row.id}.media`;
  await set(row.id, { Status: 'Downloading', Path: path, Error: null, ContentType: item.mediaType ?? null, TotalBytes: row.totalBytes ?? item.mediaBytes ?? null });
  let savedAt = Date.now();
  const job = workerCall('download', {
    url, finalUrl: row.sourceUrl ?? undefined, path, check: { total: row.totalBytes ?? 0, modified: row.checkModified ?? '' },
    fresh: !row.path, room: await room(), via: 'auto', device: library.info?.deviceId ?? '',
  }, (p) => {
    broadcastFor(row.id, { have: p.have, total: p.total || row.totalBytes || 0 });
    if (Date.now() - savedAt > SAVE_PROGRESS_MS) { savedAt = Date.now(); set(row.id, { Bytes: p.have, TotalBytes: p.total || null }, true).catch(() => {}); }
  });
  active.set(row.id, job.id);
  const r = await job.done;
  const facts = { Bytes: r.have ?? 0, TotalBytes: r.total || null, SourceURL: r.finalUrl ?? null, CheckModified: r.check?.modified || null };
  if (r.type === 'done') {
    await set(row.id, { ...facts, Status: 'Done', Error: null, ContentType: (r.contentType || item.mediaType || '').split(';')[0] || null, CompletedAt: Date.now() });
    tries.delete(row.id);
    await library.logClear('download-ok', { about: item.key }).catch(() => {});
    if (r.changed) await library.logProblem('download.file-changed', { item: item.name }, { about: item.key }).catch(() => {});
    await library.logEvent('download.done', { item: item.name, size: r.have }, {}).catch(() => {});
    checkSpace();
    return;
  }
  if (r.type === 'stopped' || !leading) { await set(row.id, { ...facts, Status: 'Paused' }).catch(() => {}); return; }
  if (r.code === 'no-space') { await set(row.id, facts); await noSpace(row, item, r.total ? r.total - r.have : 0); return; }
  if (r.code === 'network' || r.code === 'busy') {
    await set(row.id, { ...facts, Status: 'Paused', Error: r.code === 'busy' ? 'busy' : 'network' });
    later(row.id);
    return;
  }
  const reason = r.code === 'changed' ? 'the file kept changing on its server' : r.code === 'too-large' ? 'the file is too large' : r.error ?? 'it failed';
  await set(row.id, { ...facts, Status: 'Failed', Error: reason.slice(0, 200) });
  await library.logProblem('download.failed', { item: item.name, reason }, { about: item.key, detail: url }).catch(() => {});
}

/** A copy that won't fit (0.3.9): it waits as Failed, saying so, and the Logs say what's needed and free. */
async function noSpace(/** @type {any} */ row, /** @type {any} */ item, /** @type {number} */ needed) {
  const s = await space();
  await set(row.id, { Status: 'Failed', Error: 'no-space' });
  await library.logProblem('download.no-space', { item: item.name, needed, free: s?.free ?? 0 }, { about: item.key }).catch(() => {});
  checkSpace();
}

/**
 * Under 1 GB free, the Logs warn, and say it's an error below the stop level; back above
 * it, it ends (storage.low, docs/logs.md). It's raised only when Seymour has just saved
 * something, so a private window's small allowance isn't a problem until it's used;
 * sweeps and deletions only end it.
 */
async function checkSpace({ raise = true } = {}) {
  const s = await space();
  if (!s) return;
  if (s.free >= GB) await library.logClear('storage-ok', {}).catch(() => {});
  else if (raise) await library.logProblem('storage.low', { free: s.free }, { level: s.free < stopBytes() ? 'Error' : undefined }).catch(() => {});
}

/* ------------------------------------------------------------------ files and copies */

/**
 * Matches the files to the copies (spike 4: the Storage screen adds up Seymour's own
 * files, which are exact). A file with no copy goes (its item was deleted for good here or
 * on another device, or its copy was left out of a snapshot); a copy's size is its files'
 * real size; a saved copy whose file has gone was cleared by the browser, which the Logs
 * say, with Download them again.
 */
export async function sweep() {
  const listed = await workerCall('sizes', {}).done;
  if (listed.type !== 'sizes') return { removed: 0, cleared: 0 };
  const rows = /** @type {any[]} */ (await library.query('offline.files'));
  const live = new Map(rows.map((r) => [String(r.id), r]));
  /** @type {Map<string, number>} */ const sizes = new Map();
  /** @type {Set<string>} */ const orphans = new Set();
  for (const [path, bytes] of Object.entries(/** @type {Record<string, number>} */ (listed.files))) {
    const top = path.split('/')[0];
    const id = /^(\d+)(?:\.|$)/.exec(top)?.[1];
    if (!id || !live.has(id)) { orphans.add(top); continue; }
    sizes.set(id, (sizes.get(id) ?? 0) + bytes);
  }
  for (const top of orphans) await workerCall('remove', { path: top }).done;
  /** @type {any[]} */ const writes = [];
  const cleared = [];
  for (const r of rows) {
    if (r.status !== 'Done' || active.has(r.id)) continue;
    const real = sizes.get(String(r.id)) ?? 0;
    if (!real) cleared.push(r);
    else if (real !== r.bytes) writes.push({ o: 'set', ids: [r.id], v: { Bytes: real } });
  }
  if (cleared.length) writes.push({ o: 'set', ids: cleared.map((r) => r.id), v: { Status: 'Failed', Error: 'cleared', Bytes: 0, SourceURL: null, CheckModified: null } });
  if (writes.length) await write(writes);
  const live2 = cleared.filter((r) => !r.trashedAt);
  if (live2.length) await library.logProblem('storage.items-cleared', { count: live2.length, size: live2.reduce((n, r) => n + (r.bytes ?? 0), 0) }, { detail: live2.map((r) => r.name).slice(0, 20).join('\n') }).catch(() => {});
  // None left to download again (saved again, or removed): the problem has ended.
  else if (!rows.some((r) => r.status === 'Failed' && r.error === 'cleared' && !r.trashedAt)) await library.logClear('storage-redownloaded', {}).catch(() => {});
  checkSpace({ raise: false });
  return { removed: orphans.size, cleared: cleared.length };
}

/* ------------------------------------------------------------------ the recent-reading cache (0.3.4) */

function cacheSoon(ms = 5000) {
  if (cacheTimer) clearTimeout(cacheTimer);
  cacheTimer = setTimeout(() => { cacheTimer = null; cache().catch(() => {}); }, ms);
}

/**
 * The newest unread items' text, as many as the Storage setting says (0 is off). Where an
 * item would get its whole article in the reader (its feed, or the Reading setting), the
 * cache gets it ahead, a few at a time, so it reads the same with no connection.
 */
export async function cache() {
  if (!leading) return null;
  const r = await library.request('offlineCache', { limit: Number(setting('recent_cache_items')) || 0 }, { write: true });
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return r;
  const wanted = (r?.articles ?? []).filter((/** @type {any} */ a) => !articlesTried.has(a.key) && wantsFullText({ feedFullText: a.feedFullText, words: a.words, fullContent: null, url: a.url })).slice(0, 5);
  if (wanted.length) {
    const { fetchFullText } = await import('./full-text.js');
    for (const a of wanted) { articlesTried.add(a.key); if (leading) await fetchFullText({ key: a.key, url: a.url }).catch(() => 0); }
    cacheSoon(1000); // their sizes, and the next few
  }
  return r;
}
