// Core > Files' own code (expert pass, December 19): "What can I shred?" — files past the date you
// chose to keep them until, ready for the Trash (with Undo; the Trash keeps them 30 days), and tax
// papers with no date yet, with the IRS's own periods to pick from. Nothing goes without your OK.

import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { trashRecord, editRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { restoreRow } from '../../trash.js';
import { useWords } from '../../words.js';
import { SummaryList } from '../../RecordsScreen.jsx';
import { Nothing, today, longDate } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** Whether a value is a whole date (YYYY-MM-DD). @param {unknown} d */
const isDay = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
/** A date some whole years on (a year or a month counts from its end). @param {string} d @param {number} years */
const yearsOn = (d, years) => `${Number(d.slice(0, 4)) + years}${isDay(d) ? d.slice(4, 10) : '-12-31'}`;

/**
 * The IRS's periods for tax records ("How long should I keep records?"): 3 years after filing in
 * general, 6 if income went unreported by more than 25%, 7 for a loss from worthless securities or a
 * bad debt deduction; employment tax records 4 years.
 */
const IRS_YEARS = /** @type {const} */ ([3, 4, 6, 7]);

/** @param {ToolProps} p */
function Shred({ all }) {
  useWords('files');
  const rows = all.vault ?? [];
  const now = today();
  const past = rows.filter((r) => isDay(r.KeepUntilDate) && now > r.KeepUntilDate);
  const undated = rows.filter((r) => !r.KeepUntilDate && r.DocumentType === 'Tax form');
  const trash = async (/** @type {any} */ r) => {
    await library.change(trashRecord('Attachments', r.key, Date.now()));
    say(t('frame.files.trashed', { name: r.FileName }), () => restoreRow('Attachments', r.key), t('frame.undo'));
  };
  const keep = async (/** @type {any} */ r, /** @type {number} */ years) => {
    const from = /** @type {string} */ (r.DocumentDate ?? now);
    await library.change(editRecord('Attachments', r.key, { KeepUntilDate: yearsOn(from, years) }).changes);
    say(t('frame.files.keepSet', { name: r.FileName, date: longDate(yearsOn(from, years)) }));
  };
  if (!past.length && !undated.length) return <Nothing text={rows.length ? t('frame.files.nothingToShred') : t('frame.files.addFirst')} />;
  return (
    <>
      {past.length > 0 && (
        <SummaryList label={t('frame.files.canGo')} items={past.map((r) => ({
          key: r.key, title: r.FileName, meta: [r.DocumentType && t(`frame.files.o.DocumentType.${r.DocumentType}`), t('frame.files.keptUntil', { date: longDate(r.KeepUntilDate) })],
          action: { text: t('frame.files.toTrash'), icon: 'trash', run: () => trash(r) },
        }))} />
      )}
      {undated.length > 0 && (
        <>
          <h3 class="fr-toolsheet__h">{t('frame.files.taxUndated')}</h3>
          <p class="fr-hint">{t('frame.files.irsRule')}</p>
          <ul class="fr-toollinks__list">
            {undated.map((r) => (
              <li key={r.key} class="fr-toolfile">
                <span>{r.FileName}{r.DocumentDate ? ` (${r.DocumentDate})` : ''}</span>
                <span class="fr-toolletter__actions">
                  {IRS_YEARS.map((y) => <button key={y} type="button" class="fr-btn" onClick={() => keep(r, y)}>{t('frame.files.keepYears', { n: y })}</button>)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    keep: { Sheet: Shred, icon: 'scissors', when: (all) => (all.vault ?? []).length > 0 },
  },
};
