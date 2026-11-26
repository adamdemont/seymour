// What a task costs (5.3.4; the module research, Money top ideas 1 to 3, added November 26):
// a bill, a subscription or a renewal is a task with an amount. On a task's page, the amount
// and its currency, and for one that repeats, what it comes to a month and a year. Its
// repeats carry it on (db/v2/store.js repeatTask), so the ones done are the payments made.
// Home's Bills due widget (1.1.17) lists what's due in the next 30 days with the total.

import { useEffect, useState } from 'preact/hooks';
import { t, getFormatLocale } from '@core/catalog.js';
import { CURRENCIES, toMinor, plainAmount, moneyWords, perYear, perMonth } from '@core/money.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { href } from './router.js';
import { useWords } from './words.js';
import { pref } from './prefs.js';
import { days, dueWords, taskPath } from './tasks.js';

/** The currency a new amount starts in: yours, in Settings → Sections → Tasks. */
export const myCurrency = () => { const c = String(pref('tasks.currency') ?? 'USD'); return CURRENCIES.includes(c) ? c : 'USD'; };
/** An amount in words, as this device writes money. @param {number} minor @param {string} currency */
export const money = (minor, currency) => moneyWords(minor, currency, getFormatLocale());

/** The amount row on a task's page. @param {{ x: any }} props */
export function AmountRow({ x }) {
  const ready = useWords('money');
  const [text, setText] = useState('');
  const [currency, setCurrency] = useState(myCurrency());
  const [wrong, setWrong] = useState(false);
  useEffect(() => {
    setText(x.amount != null && x.currency ? plainAmount(x.amount, x.currency) : '');
    setCurrency(x.currency ?? myCurrency());
    setWrong(false);
  }, [x.key, x.amount, x.currency]);
  if (!ready) return null;
  const save = async (/** @type {string} */ value, /** @type {string} */ cur) => {
    const minor = value.trim() ? toMinor(value, cur) : null;
    if (value.trim() && minor == null) { setWrong(true); return; }
    setWrong(false);
    if (minor === (x.amount ?? null) && (minor == null || cur === x.currency)) return;
    // Read fresh, so the row is made once.
    const now = /** @type {any} */ (await library.query('tasks.item', { key: x.key }));
    await library.change(store.taskAmount(x.key, minor == null ? null : { minor, currency: cur }, Boolean(now?.hasAmount), Date.now()));
  };
  const year = x.amount != null && x.currency ? perYear(x.amount, x.repeat) : null;
  const month = x.amount != null && x.currency ? perMonth(x.amount, x.repeat) : null;
  return (
    <div class="fr-setrow fr-task-field">
      <span class="fr-setrow__text"><span class="fr-setrow__label" id="fr-task-amount">{t('frame.money.amount')}</span></span>
      <span class="fr-task-field__value fr-amount">
        <input class="fr-input fr-amount__box" inputMode="decimal" value={text} placeholder={t('frame.money.placeholder')} aria-labelledby="fr-task-amount"
          aria-invalid={wrong} aria-describedby={wrong ? 'fr-task-amount-wrong' : undefined}
          onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} onBlur={() => save(text, currency)}
          onKeyDown={(e) => { if (e.key === 'Enter') /** @type {HTMLInputElement} */ (e.currentTarget).blur(); }} />
        <select class="fr-select" value={currency} aria-label={t('frame.money.currency')}
          onChange={(e) => { const c = /** @type {HTMLSelectElement} */ (e.currentTarget).value; setCurrency(c); if (text.trim()) save(text, c); }}>
          {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {wrong && <span class="fr-hint" id="fr-task-amount-wrong">{t('frame.money.wrong')}</span>}
        {year != null && month != null && <span class="fr-hint">{t('frame.money.comesTo', { month: money(month, x.currency), year: money(year, x.currency) })}</span>}
      </span>
    </div>
  );
}

/** Totals by currency, in words: "$61.47" or "$40 + €9.99". @param {{ amount: number, currency: string }[]} rows */
function totals(rows) {
  /** @type {Map<string, number>} */ const by = new Map();
  for (const r of rows) by.set(r.currency, (by.get(r.currency) ?? 0) + r.amount);
  return [...by].map(([c, n]) => money(n, c)).join(' + ');
}

/** Home's Bills due (1.1.17): what's due in the next 30 days, the total, and the repeating ones a month. */
export function BillsDue() {
  const ready = useWords('money');
  const at = days();
  const until = at.today + 31 * 86_400_000;
  const rows = /** @type {any[] | undefined} */ (useQuery('tasks.amounts', { until }).result.value);
  if (!ready || !rows) return null;
  const due = rows.filter((r) => r.dueAt != null && until - r.dueAt > 0);
  const monthly = rows.filter((r) => r.repeat).map((r) => ({ amount: perMonth(r.amount, r.repeat) ?? 0, currency: r.currency }));
  if (!rows.length) return <p class="fr-wempty">{t('frame.money.widgetEmpty')}</p>;
  return (
    <>
      {due.length > 0 && (
        <ul class="fr-wlist">
          {due.slice(0, 8).map((r) => (
            <li key={r.key} class="fr-wrow">
              <a href={href(taskPath(r.key))}>
                <span class="fr-wrow__title">{r.title}</span>
                <span class="fr-rows__meta">{`${money(r.amount, r.currency)} · ${dueWords(r, at)}`}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <p class="fr-hint fr-bills__sum">
        {due.length ? t('frame.money.next30', { total: totals(due) }) : t('frame.money.noneSoon')}
        {monthly.length ? ` · ${t('frame.money.aMonth', { total: totals(monthly) })}` : ''}
      </p>
    </>
  );
}
