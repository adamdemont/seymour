// Legal > Immigration's own code (expert pass, December 19): USCIS case status (the receipt number
// checked and copied, the official page opened, processing times) and the Visa Bulletin (how long
// you've waited since your priority date, and how to read this month's chart). Official sites only.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Links, Nothing, Steps, help, longDate, source, today } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** A USCIS receipt number: three letters for the office, then ten digits. */
const RECEIPT = /^[A-Z]{3}\d{10}$/;

/** @param {{ list: any[], value: string, onChange: (k: string) => void }} p */
function CasePick({ list, value, onChange }) {
  return (
    <div class="fr-formfield">
      <label class="fr-label" for="fr-im-pick">{t('frame.immigration.case')}</label>
      <select id="fr-im-pick" class="fr-input" value={value} onChange={(e) => onChange(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
        {list.map((c) => <option key={c.key} value={c.key}>{[c.FormType, c.PersonIDName].filter(Boolean).join(': ') || c.ReceiptNumber}</option>)}
      </select>
    </div>
  );
}

/** @param {ToolProps} p */
function CaseStatus({ all }) {
  useWords('immigration');
  const list = (all.cases ?? []).filter((c) => c.ReceiptNumber);
  const [pick, setPick] = useState(list[0]?.key ?? '');
  if (!list.length) return <Nothing text={t('frame.immigration.cs.first')} />;
  const c = list.find((x) => x.key === pick) ?? list[0];
  const n = String(c.ReceiptNumber).replace(/[\s-]/g, '').toUpperCase();
  const ok = RECEIPT.test(n);
  const copy = async () => {
    try { await navigator.clipboard.writeText(n); say(t('frame.immigration.cs.copied')); } catch { say(t('frame.spec.copyFailed')); }
  };
  return (
    <>
      <CasePick list={list} value={c.key} onChange={setPick} />
      <Facts rows={[
        [t('frame.immigration.cs.receipt'), n, ok ? 'good' : 'bad'],
        c.Status ? [t('frame.immigration.cs.status'), t(`frame.immigration.o.Status.${c.Status}`)] : null,
        c.FiledDate ? [t('frame.immigration.cs.filed'), longDate(String(c.FiledDate).slice(0, 10))] : null,
      ]} />
      {!ok && <p class="fr-toolwarn" role="status">{t('frame.immigration.cs.bad')}</p>}
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn" onClick={copy}><Icon name="copy" />{t('frame.immigration.cs.copy')}</button></p>
      <Links items={[source('uscis_links'), source('uscis_processing')]} />
      <p class="fr-hint">{t('frame.immigration.cs.how')}</p>
      <Links items={[help('ftc_notario'), help('immigration_advocates')]} />
    </>
  );
}

/** @param {ToolProps} p */
function Bulletin({ all }) {
  useWords('immigration');
  const list = (all.cases ?? []).filter((c) => c.PriorityDate);
  const [pick, setPick] = useState(list[0]?.key ?? '');
  if (!list.length) return <Nothing text={t('frame.immigration.vb.first')} />;
  const c = list.find((x) => x.key === pick) ?? list[0];
  const pd = String(c.PriorityDate).slice(0, 10);
  const months = Math.max(0, Math.round((Date.parse(`${today()}T12:00:00`) - Date.parse(`${pd}T12:00:00`)) / (30.44 * 86_400_000)));
  return (
    <>
      <CasePick list={list} value={c.key} onChange={setPick} />
      <Facts rows={[[t('frame.immigration.vb.pd'), longDate(pd)], [t('frame.immigration.vb.waited'), t('frame.immigration.vb.months', { n: months })]]} />
      <Steps id="immigration.bulletin" items={['open', 'chart', 'row', 'compare', 'current', 'monthly'].map((id) => ({ id, text: t(`frame.immigration.vb.${id}`) }))} />
      <Links items={[source('visa_bulletin'), help('uscis_p')]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    'case-status': { Sheet: CaseStatus, icon: 'file-check', uses: ['uscis_links', 'uscis_processing'] },
    bulletin: { Sheet: Bulletin, icon: 'calendar', uses: ['visa_bulletin'] },
  },
};
