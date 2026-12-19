// Microbes (Nature; Round 3, December 17, Adam’s notes; Protista is no longer a kingdom, so the
// fourth module is Microbes): algae, protists and bacteria you follow (Species), blooms you saw
// (Sightings), and free advisories.

import { t } from '@core/catalog.js';
import { RecordsScreen, moment } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { findTaxa, ICONIC } from '../inaturalist.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'Harmful algal bloom forecasts (NOAA)', url: 'https://coastalscience.noaa.gov/science-areas/habs/hab-forecasts/', about: 'Forecasts for red tide and other blooms on US coasts and the Great Lakes.' },
  { name: 'Harmful algae and your health (CDC)', url: 'https://www.cdc.gov/harmful-algal-blooms/', about: 'How blooms make people and pets sick, and what to do.' },
  { name: 'Beach advisories (EPA)', url: 'https://www.epa.gov/beaches', about: 'Swimming advisories and closings at US beaches.' },
  { name: 'Is it safe for my pet? (EPA)', url: 'https://www.epa.gov/habs/learn-about-harmful-algae-cyanobacteria-and-cyanotoxins', about: 'Blue-green algae and the toxins that harm dogs.' },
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
export const MICROBES = {
  id: 'microbes', group: 'nature', icon: 'microscope', picks: ['r3.speciesNames'],
  sub: (all) => { const n = all.species.length + all.sightings.length; return n ? t('frame.microbes.sub', { n }) : t('frame.microbes.subEmpty'); },
  tabs: [
    {
      id: 'help', table: 'Species', query: 'microbes.species', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
    {
      id: 'species', table: 'Species', query: 'microbes.species', icon: 'leaf',
      fields: [{ col: 'CommonName', hint: true }, { col: 'ScientificName', hint: true }, { col: 'Kingdom', words: true }, { col: 'TaxonGroup', hint: true }, { col: 'NativeStatus', words: true, hint: true }, { col: 'ConservationStatus', words: true, hint: true }, { col: 'Hazard', words: true, hint: true }, { col: 'ListStatus', words: true }, { col: 'INaturalistTaxonID', hint: true }, { col: 'InfoURL', loose: true }, { col: 'Notes', hint: true, wide: true, table: false }],
      defaults: () => ({ Kingdom: 'Chromista', ListStatus: 'Want to See' }),
      title: (r) => String(r.CommonName ?? ''),
      badges: (r) => [r.ListStatus && { text: t(`frame.microbes.o.ListStatus.${r.ListStatus}`), tone: (/** @type {Record<string, any>} */ ({ 'Want to See': 'going', 'Seen': null }))[r.ListStatus] }],
      meta: (r) => [r.ScientificName, r.TaxonGroup, (r.NativeStatus ? t(`frame.microbes.o.NativeStatus.${r.NativeStatus}`) : null), (r.ConservationStatus ? t(`frame.microbes.o.ConservationStatus.${r.ConservationStatus}`) : null), (r.Hazard ? t(`frame.microbes.o.Hazard.${r.Hazard}`) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.InfoURL && { href: r.InfoURL, text: t('frame.microbes.open.InfoURL'), icon: 'link' }],
      chips: [{ id: 'all', test: (r) => true }, { id: 'want', test: (r) => r.ListStatus === 'Want to See' }, { id: 'seen', test: (r) => r.ListStatus === 'Seen' }],
    },
    {
      id: 'sightings', table: 'Sightings', query: 'microbes.sightings', icon: 'eye',
      fields: [{ col: 'SpeciesID', hint: true, pick: 'r3.speciesNames', create: { table: 'Species', col: 'CommonName', prefix: 'species', extra: { Kingdom: 'Animalia', ListStatus: 'Seen' } } }, { col: 'SeenAt' }, { col: 'PlaceName', hint: true }, { col: 'Count' }, { col: 'ObservationURL', hint: true, loose: true }, { col: 'Notes', as: 'SightingsNotes', hint: true, wide: true, table: false }],
      title: (r, typed) => (r.SpeciesName ?? typed?.SpeciesID ?? ''),
      meta: (r) => [(r.SeenAt ? moment(r.SeenAt) : null), r.PlaceName, (r.Count ? t('frame.microbes.m.Count', { v: r.Count }) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.ObservationURL && { href: r.ObservationURL, text: t('frame.microbes.open.ObservationURL'), icon: 'link' }],
    },
  ],
};

// Look up a species' names in iNaturalist, from this device (app/inaturalist.js); a species first
// named on a sighting is of this module's kingdom.
Object.assign(/** @type {import('../RecordsScreen.jsx').RecordTab} */ (MICROBES.tabs.find((x) => x.id === 'species')), {
  lookup: { after: 'CommonName', words: 'frame.microbes.lookup', credit: 'frame.microbes.lookupCredit', query: (/** @type {any} */ v) => String(v.ScientificName || v.CommonName || ''), find: (/** @type {string} */ q, /** @type {AbortSignal} */ signal) => findTaxa(q, ICONIC.microbes, signal) },
});
for (const tab of MICROBES.tabs) for (const f of tab.fields) if (f.col === 'SpeciesID' && f.create) f.create = { ...f.create, extra: { Kingdom: 'Chromista', ListStatus: 'Seen' } };

export function MicrobesScreen() {
  useWords('microbes');
  return <RecordsScreen m={MICROBES} />;
}
