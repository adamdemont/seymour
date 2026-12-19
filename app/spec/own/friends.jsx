// Social > Friends' own code (expert pass, December 19): three friends a week who are past their
// touch-base time (with what's new with them, and a way to log that you reached out), and your free
// evenings and weekend days in the next two weeks as a message to send.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library, useQuery } from '../../library.js';
import { addRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Letter, Nothing, today } from '../Tools.jsx';
import { freeTimes, overdue } from '../tool-math.js';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function Nudge({ all }) {
  useWords('friends');
  const contacts = /** @type {any[]} */ (useQuery('contacts.list').result.value ?? []);
  const news = new Map((all.circles ?? []).map((c) => [c.PersonID, c.WhatsNew]));
  const list = overdue(contacts.filter((c) => c.relationship === 'Friend'), today()).slice(0, 3);
  const [how, setHow] = useState('Message');
  if (!contacts.some((c) => c.relationship === 'Friend' && 0 < Number(c.every))) return <Nothing text={t('frame.friends.nd.first')} />;
  if (!list.length) return <Nothing text={t('frame.friends.nd.allGood')} />;
  const log = async (/** @type {any} */ c) => {
    const now = Date.now();
    await library.change(addRecord('Interactions', { ContactPersonID: c.personKey, InteractionType: how, InteractionDate: today() }, now).changes);
    say(t('frame.friends.nd.logged', { name: c.name }));
  };
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-fr-how">{t('frame.friends.nd.how')}</label>
        <select id="fr-fr-how" class="fr-input" value={how} onChange={(e) => setHow(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          {['Message', 'Call', 'Email', 'Coffee', 'Meeting', 'Event'].map((x) => <option key={x} value={x}>{t(`frame.friends.nd.type.${x}`)}</option>)}
        </select>
      </div>
      <ul class="fr-toollinks__list">
        {list.map((c) => (
          <li key={c.key}>
            <strong>{c.name}</strong>{' '}
            <span class="fr-hint">{c.lastDate ? t('frame.friends.nd.since', { n: c.over + Number(c.every) }) : t('frame.friends.nd.never')}</span>
            {news.get(c.personKey) && <p class="fr-hint">{t('frame.friends.nd.ask', { what: news.get(c.personKey) })}</p>}
            <p class="fr-toolletter__actions"><button type="button" class="fr-btn" onClick={() => log(c)}><Icon name="done" />{t('frame.friends.nd.did')}</button></p>
          </li>
        ))}
      </ul>
    </>
  );
}

/** @param {ToolProps} p */
function FreeTime({ all }) {
  useWords('friends');
  const free = freeTimes(all.plans ?? [], new Date(), 14);
  const label = (/** @type {{ day: string, part: string }} */ f) => t(`frame.friends.ft.${f.part}`, { day: new Date(`${f.day}T12:00:00`).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }) });
  const text = free.length ? [t('frame.friends.ft.hi'), '', ...free.map((f) => `- ${label(f)}`), '', t('frame.friends.ft.end')].join('\n') : '';
  return free.length
    ? <><p class="fr-hint">{t('frame.friends.ft.how')}</p><Letter name="free-time" label={t('frame.friends.ft.label')} text={text} /></>
    : <Nothing text={t('frame.friends.ft.none')} />;
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    nudge: { Sheet: Nudge, icon: 'users', uses: [] },
    'free-time': { Sheet: FreeTime, icon: 'calendar', uses: [] },
  },
};
