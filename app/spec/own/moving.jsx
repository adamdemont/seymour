// Home > Moving's own code (expert pass, December 19): who to tell when you move (mail forwarding,
// voter registration, IRS, license, banks, work), with the new state's own pages, and an
// eight-week plan from today to moving day added to Tasks.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library, useQuery } from '../../library.js';
import { addTask } from '@db/v2/store.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { ISSUERS } from '../../us-places.js';
import { linksFor } from '../form-rules.js';
import { Links, Steps, help, longDate, today } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

const DAY = 86_400_000;
const STATES = ISSUERS.filter((p) => p.key.startsWith('state:'));

function Move() {
  useWords('moving');
  const [st, setSt] = useState('');
  const local = st ? [...linksFor('government', [{ col: 'State', list: 'states' }], { State: st }), ...linksFor('local', [{ col: 'State', list: 'states' }], { State: st })] : [];
  const seen = new Set();
  const links = local.filter((l) => !seen.has(l.href) && seen.add(l.href)).map((l) => ({ href: l.href, text: t(l.word, l.vars) }));
  return (
    <>
      <Steps id="moving.move" items={['mail', 'vote', 'irs', 'license', 'car', 'banks', 'work', 'insurance', 'utilities', 'doctors', 'subscriptions', 'benefits'].map((id) => ({ id, text: t(`frame.moving.mv.${id}`) }))} />
      <Links items={[help('usps_move'), help('irs_8822')]} />
      <div class="fr-formfield">
        <label class="fr-label" for="fr-mv-st">{t('frame.moving.newState')}</label>
        <select id="fr-mv-st" class="fr-input" value={st} onChange={(e) => setSt(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          <option value="">{t('frame.moving.pickState')}</option>
          {STATES.map((p) => <option key={p.key} value={p.key.slice(-2).toUpperCase()}>{p.name}</option>)}
        </select>
      </div>
      {links.length > 0 && <Links heading={t('frame.moving.statePages')} items={links} />}
    </>
  );
}

/** Weeks before moving day and what to do then. */
const PLAN = /** @type {[number, string][]} */ ([[8, 'quotes'], [8, 'sort'], [6, 'school'], [6, 'records'], [4, 'book'], [4, 'utilities'], [4, 'mail'], [3, 'supplies'], [2, 'meds'], [2, 'pets'], [1, 'firstBox'], [1, 'deposit'], [0, 'walk']]);

function Plan() {
  useWords('moving');
  const [day, setDay] = useState('');
  const add = async () => {
    const now = Date.now();
    const at = Date.parse(`${day}T12:00:00`);
    const tasks = PLAN.map(([weeks, id]) => ({ title: t(`frame.moving.pl.${id}`), dueAt: Math.max(now + DAY, at - weeks * 7 * DAY) }));
    await library.change(tasks.flatMap((x) => addTask({ ...x, now }).changes));
    say(t('frame.moving.added', { n: tasks.length }));
  };
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-mv-day">{t('frame.moving.day')}</label>
        <input id="fr-mv-day" class="fr-input" type="date" min={today()} value={day} onInput={(e) => setDay(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </div>
      <ul class="fr-toollinks__list">{PLAN.map(([weeks, id]) => <li key={id}>{t('frame.moving.when', { n: weeks, what: t(`frame.moving.pl.${id}`) })}</li>)}</ul>
      {day && <p class="fr-hint">{t('frame.moving.soon', { day: longDate(day) })}</p>}
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" disabled={!day} onClick={add}><Icon name="tasks" />{t('frame.moving.addTasks')}</button></p>
      <Links items={[help('fmcsa_protect_move')]} />
    </>
  );
}

/** Kinds of organization that need your new address, and the words for how each takes it. */
const HOW = /** @type {Record<string, string>} */ ({ Company: 'online', Nonprofit: 'online', 'Government Agency': 'agency', School: 'office', University: 'office', 'Streaming Service': 'online' });

// Change address: every organization in Seymour, ticked off as you tell each one.
function Notify() {
  const orgs = /** @type {any[]} */ (useQuery('spec.organizations.all').result.value ?? []);
  if (!orgs.length) return <Steps id="moving.notify" items={['mail', 'banks', 'work', 'insurance'].map((id) => ({ id, text: t(`frame.moving.mv.${id}`) }))} />;
  const sorted = [...orgs].sort((a, b) => Number(!HOW[a.OrganizationType]) - Number(!HOW[b.OrganizationType]) || String(a.Name).localeCompare(String(b.Name)));
  return (
    <div>
      <p class="fr-hint">{t('frame.moving.nt.how', { n: orgs.length })}</p>
      <Steps id="moving.notify.orgs" items={sorted.map((o) => ({ id: o.key, text: `${o.Name}${HOW[o.OrganizationType] ? `: ${t(`frame.moving.nt.${HOW[o.OrganizationType]}`)}` : ''}` }))} />
      <Links items={[help('usps_move'), help('irs_8822')]} />
    </div>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  views: {
    notify: {
      at: 0,
      tab: () => ({ id: 'notify', table: 'Organizations', query: 'spec.organizations.all', fields: [], title: () => '', noTable: true, noImport: true, addable: false, always: true,
        view: () => <Notify />, count: () => null }),
    },
  },
  tools: {
    move: { Sheet: Move, icon: 'move', uses: [] },
    plan: { Sheet: Plan, icon: 'calendar', uses: [] },
  },
};
