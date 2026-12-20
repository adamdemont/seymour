// Safety > Preparedness' own code (expert pass, December 19): the household plan on one page to
// print (with the emergency card's medicines, allergies, doctors, insurance last four and pets), what
// to grab when you have to leave, a kit list sized for your household from Ready.gov's basics
// (added to your Kits tab), help after a declared disaster, and what to plan for where you live: the
// disasters FEMA has declared in your county (OpenFEMA, asked from the device with only the county's
// name and state).

import { useState } from 'preact/hooks';
import { declarationsUrl, hazardHistory } from '@core/hazard-history.js';
import { t } from '@core/catalog.js';
import { library, useQuery } from '../../library.js';
import { placeFacts } from '../open-data.js';
import { addRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Letter, Links, Nothing, Steps, help, source } from '../Tools.jsx';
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

/** When (Dec 2024) in the reader's words. @param {string} day YYYY-MM-DD */
const monthOf = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString([], { year: 'numeric', month: 'short', timeZone: 'UTC' });

/** What to plan for at one of your places: the kinds of disaster FEMA has declared in its county. */
function Hazards() {
  useWords('preparedness');
  const places = /** @type {{ key: string, name: string, ref: string | null }[]} */ (useQuery('places.list').result.value ?? []).filter((p) => p.ref);
  const [pick, setPick] = useState('');
  const [got, setGot] = useState(/** @type {{ state: 'loading' | 'failed' | 'noCounty' } | { state: 'ok', county: string, h: ReturnType<typeof hazardHistory> } | null} */ (null));
  if (!places.length) return <Nothing text={t('frame.preparedness.hz.first')} />;
  const place = places.find((p) => p.key === pick) ?? places[0];
  const look = async (/** @type {Event} */ e) => {
    e.preventDefault();
    setGot({ state: 'loading' });
    const f = await placeFacts(/** @type {string} */ (place.ref)).catch(() => null);
    const url = f?.state && f.county ? declarationsUrl(f.state, f.county) : null;
    if (!f || !url) { setGot({ state: f ? 'noCounty' : 'failed' }); return; }
    try {
      const r = await fetch(url, { credentials: 'omit', headers: { accept: 'application/json' } });
      if (!r.ok) throw new Error(String(r.status));
      const d = await r.json();
      setGot({ state: 'ok', county: `${f.county}, ${f.state}`, h: hazardHistory(d?.DisasterDeclarationsSummaries ?? []) });
    } catch {
      setGot({ state: 'failed' });
    }
  };
  const h = got?.state === 'ok' ? got.h : null;
  return (
    <>
      <form class="fr-toolform" onSubmit={look}>
        <div class="fr-toolgrid">
          <div class="fr-formfield">
            <label class="fr-label" for="fr-hz-place">{t('frame.preparedness.hz.place')}</label>
            <select id="fr-hz-place" class="fr-input" value={place.key} onChange={(e) => { setPick(/** @type {HTMLSelectElement} */ (e.currentTarget).value); setGot(null); }}>{places.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</select>
          </div>
        </div>
        <p><button type="submit" class="fr-btn fr-btn--primary" disabled={got?.state === 'loading'}><Icon name="shield" />{t('frame.preparedness.hz.go')}</button></p>
      </form>
      <p class="fr-hint" role="status">{got && got.state !== 'ok' ? t(`frame.preparedness.hz.${got.state}`) : ''}</p>
      {got?.state === 'ok' && h && !h.total && <Nothing text={t('frame.preparedness.hz.none', { county: got.county })} />}
      {got?.state === 'ok' && h && h.total > 0 && (
        <>
          <Facts heading={t('frame.preparedness.hz.h', { county: got.county })} rows={[
            [t('frame.preparedness.hz.total', { since: h.since ?? '' }), h.total],
            ...h.kinds.slice(0, 10).map((k) => /** @type {[string, string]} */ ([k.type, t('frame.preparedness.hz.kind', { n: k.n, when: monthOf(k.last), title: k.title || k.type })])),
          ]} />
          <p class="fr-hint">{t('frame.preparedness.hz.how', { n: h.statewide })}</p>
        </>
      )}
      <Links items={[{ href: 'https://www.ready.gov/be-informed', text: t('frame.preparedness.hz.ready'), note: t('frame.preparedness.hz.readyNote') }, source('openfema')]} />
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
    hazards: { Sheet: Hazards, icon: 'alert', uses: ['openfema', 'ready_gov_guides'] },
  },
};
