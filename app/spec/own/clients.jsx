// Business > Clients and time's own code (expert pass, December 19): a timer that becomes a time
// entry when you stop it (kept on this device while it runs, so a closed tab doesn't lose it), and a
// rate worked out from what you need to earn, your costs, self-employment tax and the hours you can
// really bill.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { addRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Nothing, today, usd } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

const RUNNING = 'seymour.clients.timer';
/** @returns {{ client: string, what: string, start: number } | null} */
const running = () => { try { return JSON.parse(localStorage.getItem(RUNNING) ?? 'null'); } catch { return null; } };

/** Hours and minutes. @param {number} ms */
const clock = (ms) => `${Math.floor(ms / 3_600_000)}:${String(Math.floor((ms % 3_600_000) / 60_000)).padStart(2, '0')}:${String(Math.floor((ms % 60_000) / 1000)).padStart(2, '0')}`;

/** @param {ToolProps} p */
function Timer({ all, close }) {
  useWords('clients');
  const clients = (all.clients ?? []).filter((c) => c.Status !== 'Inactive');
  const [run, setRun] = useState(running);
  const [client, setClient] = useState(run?.client ?? clients[0]?.key ?? '');
  const [what, setWhat] = useState(run?.what ?? '');
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!run) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [run]);
  if (!clients.length) return <Nothing text={t('frame.clients.addClientFirst')} />;
  const start = () => {
    const r = { client, what: what.trim(), start: Date.now() };
    try { localStorage.setItem(RUNNING, JSON.stringify(r)); } catch { /* private mode: runs while the page is open */ }
    setRun(r);
  };
  const stop = async () => {
    if (!run) return;
    const end = Date.now();
    // Hours to the minute; a timer stopped under a minute keeps nothing.
    const hours = Math.round(((end - run.start) / 3_600_000) * 100) / 100;
    localStorage.removeItem(RUNNING);
    setRun(null);
    if (hours < 0.02) { say(t('frame.clients.tooShort')); return; }
    const made = addRecord('BillableTime', { ClientID: run.client, WorkDate: today(), Hours: hours, Description: run.what || t('frame.clients.timedWork'), IsBillable: 1, StartAt: run.start, EndAt: end }, end);
    if (made.bad.length) { say(t('frame.clients.notSaved')); return; }
    await library.change(made.changes);
    say(t('frame.clients.timeSaved', { hours: hours.toFixed(2), client: clients.find((c) => c.key === run.client)?.Name ?? '' }));
    close();
  };
  if (run) {
    return (
      <div class="fr-tooltimer">
        <p class="fr-tooltimer__clock fr-num" role="timer" aria-live="off">{clock(now - run.start)}</p>
        <p class="fr-hint">{t('frame.clients.runningFor', { client: clients.find((c) => c.key === run.client)?.Name ?? '', what: run.what || t('frame.clients.timedWork') })}</p>
        <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={stop}><Icon name="stop" />{t('frame.clients.stopSave')}</button></p>
      </div>
    );
  }
  return (
    <form class="fr-toolform" onSubmit={(e) => { e.preventDefault(); start(); }}>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-timer-client">{t('frame.clients.f.ClientID')}</label>
        <select id="fr-timer-client" class="fr-input" value={client} onChange={(e) => setClient(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          {clients.map((c) => <option key={c.key} value={c.key}>{c.Name}</option>)}
        </select>
      </div>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-timer-what">{t('frame.clients.f.Description')}</label>
        <input id="fr-timer-what" class="fr-input" maxLength={200} value={what} onInput={(e) => setWhat(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </div>
      <p class="fr-toolletter__actions"><button type="submit" class="fr-btn fr-btn--primary"><Icon name="play" />{t('frame.clients.startTimer')}</button></p>
    </form>
  );
}

/** Self-employment tax: 15.3% (Social Security 12.4% and Medicare 2.9%) on 92.35% of net earnings. */
const SE_RATE = 0.9235 * 0.153;

/** @param {ToolProps} p */
function Rate({ close }) {
  useWords('clients');
  const [v, setV] = useState({ income: '60000', costs: '6000', hours: '25', weeks: '46', bracket: '12' });
  const n = (/** @type {string} */ k) => Math.max(0, Number(/** @type {any} */ (v)[k]) || 0);
  const se = n('income') * SE_RATE;
  const income = n('income') * (n('bracket') / 100);
  const need = n('income') + n('costs') + se + income;
  const billable = n('hours') * n('weeks');
  const rate = billable > 0 ? Math.ceil(need / billable) : 0;
  const field = (/** @type {string} */ k, /** @type {string} */ label, /** @type {Record<string, any>} */ more = {}) => (
    <div class="fr-formfield">
      <label class="fr-label" for={`fr-rate-${k}`}>{t(label)}</label>
      <input id={`fr-rate-${k}`} class="fr-input" inputMode="decimal" value={/** @type {any} */ (v)[k]} onInput={(e) => setV({ ...v, [k]: /** @type {HTMLInputElement} */ (e.currentTarget).value.replace(/[^\d.]/g, '') })} {...more} />
    </div>
  );
  const save = async () => {
    const made = addRecord('ServiceRates', { Name: t('frame.clients.rateName'), RateType: 'Hourly', Amount: rate, IsActive: 1 }, Date.now());
    if (made.bad.length) return;
    await library.change(made.changes);
    say(t('frame.clients.rateSaved', { rate: usd(rate) }));
    close();
  };
  return (
    <>
      <div class="fr-toolgrid">
        {field('income', 'frame.clients.wantIncome')}
        {field('costs', 'frame.clients.costs')}
        {field('hours', 'frame.clients.hoursWeek')}
        {field('weeks', 'frame.clients.weeksYear')}
        <div class="fr-formfield">
          <label class="fr-label" for="fr-rate-bracket">{t('frame.clients.bracket')}</label>
          <select id="fr-rate-bracket" class="fr-input" value={v.bracket} onChange={(e) => setV({ ...v, bracket: /** @type {HTMLSelectElement} */ (e.currentTarget).value })}>
            {['10', '12', '22', '24', '32', '35', '37'].map((b) => <option key={b} value={b}>{`${b}%`}</option>)}
          </select>
        </div>
      </div>
      <Facts rows={[
        [t('frame.clients.seTax'), usd(Math.round(se))],
        [t('frame.clients.incomeTax'), usd(Math.round(income))],
        [t('frame.clients.needYear'), usd(Math.round(need))],
        [t('frame.clients.billableHours'), billable.toLocaleString('en-US')],
        [t('frame.clients.yourRate'), rate ? `${usd(rate)} ${t('frame.clients.perHour')}` : '—', 'good'],
      ]} />
      <p class="fr-hint">{t('frame.clients.rateNote')}</p>
      {rate > 0 && <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={save}><Icon name="save" />{t('frame.clients.saveRate')}</button></p>}
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    timer: { Sheet: Timer, icon: 'clock', uses: [] },
    rate: { Sheet: Rate, icon: 'calculator' },
  },
};
