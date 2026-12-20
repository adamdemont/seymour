// Safety > Preparedness' own code (expert pass, December 19): the household plan on one page to
// print (with the emergency card's medicines, allergies, doctors, insurance last four and pets), what
// to grab when you have to leave, a kit list sized for your household from Ready.gov's basics
// (added to your Kits tab), and help after a declared disaster.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library, useQuery } from '../../library.js';
import { addRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Letter, Links, Nothing, Steps, help } from '../Tools.jsx';
import { useCard } from './household.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function PrintPlan({ all }) {
  useWords('preparedness', 'household');
  const plan = (all.plan ?? [])[0];
  const card = useCard();
  if (!plan) return <Nothing text={t('frame.preparedness.pr.first')} />;
  const row = (/** @type {string} */ k, /** @type {unknown} */ v) => (v ? `${t(`frame.preparedness.pr.${k}`)}: ${v}` : '');
  const text = [
    t('frame.preparedness.pr.title'), '',
    row('home', plan.HomeIDName), row('near', plan.MeetNearby), row('far', plan.MeetOutsideArea),
    row('contact', plan.OutOfAreaContactPersonIDName), row('route', plan.EvacuationRoute), row('pets', plan.PetsPlan), '',
    ...card, t('frame.preparedness.pr.call'),
  ].filter((x, i, a) => x !== '' || (a[i - 1] ?? '') !== '').join('\n');
  return (
    <>
      <Letter name="emergency-plan" label={t('frame.preparedness.pr.label')} text={text} />
      <p class="fr-hint">{t('frame.preparedness.pr.how')}</p>
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn" onClick={() => window.print()}><Icon name="file" />{t('frame.preparedness.pr.print')}</button></p>
    </>
  );
}

function Grab() {
  useWords('preparedness');
  const files = /** @type {any[]} */ (useQuery('spec.files.vault').result.value ?? []);
  return (
    <>
      <p class="fr-hint">{t('frame.preparedness.gr.have', { n: files.length })}</p>
      <Steps id="preparedness.grab" items={['people', 'meds', 'ids', 'papers', 'cash', 'phone', 'keys', 'pets', 'photos'].map((id) => ({ id, text: t(`frame.preparedness.gr.${id}`) }))} />
      <p class="fr-hint">{t('frame.preparedness.gr.backup')}</p>
    </>
  );
}

/** Ready.gov's basic kit (ready.gov/kit), each with how much for the household where it scales. */
const KIT = ['water', 'food', 'radio', 'flashlight', 'firstAid', 'batteries', 'whistle', 'mask', 'sheeting', 'wipes', 'wrench', 'opener', 'maps', 'charger', 'meds', 'glasses', 'docs', 'cash'];

/** @param {ToolProps} p */
function Kit({ all }) {
  useWords('preparedness');
  const [people, setPeople] = useState('1');
  const [pets, setPets] = useState('0');
  const [kit, setKit] = useState('Home');
  const have = new Set((all.kits ?? []).filter((x) => x.KitName === kit).map((x) => String(x.Name).toLowerCase()));
  const n = Math.max(1, Number(people) || 1);
  const p = Math.max(0, Number(pets) || 0);
  const items = [...KIT, ...(p ? ['petFood', 'petWater'] : [])].map((id) => ({ id, name: t(`frame.preparedness.kt.${id}`, { n, gallons: n * 3, pets: p, petGallons: p * 3 }) }));
  const missing = items.filter((x) => !have.has(x.name.toLowerCase()));
  const add = async () => {
    const now = Date.now();
    await library.change(missing.flatMap((x) => addRecord('PantryItems', { Name: x.name, KitName: kit, RowTab: 'safety.preparedness.kits' }, now).changes));
    say(t('frame.preparedness.kt.added', { n: missing.length }));
  };
  const num = (/** @type {string} */ id, /** @type {string} */ v, /** @type {(x: string) => void} */ set) => (
    <div class="fr-formfield">
      <label class="fr-label" for={`fr-pk-${id}`}>{t(`frame.preparedness.kt.${id}Count`)}</label>
      <input id={`fr-pk-${id}`} class="fr-input fr-input--short" inputMode="numeric" value={v} onInput={(e) => set(/** @type {HTMLInputElement} */ (e.currentTarget).value.replace(/\D/g, '').slice(0, 2))} />
    </div>
  );
  return (
    <>
      <div class="fr-toolgrid">
        {num('people', people, setPeople)}
        {num('pets', pets, setPets)}
        <div class="fr-formfield">
          <label class="fr-label" for="fr-pk-kit">{t('frame.preparedness.kt.which')}</label>
          <select id="fr-pk-kit" class="fr-input" value={kit} onChange={(e) => setKit(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {['Home', 'Go-bag', 'Car', 'Work', 'Pet'].map((k) => <option key={k} value={k}>{t(`frame.preparedness.o.KitName.${k}`)}</option>)}
          </select>
        </div>
      </div>
      <ul class="fr-toollinks__list">{items.map((x) => <li key={x.id}>{x.name}</li>)}</ul>
      <p class="fr-hint">{t('frame.preparedness.kt.how')}</p>
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" disabled={!missing.length} onClick={add}><Icon name="tasks" />{t('frame.preparedness.kt.add', { n: missing.length })}</button></p>
      <Links items={[help('ready_gov'), help('red_cross'), help('noaa_weather_radio')]} />
    </>
  );
}

function DisasterHelp() {
  useWords('preparedness');
  return (
    <>
      <Steps id="preparedness.disaster" items={['safe', 'photos', 'insurance', 'fema', 'sba', 'dsnap', 'dua', 'scams', 'records'].map((id) => ({ id, text: t(`frame.preparedness.dh.${id}`) }))} />
      <Links items={[help('fema_disaster'), help('snap'), help('red_cross')]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    print: { Sheet: PrintPlan, icon: 'file', uses: [] },
    grab: { Sheet: Grab, icon: 'file-check', uses: [] },
    kit: { Sheet: Kit, icon: 'box', uses: ['ready_gov'] },
    'disaster-help': { Sheet: DisasterHelp, icon: 'shield', uses: ['fema_disaster'] },
  },
};
