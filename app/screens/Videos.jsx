// Videos (/videos; modules/videos.md, Table; prototype round 1): videos from the channels
// you follow, unwatched and newest first, Shorts left out until you ask for them; as a
// grid of thumbnails (the phone's default), a table, a list or by channel. A video's page
// plays it in the platform's own player, theater-wide on a computer, keeps where you are,
// and goes on to the next video in Up next.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import { AddTaskButton } from '../AddTask.jsx';
import { WriteAboutButton } from '../WriteAbout.jsx';
import { when, exact } from '@core/time.js';
import { parseQuery, ftsQuery } from '@db/v2/search.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { pref, setPref } from '../prefs.js';
import { colHead } from '../col-menu.js';
import { route, href, navigate } from '../router.js';
import { useSourceLink } from '../source-link.js';
import { WatchSwitch } from './WatchSwitch.jsx';
import { enqueue, dequeue, clock } from '../player.js';
import { VideoSeries } from '../VideoSeries.jsx';
import { ItemText } from '../components/ItemText.jsx';
import { VideoPlayer, platformUrl, videoTime, videoSeek } from '../VideoPlayer.jsx';
import { brandingOf, titleOf } from '../dearrow.js';
import { descriptionChapters, atTime } from '@core/media-text.js';
import { ScreenHead, Empty, SearchEverything } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { rowOf } from '../rows.js';
import { FavoriteBar, offerDone, ShowDone, DoneMark, doneOf, useFromSaved } from '../favorites.jsx';
import { addOpen } from '../add-open.js';
import { say } from '../toast.jsx';
import { refreshEventDates } from '../event-dates.js';
import { useCategoryFilter, CategoryChip, titleWith } from '../category-filter.jsx';
import { SinceNote, SinceLine, withLine } from '../Since.jsx';
import { newClass, lineAt } from '../since.js';
import { pileOpen } from '../pile-open.js';
import { BacklogNote } from '../Backlog.jsx';
import { moveLess } from '../looks.js';
import { previewsOn, framesOf } from '../video-settings.js';
import { Filters, changedFilters } from '../Filters.jsx';
import { ViewMenu } from '../ViewMenu.jsx';
import { HeadMore } from '../HeadMore.jsx';

/** When something arrived in the library (New since you were last here). @param {any} x */
const arrived = (x) => x.arrivedAt;
/** Whether the list runs newest first, where the line belongs. */
const newestFirst = () => filters.value.sort === 'published' && !filters.value.asc;

const MORE = 200;
const VIEWS = ['grid', 'table', 'list', 'channel'];
const COLUMNS = /** @type {[string, boolean][]} */ ([['title', true], ['channel', true], ['published', false], ['length', false]]);
const narrow = typeof matchMedia === 'function' ? matchMedia('(max-width: 599px)') : null;
/** A mouse or trackpad, for frames as you point; and motion the device asks to keep still. */
const pointer = typeof matchMedia === 'function' ? matchMedia('(hover: hover) and (pointer: fine)') : null;
const still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
/** How long each frame shows as you point. */
const PREVIEW_MS = 800;
// shorts: null until you choose, Settings, Sections, Videos saying whether Shorts show (11.12).
const START = { unwatched: true, shorts: /** @type {boolean | null} */ (null), inProgress: false, favorites: false, source: '', q: '', sort: 'published', asc: false, limit: MORE };
const filters = signal(START);
const setFilters = (/** @type {Partial<typeof START>} */ v) => { filters.value = { ...filters.value, ...v }; };
/** The list's keys in order, as last shown: what plays after a video when Up next is empty. */
const listed = signal(/** @type {string[]} */ ([]));
/** Videos opened from the list this session stay in it under Unwatched. */
const kept = signal(/** @type {string[]} */ ([]));

const videoPath = (/** @type {string} */ key) => `/videos/item/${encodeURIComponent(key)}`;
const channelPath = (/** @type {string} */ key) => `/videos/source/${encodeURIComponent(key)}`;
const lengthWords = (/** @type {number | null} */ s) => (s ? clock(s) : '');

/** The thumbnail: the feed's, or YouTube's own. @param {any} v */
export function thumbOf(v) {
  if (v.imageUrl && /^https:/.test(v.imageUrl)) return v.imageUrl;
  if (v.platform === 'YouTube' && v.videoId) return `https://i.ytimg.com/vi/${encodeURIComponent(v.videoId)}/mqdefault.jpg`;
  return null;
}

/** @param {{ v: any }} props */
function Badge({ v }) {
  if (v.kind === 'Short') return <span class="fr-badge">{t('frame.videos.badge.short')}</span>;
  if (v.kind === 'Live') return <span class="fr-badge fr-badge--live">{t('frame.articles.badge.live')}</span>;
  if (v.kind === 'Premiere' || v.kind === 'Upcoming') return <span class="fr-badge">{t('frame.videos.badge.premiere')}</span>;
  return null;
}

/** @param {{ v: any }} props */
function Thumb({ v }) {
  // DeArrow's thumbnail, where it chose one and Settings says so (11.13); the original if it doesn't load.
  // And when the original doesn't load either, the placeholder, never a broken image (UX review, round 4).
  const [broken, setBroken] = useState(false);
  const [lost, setLost] = useState(/** @type {string | null} */ (null));
  const branded = brandingOf(v)?.thumb;
  const own = thumbOf(v);
  const src = branded && !broken ? branded : own && lost === own ? null : own;
  const pct = v.progress && v.duration && !v.readAt ? Math.min(100, (v.progress / v.duration) * 100) : 0;
  // Pointing at it on a computer: the video's frames in turn (11.3.3), as Settings, Sections, Videos allows.
  const [frame, setFrame] = useState(-1);
  const timer = useRef(0);
  const frames = v.platform === 'YouTube' && v.videoId ? framesOf(v.videoId) : null;
  const point = () => {
    if (!frames || !previewsOn({ previews: pref('videos.previews'), dataSaver: pref('videos.dataSaver'), connection: /** @type {any} */ (navigator).connection,
      hover: Boolean(pointer?.matches), lessMotion: moveLess() || Boolean(still?.matches) })) return;
    let i = 0;
    setFrame(0);
    clearInterval(timer.current);
    timer.current = window.setInterval(() => { i = (i + 1) % frames.length; setFrame(i); }, PREVIEW_MS);
  };
  const leave = () => { clearInterval(timer.current); setFrame(-1); };
  useEffect(() => () => clearInterval(timer.current), []);
  const shown = frame >= 0 && frames ? frames[frame] : src;
  return (
    <a class={`fr-vthumb ${frame >= 0 ? 'is-previewing' : ''}`} href={href(videoPath(v.key))} tabIndex={-1} aria-hidden="true" onClick={() => keep(v.key)} onMouseEnter={point} onMouseLeave={leave}>
      {shown ? <img src={shown} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => { if (shown === branded) setBroken(true); else if (frame < 0) setLost(shown); }} />
        : <span class="fr-vthumb__none"><Icon name="videos" />{v.sourceName ? <span class="fr-vthumb__from">{v.sourceName}</span> : null}</span>}
      {v.duration ? <span class="fr-vthumb__len fr-num">{clock(v.duration)}</span> : null}
      {pct ? <span class="fr-vthumb__bar"><i style={{ width: `${pct}%` }} /></span> : null}
    </a>
  );
}

const keep = (/** @type {string} */ key) => { if (!kept.value.includes(key)) kept.value = [...kept.value, key]; };

/** @param {{ v: any }} props */
function QueueButton({ v }) {
  return (
    <button type="button" class="fr-iconbtn" aria-pressed={!!v.queued} aria-label={v.queued ? t('frame.upnext.removeThis', { title: titleOf(v) }) : t('frame.upnext.add', { title: titleOf(v) })}
      onClick={() => (v.queued ? dequeue(v.key) : enqueue(v.key))}>
      <Icon name={v.queued ? 'check' : 'plus'} />
    </button>
  );
}

/** @param {{ rows: any[], now: number }} props */
function VideoGrid({ rows, now }) {
  return (
    <ul class="fr-vgrid">
      {withLine(rows, newestFirst() ? lineAt('videos', rows, arrived) : -1, <SinceLine key="fr-since" section="videos" />, (v) => (
        <li key={v.key} class={`fr-vcard ${v.readAt ? 'is-read' : 'is-unread'}${newClass('videos', v.arrivedAt)}`} {...rowOf(v.key, 'videos', v.private)}>
          <Thumb v={v} />
          <div class="fr-vcard__body">
            <p class="fr-vcard__title"><Badge v={v} /><a href={href(videoPath(v.key))} onClick={() => keep(v.key)}>{titleOf(v)}</a></p>
            <p class="fr-rows__meta">{[v.sourceName, when(v.publishedAt, now)].filter(Boolean).join(' · ')}</p>
          </div>
          <QueueButton v={v} />
        </li>
      ))}
    </ul>
  );
}

/** @param {{ rows: any[], now: number }} props */
function VideoTable({ rows, now }) {
  const f = filters.value;
  return (
    <div class="fr-tablewrap">
      <table class="fr-table fr-ep-table">
        <caption class="sy-visually-hidden">{t('frame.section.videos')}</caption>
        <thead>
          <tr>
            {COLUMNS.map(([id, up]) => (
              <th key={id} scope="col" class={id === 'length' ? 'fr-num' : undefined} aria-sort={f.sort === id ? (f.asc ? 'ascending' : 'descending') : undefined}
                {...colHead({ id, sort: { asc: f.sort === id ? f.asc : null, set: (asc) => setFilters({ sort: id, asc }) } })}>
                <button type="button" class="fr-sort" onClick={() => setFilters(f.sort === id ? { asc: !f.asc } : { sort: id, asc: up })}>
                  {t(`frame.videos.col.${id}`)}
                  {f.sort === id && <Icon name={f.asc ? 'up' : 'down'} />}
                </button>
              </th>
            ))}
            <th scope="col" class="fr-table__pick"><span class="sy-visually-hidden">{t('frame.upnext.title')}</span></th>
          </tr>
        </thead>
        <tbody>
          {withLine(rows, newestFirst() ? lineAt('videos', rows, arrived) : -1, <SinceLine key="fr-since" section="videos" cols={COLUMNS.length + 1} />, (v) => (
            <tr key={v.key} class={`${v.readAt ? 'is-read' : 'is-unread'}${newClass('videos', v.arrivedAt)}`} {...rowOf(v.key, 'videos', v.private)}>
              <th scope="row" class="fr-table__title fr-art__title"><Badge v={v} /><a href={href(videoPath(v.key))} onClick={() => keep(v.key)}>{titleOf(v)}</a></th>
              <td>{v.sourceKey ? <a class="fr-link fr-plain" href={href(channelPath(v.sourceKey))}>{v.sourceName}</a> : null}</td>
              <td class="fr-muted"><time dateTime={new Date(v.publishedAt).toISOString()} title={exact(v.publishedAt)}>{when(v.publishedAt, now)}</time></td>
              <td class="fr-num fr-muted">{lengthWords(v.duration)}</td>
              <td><QueueButton v={v} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** @param {{ rows: any[], now: number, channel?: boolean }} props */
function VideoList({ rows, now, channel = true }) {
  return (
    <ul class="fr-rows fr-vlist">
      {withLine(rows, channel && newestFirst() ? lineAt('videos', rows, arrived) : -1, <SinceLine key="fr-since" section="videos" />, (v) => (
        <li key={v.key} class={`fr-rows__row ${v.readAt ? 'is-read' : 'is-unread'}${newClass('videos', v.arrivedAt)}`} data-swipe={v.key} data-swipe-section="videos" {...rowOf(v.key, 'videos', v.private)}>
          <Thumb v={v} />
          <div class="fr-rows__body">
            <p class="fr-rows__title"><Badge v={v} /><a href={href(videoPath(v.key))} onClick={() => keep(v.key)}>{titleOf(v)}</a></p>
            <p class="fr-rows__meta">{[channel ? v.sourceName : null, when(v.publishedAt, now), lengthWords(v.duration)].filter(Boolean).join(' · ')}</p>
          </div>
          <QueueButton v={v} />
        </li>
      ))}
    </ul>
  );
}

/** @param {{ rows: any[], now: number }} props */
function ByChannel({ rows, now }) {
  /** @type {Map<string, any[]>} */ const groups = new Map();
  for (const v of rows) { const k = v.sourceKey ?? ''; if (!groups.has(k)) groups.set(k, []); groups.get(k)?.push(v); }
  return (
    <div class="fr-ep-shows">
      {[...groups.entries()].map(([k, list]) => (
        <section key={k} class="fr-ep-show" aria-labelledby={`ch-${k}`}>
          <div class="fr-ep-show__head">
            <h2 class="fr-ep-show__name" id={`ch-${k}`}>{k ? <a href={href(channelPath(k))}>{list[0].sourceName}</a> : t('frame.articles.yours')}</h2>
            <span class="fr-muted">{t('frame.videos.channelSub', { n: list.length })}</span>
            <a class="fr-btn" href={href(videoPath(list[0].key))}><Icon name="play" />{t('frame.videos.playNewest')}</a>
          </div>
          <VideoList rows={list} now={now} channel={false} />
        </section>
      ))}
    </div>
  );
}

function viewNow() {
  const v = pref('videos.view');
  if (VIEWS.includes(v)) return v;
  return 'grid';
}

export function VideosScreen() {
  useFromSaved(setFilters, { unwatched: false });
  useSourceLink('videos', (source) => setFilters({ ...START, unwatched: false, source }));
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const f = filters.value;
  const shorts = f.shorts ?? pref('videos.shorts') === 'show';
  const fts = f.q.trim() ? ftsQuery(parseQuery(f.q)) : '';
  const cat = useCategoryFilter();
  const params = { cat: cat.key, unwatched: f.unwatched, shorts, inProgress: f.inProgress, favorites: f.favorites, done: doneOf(f), source: f.source || null, fts: fts || null, sort: f.sort, asc: f.asc, limit: f.limit, keep: kept.value };
  const got = /** @type {any[] | undefined} */ (useQuery('videos.list', params).result.value);
  const last = useRef(/** @type {any[]} */ ([]));
  if (got) last.current = got;
  const rows = got ?? last.current;
  const totals = /** @type {any} */ (useQuery('videos.totals').result.value);
  const channels = /** @type {{ key: string, name: string }[]} */ (useQuery('videos.channels').result.value ?? []);
  const [q, setQ] = useState(f.q);
  useEffect(() => {
    if (q === f.q) return undefined;
    const timer = setTimeout(() => setFilters({ q, limit: MORE }), 200);
    return () => clearTimeout(timer);
  }, [q]);
  useEffect(() => { listed.value = rows.map((r) => r.key); }, [rows]);
  const view = viewNow();
  const shown = rows[0]?.shown ?? 0;
  const more = Math.max(0, shown - rows.length);
  const left = useMemo(() => rows.filter((v) => !v.readAt).reduce((n, v) => n + Math.max(0, (v.duration ?? 0) - (v.progress ?? 0)), 0), [rows]);
  const narrowed = Boolean(f.q.trim() || f.source || f.favorites || f.inProgress);
  const markAll = async () => {
    const keys = /** @type {{ key: string }[]} */ (await library.query('videos.unwatchedKeys', { source: f.source || null, shorts })).map((r) => r.key);
    if (!keys.length) return;
    await library.change(store.markRead(keys, Date.now()));
    say(t('frame.videos.markedWatched', { n: keys.length }), () => library.change(store.markRead(keys, null)));
  };
  const chip = (/** @type {'unwatched' | 'shorts' | 'inProgress' | 'favorites'} */ id) => {
    const on = id === 'shorts' ? shorts : Boolean(f[id]);
    return <button type="button" class={`fr-chip ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => setFilters({ [id]: !on, limit: MORE })}>{on && <Icon name="check" />}{t(`frame.videos.filter.${id}`)}</button>;
  };
  // Nothing in the section yet: its empty screen says so, without "0 of 0" above it.
  const sub = totals?.items ? [t('frame.videos.sub', { n: shown, of: totals.items }), left ? t(more ? 'frame.videos.toWatchSome' : 'frame.videos.toWatch', { time: clock(left), n: rows.length }) : '', !shorts && totals.shorts ? t('frame.videos.shortsHidden', { n: totals.shorts }) : ''].filter(Boolean).join(' · ') : '';
  return (
    <div class={`fr-screen fr-videos${totals?.items === 0 ? ' is-blank' : ''}`}>
      <ScreenHead title={titleWith('videos', cat.name)} sub={sub} actions={<>
        {/* Sort the new ones (Pile.jsx), whenever there's something new. */}
        <HeadMore>
          {Boolean(totals?.unread) && <button type="button" class="fr-btn" onClick={() => { pileOpen.value = 'videos'; }}>{t('frame.pileSort')}</button>}
          {Boolean(totals?.unread) && <button type="button" class="fr-btn" onClick={markAll}>{t('frame.videos.markAll')}</button>}
        </HeadMore>
        <a class="fr-btn" href={href('/queue')}>{t('frame.upnext.title')}</a>
        <button type="button" class="fr-btn fr-btn--primary fr-head-add" onClick={() => { addOpen.value = { section: 'videos' }; }}><Icon name="plus" />{t('frame.add.title')}</button>
      </>} />
      <CategoryChip section="videos" name={cat.name} />
      {!f.source && !cat.key && <BacklogNote section="videos" />}
      <SinceNote section="videos" rows={rows} arrived={arrived} />
      <WatchSwitch on="channels" />
      <div class="fr-toolbar" role="search">
        <label class="fr-field">
          <Icon name="search" />
          <input type="search" value={q} placeholder={t('frame.videos.search')} aria-label={t('frame.videos.search')} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </label>
        <SearchEverything q={q} />
        <Filters id="fr-videos-filters" on={changedFilters(f, START)}>
          {chip('unwatched')}
          {chip('shorts')}
          {chip('inProgress')}
          {chip('favorites')}
          <ShowDone f={f} set={(v) => setFilters({ ...v, limit: MORE })} />
          <select class="fr-select" value={f.source} aria-label={t('frame.videos.channel')} onChange={(e) => setFilters({ source: /** @type {HTMLSelectElement} */ (e.currentTarget).value, limit: MORE })}>
            <option value="">{t('frame.videos.everyChannel')}</option>
            {channels.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
          </select>
        </Filters>
        <ViewMenu icon={view === 'grid' ? 'cards' : view === 'channel' ? 'videos' : view === 'list' ? 'rows' : 'table'} name={t(`frame.videos.view.${view}`)}>
          <div class="fr-seg fr-art-views" role="radiogroup" aria-label={t('frame.articles.view')}>
            {VIEWS.map((v) => (
              <button key={v} type="button" role="radio" aria-checked={view === v} aria-label={t(`frame.videos.view.${v}`)} title={t(`frame.videos.view.${v}`)} onClick={() => setPref('videos.view', v)}>
                <Icon name={v === 'grid' ? 'cards' : v === 'channel' ? 'videos' : v === 'list' ? 'rows' : 'table'} />
                <span class="fr-art-views__name" aria-hidden="true">{t(`frame.videos.view.${v}`)}</span>
              </button>
            ))}
          </div>
        </ViewMenu>
      </div>
      {totals && totals.items === 0 && (
        <Empty title={t('frame.videos.none')} text={t('frame.videos.noneText')}>
          <span class="fr-toolbar fr-empty__actions">
            <button type="button" class="fr-btn fr-btn--primary" onClick={() => { addOpen.value = { section: 'videos' }; }}><Icon name="plus" />{t('frame.add.title')}</button>
            <button type="button" class="fr-btn" onClick={() => { addOpen.value = { section: 'videos', mode: 'starters' }; }}>{t('frame.add.starters')}</button>
          </span>
        </Empty>
      )}
      {Boolean(totals?.items) && !rows.length && (f.unwatched && !narrowed
        ? <Empty title={t('frame.videos.caughtUp')} text={t('frame.videos.caughtUpText')} />
        : (
          <Empty title={t('frame.articles.noMatch')}>
            <button type="button" class="fr-btn" onClick={() => { setQ(''); filters.value = START; }}>{t('frame.articles.clear')}</button>
          </Empty>
        ))}
      {Boolean(rows.length) && view === 'grid' && <VideoGrid rows={rows} now={now} />}
      {Boolean(rows.length) && view === 'table' && <VideoTable rows={rows} now={now} />}
      {Boolean(rows.length) && view === 'list' && <VideoList rows={rows} now={now} />}
      {Boolean(rows.length) && view === 'channel' && <ByChannel rows={rows} now={now} />}
      {Boolean(more) && <button type="button" class="fr-btn fr-more-btn" onClick={() => setFilters({ limit: f.limit + MORE })}>{t('frame.articles.more', { n: Math.min(MORE, more) })}</button>}
    </div>
  );
}

/** The chapters its description lists; tapping one goes there. @param {{ v: any }} props */
function VideoChapters({ v }) {
  const list = useMemo(() => descriptionChapters((v.content ?? v.summary ?? '').replace(/<\/p>/gi, '\n')), [v.content, v.summary]);
  if (!list.length || v.platform !== 'YouTube') return null;
  const now = atTime(list, videoTime.value);
  return (
    <section aria-labelledby="fr-vchapters-title" class="fr-chapters">
      <h2 class="fr-label" id="fr-vchapters-title">{t('frame.player.chapters')}</h2>
      <ol class="fr-chapters__list">
        {list.map((c, i) => (
          <li key={c.at}>
            <button type="button" class={`fr-chapter ${i === now ? 'is-now' : ''}`} aria-current={i === now ? 'true' : undefined} onClick={() => videoSeek(c.at)}>
              <span class="fr-num fr-muted">{clock(c.at)}</span>
              <span class="fr-chapter__title">{c.title}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** A video's page (/videos/item/:key): the player, then what it is and its description. */
export function VideoScreen() {
  const key = route.value.params.id;
  const v = /** @type {any} */ (useQuery('player.item', { key }).result.value);
  const queue = /** @type {any[]} */ (useQuery('upnext.list').result.value ?? []);
  // An episode of a show you follow, a movie or a special (R13) has its own page.
  useEffect(() => {
    if (v?.platform !== 'TMDB') return;
    navigate(v.kind === 'Episode' ? `/videos/show/${encodeURIComponent(v.sourceKey)}` : `/videos/title/${encodeURIComponent(v.key)}`, { replace: true });
  }, [v?.key, v?.platform]);
  if (v === undefined || v?.platform === 'TMDB') return <div class="fr-screen" aria-busy="true" />;
  if (v === null || v.inTrash) {
    return (
      <div class="fr-screen">
        <h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{t('frame.videos.gone')}</h1>
        <Empty title={t('frame.videos.gone')}><a class="fr-btn" href={href('/videos')}>{t('frame.section.videos')}</a></Empty>
      </div>
    );
  }
  // After it: the next video in Up next, else the next in the list you came from.
  const upcoming = Boolean(v.startsAt) && Date.now() < v.startsAt;
  const asked = route.value.query.get('t');
  const from = asked != null && Number.isFinite(Number(asked)) ? Math.max(0, Number(asked)) : null;
  const nextInQueue = queue.find((x) => x.section === 'videos' && x.key !== v.key)?.key ?? null;
  const at = listed.value.indexOf(v.key);
  const nextKey = nextInQueue ?? (at >= 0 ? listed.value[at + 1] ?? null : null);
  return (
    <article class="fr-screen fr-videopage" aria-labelledby="fr-title">
      <VideoPlayer v={v} nextKey={nextInQueue} />
      <header class="fr-videopage__head">
        <h1 class="fr-player__title" id="fr-title" tabIndex={-1}><Badge v={{ kind: v.kind }} />{titleOf(v)}</h1>
        {titleOf(v) !== v.title && <p class="fr-hint fr-player__original">{t('frame.videos.originalTitle', { title: v.title })}</p>}
        <p class="fr-reader__byline">
          {v.sourceKey ? <a class="fr-link fr-plain" href={href(channelPath(v.sourceKey))}>{v.sourceName}</a> : null}
          <time dateTime={new Date(v.publishedAt).toISOString()}>{exact(v.publishedAt)}</time>
          {v.videoDuration ? <span>{clock(v.videoDuration)}</span> : null}
        </p>
      </header>
      <div class="fr-toolbar">
        {from != null && <button type="button" class="fr-btn fr-btn--primary" onClick={() => videoSeek(from)}><Icon name="play" />{t('frame.notes.playFrom', { time: clock(from) })}</button>}
        <button type="button" class="fr-btn" aria-pressed={!!v.queued} onClick={() => (v.queued ? dequeue(v.key) : enqueue(v.key))}>{v.queued ? t('frame.upnext.inIt') : t('frame.upnext.addShort')}</button>
        <FavoriteBar x={v} />
        {/* On a phone, the rest sit behind More, so the video's details start higher up the screen. */}
        <HeadMore>
        <AddTaskButton item={{ key: v.key, title: v.title, section: 'videos', seconds: v.videoDuration ?? null }} />
        <WriteAboutButton item={{ key: v.key, title: v.title }} />
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => library.change(store.markRead(v.key, v.readAt ? null : Date.now()))}>{v.readAt ? t('frame.videos.markUnwatched') : t('frame.videos.markWatched')}</button>
        <a class="fr-btn fr-btn--quiet" href={platformUrl(v)} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Icon name="ext" />{t('frame.videos.openOn', { platform: v.platform ?? '' })}</a>
        </HeadMore>
        {nextKey && <a class="fr-btn fr-btn--quiet" href={href(videoPath(nextKey))}>{t('frame.videos.next')}<Icon name="next" /></a>}
      </div>
      {upcoming && (
        <p class="fr-reader__note">
          {t('frame.videos.starts', { when: exact(v.startsAt) })}
          <button type="button" class="fr-link fr-budget__off" onClick={async () => {
            // The same event the premieres switch makes, so it's never there twice.
            const key = await store.occasionKey('premiere', v.key);
            await library.change([store.occasion({ key, originKey: v.key, title: v.title, startsAt: v.startsAt, onlineUrl: platformUrl(v), now: Date.now() }).change]);
            await refreshEventDates([key]).catch(() => 0);
            say(t('frame.videos.addedToEvents'));
          }}>{t('frame.videos.addToEvents')}</button>
        </p>
      )}
      <VideoChapters v={v} />
      <VideoSeries v={v} />
      {(v.content || v.summary) && <div class="fr-reader__text fr-episode__notes"><ItemText html={v.content ?? v.summary} base={v.url} /></div>}
    </article>
  );
}
