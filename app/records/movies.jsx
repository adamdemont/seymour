// Movies (Entertainment; Round 3, December 17, Adam’s notes; split from Watchlist): movies to see
// and seen (Watchlist’s list, on commons’ Works), what comes out soon, filmmakers you follow
// (Creators) and your cinemas (Venues).

import { t } from '@core/catalog.js';
import { RecordsScreen } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { WatchItems, WatchComing, watchSheet, comingCount } from '../screens/Watchlist.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'Kanopy', url: 'https://www.kanopy.com/', about: 'Free films, classics and documentaries with your library card.' },
  { name: 'Hoopla', url: 'https://www.hoopladigital.com/', about: 'Free movies and TV with your library card.' },
  { name: 'Tubi', url: 'https://tubitv.com/', about: 'Thousands of free movies and shows, with ads.' },
  { name: 'Pluto TV', url: 'https://pluto.tv/', about: 'Free live channels and movies, with ads.' },
  { name: 'The Roku Channel', url: 'https://therokuchannel.roku.com/', about: 'Free movies and shows, with ads, in a browser too.' },
  { name: 'Internet Archive films', url: 'https://archive.org/details/feature_films', about: 'Free public-domain feature films.' },
  { name: 'Library of Congress National Screening Room', url: 'https://www.loc.gov/collections/national-screening-room/', about: 'Free early films and newsreels from the national library.' },
  { name: 'JustWatch', url: 'https://www.justwatch.com/', about: 'Where a movie is streaming, free or paid, in your country.' },
];

/** The free help list. */
function Resources() {
  return (
    <ul class="fr-resume__list fr-r3res">
      {RESOURCES.map((x) => (
        <li key={x.url} class="fr-resume__row">
          <a class="fr-r3res__name" href={x.url} target="_blank" rel="noopener noreferrer">{x.name}<Icon name="ext" /></a>
          <p class="fr-muted">{x.about}</p>
        </li>
      ))}
    </ul>
  );
}

/** @type {RecordModule} */
export const MOVIES = {
  id: 'movies', group: 'entertainment', icon: 'clapperboard', picks: [],
  sub: (all) => { const n = all.movies.length; return n ? t('frame.movies.sub', { n }) : t('frame.movies.subEmpty'); },
  tabs: [
    {
      id: 'movies', table: 'Venues', query: 'watch.list', icon: 'film', fields: [], title: () => '', noTable: true, noImport: true, view: (rows, _all, shownAs) => <WatchItems rows={rows} type='Movie' view={shownAs} />, count: (rows) => rows.filter((r) => r.type === 'Movie').length, always: true, addable: false, headAdd: { label: 'frame.movies.addMovie', open: () => { watchSheet.value = { add: 'Movie' }; } }, headImport: { label: 'frame.records.import', open: () => { watchSheet.value = { import: true }; } }, tableView: true,
    },
    {
      id: 'coming', table: 'Venues', query: 'watch.list', icon: 'film', fields: [], title: () => '', noTable: true, noImport: true, view: (rows) => <WatchComing rows={rows} type='Movie' />, count: (rows) => comingCount(rows), always: true, addable: false, headAdd: { label: 'frame.movies.addMovie', open: () => { watchSheet.value = { add: 'Movie' }; } }, headImport: { label: 'frame.records.import', open: () => { watchSheet.value = { import: true }; } },
    },
    {
      id: 'cinemas', table: 'Venues', query: 'movies.cinemas', icon: 'film',
      fields: [{ col: 'Name', hint: true }, { col: 'VenueType', words: true }, { col: 'PlaceName', hint: true }, { col: 'Address', wide: true }, { col: 'Phone' }, { col: 'WebsiteURL', loose: true }, { col: 'CalendarURL', hint: true, loose: true }, { col: 'IsFavorite' }, { col: 'Notes', hint: true, wide: true, table: false }],
      defaults: () => ({ VenueType: 'Cinema' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.VenueType ? t(`frame.movies.o.VenueType.${r.VenueType}`) : null), r.PlaceName, r.Phone],
      text: (r) => r.Notes,
      links: (r) => [r.CalendarURL && { href: r.CalendarURL, text: t('frame.movies.open.CalendarURL'), icon: 'link' }, r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.movies.open.WebsiteURL'), icon: 'link' }],
    },
    {
      id: 'filmmakers', table: 'Creators', query: 'movies.filmmakers', icon: 'users',
      fields: [{ col: 'Name', as: 'CreatorsName' }, { col: 'Role', words: true }, { col: 'KnownFor', hint: true }, { col: 'WebsiteURL', as: 'CreatorsWebsiteURL', hint: true, loose: true }, { col: 'Notes', as: 'CreatorsNotes', wide: true, table: false }],
      defaults: () => ({ Role: 'Director' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.Role ? t(`frame.movies.o.Role.${r.Role}`) : null), (r.KnownFor ? t('frame.movies.m.KnownFor', { v: r.KnownFor }) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.movies.open.WebsiteURL'), icon: 'link' }],
    },
    {
      id: 'help', table: 'Venues', query: 'movies.cinemas', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

export function MoviesScreen() {
  useWords('movies');
  return <RecordsScreen m={MOVIES} />;
}
