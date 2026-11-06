// The shared audio player (0.7, 0.7.27): one audio element for the page's whole life, so
// playback carries on while screens change. Screens draw it (app/components/Player.jsx)
// from the signals here; an item type's player part (core/modules.js, PlayerPlug)
// answers the questions only it can: its options, the address to play, what comes next,
// its chapters. With no part (a blog's occasional episode), the Playback settings rule.
//
// The audio element is never in the page and has no crossorigin: the page never reads
// the audio, so podcast hosts need no CORS, only `media-src` (docs/security.md). It loads
// nothing until you press play. A plain-http address plays through the relay instead.
//
// An episode kept offline plays from its saved file (a blob: address, which media-src
// allows), so it plays with no connection (0.3.2); if that file won't play, the episode
// streams instead. With data saver on and no Wi-Fi, nothing starts playing on its own:
// not on opening, and the next episode only if it's saved here (0.3.12).
//
// Your place is kept through the library (Items.PlaybackPosition, 0.7.27): every 15
// seconds while playing and whenever it pauses, seeks, ends or the page is hidden, once
// you've listened for the Playback setting's seconds. The outbox keeps only the newest
// unsent position per episode (SyncOutbox.Coalesce), so one goes per sync.

import { signal, effect } from '@preact/signals';
import { library } from './library.js';
import { setting, setSetting, loaded } from './settings.js';
import { imageProxyOn } from './services.js';
import { playerPart } from './modules.js';
import { t } from './catalog.js';
import { baseOptions, clampSpeed, startAt, shouldSave, pastEnd, chapterAt } from './playback.js';
import { proxyImage } from '../security/sanitize.js';
import { isAudio } from './media.js';
import { savedMedia, hasSavedMedia, dataSaving } from './offline.js';

/** @typedef {import('./modules.js').PlayOptions} PlayOptions */
/** @typedef {import('./modules.js').Chapter} Chapter */
/**
 * @typedef {object} PlayerItem
 * @property {string} key
 * @property {string} name
 * @property {string} type
 * @property {string | null} feedKey
 * @property {string | null} feedName
 * @property {string | null} image
 * @property {string} mediaUrl the enclosure, as the feed gives it
 * @property {number | null} duration
 * @property {boolean} read
 * @property {any} row everything items.one gave, for the type's player part
 */

const SAVE_EVERY_MS = 15_000;
const POSITION_EVERY_MS = 5_000;
const ACTIONS = /** @type {const} */ (['play', 'pause', 'stop', 'seekbackward', 'seekforward', 'seekto', 'previoustrack', 'nexttrack']);

/** @type {import('@preact/signals').Signal<PlayerItem | null>} */ export const current = signal(null);
export const playing = signal(false);
export const waiting = signal(false);
export const time = signal(0);
export const duration = signal(0);
/** @type {import('@preact/signals').Signal<PlayOptions>} */ export const options = signal(baseOptions(() => undefined));
/** @type {import('@preact/signals').Signal<Chapter[]>} */ export const chapters = signal([]);
/** Something went wrong with what's loaded: words to show, or null. */
export const problem = signal(/** @type {string | null} */ (null));
/** What the player's live region says: "Finished", "Playing the next episode". */
export const said = signal('');
/** The type's own controls for the docked player (Up Next, the sleep timer), or null. */
export const extras = signal(/** @type {any} */ (null));
/**
 * A module's own player, floating over every screen (the Video module's overlay, 3.10.5):
 * a component the frame draws beside the docked bar, so it outlives screen changes as the
 * audio element does. Set once by the module the first time it plays something.
 */
export const floating = signal(/** @type {any} */ (null));

/** The other players on the page, each with how to pause it: one thing plays at a time. */
/** @type {Set<() => void>} */ const others = new Set();
/**
 * Another player joins (the overlay): it's paused whenever audio starts, and calls the
 * function this returns as it starts itself, which pauses the audio.
 * @param {() => void} pauseIt
 */
export function alongside(pauseIt) {
  others.add(pauseIt);
  return () => { if (audio && !audio.paused) pause(); startedHere(); };
}

// One tab plays at a time (0.1.4): anything starting here pauses whatever plays in
// Seymour's other tabs and windows, audio or video, as the players here take turns.
const TAB = Math.random().toString(36).slice(2);
const tabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('seymour-playing') : null;
function startedHere() { tabs?.postMessage({ tab: TAB }); }
if (tabs) {
  tabs.onmessage = (/** @type {MessageEvent} */ e) => {
    if (e.data?.tab === TAB) return;
    if (audio && !audio.paused) pause();
    for (const other of others) { try { other(); } catch { /* that player is gone */ } }
  };
}

/** @type {HTMLAudioElement | null} */ let audio = null;
/** @type {import('./modules.js').PlayerPlug | null} */ let plug = null;
let listened = 0; // seconds actually played since this item loaded
let lastTick = 0;
let hadPosition = false;
let savedAt = 0;
/** @type {number | null} */ let lastSaved = null;
let pendingStart = 0;
let viaRelay = false;
let startedOnce = false;
let finishing = false;
let atEnd = false; // played to its end: nothing more to keep until it plays again
let wanted = false; // play was asked for, so a retry through the relay plays too
let positionAt = 0;
let loadSeq = 0;
/** The saved file's address while one plays, to let go of when another loads. */
let savedSrc = /** @type {string | null} */ (null);
/** @type {Set<string>} */ const logged = new Set();

/* ------------------------------------------------------------------ the element */

function element() {
  if (audio) return audio;
  const a = document.createElement('audio');
  a.preload = 'none';
  a.addEventListener('playing', () => {
    playing.value = true; waiting.value = false; problem.value = null; lastTick = performance.now();
    for (const other of others) { try { other(); } catch { /* that player is gone */ } }
    startedHere();
    if (atEnd) { atEnd = false; listened = 0; hadPosition = false; }
    const item = current.value;
    if (item && !startedOnce) { startedOnce = true; Promise.resolve(plug?.started?.(item.row)).catch(() => {}); }
    if (item && logged.has(item.key)) { logged.delete(item.key); library.logClear('episode-played', { about: item.key }).catch(() => {}); }
    positionState(true);
  });
  a.addEventListener('pause', () => { playing.value = false; tick(); save(true); positionState(true); });
  a.addEventListener('waiting', () => { waiting.value = true; });
  a.addEventListener('canplay', () => { waiting.value = false; });
  a.addEventListener('loadedmetadata', () => {
    if (Number.isFinite(a.duration) && a.duration > 0) { duration.value = a.duration; keepLength(a.duration); }
    if (pendingStart > 0 && a.currentTime < 1) a.currentTime = pendingStart;
  });
  a.addEventListener('durationchange', () => { if (Number.isFinite(a.duration) && a.duration > 0) duration.value = a.duration; });
  a.addEventListener('timeupdate', () => {
    time.value = a.currentTime;
    tick();
    if (!a.paused) save(false);
    positionState(false);
    if (pastEnd(a.currentTime, duration.value, options.value.skipEnd)) finish();
  });
  a.addEventListener('seeked', () => { time.value = a.currentTime; save(true); positionState(true); });
  a.addEventListener('ended', () => { finish(); });
  a.addEventListener('error', () => { failed(); });
  audio = a;
  return a;
}

/** Counts the seconds actually played, which decide when a place is first kept. */
function tick() {
  const now = performance.now();
  if (audio && !audio.paused && lastTick) listened += Math.min(2, (now - lastTick) / 1000) * (audio.playbackRate || 1);
  lastTick = now;
}

/* ------------------------------------------------------------------ what the screens call */

/**
 * Loads an item into the player and, unless told not to, plays it.
 * @param {string} key
 * @param {{ play?: boolean, from?: 'resume' | 'start' | number }} [how]
 */
export async function load(key, { play = true, from = 'resume' } = {}) {
  const seq = (loadSeq += 1);
  const row = await library.query('items.one', { key }).catch(() => null);
  if (seq !== loadSeq) return false;
  if (!row?.mediaUrl) return false;
  if (current.value?.key === key && audio?.src) {
    if (from !== 'resume') seek(startAt(row, { from, skipStart: options.value.skipStart }));
    if (play) return resume();
    return true;
  }
  if (current.value) { tick(); await save(true); }
  plug = await playerPart(row.type);
  const saved = await savedMedia(key).catch(() => null);
  if (seq !== loadSeq) { if (saved) URL.revokeObjectURL(saved); return false; }
  const opts = { ...baseOptions(setting), ...(plug?.options?.(row, setting) ?? {}) };
  opts.speed = clampSpeed(opts.speed);
  options.value = opts;
  current.value = {
    key, name: row.name, type: row.type, feedKey: row.feedKey ?? null, feedName: row.feedName ?? null,
    image: row.imageUrl ?? row.feedImage ?? null, mediaUrl: row.mediaUrl, duration: row.duration ?? null, read: !!row.read, row,
  };
  extras.value = plug?.Extras ?? null;
  chapters.value = [];
  problem.value = null;
  said.value = '';
  listened = 0; lastTick = 0; savedAt = 0; lastSaved = row.position ?? null; hadPosition = (row.position ?? 0) > 0;
  viaRelay = false; startedOnce = false; finishing = false; atEnd = false;
  const a = element();
  letGoOfSaved();
  savedSrc = saved;
  a.src = saved ?? plug?.address?.(row.mediaUrl, row) ?? row.mediaUrl;
  a.defaultPlaybackRate = opts.speed / 100;
  a.playbackRate = opts.speed / 100;
  pendingStart = startAt(row, { from, resume: setting('resume_playback') !== false, skipStart: opts.skipStart });
  a.currentTime = pendingStart; // before any data, the element keeps it as where to start
  time.value = pendingStart;
  duration.value = row.duration ?? 0;
  if (setting('player_item') !== key) setSetting('player_item', key).catch(() => {});
  mediaSession();
  const shown = plug?.chapters ? plug.chapters(row).catch(() => []) : Promise.resolve([]);
  shown.then((list) => { if (seq === loadSeq) chapters.value = list ?? []; });
  if (play) return resume();
  return true;
}

/**
 * The reader opened an episode: it plays at once when its type says so (Start playing
 * immediately, 3.5.3) and a tap or key just opened it, never on a reload by itself.
 * @param {any} row items.one
 */
export async function opened(row) {
  if (!playable(row) || current.value?.key === row.key || setting('no_autoplay') === true) return false;
  const active = typeof navigator !== 'undefined' && navigator.userActivation ? navigator.userActivation.isActive : true;
  if (!active) return false;
  const part = await playerPart(row.type);
  const opts = { ...baseOptions(setting), ...(part?.options?.(row, setting) ?? {}) };
  if (!opts.autoplay || current.value?.key === row.key) return false;
  if (dataSaving.value && !(await hasSavedMedia(row.key))) return false;
  return load(row.key, { play: true });
}

/** Lets go of a saved file's address once nothing plays from it. */
function letGoOfSaved() {
  if (savedSrc) URL.revokeObjectURL(savedSrc);
  savedSrc = null;
}

/** Plays what's loaded. Resolves false if the browser wouldn't (no tap yet: autoplay rules). */
export async function resume() {
  if (!audio || !current.value) return false;
  wanted = true;
  try { await audio.play(); return true; } catch (e) {
    if (/** @type {any} */ (e)?.name !== 'AbortError') playing.value = false;
    return false;
  }
}

export function pause() { wanted = false; audio?.pause(); }
export function toggle() { if (audio && !audio.paused) pause(); else resume(); }

/** Plays from a second, clamped to the episode. */
export function seek(/** @type {number} */ at) {
  if (!audio) return;
  const end = duration.value || audio.duration || 0;
  const to = Math.max(0, end ? Math.min(at, end - 0.5) : at);
  if (audio.readyState === 0) { pendingStart = to; audio.currentTime = to; } else audio.currentTime = to;
  time.value = to;
}

/** Back or forward by the Skip setting's seconds. */
export const skip = (/** @type {1 | -1} */ dir) => seek((audio?.currentTime ?? time.value) + dir * (Number(setting('skip_seconds')) || 30));

/**
 * A new speed, in percent: kept where it came from, the podcast's own when it has one
 * (its player part says so), otherwise the Playback setting.
 */
export async function setSpeed(/** @type {number} */ percent) {
  const p = clampSpeed(percent);
  options.value = { ...options.value, speed: p };
  if (audio) { audio.playbackRate = p / 100; audio.defaultPlaybackRate = p / 100; }
  positionState(true);
  const item = current.value;
  const handled = item && plug?.setSpeed ? await plug.setSpeed(item.row, p) : false;
  if (!handled) await setSetting('playback_speed', p);
}

/** The chapter before or after the one playing; with no chapters, the start or the next episode. */
export function chapterStep(/** @type {1 | -1} */ dir) {
  const list = chapters.value;
  const at = audio?.currentTime ?? time.value;
  const i = chapterAt(list, at);
  if (dir < 0) {
    const back = i >= 0 && at - list[i].start < 3 ? i - 1 : i;
    seek(back >= 0 ? list[back].start : 0);
    return;
  }
  if (i + 1 < list.length) seek(list[i + 1].start);
  else finish();
}

/** Takes the player away: stops, keeps the place, forgets it on this device. */
export async function close() {
  pause();
  tick();
  await save(true);
  current.value = null;
  chapters.value = [];
  extras.value = null;
  problem.value = null;
  if (audio) { audio.removeAttribute('src'); audio.load(); }
  letGoOfSaved();
  playing.value = false;
  setSetting('player_item', null).catch(() => {});
  clearSession();
}

/* ------------------------------------------------------------------ keeping your place */

/** Keeps the place now (force) or when it's due, if keeping it is on (0.7.27). */
async function save(/** @type {boolean} */ force) {
  const item = current.value;
  if (!item || !audio || finishing || atEnd) return;
  if (!shouldSave({ resume: setting('resume_playback') !== false, listened, threshold: Number(setting('resume_after_seconds') ?? 15), hadPosition })) return;
  if (!force && Date.now() - savedAt < SAVE_EVERY_MS) return;
  const at = Math.floor(audio.currentTime || 0);
  if (at === lastSaved) return;
  savedAt = Date.now();
  lastSaved = at;
  hadPosition = at > 0;
  await library.change([{ o: 'set', t: 'Items', k: item.key, v: { PlaybackPosition: at > 0 ? at : null } }]).catch(() => {});
}

/** The file's real length, once known, when the feed's was off by more than a few seconds (spike 4). */
function keepLength(/** @type {number} */ seconds) {
  const item = current.value;
  if (!item || viaRelay) return;
  const s = Math.round(seconds);
  if (item.duration && Math.abs(item.duration - s) <= 5) return;
  current.value = { ...item, duration: s };
  library.change([{ o: 'set', t: 'Items', k: item.key, v: { DurationSeconds: s } }]).catch(() => {});
}

/** Played to the end (or to the seconds a podcast skips there): finished, then what's next. */
async function finish() {
  const item = current.value;
  if (!item || finishing || atEnd) return;
  finishing = true;
  atEnd = true;
  audio?.pause();
  /** @type {import('./library.js').LocalChange[]} */ const changes = [{ o: 'set', t: 'Items', k: item.key, v: { PlaybackPosition: null } }];
  if (setting('mark_read_when_finished') !== false && !item.read) changes.push({ o: 'set', t: 'Items', k: item.key, v: { ReadAt: Date.now() } });
  await library.change(changes).catch(() => {});
  lastSaved = null; hadPosition = false;
  await Promise.resolve(plug?.finished?.(item.row)).catch(() => {});
  said.value = t('player.finished');
  // No autoplay anywhere (0.8.16) holds over a podcast's own choice too.
  let next = options.value.playNext && setting('no_autoplay') !== true ? await whatsNext(item).catch(() => null) : null;
  if (next && dataSaving.value && !(await hasSavedMedia(next))) next = null;
  finishing = false;
  if (next && next !== item.key) {
    await load(next, { play: true });
    said.value = t('player.playingNext');
    return;
  }
  if (audio) { pendingStart = 0; audio.currentTime = 0; }
  time.value = 0;
}

/** The next item's key: the type's part first (Up Next), then the same feed's next. */
async function whatsNext(/** @type {PlayerItem} */ item) {
  const mine = plug?.next ? await plug.next(item.row) : null;
  if (mine === false) return null;
  if (mine) return mine;
  return library.query('player.next', { key: item.key });
}

/** The element couldn't play: a saved file gives way to the stream, a plain-http address tries the relay once; anything else says so. */
function failed() {
  const item = current.value;
  if (!item || !audio) return;
  const asked = plug?.address?.(item.mediaUrl, item.row) ?? item.mediaUrl;
  if (savedSrc && audio.src === savedSrc) {
    const at = audio.currentTime || pendingStart;
    letGoOfSaved();
    audio.src = asked;
    pendingStart = at;
    audio.currentTime = at;
    if (wanted) resume();
    return;
  }
  if (!viaRelay && /^http:/i.test(asked)) {
    viaRelay = true;
    const at = audio.currentTime || pendingStart;
    audio.src = `/api/fetch?url=${encodeURIComponent(asked)}`;
    pendingStart = at;
    audio.currentTime = at;
    if (wanted) resume();
    return;
  }
  playing.value = false;
  waiting.value = false;
  const reason = audio.error?.code === 2 ? t('player.reason.network') : t('player.reason.format');
  problem.value = t('player.cantPlay', { reason });
  if (!logged.has(item.key)) {
    logged.add(item.key);
    library.logProblem('episode.unplayable', { item: item.name, reason }, { about: item.key, detail: asked }).catch(() => {});
  }
}

/* ------------------------------------------------------------------ lock-screen controls */

function clearSession() {
  const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : undefined;
  if (!ms) return;
  ms.metadata = null;
  for (const a of ACTIONS) { try { ms.setActionHandler(a, null); } catch { /* not offered here */ } }
}

/** The lock screen, notification and media keys (3.5.4), when Lock-screen controls is on. */
function mediaSession() {
  const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : undefined;
  const item = current.value;
  if (!ms || !item) return;
  if (setting('lock_screen_controls') === false) { clearSession(); return; }
  const art = item.image ? (imageProxyOn() ? proxyImage('')(item.image) : item.image) : null;
  ms.metadata = new MediaMetadata({ title: item.name, artist: item.feedName ?? '', album: t('app.name'), artwork: art ? [{ src: new URL(art, location.href).href, sizes: '512x512' }] : [] });
  /** @type {Record<string, (d: any) => void>} */
  const handlers = {
    play: () => { resume(); },
    pause: () => pause(),
    stop: () => pause(),
    seekbackward: () => skip(-1),
    seekforward: () => skip(1),
    seekto: (d) => { if (Number.isFinite(d?.seekTime)) seek(d.seekTime); },
    previoustrack: () => chapterStep(-1),
    nexttrack: () => chapterStep(1),
  };
  for (const [action, fn] of Object.entries(handlers)) { try { ms.setActionHandler(/** @type {MediaSessionAction} */ (action), fn); } catch { /* not offered here */ } }
}

/** Tells the lock screen where playing is, now and then. */
function positionState(/** @type {boolean} */ now) {
  const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : undefined;
  if (!ms?.setPositionState || !audio || setting('lock_screen_controls') === false) return;
  if (!now && performance.now() - positionAt < POSITION_EVERY_MS) return;
  positionAt = performance.now();
  const length = duration.value || audio.duration;
  if (!Number.isFinite(length) || length <= 0) return;
  try { ms.setPositionState({ duration: length, playbackRate: audio.playbackRate || 1, position: Math.min(audio.currentTime || 0, length) }); } catch { /* a moment when the numbers don't agree */ }
}

/* ------------------------------------------------------------------ starting up */

let started = false;

/**
 * Wires the player into this tab: the episode this device had in its player comes back,
 * paused at its place, once the library is open; the place is kept when the page is
 * hidden or closed; Lock-screen controls follow their setting.
 */
export function startPlayer() {
  if (started || typeof document === 'undefined') return;
  started = true;
  let restored = false;
  effect(() => {
    if (restored || !loaded.value || !library.state.value.open) return;
    restored = true;
    const key = setting('player_item');
    if (typeof key === 'string' && key && !current.value) load(key, { play: false }).then((ok) => { if (!ok) setSetting('player_item', null).catch(() => {}); });
  });
  const keep = () => { tick(); save(true); };
  addEventListener('pagehide', keep);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') keep(); });
  effect(() => { void setting('lock_screen_controls'); if (current.value) mediaSession(); });
  // A setting changed while something is loaded (Player size, the speed, a podcast's own):
  // its options follow at once.
  effect(() => {
    const item = current.value;
    if (!item) return;
    const opts = { ...baseOptions(setting), ...(plug?.options?.(item.row, setting) ?? {}) };
    opts.speed = clampSpeed(opts.speed);
    const was = options.peek();
    if (Object.keys(opts).every((k) => /** @type {any} */ (opts)[k] === /** @type {any} */ (was)[k])) return;
    options.value = opts;
    if (audio && opts.speed !== was.speed) { audio.playbackRate = opts.speed / 100; audio.defaultPlaybackRate = opts.speed / 100; }
  });
}

/** Whether an item can play in this player: it has an audio file, or is an episode with any file. */
export const playable = (/** @type {any} */ item) => !!item?.mediaUrl && (isAudio({ url: item.mediaUrl, type: item.mediaType }) || item.type === 'Episode');
