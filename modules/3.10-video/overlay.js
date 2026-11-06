// YouTube's overlay player (3.10.5, 3.10.6): YouTube's own player, framed over Seymour in
// the core's floating slot (core/player.js), so a video keeps playing as screens change.
// One frame for the page's life; Overlay.jsx draws it full over the screen or as the
// corner mini player, and only its size changes.
//
// YouTube's script never runs in the page: the frame is told what to do by messages
// (playVideo, pauseVideo, seekTo) and says what it's doing the same way, as spike 5
// proved on the phones. Messages are taken only from the frame itself, from the host it
// was given: youtube-nocookie.com in privacy-enhanced mode, youtube.com with it off.
//
// From what the frame says: your place is kept after 15 seconds (Playback), the video is
// marked read when it starts (Mark videos read when played) or finishes (Playback), its
// real length is kept when the feed had none, SponsorBlock's segments are skipped, and the
// next video in the list plays when it ends. Playing pauses the episode playing, and an
// episode pauses the video (core/player.js, alongside).

import { signal, effect } from '@preact/signals';
import { library } from '../../core/library.js';
import { setting } from '../../core/settings.js';
import { markRead } from '../../core/actions.js';
import { alongside } from '../../core/player.js';
import { startAt, shouldSave } from '../../core/playback.js';
import { navigate, route } from '../../core/router.js';
import { shownList, nameOf } from '../../core/shown.js';
import { t, getLocale } from '../../core/catalog.js';
import { videoIdOf, watchUrl } from './ids.js';
import { embedUrl } from './items.js';
import { sponsorSegments, skipFrom, treatment } from './sponsorblock.js';
import { chaptersOf } from './chapters.js';

export const HOSTS = { private: 'https://www.youtube-nocookie.com', open: 'https://www.youtube.com' };
/** The types whose items the overlay plays, and steps through. */
export const VIDEO_TYPES = new Set(['Video', 'Short']);
/** YouTube's player states. */
export const STATE = { unstarted: -1, ended: 0, playing: 1, paused: 2, buffering: 3, cued: 5 };
const SAVE_EVERY_MS = 15_000;
const HANDSHAKE_MS = 250;
const HANDSHAKE_TRIES = 60;

/**
 * transient: a video from a link in an article that isn't in the library (0.7.25), which
 * plays as it is: no place, read state, length or log is kept for it.
 * @typedef {{ key: string, id: string, name: string, url: string, feedName: string | null, row: any, transient?: boolean }} Playing
 */

/** @type {import('@preact/signals').Signal<Playing | null>} */ export const video = signal(null);
/** Full over the screen, the corner mini player, or nothing. */
export const mode = signal(/** @type {'closed' | 'full' | 'mini'} */ ('closed'));
export const playerState = signal(STATE.unstarted);
export const time = signal(0);
export const length = signal(0);
/** What went wrong with the video loaded, in words, or null. */
export const problem = signal(/** @type {string | null} */ (null));
/** What the live region says: "Skipped a sponsor segment", "Playing the next video". */
export const said = signal('');
/** The frame's address. */
export const src = signal('');
/** Chapters from the description (3.10.12), and the segments marked under the player (3.10.11). */
export const chapters = signal(/** @type {import('./chapters.js').Chapter[]} */ ([]));
export const marks = signal(/** @type {import('./sponsorblock.js').Segment[]} */ ([]));
/** The shown (not skipped) segment playing now, for its Skip button. */
export const inMark = signal(/** @type {import('./sponsorblock.js').Segment | null} */ (null));

/** What a skip says: sponsors as before, the others by name. */
const skippedWords = (/** @type {string} */ category) => (category === 'sponsor' ? t('video.sponsorSkipped') : t('video.skipped', { what: t(`video.category.${category}`) }));

/** @type {HTMLIFrameElement | null} */ let frame = null;
let host = HOSTS.private;
let ready = false;
/** @type {ReturnType<typeof setInterval> | null} */ let listening = null;
/** @type {import('./sponsorblock.js').Segment[]} */ let segments = [];
/** @type {Set<number>} */ let skipped = new Set();
let listened = 0; let savedAt = 0; let hadPosition = false; let startedOnce = false; let atEnd = false;
/** @type {number | null} */ let lastAt = null; // where the last report said it was
/** @type {number | null} */ let lastSaved = null;
let opening = '';

const pauseAudio = alongside(() => { if (playerState.value === STATE.playing || playerState.value === STATE.buffering) command('pauseVideo'); });

/* ------------------------------------------------------------------ talking to the frame */

/** The frame element, from Overlay.jsx. */
export function setFrame(/** @type {HTMLIFrameElement | null} */ el) { frame = el; }

function post(/** @type {Record<string, unknown>} */ msg) {
  try { frame?.contentWindow?.postMessage(JSON.stringify({ ...msg, id: 1, channel: 'widget' }), host); } catch { /* the frame is between pages */ }
}

/** Tells YouTube's player to do something: playVideo, pauseVideo, seekTo [seconds, true]. */
export const command = (/** @type {string} */ func, /** @type {unknown[]} */ args = []) => post({ event: 'command', func, args });

function stopListening() { if (listening) { clearInterval(listening); listening = null; } }

/** The frame loaded a video: it starts answering once it hears this, repeated until it does. */
export function frameLoaded() {
  ready = false;
  stopListening();
  let tries = 0;
  post({ event: 'listening' });
  listening = setInterval(() => {
    tries += 1;
    if (ready || tries > HANDSHAKE_TRIES) { stopListening(); return; }
    post({ event: 'listening' });
  }, HANDSHAKE_MS);
}

function onMessage(/** @type {MessageEvent} */ e) {
  if (!frame || e.source !== frame.contentWindow || e.origin !== host) return;
  /** @type {any} */ let data;
  try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
  if (!data || typeof data !== 'object') return;
  if (data.event === 'onReady' || data.event === 'initialDelivery') { ready = true; stopListening(); }
  const info = data.info;
  if (data.event === 'onStateChange') changed(Number(info));
  else if ((data.event === 'infoDelivery' || data.event === 'initialDelivery') && info && typeof info === 'object') {
    if (Number(info.duration) > 0) { length.value = Number(info.duration); keepLength(Number(info.duration)); }
    if (typeof info.playerState === 'number') changed(info.playerState);
    if (typeof info.currentTime === 'number') progress(info.currentTime);
  } else if (data.event === 'onError') failed(Number(info));
}
if (typeof addEventListener === 'function') addEventListener('message', onMessage);

/* ------------------------------------------------------------------ what the frame says */

function changed(/** @type {number} */ s) {
  if (!Number.isFinite(s) || s === playerState.value) return;
  playerState.value = s;
  if (s === STATE.playing) {
    pauseAudio();
    problem.value = null;
    if (atEnd) { atEnd = false; listened = 0; hadPosition = false; }
    if (!startedOnce) { startedOnce = true; started(); }
  } else if (s === STATE.paused) save(true); else if (s === STATE.ended) finish();
}

function progress(/** @type {number} */ at) {
  // Seconds played count toward keeping the place; a jump (a seek, a skip) doesn't.
  if (playerState.value === STATE.playing && lastAt != null && at > lastAt && at - lastAt < 3) listened += at - lastAt;
  lastAt = at;
  time.value = at;
  if (playerState.value !== STATE.playing) return;
  save(false);
  const seg = segments.find((s) => at >= s.start && at < s.end - 0.5 && !skipped.has(s.start));
  const to = skipFrom(segments, at, skipped);
  if (to != null) {
    command('seekTo', [to, true]);
    time.value = to;
    lastAt = to;
    announce(skippedWords(seg?.category ?? 'sponsor'));
  }
  const here = marks.value.find((s) => !segments.includes(s) && time.value >= s.start && time.value < s.end - 0.5) ?? null;
  if (here !== inMark.value) inMark.value = here;
}

/** Skips the shown segment playing now (its button, 3.10.11). */
export function skipMark() {
  const s = inMark.value;
  if (!s) return;
  command('seekTo', [s.end, true]);
  time.value = s.end;
  lastAt = s.end;
  inMark.value = null;
  announce(skippedWords(s.category));
}

/** Plays from a chapter's start (3.10.12). */
export function seekTo(/** @type {number} */ at) {
  command('seekTo', [at, true]);
  time.value = at;
  lastAt = at;
}

/** Says something in the live region, even when it's the same words as last time. */
function announce(/** @type {string} */ words) {
  said.value = '';
  setTimeout(() => { said.value = words; }, 60);
}

async function started() {
  const v = video.value;
  if (!v || v.transient) return;
  if (setting('youtube_mark_read_played') !== false && !v.row.read) { v.row.read = 1; await markRead([v.key], true).catch(() => {}); }
  library.logClear('video-played', { about: v.key }).catch(() => {});
}

/** Keeps the place now (force) or when it's due, once listened for Playback's seconds (0.7.27). */
async function save(/** @type {boolean} */ force) {
  const v = video.value;
  if (!v || v.transient || atEnd) return;
  if (!shouldSave({ resume: setting('resume_playback') !== false, listened, threshold: Number(setting('resume_after_seconds') ?? 15), hadPosition })) return;
  if (!force && Date.now() - savedAt < SAVE_EVERY_MS) return;
  const at = Math.floor(time.value);
  if (at === lastSaved) return;
  savedAt = Date.now();
  lastSaved = at;
  hadPosition = at > 0;
  await library.change([{ o: 'set', t: 'Items', k: v.key, v: { PlaybackPosition: at > 0 ? at : null } }]).catch(() => {});
}

/** The video's real length, once the player knows it, when the feed's was missing or off. */
function keepLength(/** @type {number} */ seconds) {
  const v = video.value;
  if (!v || v.transient || v.row.videoKind === 'Live') return;
  const s = Math.round(seconds);
  if (v.row.duration && Math.abs(v.row.duration - s) <= 5) return;
  v.row.duration = s;
  library.change([{ o: 'set', t: 'Items', k: v.key, v: { DurationSeconds: s } }]).catch(() => {});
}

/** Played to the end: no place to keep, read if Playback says so, then the next video. */
async function finish() {
  const v = video.value;
  if (!v || atEnd) return;
  atEnd = true;
  /** @type {import('../../core/library.js').LocalChange[]} */ const changes = [{ o: 'set', t: 'Items', k: v.key, v: { PlaybackPosition: null } }];
  if (setting('mark_read_when_finished') !== false && !v.row.read) { v.row.read = 1; changes.push({ o: 'set', t: 'Items', k: v.key, v: { ReadAt: Date.now() } }); }
  if (!v.transient) await library.change(changes).catch(() => {});
  lastSaved = null;
  hadPosition = false;
  announce(t('video.finished'));
  if (setting('play_next') !== false) await step(1, { auto: true });
}

/** The player couldn't play it: said in the overlay, with Open on YouTube, and in Logs. */
function failed(/** @type {number} */ code) {
  const v = video.value;
  if (!v) return;
  const kind = code === 101 || code === 150 ? 'embed' : code === 100 ? 'gone' : 'other';
  problem.value = t(`video.cantPlay.${kind}`);
  if (!v.transient) library.logProblem('video.unplayable', { item: v.name, reason: t(`video.reason.${kind}`) }, { about: v.key, detail: `YouTube's player said error ${code}` }).catch(() => {});
}

/* ------------------------------------------------------------------ what the screens call */

/**
 * Opens an item in the overlay and, unless told not to, plays it: where you stopped, from
 * the start, or a second. The same video again only changes the size or plays it.
 * @param {any} row items.one
 * @param {{ from?: 'resume' | 'start' | number, play?: boolean, full?: boolean }} [how]
 */
export async function open(row, { from = 'resume', play = true, full = true } = {}) {
  const id = videoIdOf(row);
  if (!id) return false;
  if (video.value?.key === row.key || opening === row.key) {
    mode.value = full ? 'full' : mode.value === 'closed' ? 'mini' : mode.value;
    if (from !== 'resume') { const to = startAt(row, { from }); command('seekTo', [to, true]); time.value = to; lastAt = to; }
    if (play) command('playVideo');
    return true;
  }
  opening = row.key;
  if (video.value) await save(true);
  host = setting('youtube_privacy') === false ? HOSTS.open : HOSTS.private;
  const start = startAt(row, { from, resume: setting('resume_playback') !== false });
  video.value = { key: row.key, id, name: nameOf(row), url: watchUrl(id), feedName: row.feedName ?? null, row: { ...row }, transient: !!row.transient };
  listened = 0; lastAt = null; savedAt = 0; lastSaved = row.position ?? null; hadPosition = (row.position ?? 0) > 0; startedOnce = false; atEnd = false;
  playerState.value = STATE.unstarted;
  time.value = start;
  length.value = row.duration ?? 0;
  problem.value = null;
  said.value = '';
  segments = [];
  skipped = new Set();
  marks.value = [];
  inMark.value = null;
  chapters.value = chaptersOf(row.summary, row.duration ?? 0);
  src.value = embedUrl({
    host, id, origin: location.origin, start, autoplay: play,
    captions: setting('youtube_captions') === true, mute: setting('youtube_mute') === true, language: getLocale().split('-')[0],
  });
  mode.value = full ? 'full' : mode.value === 'closed' ? 'mini' : mode.value;
  opening = '';
  if (setting('youtube_sponsorblock') !== false) {
    sponsorSegments(id).then((all) => {
      if (video.value?.id !== id) return;
      const how = (/** @type {import('./sponsorblock.js').Segment} */ s) => treatment(s.category, setting);
      segments = all.filter((s) => how(s) === 'skip');
      marks.value = all.filter((s) => how(s) !== 'ignore');
    }).catch(() => {});
  }
  return true;
}

/** The next or previous video in the list showing (core/shown.js), or null. */
export function neighbor(/** @type {1 | -1} */ dir) {
  const v = video.value;
  const { rows } = shownList.value;
  const i = v ? rows.findIndex((r) => r.key === v.key) : -1;
  if (i < 0) return null;
  for (let j = i + dir; j >= 0 && j < rows.length; j += dir) if (VIDEO_TYPES.has(rows[j].type)) return rows[j].key;
  return null;
}

/**
 * Plays the next or previous video in the list. While the reader shows the one playing,
 * it moves along too; otherwise (the mini player over another screen) only the video does.
 */
export async function step(/** @type {1 | -1} */ dir, { auto = false } = {}) {
  const v = video.value;
  const key = neighbor(dir);
  if (!v || !key) return false;
  const row = await library.query('items.one', { key }).catch(() => null);
  if (!row) return false;
  const here = route.value.params.key === v.key;
  const { href } = shownList.value;
  await open(row, { play: true, full: mode.value === 'full' });
  if (here && href) navigate(`${href}/${encodeURIComponent(key)}`);
  if (auto) announce(t('video.playingNext'));
  return true;
}

export const minimize = () => { if (video.value) mode.value = 'mini'; };
export const expand = () => { if (video.value) mode.value = 'full'; };
export const toggle = () => command(playerState.value === STATE.playing ? 'pauseVideo' : 'playVideo');

/** Takes the video away: it stops, and its place is kept. */
export async function close() {
  command('pauseVideo');
  await save(true);
  stopListening();
  video.value = null;
  src.value = '';
  mode.value = 'closed';
  playerState.value = STATE.unstarted;
}

/* ------------------------------------------------------------------ the page around it */

// Leaving the video's item (Back, another screen) shrinks the overlay to the mini player.
let lastPath = '';
effect(() => {
  const r = route.value;
  if (r.path === lastPath) return;
  lastPath = r.path;
  const v = video.peek();
  if (v && mode.peek() === 'full' && r.params.key !== v.key) mode.value = 'mini';
});
if (typeof addEventListener === 'function') {
  addEventListener('pagehide', () => { save(true); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(true); });
}
