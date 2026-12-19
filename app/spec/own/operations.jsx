// Business > Operations' own code (expert pass, December 19): a start-a-business checklist, ticked as
// you go, with the official free page for each step, and honest words on grants and loans.

import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { Steps, Links, help, source } from '../Tools.jsx';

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

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    start: { Sheet: Start, icon: 'checklist', uses: [] },
    grants: { Sheet: Grants, icon: 'hand-coins', uses: [] },
  },
};
