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
import { useOpen } from '../open-data.js';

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

// Before you go: a national park's alerts and closures (NPS), found by name.
function Conditions() {
  useWords('outdoors');
  const [typed, setTyped] = useState('');
  const [asked, setAsked] = useState('');
  const [park, setPark] = useState(/** @type {{ code: string, name: string, url: string | null } | null} */ (null));
  const found = useOpen(asked && !park ? `/api/svc/parks/alerts?q=${encodeURIComponent(asked)}` : null);
  const alerts = useOpen(park ? `/api/svc/parks/alerts?park=${park.code}` : null);
  const parks = found?.state === 'ok' ? /** @type {{ code: string, name: string, states: string, url: string | null }[]} */ (found.body.parks ?? []) : null;
  const list = alerts?.state === 'ok' ? /** @type {{ title: string, category: string, text: string, url: string | null }[]} */ (alerts.body.alerts ?? []) : null;
  const status = [found, alerts].some((x) => x?.state === 'not_set_up') ? t('frame.outdoors.cd.noKey') : [found, alerts].some((x) => x?.state === 'loading') ? t('frame.outdoors.cd.looking')
    : [found, alerts].some((x) => x?.state === 'failed') ? t('frame.outdoors.cd.failed') : parks && !parks.length ? t('frame.outdoors.cd.noPark') : list && !list.length ? t('frame.outdoors.cd.clear') : '';
  return (
    <>
      <form class="fr-toolform" onSubmit={(e) => { e.preventDefault(); setPark(null); setAsked(typed.trim()); }}>
        <div class="fr-formfield">
          <label class="fr-label" for="fr-cd-q">{t('frame.outdoors.cd.park')}</label>
          <input id="fr-cd-q" class="fr-input" autoComplete="off" maxLength={80} value={typed} onInput={(e) => setTyped(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </div>
        <p><button type="submit" class="fr-btn fr-btn--primary" disabled={2 > typed.trim().length}><Icon name="search" />{t('frame.outdoors.cd.find')}</button></p>
      </form>
      <p class="fr-hint" role="status">{status}</p>
      {!park && parks && parks.length > 0 && (
        <ul class="fr-toollinks__list">{parks.map((p) => <li key={p.code}><button type="button" class="fr-btn fr-btn--quiet" onClick={() => setPark(p)}>{p.name}</button> <span class="fr-hint">{p.states}</span></li>)}</ul>
      )}
      {park && list && list.length > 0 && (
        <>
          <h3 class="fr-toolsheet__h">{t('frame.outdoors.cd.alerts', { park: park.name })}</h3>
          <ul class="fr-toollinks__list">
            {list.map((a, i) => (
              <li key={i}>
                {a.url ? <a href={a.url} target="_blank" rel="noopener noreferrer">{a.title}</a> : <strong>{a.title}</strong>}
                {a.category && <span class="fr-hint"> {a.category}</span>}
                {a.text && <p class="fr-hint">{a.text}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
      {park?.url && <p><a href={park.url} target="_blank" rel="noopener noreferrer">{t('frame.outdoors.cd.page', { park: park.name })}</a></p>}
      <p class="fr-hint">{t('frame.outdoors.cd.also')}</p>
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    'leave-plan': { Sheet: LeavePlan, icon: 'map', uses: [] },
    conditions: { Sheet: Conditions, icon: 'alarm', uses: [] },
    licenses: { Sheet: Licenses, icon: 'file-check', uses: [] },
  },
};
