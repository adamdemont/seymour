// The one player (0.8; modules/podcasts.md; docs/r4-plan.md): one audio element for the
// page's whole life, so playback carries on while screens change and the bar shows on every
// screen. Up next is one list for everything playable (the UpNext table, in your order);
// playing something takes it off. Where you are is kept every five seconds while playing
// and whenever it pauses or the page is hidden, as seconds into the item (Items.Progress);
// it syncs, so another device picks up there. Played at 95 percent marks it played, and the
// end moves on to the next in Up next.
//
// The element is never in the page and loads nothing until you press play. It has no
// crossorigin: the page never reads the audio, so a podcast host needs no CORS, only
// media-src (docs/security.md). A plain-http address plays through the relay. One tab plays
// at a time: starting here pauses Seymour's other tabs.

import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { between } from '@db/v2/position.js';
import { library } from './library.js';
import { pref } from './prefs.js';

/** @typedef {{ key: string, section: string, title: string, sourceName: string | null, sourceKey: string | null, imageUrl: string | null, audioUrl: string, duration: number | null, progress: number | null, progressAt: number | null, readAt: number | null, sourceOptions: string | null }} Playing */

/** What's loaded, or null. */
export const current = signal(/** @type {Playing | null} */ (null));
export const playing = signal(false);
export const waiting = signal(false);
export const time = signal(0);
export const length = signal(0);
export const speed = signal(1);
/** Something went wrong with what's loaded: words to show, or null. */
export const problem = signal(/** @type {string | null} */ (null));

const SAVE_EVERY = 5_000;
const PLAYED_AT = 0.95;
const SPEEDS = [0.8, 1, 1.2, 1.5, 1.8, 2, 2.5, 3];
export { SPEEDS };

/** @type {HTMLAudioElement | null} */ let audio = null;
let savedAt = 0;
let lastSaved = -1;
let markedPlayed = false;
let resumeAt = 0;
let viaRelay = false;

// One tab plays at a time (0.1.4).
const TAB = Math.random().toString(36).slice(2);
const tabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('seymour-playing') : null;
if (tabs) tabs.onmessage = (e) => { if (e.data?.tab !== TAB && audio && !audio.paused) audio.pause(); };

/** Seconds as 1:02:03 or 2:03. */
export function clock(/** @type {number} */ s) {
  const n = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const sec = String(n % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Where to start: where you were, a little before it (more after a long break), never at the very end (10.2.1). @param {Playing} p */
export function startAt(p, now = Date.now()) {
  const at = p.progress ?? 0;
  if (!at || p.readAt) return 0;
  if (p.duration && at >= p.duration - 5) return 0;
  const away = p.progressAt ? now - p.progressAt : 0;
  const back = away > 24 * 3_600_000 ? 30 : away > 3_600_000 ? 10 : 3;
  return Math.max(0, at - back);
}

/** The address to give the element: as it is, or through the relay when it's plain http on a secure page. @param {string} url */
export function playable(url) {
  if (/^http:\/\//i.test(url) && location.protocol === 'https:') return `/api/fetch?url=${encodeURIComponent(url)}`;
  return url;
}

/** A show's own speed, else the Playback setting's. @param {Playing} p */
function speedFor(p) {
  try { const o = p.sourceOptions ? JSON.parse(p.sourceOptions) : {}; if (o.speed) return Number(o.speed); } catch { /* no options */ }
  return Number(pref('playback.speed')) || 1;
}

function element() {
  if (audio) return audio;
  const a = document.createElement('audio');
  a.preload = 'none';
  a.addEventListener('playing', () => { playing.value = true; waiting.value = false; problem.value = null; tabs?.postMessage({ tab: TAB }); positionState(); });
  a.addEventListener('pause', () => { playing.value = false; save(true); positionState(); });
  a.addEventListener('waiting', () => { waiting.value = true; });
  a.addEventListener('canplay', () => { waiting.value = false; });
  a.addEventListener('loadedmetadata', () => {
    if (Number.isFinite(a.duration) && a.duration > 0) length.value = a.duration;
    if (resumeAt > 0 && a.currentTime < 1) a.currentTime = resumeAt;
    a.playbackRate = speed.value;
  });
  a.addEventListener('durationchange', () => { if (Number.isFinite(a.duration) && a.duration > 0) length.value = a.duration; });
  a.addEventListener('timeupdate', () => {
    time.value = a.currentTime;
    if (!a.paused) save(false);
    const d = length.value || current.value?.duration || 0;
    if (d && !markedPlayed && a.currentTime / d >= PLAYED_AT) played();
  });
  a.addEventListener('seeked', () => { time.value = a.currentTime; save(true); positionState(); });
  a.addEventListener('ended', () => { save(true); played(); next(); });
  a.addEventListener('error', () => {
    const p = current.value;
    // Some hosts refuse a page's request but not the relay's: try once through it.
    if (p && !viaRelay && /^https:/i.test(p.audioUrl) && location.protocol === 'https:') { viaRelay = true; resumeAt = a.currentTime || resumeAt; a.src = `/api/fetch?url=${encodeURIComponent(p.audioUrl)}`; a.play().catch(() => {}); return; }
    problem.value = t('frame.player.cantPlay');
    playing.value = false;
    waiting.value = false;
  });
  addEventListener('pagehide', () => save(true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(true); });
  media();
  audio = a;
  return a;
}

/** Keeps where you are: every few seconds while playing, at once when asked. @param {boolean} now */
function save(now) {
  const p = current.value;
  if (!p || !audio) return;
  const at = Math.floor(audio.currentTime);
  if (at === lastSaved || at < 1) return;
  if (!now && Date.now() - savedAt < SAVE_EVERY) return;
  savedAt = Date.now();
  lastSaved = at;
  library.change(store.progress(p.key, at, Date.now())).catch(() => {});
}

function played() {
  const p = current.value;
  if (!p || markedPlayed) return;
  markedPlayed = true;
  library.change(store.markRead(p.key, Date.now())).catch(() => {});
}

/** Loads an item and plays it; one already loaded plays or pauses. @param {string} key */
export async function play(key) {
  const a = element();
  if (current.value?.key === key) { toggle(); return; }
  save(true);
  const p = /** @type {Playing | null} */ (await library.query('player.item', { key }));
  if (!p || !p.audioUrl) { problem.value = t('frame.player.cantPlay'); return; }
  current.value = p;
  problem.value = null;
  markedPlayed = !!p.readAt;
  lastSaved = -1;
  viaRelay = false;
  time.value = resumeAt = startAt(p);
  length.value = p.duration ?? 0;
  speed.value = speedFor(p);
  a.src = playable(p.audioUrl);
  a.playbackRate = speed.value;
  waiting.value = true;
  metadata(p);
  // Playing it takes it off Up next.
  library.change(store.queue(key, null)).catch(() => {});
  try { await a.play(); } catch { waiting.value = false; }
}

export function toggle() {
  if (!audio || !current.value) return;
  if (audio.paused) audio.play().catch(() => {}); else audio.pause();
}

export function seek(/** @type {number} */ to) {
  if (!audio || !current.value) return;
  const d = length.value || Infinity;
  audio.currentTime = Math.max(0, Math.min(d - 1, to));
  time.value = audio.currentTime;
}

export const skip = (/** @type {number} */ by) => seek((audio?.currentTime ?? 0) + by);

export function setSpeed(/** @type {number} */ s) {
  speed.value = s;
  if (audio) audio.playbackRate = s;
}

/** Stops and unloads, keeping where you were. */
export function stop() {
  save(true);
  if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
  current.value = null;
  playing.value = false;
}

/** The next in Up next plays, if there is one. */
export async function next() {
  const list = /** @type {{ key: string, section: string }[]} */ (await library.query('upnext.list'));
  const n = list.find((x) => x.key !== current.value?.key && x.section === 'podcasts');
  if (n) await play(n.key);
}

/* ------------------------------------------------------------------ Up next */

/** Adds to Up next: at the end, or next. @param {string} key @param {'end' | 'next'} where */
export async function enqueue(key, where = 'end') {
  const list = /** @type {{ key: string, position: string }[]} */ (await library.query('upnext.list'));
  const others = list.filter((x) => x.key !== key);
  const pos = where === 'next' ? between(null, others[0]?.position ?? null) : between(others.at(-1)?.position ?? null, null);
  await library.change(store.queue(key, pos));
}

export const dequeue = (/** @type {string} */ key) => library.change(store.queue(key, null));

/** Moves one up or down a place. @param {{ key: string, position: string }[]} list @param {number} from @param {number} to */
export async function reorder(list, from, to) {
  if (to < 0 || to >= list.length || from === to) return;
  const rest = list.filter((_, i) => i !== from);
  const before = rest[to - 1]?.position ?? null;
  const after = rest[to]?.position ?? null;
  await library.change(store.queue(list[from].key, between(before, after)));
}

/* ------------------------------------------------------------------ the lock screen */

function metadata(/** @type {Playing} */ p) {
  const ms = navigator.mediaSession;
  if (!ms || typeof MediaMetadata !== 'function') return;
  ms.metadata = new MediaMetadata({ title: p.title, artist: p.sourceName ?? '', album: p.sourceName ?? '', artwork: p.imageUrl ? [{ src: p.imageUrl, sizes: '512x512' }] : [] });
}

function positionState() {
  const ms = navigator.mediaSession;
  if (!ms?.setPositionState || !audio) return;
  try { if (length.value) ms.setPositionState({ duration: length.value, playbackRate: audio.playbackRate || 1, position: Math.min(audio.currentTime, length.value) }); } catch { /* not ready */ }
}

function media() {
  const ms = navigator.mediaSession;
  if (!ms) return;
  /** @type {[MediaSessionAction, MediaSessionActionHandler][]} */
  const handlers = [
    ['play', () => { audio?.play().catch(() => {}); }],
    ['pause', () => { audio?.pause(); }],
    ['seekbackward', (d) => skip(-(d.seekOffset || back()))],
    ['seekforward', (d) => skip(d.seekOffset || forward())],
    ['seekto', (d) => { if (d.seekTime != null) seek(d.seekTime); }],
    ['nexttrack', () => { next(); }],
  ];
  for (const [action, fn] of handlers) { try { ms.setActionHandler(action, fn); } catch { /* not supported here */ } }
}

/** The skip lengths, from the Playback settings. */
export const back = () => Number(pref('playback.back')) || 15;
export const forward = () => Number(pref('playback.forward')) || 30;
