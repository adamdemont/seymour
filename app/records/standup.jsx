// Stand-up (Entertainment; Round 3, December 17, Adam’s notes): comics you follow (Creators),
// their shows (Shows), specials to watch (Specials) and comedy clubs (Venues).

import { t } from '@core/catalog.js';
import { RecordsScreen, moment, dollars } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'Dry Bar Comedy', url: 'https://www.drybarcomedy.com/', about: 'Hundreds of free, clean stand-up specials.' },
  { name: 'Comedy Central Stand-Up on YouTube', url: 'https://www.youtube.com/@ComedyCentralStandUp', about: 'Free sets from hundreds of comics.' },
  { name: 'Tubi stand-up', url: 'https://tubitv.com/category/stand_up_comedy', about: 'Free stand-up specials, with ads.' },
  { name: 'Badslava open mics', url: 'https://badslava.com/', about: 'Open mics near you, most of them free.' },
  { name: 'JustWatch', url: 'https://www.justwatch.com/', about: 'Where a special is streaming.' },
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
export const STANDUP = {
  id: 'standup', group: 'entertainment', icon: 'laugh', picks: ['r3.venuesNames'],
  sub: (all) => { const n = all.comics.length + all.specials.length; return n ? t('frame.standup.sub', { n }) : t('frame.standup.subEmpty'); },
  tabs: [
    {
      id: 'comics', table: 'Creators', query: 'standup.comics', icon: 'laugh',
      fields: [{ col: 'Name' }, { col: 'KnownFor', hint: true }, { col: 'WebsiteURL', hint: true, loose: true }, { col: 'Notes', wide: true, table: false }],
      defaults: () => ({ Role: 'Comedian' }),
      before: (v) => ({ ...v, Role: 'Comedian' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.KnownFor ? t('frame.standup.m.KnownFor', { v: r.KnownFor }) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.standup.open.WebsiteURL'), icon: 'link' }],
    },
    {
      id: 'shows', table: 'Shows', query: 'standup.shows', icon: 'ticket',
      fields: [{ col: 'Name', as: 'ShowsName', hint: true }, { col: 'ShowType', words: true }, { col: 'Performer', hint: true }, { col: 'VenueID', hint: true, pick: 'r3.venuesNames', create: { table: 'Venues', col: 'Name', prefix: 'venue', extra: { VenueType: 'Theater' } } }, { col: 'StartsAt' }, { col: 'EndsOn', hint: true }, { col: 'Status', words: true }, { col: 'TicketPrice' }, { col: 'Seats', hint: true }, { col: 'TicketURL', loose: true }, { col: 'Notes', wide: true, table: false }],
      defaults: () => ({ ShowType: 'Comedy show', Status: 'Want to go' }),
      title: (r) => String(r.Name ?? ''),
      badges: (r) => [r.Status && { text: t(`frame.standup.o.Status.${r.Status}`), tone: (/** @type {Record<string, any>} */ ({ 'Want to go': 'going', 'Have tickets': 'ok', 'Went': null, 'Skipped': null }))[r.Status] }],
      meta: (r) => [(r.ShowType ? t(`frame.standup.o.ShowType.${r.ShowType}`) : null), r.Performer, r.VenueName, (r.StartsAt ? moment(r.StartsAt) : null), (r.TicketPrice != null ? t('frame.standup.m.TicketPrice', { v: dollars(r.TicketPrice) }) : null), (r.Seats ? t('frame.standup.m.Seats', { v: r.Seats }) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.TicketURL && { href: r.TicketURL, text: t('frame.standup.open.TicketURL'), icon: 'link' }],
      chips: [{ id: 'ahead', test: (r) => r.Status === 'Want to go' || r.Status === 'Have tickets' }, { id: 'went', test: (r) => r.Status === 'Went' }, { id: 'all', test: (r) => true }],
      actions: [{
        id: 'went', icon: 'done', label: 'frame.standup.act.went', when: (r) => r.Status === 'Want to go' || r.Status === 'Have tickets',
        run: (r) => [{ o: 'set', t: 'Shows', k: r.key, v: { Status: 'Went' } }],
        said: (r) => t('frame.standup.act.wentSaid', { name: String(r.Name ?? '') }),
        undo: (r) => [{ o: 'set', t: 'Shows', k: r.key, v: { Status: r.Status } }],
      }],
    },
    {
      id: 'specials', table: 'Specials', query: 'standup.specials', icon: 'tv',
      fields: [{ col: 'Name', as: 'SpecialsName' }, { col: 'ComedianName' }, { col: 'ReleaseYear' }, { col: 'WhereToWatch', hint: true }, { col: 'WatchURL', loose: true }, { col: 'Status', words: true }, { col: 'Rating', hint: true }, { col: 'Notes', as: 'SpecialsNotes', hint: true, wide: true, table: false }],
      defaults: () => ({ Status: 'Want to watch' }),
      title: (r) => String(r.Name ?? ''),
      badges: (r) => [r.Status && { text: t(`frame.standup.o.Status.${r.Status}`), tone: (/** @type {Record<string, any>} */ ({ 'Want to watch': 'going', 'Watched': null }))[r.Status] }],
      meta: (r) => [r.ComedianName, r.ReleaseYear, r.WhereToWatch, (r.Rating ? t('frame.standup.m.Rating', { v: r.Rating }) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.WatchURL && { href: r.WatchURL, text: t('frame.standup.open.WatchURL'), icon: 'link' }],
      chips: [{ id: 'want', test: (r) => r.Status === 'Want to watch' }, { id: 'all', test: (r) => true }],
      actions: [{
        id: 'watched', icon: 'done', label: 'frame.standup.act.watched', when: (r) => r.Status === 'Want to watch',
        run: (r) => [{ o: 'set', t: 'Specials', k: r.key, v: { Status: 'Watched' } }],
        said: (r) => t('frame.standup.act.watchedSaid', { name: String(r.Name ?? '') }),
        undo: (r) => [{ o: 'set', t: 'Specials', k: r.key, v: { Status: r.Status } }],
      }],
    },
    {
      id: 'clubs', table: 'Venues', query: 'standup.clubs', icon: 'pin',
      fields: [{ col: 'Name', as: 'VenuesName', hint: true }, { col: 'PlaceName', hint: true }, { col: 'Address', wide: true }, { col: 'Phone' }, { col: 'WebsiteURL', as: 'VenuesWebsiteURL', loose: true }, { col: 'CalendarURL', hint: true, loose: true }, { col: 'IsFavorite' }, { col: 'Notes', as: 'VenuesNotes', hint: true, wide: true, table: false }],
      defaults: () => ({ VenueType: 'Comedy club' }),
      before: (v) => ({ ...v, VenueType: 'Comedy club' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [r.PlaceName, r.Phone],
      text: (r) => r.Notes,
      links: (r) => [r.CalendarURL && { href: r.CalendarURL, text: t('frame.standup.open.CalendarURL'), icon: 'link' }, r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.standup.open.WebsiteURL'), icon: 'link' }],
    },
    {
      id: 'help', table: 'Creators', query: 'standup.comics', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

// A venue first named on a show's form is a comedy club.
for (const tab of STANDUP.tabs) for (const f of tab.fields) if (f.col === 'VenueID' && f.create) f.create = { ...f.create, extra: { VenueType: 'Comedy club' } };

export function StandupScreen() {
  useWords('standup');
  return <RecordsScreen m={STANDUP} />;
}
