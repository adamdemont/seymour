// A video's player (modules/videos.md, The player): the platform's own embedded player,
// played inside Seymour and following the platform's rules. YouTube plays from
// youtube-nocookie.com, which the page's policy allows as a frame; Seymour talks to it
// with the messages its embed understands (no YouTube script runs on Seymour's page): it
// hears the time and state, keeps where you are every five seconds as seconds into the
// video (and it syncs), starts where you left off, marks it watched at 90 percent, and at
// the end plays the next video in Up next. Starting a video pauses anything playing in
// the audio player. Other platforms open on their own site for now.

import { useEffect, useRef } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { navigate } from './router.js';
import { current as audioCurrent, playing as audioPlaying, toggle as audioToggle } from './player.js';
import { Icon } from './Icon.jsx';

const WATCHED_AT = 0.9;
const SAVE_EVERY = 5_000;
const ORIGINS = new Set(['https://www.youtube-nocookie.com', 'https://www.youtube.com']);

/** Where a video starts: where you were, a few seconds back, unless you'd finished. @param {any} v */
export function videoStart(v) {
  const at = v.progress ?? 0;
  const d = v.videoDuration ?? 0;
  if (!at || v.readAt || (d && at >= d - 10)) return 0;
  return Math.max(0, at - 3);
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
    const send = (/** @type {any} */ msg) => frame.current?.contentWindow?.postMessage(JSON.stringify(msg), '*');
    const save = (/** @type {boolean} */ now) => {
      if (Math.floor(latest) === Math.floor(saved) || latest < 1) return;
      if (!now && Date.now() - savedAt < SAVE_EVERY) return;
      saved = latest;
      savedAt = Date.now();
      library.change(store.progress(v.key, Math.floor(latest), Date.now())).catch(() => {});
    };
    const onMessage = (/** @type {MessageEvent} */ e) => {
      if (!ORIGINS.has(e.origin) || e.source !== frame.current?.contentWindow) return;
      let data;
      try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
      const info = data?.info;
      if (data?.event === 'infoDelivery' && info) {
        if (Number.isFinite(info.duration) && info.duration > 0) length = info.duration;
        if (Number.isFinite(info.currentTime)) { latest = info.currentTime; save(false); }
        if (!watched && length && latest / length >= WATCHED_AT) { watched = true; library.change(store.markRead(v.key, Date.now())).catch(() => {}); }
        if (info.playerState === 1 && audioCurrent.value && audioPlaying.value) audioToggle();
        if (info.playerState === 0) {
          save(true);
          if (!watched) { watched = true; library.change(store.markRead(v.key, Date.now())).catch(() => {}); }
          if (nextKey) { library.change(store.queue(nextKey, null)).catch(() => {}); navigate(`/videos/item/${encodeURIComponent(nextKey)}`, { replace: true }); }
        }
      }
    };
    addEventListener('message', onMessage);
    // The embed tells its state only once something asks it to listen.
    const hello = () => send({ event: 'listening', id: 1, channel: 'widget' });
    const el = frame.current;
    el?.addEventListener('load', hello);
    const timer = setInterval(hello, 2000);
    const hidden = () => { if (document.visibilityState === 'hidden') save(true); };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      save(true);
      removeEventListener('message', onMessage);
      el?.removeEventListener('load', hello);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [v.key, nextKey]);

  if (v.platform !== 'YouTube') {
    return (
      <div class="fr-video fr-video--elsewhere">
        <p>{t('frame.videos.elsewhere', { platform: v.platform ?? '' })}</p>
        <a class="fr-btn fr-btn--primary" href={platformUrl(v)} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Icon name="ext" />{t('frame.videos.openOn', { platform: v.platform ?? '' })}</a>
      </div>
    );
  }
  const start = videoStart(v);
  const origin = typeof location !== 'undefined' ? location.origin : '';
  const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.videoId)}?enablejsapi=1&rel=0&playsinline=1&autoplay=1${start ? `&start=${Math.floor(start)}` : ''}&origin=${encodeURIComponent(origin)}`;
  return (
    <div class="fr-video">
      <iframe ref={frame} key={v.key} src={src} title={t('frame.videos.playerTitle', { title: v.title })}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
    </div>
  );
}
