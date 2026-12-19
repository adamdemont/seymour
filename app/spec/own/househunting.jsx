// Home > House hunting's own code (expert pass, December 19): what you can afford (rent at 30% of
// income, HUD's line for being cost-burdened; a buyer's monthly payment against a common lender
// guideline for all debts), and your rights when you apply (fair housing, screening reports).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { Facts, Links, Nothing, Steps, help, usd } from '../Tools.jsx';
import { monthlyPayment } from '../tool-math.js';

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

// Listings side by side: what each costs a month, rent or a loan's payment plus what you add.
/** @param {{ all: { [tab: string]: any[] } }} p */
function Compare({ all }) {
  useWords('househunting');
  const listings = (all.listings ?? []).filter((l) => Number(l.Price) > 0 && l.Status !== 'Closed');
  const [v, setV] = useState({ down: '20', rate: '', years: '30', extra: '' });
  if (listings.length < 2) return <Nothing text={t('frame.househunting.cp.first')} />;
  const set = (/** @type {keyof typeof v} */ k) => (/** @type {Event} */ e) => setV({ ...v, [k]: /** @type {HTMLInputElement} */ (e.currentTarget).value });
  const rate = Number(v.rate);
  const sale = listings.some((l) => l.ListingType === 'For Sale');
  const monthly = (/** @type {any} */ l) => {
    const price = Number(l.Price);
    const extra = Number(v.extra) || 0;
    if (l.ListingType !== 'For Sale') return price + extra;
    if (!(rate > 0)) return null;
    return monthlyPayment(price * (1 - Math.min(100, Math.max(0, Number(v.down) || 0)) / 100), rate, Number(v.years) || 30) + extra;
  };
  const rows = listings.map((l) => ({ l, m: monthly(l) })).sort((a, b) => (a.m ?? Infinity) - (b.m ?? Infinity));
  const name = (/** @type {any} */ l) => { try { return new URL(l.ListingURL).hostname.replace(/^www\./, ''); } catch { return String(l.ListingURL ?? ''); } };
  return (
    <section class="fr-toolsheet" aria-labelledby="fr-cp-h">
      <h2 class="fr-toolsheet__h" id="fr-cp-h">{t('frame.househunting.cp.h')}</h2>
      <div class="fr-toolgrid">
        {sale && ['down', 'rate', 'years'].map((k) => (
          <div class="fr-formfield" key={k}>
            <label class="fr-label" for={`fr-cp-${k}`}>{t(`frame.househunting.cp.${k}`)}</label>
            <input id={`fr-cp-${k}`} class="fr-input fr-input--short" type="number" min="0" step="0.01" inputMode="decimal" value={v[/** @type {keyof typeof v} */ (k)]} onInput={set(/** @type {keyof typeof v} */ (k))} />
          </div>
        ))}
        <div class="fr-formfield">
          <label class="fr-label" for="fr-cp-extra">{t('frame.househunting.cp.extra')}</label>
          <input id="fr-cp-extra" class="fr-input fr-input--short" type="number" min="0" step="1" inputMode="decimal" value={v.extra} onInput={set('extra')} />
        </div>
      </div>
      <Facts rows={rows.map(({ l, m }) => [`${name(l)}${l.ListingType ? ` (${t(`frame.househunting.o.ListingType.${l.ListingType}`)})` : ''}`, m == null ? t('frame.househunting.cp.needRate') : t('frame.househunting.cp.month', { amount: usd(Math.round(m)) })])} />
      <p class="fr-hint">{t('frame.househunting.cp.how')}</p>
    </section>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  views: {
    compare: {
      at: 2,
      tab: () => ({ id: 'compare', table: 'PropertyListings', query: 'spec.househunting.listings', fields: [], title: () => '', noTable: true, noImport: true, addable: false, always: true,
        view: (_rows, all) => <Compare all={all} />, count: () => null }),
    },
  },
  tools: {
    afford: { Sheet: Afford, icon: 'cash', uses: [] },
    rights: { Sheet: Rights, icon: 'scale', uses: [] },
  },
};
