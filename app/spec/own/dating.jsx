// Social > Dating's own code (expert pass, December 19): a date-safety message for a friend (who,
// where, when, and when you'll check in) sent from your own phone, a "home safe" message, and the
// FTC's romance scam signs with where to report. Nothing goes through a server.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Letter, Links, Nothing, Steps, help } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** Shares words through the phone's own share sheet, or copies them. @param {string} text */
async function send(text) {
  if (typeof navigator.share === 'function') {
    try { await navigator.share({ text }); return; } catch (e) { if (/** @type {any} */ (e)?.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); say(t('frame.spec.copied')); } catch { say(t('frame.spec.copyFailed')); }
}

/** @param {ToolProps} p */
function Safety({ all }) {
  useWords('dating');
  const soon = (all.dates ?? []).filter((d) => Number(d.StartAt) > Date.now() - 6 * 3_600_000).sort((a, b) => Number(a.StartAt) - Number(b.StartAt));
  const [pick, setPick] = useState(soon[0]?.key ?? '');
  const [by, setBy] = useState('22:00');
  if (!soon.length) return <Nothing text={t('frame.dating.sf.first')} />;
  const d = soon.find((x) => x.key === pick) ?? soon[0];
  const when = new Date(Number(d.StartAt)).toLocaleString([], { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const plan = [
    t('frame.dating.sf.hi', { friend: d.CheckInPersonIDName || '' }).replace(' ,', ','), '',
    t('frame.dating.sf.who', { name: d.PersonName }), d.PlaceName ? t('frame.dating.sf.where', { place: d.PlaceName }) : '', t('frame.dating.sf.when', { when }), '',
    t('frame.dating.sf.check', { time: by }),
  ].filter((x, i, a) => x !== '' || (a[i - 1] ?? '') !== '').join('\n');
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-dt-pick">{t('frame.dating.sf.date')}</label>
        <select id="fr-dt-pick" class="fr-input" value={d.key} onChange={(e) => setPick(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          {soon.map((x) => <option key={x.key} value={x.key}>{x.PersonName}</option>)}
        </select>
      </div>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-dt-by">{t('frame.dating.sf.by')}</label>
        <input id="fr-dt-by" class="fr-input fr-input--short" type="time" value={by} onInput={(e) => setBy(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </div>
      <Letter name="date-plan" label={t('frame.dating.sf.label')} text={plan} />
      <p class="fr-toolletter__actions">
        <button type="button" class="fr-btn fr-btn--primary" onClick={() => send(plan)}><Icon name="mail" />{t('frame.dating.sf.send')}</button>
        <button type="button" class="fr-btn" onClick={() => send(t('frame.dating.sf.safe'))}><Icon name="done" />{t('frame.dating.sf.home')}</button>
      </p>
      <Steps id="dating.safety" items={['public', 'ride', 'drink', 'phone', 'leave'].map((id) => ({ id, text: t(`frame.dating.sf.s.${id}`) }))} />
    </>
  );
}

function RomanceScam() {
  useWords('dating');
  return (
    <>
      <Steps id="dating.romance" items={['met', 'fast', 'off', 'money', 'invest', 'excuses', 'secret', 'photo'].map((id) => ({ id, text: t(`frame.dating.rs.${id}`) }))} />
      <p class="fr-hint">{t('frame.dating.rs.how')}</p>
      <Links items={[help('ftc_romance'), help('reportfraud_ftc'), help('ic3')]} />
    </>
  );
}

// Date ideas are items of one list of yours, "Date ideas", made with the first idea.
const IDEAS = 'list:date-ideas';

/** @type {import('../modules.js').OwnCode} */
export default {
  picks: ['lists.all'],
  tabs: {
    ideas: {
      fields: { ListID: { show: () => false } },
      tab: {
        before: (v, row) => (row ? v : { ...v, ListID: IDEAS, RowTab: 'social.dating.ideas' }),
        first: (_v, row, picks) => (row || (picks['lists.all'] ?? []).some((p) => p.key === IDEAS) ? []
          : [{ o: /** @type {const} */ ('put'), t: 'Lists', k: IDEAS, v: { Name: t('frame.dating.ideas.list'), ListType: 'Other', TrashedAt: null, CreatedAt: Date.now() } }]),
      },
    },
  },
  tools: {
    safety: { Sheet: Safety, icon: 'shield', uses: [] },
    'romance-scam': { Sheet: RomanceScam, icon: 'heart', uses: [] },
  },
};
