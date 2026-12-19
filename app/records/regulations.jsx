// Regulations (Local; Round 3, December 17, Adam’s notes): local rules to remember, in plain words
// (LocalRules), and permits and licenses (Permits), both commons gaps, with links to free code
// libraries.

import { t } from '@core/catalog.js';
import { RecordsScreen, day, dollars } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { today } from '@db/v2/records.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'Municode Library', url: 'https://library.municode.com/', about: 'The codes of ordinances of thousands of US cities and counties, free to read.' },
  { name: 'American Legal Publishing code library', url: 'https://codelibrary.amlegal.com/', about: 'More city and county codes, free to read.' },
  { name: 'Find your local government', url: 'https://www.usa.gov/local-governments', about: 'Your city and county websites, where permits and rules live.' },
  { name: 'FEMA flood maps', url: 'https://msc.fema.gov/portal/search', about: 'Your address’s flood zone, which can change what you may build.' },
  { name: 'Tenant rights by state (HUD)', url: 'https://www.hud.gov/states', about: 'Renters’ rights and local help, state by state.' },
  { name: 'Call 811 before you dig', url: 'https://call811.com/', about: 'Free marking of buried lines before a fence, tree or garden.' },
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
export const REGULATIONS = {
  id: 'regulations', group: 'local', icon: 'scale', picks: [],
  sub: (all) => { const n = all.rules.length + all.permits.length; return n ? t('frame.regulations.sub', { n }) : t('frame.regulations.subEmpty'); },
  tabs: [
    {
      id: 'rules', table: 'LocalRules', query: 'regulations.rules', icon: 'scale',
      fields: [{ col: 'Name', hint: true }, { col: 'Topic', words: true }, { col: 'Level', words: true }, { col: 'PlaceName' }, { col: 'Summary', hint: true, wide: true, table: false }, { col: 'Penalty' }, { col: 'SourceURL', hint: true, loose: true }, { col: 'CheckedDate' }],
      defaults: () => ({ Topic: 'Trash and Recycling', Level: 'City' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.Topic ? t(`frame.regulations.o.Topic.${r.Topic}`) : null), (r.Level ? t(`frame.regulations.o.Level.${r.Level}`) : null), r.PlaceName, (r.Penalty ? t('frame.regulations.m.Penalty', { v: r.Penalty }) : null), (r.CheckedDate ? t('frame.regulations.m.CheckedDate', { v: day(r.CheckedDate) }) : null)],
      text: (r) => r.Summary,
      links: (r) => [r.SourceURL && { href: r.SourceURL, text: t('frame.regulations.open.SourceURL'), icon: 'link' }],
      chips: [{ id: 'all', test: (r) => true }, { id: 'hoa', test: (r) => r.Level === 'HOA' || r.Level === 'Landlord' }, { id: 'gov', test: (r) => r.Level === 'City' || r.Level === 'County' || r.Level === 'State' }],
      actions: [{
        id: 'checked', icon: 'done', label: 'frame.regulations.act.checked', when: (r) => r.CheckedDate !== today(),
        run: (r) => [{ o: 'set', t: 'LocalRules', k: r.key, v: { CheckedDate: today() } }],
        said: (r) => t('frame.regulations.act.checkedSaid', { name: String(r.Name ?? '') }),
        undo: (r) => [{ o: 'set', t: 'LocalRules', k: r.key, v: { CheckedDate: r.CheckedDate } }],
      }],
    },
    {
      id: 'permits', table: 'Permits', query: 'regulations.permits', icon: 'file-check',
      fields: [{ col: 'Name', as: 'PermitsName', hint: true }, { col: 'PermitType', words: true }, { col: 'Issuer', hint: true }, { col: 'PermitNumber', hint: true }, { col: 'Status', words: true }, { col: 'AppliedDate' }, { col: 'IssuedDate' }, { col: 'ExpiresDate' }, { col: 'Fee' }, { col: 'InfoURL', loose: true }, { col: 'Notes', hint: true, wide: true, table: false }],
      defaults: () => ({ PermitType: 'Building', Status: 'Need to Apply' }),
      title: (r) => String(r.Name ?? ''),
      badges: (r) => [r.Status && { text: t(`frame.regulations.o.Status.${r.Status}`), tone: (/** @type {Record<string, any>} */ ({ 'Need to Apply': 'warn', 'Applied': 'going', 'Approved': 'ok', 'Expired': 'bad', 'Denied': null }))[r.Status] }],
      meta: (r) => [(r.PermitType ? t(`frame.regulations.o.PermitType.${r.PermitType}`) : null), r.Issuer, r.PermitNumber, (r.ExpiresDate ? t('frame.regulations.m.ExpiresDate', { v: day(r.ExpiresDate) }) : null), (r.Fee != null ? t('frame.regulations.m.Fee', { v: dollars(r.Fee) }) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.InfoURL && { href: r.InfoURL, text: t('frame.regulations.open.InfoURL'), icon: 'link' }],
      actions: [{
        id: 'approved', icon: 'done', label: 'frame.regulations.act.approved', when: (r) => r.Status === 'Applied',
        run: (r) => [{ o: 'set', t: 'Permits', k: r.key, v: { Status: 'Approved' } }],
        said: (r) => t('frame.regulations.act.approvedSaid', { name: String(r.Name ?? '') }),
        undo: (r) => [{ o: 'set', t: 'Permits', k: r.key, v: { Status: r.Status } }],
      }],
    },
    {
      id: 'help', table: 'LocalRules', query: 'regulations.rules', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
  links: [{ id: 'laws', to: '/laws' }],
};

export function RegulationsScreen() {
  useWords('regulations');
  return <RecordsScreen m={REGULATIONS} />;
}
