// Business > Operations' own code (expert pass, December 19): a start-a-business checklist, ticked as
// you go, with the official free page for each step, and honest words on grants and loans.

import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { Facts, Steps, Links, help, longDate, source, today } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function Start({ all }) {
  useWords('operations');
  const has = (/** @type {string} */ type) => (all.registrations ?? []).some((r) => r.RegistrationType === type);
  const sba = source('sba_links');
  return (
    <Steps id="operations.start" items={[
      { id: 'structure', text: t('frame.operations.step.structure'), href: sba.href, link: sba.text },
      { id: 'name', text: t('frame.operations.step.name'), href: help('uspto_tm').href, link: help('uspto_tm').text },
      { id: 'register', text: t('frame.operations.step.register'), note: has('LLC') || has('Corporation') || has('Trade name (DBA)') ? t('frame.operations.step.have') : undefined },
      { id: 'ein', text: t('frame.operations.step.ein'), href: help('irs_ein').href, link: help('irs_ein').text, note: has('EIN') ? t('frame.operations.step.have') : undefined },
      { id: 'licenses', text: t('frame.operations.step.licenses'), note: has('Local business license') || has('Sales tax permit') ? t('frame.operations.step.have') : undefined },
      { id: 'tax', text: t('frame.operations.step.tax'), href: help('state_sales_tax').href, link: help('state_sales_tax').text },
      { id: 'bank', text: t('frame.operations.step.bank') },
      { id: 'insurance', text: t('frame.operations.step.insurance') },
      { id: 'books', text: t('frame.operations.step.books') },
      { id: 'help', text: t('frame.operations.step.help'), href: help('sba_sbdc').href, link: help('sba_sbdc').text },
    ]} />
  );
}

/** The sheet takes nothing from the module: the facts are the same for everyone. */
function Grants() {
  useWords('operations');
  return (
    <>
      <p>{t('frame.operations.grants.truth')}</p>
      <p>{t('frame.operations.grants.loans')}</p>
      <p class="fr-hint">{t('frame.operations.grants.scam')}</p>
      <Links items={[help('sba_sbdc'), help('score'), help('sam_gov'), source('sba_links')]} />
    </>
  );
}

/**
 * Every business date in one list, next 12 months: renewals of registrations and insurance, the IRS's
 * quarterly estimated tax dates and the January 31 deadline for 1099-NECs.
 * @param {{ all: { [tab: string]: any[] } }} p
 */
function Dates({ all }) {
  const now = today();
  const y = Number(now.slice(0, 4));
  const until = `${y + 1}${now.slice(4)}`;
  /** @type {[string, string, string][]} */ const rows = [];
  for (const r of all.registrations ?? []) if (r.RenewalDate) rows.push([String(r.RenewalDate).slice(0, 10), t('frame.operations.dt.renew', { name: r.Name }), t('frame.operations.tab.registrations')]);
  for (const r of all.insurance ?? []) if (r.RenewalDate) rows.push([String(r.RenewalDate).slice(0, 10), t('frame.operations.dt.renew', { name: r.Name }), t('frame.operations.tab.insurance')]);
  for (const yy of [y, y + 1]) {
    for (const [md, q] of [['01-15', 4], ['04-15', 1], ['06-15', 2], ['09-15', 3]]) rows.push([`${yy}-${md}`, t('frame.operations.dt.estimated', { q, year: md === '01-15' ? yy - 1 : yy }), t('frame.operations.dt.irs')]);
    rows.push([`${yy}-01-31`, t('frame.operations.dt.nec', { year: yy - 1 }), t('frame.operations.dt.irs')]);
  }
  const shown = rows.filter(([d]) => d >= now && until >= d).sort((a, b) => a[0].localeCompare(b[0]));
  return (
    <div class="fr-specview">
      <Facts rows={shown.map(([d, what, from]) => [longDate(d), `${what} (${from})`])} />
      <p class="fr-hint">{t('frame.operations.dt.how')}</p>
    </div>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  views: {
    dates: {
      at: 2,
      tab: () => ({ id: 'dates', table: 'BusinessRegistrations', query: 'spec.operations.registrations', fields: [], title: () => '', noTable: true, noImport: true, addable: false, always: true,
        view: (_rows, all) => <Dates all={all} />, count: () => null }),
    },
  },
  tools: {
    start: { Sheet: Start, icon: 'checklist', uses: [] },
    grants: { Sheet: Grants, icon: 'hand-coins', uses: [] },
  },
};
