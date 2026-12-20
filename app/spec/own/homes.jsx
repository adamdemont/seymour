// Home > Homes' own code (expert pass, December 19): getting a deposit back (a move-out checklist and
// a letter when it's late), an address history for federal forms, a room-by-room photo checklist
// for move-in and move-out, and a dated repair request to the landlord. December 19 (late): Look up this
// address: the flood zone on FEMA's flood map at one of your places (/api/svc/flood) and HUD's fair market
// rent for its ZIP code (/api/svc/rent).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { useQuery } from '../../library.js';
import { Icon } from '../../Icon.jsx';
import { homePrices, openAsk, placeFacts, useOpen } from '../open-data.js';
import { Facts, Letter, Links, Nothing, Steps, help, longDate, today, usd } from '../Tools.jsx';
import { addressHistory } from '../tool-math.js';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

const month = (/** @type {unknown} */ s) => (s ? new Date(`${String(s).slice(0, 7)}-15T12:00:00`).toLocaleDateString([], { month: 'short', year: 'numeric' }) : '');

/** @param {ToolProps} p */
function Deposit({ all }) {
  useWords('homes');
  const leases = [...(all.lease ?? [])].sort((a, b) => String(b.StartDate).localeCompare(String(a.StartDate)));
  const lease = leases[0];
  const [out, setOut] = useState('');
  const [days, setDays] = useState('');
  const [to, setTo] = useState('');
  const [address, setAddress] = useState('');
  if (!lease) return <Nothing text={t('frame.homes.dep.first')} />;
  let due = '';
  if (out && Number(days) > 0) { const d = new Date(`${out}T12:00:00`); d.setDate(d.getDate() + Number(days)); due = d.toISOString().slice(0, 10); }
  const late = due && today() > due;
  const text = [
    today(), '',
    t('frame.homes.dep.dear', { to: to || t('frame.homes.dep.landlord') }), '',
    t('frame.homes.dep.body', { out: out ? longDate(out) : '___', amount: lease.SecurityDeposit ? usd(Number(lease.SecurityDeposit)) : '___', days: days || '___' }),
    '', t('frame.homes.dep.send', { address: address || '___' }), '',
    t('frame.homes.dep.end'),
  ].join('\n');
  return (
    <>
      <Facts rows={[lease.SecurityDeposit ? [t('frame.homes.dep.amount'), usd(Number(lease.SecurityDeposit))] : null, due ? [t('frame.homes.dep.due'), longDate(due), late ? 'bad' : 'good'] : null]} />
      <div class="fr-toolgrid">
        <div class="fr-formfield">
          <label class="fr-label" for="fr-dep-out">{t('frame.homes.dep.out')}</label>
          <input id="fr-dep-out" class="fr-input" type="date" value={out} onInput={(e) => setOut(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </div>
        <div class="fr-formfield">
          <label class="fr-label" for="fr-dep-days">{t('frame.homes.dep.days')}</label>
          <input id="fr-dep-days" class="fr-input" inputMode="numeric" value={days} onInput={(e) => setDays(/** @type {HTMLInputElement} */ (e.currentTarget).value.replace(/\D/g, '').slice(0, 3))} />
        </div>
      </div>
      <p class="fr-hint">{t('frame.homes.dep.law')}</p>
      <Steps id={`homes.deposit.${lease.key}`} heading={t('frame.homes.dep.before')} items={['clean', 'fix', 'photos', 'keys', 'address', 'walk'].map((id) => ({ id, text: t(`frame.homes.dep.s.${id}`) }))} />
      {late && <p class="fr-toolwarn" role="status">{t('frame.homes.dep.late')}</p>}
      <div class="fr-toolgrid">
        <div class="fr-formfield">
          <label class="fr-label" for="fr-dep-to">{t('frame.homes.dep.to')}</label>
          <input id="fr-dep-to" class="fr-input" value={to} onInput={(e) => setTo(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </div>
        <div class="fr-formfield">
          <label class="fr-label" for="fr-dep-addr">{t('frame.homes.dep.newAddress')}</label>
          <input id="fr-dep-addr" class="fr-input" autoComplete="street-address" value={address} onInput={(e) => setAddress(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </div>
      </div>
      <Letter name="deposit-letter" label={t('frame.homes.dep.letter')} text={text} />
      <Links items={[help('tenant_rights_hud'), help('lsc_find')]} />
    </>
  );
}

/** @param {ToolProps} p */
function AddressHistory({ all }) {
  useWords('homes');
  const { list, gaps } = addressHistory(all.homes ?? [], today().slice(0, 7));
  if (!list.length) return <Nothing text={t('frame.homes.ah.first')} />;
  const text = list.map((h) => `${month(h.MoveInDate)} – ${h.MoveOutDate ? month(h.MoveOutDate) : t('frame.homes.ah.now')}: ${h.PlaceName ?? h.Name}`).join('\n');
  return (
    <>
      {gaps.length > 0 && <p class="fr-toolwarn" role="status">{t('frame.homes.ah.gaps', { list: gaps.map((g) => `${month(g.from)} – ${month(g.to)}`).join('; ') })}</p>}
      <Letter name="address-history" label={t('frame.homes.ah.label')} text={text} />
      <p class="fr-hint">{t('frame.homes.ah.how')}</p>
    </>
  );
}

/** @param {ToolProps} p */
function ClaimPhotos({ all }) {
  useWords('homes');
  const rooms = all.rooms ?? [];
  const [when, setWhen] = useState('in');
  const list = rooms.length ? rooms.map((r) => ({ id: `${r.key}`, text: t('frame.homes.ph.room', { room: r.Name }) })) : ['kitchen', 'bath', 'living', 'bed'].map((id) => ({ id, text: t(`frame.homes.ph.default.${id}`) }));
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-ph-when">{t('frame.homes.ph.when')}</label>
        <select id="fr-ph-when" class="fr-input" value={when} onChange={(e) => setWhen(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          <option value="in">{t('frame.homes.ph.in')}</option>
          <option value="out">{t('frame.homes.ph.out')}</option>
        </select>
      </div>
      <p class="fr-hint">{t('frame.homes.ph.how')}</p>
      <Steps id={`homes.photos.${when}`} items={[...list, { id: 'meters', text: t('frame.homes.ph.meters') }, { id: 'keep', text: t('frame.homes.ph.keep') }]} />
    </>
  );
}

/** @param {ToolProps} p */
function RepairRequest({ all }) {
  useWords('homes');
  const homes = (all.homes ?? []).filter((h) => !h.MoveOutDate);
  const home = homes[0];
  const [what, setWhat] = useState('');
  const [since, setSince] = useState('');
  const text = [
    today(), '',
    t('frame.homes.rr.dear', { to: home?.LandlordPersonIDName ?? t('frame.homes.dep.landlord') }), '',
    t('frame.homes.rr.body', { address: home?.PlaceName ?? home?.Name ?? '___', what: what || '___', since: since ? longDate(since) : '___' }), '',
    t('frame.homes.rr.ask'), '',
    t('frame.homes.rr.end'),
  ].join('\n');
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-rr-what">{t('frame.homes.rr.what')}</label>
        <textarea id="fr-rr-what" class="fr-input" rows={3} value={what} onInput={(e) => setWhat(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)} />
      </div>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-rr-since">{t('frame.homes.rr.since')}</label>
        <input id="fr-rr-since" class="fr-input" type="date" max={today()} value={since} onInput={(e) => setSince(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </div>
      <Letter name="repair-request" label={t('frame.homes.rr.label')} text={text} />
      <p class="fr-hint">{t('frame.homes.rr.how')}</p>
      <Links items={[help('tenant_rights_hud'), help('hud_fair_housing'), help('lsc_find')]} />
    </>
  );
}

/** A percent change with its sign. @param {number} n */
const signed = (n) => `${n > 0 ? '+' : ''}${n.toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;

// The flood zone on FEMA's flood map at one of your places, in FEMA's words. Only a rounded point is sent
// (about 100 yards), never the address.
function AddressFacts() {
  useWords('homes');
  const places = /** @type {{ key: string, name: string, lat: number, lon: number, ref: string | null }[]} */ (useQuery('places.list').result.value ?? []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  const [pick, setPick] = useState('');
  const [asked, setAsked] = useState(/** @type {string | null} */ (null));
  const [rent, setRent] = useState(/** @type {{ state: 'key' | 'failed' | 'none' } | { state: 'ok', zip: string, r: any } | null} */ (null));
  const [prices, setPrices] = useState(/** @type {{ zip: string, p: { year: number, y1: number | null, y5: number | null, y10: number | null } } | null} */ (null));
  const got = useOpen(asked);
  if (!places.length) return <Nothing text={t('frame.homes.fx.first')} />;
  const place = places.find((p) => p.key === pick) ?? places[0];
  const f = got?.state === 'ok' ? /** @type {{ zone: string | null, subtype: string | null, highRisk: boolean, baseFloodFeet: number | null } | null} */ (got.body.flood) : undefined;
  return (
    <>
      <form class="fr-toolform" onSubmit={async (e) => {
        e.preventDefault();
        setAsked(`/api/svc/flood?lat=${place.lat.toFixed(3)}&lon=${place.lon.toFixed(3)}`);
        setRent(null); setPrices(null);
        const f = place.ref ? await placeFacts(place.ref) : null;
        if (!f?.zip) { setRent({ state: 'none' }); return; }
        const zip = f.zip;
        const [r, h] = await Promise.all([openAsk(`/api/svc/rent?zip=${zip}`), homePrices(zip)]);
        if (h && h !== 'failed') setPrices({ zip, p: h });
        setRent(r.state === 'ok' ? (r.body.rent ? { state: 'ok', zip: f.zip, r: r.body.rent } : { state: 'none' }) : { state: r.state === 'not_set_up' ? 'key' : 'failed' });
      }}>
        <div class="fr-toolgrid">
          <div class="fr-formfield">
            <label class="fr-label" for="fr-fx-place">{t('frame.homes.fx.place')}</label>
            <select id="fr-fx-place" class="fr-input" value={place.key} onChange={(e) => { setPick(/** @type {HTMLSelectElement} */ (e.currentTarget).value); setAsked(null); }}>{places.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</select>
          </div>
        </div>
        <p><button type="submit" class="fr-btn fr-btn--primary"><Icon name="droplet" />{t('frame.homes.fx.go')}</button></p>
      </form>
      <p class="fr-hint" role="status">{got?.state === 'loading' ? t('frame.homes.fx.looking') : got?.state === 'failed' ? t('frame.homes.fx.failed') : f === null ? t('frame.homes.fx.none') : ''}</p>
      {f && (
        <Facts heading={t('frame.homes.fx.h', { place: place.name })} rows={[
          [t('frame.homes.fx.zone'), f.zone ?? '?', f.highRisk ? 'bad' : 'good'],
          !!f.subtype && [t('frame.homes.fx.means'), String(f.subtype).charAt(0) + String(f.subtype).slice(1).toLowerCase()],
          [t('frame.homes.fx.risk'), f.highRisk ? t('frame.homes.fx.high') : t('frame.homes.fx.notHigh')],
          f.baseFloodFeet != null && [t('frame.homes.fx.bfe'), t('frame.homes.fx.feet', { n: f.baseFloodFeet })],
        ]} />
      )}
      {f && <p class="fr-hint">{f.highRisk ? t('frame.homes.fx.ifHigh') : t('frame.homes.fx.ifNot')}</p>}
      {rent?.state === 'ok' && (
        <Facts heading={t('frame.homes.fx.rentH', { area: rent.r.area ?? rent.zip, year: rent.r.year ?? '' })} rows={[
          rent.r.studio != null && [t('frame.homes.fx.b0'), usd(rent.r.studio)],
          rent.r.one != null && [t('frame.homes.fx.b1'), usd(rent.r.one)],
          rent.r.two != null && [t('frame.homes.fx.b2'), usd(rent.r.two)],
          rent.r.three != null && [t('frame.homes.fx.b3'), usd(rent.r.three)],
          rent.r.four != null && [t('frame.homes.fx.b4'), usd(rent.r.four)],
        ]} />
      )}
      {rent?.state === 'ok' && <p class="fr-hint">{rent.r.byZip ? t('frame.homes.fx.rentZip', { zip: rent.zip }) : t('frame.homes.fx.rentArea')}</p>}
      {rent && rent.state !== 'ok' && <p class="fr-hint">{t(`frame.homes.fx.rent.${rent.state}`)}</p>}
      {prices && (
        <Facts heading={t('frame.homes.fx.hpiH', { zip: prices.zip })} rows={[
          prices.p.y1 != null && [t('frame.homes.fx.hpi1', { year: String(prices.p.year) }), signed(prices.p.y1)],
          prices.p.y5 != null && [t('frame.homes.fx.hpi5'), signed(prices.p.y5)],
          prices.p.y10 != null && [t('frame.homes.fx.hpi10'), signed(prices.p.y10)],
        ]} />
      )}
      {prices && <p class="fr-hint">{t('frame.homes.fx.hpiHow')}</p>}
      <p class="fr-hint">{t('frame.homes.fx.how')}</p>
      <Links items={[{ href: 'https://msc.fema.gov/portal/search', text: t('frame.homes.fx.msc'), note: t('frame.homes.fx.mscNote') }]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    deposit: { Sheet: Deposit, icon: 'cash', uses: [] },
    'address-history': { Sheet: AddressHistory, icon: 'history', uses: [] },
    'claim-photos': { Sheet: ClaimPhotos, icon: 'image', uses: [] },
    'repair-request': { Sheet: RepairRequest, icon: 'wrench', uses: [] },
    facts: { Sheet: AddressFacts, icon: 'droplet', uses: ['fema_nfhl'] },
  },
};
