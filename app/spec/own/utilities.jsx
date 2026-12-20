// Home > Utilities' own code (expert pass, December 19): a speed test log (M-Lab's test, the result
// saved next to the plan you pay for), a Green Button import (your utility's usage file, read on this
// device into monthly readings), cheaper internet (the FCC map of providers at your address, Lifeline,
// and what each plan costs per Mbps), and help paying a bill (LIHEAP, weatherization, your state's pages).
// December 19 (late): Check my water, the community water systems serving one of your places and their
// EPA violations in the last ten years (relay/src/open-data.js, /api/svc/water).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library, useQuery } from '../../library.js';
import { addRecord, editRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { ISSUERS } from '../../us-places.js';
import { linksFor } from '../form-rules.js';
import { Facts, Links, Nothing, Steps, help, source, usd } from '../Tools.jsx';
import { greenButton } from '../tool-math.js';
import { openAsk, useOpen } from '../open-data.js';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

const planName = (/** @type {any} */ s) => s.PlanName || s.ITServiceIDName || t('frame.utilities.plan');

/** @param {ToolProps} p */
function Speed({ all }) {
  useWords('utilities');
  const plans = (all.internet ?? []).filter((s) => s.Status !== 'Cancelled');
  const [pick, setPick] = useState(plans[0]?.key ?? '');
  const [mbps, setMbps] = useState('');
  if (!plans.length) return <Nothing text={t('frame.utilities.speedFirst')} />;
  const s = plans.find((x) => x.key === pick) ?? plans[0];
  const paid = Number(s.SpeedPaidMbps) || 0;
  const got = Number(s.SpeedMeasuredMbps) || 0;
  // Under 80% of the speed paid for.
  const slow = Boolean(paid && got) && got * 10 < paid * 8;
  const save = async () => {
    const n = Number(mbps);
    if (!(n > 0)) return;
    await library.change(editRecord('ServiceSubscriptions', s.key, { SpeedMeasuredMbps: n }).changes);
    setMbps('');
    say(t('frame.utilities.speedSaved'));
  };
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-ut-plan">{t('frame.utilities.which')}</label>
        <select id="fr-ut-plan" class="fr-input" value={s.key} onChange={(e) => setPick(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          {plans.map((x) => <option key={x.key} value={x.key}>{planName(x)}</option>)}
        </select>
      </div>
      <Facts rows={[
        paid ? [t('frame.utilities.paidFor'), t('frame.utilities.mbps', { n: paid })] : null,
        got ? [t('frame.utilities.lastTest'), t('frame.utilities.mbps', { n: got }), slow ? 'bad' : 'good'] : null,
      ]} />
      {slow && <p class="fr-toolwarn" role="status">{t('frame.utilities.slow', { pct: Math.round((got / paid) * 100) })}</p>}
      <Steps id="utilities.speed" items={['wired', 'close', 'times', 'open'].map((id) => ({ id, text: t(`frame.utilities.sp.${id}`) }))} />
      <Links items={[{ ...source('mlab'), note: t('frame.utilities.mlabNote') }]} />
      <div class="fr-formfield">
        <label class="fr-label" for="fr-ut-mbps">{t('frame.utilities.result')}</label>
        <input id="fr-ut-mbps" class="fr-input fr-input--short" inputMode="decimal" value={mbps} onInput={(e) => setMbps(/** @type {HTMLInputElement} */ (e.currentTarget).value.replace(/[^\d.]/g, ''))} />
      </div>
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" disabled={!(Number(mbps) > 0)} onClick={save}><Icon name="save" />{t('frame.utilities.saveSpeed')}</button></p>
    </>
  );
}

/** @param {ToolProps} p */
function GreenButtonImport({ all }) {
  useWords('utilities');
  const accounts = (all.utilities ?? []).filter((a) => a.UtilityType === 'Electric' || !a.UtilityType);
  const [pick, setPick] = useState(accounts[0]?.key ?? '');
  const [read, setRead] = useState(/** @type {ReturnType<typeof greenButton> | null} */ (null));
  const [err, setErr] = useState('');
  if (!accounts.length) return <Nothing text={t('frame.utilities.gbFirst')} />;
  const account = accounts.find((a) => a.key === pick) ?? accounts[0];
  const open = async (/** @type {Event} */ e) => {
    const file = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0];
    setErr(''); setRead(null);
    if (!file) return;
    if (file.size > 50_000_000) { setErr(t('frame.utilities.gbBig')); return; }
    const r = greenButton(await file.text());
    if (!r.months.length) setErr(r.unit && r.unit !== '72' ? t('frame.utilities.gbNotElectric') : t('frame.utilities.gbNone'));
    else setRead(r);
  };
  const save = async () => {
    if (!read) return;
    const now = Date.now();
    // One reading per account and month, so importing the same file twice changes nothing.
    const changes = read.months.flatMap((m) => {
      const [y, mo] = m.month.split('-').map(Number);
      const last = new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
      return addRecord('MeterReadings', { UtilityAccountID: account.key, ReadingDate: last, Reading: m.kWh, Unit: 'kWh' }, now, `gb:${account.key}:${m.month}`).changes;
    });
    await library.change(changes);
    setRead(null);
    say(t('frame.utilities.gbSaved', { n: read.months.length }));
  };
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-ut-acct">{t('frame.utilities.account')}</label>
        <select id="fr-ut-acct" class="fr-input" value={account.key} onChange={(e) => setPick(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          {accounts.map((a) => <option key={a.key} value={a.key}>{a.ProviderOrganizationIDName || t(`frame.utilities.o.UtilityType.${a.UtilityType || 'Electric'}`)}</option>)}
        </select>
      </div>
      <div class="fr-toolfile">
        <label class="fr-label" for="fr-ut-gb">{t('frame.utilities.gbPick')}</label>
        <input id="fr-ut-gb" type="file" accept=".xml,application/xml,text/xml" onChange={open} />
        <p class="fr-hint">{t('frame.utilities.gbHow')}</p>
      </div>
      {err && <p class="fr-toolwarn" role="status">{err}</p>}
      {read && (
        <>
          <Facts heading={t('frame.utilities.gbFound', { n: read.readings })} rows={read.months.map((m) => [m.month, t('frame.utilities.kwh', { n: m.kWh })])} />
          <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={save}><Icon name="upload" />{t('frame.utilities.gbSave')}</button></p>
        </>
      )}
    </>
  );
}

/** @param {ToolProps} p */
function Isp({ all }) {
  useWords('utilities');
  const plans = (all.internet ?? []).filter((s) => s.Status !== 'Cancelled');
  const monthly = (/** @type {any} */ s) => (Number(s.Cost) || 0) / (s.BillingFrequency === 'Annually' ? 12 : 1);
  return (
    <>
      {plans.length > 0 && <Facts heading={t('frame.utilities.yourPlans')} rows={plans.map((s) => {
        const m = monthly(s);
        const speed = Number(s.SpeedMeasuredMbps) || Number(s.SpeedPaidMbps) || 0;
        return [planName(s), [m ? t('frame.utilities.perMonth', { cost: usd(m) }) : '', speed && m ? t('frame.utilities.perMbps', { cost: usd(Math.round((m / speed) * 100) / 100) }) : ''].filter(Boolean).join(' · ')];
      })} />}
      <Steps id="utilities.isp" items={['map', 'low', 'lifeline', 'call', 'renew'].map((id) => ({ id, text: t(`frame.utilities.is.${id}`) }))} />
      <Links items={[source('broadband_map'), help('lifeline'), help('ftc_negative_option')]} />
    </>
  );
}

function BillHelp() {
  useWords('utilities');
  const [st, setSt] = useState('');
  const states = ISSUERS.filter((p) => p.key.startsWith('state:'));
  const local = st ? linksFor('home', [{ col: 'State', list: 'states' }], { State: st }) : [];
  return (
    <>
      <Steps id="utilities.billhelp" items={['call', 'plan', 'medical', 'liheap', 'weather', 'never'].map((id) => ({ id, text: t(`frame.utilities.bh.${id}`) }))} />
      <Links items={[help('liheap'), help('weatherization'), help('utility_help'), help('lifeline')]} />
      <div class="fr-formfield">
        <label class="fr-label" for="fr-ut-st">{t('frame.utilities.state')}</label>
        <select id="fr-ut-st" class="fr-input" value={st} onChange={(e) => setSt(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          <option value="">{t('frame.utilities.pickState')}</option>
          {states.map((p) => <option key={p.key} value={p.key.slice(-2).toUpperCase()}>{p.name}</option>)}
        </select>
      </div>
      {local.length > 0 && <Links items={local.map((l) => ({ href: l.href, text: t(l.word, l.vars) }))} />}
    </>
  );
}

// What rooftop solar could make at one of your places in a year (PVWatts), and what that's worth at your rate.
function Solar() {
  useWords('utilities');
  const places = /** @type {{ key: string, name: string, lat: number, lon: number }[]} */ (useQuery('places.list').result.value ?? []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  const [v, setV] = useState({ place: '', kw: '6', rate: '' });
  const [asked, setAsked] = useState(/** @type {string | null} */ (null));
  const got = useOpen(asked);
  if (!places.length) return <Nothing text={t('frame.utilities.sl.first')} />;
  const place = places.find((p) => p.key === v.place) ?? places[0];
  const set = (/** @type {'place' | 'kw' | 'rate'} */ k) => (/** @type {Event} */ e) => setV({ ...v, [k]: /** @type {HTMLInputElement} */ (e.currentTarget).value });
  const est = got?.state === 'ok' ? /** @type {{ annual: number, monthly: number[] }} */ (got.body) : null;
  const rate = Number(v.rate) || 0;
  return (
    <>
      <form class="fr-toolform" onSubmit={(e) => { e.preventDefault(); setAsked(`/api/svc/solar?lat=${place.lat.toFixed(2)}&lon=${place.lon.toFixed(2)}&kw=${Number(v.kw) || 6}`); }}>
        <div class="fr-toolgrid">
          <div class="fr-formfield">
            <label class="fr-label" for="fr-sl-place">{t('frame.utilities.sl.place')}</label>
            <select id="fr-sl-place" class="fr-input" value={place.key} onChange={set('place')}>{places.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</select>
          </div>
          <div class="fr-formfield">
            <label class="fr-label" for="fr-sl-kw">{t('frame.utilities.sl.kw')}</label>
            <input id="fr-sl-kw" class="fr-input fr-input--short" type="number" min="0.5" max="50" step="0.5" inputMode="decimal" value={v.kw} onInput={set('kw')} />
          </div>
          <div class="fr-formfield">
            <label class="fr-label" for="fr-sl-rate">{t('frame.utilities.sl.rate')}</label>
            <input id="fr-sl-rate" class="fr-input fr-input--short" type="number" min="0" max="2" step="0.01" inputMode="decimal" value={v.rate} onInput={set('rate')} />
          </div>
        </div>
        <p><button type="submit" class="fr-btn fr-btn--primary"><Icon name="zap" />{t('frame.utilities.sl.go')}</button></p>
      </form>
      <p class="fr-hint" role="status">{got?.state === 'loading' ? t('frame.utilities.sl.looking') : got?.state === 'not_set_up' ? t('frame.utilities.sl.noKey') : got?.state === 'failed' ? t('frame.utilities.sl.failed') : ''}</p>
      {est && (
        <Facts heading={t('frame.utilities.sl.h', { place: place.name })} rows={[
          [t('frame.utilities.sl.year'), t('frame.utilities.sl.kwh', { n: est.annual.toLocaleString() })],
          [t('frame.utilities.sl.best'), t('frame.utilities.sl.kwh', { n: Math.max(...est.monthly).toLocaleString() })],
          [t('frame.utilities.sl.worst'), t('frame.utilities.sl.kwh', { n: Math.min(...est.monthly).toLocaleString() })],
          rate > 0 && [t('frame.utilities.sl.worth'), usd(Math.round(est.annual * rate)), 'good'],
        ]} />
      )}
      <p class="fr-hint">{t('frame.utilities.sl.how')}</p>
      <p class="fr-hint">{t('frame.utilities.sl.credit')}</p>
    </>
  );
}

/** @typedef {{ id: string, name: string, people: number | null, source: string | null, violations: number, healthBased: number, open: number, last: string | null, lastHealth: string | null }} WaterSystem */

// The water systems serving one of your places (its town and state, from commons' places data) and their
// EPA violations in the last ten years. Only the town and state are sent.
function WaterCheck() {
  useWords('utilities');
  const places = /** @type {{ key: string, name: string, ref: string | null }[]} */ (useQuery('places.list').result.value ?? []).filter((p) => p.ref);
  const [pick, setPick] = useState('');
  const [where, setWhere] = useState(/** @type {{ town: string, state: string } | 'none' | 'failed' | null} */ (null));
  const [asked, setAsked] = useState(/** @type {string | null} */ (null));
  const got = useOpen(asked);
  if (!places.length) return <Nothing text={t('frame.utilities.wc.first')} />;
  const place = places.find((p) => p.key === pick) ?? places[0];
  const check = async (/** @type {Event} */ e) => {
    e.preventDefault();
    setWhere(null); setAsked(null);
    const a = await openAsk(`/api/svc/places/about?ref=${encodeURIComponent(/** @type {string} */ (place.ref))}`);
    if (a.state !== 'ok') { setWhere('failed'); return; }
    const town = a.body?.town; const state = a.body?.state?.code;
    if (!town || !state || a.body?.country !== 'US') { setWhere('none'); return; }
    setWhere({ town, state });
    setAsked(`/api/svc/water?city=${encodeURIComponent(town)}&state=${encodeURIComponent(state)}`);
  };
  const systems = got?.state === 'ok' ? /** @type {WaterSystem[]} */ (got.body.systems ?? []) : null;
  const since = got?.state === 'ok' ? String(got.body.since ?? '') : '';
  const status = where === 'failed' || got?.state === 'failed' ? t('frame.utilities.wc.failed') : where === 'none' ? t('frame.utilities.wc.noTown')
    : got?.state === 'loading' || (where && !got) ? t('frame.utilities.wc.looking') : systems && !systems.length && where && typeof where === 'object' ? t('frame.utilities.wc.noneFound', where) : '';
  return (
    <>
      <form class="fr-toolform" onSubmit={check}>
        <div class="fr-toolgrid">
          <div class="fr-formfield">
            <label class="fr-label" for="fr-wc-place">{t('frame.utilities.wc.place')}</label>
            <select id="fr-wc-place" class="fr-input" value={place.key} onChange={(e) => setPick(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>{places.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</select>
          </div>
        </div>
        <p><button type="submit" class="fr-btn fr-btn--primary"><Icon name="droplet" />{t('frame.utilities.wc.go')}</button></p>
      </form>
      <p class="fr-hint" role="status">{status}</p>
      {systems && systems.length > 0 && where && typeof where === 'object' && (
        <>
          <p class="fr-hint">{t('frame.utilities.wc.serving', where)}</p>
          {systems.map((x) => (
            <Facts key={x.id} heading={x.name} rows={[
              x.people != null && [t('frame.utilities.wc.people'), x.people.toLocaleString()],
              !!x.source && [t('frame.utilities.wc.source'), t(`frame.utilities.wc.src.${x.source}`)],
              [t('frame.utilities.wc.health', { since }), x.healthBased ? t('frame.utilities.wc.nLast', { n: x.healthBased, last: x.lastHealth ?? '' }) : t('frame.utilities.wc.zero'), x.healthBased ? 'bad' : 'good'],
              [t('frame.utilities.wc.other', { since }), String(x.violations - x.healthBased)],
              x.open > 0 && [t('frame.utilities.wc.open'), String(x.open), 'bad'],
              [t('frame.utilities.wc.id'), x.id],
            ]} />
          ))}
          <p class="fr-hint">{t('frame.utilities.wc.what')}</p>
        </>
      )}
      <Steps id="utilities.water" items={['ccr', 'ask', 'well', 'lead'].map((id) => ({ id, text: t(`frame.utilities.wc.s.${id}`) }))} />
      <p class="fr-hint">{t('frame.utilities.wc.how')}</p>
    </>
  );
}

/**
 * The electric utilities that serve a home's town or ZIP code, with their average home rate
 * (December 20): from commons' places data through Seymour's relay (utility rates by ZIP from the
 * National Laboratory of the Rockies, formerly NREL, out of EIA-861; CC BY 4.0). Only the place
 * goes, never the street address. q is the home picked in the form, or the first home with a place.
 * @param {string} q @param {AbortSignal} signal
 * @returns {Promise<import('../../RecordsScreen.jsx').LookupHit[]>}
 */
async function findPower(q, signal) {
  const homes = /** @type {{ key: string, PlaceKey: string | null, MoveOutDate: string | null }[]} */ (await library.query('spec.homes.homes', {}));
  const home = homes.find((h) => h.key === q && h.PlaceKey) ?? homes.find((h) => h.PlaceKey && !h.MoveOutDate) ?? homes.find((h) => h.PlaceKey);
  if (!home?.PlaceKey) throw new Error('No home with a place');
  const a = await openAsk(`/api/svc/places/about?ref=${encodeURIComponent(home.PlaceKey)}`, signal);
  if (a.state !== 'ok') { if (signal.aborted) return []; throw new Error("The places data didn't answer"); }
  const list = /** @type {{ name: string, ownership: string | null, residentialRate: number | null, rateYear: number | null }[]} */ (Array.isArray(a.body?.electricUtilities) ? a.body.electricUtilities : []);
  return list.filter((u) => typeof u.name === 'string' && u.name).map((u) => ({
    id: u.name, name: u.name,
    detail: [u.ownership, u.residentialRate ? t('frame.utilities.power.rate', { cents: (u.residentialRate * 100).toFixed(1), year: u.rateYear ? String(u.rateYear) : '' }) : null].filter(Boolean).join(' · '),
    values: { ProviderOrganizationID: u.name },
  }));
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tabs: {
    // An electric account's company, from the utilities that serve your home's area.
    utilities: {
      tab: { lookup: { after: 'ProviderOrganizationID', when: (v) => v.UtilityType === 'Electric', query: (v) => String(v.HomeID || 'home'), find: findPower, words: 'frame.utilities.power.find', credit: 'frame.utilities.power.credit' } },
    },
  },
  tools: {
    speed: { Sheet: Speed, icon: 'gauge', uses: ['mlab'] },
    solar: { Sheet: Solar, icon: 'zap', uses: [] },
    'water-check': { Sheet: WaterCheck, icon: 'droplet', uses: ['sdwis'] },
    'green-button': { Sheet: GreenButtonImport, icon: 'upload', uses: ['green_button'] },
    isp: { Sheet: Isp, icon: 'wifi', uses: ['broadband_map', 'lifeline'] },
    'bill-help': { Sheet: BillHelp, icon: 'cash', uses: ['liheap', 'weatherization', 'utility_help'] },
  },
};
