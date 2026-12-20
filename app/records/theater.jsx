// Theater (Entertainment; Round 3, December 17, Adam’s notes): productions you want to see or have
// tickets for (Shows), theater companies and playwrights (Creators) and stages (Venues).

import { t } from '@core/catalog.js';
import { RecordsScreen, day, moment, dollars } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'TDF discount tickets', url: 'https://www.tdf.org/', about: 'Theatre Development Fund: discount theater, dance and music tickets, from a nonprofit.' },
  { name: 'Kennedy Center Millennium Stage', url: 'https://www.kennedy-center.org/millennium/', about: 'A free performance every day, live and streamed.' },
  { name: 'Great Performances (PBS)', url: 'https://www.pbs.org/wnet/gperf/', about: 'Free theater, opera and dance on PBS.' },
  { name: 'Free Shakespeare in the Park', url: 'https://publictheater.org/programs/delacorte/', about: 'The Public Theater’s free summer Shakespeare in New York.' },
  { name: 'Playbill', url: 'https://playbill.com/', about: 'Theater news and listings for Broadway and beyond.' },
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
export const THEATER = {
  id: 'theater', group: 'entertainment', icon: 'theater', picks: ['r3.venuesNames'],
  sub: (all) => { const n = all.productions.length; return n ? t('frame.theater.sub', { n }) : t('frame.theater.subEmpty'); },
  tabs: [
    {
      id: 'productions', table: 'Shows', query: 'theater.productions', icon: 'theater',
      fields: [{ col: 'Name', hint: true }, { col: 'ShowType', words: true }, { col: 'Performer', hint: true }, { col: 'VenueID', hint: true, pick: 'r3.venuesNames', create: { table: 'Venues', col: 'Name', prefix: 'venue', extra: { VenueType: 'Theater' } } }, { col: 'StartsAt' }, { col: 'EndsOn', hint: true }, { col: 'Status', words: true }, { col: 'TicketPrice' }, { col: 'Seats', hint: true }, { col: 'TicketURL', loose: true }, { col: 'Notes', wide: true, table: false }],
      defaults: () => ({ ShowType: 'Play', Status: 'Want to go' }),
      title: (r) => String(r.Name ?? ''),
      badges: (r) => [r.Status && { text: t(`frame.theater.o.Status.${r.Status}`), tone: (/** @type {Record<string, any>} */ ({ 'Want to go': 'going', 'Have tickets': 'ok', 'Went': null, 'Skipped': null }))[r.Status] }],
      meta: (r) => [(r.ShowType ? t(`frame.theater.o.ShowType.${r.ShowType}`) : null), r.Performer, r.VenueName, (r.StartsAt ? moment(r.StartsAt) : null), (r.EndsOn ? t('frame.theater.m.EndsOn', { v: day(r.EndsOn) }) : null), (r.TicketPrice != null ? t('frame.theater.m.TicketPrice', { v: dollars(r.TicketPrice) }) : null), (r.Seats ? t('frame.theater.m.Seats', { v: r.Seats }) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.TicketURL && { href: r.TicketURL, text: t('frame.theater.open.TicketURL'), icon: 'link' }],
      chips: [{ id: 'ahead', test: (r) => r.Status === 'Want to go' || r.Status === 'Have tickets' }, { id: 'went', test: (r) => r.Status === 'Went' }, { id: 'all', test: (r) => true }],
      actions: [{
        id: 'went', icon: 'done', label: 'frame.theater.act.went', when: (r) => r.Status === 'Want to go' || r.Status === 'Have tickets',
        run: (r) => [{ o: 'set', t: 'Shows', k: r.key, v: { Status: 'Went' } }],
        said: (r) => t('frame.theater.act.wentSaid', { name: String(r.Name ?? '') }),
        undo: (r) => [{ o: 'set', t: 'Shows', k: r.key, v: { Status: r.Status } }],
      }],
    },
    {
      id: 'companies', table: 'Creators', query: 'theater.companies', icon: 'users',
      fields: [{ col: 'Name', as: 'CreatorsName' }, { col: 'Role', words: true }, { col: 'KnownFor', hint: true }, { col: 'WebsiteURL', hint: true, loose: true }, { col: 'Notes', wide: true, table: false }],
      defaults: () => ({ Role: 'Theater company' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.Role ? t(`frame.theater.o.Role.${r.Role}`) : null), (r.KnownFor ? t('frame.theater.m.KnownFor', { v: r.KnownFor }) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.theater.open.WebsiteURL'), icon: 'link' }],
    },
    {
      id: 'stages', table: 'Venues', query: 'theater.stages', icon: 'pin',
      fields: [{ col: 'Name', as: 'VenuesName', hint: true }, { col: 'VenueType', words: true }, { col: 'PlaceName', hint: true }, { col: 'Address', wide: true }, { col: 'Phone' }, { col: 'WebsiteURL', as: 'VenuesWebsiteURL', loose: true }, { col: 'CalendarURL', hint: true, loose: true }, { col: 'IsFavorite' }, { col: 'Notes', as: 'VenuesNotes', hint: true, wide: true, table: false }],
      defaults: () => ({ VenueType: 'Theater' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.VenueType ? t(`frame.theater.o.VenueType.${r.VenueType}`) : null), r.PlaceName, r.Phone],
      text: (r) => r.Notes,
      links: (r) => [r.CalendarURL && { href: r.CalendarURL, text: t('frame.theater.open.CalendarURL'), icon: 'link' }, r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.theater.open.WebsiteURL'), icon: 'link' }],
    },
    {
      id: 'help', table: 'Shows', query: 'theater.productions', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

// A venue first named on a show's form is a theater.
for (const tab of THEATER.tabs) for (const f of tab.fields) if (f.col === 'VenueID' && f.create) f.create = { ...f.create, extra: { VenueType: 'Theater' } };

export function TheaterScreen() {
  useWords('theater');
  return <RecordsScreen m={THEATER} />;
}
