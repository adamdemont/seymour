// Fungi (Nature; Round 3, December 17, Adam’s notes): fungi you find or want to (Species) and your
// finds (Sightings), with dangers noted and never a promise that one is safe to eat.

import { t } from '@core/catalog.js';
import { RecordsScreen, moment } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { findTaxa, ICONIC } from '../inaturalist.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'Poison Control: 1-800-222-1222', url: 'https://www.poison.org/', about: 'Free, expert help right away if someone eats a wild mushroom, day or night.' },
  { name: 'North American Mycological Association', url: 'https://namyco.org/', about: 'Local mushroom clubs and free identification help from experts.' },
  { name: 'Mushroom Observer', url: 'https://mushroomobserver.org/', about: 'Share photos and get names from mushroom experts, free.' },
  { name: 'iNaturalist', url: 'https://www.inaturalist.org/', about: 'Share what you see; experts and its free app help name it, and your records help scientists.' },
  { name: 'GBIF', url: 'https://www.gbif.org/', about: 'The Global Biodiversity Information Facility: free records of where every species has been found.' },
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
export const FUNGI = {
  id: 'fungi', group: 'nature', icon: 'fungi', picks: ['r3.speciesNames'],
  sub: (all) => { const n = all.species.length + all.sightings.length; return n ? t('frame.fungi.sub', { n }) : t('frame.fungi.subEmpty'); },
  tabs: [
    {
      id: 'species', table: 'Species', query: 'fungi.species', icon: 'leaf',
      fields: [{ col: 'CommonName', hint: true }, { col: 'ScientificName', hint: true }, { col: 'TaxonGroup', hint: true }, { col: 'NativeStatus', words: true, hint: true }, { col: 'ConservationStatus', words: true, hint: true }, { col: 'Hazard', words: true, hint: true }, { col: 'ListStatus', words: true }, { col: 'INaturalistTaxonID', hint: true }, { col: 'InfoURL', loose: true }, { col: 'Notes', hint: true, wide: true, table: false }],
      defaults: () => ({ Kingdom: 'Fungi', ListStatus: 'Want to See' }),
      before: (v) => ({ ...v, Kingdom: 'Fungi' }),
      title: (r) => String(r.CommonName ?? ''),
      badges: (r) => [r.ListStatus && { text: t(`frame.fungi.o.ListStatus.${r.ListStatus}`), tone: (/** @type {Record<string, any>} */ ({ 'Want to See': 'going', 'Seen': null }))[r.ListStatus] }],
      meta: (r) => [r.ScientificName, r.TaxonGroup, (r.NativeStatus ? t(`frame.fungi.o.NativeStatus.${r.NativeStatus}`) : null), (r.ConservationStatus ? t(`frame.fungi.o.ConservationStatus.${r.ConservationStatus}`) : null), (r.Hazard ? t(`frame.fungi.o.Hazard.${r.Hazard}`) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.InfoURL && { href: r.InfoURL, text: t('frame.fungi.open.InfoURL'), icon: 'link' }],
      chips: [{ id: 'all', test: (r) => true }, { id: 'want', test: (r) => r.ListStatus === 'Want to See' }, { id: 'seen', test: (r) => r.ListStatus === 'Seen' }],
    },
    {
      id: 'sightings', table: 'Sightings', query: 'fungi.sightings', icon: 'eye',
      fields: [{ col: 'SpeciesID', hint: true, pick: 'r3.speciesNames', create: { table: 'Species', col: 'CommonName', prefix: 'species', extra: { Kingdom: 'Animalia', ListStatus: 'Seen' } } }, { col: 'SeenAt' }, { col: 'PlaceName', hint: true }, { col: 'Count' }, { col: 'ObservationURL', hint: true, loose: true }, { col: 'Notes', as: 'SightingsNotes', hint: true, wide: true, table: false }],
      title: (r, typed) => (r.SpeciesName ?? typed?.SpeciesID ?? ''),
      meta: (r) => [(r.SeenAt ? moment(r.SeenAt) : null), r.PlaceName, (r.Count ? t('frame.fungi.m.Count', { v: r.Count }) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.ObservationURL && { href: r.ObservationURL, text: t('frame.fungi.open.ObservationURL'), icon: 'link' }],
    },
    {
      id: 'help', table: 'Species', query: 'fungi.species', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

// Look up a species' names in iNaturalist, from this device (app/inaturalist.js); a species first
// named on a sighting is of this module's kingdom.
Object.assign(/** @type {import('../RecordsScreen.jsx').RecordTab} */ (FUNGI.tabs.find((x) => x.id === 'species')), {
  lookup: { after: 'CommonName', words: 'frame.fungi.lookup', credit: 'frame.fungi.lookupCredit', query: (/** @type {any} */ v) => String(v.ScientificName || v.CommonName || ''), find: (/** @type {string} */ q, /** @type {AbortSignal} */ signal) => findTaxa(q, ICONIC.fungi, signal) },
});
for (const tab of FUNGI.tabs) for (const f of tab.fields) if (f.col === 'SpeciesID' && f.create) f.create = { ...f.create, extra: { Kingdom: 'Fungi', ListStatus: 'Seen' } };

export function FungiScreen() {
  useWords('fungi');
  return <RecordsScreen m={FUNGI} />;
}
