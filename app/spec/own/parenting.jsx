// Family > Parenting's own code (expert pass, December 19): a one-tap newborn log (feeds, sleep,
// diapers) kept on this device with totals for the pediatrician, and a car seat check.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { createdKey } from '../../record-save.js';
import { download } from '../../reading.js';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Links, Steps, help } from '../Tools.jsx';
import { dayTotals } from '../tool-math.js';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */
/** @typedef {import('../tool-math.js').Entry} Entry */

const KEY = 'seymour.parenting.newborn';
/** @returns {Entry[]} */
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };


// One tap a feed, bottle, diaper or nap, kept on this device.
function Newborn() {
  useWords('parenting');
  const [log, setLog] = useState(read);
  const [oz, setOz] = useState('');
  const now = Date.now();
  const sum = dayTotals(log, now);
  const lastFeed = [...log].reverse().find((e) => e.kind === 'feed' || e.kind === 'bottle');
  const add = (/** @type {Entry} */ e) => {
    const next = [...log, e].slice(-2000);
    setLog(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: kept while the sheet is open */ }
  };
  const ago = (/** @type {number} */ at) => {
    const m = Math.round((now - at) / 60_000);
    return m < 60 ? t('frame.parenting.nb.minAgo', { n: m }) : t('frame.parenting.nb.hAgo', { h: Math.floor(m / 60), m: m % 60 });
  };
  const csv = () => download('newborn-log.csv', ['Time,What,Ounces', ...log.map((e) => `${new Date(e.at).toISOString()},${e.kind},${e.oz ?? ''}`)].join('\n'), 'text/csv');
  return (
    <>
      <div class="fr-toolbtns">
        <button type="button" class="fr-btn" onClick={() => add({ at: Date.now(), kind: 'feed' })}>{t('frame.parenting.nb.feed')}</button>
        <span class="fr-toolbtns__group">
          <label class="sy-visually-hidden" for="fr-nb-oz">{t('frame.parenting.nb.oz')}</label>
          <input id="fr-nb-oz" class="fr-input fr-input--short" inputMode="decimal" placeholder={t('frame.parenting.nb.ozShort')} value={oz} onInput={(e) => setOz(/** @type {HTMLInputElement} */ (e.currentTarget).value.replace(/[^\d.]/g, ''))} />
          <button type="button" class="fr-btn" onClick={() => { add({ at: Date.now(), kind: 'bottle', oz: Number(oz) || 0 }); setOz(''); }}>{t('frame.parenting.nb.bottle')}</button>
        </span>
        <button type="button" class="fr-btn" onClick={() => add({ at: Date.now(), kind: 'wet' })}>{t('frame.parenting.nb.wet')}</button>
        <button type="button" class="fr-btn" onClick={() => add({ at: Date.now(), kind: 'dirty' })}>{t('frame.parenting.nb.dirty')}</button>
        <button type="button" class="fr-btn" aria-pressed={sum.sleeping} onClick={() => add({ at: Date.now(), kind: sum.sleeping ? 'wake' : 'sleep' })}>{sum.sleeping ? t('frame.parenting.nb.woke') : t('frame.parenting.nb.asleep')}</button>
      </div>
      <Facts heading={t('frame.parenting.nb.day')} rows={[
        [t('frame.parenting.nb.feeds'), sum.feeds],
        sum.oz > 0 && [t('frame.parenting.nb.ozDay'), sum.oz],
        [t('frame.parenting.nb.wets'), sum.wet],
        [t('frame.parenting.nb.dirties'), sum.dirty],
        [t('frame.parenting.nb.sleep'), t('frame.parenting.nb.hours', { n: sum.hours })],
        lastFeed ? [t('frame.parenting.nb.lastFeed'), ago(lastFeed.at)] : null,
      ]} />
      <p class="fr-hint">{t('frame.parenting.nb.hint')}</p>
      {log.length > 0 && (
        <p class="fr-toolletter__actions">
          <button type="button" class="fr-btn" onClick={csv}><Icon name="download" />{t('frame.parenting.nb.csv')}</button>
          <button type="button" class="fr-btn" onClick={() => { const next = log.slice(0, -1); setLog(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* as above */ } }}><Icon name="undo" />{t('frame.parenting.nb.undo')}</button>
        </p>
      )}
    </>
  );
}

// The checks that keep a car seat safe, with NHTSA's page for recalls, registration and fitting help.
function CarSeat() {
  useWords('parenting');
  const page = help('nhtsa_car_seats');
  return (
    <>
      <Steps id="parenting.carSeat" items={[
        { id: 'register', text: t('frame.parenting.cs.register') },
        { id: 'recall', text: t('frame.parenting.cs.recall'), href: page.href, link: page.text },
        { id: 'expires', text: t('frame.parenting.cs.expires') },
        { id: 'fit', text: t('frame.parenting.cs.fit') },
        { id: 'rear', text: t('frame.parenting.cs.rear') },
        { id: 'check', text: t('frame.parenting.cs.check'), href: page.href, link: page.text },
        { id: 'crash', text: t('frame.parenting.cs.crash') },
      ]} />
      <Links items={[page]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tabs: {
    // A person here is the same People row a name typed elsewhere makes (a checkup's child, a care log's person).
    kids: { tab: { keyOf: (v) => (typeof v.Name === 'string' && v.Name.trim() ? createdKey('person', v.Name.trim()) : null) } },
  },
  tools: {
    newborn: { Sheet: Newborn, icon: 'clock', uses: [] },
    'car-seat': { Sheet: CarSeat, icon: 'car', uses: [] },
  },
};
