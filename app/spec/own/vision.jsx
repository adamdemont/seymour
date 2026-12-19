// Health > Vision and hearing's own code (expert pass, December 19): a prescription ready to paste
// into any store, with your rights to it, and a hearing check (when to test, and what
// over-the-counter hearing aids are for).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { Facts, Letter, Links, Nothing, Steps, help, longDate, today } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function Order({ all }) {
  useWords('vision');
  const rx = [...(all.rx ?? [])].sort((a, b) => String(b.ExamDate ?? b.ExpirationDate ?? '').localeCompare(String(a.ExamDate ?? a.ExpirationDate ?? '')));
  const [pick, setPick] = useState(rx[0]?.key ?? '');
  if (!rx.length) return <Nothing text={t('frame.vision.orderFirst')} />;
  const r = rx.find((x) => x.key === pick) ?? rx[0];
  const expired = r.ExpirationDate && today() > r.ExpirationDate;
  const text = [
    t('frame.vision.rxTitle', { type: t(`frame.vision.o.PrescriptionType.${r.PrescriptionType}`), who: r.PersonIDName ?? '' }),
    `${t('frame.vision.right')}: ${r.RightEye ?? ''}`,
    `${t('frame.vision.left')}: ${r.LeftEye ?? ''}`,
    r.PupillaryDistanceMm ? `${t('frame.vision.pd')}: ${r.PupillaryDistanceMm} mm` : '',
    r.ExamDate ? `${t('frame.vision.exam')}: ${r.ExamDate}` : '',
    r.ExpirationDate ? `${t('frame.vision.expires')}: ${r.ExpirationDate}` : '',
    r.DoctorIDName ? `${t('frame.vision.doctor')}: ${r.DoctorIDName}` : '',
  ].filter(Boolean).join('\n');
  return (
    <>
      {rx.length > 1 && (
        <div class="fr-formfield">
          <label class="fr-label" for="fr-rx-pick">{t('frame.vision.which')}</label>
          <select id="fr-rx-pick" class="fr-input" value={r.key} onChange={(e) => setPick(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {rx.map((x) => <option key={x.key} value={x.key}>{`${t(`frame.vision.o.PrescriptionType.${x.PrescriptionType}`)}${x.PersonIDName ? `, ${x.PersonIDName}` : ''}${x.ExpirationDate ? ` (${x.ExpirationDate})` : ''}`}</option>)}
          </select>
        </div>
      )}
      {expired && <p class="fr-toolwarn" role="status">{t('frame.vision.expired', { date: longDate(r.ExpirationDate) })}</p>}
      <Letter name="prescription" label={t('frame.vision.rxLabel')} text={text} />
      <p class="fr-hint">{t('frame.vision.rights')}</p>
      <Links items={[help('ftc_eyeglass_rule'), help('eyecare_america'), help('new_eyes')]} />
    </>
  );
}

/** @param {ToolProps} p */
function Hearing({ all }) {
  useWords('vision');
  const last = (all.exams ?? []).filter((e) => e.Status === 'Completed').sort((a, b) => Number(b.ScheduledAt) - Number(a.ScheduledAt))[0];
  return (
    <>
      {last && <Facts rows={[[t('frame.vision.lastExam'), new Date(Number(last.ScheduledAt)).toLocaleDateString()]]} />}
      <Steps id="vision.hearing" heading={t('frame.vision.signs')} items={['ask', 'tv', 'noise', 'phone', 'ringing'].map((id) => ({ id, text: t(`frame.vision.h.${id}`) }))} />
      <p class="fr-hint">{t('frame.vision.when')}</p>
      <p class="fr-hint">{t('frame.vision.otc')}</p>
      <Links items={[help('fda_otc_hearing'), help('hlaa')]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    order: { Sheet: Order, icon: 'eye', uses: [] },
    hearing: { Sheet: Hearing, icon: 'speaker', uses: [] },
  },
};
