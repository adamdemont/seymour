// Credit (Finances; Round 3, December 17, Adam’s notes: Credit Reports, Credit Scores): your
// scores with their model, the reports you pulled and what was wrong, a freeze at each bureau
// (never its PIN), and disputes with their 30-day answer date, plus the free official places to do
// each. Seymour’s own tables until commons has them.

import { t } from '@core/catalog.js';
import { RecordsScreen, day } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'AnnualCreditReport.com', url: 'https://www.annualcreditreport.com/', about: 'Your free credit reports from Equifax, Experian and TransUnion, every week. The only official site.' },
  { name: 'Freeze at Equifax', url: 'https://www.equifax.com/personal/credit-report-services/credit-freeze/', about: 'Free; stops new credit in your name until you thaw it.' },
  { name: 'Freeze at Experian', url: 'https://www.experian.com/freeze/center.html', about: 'Free; thaw it for a day when you apply for credit.' },
  { name: 'Freeze at TransUnion', url: 'https://www.transunion.com/credit-freeze', about: 'Free; you can freeze and thaw online or by phone.' },
  { name: 'IdentityTheft.gov', url: 'https://www.identitytheft.gov/', about: 'The FTC’s recovery plan if someone used your identity.' },
  { name: 'CFPB complaint', url: 'https://www.consumerfinance.gov/complaint/', about: 'When a bureau or lender won’t fix a mistake.' },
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
export const CREDIT = {
  id: 'credit', group: 'finances', icon: 'gauge', picks: [],
  sub: (all) => (all.scores.length ? t('frame.credit.sub', { n: all.scores.length }) : t('frame.credit.subEmpty')),
  tabs: [
    {
      id: 'scores', table: 'CreditScores', query: 'credit.scores', icon: 'gauge',
      fields: [{ col: 'Score', hint: true }, { col: 'Model', words: true, hint: true }, { col: 'Bureau', words: true }, { col: 'Source', hint: true }, { col: 'ScoredDate' }],
      defaults: () => ({ Model: 'FICO 8' }),
      title: (r) => String(r.Score ?? ''),
      meta: (r) => [(r.Model ? t(`frame.credit.o.Model.${r.Model}`) : null), (r.Bureau ? t(`frame.credit.o.Bureau.${r.Bureau}`) : null), r.Source, (r.ScoredDate ? day(r.ScoredDate) : null)],
    },
    {
      id: 'reports', table: 'CreditReports', query: 'credit.reports', icon: 'file',
      fields: [{ col: 'Bureau', as: 'CreditReportsBureau', words: true }, { col: 'PulledDate' }, { col: 'Source', as: 'CreditReportsSource', hint: true }, { col: 'IssuesFound', hint: true, wide: true, table: false }, { col: 'NextFreeDate', hint: true }],
      defaults: () => ({ Bureau: 'Equifax' }),
      title: (r) => (r.Bureau ? t(`frame.credit.o.Bureau.${r.Bureau}`) : ''),
      meta: (r) => [(r.PulledDate ? day(r.PulledDate) : null), r.Source, (r.NextFreeDate ? t('frame.credit.m.NextFreeDate', { v: day(r.NextFreeDate) }) : null)],
      text: (r) => r.IssuesFound,
    },
    {
      id: 'freezes', table: 'CreditFreezes', query: 'credit.freezes', icon: 'lock',
      fields: [{ col: 'Bureau', as: 'CreditFreezesBureau', words: true }, { col: 'Status', words: true }, { col: 'ChangedDate' }, { col: 'ThawUntil', hint: true, show: (v) => v.Status === 'Thawed' }, { col: 'Notes', hint: true, wide: true, table: false }],
      defaults: () => ({ Bureau: 'Equifax', Status: 'Frozen' }),
      title: (r) => (r.Bureau ? t(`frame.credit.o.Bureau.${r.Bureau}`) : ''),
      badges: (r) => [r.Status && { text: t(`frame.credit.o.Status.${r.Status}`), tone: (/** @type {Record<string, any>} */ ({ 'Frozen': 'ok', 'Thawed': 'warn', 'Not Frozen': 'bad' }))[r.Status] }],
      meta: (r) => [(r.ChangedDate ? day(r.ChangedDate) : null), (r.ThawUntil ? day(r.ThawUntil) : null)],
      text: (r) => r.Notes,
    },
    {
      id: 'disputes', table: 'CreditDisputes', query: 'credit.disputes', icon: 'scale',
      fields: [{ col: 'Item', hint: true }, { col: 'Bureau', as: 'CreditDisputesBureau', words: true }, { col: 'SentDate' }, { col: 'ResponseDueDate', hint: true }, { col: 'Outcome', words: true }, { col: 'Notes', as: 'CreditDisputesNotes', wide: true, table: false }],
      defaults: () => ({ Outcome: 'Waiting' }),
      title: (r) => String(r.Item ?? ''),
      badges: (r) => [r.Outcome && { text: t(`frame.credit.o.Outcome.${r.Outcome}`), tone: (/** @type {Record<string, any>} */ ({ 'Waiting': 'going', 'Fixed': 'ok', 'Removed': 'ok', 'Verified': 'warn', 'Escalated': 'warn' }))[r.Outcome] }],
      meta: (r) => [(r.Bureau ? t(`frame.credit.o.Bureau.${r.Bureau}`) : null), (r.SentDate ? day(r.SentDate) : null), (r.ResponseDueDate ? t('frame.credit.m.ResponseDueDate', { v: day(r.ResponseDueDate) }) : null)],
      text: (r) => r.Notes,
      chips: [{ id: 'open', test: (r) => r.Outcome === 'Waiting' || r.Outcome === 'Escalated' }, { id: 'done', test: (r) => r.Outcome === 'Fixed' || r.Outcome === 'Verified' || r.Outcome === 'Removed' }, { id: 'all', test: (r) => true }],
    },
    {
      id: 'help', table: 'CreditScores', query: 'credit.scores', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

export function CreditScreen() {
  useWords('credit');
  return <RecordsScreen m={CREDIT} />;
}
