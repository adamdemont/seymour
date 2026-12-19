// Laws (Government; Round 3, December 17, Adam’s notes): bills and laws, rules and executive
// orders (Laws), your rights in plain words (Rights, a commons gap) and court cases (CourtCases),
// Seymour shapes of commons’ tables with names where commons links GovernmentBodies.

import { t } from '@core/catalog.js';
import { RecordsScreen, day } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'Congress.gov', url: 'https://www.congress.gov/', about: 'Every federal bill: text, status, sponsors and votes.' },
  { name: 'Federal Register', url: 'https://www.federalregister.gov/', about: 'Federal rules, proposed rules and executive orders, with comment periods.' },
  { name: 'CourtListener', url: 'https://www.courtlistener.com/', about: 'Millions of court opinions and federal dockets, free, from the Free Law Project.' },
  { name: 'LawHelp.org', url: 'https://www.lawhelp.org/', about: 'Free legal aid near you and plain-language guides by state.' },
  { name: 'Know your rights (USA.gov)', url: 'https://www.usa.gov/rights', about: 'Your rights as a consumer, worker, tenant, voter and more.' },
  { name: 'Legal Services Corporation', url: 'https://www.lsc.gov/about-lsc/what-legal-aid/get-legal-help', about: 'Find free civil legal aid if your income is limited.' },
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
export const LAWS = {
  id: 'laws', group: 'government', icon: 'scroll', picks: [],
  sub: (all) => (all.bills.length ? t('frame.laws.sub', { n: all.bills.length }) : t('frame.laws.subEmpty')),
  tabs: [
    {
      id: 'bills', table: 'Laws', query: 'laws.bills', icon: 'scroll',
      fields: [{ col: 'Name', hint: true }, { col: 'LawType', words: true }, { col: 'Citation', hint: true }, { col: 'Body', hint: true }, { col: 'Status', words: true }, { col: 'IntroducedDate' }, { col: 'EnactedDate' }, { col: 'Summary', hint: true, wide: true, table: false }, { col: 'FullTextURL', loose: true }],
      defaults: () => ({ LawType: 'Bill', Status: 'Introduced' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.LawType ? t(`frame.laws.o.LawType.${r.LawType}`) : null), r.Citation, r.Body, (r.Status ? t(`frame.laws.o.Status.${r.Status}`) : null), (r.IntroducedDate ? day(r.IntroducedDate) : null), (r.EnactedDate ? day(r.EnactedDate) : null)],
      text: (r) => r.Summary,
      links: (r) => [r.FullTextURL && { href: r.FullTextURL, text: t('frame.laws.open.FullTextURL'), icon: 'link' }],
      chips: [{ id: 'open', test: (r) => r.Status === 'Introduced' || r.Status === 'In Committee' || r.Status === 'Passed Chamber' }, { id: 'law', test: (r) => r.Status === 'Enacted' || r.Status === 'In Force' }, { id: 'all', test: (r) => true }],
    },
    {
      id: 'policies', table: 'Laws', query: 'laws.policies', icon: 'file',
      fields: [{ col: 'Name', hint: true }, { col: 'LawType', words: true }, { col: 'Citation', hint: true }, { col: 'Body', hint: true }, { col: 'Status', words: true }, { col: 'IntroducedDate' }, { col: 'EnactedDate' }, { col: 'Summary', hint: true, wide: true, table: false }, { col: 'FullTextURL', loose: true }],
      defaults: () => ({ LawType: 'Regulation', Status: 'In Force' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.LawType ? t(`frame.laws.o.LawType.${r.LawType}`) : null), r.Citation, r.Body, (r.Status ? t(`frame.laws.o.Status.${r.Status}`) : null), (r.EnactedDate ? day(r.EnactedDate) : null)],
      text: (r) => r.Summary,
      links: (r) => [r.FullTextURL && { href: r.FullTextURL, text: t('frame.laws.open.FullTextURL'), icon: 'link' }],
    },
    {
      id: 'rights', table: 'Rights', query: 'laws.rights', icon: 'shield',
      fields: [{ col: 'Name', as: 'RightsName', hint: true }, { col: 'Topic', words: true }, { col: 'PlaceName', hint: true }, { col: 'Summary', as: 'RightsSummary', hint: true, wide: true, table: false }, { col: 'SourceURL', loose: true }],
      defaults: () => ({ Topic: 'Consumer' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.Topic ? t(`frame.laws.o.Topic.${r.Topic}`) : null), r.PlaceName],
      text: (r) => r.Summary,
      links: (r) => [r.SourceURL && { href: r.SourceURL, text: t('frame.laws.open.SourceURL'), icon: 'link' }],
    },
    {
      id: 'cases', table: 'CourtCases', query: 'laws.cases', icon: 'gavel',
      fields: [{ col: 'Name', as: 'CourtCasesName', hint: true }, { col: 'Court' }, { col: 'DocketNumber' }, { col: 'Citation', as: 'CourtCasesCitation' }, { col: 'Status', words: true }, { col: 'FiledDate' }, { col: 'DecidedDate' }, { col: 'Outcome', wide: true, table: false }, { col: 'OpinionURL', loose: true }],
      defaults: () => ({ Status: 'Pending' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [r.Court, r.DocketNumber, r.Citation, (r.Status ? t(`frame.laws.o.Status.${r.Status}`) : null), (r.FiledDate ? day(r.FiledDate) : null), (r.DecidedDate ? day(r.DecidedDate) : null)],
      text: (r) => r.Outcome,
      links: (r) => [r.OpinionURL && { href: r.OpinionURL, text: t('frame.laws.open.OpinionURL'), icon: 'link' }],
    },
    {
      id: 'help', table: 'Laws', query: 'laws.bills', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

export function LawsScreen() {
  useWords('laws');
  return <RecordsScreen m={LAWS} />;
}
