// Income (Finances; Round 3, December 17, Adam’s notes: Income Sources, Income Log): where money
// comes from, with what it usually pays, how often and its tax form, and pay stubs with what was
// withheld. Payments themselves are Banking’s transactions. Seymour’s own tables until commons has
// them.

import { t } from '@core/catalog.js';
import { RecordsScreen, day, dollars } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** @type {RecordModule} */
export const INCOME = {
  id: 'income', group: 'finances', icon: 'hand-coins', picks: ['r3.incomeSourcesNames'],
  sub: (all) => (all.sources.length ? t('frame.income.sub', { n: all.sources.length }) : t('frame.income.subEmpty')),
  tabs: [
    {
      id: 'sources', table: 'IncomeSources', query: 'income.sources', icon: 'hand-coins',
      fields: [{ col: 'Name', hint: true }, { col: 'IncomeType', words: true }, { col: 'ExpectedAmount', hint: true }, { col: 'Frequency', words: true }, { col: 'StartDate' }, { col: 'EndDate' }, { col: 'TaxForm', words: true }, { col: 'Notes', wide: true, table: false }],
      defaults: () => ({ IncomeType: 'Job', Frequency: 'Biweekly' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.IncomeType ? t(`frame.income.o.IncomeType.${r.IncomeType}`) : null), (r.ExpectedAmount != null ? dollars(r.ExpectedAmount) : null), (r.Frequency ? t(`frame.income.o.Frequency.${r.Frequency}`) : null), (r.TaxForm ? t(`frame.income.o.TaxForm.${r.TaxForm}`) : null)],
      text: (r) => r.Notes,
      chips: [{ id: 'all', test: (r) => true }, { id: 'work', test: (r) => r.IncomeType === 'Job' || r.IncomeType === 'Self-employment' || r.IncomeType === 'Gig' }, { id: 'other', test: (r) => r.IncomeType === 'Benefits' || r.IncomeType === 'Pension' || r.IncomeType === 'Rental' || r.IncomeType === 'Interest' || r.IncomeType === 'Dividends' || r.IncomeType === 'Child Support' || r.IncomeType === 'Other' }],
    },
    {
      id: 'stubs', table: 'PayStubs', query: 'income.stubs', icon: 'receipt',
      fields: [{ col: 'IncomeSourceID', hint: true, pick: 'r3.incomeSourcesNames', create: { table: 'IncomeSources', col: 'Name', prefix: 'income' } }, { col: 'PayDate' }, { col: 'PeriodStart' }, { col: 'PeriodEnd' }, { col: 'Gross' }, { col: 'FederalIncomeTax' }, { col: 'StateIncomeTax' }, { col: 'LocalIncomeTax', hint: true }, { col: 'SocialSecurityTax', hint: true }, { col: 'MedicareTax' }, { col: 'RetirementContribution' }, { col: 'HealthInsurance', hint: true }, { col: 'OtherDeductions' }, { col: 'Net' }, { col: 'Hours' }],
      title: (r, typed) => (r.IncomeSourceName ?? typed?.IncomeSourceID ?? ''),
      meta: (r) => [(r.PayDate ? day(r.PayDate) : null), (r.Gross != null ? dollars(r.Gross) : null), (r.Net != null ? t('frame.income.m.Net', { v: dollars(r.Net) }) : null), r.Hours],
    },
  ],
};

export function IncomeScreen() {
  useWords('income');
  return <RecordsScreen m={INCOME} />;
}
