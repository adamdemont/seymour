// Import a bank file (Budget, December 16): a CSV file you downloaded from your bank's site, read
// on this device (core/bank-csv.js). Seymour guesses which column is which and shows the first
// rows as it reads them, so a wrong guess is plain before anything is saved; your choices are
// kept for that bank's layout (synced setting budget.files), so the next file is one click. A file
// imported twice adds only what's new; Undo sends what an import added to the Trash.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { parseCsv, headerRow, guessColumns, guessSpendingPositive, readRows, importChanges } from '@core/bank-csv.js';
import { isOfx, readOfx } from '@core/bank-ofx.js';
import { library, useQuery } from '../library.js';
import { pref, setPref } from '../prefs.js';
import { FormSheet, Field } from '../FormSheet.jsx';
import { say } from '../toast.jsx';
import { day, dollars, createdKey } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';

/** @typedef {import('@core/bank-csv.js').Columns} Columns */
/** @typedef {{ name: string, header: string[], body: string[][], c: Columns, spendingPositive: boolean, ofx?: boolean }} Loaded */

/** The biggest file read: years of transactions fit well under it. */
const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = ['Checking', 'Savings', 'Credit Card', 'Loan', 'Mortgage', 'Investment', 'Retirement', 'Cash', 'Other'];
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;

/** A file layout's name, from its header: the same bank's files share it. @param {string[]} header */
const layoutOf = (header) => header.join('|').toLowerCase().slice(0, 300);

/** @param {{ onClose: () => void }} props */
export function BankImport({ onClose }) {
  useWords('budget');
  const accounts = /** @type {{ key: string, name: string }[]} */ (useQuery('budget.accountNames').result.value ?? []);
  const [file, setFile] = useState(/** @type {Loaded | null} */ (null));
  const [problem, setProblem] = useState('');
  const [account, setAccount] = useState('');
  const [type, setType] = useState('Checking');
  const [busy, setBusy] = useState(false);

  const read = async (/** @type {Event} */ e) => {
    const f = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0];
    setProblem(''); setFile(null);
    if (!f) return;
    if (f.size > MAX_BYTES) { setProblem(t('frame.budget.imp.tooBig')); return; }
    const text = await f.text();
    // An OFX, QFX or QBO file says which is which, so there's nothing to pick.
    if (isOfx(text)) {
      const o = readOfx(text);
      if (!o.rows.length) { setProblem(t('frame.budget.imp.notCsv')); return; }
      setFile({ name: f.name, header: ['Date', 'Payee', 'Amount', 'ID'], body: o.rows.map((r) => [r.date, r.payee, r.amount, r.id]),
        c: { date: 0, payee: 1, amount: 2, id: 3, debit: -1, credit: -1 }, spendingPositive: false, ofx: true });
      if (!account && o.lastFour) {
        const suggested = o.bank ? t('frame.budget.imp.ofxName', { bank: o.bank, four: o.lastFour }) : t('frame.budget.imp.ofxNameNoBank', { four: o.lastFour });
        setAccount(accounts.find((a) => a.name.toLowerCase().endsWith(o.lastFour.toLowerCase()))?.name ?? suggested);
      }
      if (o.type) setType(o.type);
      return;
    }
    const rows = parseCsv(text);
    const h = headerRow(rows);
    const header = rows[h] ?? [];
    const body = rows.slice(h + 1);
    const kept = /** @type {Record<string, { c: Columns, spendingPositive: boolean, account?: string }>} */ (pref('budget.files') ?? {})[layoutOf(header)];
    const c = kept?.c ?? guessColumns(header);
    if (!body.length || header.length < 2) { setProblem(t('frame.budget.imp.notCsv')); return; }
    setFile({ name: f.name, header, body, c, spendingPositive: kept ? kept.spendingPositive : guessSpendingPositive(body, c.amount) });
    if (kept?.account && !account) setAccount(accounts.find((a) => a.key === kept.account)?.name ?? '');
  };

  const setCol = (/** @type {keyof Columns} */ k, /** @type {string} */ v) => file && setFile({ ...file, c: { ...file.c, [k]: Number(v) } });
  const parsed = file ? readRows(file.body, file.c, file.spendingPositive) : null;
  const name = account.trim().replace(/\s+/g, ' ').slice(0, 120);
  const found = accounts.find((a) => a.name.toLowerCase() === name.toLowerCase());
  const n = parsed?.rows.length ?? 0;

  const run = async () => {
    if (!file || !parsed || !n || !name) return;
    setBusy(true);
    const now = Date.now();
    const key = found?.key ?? createdKey('acct', name);
    /** @type {import('@db/v2/store.js').Change[]} */ const first = found ? [] : [{ o: 'put', t: 'Accounts', k: key, v: { Name: name, AccountType: type, TrashedAt: null, CreatedAt: now } }];
    const known = /** @type {any[]} */ (await library.query('budget.known'));
    const r = importChanges(parsed.rows, key, known, now);
    await library.change([...first, ...r.changes]);
    if (!file.ofx) {
      const files = /** @type {Record<string, unknown>} */ ({ ...(pref('budget.files') ?? {}) });
      files[layoutOf(file.header)] = { c: file.c, spendingPositive: file.spendingPositive, account: key };
      await setPref('budget.files', Object.fromEntries(Object.entries(files).slice(-20)));
    }
    const added = r.added.slice();
    say(t('frame.budget.imp.said', { n: added.length, sorted: r.sorted, same: r.same }),
      added.length ? () => library.change(added.map((k) => ({ o: 'set', t: 'Transactions', k, v: { TrashedAt: Date.now() } }))) : undefined,
      added.length ? t('frame.undo') : undefined);
    setBusy(false);
    onClose();
  };

  const cols = file ? [['-1', t('frame.budget.imp.none')], ...file.header.map((h, i) => [String(i), h || t('frame.budget.imp.column', { n: i + 1 })])] : [];
  /** A column's pick (a plain call, not a component, so a choice keeps its focus). @param {keyof Columns} k @param {string} label */
  const colPick = (k, label) => (
    <Field key={k} label={label}>
      <select class="fr-select" value={String(file?.c[k] ?? -1)} onChange={(e) => setCol(k, val(e))}>
        {cols.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </Field>
  );
  const dates = parsed?.rows.map((r) => r.date).sort() ?? [];

  return (
    <FormSheet open onClose={onClose} id="fr-budget-import" title={t('frame.budget.imp.title')} onSubmit={run}
      onClear={() => { setFile(null); setAccount(''); setProblem(''); }} busy={busy}
      submit={n ? t('frame.budget.imp.go', { n }) : t('frame.budget.import')} canSubmit={n > 0 && Boolean(name)}>
      <p class="fr-hint is-wide fr-budget__how">{t('frame.budget.imp.how')}</p>
      <Field label={t('frame.budget.imp.file')} hint={t('frame.budget.imp.fileHint')} wide>
        <input class="fr-input" type="file" accept=".csv,.txt,.ofx,.qfx,.qbo,text/csv,text/plain,application/x-ofx" onChange={read} />
      </Field>
      {problem && <p class="fr-hint fr-records__error" role="alert">{problem}</p>}
      <Field label={t('frame.budget.imp.account')} hint={found || !name ? t('frame.budget.imp.accountHint') : t('frame.budget.imp.newAccount')}>
        <input class="fr-input" type="text" list="fr-budget-accounts" value={account} autoComplete="off" maxLength={120} onInput={(e) => setAccount(val(e))} required />
        <datalist id="fr-budget-accounts">{accounts.map((a) => <option key={a.key} value={a.name} />)}</datalist>
      </Field>
      {name && !found && (
        <Field label={t('frame.budget.f.AccountType')}>
          <select class="fr-select" value={type} onChange={(e) => setType(val(e))}>
            {TYPES.map((x) => <option key={x} value={x}>{t(`frame.budget.o.AccountType.${x}`)}</option>)}
          </select>
        </Field>
      )}
      {file?.ofx && <p class="fr-hint is-wide">{t('frame.budget.imp.ofxRead')}</p>}
      {file && (
        <>
          {!file.ofx && colPick('date', t('frame.budget.imp.date'))}
          {!file.ofx && colPick('payee', t('frame.budget.imp.payee'))}
          {!file.ofx && colPick('amount', t('frame.budget.imp.amount'))}
          {0 > file.c.amount && colPick('debit', t('frame.budget.imp.debit'))}
          {0 > file.c.amount && colPick('credit', t('frame.budget.imp.credit'))}
          {!file.ofx && file.c.amount >= 0 && (
            <label class="fr-check fr-formfield is-wide">
              <input type="checkbox" checked={file.spendingPositive} onChange={(e) => setFile({ ...file, spendingPositive: /** @type {HTMLInputElement} */ (e.currentTarget).checked })} />
              <span>{t('frame.budget.imp.positive')}<span class="fr-hint fr-records__checkhint">{t('frame.budget.imp.positiveHint')}</span></span>
            </label>
          )}
          <div class="is-wide fr-budget__preview">
            <p class="fr-hint" role="status">
              {n ? t('frame.budget.imp.found', { n, from: day(dates[0]), to: day(dates[dates.length - 1]) }) : t('frame.budget.imp.nothing')}
              {parsed && parsed.skipped > 0 && ` ${t('frame.budget.imp.skipped', { n: parsed.skipped })}`}
            </p>
            {n > 0 && (
              <table class="fr-budget__table">
                <caption class="sy-visually-hidden">{t('frame.budget.imp.preview')}</caption>
                <thead><tr><th scope="col">{t('frame.budget.imp.date')}</th><th scope="col">{t('frame.budget.imp.payee')}</th><th scope="col">{t('frame.budget.imp.amount')}</th></tr></thead>
                <tbody>
                  {parsed?.rows.slice(0, 5).map((r, i) => (
                    <tr key={i}><td>{day(r.date)}</td><td>{r.payee}</td><td class="fr-num">{t(0 > r.amount ? 'frame.budget.spent' : 'frame.budget.cameIn', { amount: dollars(Math.abs(r.amount)) })}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </FormSheet>
  );
}
