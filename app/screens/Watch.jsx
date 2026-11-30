// Movies and shows, in Videos (R13 step 3; prototype round 5): Next to watch (each show
// you follow at its next episode), Watchlist, Coming soon, Watched and Everything; a show's
// page with its seasons; a movie's or special's page; a TMDB title or person not yet in
// your library. What TMDB knows is kept on this device (app/tmdb.js) and credited.

import { useEffect, useState } from 'preact/hooks';
import { t, getFormatLocale } from '@core/catalog.js';
import { when, localDay } from '@core/time.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { route, href, navigate } from '../router.js';
import { pref, setPref } from '../prefs.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { say } from '../toast.jsx';
import { restoreRow } from '../trash.js';
import { addOpen } from '../Add.jsx';
import { Poster } from '../Poster.jsx';
import { WatchSwitch } from './WatchSwitch.jsx';
import { AddTaskButton } from '../AddTask.jsx';
import { WriteAboutButton } from '../WriteAbout.jsx';
import { details, country } from '../tmdb.js';
import { tmdbNumber, followShowFrom, addMovie, seasonAndNumber, checkShow } from '../screen-reader.js';
import { today } from '../journal.js';
import { codeOf, dayOf, comingWords, comingPath } from '@core/screen.js';
import { syncOccasions } from '../occasions.js';
import { Stars, Again, starMarks, starsWords } from '../Stars.jsx';
import { useWords } from '../words.js';

const VIEWS = ['next', 'watchlist', 'coming', 'watched', 'all'];

/** What TMDB knows about one thing, loaded once per id (from this device when fresh). @param {'movie' | 'tv' | 'season' | 'person'} kind @param {string | number | null} id */
export function useTmdb(kind, id) {
  const [got, setGot] = useState(/** @type {any} */ (undefined));
  useEffect(() => {
    if (id == null) return undefined;
    let alive = true;
    setGot(undefined);
    details(kind, id).then((r) => { if (alive) setGot(r); });
    return () => { alive = false; };
  }, [kind, id]);
  return got;
}

/** A moment, as the day it falls on here. @param {number} at */
const dayAt = (at) => { const d = new Date(at); return d.toLocaleDateString(getFormatLocale(), { weekday: 'short', month: 'short', day: 'numeric', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }); };
const minutes = (/** @type {number | null | undefined} */ s) => (s ? t('frame.watch.minutes', { n: Math.round(s / 60) }) : '');

/** Where to watch, in your country, credited. @param {{ p: any, short?: boolean }} props */
export function Providers({ p, short = false }) {
  if (!p) return short ? null : <p class="fr-hint">{t('frame.watch.nowhere', { country: country() })}</p>;
  const groups = /** @type {[string, string[]][]} */ ([['stream', p.stream], ['free', p.free], ['ads', p.ads], ['rent', p.rent], ['buy', p.buy]]).filter(([, l]) => l?.length);
  if (short) {
    const first = groups[0];
    return first ? <span class="fr-watch-provs">{first[1].slice(0, 3).map((n) => <span key={n} class="fr-chip fr-watch-prov">{n}</span>)}</span> : null;
  }
  if (!groups.length) return <p class="fr-hint">{t('frame.watch.nowhere', { country: country() })}</p>;
  return (
    <div class="fr-watch-where">
      {groups.map(([how, list]) => (
        <p key={how} class="fr-watch-provs"><span class="fr-label">{t(`frame.watch.how.${how}`)}</span>{list.map((n) => <span key={n} class="fr-chip fr-watch-prov">{n}</span>)}</p>
      ))}
      <p class="fr-hint">{t('frame.watch.whereFrom', { country: country() })}{p.link ? ' ' : ''}{p.link && <a class="fr-link" href={p.link} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t('frame.watch.allWays')}</a>}</p>
    </div>
  );
}

/** TMDB's credit, as its terms ask. */
export const Credit = () => <p class="fr-hint fr-watch-credit">{t('frame.watch.credit')}</p>;

/** Cast and crew, each opening their page. @param {{ d: any }} props */
function People({ d }) {
  const all = [...(d?.crew ?? []), ...(d?.cast ?? [])];
  if (!all.length) return null;
  return (
    <section aria-labelledby="fr-watch-people">
      <h2 class="fr-label" id="fr-watch-people">{t('frame.watch.people')}</h2>
      <ul class="fr-chips fr-watch-people">
        {all.map((c, i) => <li key={`${c.id}-${i}`}><a class="fr-chip" href={href(`/videos/person/${c.id}`)}>{c.name}{c.role ? <span class="fr-muted">{` · ${c.role}`}</span> : null}</a></li>)}
      </ul>
    </section>
  );
}

/** One show at its next episode, with Watched. @param {{ x: any }} props */
function NextRow({ x }) {
  const d = useTmdb('tv', tmdbNumber(x.platformId));
  const e = seasonAndNumber(x.nextVideoId);
  return (
    <li class="fr-watch-row">
      <a class="fr-watch-row__open" href={href(`/videos/show/${encodeURIComponent(x.key)}`)}>
        <Poster src={x.imageUrl} name={x.name} size="fr-poster--small" />
        <span class="fr-watch-row__body">
          <span class="fr-watch-row__title">{x.name}</span>
          <span class="fr-rows__meta">{[codeOf(e), x.nextTitle, minutes(x.nextDuration), x.left > 1 ? t('frame.watch.toCatchUp', { n: x.left }) : ''].filter(Boolean).join(' · ')}</span>
          <Providers p={d?.providers} short />
        </span>
      </a>
      <button type="button" class="fr-btn" onClick={() => library.change(store.markRead(x.nextKey, Date.now()))} aria-label={t('frame.watch.watchedOne', { name: x.name, code: codeOf(e) })}>
        <Icon name="check" />{t('frame.watch.watched')}
      </button>
    </li>
  );
}

/** A poster card for a movie, special or show. @param {{ x: any, path: string, sub: string }} props */
function Card({ x, path, sub }) {
  return (
    <li class="fr-watch-card">
      <a href={href(path)}>
        <Poster src={x.imageUrl} name={x.title ?? x.name} />
        <span class="fr-watch-card__title">{x.kind === 'Special' ? <span class="fr-badge">{t('frame.watch.special')}</span> : null}{x.title ?? x.name}</span>
        <span class="fr-rows__meta">{sub}</span>
      </a>
    </li>
  );
}

const titlePath = (/** @type {string} */ key) => `/videos/title/${encodeURIComponent(key)}`;
const showPath = (/** @type {string} */ key) => `/videos/show/${encodeURIComponent(key)}`;

/** Asks TMDB about each show you follow once, so Coming soon and where to watch are there. @param {any[]} shows */
function useShowsKnown(shows) {
  useEffect(() => {
    let alive = true;
    (async () => { for (const s of shows) { if (!alive) return; await details('tv', /** @type {number} */ (tmdbNumber(s.platformId))); } })();
    return () => { alive = false; };
  }, [shows.map((s) => s.key).join()]);
}

export function WatchScreen() {
  const view = VIEWS.includes(route.value.params.view) ? route.value.params.view : (VIEWS.includes(pref('watch.view')) ? pref('watch.view') : 'next');
  const shows = /** @type {any[]} */ (useQuery('screen.shows').result.value ?? []);
  const list = /** @type {any[]} */ (useQuery('screen.titles', { which: 'watchlist' }).result.value ?? []);
  const all = /** @type {any[]} */ (useQuery('screen.titles', { which: 'all' }).result.value ?? []);
  // The day, not the moment: parameters that change every render would ask again every render.
  const day = localDay();
  const coming = /** @type {any[]} */ (useQuery('screen.coming', { country: country(), today: day, now: Date.parse(day) }).result.value ?? []);
  const watched = /** @type {any[]} */ (useQuery('screen.watched', { limit: 100 }).result.value ?? []);
  const rateWords = useWords('rate');
  useShowsKnown(shows);
  // A paused show is out of Next to watch, still followed (the module research, Library quick win 4).
  const next = shows.filter((s) => s.nextKey && s.status !== 'Paused');
  const go = (/** @type {string} */ v) => { setPref('watch.view', v); navigate(`/videos/watch/${v}`, { replace: true }); };
  const counts = /** @type {Record<string, number>} */ ({ next: next.length, watchlist: list.length, coming: coming.length });
  const add = () => { addOpen.value = { section: 'videos', mode: 'movie' }; };
  const empty = !shows.length && !all.length && !coming.length;
  return (
    <div class="fr-screen fr-watch">
      {/* Empty, the empty state's own Add is the one way in, with no row of zeros above it. */}
      <ScreenHead title={t('frame.section.videos')} sub={empty ? undefined : t('frame.watch.sub', { n: shows.length, next: next.length, list: list.length, coming: coming.length })}
        actions={empty ? undefined : <button type="button" class="fr-btn fr-btn--primary" onClick={add}><Icon name="plus" />{t('frame.watch.add')}</button>} />
      <WatchSwitch on="watch" />
      {!empty && (
        <div class="fr-seg fr-watch-views" role="radiogroup" aria-label={t('frame.watch.view')}>
          {VIEWS.map((v) => <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => go(v)}>{t(`frame.watch.views.${v}`)}{counts[v] ? <span class="fr-num">{` ${counts[v]}`}</span> : null}</button>)}
        </div>
      )}
      {empty && (
        <Empty title={t('frame.watch.empty')} text={t('frame.watch.emptyText')}>
          <button type="button" class="fr-btn fr-btn--primary" onClick={add}><Icon name="plus" />{t('frame.watch.add')}</button>
        </Empty>
      )}
      {!empty && view === 'next' && (next.length
        ? <ul class="fr-watch-list">{next.map((x) => <NextRow key={x.key} x={x} />)}</ul>
        : <Empty title={t('frame.watch.caughtUp')} text={shows.length ? t('frame.watch.caughtUpText') : t('frame.watch.noShows')} />)}
      {!empty && view === 'watchlist' && (list.length
        ? <ul class="fr-watch-grid">{list.map((x) => <Card key={x.key} x={x} path={titlePath(x.key)} sub={x.releaseAt && x.releaseAt > Date.now() ? t('frame.watch.out', { day: dayAt(x.releaseAt) }) : minutes(x.duration)} />)}</ul>
        : <Empty title={t('frame.watch.listEmpty')} text={t('frame.watch.listEmptyText')} />)}
      {!empty && view === 'coming' && (coming.length
        ? (
          <ul class="fr-watch-list">
            {coming.map((c) => (
              <li key={`${c.what}-${c.key}`} class="fr-watch-row">
                <a class="fr-watch-row__open" href={href(comingPath(c))}>
                  <Poster src={c.imageUrl} name={c.name} size="fr-poster--small" />
                  <span class="fr-watch-row__body">
                    <span class="fr-watch-row__title">{c.name}</span>
                    <span class="fr-rows__meta">{[comingWords(c), c.provider ?? c.network ?? ''].filter(Boolean).join(' · ')}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )
        : <Empty title={t('frame.watch.comingEmpty')} text={t('frame.watch.comingEmptyText')} />)}
      {!empty && view === 'watched' && (watched.length
        ? (
          <ul class="fr-watch-list">
            {watched.map((w) => (
              <li key={w.key} class="fr-watch-row is-read">
                <a class="fr-watch-row__open" href={href(w.kind === 'Episode' ? showPath(w.sourceKey) : titlePath(w.key))}>
                  <Poster src={w.imageUrl} name={w.show ?? w.title} size="fr-poster--small" />
                  <span class="fr-watch-row__body">
                    <span class="fr-watch-row__title">{w.kind === 'Episode' ? w.show : w.title}</span>
                    <span class="fr-rows__meta">{[w.kind === 'Episode' ? `${codeOf(seasonAndNumber(w.videoId))} · ${w.title}` : t(`frame.watch.kind.${w.kind}`), t('frame.watch.watchedWhen', { when: when(w.readAt) })].join(' · ')}
                      {w.stars && rateWords ? <> · <span class="fr-stars__marks" aria-hidden="true">{starMarks(w.stars)}</span><span class="sy-visually-hidden">{starsWords(w.stars)}</span></> : null}
                      {w.again && rateWords ? ` · ${t('frame.rate.times', { n: w.again + 1 })}` : null}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )
        : <Empty title={t('frame.watch.watchedEmpty')} text="" />)}
      {!empty && view === 'all' && (
        <ul class="fr-watch-grid">
          {shows.map((x) => <Card key={x.key} x={x} path={showPath(x.key)} sub={x.status === 'Paused' ? t('frame.watch.pausedShort') : x.nextKey ? t('frame.watch.nextIs', { code: codeOf(seasonAndNumber(x.nextVideoId)) }) : t('frame.watch.caughtUp')} />)}
          {all.map((x) => <Card key={x.key} x={x} path={titlePath(x.key)} sub={x.readAt ? t('frame.watch.watchedWhen', { when: when(x.readAt) }) : x.favoritedAt ? t('frame.watch.onList') : t(`frame.watch.kind.${x.kind}`)} />)}
        </ul>
      )}
      <Credit />
    </div>
  );
}

/** A season's episodes: the ones you have to tick, the ones still to air shown. @param {{ show: any, n: number, have: any[], spoilers: boolean, nextKey: string | null, open: boolean }} props */
function Season({ show, n, have, spoilers, nextKey, open }) {
  const [shown, setShown] = useState(open);
  const id = tmdbNumber(show.platformId);
  const d = useTmdb('season', shown ? `${id}/${n}` : null);
  const mine = have.filter((e) => seasonAndNumber(e.videoId).season === n);
  const seen = mine.filter((e) => e.readAt).length;
  const unseen = mine.filter((e) => !e.readAt);
  const today = localDay();
  const eps = /** @type {any[]} */ (d?.episodes ?? mine.map((e) => ({ n: seasonAndNumber(e.videoId).episode, title: e.title })));
  const nextN = nextKey ? mine.find((e) => e.key === nextKey) : null;
  return (
    <details class="fr-watch-season" open={open} onToggle={(e) => setShown(/** @type {HTMLDetailsElement} */ (e.currentTarget).open)}>
      <summary><b>{t('frame.watch.season', { n })}</b> <span class="fr-muted">{t('frame.watch.seasonSeen', { seen, n: mine.length })}</span></summary>
      <ul class="fr-watch-eps">
        {eps.map((e) => {
          const item = mine.find((m) => seasonAndNumber(m.videoId).episode === e.n);
          const future = !item && (!e.airDate || e.airDate > today);
          const hide = spoilers && !item?.readAt && item?.key !== nextKey && nextN != null && (item ? item.airedAt > nextN.airedAt : true);
          const name = hide || !e.title ? t('frame.watch.episodeN', { n: e.n }) : e.title;
          return (
            <li key={e.n} class={`fr-watch-ep ${item?.readAt ? 'is-read' : ''} ${future ? 'is-future' : ''}`}>
              <label>
                <input type="checkbox" checked={Boolean(item?.readAt)} disabled={!item}
                  onChange={(ev) => item && library.change(store.markRead(item.key, /** @type {HTMLInputElement} */ (ev.currentTarget).checked ? Date.now() : null))}
                  aria-label={t('frame.watch.watchedOne', { name: show.name, code: codeOf({ season: n, episode: e.n }) })} />
                <span class="fr-num fr-muted">{e.n}</span>
                <span class="fr-watch-ep__title">{name}</span>
              </label>
              <span class="fr-rows__meta">{[future ? t('frame.watch.airsOn', { day: e.airDate ? dayOf(e.airDate) : t('frame.watch.tba') }) : dayOf(e.airDate), e.runtime ? t('frame.watch.minutes', { n: e.runtime }) : ''].filter(Boolean).join(' · ')}</span>
              {!hide && e.overview && item?.key === nextKey ? <p class="fr-watch-ep__over">{e.overview}</p> : null}
            </li>
          );
        })}
      </ul>
      {Boolean(unseen.length) && (
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => library.change(store.markRead(unseen.map((e) => e.key), Date.now()))}>{t('frame.watch.seasonWatched', { n })}</button>
      )}
    </details>
  );
}

export function ShowScreen() {
  const key = route.value.params.id;
  const show = /** @type {any} */ (useQuery('screen.show', { key }).result.value);
  const have = /** @type {any[]} */ (useQuery('screen.episodes', { key }).result.value ?? []);
  const d = useTmdb('tv', show ? tmdbNumber(show.platformId) : null);
  if (show === undefined) return <div class="fr-screen" aria-busy="true" />;
  if (!show || show.trashedAt) return <div class="fr-screen"><h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{t('frame.watch.gone')}</h1><Empty title={t('frame.watch.gone')}><a class="fr-btn" href={href('/videos/watch')}>{t('frame.watch.title')}</a></Empty></div>;
  const next = have.find((e) => !e.readAt) ?? null;
  const nextCode = next ? seasonAndNumber(next.videoId) : null;
  const seasons = /** @type {any[]} */ (d?.seasons ?? [...new Set(have.map((e) => seasonAndNumber(e.videoId).season))].map((n) => ({ n })));
  const openSeason = nextCode?.season ?? d?.next?.season ?? seasons[seasons.length - 1]?.n;
  const unfollow = async () => {
    await library.change(store.unfollow(show.key, Date.now()));
    say(t('frame.watch.unfollowed', { name: show.name }), () => restoreRow('Sources', show.key));
    navigate('/videos/watch');
  };
  const write = async () => {
    const made = store.addJournalEntry({ date: today(), status: 'Draft', title: null, links: [{ table: 'Sources', key: show.key }], now: Date.now() });
    await library.change(made.changes);
    navigate(`/journal/${encodeURIComponent(made.key)}`);
  };
  const spoilers = pref('movies.spoilers') !== false;
  return (
    <article class="fr-screen fr-watch-page" aria-labelledby="fr-title">
      <p class="fr-hint"><a class="fr-link" href={href('/videos/watch')}><Icon name="back" />{t('frame.watch.title')}</a></p>
      <div class="fr-watch-head">
        <Poster src={show.imageUrl ?? d?.poster} name={show.name} size="fr-poster--big" />
        <div class="fr-watch-head__info">
          <h1 class="fr-head__title" id="fr-title" tabIndex={-1}>{show.name}</h1>
          <p class="fr-rows__meta">{[t('frame.watch.kind.Series'), d?.year ? (d.lastYear ? `${d.year}–${d.lastYear}` : t('frame.watch.since', { year: d.year })) : '', d?.network, d?.status, (d?.genres ?? []).join(', ')].filter(Boolean).join(' · ')}</p>
          {(d?.overview ?? show.overview) && <p class="fr-watch-over">{d?.overview ?? show.overview}</p>}
          <div class="fr-toolbar">
            <button type="button" class="fr-btn" aria-pressed="true" onClick={unfollow}><Icon name="check" />{t('frame.watch.following')}</button>
            <button type="button" class="fr-btn fr-btn--quiet" onClick={write}><Icon name="journal" />{t('frame.journal.writeAbout')}</button>
            <button type="button" class="fr-btn fr-btn--quiet" onClick={() => checkShow(show, { fresh: true })}>{t('frame.watch.checkNow')}</button>
            <button type="button" class="fr-btn fr-btn--quiet" aria-pressed={show.status === 'Paused'} onClick={() => {
              const paused = show.status === 'Paused';
              library.change(store.sourceStatus(show.key, paused ? 'Following' : 'Paused'));
              say(paused ? t('frame.watch.resumed', { name: show.name }) : t('frame.watch.pausedSaid', { name: show.name }), () => library.change(store.sourceStatus(show.key, paused ? 'Paused' : 'Following')), t('frame.undo'));
            }}>{show.status === 'Paused' ? t('frame.watch.resume') : t('frame.watch.pause')}</button>
          </div>
        </div>
      </div>
      {next && (
        <section class="fr-setcard fr-watch-next" aria-labelledby="fr-watch-next">
          <h2 class="fr-label" id="fr-watch-next">{t('frame.watch.nextUp')}</h2>
          <div class="fr-watch-next__row">
            <span><b>{`${codeOf(/** @type {any} */ (nextCode))} · ${next.title}`}</b><span class="fr-rows__meta">{[minutes(next.duration), t('frame.watch.aired', { day: dayAt(next.airedAt) })].filter(Boolean).join(' · ')}</span></span>
            <button type="button" class="fr-btn fr-btn--primary" onClick={() => library.change(store.markRead(next.key, Date.now()))}><Icon name="check" />{t('frame.watch.watched')}</button>
          </div>
          <div class="fr-toolbar"><AddTaskButton item={{ key: next.key, title: `${show.name} ${codeOf(/** @type {any} */ (nextCode))}`, section: 'videos', seconds: next.duration ?? null }} /></div>
        </section>
      )}
      {d?.next && (
        <p class="fr-setcard fr-watch-coming">{d.next.episode === 1 ? t('frame.watch.premieresOn', { s: d.next.season, day: dayOf(d.next.airDate) }) : t('frame.watch.airsNext', { code: codeOf({ season: d.next.season, episode: d.next.episode }), day: dayOf(d.next.airDate) })}</p>
      )}
      <section aria-labelledby="fr-watch-where">
        <h2 class="fr-label" id="fr-watch-where">{t('frame.watch.where', { country: country() })}</h2>
        {d === undefined ? <p class="fr-hint" role="status">{t('frame.watch.asking')}</p> : <Providers p={d?.providers} />}
      </section>
      <section aria-labelledby="fr-watch-seasons">
        <h2 class="fr-label" id="fr-watch-seasons">{t('frame.watch.seasons')}</h2>
        {seasons.map((s) => <Season key={s.n} show={show} n={s.n} have={have} spoilers={spoilers} nextKey={next?.key ?? null} open={s.n === openSeason} />)}
      </section>
      <People d={d} />
      {d?.error && <p class="fr-hint">{t(`frame.watch.error.${d.error === 'not_configured' || d.error === 'offline' ? d.error : 'unavailable'}`)}</p>}
      <Credit />
    </article>
  );
}

/** A day as YYYY-MM-DD here. @param {number} at */
const ymdOf = (at) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/**
 * When you watched it (the module research, Library quick wins): Watched marks it now; the
 * day can be changed to when it really was, for a diary that's right. Kept as noon that
 * day here, so it never slips a day in another time zone; never later than today.
 * @param {{ x: any, listed: boolean }} props
 */
function WatchedOn({ x, listed }) {
  return (
    <label class="fr-watch-on">
      <span class="fr-muted">{t('frame.watch.watchedOn')}</span>
      <input class="fr-input" type="date" value={ymdOf(x.readAt)} max={ymdOf(Date.now())} required onChange={(e) => {
        const v = /** @type {HTMLInputElement} */ (e.currentTarget).value;
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
        if (!m) return;
        const at = Math.min(Date.now(), new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).getTime());
        library.change(store.watched(x.key, at, listed));
      }} />
    </label>
  );
}

/** Watchlist and Watched for a movie or special in your library. @param {{ x: any }} props */
function TitleActions({ x }) {
  const listed = Boolean(x.favoritedAt);
  return (
    <>
      <div class="fr-toolbar">
        <button type="button" class={`fr-btn ${listed ? '' : 'fr-btn--primary'}`} aria-pressed={listed} onClick={() => library.change(store.favorite(x.key, listed ? null : Date.now()))}>
          <Icon name="saved" />{listed ? t('frame.watch.onList') : t('frame.watch.addToList')}
        </button>
        <button type="button" class="fr-btn" aria-pressed={Boolean(x.readAt)} onClick={() => library.change(store.watched(x.key, x.readAt ? null : Date.now(), listed))}>
          <Icon name="check" />{x.readAt ? t('frame.watch.watchedWhen', { when: dayAt(x.readAt) }) : t('frame.watch.watched')}
        </button>
        {x.readAt && <WatchedOn x={x} listed={listed} />}
        {x.readAt && <Stars x={x} />}
        <WriteAboutButton item={{ key: x.key, title: x.title }} />
        <AddTaskButton item={{ key: x.key, title: x.title, section: 'videos', seconds: x.duration ?? null }} />
      </div>
      <Again x={x} />
    </>
  );
}

/** A movie's or special's facts and where to watch. @param {{ d: any, name: string, poster: string | null, children: any }} props */
function TitleBody({ d, name, poster, children }) {
  const kind = d?.special ? 'Special' : 'Movie';
  const upcoming = Boolean(d?.releaseDay) && String(d?.releaseDay) > localDay();
  return (
    <>
      <div class="fr-watch-head">
        <Poster src={poster ?? d?.poster} name={name} size="fr-poster--big" />
        <div class="fr-watch-head__info">
          <h1 class="fr-head__title" id="fr-title" tabIndex={-1}>{name}</h1>
          <p class="fr-rows__meta">{[t(`frame.watch.kind.${kind}`), d?.year, d?.runtime ? t('frame.watch.minutes', { n: d.runtime }) : '', (d?.genres ?? []).join(', ')].filter(Boolean).join(' · ')}</p>
          {d?.overview && <p class="fr-watch-over">{d.overview}</p>}
          {children}
        </div>
      </div>
      {upcoming && <p class="fr-setcard fr-watch-coming">{t('frame.watch.releasesOn', { day: dayOf(d.releaseDay) })}</p>}
      <section aria-labelledby="fr-watch-where">
        <h2 class="fr-label" id="fr-watch-where">{t('frame.watch.where', { country: country() })}</h2>
        {d === undefined ? <p class="fr-hint" role="status">{t('frame.watch.asking')}</p> : <Providers p={d?.providers} />}
      </section>
      <People d={d} />
      {d?.error && <p class="fr-hint">{t(`frame.watch.error.${d.error === 'not_configured' || d.error === 'offline' ? d.error : 'unavailable'}`)}</p>}
      <Credit />
    </>
  );
}

export function TitleScreen() {
  const key = route.value.params.id;
  const x = /** @type {any} */ (useQuery('screen.title', { key }).result.value);
  const id = x ? Number(String(x.videoId).split('/')[1]) : null;
  const d = useTmdb('movie', id);
  if (x === undefined) return <div class="fr-screen" aria-busy="true" />;
  if (!x || x.inTrash) return <div class="fr-screen"><h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{t('frame.watch.gone')}</h1><Empty title={t('frame.watch.gone')}><a class="fr-btn" href={href('/videos/watch')}>{t('frame.watch.title')}</a></Empty></div>;
  const remove = async () => {
    await library.change(store.trash('Items', x.key, Date.now()));
    say(t('frame.watch.removed', { name: x.title }), () => restoreRow('Items', x.key));
    navigate('/videos/watch');
  };
  return (
    <article class="fr-screen fr-watch-page" aria-labelledby="fr-title">
      <p class="fr-hint"><a class="fr-link" href={href('/videos/watch')}><Icon name="back" />{t('frame.watch.title')}</a></p>
      <TitleBody d={d} name={x.title} poster={x.imageUrl}>
        <TitleActions x={x} />
      </TitleBody>
      <button type="button" class="fr-btn fr-btn--quiet fr-btn--dangerText" onClick={remove}><Icon name="trash" />{t('frame.watch.remove')}</button>
    </article>
  );
}

/** Following a show: where you are in it first. @param {{ d: any }} props */
function FollowWith({ d }) {
  const [where, setWhere] = useState(/** @type {string} */ ('caught'));
  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const [busy, setBusy] = useState(false);
  const seasons = /** @type {any[]} */ (d.seasons ?? []);
  const go = async () => {
    setBusy(true);
    const k = await followShowFrom({ id: d.id, name: d.name, poster: d.poster, overview: d.overview }, where === 'pick' ? { season, episode } : /** @type {'start' | 'caught'} */ (where));
    say(t('frame.watch.followed', { name: d.name }));
    navigate(showPath(k), { replace: true });
  };
  return (
    <fieldset class="fr-setcard fr-watch-follow">
      <legend class="fr-label">{t('frame.watch.whereAreYou')}</legend>
      {['caught', 'start', 'pick'].map((w) => (
        <label key={w} class="fr-watch-choice"><input type="radio" name="fr-watch-where" checked={where === w} onChange={() => setWhere(w)} />{t(`frame.watch.from.${w}`)}</label>
      ))}
      {where === 'pick' && (
        <span class="fr-toolbar">
          <select class="fr-select" value={season} aria-label={t('frame.watch.seasonLabel')} onChange={(e) => { setSeason(Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value)); setEpisode(1); }}>
            {seasons.map((s) => <option key={s.n} value={s.n}>{t('frame.watch.season', { n: s.n })}</option>)}
          </select>
          <select class="fr-select" value={episode} aria-label={t('frame.watch.episodeLabel')} onChange={(e) => setEpisode(Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value))}>
            {Array.from({ length: seasons.find((s) => s.n === season)?.episodes ?? 1 }, (_, i) => <option key={i} value={i + 1}>{t('frame.watch.episodeN', { n: i + 1 })}</option>)}
          </select>
        </span>
      )}
      <button type="button" class="fr-btn fr-btn--primary" disabled={busy} onClick={go}><Icon name="plus" />{busy ? t('frame.watch.following') : t('frame.watch.follow')}</button>
    </fieldset>
  );
}

/** A TMDB movie, show or special that isn't in your library yet: follow it or add it. */
export function TmdbScreen() {
  const type = route.value.params.type === 'tv' ? 'tv' : 'movie';
  const id = Number(route.value.params.id);
  const d = useTmdb(type, id);
  const mine = /** @type {any} */ (useQuery('screen.title', { videoId: `movie/${id}` }).result.value);
  const shows = /** @type {any[]} */ (useQuery('screen.shows').result.value ?? []);
  const followed = type === 'tv' ? shows.find((s) => s.platformId === `tv/${id}`) : null;
  useEffect(() => {
    if (followed) navigate(showPath(followed.key), { replace: true });
    else if (type === 'movie' && mine) navigate(titlePath(mine.key), { replace: true });
  }, [followed?.key, mine?.key]);
  if (d === undefined) return <div class="fr-screen" aria-busy="true"><p class="fr-hint" role="status">{t('frame.watch.asking')}</p></div>;
  if (d?.error) return <div class="fr-screen"><h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{t('frame.watch.title')}</h1><Empty title={t(`frame.watch.error.${d.error === 'not_configured' || d.error === 'offline' ? d.error : 'unavailable'}`)} text="" /></div>;
  const add = async (/** @type {{ watchlist?: boolean, watched?: boolean }} */ how) => {
    const k = await addMovie(d, how);
    say(how.watched ? t('frame.watch.addedWatched', { name: d.name }) : t('frame.watch.addedList', { name: d.name }));
    navigate(titlePath(k), { replace: true });
  };
  return (
    <article class="fr-screen fr-watch-page" aria-labelledby="fr-title">
      <p class="fr-hint"><a class="fr-link" href={href('/videos/watch')}><Icon name="back" />{t('frame.watch.title')}</a></p>
      {type === 'tv' ? (
        <>
          <div class="fr-watch-head">
            <Poster src={d.poster} name={d.name} size="fr-poster--big" />
            <div class="fr-watch-head__info">
              <h1 class="fr-head__title" id="fr-title" tabIndex={-1}>{d.name}</h1>
              <p class="fr-rows__meta">{[t('frame.watch.kind.Series'), d.year, d.network, d.status, t('frame.watch.seasonsN', { n: (d.seasons ?? []).length })].filter(Boolean).join(' · ')}</p>
              {d.overview && <p class="fr-watch-over">{d.overview}</p>}
            </div>
          </div>
          <FollowWith d={d} />
          <section aria-labelledby="fr-watch-where"><h2 class="fr-label" id="fr-watch-where">{t('frame.watch.where', { country: country() })}</h2><Providers p={d.providers} /></section>
          <People d={d} />
          <Credit />
        </>
      ) : (
        <TitleBody d={d} name={d.name} poster={d.poster}>
          <div class="fr-toolbar">
            <button type="button" class="fr-btn fr-btn--primary" onClick={() => add({ watchlist: true })}><Icon name="saved" />{t('frame.watch.addToList')}</button>
            <button type="button" class="fr-btn" onClick={() => add({ watched: true })}><Icon name="check" />{t('frame.watch.alreadyWatched')}</button>
          </div>
        </TitleBody>
      )}
    </article>
  );
}

/** A person from TMDB: their movies and shows, those in your library marked. */
/**
 * Follow a person from TMDB: they join People (or the person there with their name, if
 * you say it's the same one), and their new titles come up in Coming soon and Events.
 * @param {{ d: any }} props
 */
function FollowTmdbPerson({ d }) {
  const linked = /** @type {any} */ (useQuery('people.byTmdb', { id: d.id }).result.value);
  const named = /** @type {any} */ (useQuery('people.byName', { name: d.name }).result.value);
  const [asking, setAsking] = useState(false);
  const follow = async (/** @type {string | null} */ personKey) => {
    const now = Date.now();
    const r = await store.answerPerson({ ...(personKey ? { personKey } : { newPersonName: d.name }), kind: 'TMDB', value: String(d.id), answer: 'Yes', now });
    await library.change([...r.changes, ...store.followPerson(/** @type {string} */ (r.personKey), now)]);
    setAsking(false);
    say(t('frame.watch.followedPerson', { name: d.name }));
    syncOccasions().catch((e) => console.warn('Occasions', e));
  };
  if (linked === undefined) return null;
  if (linked) {
    const on = Boolean(linked.followedAt);
    return (
      <div class="fr-toolbar">
        <button type="button" class={`fr-btn ${on ? '' : 'fr-btn--primary'}`} aria-pressed={on} onClick={() => library.change(store.followPerson(linked.key, on ? null : Date.now()))}>
          {on ? <><Icon name="check" />{t('frame.watch.followingPerson')}</> : t('frame.watch.followPerson')}
        </button>
        <a class="fr-btn fr-btn--quiet" href={href(`/people/${encodeURIComponent(linked.key)}`)}>{t('frame.watch.inPeople')}</a>
      </div>
    );
  }
  if (asking && named) {
    return (
      <div class="fr-setcard fr-watch-same" role="group" aria-label={t('frame.watch.samePerson', { name: named.name })}>
        <p>{t('frame.watch.samePerson', { name: named.name })}</p>
        <div class="fr-toolbar">
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => follow(named.key)}>{t('frame.watch.samePersonYes')}</button>
          <button type="button" class="fr-btn" onClick={() => follow(null)}>{t('frame.watch.samePersonNo')}</button>
        </div>
      </div>
    );
  }
  return (
    <div class="fr-toolbar">
      <button type="button" class="fr-btn fr-btn--primary" onClick={() => (named ? setAsking(true) : follow(null))}>{t('frame.watch.followPerson')}</button>
    </div>
  );
}

export function TmdbPersonScreen() {
  const id = Number(route.value.params.id);
  const d = useTmdb('person', id);
  const titles = /** @type {any[]} */ (useQuery('screen.titles', { which: 'all' }).result.value ?? []);
  const shows = /** @type {any[]} */ (useQuery('screen.shows').result.value ?? []);
  if (d === undefined) return <div class="fr-screen" aria-busy="true"><p class="fr-hint" role="status">{t('frame.watch.asking')}</p></div>;
  if (d?.error) return <div class="fr-screen"><h1 class="sy-visually-hidden" id="fr-title" tabIndex={-1}>{t('frame.watch.title')}</h1><Empty title={t(`frame.watch.error.${d.error === 'not_configured' || d.error === 'offline' ? d.error : 'unavailable'}`)} text="" /></div>;
  const have = (/** @type {any} */ c) => (c.type === 'tv' ? shows.some((s) => s.platformId === `tv/${c.id}`) : titles.some((x) => x.videoId === `movie/${c.id}`));
  return (
    <article class="fr-screen fr-watch-page" aria-labelledby="fr-title">
      <p class="fr-hint"><a class="fr-link" href={href('/videos/watch')}><Icon name="back" />{t('frame.watch.title')}</a></p>
      <div class="fr-watch-head">
        <Poster src={d.image} name={d.name} size="fr-poster--big" />
        <div class="fr-watch-head__info">
          <h1 class="fr-head__title" id="fr-title" tabIndex={-1}>{d.name}</h1>
          <p class="fr-rows__meta">{d.known ? t(`frame.watch.dept.${['Acting', 'Directing', 'Writing', 'Production'].includes(d.known) ? d.known : 'Other'}`) : ''}</p>
          <FollowTmdbPerson d={d} />
          <p class="fr-hint">{t('frame.watch.followPersonHint')}</p>
        </div>
      </div>
      <h2 class="fr-label">{t('frame.watch.credits')}</h2>
      <ul class="fr-watch-list">
        {(d.credits ?? []).map((/** @type {any} */ c) => (
          <li key={`${c.type}-${c.id}`} class="fr-watch-row">
            <a class="fr-watch-row__open" href={href(`/videos/tmdb/${c.type}/${c.id}`)}>
              <Poster src={c.poster} name={c.name} size="fr-poster--small" />
              <span class="fr-watch-row__body">
                <span class="fr-watch-row__title">{c.name}</span>
                <span class="fr-rows__meta">{[t(`frame.watch.kind.${c.type === 'tv' ? 'Series' : 'Movie'}`), c.day ? c.day.slice(0, 4) : t('frame.watch.tba'), c.roles.join(', ')].filter(Boolean).join(' · ')}</span>
              </span>
              {have(c) ? <span class="fr-badge">{t('frame.watch.inLibrary')}</span> : null}
            </a>
          </li>
        ))}
      </ul>
      <Credit />
    </article>
  );
}
