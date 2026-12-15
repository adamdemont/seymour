// The full player (/player; modules/podcasts.md, The full player) and Up next (/queue).
// The player: artwork, title and show, a scrubber with the time gone and left, back, play
// and forward, speed, Mark played, Favorite and the episode's page; then Up next, one list
// for everything playable, in your order: play one, move it up or down, take it off.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { TaskFromMoment } from '../AddTask.jsx';
import { atTime } from '@core/media-text.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { route, href } from '../router.js';
import { current, playing, waiting, time, length, problem, toggle, skip, seek, scrub, play, setSpeed, speed, SPEEDS, back, forward, clock, dequeue, reorder, chapters, transcript, transcriptState, sleep, setSleep, bookmark } from '../player.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { pref } from '../prefs.js';
import { say } from '../toast.jsx';
import { ClipPanel } from '../ClipPanel.jsx';
import { usePlayerKeys, nextSpeed } from '../player-keys.js';

/** Up next, everything in it. */
export function UpNextList() {
  const list = /** @type {any[]} */ (useQuery('upnext.list').result.value ?? []);
  if (!list.length) return (
    <Empty title={t('frame.upnext.empty')} text={t('frame.upnext.emptyText')}>
      <div class="fr-toolbar fr-empty__actions">
        <a class="fr-btn" href={href('/podcasts')}><Icon name="podcasts" />{t('frame.section.podcasts')}</a>
        <a class="fr-btn" href={href('/videos')}><Icon name="videos" />{t('frame.section.videos')}</a>
      </div>
    </Empty>
  );
  const total = list.reduce((n, x) => n + Math.max(0, (x.duration ?? 0) - (x.progress ?? 0)), 0);
  return (
    <section aria-labelledby="fr-upnext-title" class="fr-upnext">
      <div class="fr-upnext__head">
        <h2 class="fr-label" id="fr-upnext-title">{t('frame.upnext.title')}</h2>
        <span class="fr-muted">{t('frame.upnext.sub', { n: list.length, time: clock(total) })}</span>
      </div>
      <ol class="fr-rows">
        {list.map((x, i) => (
          <li key={x.key} class="fr-rows__row">
            <span class="fr-muted fr-num fr-upnext__n">{i + 1}</span>
            {x.imageUrl ? <img class="fr-ep__art" src={x.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span class="fr-ep__art fr-ep__art--none" />}
            <div class="fr-rows__body">
              <p class="fr-rows__title"><a href={href(`/${x.section}/item/${encodeURIComponent(x.key)}`)}>{x.title}</a></p>
              <p class="fr-rows__meta">{[x.sourceName, x.duration ? clock(Math.max(0, x.duration - (x.progress ?? 0))) : null].filter(Boolean).join(' · ')}</p>
            </div>
            <button type="button" class="fr-iconbtn" aria-label={t('frame.player.playThis', { title: x.title })} onClick={() => play(x.key)}><Icon name="play" /></button>
            <button type="button" class="fr-iconbtn" aria-label={t('frame.upnext.up', { title: x.title })} disabled={i === 0} onClick={() => reorder(list, i, i - 1)}><Icon name="up" /></button>
            <button type="button" class="fr-iconbtn" aria-label={t('frame.upnext.down', { title: x.title })} disabled={i === list.length - 1} onClick={() => reorder(list, i, i + 1)}><Icon name="down" /></button>
            <button type="button" class="fr-iconbtn" aria-label={t('frame.upnext.remove', { title: x.title })} onClick={() => dequeue(x.key)}><Icon name="close" /></button>
          </li>
        ))}
      </ol>
    </section>
  );
}

const SLEEP = [5, 15, 30, 45, 60];

/** The chapter's own picture while it plays, else the episode's. @param {string | null} fallback */
function chapterImage(fallback) {
  const list = chapters.value;
  const i = atTime(list, time.value);
  const img = i >= 0 ? list.slice(0, i + 1).reverse().find((c) => c.image)?.image : null;
  return img && /^https:/.test(img) ? img : fallback;
}

/** The chapters, the one playing marked; tapping one goes there. */
function Chapters() {
  const list = chapters.value;
  if (!list.length) return null;
  const now = atTime(list, time.value);
  const d = length.value || current.value?.duration || 0;
  return (
    <section aria-labelledby="fr-chapters-title" class="fr-chapters">
      <h2 class="fr-label" id="fr-chapters-title">{t('frame.player.chapters')}</h2>
      <ol class="fr-chapters__list">
        {list.map((c, i) => (
          <li key={`${c.at}-${i}`}>
            <button type="button" class={`fr-chapter ${i === now ? 'is-now' : ''}`} aria-current={i === now ? 'true' : undefined} onClick={() => seek(c.at)}>
              <span class="fr-num fr-muted">{clock(c.at)}</span>
              <span class="fr-chapter__title">{c.title}</span>
              <span class="fr-num fr-muted">{clock((list[i + 1]?.at ?? d) - c.at)}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The transcript, following along; search it, tap a line to go there. */
function Transcript() {
  const cues = transcript.value;
  const state = transcriptState.value;
  const [q, setQ] = useState('');
  const [follow, setFollow] = useState(true);
  const box = useRef(/** @type {HTMLOListElement | null} */ (null));
  const now = atTime(cues, time.value);
  useEffect(() => {
    if (!follow || q || now < 0) return;
    const el = box.current?.querySelector(`[data-cue="${now}"]`);
    if (el && box.current) box.current.scrollTop = /** @type {HTMLElement} */ (el).offsetTop - box.current.clientHeight / 3;
  }, [now, follow, q]);
  if (state === 'none') return null;
  const needle = q.trim().toLowerCase();
  const shown = cues.map((c, i) => ({ c, i })).filter(({ c }) => !needle || c.text.toLowerCase().includes(needle) || (c.speaker ?? '').toLowerCase().includes(needle));
  return (
    <section aria-labelledby="fr-transcript-title" class="fr-transcript" tabIndex={-1}>
      <div class="fr-upnext__head">
        <h2 class="fr-label" id="fr-transcript-title">{t('frame.player.transcript')}</h2>
        {state === 'ready' && (
          <div class="fr-toolbar">
            <label class="fr-field fr-transcript__find"><Icon name="search" /><input type="search" value={q} placeholder={t('frame.player.findInTranscript')} aria-label={t('frame.player.findInTranscript')} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} /></label>
            <button type="button" class="fr-btn fr-btn--quiet" aria-pressed={follow} onClick={() => setFollow(!follow)}>{t('frame.player.follow')}</button>
          </div>
        )}
      </div>
      {state === 'loading' && <p class="fr-hint" role="status">{t('frame.player.transcriptLoading')}</p>}
      {state === 'failed' && <p class="fr-hint">{t('frame.player.transcriptFailed')}</p>}
      {state === 'ready' && (
        <ol class="fr-transcript__list" ref={box}>
          {shown.map(({ c, i }) => (
            <li key={i} data-cue={i} class={i === now ? 'is-now' : undefined}>
              <button type="button" class="fr-cue" onClick={() => seek(c.start)}>
                <span class="fr-num fr-muted">{clock(c.start)}</span>
                <span>{c.speaker && <b>{`${c.speaker}: `}</b>}{c.text}</span>
              </button>
            </li>
          ))}
          {needle && !shown.length && <li class="fr-hint">{t('frame.player.noLines')}</li>}
        </ol>
      )}
    </section>
  );
}

/** Bookmarks on what's playing: a time and a note; tap one to go there, or make it a task. @param {{ itemKey: string, title: string, section: string }} props */
function Bookmarks({ itemKey, title, section }) {
  const list = /** @type {any[]} */ (useQuery('player.bookmarks', { key: itemKey }).result.value ?? []);
  if (!list.length) return null;
  return (
    <section aria-labelledby="fr-bookmarks-title">
      <h2 class="fr-label" id="fr-bookmarks-title">{t('frame.player.bookmarks')}</h2>
      <ul class="fr-rows">
        {list.map((b) => (
          <li key={b.key} class="fr-rows__row">
            <button type="button" class="fr-btn fr-btn--quiet fr-num" onClick={() => seek(b.at)}>{clock(b.at)}</button>
            <input class="fr-input fr-bookmark__note" value={b.note ?? ''} placeholder={t('frame.player.bookmarkNote')} aria-label={t('frame.player.bookmarkNoteAt', { at: clock(b.at) })}
              onBlur={(e) => { const v = /** @type {HTMLInputElement} */ (e.currentTarget).value; if ((v.trim() || null) !== (b.note ?? null)) library.change(store.noteMoment(b.key, b.quote, v)); }} />
            <TaskFromMoment item={{ key: itemKey, title, section }} moment={{ key: b.key, quote: b.quote, note: b.note, at: b.at }} label={t('frame.addTask.fromBookmark', { at: clock(b.at) })} />
            <button type="button" class="fr-iconbtn" aria-label={t('frame.player.removeBookmark', { at: clock(b.at) })} onClick={() => library.change(store.trash('Highlights', b.key, Date.now()))}><Icon name="close" /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The sleep timer: off, minutes, or the end of this episode. */
function SleepTimer() {
  const z = sleep.value;
  const left = typeof z === 'number' ? Math.max(1, Math.ceil((z - Date.now()) / 60_000)) : 0;
  const value = z === 'end' ? 'end' : z ? 'on' : '';
  return (
    <label class="fr-player__speed">
      <span class="sy-visually-hidden">{t('frame.player.sleep')}</span>
      <select class="fr-select" value={value} onChange={(e) => { const v = /** @type {HTMLSelectElement} */ (e.currentTarget).value; setSleep(v === '' ? null : v === 'end' ? 'end' : Number(v)); }}>
        <option value="">{t('frame.player.sleepOff')}</option>
        {value === 'on' && <option value="on">{t('frame.player.sleepIn', { n: left })}</option>}
        {SLEEP.map((m) => <option key={m} value={String(m)}>{t('frame.player.sleepFor', { n: m })}</option>)}
        <option value="end">{t('frame.player.sleepEnd')}</option>
      </select>
    </label>
  );
}

export function PlayerScreen() {
  const p = current.value;
  const isQueue = route.value.screen === 'queue';
  const [clipping, setClipping] = useState(false);
  const live = /** @type {any} */ (useQuery('player.item', { key: p?.key ?? '' }).result.value);
  // The player's keys (0.15.2), YouTube's.
  usePlayerKeys(!p || isQueue ? {} : {
    k: toggle, j: () => skip(-back()), l: () => skip(forward()), ArrowLeft: () => skip(-5), ArrowRight: () => skip(5),
    '<': () => setSpeed(nextSpeed(SPEEDS, speed.value, -1)), '>': () => setSpeed(nextSpeed(SPEEDS, speed.value, 1)),
    t: () => { const find = /** @type {HTMLElement | null} */ (document.querySelector('.fr-transcript input, .fr-transcript')); find?.scrollIntoView({ block: 'start' }); find?.focus?.(); },
  });
  if (isQueue || !p) {
    return (
      <div class="fr-screen fr-player">
        <ScreenHead title={isQueue ? t('frame.screen.queue') : t('frame.screen.player')} sub={!p && !isQueue ? t('frame.player.nothing') : undefined} />
        <UpNextList />
      </div>
    );
  }
  const d = length.value || p.duration || 0;
  return (
    <div class="fr-screen fr-player">
      <div class="fr-player__top">
        {chapterImage(p.imageUrl) ? <img class="fr-player__art" src={chapterImage(p.imageUrl) ?? ''} alt="" referrerPolicy="no-referrer" /> : <span class="fr-player__art fr-pbar__art--none"><Icon name="podcasts" /></span>}
        <div class="fr-player__what">
          <p class="fr-reader__kind">{p.sourceName}</p>
          <h1 class="fr-player__title" id="fr-title" tabIndex={-1}>{p.title}</h1>
          {problem.value && <p class="fr-error" role="alert">{problem.value}</p>}
        </div>
      </div>
      <div class="fr-player__scrub">
        {chapters.value.length > 1 && d ? (
          <div class="fr-player__marks" aria-hidden="true">{chapters.value.slice(1).map((c) => <i key={c.at} style={{ left: `${(c.at / d) * 100}%` }} />)}</div>
        ) : null}
        <input type="range" min={0} max={Math.max(1, Math.floor(d))} step={1} value={Math.floor(time.value)} aria-label={t('frame.player.position')}
          aria-valuetext={t('frame.player.at', { at: clock(time.value), of: clock(d) })} onInput={(e) => scrub(Number(/** @type {HTMLInputElement} */ (e.currentTarget).value))} />
        <div class="fr-player__times fr-num"><span>{clock(time.value)}</span><span>{`-${clock(Math.max(0, d - time.value))}`}</span></div>
      </div>
      <div class="fr-player__controls">
        <button type="button" class="fr-iconbtn fr-player__skip" aria-label={t('frame.player.back', { n: back() })} onClick={() => skip(-back())}><Icon name="rewind" /><span class="fr-num">{back()}</span></button>
        <button type="button" class="fr-player__big" aria-label={playing.value ? t('frame.player.pause') : t('frame.player.play')} aria-busy={waiting.value} onClick={toggle}><Icon name={playing.value ? 'pause' : 'play'} /></button>
        <button type="button" class="fr-iconbtn fr-player__skip" aria-label={t('frame.player.forward', { n: forward() })} onClick={() => skip(forward())}><Icon name="forward" /><span class="fr-num">{forward()}</span></button>
      </div>
      <div class="fr-toolbar fr-player__more">
        <label class="fr-player__speed">
          <span class="sy-visually-hidden">{t('frame.player.speed')}</span>
          <select class="fr-select" value={String(speed.value)} onChange={(e) => setSpeed(Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value))}>
            {SPEEDS.map((s) => <option key={s} value={String(s)}>{t('frame.player.times', { n: s })}</option>)}
          </select>
        </label>
        {live && (
          <>
            <button type="button" class="fr-btn fr-btn--quiet" aria-pressed={!!live.favoritedAt} onClick={() => library.change(store.favorite(p.key, live.favoritedAt ? null : Date.now()))}><Icon name="saved" />{t('frame.reader.favorite')}</button>
            <button type="button" class="fr-btn fr-btn--quiet" onClick={() => library.change(store.markRead(p.key, live.readAt ? null : Date.now()))}>{live.readAt ? t('frame.podcasts.markUnplayed') : t('frame.podcasts.markPlayed')}</button>
          </>
        )}
        <SleepTimer />
        <button type="button" class="fr-btn fr-btn--quiet" onClick={async () => { await bookmark(); say(t('frame.player.bookmarked', { at: clock(time.value) })); }}><Icon name="saved" />{t('frame.player.bookmark')}</button>
        <button type="button" class="fr-btn fr-btn--quiet" aria-expanded={clipping} onClick={() => setClipping(!clipping)}>{t('frame.clip.button')}</button>
        <a class="fr-btn fr-btn--quiet" href={href(`/${p.section}/item/${encodeURIComponent(p.key)}`)}>{t('frame.player.episodePage')}</a>
      </div>
      {clipping && <ClipPanel key={p.key} p={p} length={d} onClose={() => setClipping(false)} />}
      {/* Transcripts first, when Settings, Accessibility says so (12.14). */}
      {pref('access.transcriptFirst') === true && <Transcript />}
      <Chapters />
      <Bookmarks itemKey={p.key} title={p.title} section={p.section} />
      {pref('access.transcriptFirst') !== true && <Transcript />}
      <UpNextList />
    </div>
  );
}
