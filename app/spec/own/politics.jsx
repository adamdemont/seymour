// Government > Politics' own code (expert pass, December 19): a neutral explainer for an issue or bill
// (what it does, what it costs, the arguments made on each side, each with its source; never a
// verdict), and your rights in a situation with who to contact.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { Letter, Links, Nothing, help, source } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function Explain({ all }) {
  useWords('politics');
  const issues = all.policies ?? [];
  const [pick, setPick] = useState(issues[0]?.key ?? '');
  const row = issues.find((r) => r.key === pick);
  const name = row?.Name ?? t('frame.politics.ex.issue');
  const text = [
    t('frame.politics.ex.title', { name }), '',
    t('frame.politics.ex.does'), '', '',
    t('frame.politics.ex.costs'), row?.CostEstimateURL ? `${t('frame.politics.ex.source')}: ${row.CostEstimateURL}` : '', '',
    t('frame.politics.ex.for'), '', '',
    t('frame.politics.ex.against'), '', '',
    t('frame.politics.ex.sources'), row?.ExplainerURL ? `- ${row.ExplainerURL}` : '- ', '',
  ].join('\n');
  return (
    <>
      {issues.length > 0 ? (
        <div class="fr-formfield">
          <label class="fr-label" for="fr-ex-pick">{t('frame.politics.ex.pick')}</label>
          <select id="fr-ex-pick" class="fr-input" value={pick} onChange={(e) => setPick(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {issues.map((r) => <option key={r.key} value={r.key}>{r.Name}</option>)}
          </select>
        </div>
      ) : <Nothing text={t('frame.politics.ex.first')} />}
      <p class="fr-hint">{t('frame.politics.ex.how')}</p>
      <Letter name="explainer" label={t('frame.politics.ex.label')} text={text} />
      <Links items={[{ ...source('crs_reports'), note: t('frame.politics.ex.crs') }, { ...source('cbo'), note: t('frame.politics.ex.cbo') }]} />
    </>
  );
}

/** Who to contact about each kind of right: the design's checked programs. */
const WHO = /** @type {Record<string, string[]>} */ ({
  Tenant: ['tenant_rights_hud', 'hud_fair_housing', 'lsc_find'],
  Worker: ['osha_rights', 'eeoc', 'lsc_find'],
  Consumer: ['cfpb_complaint', 'ftc_negative_option', 'lsc_find'],
  Voting: ['aclu_kyr', 'doj_civil_rights'],
  Disability: ['ada_gov', 'ndrn', 'doj_civil_rights'],
  Privacy: ['aclu_kyr', 'privacy_guides'],
  Police: ['aclu_kyr', 'doj_civil_rights', 'lsc_find'],
  'Health care': ['doj_civil_rights', 'lsc_find'],
  Education: ['doj_civil_rights', 'ndrn'],
  Immigration: ['aclu_kyr', 'ftc_notario', 'lsc_find'],
  Other: ['lsc_find', 'aclu_kyr'],
});

/** @param {ToolProps} p */
function KnowRights({ all }) {
  useWords('politics');
  const topics = Object.keys(WHO);
  const [topic, setTopic] = useState('Tenant');
  const mine = (all.rights ?? []).filter((r) => r.Topic === topic);
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-kr-topic">{t('frame.politics.kr.pick')}</label>
        <select id="fr-kr-topic" class="fr-input" value={topic} onChange={(e) => setTopic(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          {topics.map((x) => <option key={x} value={x}>{t(`frame.politics.o.Topic.${x}`)}</option>)}
        </select>
      </div>
      {mine.length > 0 && (
        <ul class="fr-toollinks__list">
          {mine.map((r) => <li key={r.key}><strong>{r.Name}</strong>{r.PlaceName ? ` (${r.PlaceName})` : ''}{r.Summary ? <span class="fr-hint"> {r.Summary}</span> : null}</li>)}
        </ul>
      )}
      <p class="fr-hint">{t(`frame.politics.kr.tip.${topic}`)}</p>
      <Links heading={t('frame.politics.kr.who')} items={WHO[topic].map(help)} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    explain: { Sheet: Explain, icon: 'scale', uses: ['crs_reports', 'cbo'] },
    'know-rights': { Sheet: KnowRights, icon: 'shield', uses: [] },
  },
};
