// Government > Service's own code (expert pass, December 19): GI Bill entitlement left, and your
// military job code ready for the civilian job titles it matches.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Links, Nothing, help, source } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

// What's left of 36 months of Post-9/11 GI Bill entitlement, from the months and days on your statement.
function GiBill() {
  useWords('service');
  const [months, setMonths] = useState('');
  const [days, setDays] = useState('');
  const m = Number(months) || 0; const d = Number(days) || 0;
  const left = m + d / 30;
  const shown = months !== '' || days !== '';
  return (
    <>
      <div class="fr-toolgrid">
        <div class="fr-formfield">
          <label class="fr-label" for="fr-gi-m">{t('frame.service.gi.months')}</label>
          <input id="fr-gi-m" class="fr-input" inputMode="numeric" value={months} onInput={(e) => setMonths(/** @type {HTMLInputElement} */ (e.currentTarget).value.replace(/\D/g, '').slice(0, 2))} />
        </div>
        <div class="fr-formfield">
          <label class="fr-label" for="fr-gi-d">{t('frame.service.gi.days')}</label>
          <input id="fr-gi-d" class="fr-input" inputMode="numeric" value={days} onInput={(e) => setDays(/** @type {HTMLInputElement} */ (e.currentTarget).value.replace(/\D/g, '').slice(0, 2))} />
        </div>
      </div>
      <p class="fr-hint">{t('frame.service.gi.where')}</p>
      {shown && <Facts rows={[
        [t('frame.service.gi.left'), t('frame.service.gi.leftIs', { pct: Math.round((Math.min(left, 36) / 36) * 100) })],
        [t('frame.service.gi.semesters'), String(Math.floor(left / 4.5))],
      ]} />}
      <p class="fr-hint">{t('frame.service.gi.how')}</p>
      <Links items={[help('gi_bill')]} />
    </>
  );
}

/** @param {ToolProps} p */
function Translate({ all }) {
  useWords('service');
  const codes = (all.record ?? []).filter((r) => String(r.JobCode ?? '').trim());
  if (!codes.length) return <Nothing text={t('frame.service.tr.first')} />;
  const copy = async (/** @type {string} */ code) => {
    try { await navigator.clipboard.writeText(code); say(t('frame.spec.copied')); } catch { say(t('frame.spec.copyFailed')); }
  };
  return (
    <>
      <ul class="fr-toollinks__list">
        {codes.map((r) => (
          <li key={r.key}>
            <strong>{r.JobCode}</strong> {t(`frame.service.o.Branch.${r.Branch}`)}
            {' '}<button type="button" class="fr-btn fr-btn--quiet" aria-label={t('frame.service.tr.copyCode', { code: String(r.JobCode) })} onClick={() => copy(String(r.JobCode))}><Icon name="copy" />{t('frame.service.tr.copy')}</button>
          </li>
        ))}
      </ul>
      <p class="fr-hint">{t('frame.service.tr.how')}</p>
      <Links items={[{ ...help('mynextmove_vets'), note: t('frame.service.tr.mnm') }, { ...source('onet_military'), note: t('frame.service.tr.onet') }]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    'gi-bill': { Sheet: GiBill, icon: 'grad-cap', uses: [] },
    translate: { Sheet: Translate, icon: 'translate', uses: ['onet_military'] },
  },
};
