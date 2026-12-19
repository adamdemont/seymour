// Business > Invoices' own code (expert pass, December 19): an invoice made from a client's unbilled
// time (a file to print or save as PDF and send from your own email; Seymour sends nothing), the
// year-end summary a tax preparer asks for (income, expenses by Schedule C line), and what to set
// aside for taxes from each payment, with the next quarterly due date.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library, useQuery } from '../../library.js';
import { addRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { download } from '../../reading.js';
import { Facts, Nothing, Links, help, today, longDate, usd } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** HTML-safe text. @param {unknown} s */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** A date some days on. @param {string} d @param {number} days */
const plusDays = (d, days) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + days); return x.toISOString().slice(0, 10); };
const FROM = 'seymour.invoices.from';

/** The next invoice number: the highest number so far, plus one, in the same form (INV-0007 after INV-0006). @param {any[]} invoices */
export function nextNumber(invoices) {
  let best = { n: 0, pre: 'INV-', width: 4 };
  for (const r of invoices) {
    const m = String(r.InvoiceNumber ?? '').match(/^(.*?)(\d+)$/);
    if (m && Number(m[2]) >= best.n) best = { n: Number(m[2]), pre: m[1], width: m[2].length };
  }
  return `${best.pre}${String(best.n + 1).padStart(best.width, '0')}`;
}

/** @param {ToolProps} p */
function Make({ all, close }) {
  useWords('invoices');
  const time = /** @type {any[]} */ (useQuery('spec.clients.time').result.value ?? []);
  const rates = /** @type {any[]} */ (useQuery('spec.clients.rates').result.value ?? []).filter((r) => r.RateType !== 'Flat' && r.IsActive !== 0);
  const clients = /** @type {any[]} */ (useQuery('spec.clients.clients').result.value ?? []);
  const withTime = [...new Set(time.filter((x) => x.IsBillable !== 0).map((x) => x.ClientID))].map((k) => clients.find((c) => c.key === k)).filter(Boolean);
  const [client, setClient] = useState('');
  const [rate, setRate] = useState('');
  const [from, setFrom] = useState(() => localStorage.getItem(FROM) ?? '');
  const c = withTime.find((x) => x.key === client) ?? withTime[0];
  if (!c) return <Nothing text={t('frame.invoices.noTime')} />;
  // Unbilled: billable time after the client's latest invoice.
  const last = (all.invoices ?? []).filter((r) => r.ClientID === c.key && r.IssueDate).map((r) => r.IssueDate).sort().pop() ?? '';
  const lines = time.filter((x) => x.ClientID === c.key && x.IsBillable !== 0 && String(x.WorkDate) > last).sort((a, b) => String(a.WorkDate).localeCompare(String(b.WorkDate)));
  const perHour = Number(rate || rates[0]?.Amount || 0);
  const hours = lines.reduce((s, x) => s + (Number(x.Hours) || 0), 0);
  const total = Math.round(hours * perHour * 100) / 100;
  const number = nextNumber(all.invoices ?? []);
  const issued = today();
  const due = plusDays(issued, Number(c.PaymentTermsDays) || 30);
  const save = async () => {
    if (!lines.length || !perHour) return;
    try { localStorage.setItem(FROM, from); } catch { /* the name is typed again next time */ }
    const notes = lines.map((x) => `${x.WorkDate}  ${x.Description}  ${Number(x.Hours).toFixed(2)} h`).join('\n').slice(0, 9000);
    const made = addRecord('Invoices', { InvoiceNumber: number, ClientID: c.key, IssueDate: issued, DueDate: due, Subtotal: total, Total: total, AmountPaid: 0, Status: 'Draft', Notes: notes }, Date.now());
    if (made.bad.length) { say(t('frame.invoices.notMade')); return; }
    await library.change(made.changes);
    const rows = lines.map((x) => `<tr><td>${esc(x.WorkDate)}</td><td>${esc(x.Description)}</td><td class="n">${Number(x.Hours).toFixed(2)}</td><td class="n">${esc(usd(Number(x.Hours) * perHour))}</td></tr>`).join('');
    const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(t('frame.invoices.doc', { n: number }))}</title><style>body{font:14px/1.5 system-ui,sans-serif;max-width:760px;margin:40px auto;color:#111}table{width:100%;border-collapse:collapse}td,th{padding:6px;border-bottom:1px solid #ddd;text-align:left}.n{text-align:right}h1{margin:0 0 8px}</style>`
      + `<h1>${esc(t('frame.invoices.doc', { n: number }))}</h1><p>${esc(from)}</p><p>${esc(t('frame.invoices.billTo', { name: c.Name }))}${c.BillingEmail ? `<br>${esc(c.BillingEmail)}` : ''}</p>`
      + `<p>${esc(t('frame.invoices.dates', { issued: longDate(issued), due: longDate(due) }))}</p>`
      + `<table><thead><tr><th>${esc(t('frame.invoices.col.date'))}</th><th>${esc(t('frame.invoices.col.work'))}</th><th class="n">${esc(t('frame.invoices.col.hours'))}</th><th class="n">${esc(t('frame.invoices.col.amount'))}</th></tr></thead><tbody>${rows}</tbody>`
      + `<tfoot><tr><th colspan="3">${esc(t('frame.invoices.col.total', { hours: hours.toFixed(2), rate: usd(perHour) }))}</th><th class="n">${esc(usd(total))}</th></tr></tfoot></table></html>`;
    download(`${number}.html`, html, 'text/html');
    say(t('frame.invoices.made', { n: number, total: usd(total) }));
    close();
  };
  return (
    <>
      <div class="fr-toolgrid">
        <div class="fr-formfield">
          <label class="fr-label" for="fr-inv-client">{t('frame.invoices.f.ClientID')}</label>
          <select id="fr-inv-client" class="fr-input" value={c.key} onChange={(e) => setClient(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {withTime.map((x) => <option key={x.key} value={x.key}>{x.Name}</option>)}
          </select>
        </div>
        <div class="fr-formfield">
          <label class="fr-label" for="fr-inv-rate">{t('frame.invoices.rate')}</label>
          {rates.length > 0
            ? <select id="fr-inv-rate" class="fr-input" value={rate || String(rates[0].Amount)} onChange={(e) => setRate(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>{rates.map((r) => <option key={r.key} value={String(r.Amount)}>{`${r.Name}: ${usd(Number(r.Amount))}`}</option>)}</select>
            : <input id="fr-inv-rate" class="fr-input" inputMode="decimal" value={rate} onInput={(e) => setRate(/** @type {HTMLInputElement} */ (e.currentTarget).value.replace(/[^\d.]/g, ''))} />}
        </div>
        <div class="fr-formfield">
          <label class="fr-label" for="fr-inv-from">{t('frame.invoices.from')}</label>
          <input id="fr-inv-from" class="fr-input" maxLength={200} value={from} onInput={(e) => setFrom(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </div>
      </div>
      <Facts rows={[
        [t('frame.invoices.number'), number],
        [t('frame.invoices.unbilled', { n: lines.length }), `${hours.toFixed(2)} h`],
        [t('frame.invoices.dueOn'), longDate(due)],
        [t('frame.invoices.total'), usd(total), 'good'],
      ]} />
      {!lines.length && <Nothing text={t('frame.invoices.allBilled')} />}
      {lines.length > 0 && perHour > 0 && <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={save}><Icon name="file-check" />{t('frame.invoices.makeIt')}</button></p>}
      <p class="fr-hint">{t('frame.invoices.pdfHint')}</p>
    </>
  );
}

/** @param {ToolProps} p */
function Year({ all }) {
  useWords('invoices');
  const years = [...new Set([...(all.payments ?? []).map((r) => String(r.PaymentDate ?? '').slice(0, 4)), ...(all.expenses ?? []).map((r) => String(r.TransactionDate ?? '').slice(0, 4))])].filter((y) => /^\d{4}$/.test(y)).sort().reverse();
  const [year, setYear] = useState(years[0] ?? today().slice(0, 4));
  if (!years.length) return <Nothing text={t('frame.invoices.noYear')} />;
  const income = (all.payments ?? []).filter((r) => String(r.PaymentDate).startsWith(year)).reduce((s, r) => s + (Number(r.Amount) || 0), 0);
  /** @type {Map<string, number>} */ const lines = new Map();
  for (const r of (all.expenses ?? []).filter((x) => String(x.TransactionDate).startsWith(year))) {
    const k = r.ScheduleCLine ?? 'Other';
    lines.set(k, (lines.get(k) ?? 0) + Math.abs(Number(r.Amount) || 0));
  }
  const spent = [...lines.values()].reduce((a, b) => a + b, 0);
  const csv = () => {
    const out = [['Line', 'Amount'], ['Gross receipts (payments received)', income.toFixed(2)], ...[...lines].map(([k, v]) => [k, v.toFixed(2)]), ['Total expenses', spent.toFixed(2)], ['Net profit', (income - spent).toFixed(2)]];
    download(`seymour-business-${year}.csv`, out.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');
  };
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-inv-year">{t('frame.invoices.year')}</label>
        <select id="fr-inv-year" class="fr-input" value={year} onChange={(e) => setYear(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select>
      </div>
      <Facts heading={t('frame.invoices.summary', { year })} rows={[
        [t('frame.invoices.received'), usd(income)],
        ...[...lines].sort((a, b) => b[1] - a[1]).map(([k, v]) => /** @type {const} */ ([t('frame.invoices.lineSpent', { line: t(`frame.invoices.o.ScheduleCLine.${k}`) }), usd(v)])),
        [t('frame.invoices.spent'), usd(spent)],
        [t('frame.invoices.net'), usd(income - spent), income - spent < 0 ? 'bad' : 'good'],
      ]} />
      <p class="fr-hint">{t('frame.invoices.yearHint')}</p>
      <Links items={[help('irs_self_employed')]} />
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn" onClick={csv}><Icon name="download" />{t('frame.invoices.downloadCsv')}</button></p>
    </>
  );
}

/**
 * The next estimated-tax due date (IRS Form 1040-ES): April 15, June 15, September 15 and January 15
 * of the next year; one on a weekend moves to the Monday (a holiday moves it too; the IRS says which).
 * @param {string} from YYYY-MM-DD
 */
export function nextQuarterly(from) {
  const y = Number(from.slice(0, 4));
  const dates = [`${y - 1}-01-15`, `${y}-04-15`, `${y}-06-15`, `${y}-09-15`, `${y + 1}-01-15`, `${y + 1}-04-15`].map((d) => {
    const x = new Date(`${d}T12:00:00`);
    while (x.getDay() === 0 || x.getDay() === 6) x.setDate(x.getDate() + 1);
    return x.toISOString().slice(0, 10);
  });
  return /** @type {string} */ (dates.find((d) => d >= from));
}

/** @param {ToolProps} p */
function Quarterly({ all }) {
  useWords('invoices');
  const [bracket, setBracket] = useState('12');
  const now = today();
  const ytd = (all.payments ?? []).filter((r) => String(r.PaymentDate).startsWith(now.slice(0, 4))).reduce((s, r) => s + (Number(r.Amount) || 0), 0);
  const share = 0.9235 * 0.153 + Number(bracket) / 100;
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-inv-bracket">{t('frame.invoices.bracket')}</label>
        <select id="fr-inv-bracket" class="fr-input" value={bracket} onChange={(e) => setBracket(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          {['10', '12', '22', '24', '32', '35', '37'].map((b) => <option key={b} value={b}>{`${b}%`}</option>)}
        </select>
      </div>
      <Facts rows={[
        [t('frame.invoices.setAsidePct'), `${Math.round(share * 1000) / 10}%`, 'good'],
        [t('frame.invoices.receivedYtd'), usd(ytd)],
        [t('frame.invoices.setAsideYtd'), usd(Math.round(ytd * share))],
        [t('frame.invoices.nextDue'), longDate(nextQuarterly(now))],
      ]} />
      <p class="fr-hint">{t('frame.invoices.quarterlyHint')}</p>
      <Links items={[help('irs_self_employed')]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    make: { Sheet: Make, icon: 'file-check', uses: [] },
    year: { Sheet: Year, icon: 'chart-pie', uses: [] },
    quarterly: { Sheet: Quarterly, icon: 'piggy', uses: [] },
  },
};
