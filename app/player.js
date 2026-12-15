// The one player (0.8; modules/podcasts.md; docs/r4-plan.md): one audio element for the
// page's whole life, so playback carries on while screens change and the bar shows on every
// screen. Up next is one list for everything playable (the UpNext table, in your order);
// playing something takes it off. Where you are is kept every five seconds while playing
// and whenever it pauses or the page is hidden, as seconds into the item (Posts.Progress);
// it syncs, so another device picks up there. Played at 95 percent marks it played (Settings
// can make it 90, or the very end), and the end moves on to the next in Up next.
//
// The element is never in the page and loads nothing until you press play. It has no
// crossorigin: the page never reads the audio, so a podcast host needs no CORS, only
// media-src (docs/security.md). A plain-http address plays through the relay. One tab plays
// at a time: starting here pauses Seymour's other tabs.

import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { between } from '@db/v2/position.js';
import { parseChapters, parseTranscript, transcriptLines, readTranscript } from '@core/media-text.js';
import { library } from './library.js';
import { pref, setPref } from './prefs.js';
import { fetchText } from './checker.js';
import { offerDone } from './favorites.jsx';
import { keptAudio } from './offline.js';
import { say } from './toast.jsx';
import { jump, learn, landing, skipsOf, LEAST, RUN_MS } from './ad-skip.js';
import { remembering } from './history-pause.js';

/** @typedef {{ key: string, section: string, title: string, sourceName: string | null, sourceKey: string | null, imageUrl: string | null, audioUrl: string, duration: number | null, progress: number | null, progressAt: number | null, readAt: number | null, sourceOptions: string | null, chaptersUrl: string | null, transcriptUrl: string | null, transcript: string | null }} Playing */
/** @typedef {{ at: number, title: string, url: string | null, image: string | null }} Chapter */
/** @typedef {{ start: number, end: number, text: string, speaker: string | null }} Cue */

/** What's loaded, or null. */
export const current = signal(/** @type {Playing | null} */ (null));
export const playing = signal(false);
export const waiting = signal(false);
export const time = signal(0);
export const length = signal(0);
export const speed = signal(1);
/** Something went wrong with what's loaded: words to show, or null. */
export const problem = signal(/** @type {string | null} */ (null));
/** What's loaded's chapters, and its transcript, once read (empty until then, or without). */
export const chapters = signal(/** @type {Chapter[]} */ ([]));
export const transcript = signal(/** @type {Cue[]} */ ([]));
/** 'loading' while a transcript is fetched, 'none' when there's none to have. */
export const transcriptState = signal(/** @type {'none' | 'loading' | 'ready' | 'failed'} */ ('none'));
/** The sleep timer: a time to pause at, 'end' for the end of this episode, or null. */
export const sleep = signal(/** @type {number | 'end' | null} */ (null));

const SAVE_EVERY = 5_000;
/** How far in an episode counts as played (Settings, Sections, Podcasts: 90 or 95 percent, or 100, the very end). */
const playedAt = () => { const v = Number(pref('podcasts.playedAt')); return v >= 100 ? Infinity : (v > 0 ? v : 95) / 100; };
const SPEEDS = [0.8, 1, 1.2, 1.5, 1.8, 2, 2.5, 3];
export { SPEEDS };

/** @type {HTMLAudioElement | null} */ let audio = null;
let savedAt = 0;
let lastSaved = -1;
let markedPlayed = false;
let resumeAt = 0;
/** When the episode was paused, for going back a little after a long pause. */
let pausedAt = 0;
const RESUME_AFTER_MS = 60_000;
/** Sleep timer turned off by hand: Settings' timer isn't started again until a pause of a minute or more. */
let sleepOffByHand = false;
const RESUME_BACK_S = 5;
/** Where the next play starts, when it was asked for (a bookmark in Notes). */
let startFrom = /** @type {number | null} */ (null);
let viaRelay = false;
/** Ad-skip memory (10.2.3): the stretch being skipped by hand, the last time heard, and a stretch Undo went back into. */
let run = /** @type {import('./ad-skip.js').Run | null} */ (null);
let runTimer = 0;
let heard = 0;
let spared = /** @type {import('./ad-skip.js').Stretch | null} */ (null);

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

/** A show's own settings (its page): speed, seconds to skip at the start and the end, stretches to skip. @param {{ sourceOptions: string | null } | null} p */
export function showOptions(p) {
  try { return p?.sourceOptions ? JSON.parse(p.sourceOptions) : {}; } catch { return {}; }
}

/** A show's own speed, else the Playback setting's. @param {Playing} p */
function speedFor(p) {
  const o = showOptions(p);
  return Number(o.speed) || Number(pref('playback.speed')) || 1;
}

/** How long the sleep timer fades out for, in seconds (playback.sleepFade). */
const FADE_S = 30;
/**
 * The volume the sleep timer's fade asks for now (the module research, Podcasts quick
 * wins): the last 30 seconds before it stops grow quieter, down to a tenth, by the clock
 * for minutes and by what's left at this speed for the end of the episode. 1 with no
 * timer, before the last 30 seconds, or with the fade off. iPhones and iPads don't let a
 * page set the volume, so there it simply stops, as before.
 * @param {HTMLAudioElement} a
 */
function fadeFor(a) {
  const z = sleep.value;
  if (z == null || pref('playback.sleepFade') === false) return 1;
  const d = length.value || (Number.isFinite(a.duration) ? a.duration : 0);
  const left = z === 'end' ? (d ? (d - a.currentTime) / (a.playbackRate || 1) : Infinity) : (z - Date.now()) / 1000;
  return left >= FADE_S ? 1 : Math.max(0.1, left / FADE_S);
}

/** The audio element now, if any (the tests' handle, window.seymour.media). */
export const mediaElement = () => audio;

function element() {
  if (audio) return audio;
  const a = document.createElement('audio');
  a.preload = 'none';
  a.addEventListener('playing', () => { playing.value = true; waiting.value = false; problem.value = null; tabs?.postMessage({ tab: TAB }); positionState(); });
  // Back a few seconds after a long pause (Settings, Playback, round 19), to pick up the thread.
  a.addEventListener('play', () => {
    const rested = pausedAt && Date.now() - pausedAt >= RESUME_AFTER_MS;
    if (rested && pref('playback.smartResume') !== false && a.currentTime > RESUME_BACK_S) a.currentTime -= RESUME_BACK_S;
    // A sleep timer as you press play (Settings, Playback), unless you turned it off and haven't stopped since.
    if (rested) sleepOffByHand = false;
    const z = Number(pref('playback.sleepDefault'));
    if (sleep.value == null && z && !sleepOffByHand) sleep.value = z < 0 ? 'end' : Date.now() + z * 60_000;
    pausedAt = 0;
  });
  a.addEventListener('pause', () => { playing.value = false; if (!a.ended) pausedAt = Date.now(); save(true); positionState(); });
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
    chapterShown(a.currentTime);
    if (!a.paused) save(false);
    const d = length.value || current.value?.duration || 0;
    if (d && !markedPlayed && a.currentTime / d >= playedAt()) played();
    // A stretch the show skips (ad-skip memory, 10.2.3), when playing on comes into it.
    const s = a.paused ? null : landing(skipsOf(showOptions(current.value)), heard, a.currentTime, d, spared);
    heard = a.currentTime;
    if (s) {
      heard = s.to;
      a.currentTime = s.to;
      say(t('frame.player.skippedStretch', { from: clock(s.from), to: clock(s.to) }), () => { spared = s; seek(s.from); });
      return;
    }
    // The show's outro is skipped: past it, the episode is over.
    const outro = Number(showOptions(current.value).skipOutro) || 0;
    if (outro && d && !a.paused && a.currentTime >= d - outro) { a.pause(); save(true); played(); next(); return; }
    // The sleep timer, fading out over its last 30 seconds; back to full volume once it stops.
    const z = sleep.value;
    if (typeof z === 'number' && Date.now() >= z) { sleep.value = null; a.pause(); a.volume = 1; return; }
    const v = fadeFor(a);
    if (Math.abs(a.volume - v) > 0.01) a.volume = v;
  });
  a.addEventListener('seeked', () => { time.value = a.currentTime; heard = a.currentTime; save(true); positionState(); });
  // Up next plays on, unless Settings, Playback says to stop at the end of each (round 19).
  a.addEventListener('ended', () => { save(true); played(); a.volume = 1; if (current.value) offerDone(current.value.key); if (sleep.value === 'end') { sleep.value = null; return; } if (pref('playback.continue') === false) return; next(); });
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
  if (remembering()) library.change(store.progress(p.key, at, Date.now())).catch(() => {});
}

function played() {
  const p = current.value;
  if (!p || markedPlayed) return;
  markedPlayed = true;
  if (remembering()) library.change(store.markRead(p.key, Date.now())).catch(() => {});
}

/** Loads an item and plays it; one already loaded plays or pauses. @param {string} key */
export async function play(key) {
  const a = element();
  if (current.value?.key === key) { toggle(); return; }
  save(true);
  endRun();
  const p = /** @type {Playing | null} */ (await library.query('player.item', { key }));
  if (!p || !p.audioUrl) { problem.value = t('frame.player.cantPlay'); return; }
  current.value = p;
  problem.value = null;
  markedPlayed = !!p.readAt;
  lastSaved = -1;
  viaRelay = false;
  time.value = resumeAt = startFrom ?? (startAt(p) || Number(showOptions(p).skipIntro) || 0);
  heard = resumeAt;
  spared = null;
  startFrom = null;
  length.value = p.duration ?? 0;
  speed.value = speedFor(p);
  // An episode kept on this device plays from there (Saved, Kept offline).
  const kept = await keptAudio(key);
  if (current.value?.key !== key) return;
  a.src = kept ?? playable(p.audioUrl);
  viaRelay = Boolean(kept);
  a.playbackRate = speed.value;
  waiting.value = true;
  shownChapter = -2;
  metadata(p);
  loadExtras(p);
  // Playing it takes it off Up next.
  library.change(store.queue(key, null)).catch(() => {});
  try { await a.play(); } catch { waiting.value = false; }
}

/** Reads its chapters and transcript; a transcript read once is kept with the episode, and searchable. @param {Playing} p */
async function loadExtras(p) {
  chapters.value = [];
  transcript.value = readTranscript(p.transcript);
  transcriptState.value = transcript.value.length ? 'ready' : p.transcriptUrl ? 'loading' : 'none';
  if (p.chaptersUrl) {
    const r = await fetchText({ url: p.chaptersUrl });
    if (current.value?.key === p.key && r.ok) { chapters.value = parseChapters(r.text); shownChapter = -2; chapterShown(audio?.currentTime ?? 0); }
  }
  if (!transcript.value.length && p.transcriptUrl) {
    const r = await fetchText({ url: p.transcriptUrl });
    if (current.value?.key !== p.key) return;
    const cues = r.ok ? parseTranscript(r.text, r.contentType) : [];
    transcript.value = cues;
    transcriptState.value = cues.length ? 'ready' : 'failed';
    if (cues.length) library.change([{ o: 'set', t: 'Posts', k: p.key, v: { 'PostBodies.Transcript': transcriptLines(cues) } }]).catch(() => {});
  }
}

/** Sets the sleep timer: minutes from now, the end of this episode, or off. @param {number | 'end' | null} v */
export function setSleep(v) {
  sleep.value = typeof v === 'number' ? Date.now() + v * 60_000 : v;
  // A timer changed or turned off mid-fade: back to full volume (the next tick fades again if it's due).
  if (audio) audio.volume = 1;
  sleepOffByHand = v == null;
}

/** Bookmarks this moment, with an optional note. @param {string | null} [note] */
export async function bookmark(note = null) {
  const p = current.value;
  if (!p || !audio) return null;
  const m = store.addMoment({ kind: 'Bookmark', itemKey: p.key, atSeconds: Math.floor(audio.currentTime), note, now: Date.now() });
  await library.change(m.changes);
  return m.key;
}

export function toggle() {
  if (!audio || !current.value) return;
  if (audio.paused) audio.play().catch(() => {}); else audio.pause();
}

/** Plays an episode from a time (a bookmark, a moment): the one playing goes there. @param {string} key @param {number} s */
export async function playFrom(key, s) {
  if (current.value?.key === key) { seek(s); if (!playing.value) toggle(); return; }
  startFrom = s;
  await play(key);
}

export function seek(/** @type {number} */ to) {
  if (!audio || !current.value) return;
  const d = length.value || Infinity;
  audio.currentTime = Math.max(0, Math.min(d - 1, to));
  time.value = audio.currentTime;
}

/** A skip back or on by hand (the buttons, keys, headphones), noted for ad-skip memory. */
export function skip(/** @type {number} */ by) {
  const from = audio?.currentTime ?? 0;
  seek(from + by);
  noteJump(from);
}

/** The slider dragged: a drag past a stretch is a skip too. */
export function scrub(/** @type {number} */ to) {
  const from = audio?.currentTime ?? 0;
  seek(to);
  noteJump(from);
}

/* ------------------------------------------------------------------ ad-skip memory (10.2.3; app/ad-skip.js) */

/** @param {number} from where the jump began */
function noteJump(from) {
  const p = current.value;
  if (!p?.sourceKey || !audio || p.section !== 'podcasts') return;
  const r = jump(run, { key: p.key, show: p.sourceKey, from, to: audio.currentTime, at: Date.now() });
  run = r.run;
  if (r.done) learnFrom(r.done);
  clearTimeout(runTimer);
  if (run) runTimer = setTimeout(endRun, RUN_MS);
}

/** The stretch being skipped is done (a pause in skipping, another episode). */
function endRun() {
  clearTimeout(runTimer);
  const done = run;
  run = null;
  if (done) learnFrom(done);
}

/** @param {import('./ad-skip.js').Run} done */
async function learnFrom(done) {
  if (done.to - done.from < LEAST) return;
  const src = /** @type {{ name: string, options: string | null } | null} */ (await library.query('source.options', { key: done.show }).catch(() => null));
  if (!src) return;
  const all = /** @type {Record<string, import('./ad-skip.js').Skipped[]>} */ ({ ...(pref('podcasts.skipped') ?? {}) });
  const r = learn(all[done.show] ?? [], { from: done.from, to: done.to, ep: done.key, at: done.at }, skipsOf(showOptions({ sourceOptions: src.options })));
  all[done.show] = r.kept;
  await setPref('podcasts.skipped', all);
  const offer = r.offer;
  if (offer) say(t('frame.player.skipOffer', { from: clock(offer.from), to: clock(offer.to), show: src.name }), () => alwaysSkip(done.show, offer), t('frame.player.skipAlways'));
}

/** The show skips this stretch from now on (its page lists it, with Remove). @param {string} show @param {import('./ad-skip.js').Stretch} s */
export async function alwaysSkip(show, s) {
  const src = /** @type {{ name: string, options: string | null } | null} */ (await library.query('source.options', { key: show }));
  if (!src) return;
  const options = showOptions({ sourceOptions: src.options });
  await library.change(store.editSource(show, { options: { ...options, skips: [...skipsOf(options), s].sort((a, b) => a.from - b.from) } }));
  // The episode playing skips it too, the next time round (read each moment from what's loaded).
  const p = current.value;
  if (p?.sourceKey === show) p.sourceOptions = /** @type {{ options: string | null } | null} */ (await library.query('source.options', { key: show }))?.options ?? p.sourceOptions;
  say(t('frame.player.skipSet', { show: src.name }));
}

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

/** The chapter playing at a time: the last to start at or before it, or -1 before the first. @param {Chapter[]} list @param {number} at */
export function chapterIndex(list, at) {
  let i = -1;
  for (let n = 0; n < list.length && list[n].at <= at + 0.25; n += 1) i = n;
  return i;
}

/** The chapter the lock screen shows (-2: none shown yet), so it changes only when the chapter does. */
let shownChapter = -2;

/**
 * What the lock screen, headphones and the car show: the episode, or inside a chapter the
 * chapter's title over the episode's (with its picture, if it has one). Where the browser
 * takes a chapter list (MediaMetadata's chapterInfo, Chrome), the whole list goes with it.
 * @param {Playing} p @param {Chapter | null} [ch]
 */
function metadata(p, ch = null) {
  const ms = navigator.mediaSession;
  if (!ms || typeof MediaMetadata !== 'function') return;
  const art = ch?.image ?? p.imageUrl;
  /** @type {any} */ const init = { title: ch?.title || p.title, artist: ch?.title ? p.title : (p.sourceName ?? ''), album: p.sourceName ?? '', artwork: art ? [{ src: art, sizes: '512x512' }] : [] };
  const list = chapters.value;
  if (list.length) init.chapterInfo = list.map((c) => ({ title: c.title, startTime: c.at, artwork: c.image ? [{ src: c.image, sizes: '512x512' }] : [] }));
  try { ms.metadata = new MediaMetadata(init); } catch { ms.metadata = new MediaMetadata({ title: init.title, artist: init.artist, album: init.album }); }
}

/** Keeps the lock screen on the chapter playing. @param {number} at */
function chapterShown(at) {
  const p = current.value;
  if (!p || !chapters.value.length) return;
  const i = chapterIndex(chapters.value, at);
  if (i === shownChapter) return;
  shownChapter = i;
  metadata(p, chapters.value[i] ?? null);
}

/**
 * Previous on headphones, a car or the lock screen: back to the start of this chapter, or to
 * the one before when it has only just begun; without chapters, back by the skip length.
 */
export function previous() {
  const a = audio;
  if (!a) return;
  const list = chapters.value;
  const i = chapterIndex(list, a.currentTime);
  if (i < 0) { skip(-back()); return; }
  seek(a.currentTime - list[i].at > 3 || i === 0 ? list[i].at : list[i - 1].at);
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
    ['previoustrack', () => { previous(); }],
  ];
  for (const [action, fn] of handlers) { try { ms.setActionHandler(action, fn); } catch { /* not supported here */ } }
}

/** The skip lengths, from the Playback settings. */
export const back = () => Number(pref('playback.back')) || 15;
export const forward = () => Number(pref('playback.forward')) || 30;
