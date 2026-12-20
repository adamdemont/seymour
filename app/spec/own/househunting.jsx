// Home > House hunting's own code (expert pass, December 19): what you can afford (rent at 30% of
// income, HUD's line for being cost-burdened; a buyer's monthly payment against a common lender
// guideline for all debts), and your rights when you apply (fair housing, screening reports). December 19
// (late): Compare places, each place's ZIP code area from the Census (rent, home value, income, homes) and
// HUD's fair market rent, side by side.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { useQuery } from '../../library.js';
import { Icon } from '../../Icon.jsx';
import { homePrices, openAsk, placeFacts } from '../open-data.js';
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

/** @typedef {{ zip: string | null, people: number | null, rent: number | null, value: number | null, income: number | null, built: number | null, renterShare: number | null }} Area */
/** @typedef {{ area: string | null, byZip: boolean, year: string | null, studio: number | null, one: number | null, two: number | null, three: number | null, four: number | null }} Rent */

// Up to three of your places side by side: each one's ZIP code area from the Census (American Community
// Survey) and HUD's fair market rent. Only the ZIP code is sent.
function ComparePlaces() {
  useWords('househunting');
  const places = /** @type {{ key: string, name: string, ref: string | null }[]} */ (useQuery('places.list').result.value ?? []).filter((p) => p.ref);
  const [picked, setPicked] = useState(/** @type {string[]} */ ([]));
  const [busy, setBusy] = useState(false);
  const [got, setGot] = useState(/** @type {{ name: string, zip: string | null, area: Area | null | 'key' | 'failed', rent: Rent | null | 'key' | 'failed', prices: { year: number, y1: number | null, y5: number | null, y10: number | null } | null }[]} */ ([]));
  if (!places.length) return <Nothing text={t('frame.househunting.pl.first')} />;
  const chosen = picked.length ? picked : places.slice(0, 3).map((p) => p.key);
  const toggle = (/** @type {string} */ k) => setPicked(chosen.includes(k) ? chosen.filter((x) => x !== k) : [...chosen, k].slice(-3));
  const run = async (/** @type {Event} */ e) => {
    e.preventDefault();
    setBusy(true);
    const out = await Promise.all(places.filter((p) => chosen.includes(p.key)).map(async (p) => {
      const f = await placeFacts(/** @type {string} */ (p.ref));
      if (!f?.zip) return { name: p.name, zip: null, area: null, rent: null, prices: null };
      const [a, r, h] = await Promise.all([openAsk(`/api/svc/area?zip=${f.zip}`), openAsk(`/api/svc/rent?zip=${f.zip}`), homePrices(f.zip)]);
      const one = (/** @type {import('../open-data.js').Asked} */ x, /** @type {string} */ k) => (x.state === 'ok' ? x.body[k] ?? null : x.state === 'not_set_up' ? 'key' : 'failed');
      return { name: p.name, zip: f.zip, area: one(a, 'area'), rent: one(r, 'rent'), prices: h === 'failed' ? null : h };
    }));
    setGot(out); setBusy(false);
  };
  const cash = (/** @type {number | null | undefined} */ n) => (n == null ? t('frame.househunting.pl.unknown') : usd(n));
  const signed = (/** @type {number} */ n) => `${n > 0 ? '+' : ''}${n.toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
  return (
    <>
      <form class="fr-toolform" onSubmit={run}>
        <fieldset class="fr-formfield">
          <legend class="fr-label">{t('frame.househunting.pl.pick')}</legend>
          {places.map((p) => (
            <label key={p.key} class="fr-check"><input type="checkbox" checked={chosen.includes(p.key)} onChange={() => toggle(p.key)} /> {p.name}</label>
          ))}
        </fieldset>
        <p><button type="submit" class="fr-btn fr-btn--primary" disabled={!chosen.length || busy}><Icon name="chart-pie" />{t('frame.househunting.pl.go')}</button></p>
      </form>
      <p class="fr-hint" role="status">{busy ? t('frame.househunting.pl.looking') : ''}</p>
      {got.map((x) => {
        const a = typeof x.area === 'object' ? x.area : null;
        const r = typeof x.rent === 'object' ? x.rent : null;
        return (
          <Facts key={x.name} heading={x.zip ? t('frame.househunting.pl.h', { place: x.name, zip: x.zip }) : x.name} rows={!x.zip ? [[t('frame.househunting.pl.noZip'), '']] : [
            x.area === 'key' && [t('frame.househunting.pl.census'), t('frame.househunting.pl.noKey')],
            x.area === 'failed' && [t('frame.househunting.pl.census'), t('frame.househunting.pl.failed')],
            x.area === null && [t('frame.househunting.pl.census'), t('frame.househunting.pl.noArea')],
            !!a && [t('frame.househunting.pl.rent'), cash(a.rent)],
            !!a && [t('frame.househunting.pl.value'), cash(a.value)],
            !!a && [t('frame.househunting.pl.income'), cash(a.income)],
            !!a && a.income != null && a.rent != null && [t('frame.househunting.pl.share'), `${Math.round((a.rent * 12 / a.income) * 100)}%`],
            !!a && a.renterShare != null && [t('frame.househunting.pl.renters'), `${a.renterShare}%`],
            !!a && a.built != null && [t('frame.househunting.pl.built'), String(a.built)],
            !!a && a.people != null && [t('frame.househunting.pl.people'), a.people.toLocaleString()],
            x.rent === 'key' && [t('frame.househunting.pl.fmr'), t('frame.househunting.pl.noKey')],
            x.rent === 'failed' && [t('frame.househunting.pl.fmr'), t('frame.househunting.pl.failed')],
            !!r && [t('frame.househunting.pl.fmr2', { year: r.year ?? '' }), cash(r.two)],
            !!r && [t('frame.househunting.pl.fmr1'), cash(r.one)],
            !!x.prices && x.prices.y1 != null && [t('frame.househunting.pl.hpi1', { year: String(x.prices.year) }), signed(x.prices.y1)],
            !!x.prices && x.prices.y5 != null && [t('frame.househunting.pl.hpi5'), signed(x.prices.y5)],
            !!x.prices && x.prices.y10 != null && [t('frame.househunting.pl.hpi10'), signed(x.prices.y10)],
          ]} />
        );
      })}
      {got.length > 0 && <p class="fr-hint">{t('frame.househunting.pl.how')}</p>}
    </>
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
    compare: { Sheet: ComparePlaces, icon: 'chart-pie', uses: ['census_acs', 'hud_fmr'] },
    rights: { Sheet: Rights, icon: 'scale', uses: [] },
  },
};
