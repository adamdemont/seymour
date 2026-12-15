// What a favorite keeps on this device (R9 step 5; modules/saved.md 0.3.1, 3.6): an
// article its whole text, an episode its audio, as Settings, Sections, Saved says. Each
// copy is an OfflineCopies row (this device's, never synced); an episode's audio is in the
// browser's cache, and played from there. Unfavorited, or Done for 30 days (Settings,
// Storage says another), or past the newest N of its section if Storage says so, a copy is
// let go. Nearly full, new audio and pictures wait, unless Storage says not to.
// Threads keep the posts you read and posts their row, as they always do; a video keeps its
// page, since the platforms don't allow saving the file. An article's pictures and a
// favorited post's are kept too (Quality step 1), and the service worker (app/sw.js) shows
// them from here when there's no connection.

import { effect } from '@preact/signals';
import { library } from './library.js';
import { onMobileData } from './mobile-data.js';
import { pref, loaded } from './prefs.js';
import { checkStorage, warnAt } from './app-shell.js';
import { picturesIn, pictureAliases } from '@core/pictures.js';

const CACHE = 'seymour-offline';
const DAY = 86_400_000;
const HOUR = 3_600_000;

/** Favorites' pictures, by their own address, where the service worker looks for them. */
const PICTURES = 'seymour-pictures';
/** How pictures are kept; a change keeps them all again. */
const PICTURES_WAY = '2';
/** The biggest picture kept. */
const MAX_PICTURE = 8 * 1024 * 1024;

/** Every kept picture's other names (its other sizes), for the service worker. */
const ALIASES = '/offline/picture-aliases';

/** Where the list of a favorite's kept pictures is. @param {string} key */
const picturesPath = (key) => `/offline/pictures/${encodeURIComponent(key)}`;

/** Where an episode's audio is kept in the cache. @param {string} key */
export const audioPath = (key) => `/offline/audio/${encodeURIComponent(key)}`;

/** The audio, fetched from its host, else through Seymour's relay when the host won't let the browser read it. @param {string} url */
async function fetchAudio(url) {
  try {
    const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (r.ok) return r;
  } catch { /* the host doesn't allow it here: the relay next */ }
  const r = await fetch(`/api/fetch?url=${encodeURIComponent(url)}`);
  if (!r.ok) throw new Error(`The relay answered ${r.status}`);
  return r;
}

/** One favorite's copy. @param {any} x */
async function keep(x) {
  const kind = x.section === 'podcasts' ? 'Audio' : 'Text';
  const [id] = /** @type {{ ids: (number | null)[] }} */ (await library.offline([{ o: 'put', item: x.key, kind, v: { Reason: 'Favorite', Status: 'Downloading', SourceURL: x.audioUrl ?? x.url ?? null } }])).ids;
  if (id == null) return;
  try {
    if (kind === 'Text') {
      // The site wouldn't give its whole text: tried again in an hour.
      const { fetchFullText } = await import('./full-text.js');
      if (!x.whole && x.url && !(await fetchFullText({ key: x.key, url: x.url }))) throw new Error('The site didn’t send its whole text');
      const bytes = Number(await library.query('offline.textBytes', { key: x.key }).catch(() => x.textBytes)) || 0;
      await library.offline([{ o: 'set', ids: [id], v: { Status: 'Done', Bytes: bytes, CompletedAt: Date.now(), Error: null } }]);
      return;
    }
    const r = await fetchAudio(x.audioUrl);
    const blob = await r.blob();
    const type = blob.type || x.audioType || 'audio/mpeg';
    const cache = await caches.open(CACHE);
    await cache.put(audioPath(x.key), new Response(blob, { headers: { 'Content-Type': type, 'Content-Length': String(blob.size) } }));
    await library.offline([{ o: 'set', ids: [id], v: { Status: 'Done', Path: audioPath(x.key), ContentType: type, Bytes: blob.size, TotalBytes: blob.size, CompletedAt: Date.now(), Error: null } }]);
  } catch (e) {
    await library.offline([{ o: 'set', ids: [id], v: { Status: 'Failed', Error: String(/** @type {any} */ (e)?.message ?? e).slice(0, 300) } }]).catch(() => {});
  }
}

/** One picture, from its site, else through the relay when the site won't let a page read it. @param {string} url */
async function fetchPicture(url) {
  for (const ask of [() => fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' }), () => fetch(`/api/fetch?url=${encodeURIComponent(url)}`)]) {
    try {
      const r = await ask();
      const type = r.headers.get('content-type') ?? '';
      if (!r.ok || !type.startsWith('image/')) continue;
      const blob = await r.blob();
      if (blob.size && blob.size <= MAX_PICTURE) return { blob, type };
    } catch { /* the next way */ }
  }
  return null;
}

/** A favorite's pictures, kept beside its text. @param {any} x */
async function keepPictures(x) {
  const [id] = /** @type {{ ids: (number | null)[] }} */ (await library.offline([{ o: 'put', item: x.key, kind: 'Images', v: { Reason: 'Favorite', Status: 'Downloading' } }])).ids;
  if (id == null) return;
  const cache = await caches.open(PICTURES);
  /** @type {string[]} */ const kept = [];
  let bytes = 0;
  for (const url of picturesIn(x)) {
    const got = await fetchPicture(url);
    if (!got) continue;
    await cache.put(new Request(url), new Response(got.blob, { headers: { 'Content-Type': got.type, 'Content-Length': String(got.blob.size) } }));
    kept.push(url);
    bytes += got.blob.size;
  }
  const aliases = pictureAliases(x.html, kept);
  await cache.put(picturesPath(x.key), new Response(JSON.stringify({ urls: kept, aliases: Object.keys(aliases) }), { headers: { 'Content-Type': 'application/json' } }));
  if (Object.keys(aliases).length) await updateAliases(cache, (all) => Object.assign(all, aliases));
  await library.offline([{ o: 'set', ids: [id], v: { Status: 'Done', Path: picturesPath(x.key), Bytes: bytes, TotalBytes: bytes, CompletedAt: Date.now(), Error: null } }]);
}

/** Changes the index of pictures' other names. @param {Cache} cache @param {(all: Record<string, string>) => void} change */
async function updateAliases(cache, change) {
  const all = /** @type {Record<string, string>} */ (await cache.match(ALIASES).then((r) => r?.json()).catch(() => null) ?? {});
  change(all);
  await cache.put(ALIASES, new Response(JSON.stringify(all), { headers: { 'Content-Type': 'application/json' } }));
}

/** Lets a favorite's pictures go. @param {string} path */
async function freePictures(path) {
  const cache = await caches.open(PICTURES);
  const list = await cache.match(path).then((r) => r?.json()).catch(() => null);
  const urls = Array.isArray(list) ? list : Array.isArray(list?.urls) ? list.urls : [];
  for (const url of urls) await cache.delete(url);
  if (Array.isArray(list?.aliases) && list.aliases.length) await updateAliases(cache, (all) => { for (const a of list.aliases) delete all[a]; });
  await cache.delete(path);
}

/** This device's note of something, read or (with a value) written; storage can be refused. @param {string} k @param {string} [v] */
function stored(k, v) {
  try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* asked again next time */ }
  return null;
}

/** Past Settings, Storage's warning, and downloads should wait then. */
async function nearlyFull() {
  if (pref('storage.pauseWhenFull') === false) return false;
  const e = await checkStorage();
  return Boolean(e?.quota) && (e?.usage ?? 0) / Number(e?.quota) >= warnAt(pref('storage.warnAt'));
}

let running = false;
/** Keeps what favorites should have, and lets go of what they no longer need. */
export async function keepFavorites(now = Date.now()) {
  if (running || typeof caches === 'undefined') return;
  running = true;
  try {
    const articles = Boolean(pref('saved.keepArticles'));
    const episodes = Boolean(pref('saved.keepEpisodes'));
    // A finished favorite's downloads go after Storage's days (0: never); only the newest few of a section when it says so.
    const days = Number(pref('storage.cleanDone') ?? 30);
    const doneBefore = days > 0 ? now - days * DAY : 0;
    const keepNewest = Math.max(0, Number(pref('storage.keepNewest')) || 0);
    const free = /** @type {any[]} */ (await library.query('offline.toFree', { doneBefore, articles, episodes, keep: keepNewest }));
    if (free.length) {
      const cache = await caches.open(CACHE);
      for (const c of free) if (c.path) await (c.kind === 'Images' ? freePictures(c.path) : cache.delete(c.path));
      await library.offline([{ o: 'del', ids: free.map((c) => c.id) }]);
    }
    const wanted = /** @type {any[]} */ (await library.query('offline.wanted', { doneBefore, retryAfter: now - HOUR, articles, episodes, since: now - 30 * DAY, keep: keepNewest }));
    // An episode's audio waits for Wi-Fi when Settings, Playback says so and the browser says mobile data,
    // and audio and pictures wait while the device is nearly full, unless Settings, Storage says not to.
    const full = await nearlyFull();
    const wait = (Boolean(pref('playback.wifiDownloads')) && onMobileData(/** @type {any} */ (navigator).connection)) || full;
    for (const x of wanted) if (!(wait && x.section === 'podcasts')) await keep(x);
    // Pictures kept before their other sizes were listed are kept again, once.
    if (stored('seymour.picturesKept') !== PICTURES_WAY) {
      const all = /** @type {any[]} */ (await library.query('offline.allPictures'));
      for (const c of all) if (c.path) await freePictures(c.path);
      if (all.length) await library.offline([{ o: 'del', ids: all.map((c) => c.id) }]);
      stored('seymour.picturesKept', PICTURES_WAY);
    }
    if (full) return;
    const pictures = /** @type {any[]} */ (await library.query('offline.picturesWanted', { doneBefore, retryAfter: now - HOUR, articles, since: now - 30 * DAY, keep: keepNewest }));
    for (const x of pictures) await keepPictures(x).catch(() => {});
  } catch (e) {
    console.error('Keeping favorites offline', e);
  } finally {
    running = false;
  }
}

/** An episode's audio from this device, as an address the player can play and skip around in; null when it isn't kept. @param {string} key */
export async function keptAudio(key) {
  if (typeof caches === 'undefined') return null;
  const row = /** @type {any} */ (await library.query('offline.audio', { key }).catch(() => null));
  if (!row?.path) return null;
  const r = await (await caches.open(CACHE)).match(row.path);
  return r ? URL.createObjectURL(await r.blob()) : null;
}

/** Keeping, now, whenever favorites change, and every hour. */
export function startKeeping() {
  let timer = 0;
  let soon = 0;
  let started = false;
  // At most every 20 seconds, however much changes (an import changes a lot at once).
  let last = 0;
  const later = () => { clearTimeout(soon); soon = window.setTimeout(() => { last = Date.now(); keepFavorites(); }, Math.max(3000, last + 20_000 - Date.now())); };
  const stop = effect(() => {
    if (!loaded.value || started) return;
    started = true;
    keepFavorites();
    timer = window.setInterval(() => keepFavorites(), HOUR);
    library.onChange((tables) => { if (tables.includes('Posts') || tables.includes('Settings') || tables.includes('DeviceSettings')) later(); });
    // Back on Wi-Fi, what waited for it.
    /** @type {any} */ (navigator).connection?.addEventListener?.('change', () => { if (pref('playback.wifiDownloads')) later(); });
  });
  return () => { stop(); clearInterval(timer); clearTimeout(soon); };
}
