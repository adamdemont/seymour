// The shared audio player on screen (docs/screens.md, "The players"; core/player.js holds
// the playing): the bar docked at the bottom of every screen once something plays, and
// the panel in the reader's Episode slot. Both are regions with their own tab stops; the
// position slider says where you are in words; "Finished" and "Playing the next episode"
// are announced politely (docs/flows.md, "Reading: the player").

import { t } from '@core/catalog.js';
import { proxyImage } from '@security/sanitize.js';
import { setting } from '@core/settings.js';
import { imageProxyOn } from '@core/services.js';
import { current, playing, waiting, time, duration, options, chapters, problem, said, extras, load, toggle, skip, seek, setSpeed, chapterStep, close } from '@core/player.js';
import { clock, spoken, length, startAt, chapterAt } from '@core/playback.js';
import { useState } from 'preact/hooks';
import { Icon } from './Icon.jsx';

const SPEEDS = [50, 75, 90, 100, 110, 125, 150, 175, 200, 250, 300];

/** Where the open episode lives in the lists, so its title opens it. */
const hrefOf = (/** @type {string} */ key) => `/items/type/Episode/${encodeURIComponent(key)}`;

/** @param {{ id: string }} props */
function Speed({ id }) {
  const value = options.value.speed;
  const list = SPEEDS.includes(value) ? SPEEDS : [...SPEEDS, value].sort((a, b) => a - b);
  return (
    <span class="sy-select player__speed">
      <select id={id} class="label" aria-label={t('player.speed')} title={t('player.speed')} value={String(value)} onChange={(e) => setSpeed(Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value))}>
        {list.map((p) => <option key={p} value={String(p)}>{t('player.speedValue', { n: p / 100 })}</option>)}
      </select>
      <Icon name="down" />
    </span>
  );
}

/**
 * Play and pause, the skips, the position with its times, and the speed. While the
 * position slider has focus it holds still, moving only as you move it, so a screen
 * reader says the position when asked rather than every second (docs/flows.md).
 * @param {{ id: string }} props
 */
function Controls({ id }) {
  const n = Number(setting('skip_seconds')) || 30;
  const [held, setHeld] = useState(/** @type {number | null} */ (null));
  const at = held ?? time.value;
  const total = duration.value || current.value?.duration || 0;
  return (
    <div class="player__controls">
      <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('player.back', { n })} title={t('player.back', { n })} onClick={() => skip(-1)}><Icon name="rotate-back" /></button>
      <button class="sy-btn sy-btn--primary sy-btn--icon player__play" type="button" aria-label={playing.value ? t('player.pause') : t('player.play')} title={playing.value ? t('player.pause') : t('player.play')} onClick={toggle}><Icon name={playing.value ? 'pause' : 'play'} /></button>
      <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('player.forward', { n })} title={t('player.forward', { n })} onClick={() => skip(1)}><Icon name="rotate-forward" /></button>
      <span class="meta sy-num player__time" aria-hidden="true">{clock(at)}</span>
      <input id={`${id}-seek`} class="player__seek" type="range" min="0" max={String(Math.max(1, Math.floor(total)))} step="1" value={String(Math.floor(at))}
        aria-label={t('player.seek')} title={t('player.seek')} aria-valuetext={total ? t('player.position', { at: spoken(at), of: spoken(total) }) : spoken(at)}
        onFocus={() => setHeld(Math.floor(time.value))} onBlur={() => setHeld(null)}
        onInput={(e) => { const v = Number(/** @type {HTMLInputElement} */ (e.currentTarget).value); seek(v); setHeld(v); }} />
      <span class="meta sy-num player__time" aria-hidden="true">{total ? clock(total) : ''}</span>
      <Speed id={`${id}-speed`} />
    </div>
  );
}

/** The chapter playing, with the steps to the one before and after. */
function ChapterNow() {
  const list = chapters.value;
  if (!list.length) return null;
  const i = chapterAt(list, time.value);
  return (
    <span class="player__chapter">
      <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('player.chapterPrevious')} title={t('player.chapterPrevious')} onClick={() => chapterStep(-1)}><Icon name="previous" /></button>
      <span class="caption muted player__chapterName">{i >= 0 ? t('player.chapter', { n: i + 1, title: list[i].title }) : t('player.chapters', { n: list.length })}</span>
      <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('player.chapterNext')} title={t('player.chapterNext')} onClick={() => chapterStep(1)}><Icon name="next" /></button>
    </span>
  );
}

/** The bar docked at the bottom of every screen once something plays. */
export function PlayerBar() {
  const item = current.value;
  if (!item) return null;
  const small = options.value.size === 'small';
  const Extras = extras.value;
  const proxy = imageProxyOn();
  const art = item.image ? (proxy ? proxyImage('')(item.image) : item.image) : null;
  return (
    <section class={`player${small ? ' player--small' : ''}`} aria-label={t('player.label')} aria-busy={waiting.value ? 'true' : 'false'}>
      <div class="player__about">
        {art && !small && <img class="player__art" src={art} alt="" width="40" height="40" referrerpolicy="no-referrer" />}
        <span class="player__titles">
          <a class="label player__title" href={hrefOf(item.key)}>{item.name}</a>
          {item.feedName && <span class="caption muted player__feed">{item.feedName}</span>}
        </span>
        {!small && <ChapterNow />}
        <span class="toolbar__gap" />
        {Extras && <Extras item={item.row} />}
        <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('player.close')} title={t('player.close')} onClick={close}><Icon name="close" /></button>
      </div>
      <Controls id="player-bar" />
      {problem.value && <p class="caption player__problem" role="status">{problem.value}</p>}
      <span class="sy-visually-hidden" role="status">{said.value}</span>
    </section>
  );
}

/**
 * The player in the reader's Episode slot (3.5.1, 0.7.27): the live controls when this
 * episode is the one loaded; otherwise Play (or Resume at its place) and Start from the
 * beginning.
 * @param {{ item: any }} props
 */
export function PlayerPanel({ item }) {
  const here = current.value?.key === item.key;
  const total = (here ? duration.value : 0) || item.duration || 0;
  if (here) {
    return (
      <div class="player-panel" role="group" aria-label={t('player.here')}>
        <Controls id="player-panel" />
        <div class="player-panel__foot">
          <ChapterNow />
          {time.value > 5 && <button class="sy-btn sy-btn--link label" type="button" onClick={() => seek(startAt(item, { from: 'start', skipStart: options.value.skipStart }))}>{t('player.fromStart')}</button>}
          {problem.value && <span class="caption player__problem" role="status">{problem.value}</span>}
        </div>
      </div>
    );
  }
  const resumeAt = setting('resume_playback') !== false && item.position > 0 ? item.position : 0;
  return (
    <div class="player-panel" role="group" aria-label={t('player.here')}>
      <div class="player__controls">
        <button class="sy-btn sy-btn--primary label" type="button" onClick={() => load(item.key, { play: true, from: 'resume' })}>
          <Icon name="play" />{resumeAt ? t('player.resumeAt', { at: clock(resumeAt) }) : t('player.play')}
        </button>
        {resumeAt > 0 && <button class="sy-btn sy-btn--link label" type="button" onClick={() => load(item.key, { play: true, from: 'start' })}>{t('player.fromStart')}</button>}
        <span class="toolbar__gap" />
        {total > 0 && <span class="meta sy-num">{resumeAt ? t('player.left', { length: length(total - resumeAt) }) : length(total)}</span>}
      </div>
    </div>
  );
}

/**
 * The resume marker in lists (0.7.27): how far through a part-played episode is.
 * @param {{ position: number | null, duration: number | null }} props
 */
export function ResumeMarker({ position, duration: total }) {
  if (!position || position <= 0) return null;
  const pct = total ? Math.min(100, Math.max(2, Math.round((position / total) * 100))) : 0;
  const label = total ? t('player.marker', { at: length(position), of: length(total) }) : t('player.markerAt', { at: length(position) || clock(position) });
  return (
    <span class="resume" role="img" aria-label={label} title={label}>
      <span class="resume__bar" style={{ '--played': `${pct || 50}%` }} />
    </span>
  );
}
