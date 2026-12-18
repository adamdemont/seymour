// Attractions (Local; Round 3, December 17, Adam’s notes): places to go (Attractions, the table
// Knowledge’s museums are part of) and local events (LocalEvents), with free park days and passes.

import { t } from '@core/catalog.js';
import { RecordsScreen, day, moment, dollars } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { today } from '@db/v2/records.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'Find a national park', url: 'https://www.nps.gov/findapark/', about: 'Every national park, monument and historic site, with hours and fees.' },
  { name: 'Fee-free days in national parks', url: 'https://www.nps.gov/planyourvisit/fee-free-parks.htm', about: 'Days every national park is free to enter.' },
  { name: 'Free and discount park passes', url: 'https://www.nps.gov/planyourvisit/passes.htm', about: 'Free passes for fourth graders, the military and people with disabilities, and a lifetime senior pass.' },
  { name: 'Recreation.gov', url: 'https://www.recreation.gov/', about: 'Campsites, tours and permits on public lands.' },
  { name: 'America’s State Parks', url: 'https://www.americasstateparks.org/', about: 'Find state parks in every state.' },
  { name: 'TrailLink', url: 'https://www.traillink.com/', about: 'Rail-trails and paths near you, from the nonprofit Rails-to-Trails Conservancy.' },
  { name: 'Museums for All', url: 'https://museums4all.org/', about: 'Free or $3 museum admission with an EBT card.' },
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
export const ATTRACTIONS = {
  id: 'attractions', group: 'local', icon: 'attractions', picks: [],
  sub: (all) => { const n = all.places.length + all.events.length; return n ? t('frame.attractions.sub', { n }) : t('frame.attractions.subEmpty'); },
  tabs: [
    {
      id: 'places', table: 'Attractions', query: 'attractions.places', icon: 'attractions',
      fields: [{ col: 'Name', hint: true }, { col: 'AttractionType', words: true }, { col: 'PlaceName', hint: true }, { col: 'Address', wide: true }, { col: 'Cost', words: true }, { col: 'FreeDays', hint: true }, { col: 'Status', words: true }, { col: 'VisitedDate' }, { col: 'WebsiteURL', loose: true }, { col: 'Phone' }, { col: 'Notes', hint: true, wide: true, table: false }],
      defaults: () => ({ AttractionType: 'Park', Status: 'Want to go' }),
      title: (r) => String(r.Name ?? ''),
      badges: (r) => [r.Status && { text: t(`frame.attractions.o.Status.${r.Status}`), tone: (/** @type {Record<string, any>} */ ({ 'Want to go': 'going', 'Been': null, 'Favorite': 'ok' }))[r.Status] }],
      meta: (r) => [(r.AttractionType ? t(`frame.attractions.o.AttractionType.${r.AttractionType}`) : null), r.PlaceName, (r.Cost ? t(`frame.attractions.o.Cost.${r.Cost}`) : null), r.FreeDays, (r.VisitedDate ? t('frame.attractions.m.VisitedDate', { v: day(r.VisitedDate) }) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.attractions.open.WebsiteURL'), icon: 'link' }],
      chips: [{ id: 'all', test: (r) => true }, { id: 'want', test: (r) => r.Status === 'Want to go' }, { id: 'been', test: (r) => r.Status === 'Been' || r.Status === 'Favorite' }],
      actions: [{
        id: 'been', icon: 'done', label: 'frame.attractions.act.been', when: (r) => r.Status === 'Want to go',
        run: (r) => [{ o: 'set', t: 'Attractions', k: r.key, v: { Status: 'Been', VisitedDate: today() } }],
        said: (r) => t('frame.attractions.act.beenSaid', { name: String(r.Name ?? '') }),
        undo: (r) => [{ o: 'set', t: 'Attractions', k: r.key, v: { Status: r.Status, VisitedDate: r.VisitedDate } }],
      }],
    },
    {
      id: 'events', table: 'LocalEvents', query: 'attractions.events', icon: 'calendar',
      fields: [{ col: 'Name', as: 'LocalEventsName', hint: true }, { col: 'EventType', words: true }, { col: 'PlaceName', as: 'LocalEventsPlaceName', hint: true }, { col: 'StartsAt' }, { col: 'EndsOn', hint: true }, { col: 'Cost', words: true }, { col: 'Price' }, { col: 'Status', words: true }, { col: 'InfoURL', loose: true }, { col: 'Notes', as: 'LocalEventsNotes', hint: true, wide: true, table: false }],
      defaults: () => ({ EventType: 'Festival', Status: 'Interested' }),
      title: (r) => String(r.Name ?? ''),
      badges: (r) => [r.Status && { text: t(`frame.attractions.o.Status.${r.Status}`), tone: (/** @type {Record<string, any>} */ ({ 'Interested': null, 'Going': 'ok', 'Went': null, 'Skipped': null }))[r.Status] }],
      meta: (r) => [(r.EventType ? t(`frame.attractions.o.EventType.${r.EventType}`) : null), r.PlaceName, (r.StartsAt ? moment(r.StartsAt) : null), (r.EndsOn ? t('frame.attractions.m.EndsOn', { v: day(r.EndsOn) }) : null), (r.Cost ? t(`frame.attractions.o.Cost.${r.Cost}`) : null), (r.Price != null ? dollars(r.Price) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.InfoURL && { href: r.InfoURL, text: t('frame.attractions.open.InfoURL'), icon: 'link' }],
      chips: [{ id: 'ahead', test: (r) => r.Status === 'Interested' || r.Status === 'Going' }, { id: 'all', test: (r) => true }],
      actions: [{
        id: 'going', icon: 'done', label: 'frame.attractions.act.going', when: (r) => r.Status === 'Interested',
        run: (r) => [{ o: 'set', t: 'LocalEvents', k: r.key, v: { Status: 'Going' } }],
        said: (r) => t('frame.attractions.act.goingSaid', { name: String(r.Name ?? '') }),
        undo: (r) => [{ o: 'set', t: 'LocalEvents', k: r.key, v: { Status: r.Status } }],
      }],
    },
    {
      id: 'help', table: 'Attractions', query: 'attractions.places', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

export function AttractionsScreen() {
  useWords('attractions');
  return <RecordsScreen m={ATTRACTIONS} />;
}
