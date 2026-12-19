// Family > Caregiving's own code (expert pass, December 19): a care binder for the person you care
// for (their last 30 days of the log and the papers to keep together), and where to find help.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { createdKey } from '../../record-save.js';
import { useWords } from '../../words.js';
import { Letter, Links, Nothing, Steps, help, source } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function Binder({ all }) {
  useWords('caregiving');
  const log = all.log ?? [];
  const people = [...new Map(log.map((r) => [r.PersonID, r.PersonIDName])).entries()].filter(([k]) => k);
  const [who, setWho] = useState(people[0]?.[0] ?? '');
  if (!people.length) return <Nothing text={t('frame.caregiving.binderFirst')} />;
  const name = people.find(([k]) => k === who)?.[1] ?? '';
  const since = Date.now() - 30 * 86_400_000;
  const recent = log.filter((r) => r.PersonID === who && Number(r.LoggedAt) >= since).sort((a, b) => Number(b.LoggedAt) - Number(a.LoggedAt));
  const text = [
    t('frame.caregiving.binderTitle', { name }), '',
    t('frame.caregiving.last30', { n: recent.length }),
    ...recent.map((r) => `- ${new Date(Number(r.LoggedAt)).toLocaleString()}: ${t(`frame.caregiving.o.EntryType.${r.EntryType}`)}${r.Notes ? `: ${String(r.Notes).replace(/\s+/g, ' ')}` : ''}${r.ByPersonIDName ? ` (${r.ByPersonIDName})` : ''}`),
    '', t('frame.caregiving.keep'),
    ...['meds', 'doctors', 'insurance', 'poa', 'proxy', 'hipaa', 'directive'].map((k) => `- [ ] ${t(`frame.caregiving.paper.${k}`)}`),
  ].join('\n');
  return (
    <>
      {people.length > 1 && (
        <div class="fr-formfield">
          <label class="fr-label" for="fr-cg-who">{t('frame.caregiving.who')}</label>
          <select id="fr-cg-who" class="fr-input" value={who} onChange={(e) => setWho(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {people.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        </div>
      )}
      <Letter name="care-binder" label={t('frame.caregiving.binderLabel')} text={text} />
      <Links items={[help('caringinfo')]} />
    </>
  );
}

// Where to find care, a break for you, and money for both.
function FindHelp() {
  useWords('caregiving');
  return (
    <>
      <Steps id="caregiving.findHelp" items={[
        { id: 'aaa', text: t('frame.caregiving.fh.aaa'), href: help('eldercare_locator').href, link: help('eldercare_locator').text },
        { id: 'benefits', text: t('frame.caregiving.fh.benefits'), href: help('benefitscheckup').href, link: help('benefitscheckup').text },
        { id: 'respite', text: t('frame.caregiving.fh.respite'), href: help('arch_respite').href, link: help('arch_respite').text },
        { id: 'compare', text: t('frame.caregiving.fh.compare'), href: source('care_compare').href, link: source('care_compare').text },
        { id: 'va', text: t('frame.caregiving.fh.va'), href: help('va_caregivers').href, link: help('va_caregivers').text },
        { id: 'you', text: t('frame.caregiving.fh.you'), href: help('caregiver_action').href, link: help('caregiver_action').text },
      ]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tabs: {
    // A person here is the same People row a name typed elsewhere makes (a checkup's child, a care log's person).
    recipients: { tab: { keyOf: (v) => (typeof v.Name === 'string' && v.Name.trim() ? createdKey('person', v.Name.trim()) : null) } },
  },
  tools: {
    binder: { Sheet: Binder, icon: 'notebook', uses: [] },
    'find-help': { Sheet: FindHelp, icon: 'handshake', uses: ['care_compare'] },
  },
};
