// Nature > Outdoors' own code (expert pass, December 19): a trip plan to leave with someone (where,
// who, when you'll be back and when to call for help), sent from your own phone, with a check-in
// reminder; and licenses for hunting, fishing and boating from your state's wildlife agency.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { addTask } from '@db/v2/store.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { ISSUERS } from '../../us-places.js';
import { linksFor } from '../form-rules.js';
import { Letter, Links, Nothing, Steps, help, longDate } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

const STATES = ISSUERS.filter((p) => p.key.startsWith('state:'));

/** @param {ToolProps} p */
function LeavePlan({ all }) {
  useWords('outdoors');
  const plans = [...(all.plans ?? [])].sort((a, b) => String(a.StartDate).localeCompare(String(b.StartDate)));
  const [pick, setPick] = useState(plans[0]?.key ?? '');
  const [back, setBack] = useState('');
  const [who, setWho] = useState('');
  const [car, setCar] = useState('');
  if (!plans.length) return <Nothing text={t('frame.outdoors.lp.first')} />;
  const p = plans.find((x) => x.key === pick) ?? plans[0];
  const backAt = back ? new Date(back) : null;
  const backText = backAt ? backAt.toLocaleString([], { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '___';
  const text = [
    t('frame.outdoors.lp.hi', { name: p.EmergencyPersonIDName || '' }).replace(' ,', ','), '',
    t('frame.outdoors.lp.where', { name: p.Name }), p.StartDate ? t('frame.outdoors.lp.dates', { from: longDate(String(p.StartDate).slice(0, 10)), to: p.EndDate ? longDate(String(p.EndDate).slice(0, 10)) : '' }) : '',
    who ? t('frame.outdoors.lp.who', { who }) : '', car ? t('frame.outdoors.lp.car', { car }) : '', p.Notes ? t('frame.outdoors.lp.route', { notes: p.Notes }) : '', '',
    t('frame.outdoors.lp.back', { when: backText }), t('frame.outdoors.lp.call'),
  ].filter((x, i, a) => x !== '' || (a[i - 1] ?? '') !== '').join('\n');
  const share = async () => {
    if (typeof navigator.share === 'function') { try { await navigator.share({ text }); return; } catch (e) { if (/** @type {any} */ (e)?.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text); say(t('frame.spec.copied')); } catch { say(t('frame.spec.copyFailed')); }
  };
  const remind = async () => {
    if (!backAt) return;
    const now = Date.now();
    await library.change(addTask({ title: t('frame.outdoors.lp.task', { name: p.Name }), dueAt: backAt.getTime(), now }).changes);
    say(t('frame.outdoors.lp.reminded'));
  };
  const field = (/** @type {string} */ id, /** @type {string} */ v, /** @type {(x: string) => void} */ set, /** @type {'text' | 'datetime-local'} */ type = 'text') => (
    <div class="fr-formfield">
      <label class="fr-label" for={`fr-od-${id}`}>{t(`frame.outdoors.lp.${id}Label`)}</label>
      <input id={`fr-od-${id}`} class="fr-input" {.../** @type {any} */ ({ type })} value={v} onInput={(e) => set(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
    </div>
  );
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-od-pick">{t('frame.outdoors.lp.plan')}</label>
        <select id="fr-od-pick" class="fr-input" value={p.key} onChange={(e) => setPick(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          {plans.map((x) => <option key={x.key} value={x.key}>{x.Name}</option>)}
        </select>
      </div>
      <div class="fr-toolgrid">
        {field('back', back, setBack, 'datetime-local')}
        {field('who', who, setWho)}
        {field('car', car, setCar)}
      </div>
      <Letter name="trip-plan" label={t('frame.outdoors.lp.label')} text={text} />
      <p class="fr-toolletter__actions">
        <button type="button" class="fr-btn fr-btn--primary" onClick={share}><Icon name="mail" />{t('frame.outdoors.lp.send')}</button>
        <button type="button" class="fr-btn" disabled={!backAt} onClick={remind}><Icon name="alarm" />{t('frame.outdoors.lp.remind')}</button>
      </p>
      <Steps id="outdoors.leaveplan" items={['offline', 'battery', 'ten', 'weather', 'turn'].map((id) => ({ id, text: t(`frame.outdoors.lp.s.${id}`) }))} />
      <Links items={[help('lnt')]} />
    </>
  );
}

function Licenses() {
  useWords('outdoors');
  const [st, setSt] = useState('');
  const local = st ? linksFor('nature', [{ col: 'State', list: 'states' }], { State: st }).map((l) => ({ href: l.href, text: t(l.word, l.vars) })) : [];
  return (
    <>
      <Steps id="outdoors.licenses" items={['which', 'buy', 'carry', 'regs', 'boat', 'renew'].map((id) => ({ id, text: t(`frame.outdoors.lc.${id}`) }))} />
      <Links items={[help('state_wildlife'), help('nps_free_passes')]} />
      <div class="fr-formfield">
        <label class="fr-label" for="fr-od-st">{t('frame.outdoors.state')}</label>
        <select id="fr-od-st" class="fr-input" value={st} onChange={(e) => setSt(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          <option value="">{t('frame.outdoors.pickState')}</option>
          {STATES.map((s) => <option key={s.key} value={s.key.slice(-2).toUpperCase()}>{s.name}</option>)}
        </select>
      </div>
      {local.length > 0 && <Links items={local} />}
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    'leave-plan': { Sheet: LeavePlan, icon: 'map', uses: [] },
    licenses: { Sheet: Licenses, icon: 'file-check', uses: [] },
  },
};
