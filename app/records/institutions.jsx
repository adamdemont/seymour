// Institutions (Government; Round 3, December 17, Adam’s notes): the government bodies you deal
// with, by branch and level, with what each does for you (GovernmentBodies, a Seymour shape of
// commons’ table).

import { t } from '@core/catalog.js';
import { RecordsScreen } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'A to Z index of federal agencies', url: 'https://www.usa.gov/agency-index', about: 'Every federal department and agency, with what it does and how to contact it.' },
  { name: 'State, local and tribal governments', url: 'https://www.usa.gov/state-local-governments', about: 'Find your state, county and city governments.' },
  { name: 'Branches of the US government', url: 'https://www.usa.gov/branches-of-government', about: 'How the legislative, executive and judicial branches work.' },
  { name: 'Benefit finder', url: 'https://www.usa.gov/benefit-finder', about: 'Which government benefits you may be able to get.' },
  { name: 'Contact your elected officials', url: 'https://www.usa.gov/elected-officials', about: 'Find and write to the people who represent you.' },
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
export const INSTITUTIONS = {
  id: 'institutions', group: 'government', icon: 'institution', picks: ['r3.organizationsNames'],
  sub: (all) => (all.bodies.length ? t('frame.institutions.sub', { n: all.bodies.length }) : t('frame.institutions.subEmpty')),
  tabs: [
    {
      id: 'bodies', table: 'GovernmentBodies', query: 'institutions.bodies', icon: 'institution',
      fields: [{ col: 'OrganizationID', hint: true, pick: 'r3.organizationsNames', create: { table: 'Organizations', col: 'Name', prefix: 'org', extra: { OrganizationType: 'Government Agency' } } }, { col: 'BodyType', words: true }, { col: 'Branch', words: true }, { col: 'JurisdictionLevel', words: true }, { col: 'PlaceName', hint: true }, { col: 'WebsiteURL', loose: true }, { col: 'Phone' }, { col: 'Services', hint: true, wide: true, table: false }],
      defaults: () => ({ BodyType: 'Agency', Branch: 'Executive', JurisdictionLevel: 'National' }),
      title: (r, typed) => (r.OrganizationName ?? typed?.OrganizationID ?? ''),
      meta: (r) => [(r.BodyType ? t(`frame.institutions.o.BodyType.${r.BodyType}`) : null), (r.Branch ? t(`frame.institutions.o.Branch.${r.Branch}`) : null), (r.JurisdictionLevel ? t(`frame.institutions.o.JurisdictionLevel.${r.JurisdictionLevel}`) : null), r.PlaceName, r.Phone],
      text: (r) => r.Services,
      links: (r) => [r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.institutions.open.WebsiteURL'), icon: 'link' }],
      chips: [{ id: 'all', test: (r) => true }, { id: 'federal', test: (r) => r.JurisdictionLevel === 'National' || r.JurisdictionLevel === 'International' }, { id: 'state', test: (r) => r.JurisdictionLevel === 'State' }, { id: 'local', test: (r) => r.JurisdictionLevel === 'County' || r.JurisdictionLevel === 'Local' }],
    },
    {
      id: 'help', table: 'GovernmentBodies', query: 'institutions.bodies', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

export function InstitutionsScreen() {
  useWords('institutions');
  return <RecordsScreen m={INSTITUTIONS} />;
}
