// Local > Transit's own code (expert pass, December 19): reduced fares (seniors, people with
// disabilities, students, low-income riders, veterans) and ADA paratransit, with what each costs you
// now from your passes.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { Facts, Links, Nothing, Steps, help, usd } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function Reduced({ all }) {
  useWords('transit');
  const passes = (all.passes ?? []).filter((x) => x.PassType === 'Transit');
  return (
    <>
      {passes.length > 0 && <Facts heading={t('frame.transit.rd.yours')} rows={passes.map((x) => [x.Name, x.Balance != null ? usd(Number(x.Balance)) : ''])} />}
      <Steps id="transit.reduced" items={['seniors', 'disability', 'low', 'students', 'veterans', 'paratransit', 'apply'].map((id) => ({ id, text: t(`frame.transit.rd.${id}`) }))} />
      <Links items={[help('reduced_fare_transit'), help('paratransit_ada')]} />
    </>
  );
}

// The IRS business mileage rate from July 1, 2026 (IRS Notice 2026-10 and its midyear change, checked
// December 19, 2026): about what a mile of driving costs in gas, wear, insurance and the car's value.
const PER_MILE = 0.76;
const WEEKS_A_MONTH = 52 / 12;

/** What each way to work costs a month and takes a day, for one of your routes. @param {{ all: { [tab: string]: any[] } }} p */
function Commute({ all }) {
  useWords('transit');
  const routes = all.routes ?? [];
  const [pick, setPick] = useState('');
  const [v, setV] = useState({ miles: '', days: '5', pass: '' });
  if (!routes.length) return <Nothing text={t('frame.transit.cm.first')} />;
  const route = routes.find((r) => r.key === pick) ?? routes[0];
  const miles = Number(v.miles) || 0;
  const days = Math.min(7, Math.max(0, Number(v.days) || 0));
  const pass = Number(v.pass) || 0;
  const minutes = Number(route.Minutes) || 0;
  const field = (/** @type {'miles' | 'days' | 'pass'} */ k, /** @type {string} */ step) => (
    <div class="fr-formfield" key={k}>
      <label class="fr-label" for={`fr-cm-${k}`}>{t(`frame.transit.cm.${k}`)}</label>
      <input id={`fr-cm-${k}`} class="fr-input fr-input--short" type="number" min="0" step={step} inputMode="decimal" value={v[k]} onInput={(e) => setV({ ...v, [k]: /** @type {HTMLInputElement} */ (e.currentTarget).value })} />
    </div>
  );
  return (
    <section class="fr-toolsheet" aria-labelledby="fr-cm-h">
      <h2 class="fr-toolsheet__h" id="fr-cm-h">{t('frame.transit.cm.h')}</h2>
      <div class="fr-toolgrid">
        <div class="fr-formfield">
          <label class="fr-label" for="fr-cm-route">{t('frame.transit.cm.route')}</label>
          <select id="fr-cm-route" class="fr-input" value={route.key} onChange={(e) => setPick(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {routes.map((r) => <option key={r.key} value={r.key}>{r.Name}</option>)}
          </select>
        </div>
        {field('miles', '0.1')}{field('days', '1')}{field('pass', '1')}
      </div>
      <Facts rows={[
        miles > 0 && [t('frame.transit.cm.drive'), usd(Math.round(miles * 2 * days * WEEKS_A_MONTH * PER_MILE))],
        pass > 0 && [t('frame.transit.cm.transit'), usd(Math.round(pass))],
        [t('frame.transit.cm.bike'), usd(0), 'good'],
        minutes > 0 && [t('frame.transit.cm.time'), t('frame.transit.cm.minutes', { n: minutes * 2 })],
        minutes > 0 && days > 0 && [t('frame.transit.cm.hours'), t('frame.transit.cm.hoursN', { n: Math.round((minutes * 2 * days * WEEKS_A_MONTH) / 60) })],
      ]} />
      <p class="fr-hint">{t('frame.transit.cm.how', { rate: PER_MILE.toFixed(2) })}</p>
    </section>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  views: {
    commute: {
      at: 2,
      tab: () => ({ id: 'commute', table: 'SavedRoutes', query: 'spec.transit.routes', fields: [], title: () => '', noTable: true, noImport: true, addable: false, always: true,
        view: (_rows, all) => <Commute all={all} />, count: () => null }),
    },
  },
  tools: {
    reduced: { Sheet: Reduced, icon: 'cash', uses: [] },
  },
};
