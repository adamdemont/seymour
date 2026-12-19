// Elections (Government; Round 3, December 17, Adam’s notes): elections with every deadline
// (commons’ Elections with a place name), candidates (Seymour’s own until it uses commons’
// Candidacies), ballot measures (Laws), and how to register and vote.

import { t } from '@core/catalog.js';
import { RecordsScreen, day } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'Vote.gov', url: 'https://vote.gov/', about: 'Register to vote or check your registration, for every state, in many languages.' },
  { name: 'Can I vote?', url: 'https://www.nass.org/can-I-vote', about: 'Your registration, polling place, ID rules and absentee voting, from the secretaries of state.' },
  { name: 'VOTE411', url: 'https://www.vote411.org/', about: 'Nonpartisan voter guides with candidates’ own answers, from the League of Women Voters.' },
  { name: 'FEC candidate search', url: 'https://www.fec.gov/data/candidates/', about: 'Federal candidates and who funds them.' },
  { name: 'Election Assistance Commission', url: 'https://www.eac.gov/voters', about: 'Voting by mail, accessible voting and your rights at the polls.' },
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
export const ELECTIONS = {
  id: 'elections', group: 'government', icon: 'vote', picks: ['r3.electionsNames'],
  sub: (all) => (all.upcoming.length ? t('frame.elections.sub', { n: all.upcoming.length }) : t('frame.elections.subEmpty')),
  tabs: [
    {
      id: 'upcoming', table: 'Elections', query: 'elections.upcoming', icon: 'vote',
      fields: [{ col: 'Name', hint: true }, { col: 'ElectionType', words: true }, { col: 'ElectionDate' }, { col: 'JurisdictionLevel', words: true }, { col: 'PlaceName', hint: true }, { col: 'RegistrationDeadline' }, { col: 'MailBallotRequestDeadline' }, { col: 'EarlyVotingStart' }, { col: 'EarlyVotingEnd' }, { col: 'InfoURL', hint: true, loose: true }, { col: 'ResultsURL', loose: true }],
      defaults: () => ({ ElectionType: 'General', JurisdictionLevel: 'State' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.ElectionType ? t(`frame.elections.o.ElectionType.${r.ElectionType}`) : null), (r.ElectionDate ? day(r.ElectionDate) : null), r.PlaceName, (r.RegistrationDeadline ? t('frame.elections.m.RegistrationDeadline', { v: day(r.RegistrationDeadline) }) : null), (r.MailBallotRequestDeadline ? t('frame.elections.m.MailBallotRequestDeadline', { v: day(r.MailBallotRequestDeadline) }) : null), (r.EarlyVotingStart ? t('frame.elections.m.EarlyVotingStart', { v: day(r.EarlyVotingStart) }) : null)],
      links: (r) => [r.InfoURL && { href: r.InfoURL, text: t('frame.elections.open.InfoURL'), icon: 'link' }, r.ResultsURL && { href: r.ResultsURL, text: t('frame.elections.open.ResultsURL'), icon: 'link' }],
    },
    {
      id: 'candidates', table: 'Candidates', query: 'elections.candidates', icon: 'users',
      fields: [{ col: 'Name', as: 'CandidatesName' }, { col: 'ElectionID', hint: true, pick: 'r3.electionsNames' }, { col: 'Office', hint: true }, { col: 'Party', hint: true }, { col: 'IsIncumbent' }, { col: 'Outcome', words: true }, { col: 'WebsiteURL', loose: true }, { col: 'Notes', hint: true, wide: true, table: false }],
      defaults: () => ({ Outcome: 'Pending' }),
      title: (r) => String(r.Name ?? ''),
      badges: (r) => [r.Outcome && { text: t(`frame.elections.o.Outcome.${r.Outcome}`), tone: (/** @type {Record<string, any>} */ ({ 'Pending': null, 'Won': 'ok', 'Lost': null, 'Runoff': 'going', 'Withdrew': null }))[r.Outcome] }],
      meta: (r) => [r.ElectionName, r.Office, r.Party, (r.IsIncumbent ? t('frame.elections.m.IsIncumbent') : null)],
      text: (r) => r.Notes,
      links: (r) => [r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.elections.open.WebsiteURL'), icon: 'link' }],
    },
    {
      id: 'measures', table: 'Laws', query: 'elections.measures', icon: 'file-check',
      fields: [{ col: 'Name', as: 'LawsName', hint: true }, { col: 'Citation', hint: true }, { col: 'Body', hint: true }, { col: 'Status', words: true }, { col: 'IntroducedDate' }, { col: 'EnactedDate' }, { col: 'Summary', hint: true, wide: true, table: false }, { col: 'FullTextURL', loose: true }],
      defaults: () => ({ LawType: 'Ballot Measure', Status: 'Introduced' }),
      before: (v) => ({ ...v, LawType: 'Ballot Measure' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [r.Citation, r.Body, (r.Status ? t(`frame.elections.o.Status.${r.Status}`) : null)],
      text: (r) => r.Summary,
      links: (r) => [r.FullTextURL && { href: r.FullTextURL, text: t('frame.elections.open.FullTextURL'), icon: 'link' }],
    },
    {
      id: 'help', table: 'Elections', query: 'elections.upcoming', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
  links: [{ id: 'officials', to: '/civic' }],
};

export function ElectionsScreen() {
  useWords('elections');
  return <RecordsScreen m={ELECTIONS} />;
}
