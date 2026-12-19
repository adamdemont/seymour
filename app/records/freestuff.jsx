// Free Stuff (Finances; Round 3, December 17, Adam’s notes): everything someone can get for free,
// in one list by kind (money owed to you, settlements, help programs, giveaways, sweepstakes,
// contests, samples, rebates, birthday freebies) with how often you can enter, and what you won
// with its tax form. Seymour’s own tables until commons has them.

import { t } from '@core/catalog.js';
import { RecordsScreen, day, dollars } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'Unclaimed money (MissingMoney.com)', url: 'https://www.missingmoney.com/', about: 'Search every state’s unclaimed property at once: old paychecks, deposits, refunds and insurance owed to you.' },
  { name: 'Unclaimed money from the government', url: 'https://www.usa.gov/unclaimed-money', about: 'Federal places to look: tax refunds, savings bonds, pensions, HUD refunds and more.' },
  { name: 'FTC refunds', url: 'https://www.ftc.gov/enforcement/refunds', about: 'Money the FTC is sending people harmed by companies it took to court.' },
  { name: 'Benefits finder (USA.gov)', url: 'https://www.usa.gov/benefit-finder', about: 'Find government benefits you may qualify for, in one questionnaire.' },
  { name: '211', url: 'https://www.211.org/', about: 'Free local help with food, rent, utilities and more: call or text 211.' },
  { name: 'Lifeline phone and internet', url: 'https://www.lifelinesupport.org/', about: 'A monthly discount on phone or internet service for people with low income.' },
  { name: 'Report a scam', url: 'https://reportfraud.ftc.gov/', about: 'If something free asked you to pay, tell the FTC.' },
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
export const FREESTUFF = {
  id: 'freestuff', group: 'finances', icon: 'gift', picks: ['r3.freeOpportunitiesNames'],
  sub: (all) => (all.opportunities.length ? t('frame.freestuff.sub', { n: all.opportunities.length }) : t('frame.freestuff.subEmpty')),
  tabs: [
    {
      id: 'opportunities', table: 'FreeOpportunities', query: 'freestuff.opportunities', icon: 'gift',
      fields: [{ col: 'Name' }, { col: 'OpportunityType', words: true }, { col: 'URL', loose: true }, { col: 'EstimatedValue', hint: true }, { col: 'EntryFrequency', words: true }, { col: 'EndDate' }, { col: 'Eligibility', hint: true }, { col: 'Status', words: true }, { col: 'Notes', wide: true, table: false }],
      defaults: () => ({ OpportunityType: 'Giveaway', EntryFrequency: 'Once', Status: 'Found' }),
      title: (r) => String(r.Name ?? ''),
      badges: (r) => [r.Status && { text: t(`frame.freestuff.o.Status.${r.Status}`), tone: (/** @type {Record<string, any>} */ ({ 'Found': null, 'Entering': 'going', 'Claimed': 'going', 'Won': 'ok', 'Ended': null }))[r.Status] }],
      meta: (r) => [(r.OpportunityType ? t(`frame.freestuff.o.OpportunityType.${r.OpportunityType}`) : null), (r.EstimatedValue != null ? dollars(r.EstimatedValue) : null), (r.EntryFrequency ? t(`frame.freestuff.o.EntryFrequency.${r.EntryFrequency}`) : null), (r.EndDate ? t('frame.freestuff.m.EndDate', { v: day(r.EndDate) }) : null), r.Eligibility],
      text: (r) => r.Notes,
      links: (r) => [r.URL && { href: r.URL, text: t('frame.freestuff.open.URL'), icon: 'link' }],
      chips: [{ id: 'open', test: (r) => r.Status === 'Found' || r.Status === 'Entering' || r.Status === 'Claimed' }, { id: 'done', test: (r) => r.Status === 'Won' || r.Status === 'Ended' }, { id: 'all', test: (r) => true }],
      actions: [{
        id: 'entered', icon: 'done', label: 'frame.freestuff.act.entered', when: (r) => r.Status === 'Found' || r.Status === 'Entering',
        run: (r) => [{ o: 'set', t: 'FreeOpportunities', k: r.key, v: { Status: 'Entering' } }],
        said: (r) => t('frame.freestuff.act.enteredSaid', { name: String(r.Name ?? '') }),
        undo: (r) => [{ o: 'set', t: 'FreeOpportunities', k: r.key, v: { Status: r.Status } }],
      }],
    },
    {
      id: 'wins', table: 'FreeWins', query: 'freestuff.wins', icon: 'award',
      fields: [{ col: 'Prize' }, { col: 'FreeOpportunityID', hint: true, pick: 'r3.freeOpportunitiesNames', create: { table: 'FreeOpportunities', col: 'Name', prefix: 'free' } }, { col: 'WonDate' }, { col: 'Value', as: 'FreeWinsValue', hint: true }, { col: 'TaxFormExpected', words: true }, { col: 'ReceivedDate' }],
      defaults: () => ({ TaxFormExpected: 'None' }),
      title: (r) => String(r.Prize ?? ''),
      meta: (r) => [r.FreeOpportunityName, (r.WonDate ? day(r.WonDate) : null), (r.Value != null ? dollars(r.Value) : null), (r.TaxFormExpected ? t(`frame.freestuff.o.TaxFormExpected.${r.TaxFormExpected}`) : null), (r.ReceivedDate ? day(r.ReceivedDate) : null)],
    },
    {
      id: 'help', table: 'FreeOpportunities', query: 'freestuff.opportunities', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

export function FreestuffScreen() {
  useWords('freestuff');
  return <RecordsScreen m={FREESTUFF} />;
}
