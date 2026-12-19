// Social > Gatherings' own code (expert pass, December 19): an invitation with a calendar file to
// text or email from your own phone, and the headcount and diets from your guest list for the menu.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { download } from '../../reading.js';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { icsFor } from '../../calendar-export.js';
import { Facts, Letter, Nothing } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {{ list: any[], value: string, onChange: (k: string) => void }} p */
function EventPick({ list, value, onChange }) {
  return (
    <div class="fr-formfield">
      <label class="fr-label" for="fr-gt-pick">{t('frame.gatherings.event')}</label>
      <select id="fr-gt-pick" class="fr-input" value={value} onChange={(e) => onChange(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
        {list.map((x) => <option key={x.key} value={x.key}>{x.Name}</option>)}
      </select>
    </div>
  );
}

const upcoming = (/** @type {any[]} */ xs) => xs.filter((e) => e.Status !== 'Cancelled').sort((a, b) => Number(a.StartTime) - Number(b.StartTime));

/** @param {ToolProps} p */
function Invite({ all }) {
  useWords('gatherings');
  const list = upcoming(all.events ?? []);
  const [pick, setPick] = useState(list[0]?.key ?? '');
  const [rsvp, setRsvp] = useState('');
  if (!list.length) return <Nothing text={t('frame.gatherings.first')} />;
  const e = list.find((x) => x.key === pick) ?? list[0];
  const when = new Date(Number(e.StartTime)).toLocaleString([], { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const text = [t('frame.gatherings.iv.hi'), '', t('frame.gatherings.iv.body', { name: e.Name, when }), e.PlaceName ? t('frame.gatherings.iv.where', { place: e.PlaceName }) : '', e.Description ?? '', '', rsvp ? t('frame.gatherings.iv.rsvp', { by: rsvp }) : t('frame.gatherings.iv.rsvpAny'), '', t('frame.gatherings.iv.end')]
    .filter((x, i, a) => x !== '' || (a[i - 1] ?? '') !== '').join('\n');
  const ics = () => download(`${String(e.Name).replace(/[^\w -]+/g, '').trim() || 'invite'}.ics`, icsFor({ key: e.key, title: e.Name, startsAt: Number(e.StartTime), endsAt: Number(e.EndTime) || null, place: e.PlaceName, summary: e.Description }), 'text/calendar');
  return (
    <>
      <EventPick list={list} value={e.key} onChange={setPick} />
      <div class="fr-formfield">
        <label class="fr-label" for="fr-gt-rsvp">{t('frame.gatherings.iv.by')}</label>
        <input id="fr-gt-rsvp" class="fr-input" value={rsvp} onInput={(x) => setRsvp(/** @type {HTMLInputElement} */ (x.currentTarget).value)} />
      </div>
      <Letter name="invitation" label={t('frame.gatherings.iv.label')} text={text} />
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn" onClick={ics}><Icon name="calendar" />{t('frame.gatherings.iv.ics')}</button></p>
      <p class="fr-hint">{t('frame.gatherings.iv.how')}</p>
    </>
  );
}

/** @param {ToolProps} p */
function Menu({ all }) {
  useWords('gatherings');
  const list = upcoming(all.events ?? []);
  const [pick, setPick] = useState(list[0]?.key ?? '');
  if (!list.length) return <Nothing text={t('frame.gatherings.first')} />;
  const e = list.find((x) => x.key === pick) ?? list[0];
  const guests = (all.guests ?? []).filter((g) => g.EventID === e.key);
  const coming = guests.filter((g) => g.RSVP === 'Yes');
  const maybe = guests.filter((g) => g.RSVP === 'Maybe');
  const count = (/** @type {any[]} */ xs) => xs.reduce((s, g) => s + 1 + (Number(g.PlusOnes) || 0), 0);
  const diets = [...new Set([...coming, ...maybe].map((g) => String(g.Diet ?? '').trim()).filter(Boolean))];
  const bringing = [...coming, ...maybe].filter((g) => g.Bringing).map((g) => /** @type {[string, string]} */ ([g.PersonIDName ?? '', String(g.Bringing)]));
  return (
    <>
      <EventPick list={list} value={e.key} onChange={setPick} />
      <Facts rows={[
        [t('frame.gatherings.mn.coming'), String(count(coming))],
        maybe.length ? [t('frame.gatherings.mn.maybe'), String(count(maybe))] : null,
        diets.length ? [t('frame.gatherings.mn.diets'), diets.join(', ')] : null,
      ]} />
      {bringing.length > 0 && <Facts heading={t('frame.gatherings.mn.bringing')} rows={bringing} />}
      <p class="fr-hint">{t('frame.gatherings.mn.how')}</p>
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    invite: { Sheet: Invite, icon: 'mail', uses: [] },
    menu: { Sheet: Menu, icon: 'users', uses: [] },
  },
};
