// Games (Entertainment; modules redesign, December 16; prototype "Games"): what you're playing,
// your wishlist with release dates, and what you've played, with hours and your stars. Commons
// Works (the game, with its release date) under PersonWorks (you and the game: hours played as
// minutes in ProgressValue; where you play it in Seymour's own Platform column).

import { t } from '@core/catalog.js';
import { daysBetween } from '@db/v2/records.js';
import { RecordsScreen, day } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { STARS, starsOf, ratingOf, rated, tidy, workKey, workChanges, statusAction, today } from './works.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('../RecordsScreen.jsx').RecordTab} RecordTab */
/** @typedef {import('../RecordsScreen.jsx').FormField} FormField */

const PLAYING = ['In Progress', 'On Hold'];
const DONE = ['Completed', 'Dropped'];
/** Whether a partial date is still to come: a year or month counts until it's over. @param {unknown} d */
export function comingOn(d) {
  if (typeof d !== 'string' || !/^\d{4}(-\d{2}){0,2}$/.test(d)) return null;
  const now = today();
  return d.length === 10 ? d > now : d > now.slice(0, d.length) ? true : d === now.slice(0, d.length) ? null : false;
}
/** Days since a full release date, or null. @param {unknown} d */
const sinceOut = (d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? daysBetween(d, today()) : null);
/** Hours from minutes played. @param {unknown} m */
const hoursOf = (m) => (typeof m === 'number' && m > 0 ? Math.round(m / 6) / 10 : null);

const FIELDS = /** @type {FormField[]} */ ([
  { col: 'Title', virtual: { type: 'text', max: 300, required: true }, wide: true, table: false },
  { col: 'Platform', pick: 'games.platforms', hint: true },
  { col: 'Status', words: true },
  { col: 'Release', virtual: { type: 'partial' }, hint: true, table: false },
  { col: 'Hours', virtual: { type: 'number', min: 0, max: 100000 }, show: (v) => v.Status !== 'Want To', table: false },
  { col: 'StartedDate', show: (v) => v.Status !== 'Want To' },
  { col: 'FinishedDate', show: (v) => DONE.includes(v.Status) },
  { col: 'Stars', virtual: { type: 'choice', options: STARS }, words: true, show: (v) => v.Status !== 'Want To', table: false },
  { col: 'Review', wide: true, table: false },
]);

/** @param {string} status @returns {RecordTab} */
const tab = (status) => ({
  id: '', table: 'PersonWorks', query: 'games.list', icon: 'game',
  fields: FIELDS,
  defaults: () => ({ Status: status }),
  toForm: (r) => ({ Title: r.Title, Release: r.Release, Hours: hoursOf(r.ProgressValue), Stars: starsOf(r.Rating) }),
  before: (v, row) => {
    /** @type {{ [col: string]: any }} */ const out = { ...v, Rating: ratingOf(v.Stars), Platform: v.Platform ? tidy(v.Platform, 60) : null };
    const h = v.Hours == null || v.Hours === '' ? null : Number(v.Hours);
    out.ProgressValue = h != null && Number.isFinite(h) && h >= 0 ? Math.round(h * 60) : null;
    if (!row) out.WorkID = workKey('game', v, tidy(v.Title));
    if (v.Status === 'Completed' && !v.FinishedDate && !row?.FinishedDate) out.FinishedDate = today();
    if (PLAYING.includes(v.Status) && !v.StartedDate && !row) out.StartedDate = today();
    return out;
  },
  first: (v, row) => workChanges(row?.WorkID ?? v.WorkID, 'Video Game', { Name: tidy(v.Title), ReleaseDate: v.Release ?? null, ReleaseYear: v.Release ? Number(String(v.Release).slice(0, 4)) : null }),
  title: (r, typed) => r.Title ?? typed?.Title ?? '',
  meta: (r) => {
    const h = hoursOf(r.ProgressValue);
    const soon = comingOn(r.Release);
    return [
      r.Platform,
      r.Status === 'Want To' && r.Release ? t(soon === false ? 'frame.games.outSince' : 'frame.games.outOn', { date: day(r.Release) }) : null,
      r.Status === 'Want To' && !r.Release ? t('frame.games.noDate') : null,
      h ? t('frame.games.hours', { n: h }) : null,
      r.Status === 'Completed' && r.FinishedDate ? t('frame.games.finishedOn', { date: day(r.FinishedDate) }) : null,
      rated(r.Rating),
    ];
  },
  badges: (r) => {
    const since = sinceOut(r.Release);
    return [
      r.Status === 'On Hold' && { text: t('frame.games.paused') },
      r.Status === 'Dropped' && { text: t('frame.games.dropped') },
      r.Status === 'Want To' && comingOn(r.Release) !== false && r.Release && { text: t('frame.games.coming'), tone: /** @type {const} */ ('going') },
      r.Status === 'Want To' && since != null && since >= 0 && 30 >= since && { text: t('frame.games.outNow'), tone: /** @type {const} */ ('ok') },
    ];
  },
  text: (r) => r.Review,
});

const START = statusAction('games', { id: 'start', icon: 'play', when: (r) => r.Status === 'Want To', to: () => ({ Status: 'In Progress', StartedDate: today() }) });
const FINISH = statusAction('games', { id: 'finish', icon: 'check', when: (r) => PLAYING.includes(r.Status), to: (r) => ({ Status: 'Completed', FinishedDate: today(), TimesCompleted: (r.TimesCompleted ?? 0) + 1 }) });
const PAUSE = statusAction('games', { id: 'pause', icon: 'pause', when: (r) => r.Status === 'In Progress', to: () => ({ Status: 'On Hold' }) });
const RESUME = statusAction('games', { id: 'resume', icon: 'play', when: (r) => r.Status === 'On Hold', to: () => ({ Status: 'In Progress' }) });
const AGAIN = statusAction('games', { id: 'again', icon: 'restart', when: (r) => DONE.includes(r.Status), to: () => ({ Status: 'In Progress', FinishedDate: null }) });

/** Wishlist order: games out now first, then by release date, undated last. @param {any} a @param {any} b */
const byRelease = (a, b) => String(a.Release ?? '9999').localeCompare(String(b.Release ?? '9999'));

/** @type {RecordModule} */
export const GAMES = {
  id: 'games', group: 'entertainment', icon: 'game', picks: ['games.platforms'], note: 'frame.games.note',
  sub: (all) => {
    if (!all.playing.length && !all.wishlist.length && !all.played.length) return t('frame.games.subEmpty');
    const coming = all.wishlist.filter((r) => comingOn(r.Release) !== false && r.Release).length;
    return [t('frame.games.subPlaying', { n: all.playing.length }), t('frame.games.subWish', { n: all.wishlist.length }), coming ? t('frame.games.subComing', { n: coming }) : null].filter(Boolean).join(' ');
  },
  tabs: [
    { ...tab('In Progress'), id: 'playing', filter: (r) => PLAYING.includes(r.Status), actions: [FINISH, PAUSE, RESUME],
      sort: (a, b) => Number(a.Status === 'On Hold') - Number(b.Status === 'On Hold') || b.UpdatedAt - a.UpdatedAt },
    { ...tab('Want To'), id: 'wishlist', filter: (r) => r.Status === 'Want To', actions: [START], sort: byRelease },
    // Upcoming (the prototype): wishlist games with a release date still to come, soonest first.
    { ...tab('Want To'), id: 'upcoming', filter: (r) => r.Status === 'Want To' && Boolean(r.Release) && comingOn(r.Release) !== false, actions: [START], sort: byRelease },
    { ...tab('Completed'), id: 'played', filter: (r) => DONE.includes(r.Status), actions: [AGAIN],
      stats: (rows) => {
        const y = String(new Date().getFullYear());
        const mine = rows.filter((r) => r.Status === 'Completed' && String(r.FinishedDate ?? '').startsWith(y));
        const hours = rows.reduce((s, r) => s + (hoursOf(r.ProgressValue) ?? 0), 0);
        return [
          { label: t('frame.games.stat.year', { year: y }), value: mine.length },
          { label: t('frame.games.stat.hours'), value: Math.round(hours).toLocaleString() },
        ];
      } },
  ],
};

export function GamesScreen() {
  useWords('games');
  return <RecordsScreen m={GAMES} />;
}
