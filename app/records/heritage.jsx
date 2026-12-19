// History (Local; Round 3, December 17, Adam’s notes): historic places to visit (HistoricPlaces)
// and local stories with their sources (HistoryNotes), both commons gaps, with free archives.

import { t } from '@core/catalog.js';
import { RecordsScreen, day } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { today } from '@db/v2/records.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'National Register of Historic Places', url: 'https://www.nps.gov/subjects/nationalregister/database-research.htm', about: 'Search the nation’s official list of historic places, with each one’s file.' },
  { name: 'Historical Marker Database', url: 'https://www.hmdb.org/', about: 'Over 200,000 historical markers, mapped, with their text and photos.' },
  { name: 'Chronicling America', url: 'https://chroniclingamerica.loc.gov/', about: 'Free old American newspapers from the Library of Congress, 1756 to 1963.' },
  { name: 'National Archives', url: 'https://www.archives.gov/research', about: 'Census, military, land and immigration records, free to search.' },
  { name: 'FamilySearch', url: 'https://www.familysearch.org/', about: 'Free family history records and trees.' },
  { name: 'Wikipedia: nearby', url: 'https://en.wikipedia.org/wiki/Special:Nearby', about: 'Articles about places around you.' },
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
export const HERITAGE = {
  id: 'heritage', group: 'local', icon: 'history', picks: [],
  sub: (all) => { const n = all.places.length + all.stories.length; return n ? t('frame.heritage.sub', { n }) : t('frame.heritage.subEmpty'); },
  tabs: [
    {
      id: 'places', table: 'HistoricPlaces', query: 'heritage.places', icon: 'castle',
      fields: [{ col: 'Name', hint: true }, { col: 'SiteType', words: true }, { col: 'PlaceName', hint: true }, { col: 'Period', hint: true }, { col: 'NRHPReferenceNumber', hint: true }, { col: 'Status', words: true }, { col: 'VisitedDate' }, { col: 'WebsiteURL', loose: true }, { col: 'Story', hint: true, wide: true, table: false }],
      defaults: () => ({ SiteType: 'Historic Site', Status: 'Want to Visit' }),
      title: (r) => String(r.Name ?? ''),
      badges: (r) => [r.Status && { text: t(`frame.heritage.o.Status.${r.Status}`), tone: (/** @type {Record<string, any>} */ ({ 'Want to Visit': 'going', 'Visited': null }))[r.Status] }],
      meta: (r) => [(r.SiteType ? t(`frame.heritage.o.SiteType.${r.SiteType}`) : null), r.PlaceName, (r.Period ? t('frame.heritage.m.Period', { v: r.Period }) : null), (r.NRHPReferenceNumber ? t('frame.heritage.m.NRHPReferenceNumber', { v: r.NRHPReferenceNumber }) : null), (r.VisitedDate ? t('frame.heritage.m.VisitedDate', { v: day(r.VisitedDate) }) : null)],
      text: (r) => r.Story,
      links: (r) => [r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.heritage.open.WebsiteURL'), icon: 'link' }],
      chips: [{ id: 'all', test: (r) => true }, { id: 'want', test: (r) => r.Status === 'Want to Visit' }, { id: 'been', test: (r) => r.Status === 'Visited' }],
      actions: [{
        id: 'visited', icon: 'done', label: 'frame.heritage.act.visited', when: (r) => r.Status === 'Want to Visit',
        run: (r) => [{ o: 'set', t: 'HistoricPlaces', k: r.key, v: { Status: 'Visited', VisitedDate: today() } }],
        said: (r) => t('frame.heritage.act.visitedSaid', { name: String(r.Name ?? '') }),
        undo: (r) => [{ o: 'set', t: 'HistoricPlaces', k: r.key, v: { Status: r.Status, VisitedDate: r.VisitedDate } }],
      }],
    },
    {
      id: 'stories', table: 'HistoryNotes', query: 'heritage.stories', icon: 'scroll',
      fields: [{ col: 'Title', hint: true }, { col: 'PlaceName', as: 'HistoryNotesPlaceName' }, { col: 'Period', as: 'HistoryNotesPeriod', hint: true }, { col: 'Story', as: 'HistoryNotesStory', wide: true, table: false }, { col: 'SourceName', hint: true }, { col: 'SourceURL', loose: true }],
      title: (r) => String(r.Title ?? ''),
      meta: (r) => [r.PlaceName, r.Period, (r.SourceName ? t('frame.heritage.m.SourceName', { v: r.SourceName }) : null)],
      text: (r) => r.Story,
      links: (r) => [r.SourceURL && { href: r.SourceURL, text: t('frame.heritage.open.SourceURL'), icon: 'link' }],
    },
    {
      id: 'help', table: 'HistoricPlaces', query: 'heritage.places', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

export function HeritageScreen() {
  useWords('heritage');
  return <RecordsScreen m={HERITAGE} />;
}
