// Home > Upkeep's own code (expert pass, December 19): this season's checklist for renters or
// owners (ticked here, or added to Tasks a week apart), how old each appliance is (oldest first,
// with where to find the maker's numbers; no made-up lifespans), and filter reminders by size.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library, useQuery } from '../../library.js';
import { addTask } from '@db/v2/store.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Links, Nothing, Steps, help, source } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

const DAY = 86_400_000;
/** The season a month (1-12) is in. */
const seasonOf = (/** @type {number} */ m) => (m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'fall');
/** Each season's jobs; owner-only jobs are marked. */
const SEASON = /** @type {Record<string, [string, boolean][]>} */ ({
  spring: [['alarms', false], ['acFilter', false], ['dryer', false], ['faucets', false], ['gutters', true], ['roof', true], ['grading', true]],
  summer: [['coils', false], ['screens', false], ['acClear', true], ['deck', true], ['waterHeater', true], ['pests', false]],
  fall: [['alarms', false], ['furnace', false], ['drafts', false], ['fans', false], ['hoses', true], ['gutters', true], ['chimney', true]],
  winter: [['pipes', false], ['vents', false], ['humidity', false], ['sump', true], ['iceDams', true], ['generator', true]],
});

// Uses the current home (Homes) to start as renter or owner.
function Seasonal() {
  useWords('upkeep');
  const homes = /** @type {any[]} */ (useQuery('spec.homes.homes').result.value ?? []);
  const home = homes.find((h) => !h.MoveOutDate);
  const [own, setOwn] = useState(home?.Ownership === 'Own' ? 'own' : 'rent');
  const season = seasonOf(new Date().getMonth() + 1);
  const jobs = SEASON[season].filter(([, ownerOnly]) => own === 'own' || !ownerOnly);
  const items = [...jobs.map(([id]) => ({ id, text: t(`frame.upkeep.sj.${id}`) })), ...(own === 'rent' ? [{ id: 'report', text: t('frame.upkeep.sj.report') }] : [])];
  const add = async () => {
    const now = Date.now();
    await library.change(items.flatMap((x, i) => addTask({ title: x.text, dueAt: now + (i + 1) * 7 * DAY, now }).changes));
    say(t('frame.upkeep.added', { n: items.length }));
  };
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-up-own">{t('frame.upkeep.own')}</label>
        <select id="fr-up-own" class="fr-input" value={own} onChange={(e) => setOwn(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          <option value="rent">{t('frame.upkeep.rent')}</option>
          <option value="own">{t('frame.upkeep.owner')}</option>
        </select>
      </div>
      <Steps id={`upkeep.${season}.${new Date().getFullYear()}.${own}`} heading={t(`frame.upkeep.season.${season}`)} items={items} />
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={add}><Icon name="tasks" />{t('frame.upkeep.addTasks')}</button></p>
      <Links items={[help('energy_saver'), help('weatherization')]} />
    </>
  );
}

/** @param {ToolProps} p */
function Life({ all }) {
  useWords('upkeep');
  const list = (all.appliances ?? []).filter((a) => a.InstalledDate).sort((a, b) => String(a.InstalledDate).localeCompare(String(b.InstalledDate)));
  const undated = (all.appliances ?? []).length - list.length;
  if (!list.length) return <Nothing text={t('frame.upkeep.lifeFirst')} />;
  const n = new Date();
  // Whole years since it went in; a year alone (2015) counts from January.
  const age = (/** @type {string} */ d) => Math.max(0, Math.floor(((n.getFullYear() - Number(String(d).slice(0, 4))) * 12 + n.getMonth() + 1 - (Number(String(d).slice(5, 7)) || 1)) / 12));
  return (
    <>
      <Facts heading={t('frame.upkeep.ages')} rows={list.map((a) => [`${a.ApplianceType ? t(`frame.upkeep.o.ApplianceType.${a.ApplianceType}`) : ''}${a.BrandIDName ? ` (${a.BrandIDName})` : ''}`, t('frame.upkeep.years', { n: age(a.InstalledDate) })])} />
      {undated > 0 && <p class="fr-hint">{t('frame.upkeep.undated', { n: undated })}</p>}
      <p class="fr-hint">{t('frame.upkeep.lifeHow')}</p>
      <Links items={[help('energy_saver'), source('energystar'), help('cpsc_p')]} />
    </>
  );
}

/** @param {ToolProps} p */
function Filters({ all }) {
  useWords('upkeep');
  const list = (all.appliances ?? []).filter((a) => a.FilterSize);
  const [days, setDays] = useState('90');
  if (!list.length) return <Nothing text={t('frame.upkeep.filtersFirst')} />;
  const remind = async () => {
    const now = Date.now();
    await library.change(list.flatMap((a) => addTask({ title: t('frame.upkeep.filterTask', { what: a.ApplianceType ? t(`frame.upkeep.o.ApplianceType.${a.ApplianceType}`) : t('frame.upkeep.filter'), size: a.FilterSize }), dueAt: now + Number(days) * DAY, now }).changes));
    say(t('frame.upkeep.added', { n: list.length }));
  };
  const text = list.map((a) => `${a.FilterSize}: ${a.ApplianceType ? t(`frame.upkeep.o.ApplianceType.${a.ApplianceType}`) : ''}`).join('\n');
  return (
    <>
      <Facts heading={t('frame.upkeep.sizes')} rows={list.map((a) => [a.ApplianceType ? t(`frame.upkeep.o.ApplianceType.${a.ApplianceType}`) : t('frame.upkeep.filter'), String(a.FilterSize)])} />
      <div class="fr-formfield">
        <label class="fr-label" for="fr-up-days">{t('frame.upkeep.every')}</label>
        <select id="fr-up-days" class="fr-input" value={days} onChange={(e) => setDays(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          {['30', '60', '90', '180'].map((d) => <option key={d} value={d}>{t('frame.upkeep.days', { n: Number(d) })}</option>)}
        </select>
      </div>
      <p class="fr-hint">{t('frame.upkeep.filterHow')}</p>
      <p class="fr-toolletter__actions">
        <button type="button" class="fr-btn" onClick={async () => { try { await navigator.clipboard.writeText(text); say(t('frame.spec.copied')); } catch { say(t('frame.spec.copyFailed')); } }}><Icon name="copy" />{t('frame.upkeep.copySizes')}</button>
        <button type="button" class="fr-btn fr-btn--primary" onClick={remind}><Icon name="alarm" />{t('frame.upkeep.remind')}</button>
      </p>
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    seasonal: { Sheet: Seasonal, icon: 'calendar', uses: [] },
    life: { Sheet: Life, icon: 'history', uses: [] },
    filters: { Sheet: Filters, icon: 'alarm', uses: [] },
  },
};
