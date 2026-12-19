// Safety > Neighborhood's own code (expert pass, December 19): help after a crime: your rights as a
// victim, state compensation, VictimConnect, and steps saved to your checklist.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { addRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { ISSUERS } from '../../us-places.js';
import { linksFor } from '../form-rules.js';
import { Links, help } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

const STEPS = ['safe', 'report', 'number', 'medical', 'photos', 'comp', 'rights', 'support'];
const STATES = ISSUERS.filter((p) => p.key.startsWith('state:'));

/** @param {ToolProps} p */
function Victim({ all }) {
  useWords('neighborhood');
  const [st, setSt] = useState('');
  const have = new Set((all.checklist ?? []).map((r) => r.Title));
  const titles = STEPS.map((s) => t(`frame.neighborhood.vc.${s}`));
  const toAdd = titles.filter((x) => !have.has(x));
  const local = st ? linksFor('safety', [{ col: 'State', list: 'states' }], { State: st }).map((l) => ({ href: l.href, text: t(l.word, l.vars) })) : [];
  const save = async () => {
    const now = Date.now();
    await library.change(toAdd.flatMap((title) => addRecord('Tasks', { Title: title, Status: 'Open', RowTab: 'safety.neighborhood.checklist', CreatedAt: now }, now).changes));
    say(t('frame.neighborhood.vc.saved', { n: toAdd.length }));
  };
  return (
    <>
      <p class="fr-hint">{t('frame.neighborhood.vc.first')}</p>
      <ol class="fr-toollinks__list">{titles.map((x) => <li key={x}>{x}</li>)}</ol>
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" disabled={!toAdd.length} onClick={save}><Icon name="tasks" />{t('frame.neighborhood.vc.add')}</button></p>
      <Links items={[help('victimconnect'), help('state_victim_comp'), help('lsc_find')]} />
      <div class="fr-formfield">
        <label class="fr-label" for="fr-nb-st">{t('frame.neighborhood.state')}</label>
        <select id="fr-nb-st" class="fr-input" value={st} onChange={(e) => setSt(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          <option value="">{t('frame.neighborhood.pickState')}</option>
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
    victim: { Sheet: Victim, icon: 'shield', uses: [] },
  },
};
