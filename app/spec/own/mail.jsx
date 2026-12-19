// Home > Mail's own code (expert pass, December 19): track a package (the carrier guessed from the
// number, the number copied, the carrier's own tracking page opened) and quiet your mailbox and
// phone (every official opt-out in order, saved with when to renew).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { addRecord, editRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Links, help, today } from '../Tools.jsx';
import { carrierOf } from '../tool-math.js';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** Each carrier's own tracking page (checked December 19, 2026). */
const TRACK = /** @type {Record<string, string>} */ ({
  USPS: 'https://tools.usps.com/go/TrackAction',
  UPS: 'https://www.ups.com/us/en/support/tracking-support',
  FedEx: 'https://www.fedex.com/en-us/tracking.html',
  DHL: 'https://www.dhl.com/global-en/home/tracking.html',
});

/** @param {ToolProps} p */
function Track({ all }) {
  useWords('mail');
  const waiting = (all.packages ?? []).filter((m) => m.TrackingNumber && !['Delivered', 'Returned', 'Lost'].includes(m.Status));
  const [num, setNum] = useState(waiting[0]?.TrackingNumber ?? '');
  const row = waiting.find((m) => m.TrackingNumber === num);
  const guess = carrierOf(num);
  const [chosen, setChosen] = useState('');
  const carrier = chosen || row?.Carrier || guess || '';
  const go = async () => {
    try { await navigator.clipboard.writeText(num.replace(/\s/g, '')); say(t('frame.mail.copied')); } catch { /* the page still opens */ }
    if (row && !row.Carrier && carrier) await library.change(editRecord('MailItems', row.key, { Carrier: carrier, Status: row.Status || 'In Transit' }).changes);
    window.open(TRACK[carrier], '_blank', 'noopener');
  };
  return (
    <>
      {waiting.length > 0 && (
        <div class="fr-formfield">
          <label class="fr-label" for="fr-mail-pick">{t('frame.mail.waiting')}</label>
          <select id="fr-mail-pick" class="fr-input" value={row ? num : ''} onChange={(e) => { setNum(/** @type {HTMLSelectElement} */ (e.currentTarget).value); setChosen(''); }}>
            <option value="">{t('frame.mail.typeOne')}</option>
            {waiting.map((m) => <option key={m.key} value={m.TrackingNumber}>{m.Description || m.TrackingNumber}</option>)}
          </select>
        </div>
      )}
      <div class="fr-formfield">
        <label class="fr-label" for="fr-mail-num">{t('frame.mail.number')}</label>
        <input id="fr-mail-num" class="fr-input" autoComplete="off" spellcheck={false} value={num} onInput={(e) => { setNum(/** @type {HTMLInputElement} */ (e.currentTarget).value.trim()); setChosen(''); }} />
      </div>
      {num && (
        <div class="fr-formfield">
          <label class="fr-label" for="fr-mail-carrier">{guess && !chosen && !row?.Carrier ? t('frame.mail.probably') : t('frame.mail.carrier')}</label>
          <select id="fr-mail-carrier" class="fr-input" value={carrier} onChange={(e) => setChosen(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            <option value="">{t('frame.mail.pickCarrier')}</option>
            {Object.keys(TRACK).map((c) => <option key={c} value={c}>{t(`frame.mail.o.Carrier.${c}`)}</option>)}
          </select>
        </div>
      )}
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" disabled={!num || !TRACK[carrier]} onClick={go}><Icon name="ext" />{t('frame.mail.open')}</button></p>
      <p class="fr-hint">{t('frame.mail.trackHow')}</p>
      <Links items={[help('usps_informed_delivery')]} />
    </>
  );
}

/** The opt-outs in the order that cuts the most for the least work, and how long each lasts. */
const QUIET = /** @type {{ id: string, program: string, type: string, years: number | null }[]} */ ([
  { id: 'prescreen', program: 'optout_prescreen', type: 'Credit offers', years: 5 },
  { id: 'dnc', program: 'donotcall', type: 'Phone calls', years: null },
  { id: 'dma', program: 'dmachoice', type: 'Catalogs', years: null },
]);

/** @param {ToolProps} p */
function Quiet({ all }) {
  useWords('mail');
  const rows = all.optouts ?? [];
  const mark = async (/** @type {typeof QUIET[number]} */ q) => {
    const now = Date.now();
    const done = today();
    let renew = null;
    if (q.years) { const d = new Date(`${done}T12:00:00`); d.setFullYear(d.getFullYear() + q.years); renew = d.toISOString().slice(0, 10); }
    const name = t(`frame.mail.q.${q.id}`);
    const had = rows.find((r) => r.Name === name);
    const values = { Name: name, OptOutType: q.type, Status: 'Done', DoneDate: done, RenewDate: renew, URL: help(q.program).href, RowTab: 'mail.optouts' };
    await library.change(had ? editRecord('OptOuts', had.key, values).changes : addRecord('OptOuts', values, now, `optout:${q.id}`).changes);
    say(t('frame.mail.marked'));
  };
  return (
    <>
      {QUIET.map((q) => {
        const r = rows.find((x) => x.Name === t(`frame.mail.q.${q.id}`));
        return (
          <div key={q.id} class="fr-toolform">
            <h3 class="fr-toolsheet__h">{t(`frame.mail.q.${q.id}`)}</h3>
            <p class="fr-hint">{t(`frame.mail.qh.${q.id}`)}</p>
            <Links items={[help(q.program)]} />
            {r?.Status === 'Done'
              ? <Facts rows={[[t('frame.mail.doneOn'), String(r.DoneDate ?? '')], r.RenewDate ? [t('frame.mail.renewOn'), String(r.RenewDate)] : null]} />
              : <p class="fr-toolletter__actions"><button type="button" class="fr-btn" onClick={() => mark(q)}><Icon name="done" />{t('frame.mail.markDone')}</button></p>}
          </div>
        );
      })}
      <p class="fr-hint">{t('frame.mail.quietMore')}</p>
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    track: { Sheet: Track, icon: 'truck', uses: [] },
    quiet: { Sheet: Quiet, icon: 'mail', uses: [] },
  },
};
