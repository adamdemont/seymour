// Music (Entertainment; modules redesign, December 16; prototype "Music"): the artists you
// follow and their new and coming albums, read from MusicBrainz on this device while Music is
// open (app/musicbrainz.js), and the albums you want to hear and have heard, with your stars.
// An artist is a commons Interests row (key artist:mb-<id> when MusicBrainz knows it); an album
// is a commons Work (type Album) under your PersonWorks row, its artists as WorkCredits by name.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { RecordsScreen, day, createdKey } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { library } from '../library.js';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { findArtists, findAlbums, refresh, kept, newReleases, MBID } from '../musicbrainz.js';
import { comingOn } from './games.jsx';
import { STARS, starsOf, ratingOf, rated, tidy, names, workKey, workChanges, creditChanges, statusAction, today } from './works.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('../RecordsScreen.jsx').RecordTab} RecordTab */
/** @typedef {import('../RecordsScreen.jsx').FormField} FormField */
/** @typedef {import('@db/v2/store.js').Change} Change */

/** An artist's MusicBrainz id, from its key, or null. @param {string} key */
export const mbidOf = (key) => (key.startsWith('artist:mb-') && MBID.test(key.slice(10)) ? key.slice(10) : null);
/** Releases shown at first in New and coming. */
const SHOWN = 12;
const HEARD = ['Completed'];

/** An album to hear, from a release found for an artist you follow: the album, its artist, your row. @param {{ id: string, title: string, date: string | null, artist: string }} r @returns {Change[]} */
export function wantToHear(r) {
  const work = `album:mb-${r.id}`;
  return [
    ...workChanges(work, 'Album', { Name: tidy(r.title), ReleaseDate: r.date, ReleaseYear: r.date ? Number(r.date.slice(0, 4)) : null, WebsiteURL: `https://musicbrainz.org/release-group/${r.id}` }),
    ...creditChanges(work, 'Primary Artist', [r.artist], []),
    { o: 'put', t: 'PersonWorks', k: `${work}>me`, v: { WorkID: work, Status: 'Want To', CreatedAt: Date.now() } },
    { o: 'set', t: 'PersonWorks', k: `${work}>me`, v: { Status: 'Want To', TrashedAt: null } },
  ];
}

/**
 * New and coming albums from the artists you follow, kept up to date while Music is open (at
 * most once a day for each artist), with Want to hear.
 * @param {{ artists: any[], albums: any[] }} props
 */
function NewAndComing({ artists, albums }) {
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState(0);
  const [all, setAll] = useState(false);
  const found = artists.map((a) => ({ id: mbidOf(a.key), name: a.Name })).filter((a) => a.id);
  const ids = found.map((a) => a.id).join(' ');
  useEffect(() => {
    const stop = new AbortController();
    const list = ids ? ids.split(' ') : [];
    setBusy(list.length);
    refresh(list, { signal: stop.signal, onArtist: () => { setTick((n) => n + 1); setBusy((n) => Math.max(0, n - 1)); } })
      .finally(() => { if (!stop.signal.aborted) { setBusy(0); setTick((n) => n + 1); } });
    return () => stop.abort();
  }, [ids]);
  const store = kept();
  const waiting = found.filter((a) => !store[/** @type {string} */ (a.id)]).length;
  const list = newReleases(/** @type {{ id: string, name: string }[]} */ (found), store, today());
  const mine = new Set(albums.map((r) => r.WorkID));
  const folded = !all && list.length > SHOWN;
  return (
    <section class="fr-setcard fr-music__new" aria-labelledby="fr-music-new">
      <h2 class="fr-setcard__title" id="fr-music-new"><Icon name="disc" />{t('frame.music.new')}</h2>
      <p class="fr-hint" role="status">{busy && waiting ? t('frame.music.checking', { n: waiting }) : !artists.length ? t('frame.music.newNone') : !found.length ? t('frame.music.newNoIds') : !list.length ? t('frame.music.newNothing') : t('frame.music.newFrom')}</p>
      {list.length > 0 && (
        <ul class="fr-rows">
          {list.slice(0, all ? list.length : SHOWN).map((r) => {
            const have = mine.has(`album:mb-${r.id}`);
            return (
              <li key={r.id} class="fr-rows__row">
                <div class="fr-rows__body">
                  <p class="fr-rows__title">{r.coming && <><span class="fr-badge fr-badge--going">{t('frame.music.coming')}</span>{' '}</>}{r.title}</p>
                  <p class="fr-rows__meta">{[r.artist, t(`frame.music.type.${r.type}`), ...r.extra, t(r.coming ? 'frame.music.outOn' : 'frame.music.outSince', { date: day(r.date) })].join(' · ')}</p>
                </div>
                <a class="fr-btn fr-btn--quiet" href={`https://musicbrainz.org/release-group/${r.id}`} target="_blank" rel="noopener noreferrer"
                  aria-label={t('frame.music.onMB', { name: r.title })}><Icon name="ext" /><span class="fr-music__mb">{t('frame.music.mb')}</span></a>
                {have ? <span class="fr-badge">{t('frame.music.onList')}</span> : (
                  <button type="button" class="fr-btn" onClick={async () => {
                    const key = `album:mb-${r.id}>me`;
                    await library.change(wantToHear(r));
                    say(t('frame.music.wanted', { name: r.title }), () => library.change([{ o: 'set', t: 'PersonWorks', k: key, v: { TrashedAt: Date.now() } }]), t('frame.undo'));
                  }}><Icon name="plus" />{t('frame.music.want')}</button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {folded && <p class="fr-records__more"><button type="button" class="fr-btn fr-btn--quiet" onClick={() => setAll(true)}>{t('frame.music.showAll', { n: list.length })}</button></p>}
      <p class="fr-hint fr-music__credit">{t('frame.music.credit')}</p>
    </section>
  );
}

/** @type {RecordTab} */
const ARTISTS = {
  id: 'artists', table: 'Interests', query: 'music.artists', icon: 'users',
  fields: [{ col: 'Name', hint: true }],
  lookup: { after: 'Name', query: (v) => String(v.Name ?? ''), find: findArtists },
  // Its name is also its words to match; following it is on.
  before: (v) => ({ ...v, Name: tidy(v.Name, 120), Keywords: tidy(v.Name, 120), IsFollowing: 1 }),
  keyOf: (v) => (v._from?.id ? `artist:${String(v._from.id).toLowerCase()}` : createdKey('artist', tidy(v.Name, 120))),
  title: (r, typed) => r.Name ?? typed?.Name ?? '',
  meta: (r) => {
    if (!mbidOf(r.key)) return [t('frame.music.notOnMB')];
    return [t('frame.music.followingSince', { date: day(new Date(r.CreatedAt).toISOString().slice(0, 10)) })];
  },
  sort: (a, b) => String(a.Name).localeCompare(String(b.Name)),
  noTable: true,
};

const FIELDS = /** @type {FormField[]} */ ([
  { col: 'Title', virtual: { type: 'text', max: 300, required: true }, wide: true, table: false },
  { col: 'Artist', virtual: { type: 'text', max: 400 }, hint: true, table: false },
  { col: 'Release', virtual: { type: 'partial' }, hint: true, table: false },
  { col: 'Status', words: true, options: ['Want To', 'In Progress', 'Completed'] },
  { col: 'FinishedDate', show: (v) => HEARD.includes(v.Status) },
  { col: 'Stars', virtual: { type: 'choice', options: STARS }, words: true, show: (v) => HEARD.includes(v.Status), table: false },
  { col: 'Review', wide: true, table: false },
]);

const LISTENED = statusAction('music', { id: 'heard', icon: 'check', when: (r) => !HEARD.includes(r.Status),
  to: (r) => ({ Status: 'Completed', FinishedDate: today(), TimesCompleted: (r.TimesCompleted ?? 0) + 1 }) });
const AGAIN = statusAction('music', { id: 'again', icon: 'restart', when: (r) => HEARD.includes(r.Status), to: () => ({ Status: 'Want To', FinishedDate: null }) });

/** @type {RecordTab} */
const ALBUMS = {
  id: 'albums', table: 'PersonWorks', query: 'music.albums', icon: 'disc',
  fields: FIELDS,
  defaults: () => ({ Status: 'Want To' }),
  toForm: (r) => ({ Title: r.Title, Artist: r.Artist, Release: r.Release, Stars: starsOf(r.Rating) }),
  lookup: { after: 'Title', query: (v) => [v.Title, v.Artist].filter(Boolean).join(' '), find: findAlbums },
  before: (v, row) => {
    /** @type {{ [col: string]: any }} */ const out = { ...v, Rating: ratingOf(v.Stars) };
    if (!row) out.WorkID = workKey('album', v, `${tidy(v.Title)} ${names(v.Artist)[0] ?? ''}`);
    if (HEARD.includes(v.Status) && !v.FinishedDate && !row?.FinishedDate) out.FinishedDate = today();
    return out;
  },
  // The album and its artists, written before your row.
  first: (v, row) => {
    const work = row?.WorkID ?? v.WorkID;
    return [
      ...workChanges(work, 'Album', { Name: tidy(v.Title), ReleaseDate: v.Release ?? null, ReleaseYear: v.Release ? Number(String(v.Release).slice(0, 4)) : null, ...(v._from ? { WebsiteURL: v._from.values.Link } : {}) }),
      ...creditChanges(work, 'Primary Artist', names(v.Artist), names(row?.Artist)),
    ];
  },
  title: (r, typed) => r.Title ?? typed?.Title ?? '',
  meta: (r) => {
    const soon = comingOn(r.Release);
    return [
      r.Artist,
      r.Release ? t(soon === true ? 'frame.music.outOn' : 'frame.music.outSince', { date: day(r.Release) }) : null,
      HEARD.includes(r.Status) && r.FinishedDate ? t('frame.music.heardOn', { date: day(r.FinishedDate) }) : null,
      rated(r.Rating),
    ];
  },
  badges: (r) => [
    r.Status === 'Want To' && { text: t('frame.music.toHear') },
    r.Status === 'In Progress' && { text: t('frame.music.listening'), tone: /** @type {const} */ ('going') },
    r.Status === 'Want To' && comingOn(r.Release) === true && { text: t('frame.music.coming'), tone: /** @type {const} */ ('going') },
  ],
  text: (r) => r.Review,
  actions: [LISTENED, AGAIN],
  // To hear first (the next one out first), then heard, newest first.
  sort: (a, b) => Number(HEARD.includes(a.Status)) - Number(HEARD.includes(b.Status))
    || (HEARD.includes(a.Status) ? String(b.FinishedDate ?? '').localeCompare(String(a.FinishedDate ?? '')) : String(a.Release ?? '9999').localeCompare(String(b.Release ?? '9999'))),
  stats: (rows) => {
    const y = String(new Date().getFullYear());
    const heard = rows.filter((r) => HEARD.includes(r.Status) && String(r.FinishedDate ?? '').startsWith(y)).length;
    const stars = rows.map((r) => Number(starsOf(r.Rating))).filter((x) => x > 0);
    return [
      { label: t('frame.music.stat.toHear'), value: rows.filter((r) => !HEARD.includes(r.Status)).length },
      { label: t('frame.music.stat.year', { year: y }), value: heard },
      { label: t('frame.music.stat.stars'), value: stars.length ? (stars.reduce((s, x) => s + x, 0) / stars.length).toFixed(1) : '–' },
    ];
  },
};

/** @type {RecordModule} */
export const MUSIC = {
  id: 'music', group: 'entertainment', icon: 'music', note: 'frame.music.note',
  sub: (all) => (!all.artists.length && !all.albums.length ? t('frame.music.subEmpty')
    : [t('frame.music.subArtists', { n: all.artists.length }), t('frame.music.subToHear', { n: all.albums.filter((r) => !HEARD.includes(r.Status)).length })].join(' ')),
  intro: (all) => <NewAndComing artists={all.artists} albums={all.albums} />,
  tabs: [ARTISTS, ALBUMS],
};

export function MusicScreen() {
  useWords('music');
  return <RecordsScreen m={MUSIC} />;
}
