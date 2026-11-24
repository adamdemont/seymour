// A video's player (modules/videos.md, The player): the platform's own embedded player,
// played inside Seymour and following the platform's rules. YouTube plays from
// youtube-nocookie.com, which the page's policy allows as a frame; Seymour talks to it
// with the messages its embed understands (no YouTube script runs on Seymour's page): it
// hears the time and state, keeps where you are every five seconds as seconds into the
// video (and it syncs), starts where you left off at the speed Settings says, marks it
// watched at 90 percent (or as Settings says), and at the end plays the next video in Up next
// (unless Settings, or the data saver on mobile data, says not to). Starting a video pauses anything playing in
// the audio player. Other platforms open on their own site for now.

import { useEffect, useMemo, useRef } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { navigate } from './router.js';
import { current as audioCurrent, playing as audioPlaying, toggle as audioToggle, SPEEDS, back, forward } from './player.js';
import { nextSpeed } from './player-keys.js';
import { singleKeys } from './rows.js';
import { Icon } from './Icon.jsx';
import { pref } from './prefs.js';
import { say } from './toast.jsx';
import { offerDone } from './favorites.jsx';
import { online } from './app-shell.js';
import { speedFor, watchedFraction, playsOn, captionParams } from './video-settings.js';
import { remembering } from './history-pause.js';

/** Where the video showing is, in seconds, for its chapters. */
export const videoTime = signal(0);
/** The embed showing, for seeking from outside it. */
let shownFrame = /** @type {HTMLIFrameElement | null} */ (null);
/** Goes to a time in the video showing. @param {number} s */
export function videoSeek(s) {
  shownFrame?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'seekTo', args: [s, true] }), '*');
  videoTime.value = s;
}

/** The segments SponsorBlock's community marked as sponsor reads in a YouTube video (11.3.2), through the relay. @param {string} id */
async function sponsorSegments(id) {
  try {
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id)))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const r = await fetch(`/api/svc/sponsorblock/segments?prefix=${hash.slice(0, 4)}`, { credentials: 'omit', headers: { accept: 'application/json' } });
    if (!r.ok) return [];
    const all = /** @type {any[]} */ (await r.json());
    const mine = all.find((v) => v.videoID === id);
    return /** @type {[number, number][]} */ ((/** @type {any[]} */ (mine?.segments ?? [])).filter((x) => x.category === 'sponsor' && Array.isArray(x.segment)).map((x) => x.segment));
  } catch { return []; }
}

const SAVE_EVERY = 5_000;
const ORIGINS = new Set(['https://www.youtube-nocookie.com', 'https://www.youtube.com']);

/** Where a video starts: where you were, a few seconds back, unless you'd finished. @param {any} v */
export function videoStart(v) {
  const at = v.progress ?? 0;
  const d = v.videoDuration ?? 0;
  if (!at || v.readAt || (d && at >= d - 10)) return 0;
  return Math.max(0, at - 3);
}

/** The embed's address for a video, starting where you were. @param {any} v */
function srcFor(v) {
  const start = videoStart(v);
  const origin = typeof location !== 'undefined' ? location.origin : '';
  // Captions from the start, in your language, when Settings, Sections, Videos says so (11.12).
  const cc = captionParams(pref('videos.captions'), pref('videos.captionsLang'), typeof navigator !== 'undefined' ? navigator.language : 'en');
  const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.videoId)}?enablejsapi=1&rel=0&playsinline=1&autoplay=1${start ? `&start=${Math.floor(start)}` : ''}${cc}&origin=${encodeURIComponent(origin)}`;
  return src;
}

/** The video's page on its platform. @param {any} v */
export function platformUrl(v) {
  if (v.platform === 'YouTube') return `https://www.youtube.com/watch?v=${encodeURIComponent(v.videoId)}`;
  return v.url;
}

/**
 * @param {{ v: any, nextKey: string | null }} props v: player.item's row; nextKey: what plays after it
 */
export function VideoPlayer({ v, nextKey }) {
  const frame = useRef(/** @type {HTMLIFrameElement | null} */ (null));
  useEffect(() => {
    if (v.platform !== 'YouTube') return undefined;
    // Video and audio take turns.
    if (audioCurrent.value && audioPlaying.value) audioToggle();
    let latest = videoStart(v);
    let saved = latest;
    let savedAt = 0;
    let watched = !!v.readAt;
    let length = v.videoDuration ?? 0;
    shownFrame = frame.current;
    videoTime.value = latest;
    /** @type {[number, number][]} */ let skips = [];
    if (pref('videos.sponsorBlock')) sponsorSegments(v.videoId).then((x) => { skips = x; });
    let skippedAt = -1;
    let state = -1; // the embed's: 1 playing, 2 paused
    let rate = 1;
    let captions = Boolean(pref('videos.captions'));
    // The speed Settings says, asked of the embed once it plays.
    let sped = false;
    const send = (/** @type {any} */ msg) => frame.current?.contentWindow?.postMessage(JSON.stringify(msg), '*');
    const save = (/** @type {boolean} */ now) => {
      if (Math.floor(latest) === Math.floor(saved) || latest < 1) return;
      if (!now && Date.now() - savedAt < SAVE_EVERY) return;
      saved = latest;
      savedAt = Date.now();
      if (remembering()) library.change(store.progress(v.key, Math.floor(latest), Date.now())).catch(() => {});
    };
    const onMessage = (/** @type {MessageEvent} */ e) => {
      if (!ORIGINS.has(e.origin) || e.source !== frame.current?.contentWindow) return;
      let data;
      try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
      const info = data?.info;
      if (data?.event === 'infoDelivery' && info) {
        if (Number.isFinite(info.duration) && info.duration > 0) length = info.duration;
        if (Number.isFinite(info.currentTime)) {
          latest = info.currentTime;
          videoTime.value = latest;
          save(false);
          // A sponsor read the community marked: skipped, once each.
          const seg = skips.find(([a, b]) => a <= latest && latest < b - 0.5);
          if (seg && skippedAt !== seg[0]) { skippedAt = seg[0]; send({ event: 'command', func: 'seekTo', args: [seg[1], true] }); say(t('frame.videos.skippedSponsor')); }
        }
        if (!watched && length && latest / length >= watchedFraction(pref('videos.watchedAt'))) { watched = true; if (remembering()) library.change(store.markRead(v.key, Date.now())).catch(() => {}); }
        if (Number.isFinite(info.playerState)) state = info.playerState;
        if (Number.isFinite(info.playbackRate)) rate = info.playbackRate;
        if (info.playerState === 1 && !sped) {
          sped = true;
          const s = speedFor(pref('videos.speed'), pref('playback.speed'));
          if (s !== 1 && s !== rate) { rate = s; send({ event: 'command', func: 'setPlaybackRate', args: [s] }); }
        }
        if (info.playerState === 1 && audioCurrent.value && audioPlaying.value) audioToggle();
        if (info.playerState === 0) {
          save(true);
          offerDone(v.key);
          if (!watched) { watched = true; if (remembering()) library.change(store.markRead(v.key, Date.now())).catch(() => {}); }
          // Up next plays on, unless Settings says to stop at the end of each (Playback, round 19, or
          // Videos' own), or the data saver says not on mobile data (11.3.3).
          if (nextKey && playsOn({ autoplay: pref('videos.autoplay'), playbackContinue: pref('playback.continue'), dataSaver: pref('videos.dataSaver'), connection: /** @type {any} */ (navigator).connection })) { library.change(store.queue(nextKey, null)).catch(() => {}); navigate(`/videos/item/${encodeURIComponent(nextKey)}`, { replace: true }); }
        }
      }
    };
    addEventListener('message', onMessage);
    // The player's keys (0.15.2) while focus is on the page; inside the embed, YouTube's own.
    const go = (/** @type {number} */ to) => { latest = Math.max(0, length ? Math.min(length, to) : to); send({ event: 'command', func: 'seekTo', args: [latest, true] }); videoTime.value = latest; };
    /** @type {Record<string, () => void>} */
    const acts = {
      k: () => send({ event: 'command', func: state === 1 ? 'pauseVideo' : 'playVideo', args: [] }),
      j: () => go(latest - back()), l: () => go(latest + forward()), ArrowLeft: () => go(latest - 5), ArrowRight: () => go(latest + 5),
      '<': () => { rate = nextSpeed(SPEEDS, rate, -1); send({ event: 'command', func: 'setPlaybackRate', args: [rate] }); say(t('frame.videos.speed', { speed: rate })); },
      '>': () => { rate = nextSpeed(SPEEDS, rate, 1); send({ event: 'command', func: 'setPlaybackRate', args: [rate] }); say(t('frame.videos.speed', { speed: rate })); },
      f: () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else frame.current?.requestFullscreen?.().catch(() => {}); },
      c: () => { captions = !captions; send({ event: 'command', func: captions ? 'loadModule' : 'unloadModule', args: ['captions'] }); },
    };
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
      const el = /** @type {HTMLElement | null} */ (e.target);
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.key === ' ' && el?.closest?.('button, a, summary, [role="button"]')) return;
      if (e.key.length === 1 && e.key !== ' ' && !singleKeys()) return;
      const act = acts[e.key === ' ' ? 'k' : e.key];
      if (!act) return;
      e.preventDefault();
      act();
    };
    addEventListener('keydown', onKey);
    // The embed tells its state only once something asks it to listen.
    const hello = () => send({ event: 'listening', id: 1, channel: 'widget' });
    const el = frame.current;
    el?.addEventListener('load', hello);
    const timer = setInterval(hello, 2000);
    const hidden = () => { if (document.visibilityState === 'hidden') save(true); };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      if (shownFrame === frame.current) shownFrame = null;
      save(true);
      removeEventListener('message', onMessage);
      removeEventListener('keydown', onKey);
      el?.removeEventListener('load', hello);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [v.key, nextKey]);

  // The embed's address is made once per video. Saving where you are changes the video's
  // row every few seconds; a new start time in the address would reload the embed, which
  // then played its first seconds over and over.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const src = useMemo(() => srcFor(v), [v.key]);
  if (v.platform !== 'YouTube') {
    return (
      <div class="fr-video fr-video--elsewhere">
        <p>{t('frame.videos.elsewhere', { platform: v.platform ?? '' })}</p>
        <a class="fr-btn fr-btn--primary" href={platformUrl(v)} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Icon name="ext" />{t('frame.videos.openOn', { platform: v.platform ?? '' })}</a>
      </div>
    );
  }
  // Offline, the embed would show the browser's own error page: say why instead, and bring
  // the player back as soon as the connection does (polish pass, November 21).
  if (!online.value) {
    return (
      <div class="fr-video fr-video--elsewhere" role="note">
        <p>{t('frame.videos.offline')}</p>
      </div>
    );
  }
  return (
    <div class="fr-video">
      <iframe ref={frame} key={v.key} src={src} title={t('frame.videos.playerTitle', { title: v.title })}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" />
    </div>
  );
}
