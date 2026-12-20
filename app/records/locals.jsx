// Locals (Local; Round 3, December 17, Adam’s notes): local services you rely on (LocalServices)
// and community groups (CommunityGroups), with a link to your People in Contacts.

import { t } from '@core/catalog.js';
import { RecordsScreen, day } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { today } from '@db/v2/records.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: '211', url: 'https://www.211.org/', about: 'Free, confidential help finding local food, housing, bills help and more, by phone or online.' },
  { name: 'Find your food bank', url: 'https://www.feedingamerica.org/find-your-local-foodbank', about: 'Food banks and pantries near you.' },
  { name: 'VolunteerMatch', url: 'https://www.volunteermatch.org/', about: 'Volunteer chances near you and online.' },
  { name: 'Better Business Bureau', url: 'https://www.bbb.org/', about: 'Look up a business’s complaints before you hire it.' },
  { name: 'Eldercare Locator', url: 'https://eldercare.acl.gov/', about: 'Local help for older adults and caregivers.' },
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
export const LOCALS = {
  id: 'locals', group: 'local', icon: 'handshake', picks: [],
  sub: (all) => { const n = all.services.length + all.groups.length; return n ? t('frame.locals.sub', { n }) : t('frame.locals.subEmpty'); },
  tabs: [
    {
      id: 'services', table: 'LocalServices', query: 'locals.services', icon: 'wrench',
      fields: [{ col: 'Name' }, { col: 'ServiceType', words: true }, { col: 'ContactName' }, { col: 'Phone' }, { col: 'WebsiteURL', loose: true }, { col: 'PlaceName' }, { col: 'LastUsedDate' }, { col: 'Rating', hint: true }, { col: 'LicenseChecked' }, { col: 'LicenseNumber', hint: true }, { col: 'Notes', hint: true, wide: true, table: false }],
      defaults: () => ({ ServiceType: 'Plumber' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.ServiceType ? t(`frame.locals.o.ServiceType.${r.ServiceType}`) : null), r.ContactName, r.Phone, (r.LastUsedDate ? t('frame.locals.m.LastUsedDate', { v: day(r.LastUsedDate) }) : null), (r.Rating ? t('frame.locals.m.Rating', { v: r.Rating }) : null), (r.LicenseChecked ? t('frame.locals.m.LicenseChecked') : null)],
      text: (r) => r.Notes,
      links: (r) => [r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.locals.open.WebsiteURL'), icon: 'link' }],
      actions: [{
        id: 'used', icon: 'done', label: 'frame.locals.act.used', when: (r) => r.LastUsedDate !== today(),
        run: (r) => [{ o: 'set', t: 'LocalServices', k: r.key, v: { LastUsedDate: today() } }],
        said: (r) => t('frame.locals.act.usedSaid', { name: String(r.Name ?? '') }),
        undo: (r) => [{ o: 'set', t: 'LocalServices', k: r.key, v: { LastUsedDate: r.LastUsedDate } }],
      }],
    },
    {
      id: 'groups', table: 'CommunityGroups', query: 'locals.groups', icon: 'users',
      fields: [{ col: 'Name', as: 'CommunityGroupsName' }, { col: 'GroupType', words: true }, { col: 'PlaceName' }, { col: 'MeetingSchedule', hint: true }, { col: 'Phone' }, { col: 'WebsiteURL', loose: true }, { col: 'IsMember' }, { col: 'Notes', as: 'CommunityGroupsNotes', wide: true, table: false }],
      defaults: () => ({ GroupType: 'Volunteer Group' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.GroupType ? t(`frame.locals.o.GroupType.${r.GroupType}`) : null), r.PlaceName, r.MeetingSchedule, r.Phone, (r.IsMember ? t('frame.locals.m.IsMember') : null)],
      text: (r) => r.Notes,
      links: (r) => [r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.locals.open.WebsiteURL'), icon: 'link' }],
      chips: [{ id: 'all', test: (r) => true }, { id: 'mine', test: (r) => r.IsMember === '1' }],
    },
    {
      id: 'help', table: 'LocalServices', query: 'locals.services', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
  links: [{ id: 'people', to: '/contacts' }],
};

export function LocalsScreen() {
  useWords('locals');
  return <RecordsScreen m={LOCALS} />;
}
