// A video's part of the reader (3.10.1): its poster, which plays it in the overlay (where
// it stopped, or from the start), its length and kind, and Open on YouTube. Opened by a
// tap or a key, a YouTube video plays at once in the overlay (Start playing immediately);
// a Vimeo or PeerTube video opens on its own site. With DeArrow's title on screen, YouTube's
// own is said here (3.10.8).

import { useEffect } from 'preact/hooks';
import { t } from '../../core/catalog.js';
import { setting } from '../../core/settings.js';
import { imageProxyOn } from '../../core/services.js';
import { floating } from '../../core/player.js';
import { shownAs, imageOf } from '../../core/shown.js';
import { clock } from '../../core/playback.js';
import { dataSaving } from '../../core/offline.js';
import { proxyImage } from '../../security/sanitize.js';
import { Icon } from '../../app/components/Icon.jsx';
import Overlay from './Overlay.jsx';
import { video, open, command } from './overlay.js';
import { videoIdOf, watchUrl } from './ids.js';
import { brand } from './lists.js';

const siteOf = (/** @type {string} */ url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };

/** @param {{ item: any }} props */
export default function VideoPart({ item }) {
  const id = videoIdOf(item);
  // The overlay joins the frame the first time a video is opened.
  useEffect(() => { if (!floating.value) floating.value = Overlay; }, []);
  useEffect(() => { if (id) brand([item]); }, [item.key]);
  useEffect(() => {
    if (!id || video.peek()?.key === item.key) return;
    const active = typeof navigator !== 'undefined' && navigator.userActivation ? navigator.userActivation.isActive : true;
    if (active && setting('youtube_start_immediately') !== false && !dataSaving.value) open(item, { play: true, full: true });
  }, [item.key]);
  const here = video.value?.key === item.key;
  const resumeAt = setting('resume_playback') !== false && item.position > 0 && !(item.duration && item.position >= item.duration - 5) ? item.position : 0;
  const picture = setting('show_images') !== false ? imageOf(item) : null;
  const src = picture ? (imageProxyOn() ? proxyImage('')(picture) : picture) : null;
  const original = shownAs.value.get(item.key)?.name ? item.name : null;
  const poster = (
    <>
      {src && <img class="video-part__image" src={src} alt="" referrerpolicy="no-referrer" />}
      <span class="video-part__play"><Icon name={id ? 'play' : 'external'} /></span>
      {item.duration > 0 && <span class="caption sy-num video-part__length" aria-hidden="true">{clock(item.duration)}</span>}
    </>
  );
  const label = resumeAt ? t('video.resumeAt', { at: clock(resumeAt) }) : t('video.playIt');
  const site = item.url ? t('video.openOn', { site: siteOf(item.url) }) : '';
  // A YouTube video plays in the overlay; a video elsewhere opens on its own site.
  let play = null;
  let away = null;
  if (id) {
    play = <button class="video-part__poster" type="button" title={label} onClick={() => open(item, { play: true, full: true })}><span class="sy-visually-hidden">{label}</span>{poster}</button>;
    away = <a class="sy-btn label" href={watchUrl(id)} target="_blank" rel="noopener noreferrer" onClick={() => { if (here) command('pauseVideo'); }}><Icon name="external" />{t('video.openOnYouTube')}</a>;
  } else if (item.url) {
    play = <a class="video-part__poster" href={item.url} target="_blank" rel="noopener noreferrer" title={site}><span class="sy-visually-hidden">{site}</span>{poster}</a>;
    away = <a class="sy-btn label" href={item.url} target="_blank" rel="noopener noreferrer"><Icon name="external" />{site}</a>;
  }
  return (
    <div class="video-part">
      {play}
      <div class="video-part__actions">
        {id && resumeAt > 0 && <button class="sy-btn sy-btn--link label" type="button" onClick={() => open(item, { play: true, full: true, from: 'start' })}>{t('player.fromStart')}</button>}
        {item.videoKind && <span class="caption video-kind">{t(`items.videoKind.${item.videoKind}`)}</span>}
        <span class="toolbar__gap" />
        {away}
      </div>
      {original && <p class="caption muted video-part__original">{t('video.original', { title: original })}</p>}
    </div>
  );
}
