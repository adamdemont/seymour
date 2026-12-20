// Health > Accessibility's own code (expert pass, December 19): a one-page summary of needs and
// accommodations for a new job, school or doctor, and a request letter with your rights.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { addRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Letter, Links, Nothing, help } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

const PLACES = ['Work', 'School', 'Medical', 'Travel', 'Home'];

/** @param {{ value: string, onChange: (v: string) => void }} props */
function For({ value, onChange }) {
  return (
    <div class="fr-formfield">
      <label class="fr-label" for="fr-acc-for">{t('frame.access.for')}</label>
      <select id="fr-acc-for" class="fr-input" value={value} onChange={(e) => onChange(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
        {PLACES.map((x) => <option key={x} value={x}>{t(`frame.access.o.AppliesTo.${x}`)}</option>)}
      </select>
    </div>
  );
}
/** The needs that apply to a place (all of them, where a need names none). @param {any[]} needs @param {string} place */
const needsFor = (needs, place) => needs.filter((n) => !n.AppliesTo || String(n.AppliesTo).split(/[,|]/).map((x) => x.trim()).includes(place));

/** @param {ToolProps} p */
function Share({ all }) {
  useWords('access');
  const [place, setPlace] = useState('Work');
  const needs = needsFor(all.needs ?? [], place);
  if (!(all.needs ?? []).length) return <Nothing text={t('frame.access.first')} />;
  const text = [
    t('frame.access.sumTitle'), '',
    ...needs.map((n) => `- ${n.Area ? `${t(`frame.access.o.Area.${n.Area}`)}: ` : ''}${n.Accommodation}`),
    '', t('frame.access.sumEnd'),
  ].join('\n');
  return (
    <>
      <For value={place} onChange={setPlace} />
      <p class="fr-hint">{t('frame.access.shareHint')}</p>
      <Letter name="accommodations" label={t('frame.access.sumLabel')} text={text} />
    </>
  );
}

/** @param {ToolProps} p */
function Request({ all }) {
  useWords('access');
  const [place, setPlace] = useState('Work');
  const [to, setTo] = useState('');
  const needs = needsFor(all.needs ?? [], place);
  if (!(all.needs ?? []).length) return <Nothing text={t('frame.access.first')} />;
  const law = place === 'Work' ? t('frame.access.law.work') : place === 'School' ? t('frame.access.law.school') : t('frame.access.law.other');
  const text = [
    t('frame.access.letter.hi', { to: to || t('frame.access.letter.whom') }), '',
    t('frame.access.letter.ask', { law }), '',
    ...needs.map((n) => `- ${n.Accommodation}`), '',
    t('frame.access.letter.talk'), '',
    t('frame.access.letter.thanks'),
  ].join('\n');
  const track = async () => {
    const now = Date.now();
    await library.change(addRecord('Tasks', { Title: t('frame.access.taskTitle', { to: to || t(`frame.access.o.AppliesTo.${place}`) }), Status: 'Waiting', RowTab: 'health.access.requests', CreatedAt: now }, now).changes);
    say(t('frame.access.tracked'));
  };
  return (
    <>
      <For value={place} onChange={setPlace} />
      <div class="fr-formfield">
        <label class="fr-label" for="fr-acc-to">{t('frame.access.to')}</label>
        <input id="fr-acc-to" class="fr-input" value={to} onInput={(e) => setTo(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </div>
      <Letter name="accommodation-request" label={t('frame.access.letterLabel')} text={text} />
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn" onClick={track}><Icon name="tasks" />{t('frame.access.track')}</button></p>
      <p class="fr-hint">{t('frame.access.requestHint')}</p>
      <Links items={[help('jan'), help('ada_gov'), help('eeoc')]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    share: { Sheet: Share, icon: 'id-card', uses: [] },
    request: { Sheet: Request, icon: 'mail', uses: [] },
  },
};
