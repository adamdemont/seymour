// Legal > Estate's own code (expert pass, December 19): a letter for your family drawn from your
// estate papers, beneficiaries and digital legacy wishes (names only, never account numbers), a
// step-by-step checklist for when someone dies, and your state's free forms.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { ISSUERS } from '../../us-places.js';
import { linksFor } from '../form-rules.js';
import { Facts, Letter, Links, Nothing, Steps, help, source, today } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

const STATES = ISSUERS.filter((p) => p.key.startsWith('state:'));
const opt = (/** @type {string} */ col, /** @type {unknown} */ v) => (v ? t(`frame.estate.o.${col}.${v}`) : '');

/** @param {ToolProps} p */
function FamilyLetter({ all }) {
  useWords('estate');
  const docs = all.documents ?? [];
  const bens = all.beneficiaries ?? [];
  const digital = all.digital ?? [];
  const [extra, setExtra] = useState('');
  if (!docs.length && !bens.length && !digital.length) return <Nothing text={t('frame.estate.lt.first')} />;
  const lines = [
    t('frame.estate.lt.head', { date: today() }), '',
    docs.length ? t('frame.estate.lt.docs') : '',
    ...docs.map((d) => `- ${opt('DocumentType', d.DocumentType)}${d.Status && d.Status !== 'Signed' ? ` (${opt('Status', d.Status)})` : ''}${d.WhereKept ? `: ${d.WhereKept}` : ''}${d.AgentPersonIDName ? t('frame.estate.lt.agent', { name: d.AgentPersonIDName }) : ''}`),
    docs.length ? '' : '',
    bens.length ? t('frame.estate.lt.bens') : '',
    ...bens.map((b) => `- ${b.AccountIDName || b.InsurancePolicyIDName || t('frame.estate.lt.account')}: ${b.PersonIDName ?? ''}${b.BeneficiaryType ? ` (${opt('BeneficiaryType', b.BeneficiaryType)}${b.SharePercent ? `, ${b.SharePercent}%` : ''})` : ''}`),
    bens.length ? '' : '',
    digital.length ? t('frame.estate.lt.digital') : '',
    ...digital.map((a) => `- ${a.OrganizationIDName ?? ''}: ${opt('LegacyWish', a.LegacyWish) || t('frame.estate.lt.noWish')}${a.LegacyPersonIDName ? t('frame.estate.lt.contact', { name: a.LegacyPersonIDName }) : ''}`),
    digital.length ? '' : '',
    extra, '', t('frame.estate.lt.end'),
  ].filter((x, i, a) => x !== '' || (a[i - 1] ?? '') !== '').join('\n');
  const missing = ['Will', 'Financial power of attorney', 'Health care proxy', 'Advance directive (living will)'].filter((x) => !docs.some((d) => d.DocumentType === x && d.Status === 'Signed'));
  return (
    <>
      {missing.length > 0 && <Facts heading={t('frame.estate.lt.missing')} rows={missing.map((x) => [opt('DocumentType', x), t('frame.estate.lt.notSigned'), 'bad'])} />}
      <div class="fr-formfield">
        <label class="fr-label" for="fr-es-extra">{t('frame.estate.lt.extra')}</label>
        <textarea id="fr-es-extra" class="fr-input" rows={4} value={extra} onInput={(e) => setExtra(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)} />
      </div>
      <Letter name="letter-for-family" label={t('frame.estate.lt.label')} text={lines} />
      <p class="fr-hint">{t('frame.estate.lt.how')}</p>
    </>
  );
}

function AfterDeath() {
  useWords('estate');
  return (
    <>
      <Steps heading={t('frame.estate.ad.first')} id="estate.afterdeath.first" items={['pronounce', 'family', 'wishes', 'funeral', 'certs', 'secure'].map((id) => ({ id, text: t(`frame.estate.ad.${id}`) }))} />
      <Steps heading={t('frame.estate.ad.weeks')} id="estate.afterdeath.weeks" items={['ssa', 'will', 'employer', 'insurance', 'banks', 'credit', 'mail', 'subs', 'digital', 'taxes'].map((id) => ({ id, text: t(`frame.estate.ad.${id}`) }))} />
      <Links items={[help('usagov_death'), help('ssa_survivors'), help('dmachoice')]} />
    </>
  );
}

function Forms() {
  useWords('estate');
  const [st, setSt] = useState('');
  const local = st ? linksFor('legal', [{ col: 'State', list: 'states' }], { State: st }).map((l) => ({ href: l.href, text: t(l.word, l.vars) })) : [];
  return (
    <>
      <Steps id="estate.forms" items={['directive', 'poa', 'will', 'sign', 'copies', 'review'].map((id) => ({ id, text: t(`frame.estate.fm.${id}`) }))} />
      <Links items={[help('caringinfo'), source('state_estate_rules'), help('lsc_find')]} />
      <div class="fr-formfield">
        <label class="fr-label" for="fr-es-st">{t('frame.estate.state')}</label>
        <select id="fr-es-st" class="fr-input" value={st} onChange={(e) => setSt(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          <option value="">{t('frame.estate.pickState')}</option>
          {STATES.map((p) => <option key={p.key} value={p.key.slice(-2).toUpperCase()}>{p.name}</option>)}
        </select>
      </div>
      {local.length > 0 && <Links items={local} />}
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    letter: { Sheet: FamilyLetter, icon: 'mail', uses: [] },
    'after-death': { Sheet: AfterDeath, icon: 'file-check', uses: [] },
    forms: { Sheet: Forms, icon: 'file', uses: [] },
  },
};
