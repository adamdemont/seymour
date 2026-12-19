// Home > House hunting's own code (expert pass, December 19): what you can afford (rent at 30% of
// income, HUD's line for being cost-burdened; a buyer's monthly payment against a common lender
// guideline for all debts), and your rights when you apply (fair housing, screening reports).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { Facts, Links, Steps, help, usd } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

const money = (/** @type {string} */ s) => Number(s.replace(/[^\d.]/g, '')) || 0;

function Afford() {
  useWords('househunting');
  const [income, setIncome] = useState('');
  const [debts, setDebts] = useState('');
  const gross = money(income);
  const owe = money(debts);
  const rent = Math.round(gross * 0.3);
  const allIn = Math.max(0, Math.round(gross * 0.36 - owe));
  const field = (/** @type {string} */ id, /** @type {string} */ value, /** @type {(v: string) => void} */ set) => (
    <div class="fr-formfield">
      <label class="fr-label" for={`fr-hh-${id}`}>{t(`frame.househunting.af.${id}`)}</label>
      <input id={`fr-hh-${id}`} class="fr-input" inputMode="decimal" value={value} onInput={(e) => set(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
    </div>
  );
  return (
    <>
      <div class="fr-toolgrid">
        {field('income', income, setIncome)}
        {field('debts', debts, setDebts)}
      </div>
      {gross > 0 && <Facts rows={[
        [t('frame.househunting.af.rent'), usd(rent)],
        [t('frame.househunting.af.buy'), usd(Math.min(allIn, Math.round(gross * 0.28)))],
        gross * 0.36 < owe ? [t('frame.househunting.af.over'), usd(owe), 'bad'] : null,
      ]} />}
      <p class="fr-hint">{t('frame.househunting.af.how')}</p>
      <Links items={[help('cfpb_owning_home'), help('hud_counselor')]} />
    </>
  );
}

function Rights() {
  useWords('househunting');
  return (
    <>
      <Steps id="househunting.rights" items={['fair', 'ask', 'fees', 'report', 'dispute', 'vouchers', 'scam'].map((id) => ({ id, text: t(`frame.househunting.rt.${id}`) }))} />
      <Links items={[help('hud_fair_housing'), help('tenant_rights_hud'), help('cfpb_complaint'), help('lsc_find')]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    afford: { Sheet: Afford, icon: 'cash', uses: [] },
    rights: { Sheet: Rights, icon: 'scale', uses: [] },
  },
};
