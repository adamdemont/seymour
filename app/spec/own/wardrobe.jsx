// Home > Wardrobe's own code (expert pass, December 19): a give-away list of clothes not worn in a
// year (and ones never marked worn), with where to give, sell or recycle them. December 19 (late): Pack for
// a trip, clothes from your closet for the trip's days and season, added to the trip's packing list.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { library, useQuery } from '../../library.js';
import { addRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { packFor } from '../tool-math.js';
import { Facts, Links, Nothing, Steps, help, today } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function GiveAway({ all }) {
  useWords('wardrobe');
  const clothes = all.closet ?? [];
  if (!clothes.length) return <Nothing text={t('frame.wardrobe.gaFirst')} />;
  const d = new Date(`${today()}T12:00:00`);
  d.setFullYear(d.getFullYear() - 1);
  const yearAgo = d.toISOString().slice(0, 10);
  const old = clothes.filter((c) => yearAgo.localeCompare(String(c.LastWornDate ?? '9')) === 1);
  const never = clothes.filter((c) => !c.LastWornDate);
  const name = (/** @type {any} */ c) => [c.Name, c.Size && t('frame.wardrobe.size', { size: c.Size })].filter(Boolean).join(', ');
  return (
    <>
      {old.length > 0
        ? <Facts heading={t('frame.wardrobe.notWorn')} rows={old.map((c) => [name(c), String(c.LastWornDate)])} />
        : <p class="fr-hint">{t('frame.wardrobe.allWorn')}</p>}
      {never.length > 0 && <p class="fr-hint">{t('frame.wardrobe.never', { n: never.length })}</p>}
      <Steps id="wardrobe.giveaway" items={['try', 'fix', 'give', 'donate', 'recycle'].map((id) => ({ id, text: t(`frame.wardrobe.ga.${id}`) }))} />
      <Links items={[help('buy_nothing'), help('textile_recycling')]} />
    </>
  );
}

/** @param {ToolProps} p */
function Pack({ all }) {
  useWords('wardrobe');
  const trips = /** @type {{ key: string, name: string, start: string | null, end: string | null, status: string }[]} */ (useQuery('travel.tripNames').result.value ?? [])
    .filter((x) => x.start && x.status !== 'Completed' && x.status !== 'Cancelled' && String(x.end ?? x.start) >= today());
  const packing = /** @type {{ TripID: string, Name: string }[]} */ (useQuery('travel.packing').result.value ?? []);
  const [pick, setPick] = useState('');
  if (!trips.length) return <Nothing text={t('frame.wardrobe.pk.first')} />;
  const trip = trips.find((x) => x.key === pick) ?? trips[0];
  const plan = packFor(all.closet ?? [], /** @type {string} */ (trip.start), trip.end);
  const have = new Set(packing.filter((x) => x.TripID === trip.key).map((x) => String(x.Name).toLowerCase()));
  const lines = plan.lines.map((l) => ({ ...l, name: l.items.length ? l.items.map((c) => c.Name).join(', ') : t(`frame.wardrobe.pk.t.${l.type}`) }));
  const missing = lines.filter((l) => !have.has(l.name.toLowerCase()));
  const add = async () => {
    const now = Date.now();
    await library.change(missing.flatMap((l) => addRecord('PackingItems', { TripID: trip.key, Name: l.name, Category: 'Clothing', Quantity: l.count }, now).changes));
    say(t('frame.wardrobe.pk.added', { n: missing.length, trip: trip.name }));
  };
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-pk-trip">{t('frame.wardrobe.pk.trip')}</label>
        <select id="fr-pk-trip" class="fr-input" value={trip.key} onChange={(e) => setPick(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>{trips.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select>
      </div>
      <p class="fr-hint">{t('frame.wardrobe.pk.for', { days: plan.days, season: t(`frame.wardrobe.o.Seasons.${plan.season}`) })}</p>
      <Facts heading={t('frame.wardrobe.pk.h')} rows={lines.map((l) => [t('frame.wardrobe.pk.line', { n: l.count, type: t(`frame.wardrobe.pk.t.${l.type}`) }), l.items.length ? l.items.map((c) => c.Name).join(', ') : t('frame.wardrobe.pk.none')])} />
      <p class="fr-hint">{t('frame.wardrobe.pk.how')}</p>
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" disabled={!missing.length} onClick={add}><Icon name="luggage" />{missing.length ? t('frame.wardrobe.pk.add', { n: missing.length }) : t('frame.wardrobe.pk.all')}</button></p>
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    'give-away': { Sheet: GiveAway, icon: 'gift', uses: [] },
    pack: { Sheet: Pack, icon: 'luggage', uses: [] },
  },
};
