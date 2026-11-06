// The overlay on screen (3.10.5; docs/screens.md, "The players"): a dialog over the
// screen, modal while full, so the rest of the page waits and Escape shrinks it; the
// corner mini player as the same dialog, not modal, so you can carry on underneath. The
// frame inside never moves, so playing never restarts; only the dialog's size changes.

import { useEffect, useRef } from 'preact/hooks';
import { t } from '../../core/catalog.js';
import { setting, setSetting } from '../../core/settings.js';
import { Icon } from '../../app/components/Icon.jsx';
import { video, mode, playerState, problem, said, src, STATE, setFrame, frameLoaded, step, neighbor, minimize, expand, toggle, close, command, chapters, marks, inMark, skipMark, seekTo, time, length } from './overlay.js';
import { chapterAt, stamp } from './chapters.js';

const SIZES = ['small', 'medium', 'large'];

/** @param {{ label: string, icon: string, onClick: () => unknown, disabled?: boolean }} props */
function Tool({ label, icon, onClick, disabled = false }) {
  return <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}><Icon name={icon} /></button>;
}

export default function Overlay() {
  const v = video.value;
  const m = mode.value;
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const title = useRef(/** @type {HTMLHeadingElement | null} */ (null));
  const size = SIZES.includes(String(setting('youtube_player_size'))) ? String(setting('youtube_player_size')) : 'medium';
  // The dialog follows the mode: modal while full (focus moves to its title), not modal as
  // the mini player, closed with nothing loaded.
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const modal = d.open && d.matches(':modal');
    if (m === 'full') {
      if (d.open && !modal) d.close();
      if (!d.open) d.showModal();
      title.current?.focus();
    } else if (m === 'mini') {
      if (modal) d.close();
      if (!d.open) d.show();
    } else if (d.open) d.close();
  }, [m, v?.key]);
  const playing = playerState.value === STATE.playing;
  const full = m === 'full';
  return (
    <dialog ref={ref} class={`video video--${full ? 'full' : 'mini'} video--${size}`} aria-labelledby="video-title"
      onCancel={(e) => { e.preventDefault(); minimize(); }}
      onKeyDown={(e) => { if (e.key === 'Escape' && full) { e.preventDefault(); e.stopPropagation(); minimize(); } }}
      onClick={(e) => { if (full && e.target === ref.current) minimize(); }}>
      <div class="video__box">
        <div class="video__bar">
          <h2 class="label video__title" id="video-title" tabIndex={-1} ref={title}>{v?.name ?? ''}</h2>
          {full ? (
            <span class="video__tools">
              <Tool label={t('video.previous')} icon="previous" disabled={!neighbor(-1)} onClick={() => step(-1)} />
              <Tool label={t('video.next')} icon="next" disabled={!neighbor(1)} onClick={() => step(1)} />
              <span class="sy-select video__size">
                <select class="label" aria-label={t('video.size')} title={t('video.size')} value={size} onChange={(e) => setSetting('youtube_player_size', /** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
                  {SIZES.map((s) => <option key={s} value={s}>{t(`settings.youtube_player_size.${s}`)}</option>)}
                </select>
                <Icon name="down" />
              </span>
              <Tool label={t('video.copyLink')} icon="share" onClick={async () => { if (v) { await navigator.clipboard?.writeText(v.url).catch(() => {}); said.value = t('video.copied'); } }} />
              {v && <a class="sy-btn sy-btn--quiet sy-btn--icon" href={v.url} target="_blank" rel="noopener noreferrer" aria-label={t('video.openOnYouTube')} title={t('video.openOnYouTube')} onClick={() => command('pauseVideo')}><Icon name="external" /></a>}
              <Tool label={t('video.mini')} icon="down" onClick={minimize} />
            </span>
          ) : (
            <span class="video__tools">
              <Tool label={playing ? t('video.pause') : t('video.play')} icon={playing ? 'pause' : 'play'} onClick={toggle} />
              <Tool label={t('video.expand')} icon="up" onClick={expand} />
            </span>
          )}
          <Tool label={t('video.close')} icon="close" onClick={close} />
        </div>
        <div class="video__frame">
          {src.value && (
            <iframe ref={setFrame} src={src.value} title={t('video.frame', { name: v?.name ?? '' })} onLoad={frameLoaded}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerpolicy="strict-origin" />
          )}
        </div>
        {full && marks.value.length > 0 && length.value > 0 && (
          // Where the marked parts are (3.10.11): a picture only; the Skip button below acts on them.
          <div class="video__segments" aria-hidden="true" title={t('video.segments')}>
            {marks.value.map((s) => <span key={`${s.category}${s.start}`} class={`video__segment video__segment--${s.category}`} style={`left:${(s.start / length.value) * 100}%;width:${Math.max(0.5, ((s.end - s.start) / length.value) * 100)}%`} />)}
          </div>
        )}
        {((full && chapters.value.length !== 0) || inMark.value) && (
          <div class="video__below">
            {full && chapters.value.length > 0 && (
              <label class="caption video__chapters">
                <span>{t('video.chapter')}</span>
                <span class="sy-select">
                  <select class="label" value={String(Math.max(0, chapterAt(chapters.value, time.value)))} onChange={(e) => { const c = chapters.value[Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value)]; if (c) seekTo(c.start); }}>
                    {chapters.value.map((c, i) => <option key={c.start} value={String(i)}>{`${stamp(c.start)} ${c.title}`}</option>)}
                  </select>
                  <Icon name="down" />
                </span>
              </label>
            )}
            {inMark.value && <button class="sy-btn label video__skip" type="button" onClick={skipMark}>{t('video.skipThis', { what: t(`video.category.${inMark.value.category}`) })}</button>}
          </div>
        )}
        {problem.value && v && (
          <p class="caption video__problem" role="alert">{problem.value} <a href={v.url} target="_blank" rel="noopener noreferrer">{t('video.openOnYouTube')}</a></p>
        )}
        <span class="sy-visually-hidden" role="status">{said.value}</span>
      </div>
    </dialog>
  );
}
