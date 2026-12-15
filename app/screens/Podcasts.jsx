// Podcasts (/podcasts; modules/podcasts.md, Table; prototype round 1): episodes from the
// shows you follow, unplayed and newest first, as a table, a list with artwork, or grouped
// by show. Play from any row (the bar then follows you everywhere), add to Up next, search,
// filter to in progress, a show or Favorites. An episode's page has its show notes.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t, countWords } from '@core/catalog.js';
import { LIST_CAP } from 'virtual:query-tables';
import { AddTaskButton } from '../AddTask.jsx';
import { WriteAboutButton } from '../WriteAbout.jsx';
import { when, exact } from '@core/time.js';
import { parseQuery, ftsQuery } from '@db/v2/search.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { pref, setPref } from '../prefs.js';
import { colHead } from '../col-menu.js';
import { route, href } from '../router.js';
import { useSourceLink } from '../source-link.js';
import { current, playing, play, playFrom, enqueue, dequeue, clock } from '../player.js';
import { ItemText } from '../components/ItemText.jsx';
import { ScreenHead, Empty, SearchEverything } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { rowOf } from '../rows.js';
import { FavoriteBar, offerDone, ShowDone, DoneMark, doneOf, useFromSaved } from '../favorites.jsx';
import { addOpen } from '../add-open.js';
import { say } from '../toast.jsx';
import { useCategoryFilter, CategoryChip, titleWith } from '../category-filter.jsx';
import { SinceNote, SinceLine, withLine } from '../Since.jsx';
import { newClass, lineAt } from '../since.js';
import { pileOpen } from '../pile-open.js';
import { BacklogNote } from '../Backlog.jsx';
import { minutesWords } from '../articles.js';
import { PodcastStats, listenStatsOpen } from '../PodcastStats.jsx';
import { Filters, changedFilters, phone } from '../Filters.jsx';
import { ViewMenu } from '../ViewMenu.jsx';
import { HeadMore } from '../HeadMore.jsx';

/** When something arrived in the library (New since you were last here). @param {any} x */
const arrived = (x) => x.arrivedAt;
/** Whether the list runs newest first, where the line belongs. */
const newestFirst = () => filters.value.sort === 'published' && !filters.value.asc;

const MORE = 200;
const VIEWS = ['table', 'list', 'show'];
const COLUMNS = /** @type {[string, boolean][]} */ ([['title', true], ['show', true], ['published', false], ['length', false]]);
const narrow = typeof matchMedia === 'function' ? matchMedia('(max-width: 599px)') : null;
const START = { unplayed: true, inProgress: false, favorites: false, source: '', q: '', sort: 'published', asc: false, limit: MORE };
/** The filters showing, kept for the session. */
const filters = signal(START);
const setFilters = (/** @type {Partial<typeof START>} */ v) => { filters.value = { ...filters.value, ...v }; };
/** Episodes played from the list this session stay in it under Unplayed. */
const kept = signal(/** @type {string[]} */ ([]));

const episodePath = (/** @type {string} */ key) => `/podcasts/item/${encodeURIComponent(key)}`;
const showPath = (/** @type {string} */ key) => `/podcasts/source/${encodeURIComponent(key)}`;
/** Minutes, or hours and minutes, for a length in seconds. */
// Rounded to the minute first, so 1:59:40 is "2 hr", never "1 hr 60 min" (found November 23).
const lengthWords = (/** @type {number | null} */ s) => (s ? minutesWords(Math.max(1, Math.round(s / 60))) : '');

/** Play or pause this episode, from a row. @param {{ e: any }} props */
function PlayButton({ e }) {
  const on = current.value?.key === e.key && playing.value;
  return (
    <button type="button" class="fr-iconbtn fr-ep__play" aria-label={on ? t('frame.player.pauseThis', { title: e.title }) : t('frame.player.playThis', { title: e.title })}
      onClick={() => { if (!kept.value.includes(e.key)) kept.value = [...kept.value, e.key]; play(e.key); }}>
      <Icon name={on ? 'pause' : 'play'} />
    </button>
  );
}

/** Add to Up next, or take it off. @param {{ e: any }} props */
function QueueButton({ e }) {
  return (
    <button type="button" class="fr-iconbtn" aria-pressed={!!e.queued} aria-label={e.queued ? t('frame.upnext.removeThis', { title: e.title }) : t('frame.upnext.add', { title: e.title })}
      onClick={() => (e.queued ? dequeue(e.key) : enqueue(e.key))}>
      <Icon name={e.queued ? 'check' : 'plus'} />
    </button>
  );
}

/** What's left, while partway: "40 min left", or ''. @param {any} e */
const leftWords = (e) => (!e.progress || e.readAt || !e.duration ? '' : t('frame.podcasts.left', { time: lengthWords(Math.max(0, e.duration - e.progress)) }));

/** How far through, while partway. @param {{ e: any }} props */
function Left({ e }) {
  const words = leftWords(e);
  return words ? <span class="fr-muted fr-art__progress">{words}</span> : null;
}

/** @param {{ e: any }} props */
function Badges({ e }) {
  if (e.kind === 'Trailer') return <span class="fr-badge">{t('frame.podcasts.badge.trailer')}</span>;
  if (e.kind === 'Bonus') return <span class="fr-badge">{t('frame.podcasts.badge.bonus')}</span>;
  return null;
}

/** The artwork, or a plain square. @param {{ e: any, size?: string }} props */
function Art({ e, size = '' }) {
  // No artwork, or it won't load: the show's mark, never an empty box (design review, November 29).
  const [lost, setLost] = useState(/** @type {string | null} */ (null));
  if (!e.imageUrl || lost === e.imageUrl) return <span class={`fr-ep__art fr-ep__art--none ${size}`} aria-hidden="true"><Icon name="podcasts" /></span>;
  return <img class={`fr-ep__art ${size}`} src={e.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setLost(e.imageUrl)} />;
}

/** @param {{ rows: any[], now: number }} props */
function EpisodeTable({ rows, now }) {
  const f = filters.value;
  return (
    <div class="fr-tablewrap">
      <table class="fr-table fr-ep-table">
        <caption class="sy-visually-hidden">{t('frame.section.podcasts')}</caption>
        <thead>
          <tr>
            <th scope="col" class="fr-table__pick"><span class="sy-visually-hidden">{t('frame.player.play')}</span></th>
            {COLUMNS.map(([id, up]) => (
              <th key={id} scope="col" class={id === 'length' ? 'fr-num' : undefined} aria-sort={f.sort === id ? (f.asc ? 'ascending' : 'descending') : undefined}
                {...colHead({ id, sort: { asc: f.sort === id ? f.asc : null, set: (asc) => setFilters({ sort: id, asc }) } })}>
                <button type="button" class="fr-sort" onClick={() => setFilters(f.sort === id ? { asc: !f.asc } : { sort: id, asc: up })}>
                  {t(`frame.podcasts.col.${id}`)}
                  {f.sort === id && <Icon name={f.asc ? 'up' : 'down'} />}
                </button>
              </th>
            ))}
            <th scope="col" class="fr-table__pick"><span class="sy-visually-hidden">{t('frame.upnext.title')}</span></th>
          </tr>
        </thead>
        <tbody>
          {withLine(rows, newestFirst() ? lineAt('podcasts', rows, arrived) : -1, <SinceLine key="fr-since" section="podcasts" cols={6} />, (e) => (
            <tr key={e.key} class={`${e.readAt ? 'is-read' : 'is-unread'}${newClass('podcasts', e.arrivedAt)}`} {...rowOf(e.key, 'podcasts', e.private)}>
              <td><PlayButton e={e} /></td>
              <th scope="row" class="fr-table__title fr-art__title"><Badges e={e} /><a href={href(episodePath(e.key))}>{e.title}</a><Left e={e} /></th>
              <td>{e.sourceKey ? <a class="fr-link fr-plain" href={href(showPath(e.sourceKey))}>{e.sourceName}</a> : null}</td>
              <td class="fr-muted"><time dateTime={new Date(e.publishedAt).toISOString()} title={exact(e.publishedAt)}>{when(e.publishedAt, now)}</time></td>
              <td class="fr-num fr-muted">{lengthWords(e.duration)}</td>
              <td><QueueButton e={e} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** @param {{ rows: any[], now: number, show?: boolean }} props */
function EpisodeList({ rows, now, show = true }) {
  return (
    <ul class="fr-rows fr-ep-list">
      {withLine(rows, show && newestFirst() ? lineAt('podcasts', rows, arrived) : -1, <SinceLine key="fr-since" section="podcasts" />, (e) => (
        <li key={e.key} class={`fr-rows__row ${e.readAt ? 'is-read' : 'is-unread'}${newClass('podcasts', e.arrivedAt)}`} data-swipe={e.key} data-swipe-section="podcasts" {...rowOf(e.key, 'podcasts', e.private)}>
          <Art e={e} />
          <div class="fr-rows__body">
            <p class="fr-rows__title"><Badges e={e} /><a href={href(episodePath(e.key))}>{e.title}</a></p>
            <p class="fr-rows__meta">{/* "41 min" or "yesterday" never splits across lines on a phone. */}
              {[[show ? e.sourceName : null, undefined], [when(e.publishedAt, now), 'fr-keep'], [lengthWords(e.duration), 'fr-keep'], [leftWords(e), 'fr-keep']]
                .filter(([w]) => w).map(([w, c], i) => <span key={i}>{i ? ' · ' : ''}<span class={c}>{w}</span></span>)}</p>
          </div>
          <QueueButton e={e} />
          <PlayButton e={e} />
        </li>
      ))}
    </ul>
  );
}

/** Each show with its unplayed, Play newest and Mark all played. @param {{ rows: any[], now: number }} props */
function ByShow({ rows, now }) {
  /** @type {Map<string, any[]>} */ const groups = new Map();
  for (const e of rows) { const k = e.sourceKey ?? ''; if (!groups.has(k)) groups.set(k, []); groups.get(k)?.push(e); }
  return (
    <div class="fr-ep-shows">
      {[...groups.entries()].map(([k, list]) => (
        <section key={k} class="fr-ep-show" aria-labelledby={`show-${k}`}>
          <div class="fr-ep-show__head">
            <Art e={list[0]} size="fr-ep__art--big" />
            <div class="fr-rows__body">
              <h2 class="fr-ep-show__name" id={`show-${k}`}>{k ? <a href={href(showPath(k))}>{list[0].sourceName}</a> : t('frame.articles.yours')}</h2>
              <p class="fr-rows__meta">{t('frame.podcasts.showSub', { n: list.length, time: lengthWords(list.reduce((n, e) => n + Math.max(0, (e.duration ?? 0) - (e.progress ?? 0)), 0)) })}</p>
            </div>
            <button type="button" class="fr-btn" onClick={() => play(list[0].key)}><Icon name="play" />{t('frame.podcasts.playNewest')}</button>
          </div>
          <EpisodeList rows={list} now={now} show={false} />
        </section>
      ))}
    </div>
  );
}

function viewNow() {
  const v = pref('podcasts.view');
  if (VIEWS.includes(v)) return v;
  return narrow?.matches ? 'list' : 'table';
}

export function PodcastsScreen() {
  useFromSaved(setFilters, { unplayed: false });
  useSourceLink('podcasts', (source) => setFilters({ ...START, unplayed: false, source }));
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const f = filters.value;
  const fts = f.q.trim() ? ftsQuery(parseQuery(f.q)) : '';
  const cat = useCategoryFilter();
  const params = { cat: cat.key, unplayed: f.unplayed, inProgress: f.inProgress, favorites: f.favorites, done: doneOf(f), source: f.source || null, fts: fts || null, sort: f.sort, asc: f.asc, limit: f.limit, keep: kept.value };
  const got = /** @type {any[] | undefined} */ (useQuery('podcasts.list', params).result.value);
  const last = useRef(/** @type {any[]} */ ([]));
  if (got) last.current = got;
  const rows = got ?? last.current;
  const totals = /** @type {any} */ (useQuery('podcasts.totals').result.value);
  const shows = /** @type {{ key: string, name: string }[]} */ (useQuery('podcasts.shows').result.value ?? []);
  const [q, setQ] = useState(f.q);
  useEffect(() => {
    if (q === f.q) return undefined;
    const timer = setTimeout(() => setFilters({ q, limit: MORE }), 200);
    return () => clearTimeout(timer);
  }, [q]);
  const view = viewNow();
  const shown = rows[0]?.shown ?? 0;
  const more = Math.max(0, shown - rows.length);
  const left = useMemo(() => rows.filter((e) => !e.readAt).reduce((n, e) => n + Math.max(0, (e.duration ?? 0) - (e.progress ?? 0)), 0), [rows]);
  const narrowed = Boolean(f.q.trim() || f.source || f.favorites || f.inProgress);
  const markAll = async () => {
    const keys = /** @type {{ key: string }[]} */ (await library.query('podcasts.unplayedKeys', { source: f.source || null })).map((r) => r.key);
    if (!keys.length) return;
    await library.change(store.markRead(keys, Date.now()));
    say(t('frame.podcasts.markedPlayed', { n: keys.length }), () => library.change(store.markRead(keys, null)));
  };
  const chip = (/** @type {'unplayed' | 'inProgress' | 'favorites'} */ id) => (
    <button type="button" class={`fr-chip ${f[id] ? 'is-on' : ''}`} aria-pressed={f[id]} onClick={() => setFilters({ [id]: !f[id], limit: MORE })}>{f[id] && <Icon name="check" />}{t(`frame.podcasts.filter.${id}`)}</button>
  );
  // Nothing in the section yet: its empty screen says so, without "0 of 0" above it.
  const sub = totals?.items ? [t('frame.podcasts.sub', { n: countWords(shown, LIST_CAP), of: totals.items }), left ? t(more ? 'frame.podcasts.toListenSome' : 'frame.podcasts.toListen', { time: lengthWords(left), n: rows.length }) : '', totals.inProgress ? t('frame.podcasts.inProgress', { n: totals.inProgress }) : ''].filter(Boolean).join(' · ') : '';
  return (
    <div class={`fr-screen${totals?.items === 0 ? ' is-blank' : ''}`}>
      <PodcastStats />
      <ScreenHead title={titleWith('podcasts', cat.name)} sub={sub} actions={<>
        {/* Sort the new ones (Pile.jsx), whenever there's something new. */}
        <HeadMore>
          {Boolean(totals?.unread) && <button type="button" class="fr-btn" onClick={() => { pileOpen.value = 'podcasts'; }}>{t('frame.pileSort')}</button>}
          {Boolean(totals?.unread) && <button type="button" class="fr-btn" onClick={markAll}>{t('frame.podcasts.markAll')}</button>}
        </HeadMore>
        <a class="fr-btn" href={href('/queue')}>{t('frame.upnext.title')}</a>
        <button type="button" class="fr-btn fr-btn--primary fr-head-add" onClick={() => { addOpen.value = { section: 'podcasts' }; }}><Icon name="plus" />{t('frame.add.title')}</button>
        {Boolean(totals?.items) && <button type="button" class="fr-iconbtn" aria-label={t('frame.listen.title')} title={t('frame.listen.title')} onClick={() => { listenStatsOpen.value = true; }}><Icon name="stats" /></button>}
      </>} />
      <CategoryChip section="podcasts" name={cat.name} />
      {!f.source && !cat.key && <BacklogNote section="podcasts" />}
      <SinceNote section="podcasts" rows={rows} arrived={arrived} />
      <div class="fr-toolbar" role="search">
        <label class="fr-field">
          <Icon name="search" />
          <input type="search" value={q} placeholder={t('frame.podcasts.search')} aria-label={t('frame.podcasts.search')} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </label>
        <SearchEverything q={q} />
        <Filters id="fr-podcasts-filters" on={changedFilters(f, START)}>
          {chip('unplayed')}
          {chip('inProgress')}
          {chip('favorites')}
          <ShowDone f={f} set={(v) => setFilters({ ...v, limit: MORE })} />
          <select class="fr-select" value={f.source} aria-label={t('frame.podcasts.show')} onChange={(e) => setFilters({ source: /** @type {HTMLSelectElement} */ (e.currentTarget).value, limit: MORE })}>
            <option value="">{t('frame.podcasts.everyShow')}</option>
            {shows.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
          </select>
        </Filters>
        <ViewMenu icon={view === 'show' ? 'podcasts' : view === 'list' ? 'rows' : 'table'} name={t(`frame.podcasts.view.${view}`)}>
          <div class="fr-seg fr-art-views" role="radiogroup" aria-label={t('frame.articles.view')}>
            {VIEWS.map((v) => (
              <button key={v} type="button" role="radio" aria-checked={view === v} aria-label={t(`frame.podcasts.view.${v}`)} title={t(`frame.podcasts.view.${v}`)} onClick={() => setPref('podcasts.view', v)}>
                <Icon name={v === 'show' ? 'podcasts' : v === 'list' ? 'rows' : 'table'} />
                <span class="fr-art-views__name" aria-hidden="true">{t(`frame.podcasts.view.${v}`)}</span>
              </button>
            ))}
          </div>
        </ViewMenu>
      </div>
      {totals && totals.items === 0 && (
        <Empty title={t('frame.podcasts.none')} text={t('frame.podcasts.noneText')}>
          <span class="fr-toolbar fr-empty__actions">
            <button type="button" class="fr-btn fr-btn--primary" onClick={() => { addOpen.value = { section: 'podcasts' }; }}><Icon name="plus" />{t('frame.add.title')}</button>
            <button type="button" class="fr-btn" onClick={() => { addOpen.value = { section: 'podcasts', mode: 'starters' }; }}>{t('frame.add.starters')}</button>
          </span>
        </Empty>
      )}
      {Boolean(totals?.items) && !rows.length && (f.unplayed && !narrowed
        ? <Empty title={t('frame.podcasts.caughtUp')} text={t('frame.podcasts.caughtUpText')} />
        : (
          <Empty title={t('frame.articles.noMatch')}>
            <button type="button" class="fr-btn" onClick={() => { setQ(''); filters.value = START; }}>{t('frame.articles.clear')}</button>
          </Empty>
        ))}
      {Boolean(rows.length) && view === 'table' && <EpisodeTable rows={rows} now={now} />}
      {Boolean(rows.length) && view === 'list' && <EpisodeList rows={rows} now={now} />}
      {Boolean(rows.length) && view === 'show' && <ByShow rows={rows} now={now} />}
      {Boolean(more) && <button type="button" class="fr-btn fr-more-btn" onClick={() => setFilters({ limit: f.limit + MORE })}>{t('frame.articles.more', { n: Math.min(MORE, more) })}</button>}
    </div>
  );
}

/** An episode's page (/podcasts/item/:key): what it is, Play or Resume, Up next, its show notes. */
export function EpisodeScreen() {
  const key = route.value.params.id;
  const e = /** @type {any} */ (useQuery('player.item', { key }).result.value);
  if (e === undefined) return <div class="fr-screen" aria-busy="true" />;
  if (e === null || e.inTrash) {
    return (
      <div class="fr-screen">
        <h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{t('frame.podcasts.gone')}</h1>
        <Empty title={t('frame.podcasts.gone')}><a class="fr-btn" href={href('/podcasts')}>{t('frame.section.podcasts')}</a></Empty>
      </div>
    );
  }
  const here = current.value?.key === e.key;
  // From a bookmark in Notes, or a task made at a moment: ?t=<seconds>.
  const asked = route.value.query.get('t');
  const from = asked != null && Number.isFinite(Number(asked)) ? Math.max(0, Number(asked)) : null;
  const label = here && playing.value ? t('frame.player.pause') : e.progress && !e.readAt ? t('frame.podcasts.resume', { at: clock(e.progress) }) : t('frame.player.play');
  return (
    <article class="fr-screen fr-reader fr-episode" aria-labelledby="fr-title">
      <div class="fr-player__top">
        <Art e={e} size="fr-player__art" />
        <div class="fr-player__what">
          {e.sourceKey ? <a class="fr-reader__kind" href={href(showPath(e.sourceKey))}>{e.sourceName}</a> : null}
          <h1 class="fr-player__title" id="fr-title" tabIndex={-1}><Badges e={e} />{e.title}</h1>
          <p class="fr-reader__byline">
            <time dateTime={new Date(e.publishedAt).toISOString()}>{exact(e.publishedAt)}</time>
            {e.duration ? <span>{lengthWords(e.duration)}</span> : null}
            {e.season || e.number ? <span>{t('frame.podcasts.seasonNumber', { s: e.season ?? '–', n: e.number ?? '–' })}</span> : null}
          </p>
        </div>
      </div>
      <div class="fr-toolbar">
        {from != null && <button type="button" class="fr-btn fr-btn--primary" onClick={() => playFrom(e.key, from)}><Icon name="play" />{t('frame.notes.playFrom', { time: clock(from) })}</button>}
        <button type="button" class={`fr-btn ${from == null ? 'fr-btn--primary' : ''}`} onClick={() => play(e.key)}><Icon name={here && playing.value ? 'pause' : 'play'} />{label}</button>
        {/* On a phone, "Add to Up next" reads "Up next" and Favorite is its icon (as in the reader's bar), so Play, Up next, Favorite and
            More fit one row at 390px, queued or not (Adam, December 1). Up next's name still says Add to Up next. */}
        <button type="button" class="fr-btn" aria-pressed={!!e.queued} aria-label={!e.queued && phone.value ? t('frame.upnext.addShort') : undefined}
          onClick={() => (e.queued ? dequeue(e.key) : enqueue(e.key))}>{e.queued ? t('frame.upnext.inIt') : phone.value ? t('frame.upnext.addPhone') : t('frame.upnext.addShort')}</button>
        <FavoriteBar x={e} reader />
        {/* On a phone, the rest sit behind More, so the show notes start higher up the screen. */}
        <HeadMore>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => enqueue(e.key, 'next')}>{t('frame.upnext.next')}</button>
        <AddTaskButton item={{ key: e.key, title: e.title, section: 'podcasts', seconds: e.duration ?? null }} />
        <WriteAboutButton item={{ key: e.key, title: e.title }} />
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => library.change(store.markRead(e.key, e.readAt ? null : Date.now()))}>{e.readAt ? t('frame.podcasts.markUnplayed') : t('frame.podcasts.markPlayed')}</button>
        {e.url && <a class="fr-btn fr-btn--quiet" href={e.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Icon name="ext" />{t('frame.podcasts.page')}</a>}
        </HeadMore>
      </div>
      <h2 class="fr-label">{t('frame.podcasts.notes')}</h2>
      <div class="fr-reader__text fr-episode__notes"><ItemText html={e.content ?? e.summary} base={e.url} /></div>
    </article>
  );
}
