// Radio (Entertainment; Round 3, December 17, Adam’s notes): stations you listen to, on air and
// online, with their stream link (RadioStations, a commons gap), and hosts you follow (Creators).

import { t } from '@core/catalog.js';
import { RecordsScreen } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'Radio Browser', url: 'https://www.radio-browser.info/', about: 'A free, community-made directory of over 50,000 internet radio stations.' },
  { name: 'Radio Garden', url: 'https://radio.garden/', about: 'Spin a globe and listen to live radio from anywhere, free.' },
  { name: 'Find your NPR station', url: 'https://www.npr.org/stations/', about: 'Your local public radio station and its stream.' },
  { name: 'NOAA Weather Radio stations', url: 'https://www.weather.gov/nwr/', about: 'The weather radio station and frequency for your county.' },
  { name: 'FCC FM station search', url: 'https://www.fcc.gov/media/radio/fm-query', about: 'Every licensed FM station: call letters, frequency and city.' },
  { name: 'FCC AM station search', url: 'https://www.fcc.gov/media/radio/am-query', about: 'Every licensed AM station.' },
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
export const RADIO = {
  id: 'radio', group: 'entertainment', icon: 'radio', picks: [],
  sub: (all) => { const n = all.stations.length; return n ? t('frame.radio.sub', { n }) : t('frame.radio.subEmpty'); },
  tabs: [
    {
      id: 'stations', table: 'RadioStations', query: 'radio.stations', icon: 'radio',
      fields: [{ col: 'Name', hint: true }, { col: 'CallSign' }, { col: 'Band', words: true }, { col: 'Frequency', hint: true }, { col: 'PlaceName', hint: true }, { col: 'Genre', hint: true }, { col: 'StreamURL', hint: true, loose: true }, { col: 'WebsiteURL', loose: true }, { col: 'IsFavorite' }, { col: 'Notes', hint: true, wide: true, table: false }],
      defaults: () => ({ Band: 'FM' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [r.CallSign, (r.Band ? t(`frame.radio.o.Band.${r.Band}`) : null), r.Frequency, r.PlaceName, r.Genre],
      text: (r) => r.Notes,
      links: (r) => [r.StreamURL && { href: r.StreamURL, text: t('frame.radio.open.StreamURL'), icon: 'link' }, r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.radio.open.WebsiteURL'), icon: 'link' }],
      chips: [{ id: 'all', test: (r) => true }, { id: 'air', test: (r) => r.Band === 'FM' || r.Band === 'AM' || r.Band === 'HD Radio' || r.Band === 'NOAA Weather Radio' || r.Band === 'Shortwave' }, { id: 'online', test: (r) => r.Band === 'Online' || r.Band === 'Satellite' }],
    },
    {
      id: 'hosts', table: 'Creators', query: 'radio.hosts', icon: 'mic',
      fields: [{ col: 'Name', as: 'CreatorsName' }, { col: 'KnownFor', hint: true }, { col: 'WebsiteURL', as: 'CreatorsWebsiteURL', hint: true, loose: true }, { col: 'Notes', as: 'CreatorsNotes', wide: true, table: false }],
      defaults: () => ({ Role: 'Host' }),
      before: (v) => ({ ...v, Role: 'Host' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.KnownFor ? t('frame.radio.m.KnownFor', { v: r.KnownFor }) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.radio.open.WebsiteURL'), icon: 'link' }],
    },
    {
      id: 'help', table: 'RadioStations', query: 'radio.stations', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

export function RadioScreen() {
  useWords('radio');
  return <RecordsScreen m={RADIO} />;
}
