// Watchlist (Entertainment; modules redesign, December 15; prototype "Watchlist"): movies and
// television on commons' Works tables, split on December 17 (Round 3) into the Movies and
// Television modules (app/records/movies.jsx, television.jsx), whose first tabs show these lists,
// each filtered by Watching, Want to watch or Finished. A show shows where you are and its next
// episode, with one tap to mark it watched; Upcoming is new episodes of the shows you follow and
// release dates of the movies you want to see. Television comes from TVmaze and movie dates
// from Wikidata (app/titles.js); no images, so nothing loads from them on the page.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import * as w from '@db/v2/store-watch.js';
import { library, useQuery } from '../library.js';
import { Empty, ConfirmButton } from '../ui.jsx';
import { FormSheet, Field } from '../FormSheet.jsx';
import { say } from '../toast.jsx';
import { restoreRow } from '../trash.js';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { EditTable } from '../EditTable.jsx';
import { search, details, findTitle, FRESH } from '../titles.js';
import { exportSheets, titlesFrom, alreadyHave } from '../watch-import.js';

/**
 * @typedef {{ key: string, workKey: string, type: 'Movie' | 'TV Series', name: string, released: string | null, about: string | null, imdb: string | null, wiki: string | null,
 *   site: string | null, qid: string | null, status: string, rating: number | null, started: string | null, finished: string | null, times: number,
 *   progressKey: string | null, progressName: string | null, progressNumber: number | null, progressSeason: number | null, seriesStatus: string | null, ended: string | null,
 *   epRuntime: number | null, runtime: number | null, releaseCountry: string | null, whereName: string | null, whereType: string | null, whereKey: string | null }} Row
 * @typedef {import('@db/v2/store-watch.js').Episode} Episode
 * @typedef {import('@db/v2/store-watch.js').Show & { episodes: Episode[] }} Show
 * @typedef {import('@db/v2/store-watch.js').Movie} Movie
 */

const FILTERS = /** @type {const} */ (['all', 'In Progress', 'Want To', 'Completed']);
const UPCOMING_DAYS = 120;
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
const iso = (/** @type {Date} */ d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const inDays = (/** @type {number} */ n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
/** Your country for which release date to show: your browser's region, else the US. */
const country = () => {
  const region = (typeof navigator !== 'undefined' ? navigator.language : '').split('-')[1]?.toUpperCase();
  return region && /^[A-Z]{2}$/.test(region) ? region : 'US';
};
/** "Wed, Dec 16", or with the year when it isn't this one. @param {string} d */
const dayWords = (d) => {
  const [y, m, day] = d.split('-').map(Number);
  if (!m) return String(y);
  return new Date(y, m - 1, day || 1).toLocaleDateString(undefined, day ? { weekday: 'short', month: 'short', day: 'numeric', ...(y === new Date().getFullYear() ? {} : { year: 'numeric' }) } : { month: 'long', year: 'numeric' });
};
const tvId = (/** @type {string} */ workKey) => workKey.startsWith('tvmaze:') ? workKey.slice(7) : null;
const minutes = (/** @type {number} */ n) => (n >= 60 ? t('frame.watchlist.hoursMinutes', { h: Math.floor(n / 60), m: n % 60 }) : t('frame.watchlist.minutes', { n }));
const starText = (/** @type {number | null} */ rating) => { const s = w.stars(rating); return s ? '★'.repeat(s) + '☆'.repeat(5 - s) : ''; };
const statusWord = (/** @type {string} */ s, /** @type {'Movie' | 'TV Series'} */ type) => t(`frame.watchlist.status.${s}${type === 'Movie' && s === 'Completed' ? '.movie' : ''}`);
/** Where you are, as the row says it. @param {Row} r */
const watchOf = (r) => ({ key: r.key, status: r.status, progressKey: r.progressKey, started: r.started, finished: r.finished, times: r.times });

/** Each show's episodes, from what this device keeps. */
function useShows() {
  const rows = /** @type {{ id: string, body: string, fetchedAt: number }[]} */ (useQuery('watch.cache', { source: 'tvmaze' }).result.value ?? []);
  return useMemo(() => new Map(rows.map((r) => { try { return [r.id, /** @type {Show} */ (JSON.parse(r.body))]; } catch { return [r.id, null]; } })), [rows]);
}

/**
 * Keeps shows' episodes and movies' dates current, once each time the screen opens: TVmaze for
 * a show (daily while it runs), Wikidata for a movie you haven't seen (weekly).
 * @param {Row[] | null} rows
 */
function useRefresh(rows) {
  const done = useRef(false);
  useEffect(() => {
    if (!rows || done.current) return;
    done.current = true;
    (async () => {
      const [tvKept, filmKept, releases] = await Promise.all([
        library.query('watch.cache', { source: 'tvmaze' }), library.query('watch.cache', { source: 'wikidata' }), library.query('watch.releases', {}),
      ]).then((x) => /** @type {any[][]} */ (x));
      const kept = (/** @type {any[]} */ list, /** @type {string} */ id) => list.find((k) => k.id === id) ?? null;
      for (const r of rows) {
        const id = tvId(r.workKey);
        if (id && r.status !== 'Dropped') {
          const got = await details('tvmaze', id, { kept: kept(tvKept, id), maxAge: r.seriesStatus === 'Ended' ? FRESH.ended : FRESH.running });
          if ('body' in got && got.fresh) {
            const changes = w.refreshShow(got.body, { status: r.seriesStatus, last: r.ended });
            if (changes.length) await library.change(changes);
          }
        } else if (r.type === 'Movie' && r.qid && r.status !== 'Completed' && !(r.released && r.released < inDays(-30))) {
          const got = await details('wikidata', r.qid, { kept: kept(filmKept, r.qid), maxAge: FRESH.movie });
          if ('body' in got && got.fresh) {
            const had = { releaseDate: r.released, releases: releases.filter((x) => x.workKey === r.workKey).map((x) => ({ key: x.key, primary: !!x.isPrimary })) };
            const changes = w.refreshMovie(got.body, had, country(), Date.now());
            if (changes.length) await library.change(changes);
          }
        }
      }
    })();
  }, [rows]);
}

/** Which of Watchlist's sheets is open, from the page's head (Add a movie, Import) or an empty list. */
export const watchSheet = signal(/** @type {null | { add: 'Movie' | 'TV Series' } | { import: true }} */ (null));

/**
 * Movies' or Television's own list (Round 3, December 17: Watchlist split in two): its filters,
 * cards or table, the Add and Import sheets the page's head opens, and the credit for TVmaze and
 * Wikidata. rows: everything on your watchlist (watch.list), so one import or search can bring in
 * both kinds.
 * @param {{ rows: Row[], type: 'Movie' | 'TV Series', view: string }} props
 */
export function WatchItems({ rows, type, view }) {
  const ready = useWords('watchlist');
  const shows = useShows();
  const [filter, setFilter] = useState(/** @type {typeof FILTERS[number]} */ ('all'));
  useRefresh(rows);
  if (!ready) return <div class="fr-r3view" />;
  const mine = rows.filter((r) => r.type === type);
  const list = mine.filter((r) => filter === 'all' || r.status === filter);
  const filters = FILTERS.filter((f) => type !== 'Movie' || f !== 'In Progress');
  const sheet = watchSheet.value;
  const close = () => { watchSheet.value = null; };
  const kind = type === 'Movie' ? 'movies' : 'television';
  return (
    <div class="fr-r3view fr-watch">
      {sheet && 'add' in sheet && <AddSheet type={sheet.add} onClose={close} have={rows} />}
      {sheet && 'import' in sheet && <ImportSheet onClose={close} have={rows} />}
      {!mine.length ? (
        <Empty title={t(`frame.watchlist.empty.${kind}.title`)} text={t(`frame.watchlist.empty.${kind}.text`)}>
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => { watchSheet.value = { add: type }; }}>{t(`frame.watchlist.add.${kind}`)}</button>
          <button type="button" class="fr-btn" onClick={() => { watchSheet.value = { import: true }; }}>{t('frame.watchlist.imp.title')}</button>
        </Empty>
      ) : (
        <>
          <div class="fr-watch__filters" role="group" aria-label={t('frame.watchlist.show')}>
            {filters.map((f) => <button key={f} type="button" class={`fr-chip ${filter === f ? 'is-on' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === 'all' ? t('frame.watchlist.filter.all') : statusWord(f, type)}</button>)}
          </div>
          {list.length ? view === 'table' ? <WatchTable rows={list} type={type} /> : <ul class="fr-resume__list">{list.map((r) => (r.type === 'Movie' ? <MovieCard key={r.key} r={r} /> : <ShowCard key={r.key} r={r} show={shows.get(/** @type {string} */ (tvId(r.workKey))) ?? null} />))}</ul>
            : <p class="fr-hint fr-watch__none">{t('frame.watchlist.noneHere')}</p>}
        </>
      )}
      <Credit />
    </div>
  );
}

/** What's coming for one kind: new episodes of your shows, or release dates of movies you want to see. @param {{ rows: Row[], type: 'Movie' | 'TV Series' }} props */
export function WatchComing({ rows, type }) {
  const ready = useWords('watchlist');
  const shows = useShows();
  useRefresh(rows);
  if (!ready) return <div class="fr-r3view" />;
  return (
    <div class="fr-r3view fr-watch">
      <Upcoming items={upcomingRows(rows.filter((r) => r.type === type), shows)} />
      <Credit />
    </div>
  );
}

/** How many movies you want to see come out in the next while, for Coming out's tab. @param {Row[]} rows */
export const comingCount = (rows) => rows.filter((r) => r.type === 'Movie' && r.status !== 'Completed' && r.status !== 'Dropped' && r.released && r.released.length === 10 && !(r.released < today()) && !(r.released > inDays(UPCOMING_DAYS))).length;

/** Where the titles' facts come from, with their licenses. */
function Credit() {
  return (
    <p class="fr-hint fr-watch__credit">
      {t('frame.watchlist.creditTv')} <a href="https://www.tvmaze.com" target="_blank" rel="noopener noreferrer">{t('frame.watchlist.tvmaze')}</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">{t('frame.watchlist.ccbysa')}</a>).{' '}
      {t('frame.watchlist.creditFilm')} <a href="https://www.wikidata.org" target="_blank" rel="noopener noreferrer">{t('frame.watchlist.wikidata')}</a>.
    </p>
  );
}

/** Movies or shows as a table you change in place (app/EditTable.jsx): status and stars. @param {{ rows: Row[], type: 'Movie' | 'TV Series' }} props */
function WatchTable({ rows, type }) {
  const statuses = type === 'Movie' ? ['Want To', 'Completed', 'Dropped'] : ['Want To', 'In Progress', 'On Hold', 'Completed', 'Dropped'];
  /** @type {import('../EditTable.jsx').Column<Row>[]} */
  const columns = [
    { id: 'name', label: t('frame.watchlist.col.name'), type: 'text', get: (r) => r.name, readOnly: () => true },
    { id: 'status', label: t('frame.watchlist.statusLabel'), type: 'select', get: (r) => r.status, required: true,
      options: statuses.map((s) => /** @type {[string, string]} */ ([s, statusWord(s, type)])), show: (_, v) => statusWord(String(v), type) },
    { id: 'stars', label: t('frame.watchlist.stars'), type: 'select', get: (r) => (w.stars(r.rating) ? String(w.stars(r.rating)) : null),
      options: [1, 2, 3, 4, 5].map((n) => /** @type {[string, string]} */ ([String(n), t('frame.watchlist.starsN', { n })])), show: (_, v) => (v ? '★'.repeat(Number(v)) : '') },
    type === 'Movie'
      ? { id: 'released', label: t('frame.watchlist.col.released'), type: 'date', get: (r) => r.released, readOnly: () => true, show: (_, v) => (typeof v === 'string' ? dayWords(v) : '') }
      : { id: 'at', label: t('frame.watchlist.col.at'), type: 'text', get: (r) => (r.progressSeason != null && r.progressNumber != null ? w.episodeCode({ season: r.progressSeason, number: r.progressNumber }) : null), readOnly: () => true },
  ];
  return <EditTable label={t(type === 'Movie' ? 'frame.watchlist.tab.movies' : 'frame.watchlist.tab.television')} rows={rows} rowKey={(r) => r.key} rowName={(r) => r.name} columns={columns}
    save={(r, p, undo) => [
      ...('status' in p ? (undo ? [/** @type {import('@db/v2/store.js').Change} */ ({ o: 'set', t: 'PersonWorks', k: r.key, v: { Status: r.status, StartedDate: r.started, FinishedDate: r.finished, TimesCompleted: r.times } })]
        : w.setStatus(watchOf(r), String(p.status), today()).changes) : []),
      ...('stars' in p ? w.rate(r.key, p.stars == null ? null : Number(p.stars)) : []),
    ]} />;
}

/** @typedef {{ date: string, what: string, kind: 'episode' | 'movie', key: string }} Coming */

/** New episodes of shows you follow and release dates of movies you want to see, soonest first. @param {Row[]} rows @param {Map<string, Show | null>} shows @returns {Coming[]} */
function upcomingRows(rows, shows) {
  const from = today();
  const to = inDays(UPCOMING_DAYS);
  /** @type {Coming[]} */ const out = [];
  for (const r of rows) {
    if (r.status === 'Completed' || r.status === 'Dropped') continue;
    if (r.type === 'Movie') {
      if (r.released && r.released.length === 10 && !(r.released < from) && !(r.released > to)) out.push({ date: r.released, what: t('frame.watchlist.comesOut', { name: r.name }), kind: 'movie', key: r.key });
      continue;
    }
    const s = shows.get(/** @type {string} */ (tvId(r.workKey)));
    for (const e of s?.episodes ?? []) {
      if (e.airdate && !(e.airdate < from) && !(e.airdate > to)) out.push({ date: e.airdate, what: t('frame.watchlist.episodeOf', { name: r.name, code: w.episodeCode(e), title: e.name ?? '' }), kind: 'episode', key: `${r.key} ${e.id}` });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** @param {{ items: Coming[] }} props */
function Upcoming({ items }) {
  if (!items.length) return <p class="fr-hint fr-watch__none">{t('frame.watchlist.upcomingNone', { n: UPCOMING_DAYS })}</p>;
  return (
    <ul class="fr-resume__list">
      {items.map((u) => (
        <li key={u.key} class="fr-resume__row fr-watch__coming">
          <Icon name={u.kind === 'movie' ? 'watchlist' : 'videos'} />
          <div class="fr-resume__main">
            <div class="fr-resume__name">{u.what}</div>
            <div class="fr-resume__meta">{dayWords(u.date)}{u.date === today() ? ` · ${t('frame.watchlist.today')}` : ''}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Links out: IMDb, Wikipedia, Wikidata, TVmaze, the official site. @param {{ r: Row }} props */
function Links({ r }) {
  const id = tvId(r.workKey);
  const links = [
    r.imdb && ['IMDb', `https://www.imdb.com/title/${encodeURIComponent(r.imdb)}/`],
    r.wiki && ['Wikipedia', `https://en.wikipedia.org/wiki/${encodeURIComponent(r.wiki)}`],
    id && ['TVmaze', `https://www.tvmaze.com/shows/${encodeURIComponent(id)}`],
    r.qid && ['Wikidata', `https://www.wikidata.org/wiki/${encodeURIComponent(r.qid)}`],
    r.site && [t('frame.watchlist.site'), r.site],
  ].filter(Boolean);
  if (!links.length) return null;
  return <p class="fr-watch__links">{links.map((l) => { const [label, url] = /** @type {[string, string]} */ (l); return <a key={url} href={url} target="_blank" rel="noopener noreferrer">{label}</a>; })}</p>;
}

/** Remove, with Undo. @param {{ r: Row }} props */
function RemoveButton({ r }) {
  return (
    <ConfirmButton class="fr-btn--quiet" label={t('frame.watchlist.remove')} confirm={t('frame.watchlist.removeSure')} onConfirm={() => {
      library.change(w.remove(r.key, Date.now()));
      say(t('frame.watchlist.removed', { name: r.name }), () => restoreRow('PersonWorks', r.key), t('frame.undo'));
    }} />
  );
}

/** @param {{ r: Row, show: Show | null }} props */
function ShowCard({ r, show }) {
  const [changing, setChanging] = useState(false);
  const eps = show?.episodes ?? [];
  const at = r.progressSeason != null && r.progressNumber != null ? { season: r.progressSeason, number: r.progressNumber } : null;
  const next = r.status === 'Completed' ? null : w.nextEpisode(eps, at);
  const out = next ? w.aired(next, today()) : false;
  const season = next?.season ?? at?.season ?? null;
  const inSeason = season != null ? eps.filter((e) => e.season === season) : [];
  const seen = at && season === at.season ? at.number : 0;
  const watched = () => {
    if (!show || !next) return;
    const r2 = w.watchedEpisode(watchOf(r), show, next, today(), Date.now());
    library.change(r2.changes);
    say(t(r2.done ? 'frame.watchlist.finishedShow' : 'frame.watchlist.watchedSaid', { name: r.name, code: w.episodeCode(next) }), () => library.change(r2.undo), t('frame.undo'));
  };
  let nextLine = '';
  if (!show) nextLine = t('frame.watchlist.loading');
  else if (r.status === 'Completed') nextLine = r.finished ? t('frame.watchlist.finishedOn', { date: dayWords(r.finished) }) : '';
  else if (next) nextLine = out ? t('frame.watchlist.nextOut', { code: w.episodeCode(next), title: next.name ?? '' }) : next.airdate ? t('frame.watchlist.nextOn', { code: w.episodeCode(next), date: dayWords(next.airdate) }) : t('frame.watchlist.nextNoDate', { code: w.episodeCode(next) });
  else nextLine = r.seriesStatus === 'Ended' || !!r.seriesStatus?.startsWith('Cancel') ? t('frame.watchlist.caughtUpEnded') : t('frame.watchlist.caughtUp');
  return (
    <li class="fr-resume__row fr-watch__card">
      <div class="fr-resume__main">
        <div class="fr-resume__name">{r.name}</div>
        <div class="fr-resume__meta">{[statusWord(r.status, r.type), r.whereName, r.rating ? starText(r.rating) : '', r.seriesStatus === 'Ended' ? t('frame.watchlist.ended') : ''].filter(Boolean).join(' · ')}</div>
        {r.status === 'In Progress' && inSeason.length > 0 && (
          <>
            <div class="fr-resume__meta fr-watch__progress">{t('frame.watchlist.seasonProgress', { season: /** @type {number} */ (season), n: Math.min(seen, inSeason.length), of: inSeason.length })}</div>
            <div class="fr-lists__bar" role="progressbar" aria-label={t('frame.watchlist.progressOf', { name: r.name })} aria-valuemin={0} aria-valuemax={inSeason.length} aria-valuenow={Math.min(seen, inSeason.length)}><span style={{ width: `${(Math.min(seen, inSeason.length) / inSeason.length) * 100}%` }} /></div>
          </>
        )}
        {nextLine && <div class="fr-resume__meta fr-watch__next">{nextLine}</div>}
        <details class="fr-watch__more">
          <summary>{t('frame.watchlist.details')}</summary>
          {r.about && <p>{r.about}</p>}
          <Links r={r} />
        </details>
      </div>
      <div class="fr-resume__acts">
        {next && out && <button type="button" class="fr-btn fr-btn--primary" onClick={watched}><Icon name="done" />{t('frame.watchlist.watchedIt', { code: w.episodeCode(next) })}</button>}
        <button type="button" class="fr-btn" onClick={() => setChanging(true)}><Icon name="edit" />{t('frame.watchlist.change')}</button>
        <RemoveButton r={r} />
      </div>
      {changing && <ChangeSheet r={r} episodes={eps} onClose={() => setChanging(false)} />}
    </li>
  );
}

/** @param {{ r: Row }} props */
function MovieCard({ r }) {
  const [changing, setChanging] = useState(false);
  const future = r.released && r.released > today();
  const watched = () => {
    const r2 = w.watchedMovie(watchOf(r), today());
    library.change(r2.changes);
    say(t('frame.watchlist.movieWatched', { name: r.name }), () => library.change(r2.undo), t('frame.undo'));
  };
  const release = !r.released ? t('frame.watchlist.noDate')
    : future ? t('frame.watchlist.comesOutOn', { date: dayWords(r.released) }) + (r.releaseCountry ? ` (${r.releaseCountry})` : '')
      : t('frame.watchlist.cameOut', { date: dayWords(r.released) });
  return (
    <li class="fr-resume__row fr-watch__card">
      <div class="fr-resume__main">
        <div class="fr-resume__name">{r.name}{r.released ? <span class="fr-watch__year"> ({r.released.slice(0, 4)})</span> : null}</div>
        <div class="fr-resume__meta">{[statusWord(r.status, r.type), r.runtime ? minutes(r.runtime) : '', r.whereName, r.rating ? starText(r.rating) : ''].filter(Boolean).join(' · ')}</div>
        <div class="fr-resume__meta fr-watch__next">{r.status === 'Completed' && r.finished ? t(r.times > 1 ? 'frame.watchlist.watchedTimes' : 'frame.watchlist.watchedOn', { date: dayWords(r.finished), n: r.times }) : release}</div>
        <details class="fr-watch__more">
          <summary>{t('frame.watchlist.details')}</summary>
          {r.about && <p>{r.about}</p>}
          <Links r={r} />
        </details>
      </div>
      <div class="fr-resume__acts">
        {!future && <button type="button" class={`fr-btn ${r.status === 'Completed' ? '' : 'fr-btn--primary'}`} onClick={watched}><Icon name="restart" />{t(r.status === 'Completed' ? 'frame.watchlist.watchedAgain' : 'frame.watchlist.watchedMovie')}</button>}
        <button type="button" class="fr-btn" onClick={() => setChanging(true)}><Icon name="edit" />{t('frame.watchlist.change')}</button>
        <RemoveButton r={r} />
      </div>
      {changing && <ChangeSheet r={r} episodes={[]} onClose={() => setChanging(false)} />}
    </li>
  );
}

/** Services you've noted before, for the Where field. */
function useServices() {
  const rows = /** @type {Row[]} */ (useQuery('watch.list').result.value ?? []);
  return [...new Set(rows.map((r) => r.whereName).filter(Boolean))].sort();
}

/** The last-episode-watched picker. @param {{ episodes: Episode[], value: string, onChange: (id: string) => void }} props */
function EpisodePick({ episodes, value, onChange }) {
  return (
    <Field label={t('frame.watchlist.lastWatched')} hint={t('frame.watchlist.lastWatchedHelp')}>
      <select class="fr-select" value={value} onChange={(e) => onChange(val(e))}>
        <option value="">{t('frame.watchlist.noneYet')}</option>
        {episodes.map((e) => <option key={e.id} value={String(e.id)}>{w.episodeCode(e)}{e.name ? ` · ${e.name}` : ''}</option>)}
      </select>
    </Field>
  );
}

/** Where you watch it: a service and how. @param {{ name: string, type: string, onName: (v: string) => void, onType: (v: string) => void }} props */
function WhereFields({ name, type, onName, onType }) {
  const services = useServices();
  return (
    <>
      <Field label={t('frame.watchlist.where')} hint={t('frame.watchlist.whereHelp')}>
        <input class="fr-input" type="text" list="fr-watch-services" value={name} maxLength={100} autoComplete="off" onInput={(e) => onName(val(e))} />
        <datalist id="fr-watch-services">{services.map((s) => <option key={s} value={/** @type {string} */ (s)} />)}</datalist>
      </Field>
      {name.trim() && (
        <Field label={t('frame.watchlist.how')}>
          <select class="fr-select" value={type} onChange={(e) => onType(val(e))}>{w.WHERE_TYPES.map((x) => <option key={x} value={x}>{t(`frame.watchlist.wtype.${x}`)}</option>)}</select>
        </Field>
      )}
    </>
  );
}

/** Find a show or a movie (one kind, as the page is Movies or Television) and add it. @param {{ type: 'Movie' | 'TV Series', onClose: () => void, have: Row[] }} props */
function AddSheet({ type, onClose, have }) {
  const known = new Set(/** @type {{ k: string }[]} */ (useQuery('watch.known').result.value ?? []).map((x) => x.k));
  const [words, setWords] = useState('');
  const [found, setFound] = useState(/** @type {null | { shows: any[], movies: any[], partial?: boolean }} */ (null));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState(/** @type {null | { type: 'tv', show: Show } | { type: 'movie', movie: Movie }} */ (null));
  const [status, setStatus] = useState('Want To');
  const [last, setLast] = useState('');
  const [where, setWhere] = useState('');
  const [whereType, setWhereType] = useState('Subscription');
  const reset = () => { setWords(''); setFound(null); setNote(''); setPicked(null); setStatus('Want To'); setLast(''); setWhere(''); };
  const haveKeys = new Set(have.map((r) => r.workKey));
  const find = async () => {
    setBusy(true); setNote(''); setFound(null);
    const r = await search(words.trim());
    setBusy(false);
    if (r?.error) { setNote(t(r.error === 'offline' ? 'frame.watchlist.offline' : 'frame.watchlist.searchFailed')); return; }
    const only = { ...r, shows: type === 'TV Series' ? r.shows : [], movies: type === 'Movie' ? r.movies : [] };
    setFound(only);
    if (!only.shows.length && !only.movies.length) setNote(t('frame.watchlist.nothingFound', { q: words.trim() }));
    else if (r.partial) setNote(t('frame.watchlist.partial'));
  };
  const pick = async (/** @type {'tv' | 'movie'} */ type, /** @type {string | number} */ id) => {
    setBusy(true); setNote('');
    const r = await details(type === 'tv' ? 'tvmaze' : 'wikidata', String(id), { maxAge: 0 });
    setBusy(false);
    if ('error' in r) { setNote(t('frame.watchlist.searchFailed')); return; }
    setPicked(type === 'tv' ? { type, show: r.body } : { type, movie: r.body });
    setStatus('Want To'); setLast('');
  };
  const save = () => {
    if (!picked) { find(); return; }
    const now = Date.now();
    /** @type {import('@db/v2/store.js').Change[]} */ let changes;
    let work;
    let name;
    if (picked.type === 'tv') {
      const s = picked.show;
      work = w.showKey(s.id);
      name = s.name;
      const lastEp = status === 'In Progress' ? s.episodes.find((e) => String(e.id) === last) ?? null : null;
      changes = w.addShow(s, { status, last: lastEp, exists: { work: known.has(`Works ${work}`), watch: known.has(`PersonWorks ${w.watchKey(work)}`) } }, now, today()).changes;
    } else {
      const m = picked.movie;
      work = w.movieKey(m.id);
      name = m.name;
      changes = w.addMovie(m, { status, country: country(), exists: { work: known.has(`Works ${work}`), watch: known.has(`PersonWorks ${w.watchKey(work)}`) } }, now, today()).changes;
    }
    if (where.trim()) changes.push(...w.setWhere(work, { name: where, type: whereType, orgExists: known.has(`Organizations ${w.orgKey(where)}`), exists: known.has(`WorkAvailability ${w.whereKey(work)}`) }, now));
    library.change(changes);
    say(t('frame.watchlist.added', { name }));
    onClose();
  };
  const result = (/** @type {'tv' | 'movie'} */ type, /** @type {any} */ x) => {
    const there = haveKeys.has(type === 'tv' ? w.showKey(x.id) : w.movieKey(x.id));
    const meta = type === 'tv' ? [x.year, x.network, x.status === 'Ended' ? t('frame.watchlist.ended') : ''].filter(Boolean).join(' · ') : x.note;
    return (
      <li key={`${type}${x.id}`} class="fr-watch__result">
        <div><b>{x.name}</b><div class="fr-resume__meta">{meta}</div></div>
        {there ? <span class="fr-hint">{t('frame.watchlist.already')}</span> : <button type="button" class="fr-btn" disabled={busy} onClick={() => pick(type, x.id)}>{t('frame.watchlist.pick')}</button>}
      </li>
    );
  };
  const statuses = picked?.type === 'movie' ? ['Want To', 'Completed'] : ['Want To', 'In Progress', 'Completed', 'On Hold'];
  return (
    <FormSheet open onClose={onClose} id="fr-watchadd" title={t(`frame.watchlist.add.${type === 'Movie' ? 'movies' : 'television'}`)} onSubmit={save} onClear={reset} busy={busy}
      submit={picked ? t('frame.watchlist.addIt') : t('frame.watchlist.search')} canSubmit={picked ? true : !!words.trim()}>
      {!picked ? (
        <>
          <Field label={t(`frame.watchlist.searchLabel.${type === 'Movie' ? 'movies' : 'television'}`)} wide hint={t('frame.watchlist.searchHelp')}>
            <input class="fr-input" type="search" value={words} maxLength={100} autoComplete="off" onInput={(e) => setWords(val(e))} />
          </Field>
          {note && <p class="fr-hint" role="status">{note}</p>}
          {found && found.shows.length > 0 && <><h3 class="fr-watch__h">{t('frame.watchlist.tab.television')}</h3><ul class="fr-watch__results">{found.shows.map((x) => result('tv', x))}</ul></>}
          {found && found.movies.length > 0 && <><h3 class="fr-watch__h">{t('frame.watchlist.tab.movies')}</h3><ul class="fr-watch__results">{found.movies.map((x) => result('movie', x))}</ul></>}
        </>
      ) : (
        <>
          <p class="fr-watch__picked"><b>{picked.type === 'tv' ? picked.show.name : picked.movie.name}</b>{' '}
            <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setPicked(null)}>{t('frame.watchlist.back')}</button></p>
          <Field label={t('frame.watchlist.statusLabel')}>
            <select class="fr-select" value={status} onChange={(e) => setStatus(val(e))}>{statuses.map((s) => <option key={s} value={s}>{statusWord(s, picked.type === 'tv' ? 'TV Series' : 'Movie')}</option>)}</select>
          </Field>
          {picked.type === 'tv' && status === 'In Progress' && <EpisodePick episodes={picked.show.episodes} value={last} onChange={setLast} />}
          <WhereFields name={where} type={whereType} onName={setWhere} onType={setWhereType} />
        </>
      )}
    </FormSheet>
  );
}

/** Time between two questions to the relay: its allowance is 30 a minute for each device. */
const PACE_MS = 2100;
const wait = (/** @type {number} */ ms) => new Promise((done) => setTimeout(done, ms));

/**
 * Brings in an IMDb or Letterboxd export (app/watch-import.js): the file is read here, then each
 * title is found one at a time, paced to the relay's allowance, and added as it's found with the
 * status, stars and day watched the file gives (none of them made up). Stop, or closing, keeps
 * what's added; importing the same file again skips those. One Undo takes them all out.
 * @param {{ onClose: () => void, have: Row[] }} props
 */
function ImportSheet({ onClose, have }) {
  const knownRows = /** @type {{ k: string }[]} */ (useQuery('watch.known').result.value ?? []);
  const [read, setRead] = useState(/** @type {null | ReturnType<typeof titlesFrom>} */ (null));
  const [failed, setFailed] = useState('');
  const [run, setRun] = useState(/** @type {null | { done: number, total: number, added: string[], missed: string[], end: '' | 'finished' | 'stopped' | 'offline' }} */ (null));
  const stop = useRef(false);
  useEffect(() => () => { stop.current = true; }, []);
  const fresh = read ? read.titles.filter((x) => !alreadyHave(x, have)) : [];
  const pick = async (/** @type {Event} */ e) => {
    const file = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0];
    setRead(null); setFailed(''); setRun(null);
    if (!file) return;
    try {
      const got = titlesFrom(await exportSheets(file));
      if (!got.titles.length) setFailed(t('frame.watchlist.imp.nothing'));
      else setRead(got);
    } catch { setFailed(t('frame.watchlist.imp.failed')); }
  };
  const go = async () => {
    stop.current = false;
    const known = new Set(knownRows.map((x) => x.k));
    const haveWorks = new Set(have.map((r) => r.workKey));
    const state = { done: 0, total: fresh.length, added: /** @type {string[]} */ ([]), missed: /** @type {string[]} */ ([]), end: /** @type {'' | 'finished' | 'stopped' | 'offline'} */ ('') };
    setRun({ ...state });
    for (const x of fresh) {
      if (stop.current) { state.end = 'stopped'; break; }
      const started = Date.now();
      const q = x.imdb ? { imdb: x.imdb, kind: x.kind } : { name: x.name, year: x.year ?? '' };
      let got = await findTitle(q);
      // Over the allowance: wait out the minute once, then go on.
      if ('error' in got && got.error === 'slow_down') { await wait(30_000); got = stop.current ? got : await findTitle(q); }
      if ('error' in got && got.error === 'offline') { state.end = 'offline'; break; }
      if ('error' in got) state.missed.push(x.year ? `${x.name} (${x.year})` : x.name);
      else {
        const now = Date.now();
        // A movie Wikidata has no English name for keeps the name the file gives it.
        if (got.type === 'movie' && !got.movie.name) got.movie.name = x.name;
        const work = got.type === 'tv' ? w.showKey(got.show.id) : w.movieKey(got.movie.id);
        if (!haveWorks.has(work)) {
          const exists = { work: known.has(`Works ${work}`), watch: known.has(`PersonWorks ${w.watchKey(work)}`) };
          const r = got.type === 'tv' ? w.addShow(got.show, { status: x.status, last: null, exists }, now, today()) : w.addMovie(got.movie, { status: x.status, country: country(), exists }, now, today());
          // What the file says, not today: the day you watched it only when it gives one.
          r.changes.push({ o: 'set', t: 'PersonWorks', k: r.key, v: { Rating: x.rating, StartedDate: null, FinishedDate: x.status === 'Completed' ? x.watched : null } });
          await library.change(r.changes);
          for (const c of r.changes) known.add(`${c.t} ${c.k}`);
          haveWorks.add(work);
          state.added.push(r.key);
        }
      }
      state.done += 1;
      setRun({ ...state });
      if (state.done < state.total) await wait(Math.max(0, PACE_MS - (Date.now() - started)));
    }
    if (!state.end) state.end = 'finished';
    setRun({ ...state });
    const keys = state.added;
    if (keys.length) say(t('frame.watchlist.imp.said', { n: keys.length }), () => library.change(keys.flatMap((k) => w.remove(k, Date.now()))), t('frame.undo'));
  };
  const going = !!run && !run.end;
  const submit = going ? t('frame.watchlist.imp.stop') : run ? t('frame.watchlist.imp.close') : t('frame.watchlist.imp.go', { n: fresh.length });
  const onSubmit = () => { if (going) stop.current = true; else if (run) onClose(); else go(); };
  const seen = fresh.filter((x) => x.status === 'Completed').length;
  return (
    <FormSheet open onClose={onClose} id="fr-watchimport" title={t('frame.watchlist.imp.title')} onSubmit={onSubmit} onClear={() => { stop.current = true; setRead(null); setFailed(''); setRun(null); }}
      submit={submit} canSubmit={going || !!run || fresh.length > 0}>
      {!run && (
        <>
          <p class="fr-hint">{t('frame.watchlist.imp.how')}{' '}
            <a href="https://www.imdb.com/list/ratings" target="_blank" rel="noopener noreferrer">{t('frame.watchlist.imp.imdb')}</a>
            {' · '}<a href="https://letterboxd.com/settings/data/" target="_blank" rel="noopener noreferrer">{t('frame.watchlist.imp.letterboxd')}</a></p>
          <Field label={t('frame.watchlist.imp.file')} wide hint={t('frame.watchlist.imp.fileHelp')}>
            <input class="fr-input" type="file" accept=".csv,.zip,text/csv,application/zip" onChange={pick} />
          </Field>
          {failed && <p class="fr-hint fr-watch__importnote" role="alert">{failed}</p>}
          {read && (
            <div class="fr-watch__importnote" role="status">
              <p><b>{t('frame.watchlist.imp.found', { n: read.titles.length, app: t(`frame.watchlist.imp.app.${read.app}`) })}</b>{' '}
                {t('frame.watchlist.imp.split', { seen: String(seen), want: String(fresh.length - seen) })}</p>
              {!!(read.titles.length - fresh.length) && <p class="fr-hint">{t('frame.watchlist.imp.have', { n: read.titles.length - fresh.length })}</p>}
              {read.skipped > 0 && <p class="fr-hint">{t('frame.watchlist.imp.skipped', { n: read.skipped })}</p>}
              {fresh.length > 0 && <p class="fr-hint">{t('frame.watchlist.imp.time', { n: Math.max(1, Math.ceil((fresh.length * PACE_MS) / 60_000)) })}</p>}
            </div>
          )}
        </>
      )}
      {run && (
        <div class="fr-watch__importnote">
          <div class="fr-records__meter">
            <span class="fr-records__bar" role="progressbar" aria-valuemin={0} aria-valuemax={run.total} aria-valuenow={run.done} aria-label={t('frame.watchlist.imp.title')}>
              <span style={{ width: `${run.total ? (run.done / run.total) * 100 : 100}%` }} /></span>
            <span class="fr-records__metertext" role="status">{t('frame.watchlist.imp.progress', { done: String(run.done), total: String(run.total) })}</span>
          </div>
          {run.end && <p role="status"><b>{t('frame.watchlist.imp.added', { n: run.added.length })}</b>{' '}
            {run.end === 'stopped' ? t('frame.watchlist.imp.stopped') : run.end === 'offline' ? t('frame.watchlist.imp.offline') : ''}</p>}
          {run.missed.length > 0 && (
            <details class="fr-watch__missed" open={!!run.end}>
              <summary>{t('frame.watchlist.imp.missed', { n: run.missed.length })}</summary>
              <ul>{run.missed.map((m, i) => <li key={i}>{m}</li>)}</ul>
            </details>
          )}
        </div>
      )}
    </FormSheet>
  );
}

/** Change status, where you are, stars and where you watch it. @param {{ r: Row, episodes: Episode[], onClose: () => void }} props */
function ChangeSheet({ r, episodes, onClose }) {
  const known = new Set(/** @type {{ k: string }[]} */ (useQuery('watch.known').result.value ?? []).map((x) => x.k));
  const at = episodes.find((e) => e.season === r.progressSeason && e.number === r.progressNumber);
  const [status, setStatus] = useState(r.status);
  const [last, setLast] = useState(at ? String(at.id) : '');
  const [stars, setStars] = useState(String(w.stars(r.rating) ?? ''));
  const [where, setWhere] = useState(r.whereName ?? '');
  const [whereType, setWhereType] = useState(r.whereType ?? 'Subscription');
  const reset = () => { setStatus(r.status); setLast(at ? String(at.id) : ''); setStars(String(w.stars(r.rating) ?? '')); setWhere(r.whereName ?? ''); };
  const save = () => {
    const now = Date.now();
    const changes = [...w.setStatus(watchOf(r), status, today()).changes];
    const id = tvId(r.workKey);
    if (id && last !== (at ? String(at.id) : '')) changes.push(...w.setProgress(watchOf(r), Number(id), episodes.find((e) => String(e.id) === last) ?? null, now));
    if (stars !== String(w.stars(r.rating) ?? '')) changes.push(...w.rate(r.key, stars ? Number(stars) : null));
    if (where.trim() !== (r.whereName ?? '') || (where.trim() && whereType !== r.whereType)) {
      changes.push(...w.setWhere(r.workKey, { name: where, type: whereType, orgExists: known.has(`Organizations ${w.orgKey(where || 'x')}`), exists: !!r.whereKey || known.has(`WorkAvailability ${w.whereKey(r.workKey)}`) }, now));
    }
    if (changes.length) library.change(changes);
    say(t('frame.watchlist.saved', { name: r.name }));
    onClose();
  };
  const statuses = r.type === 'Movie' ? ['Want To', 'Completed', 'Dropped'] : w.STATUSES;
  return (
    <FormSheet open onClose={onClose} id="fr-watchchange" title={r.name} onSubmit={save} onClear={reset} submit={t('frame.watchlist.save')}>
      <Field label={t('frame.watchlist.statusLabel')}>
        <select class="fr-select" value={status} onChange={(e) => setStatus(val(e))}>{statuses.map((s) => <option key={s} value={s}>{statusWord(s, r.type)}</option>)}</select>
      </Field>
      {r.type === 'TV Series' && episodes.length > 0 && <EpisodePick episodes={episodes} value={last} onChange={setLast} />}
      <Field label={t('frame.watchlist.stars')}>
        <select class="fr-select" value={stars} onChange={(e) => setStars(val(e))}>
          <option value="">{t('frame.watchlist.noStars')}</option>
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={String(n)}>{t('frame.watchlist.starsN', { n })}</option>)}
        </select>
      </Field>
      <WhereFields name={where} type={whereType} onName={setWhere} onType={setWhereType} />
    </FormSheet>
  );
}
