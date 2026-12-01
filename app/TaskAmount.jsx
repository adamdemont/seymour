// What a task costs (5.3.4; the module research, Money top ideas 1 to 3, added November 26):
// a bill, a subscription or a renewal is a task with an amount. On a task's page, the amount
// and its currency, and for one that repeats, what it comes to a month and a year. Its
// repeats carry it on (db/v2/store.js repeatTask), so the ones done are the payments made.
// Home's Bills due widget (1.1.17) lists what's due in the next 30 days with the total.
// A free trial (5.3.5; Money top idea 3), from Bills due or Tasks: what it is, when the trial
// ends, what it costs after and how to cancel, made a task to keep or cancel it two days
// before, with the amount and the cancel link, so it's decided before it's charged.

import { useEffect, useState } from 'preact/hooks';
import { formatDate } from '@core/time.js';
import { t, getFormatLocale } from '@core/catalog.js';
import { CURRENCIES, toMinor, plainAmount, moneyWords, perYear, perMonth } from '@core/money.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { href, navigate } from './router.js';
import { useWords } from './words.js';
import { pref } from './prefs.js';
import { days, dueWords, taskPath, dayStart, defaultReminders } from './tasks.js';
import { say } from './toast.jsx';
import { FormSheet, Field } from './FormSheet.jsx';
import { Icon } from './Icon.jsx';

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

/** Home's Bills due (1.1.17): what's due within a month, the total, and the repeating ones a month. */
export function BillsDue() {
  const ready = useWords('money');
  const at = days();
  // Through the same day next month, so a monthly bill just paid still shows in a 31-day month (it hid for a day as "next 30 days").
  const d = new Date(at.today);
  const until = new Date(d.getFullYear(), d.getMonth() + 1, d.getDate() + 1).getTime();
  const rows = /** @type {any[] | undefined} */ (useQuery('tasks.amounts', { until }).result.value);
  if (!ready || !rows) return null;
  const due = rows.filter((r) => r.dueAt != null && until - r.dueAt > 0);
  const monthly = rows.filter((r) => r.repeat).map((r) => ({ amount: perMonth(r.amount, r.repeat) ?? 0, currency: r.currency }));
  if (!rows.length) return <><p class="fr-wempty">{t('frame.money.widgetEmpty')}</p><AddTrial quiet /></>;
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
      <AddTrial quiet />
    </>
  );
}

const DAY = 86_400_000;
const AFTER = /** @type {const} */ (['FREQ=MONTHLY', 'FREQ=YEARLY', '']);

/**
 * The task a free trial makes: keep or cancel it, due two days before the trial ends (today
 * if that's sooner), with what it costs after and how to cancel. Pure, for its tests.
 * @param {{ name: string, ends: string, minor: number | null, currency: string, rule: string, cancel: string, today: number, endsWords: string, afterWords: string, words: (key: string, v?: any) => string }} p
 */
export function trialTask(p) {
  const end = dayStart(p.ends) ?? p.today;
  const dueAt = Math.max(p.today, end - 2 * DAY);
  const notes = p.minor != null ? p.words('frame.money.trial.notesCost', { day: p.endsWords, after: p.afterWords }) : p.words('frame.money.trial.notes', { day: p.endsWords });
  const url = p.cancel.trim();
  return {
    title: p.words('frame.money.trial.task', { name: p.name.trim() }),
    dueAt,
    notes,
    amount: p.minor != null ? { minor: p.minor, currency: p.currency } : null,
    webLinks: /^https?:\/\/\S+$/i.test(url) ? [{ title: p.words('frame.money.trial.cancelLink', { name: p.name.trim() }), url }] : [],
  };
}

/**
 * Add a free trial: a form over the screen. Its words load with it.
 * @param {{ open: boolean, onClose: () => void }} props
 */
export function TrialForm({ open, onClose }) {
  const ready = useWords('money');
  const [name, setName] = useState('');
  const [ends, setEnds] = useState('');
  const [cost, setCost] = useState('');
  const [currency, setCurrency] = useState(myCurrency());
  const [rule, setRule] = useState('FREQ=MONTHLY');
  const [cancel, setCancel] = useState('');
  const [busy, setBusy] = useState(false);
  if (!ready) return null;
  const minor = cost.trim() ? toMinor(cost, currency) : null;
  const can = Boolean(name.trim() && /^\d{4}-\d{2}-\d{2}$/.test(ends) && (!cost.trim() || minor != null));
  const reset = () => { setName(''); setEnds(''); setCost(''); setCancel(''); setRule('FREQ=MONTHLY'); };
  const add = async () => {
    if (!can) return;
    setBusy(true);
    const now = Date.now();
    const at = days();
    const endsWords = formatDate({ weekday: 'long', month: 'long', day: 'numeric' }, new Date(dayStart(ends) ?? at.today));
    const afterWords = minor != null ? t(`frame.money.trial.every.${rule || 'once'}`, { amount: money(minor, currency) }) : '';
    const x = trialTask({ name, ends, minor, currency, rule, cancel, today: at.today, endsWords, afterWords, words: t });
    const made = store.addTask({ title: x.title, notes: x.notes, dueAt: x.dueAt, now });
    const changes = [...made.changes];
    if (x.webLinks.length) changes.push(...store.editTask(made.key, { webLinks: x.webLinks }, now));
    if (defaultReminders()) changes.push(...store.editTask(made.key, { reminders: defaultReminders() }, now));
    if (x.amount) changes.push(...store.taskAmount(made.key, x.amount, false, now));
    await library.change(changes);
    setBusy(false);
    reset();
    onClose();
    say(t('frame.money.trial.added', { when: dueWords({ dueAt: x.dueAt }, at) }), () => navigate(taskPath(made.key)), t('frame.money.trial.open'));
  };
  return (
    <FormSheet open={open} onClose={onClose} id="fr-trialform" title={t('frame.money.trial.title')} onSubmit={add} onClear={reset}
      submit={t('frame.money.trial.submit')} canSubmit={can} busy={busy}>
      <Field label={t('frame.money.trial.name')} wide>
        <input class="fr-input" type="text" value={name} placeholder={t('frame.money.trial.namePlaceholder')} autoComplete="off" onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </Field>
      <Field label={t('frame.money.trial.ends')}>
        <input class="fr-input" type="date" value={ends} onInput={(e) => setEnds(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </Field>
      <Field label={t('frame.money.trial.cost')} hint={cost.trim() && minor == null ? t('frame.money.wrong') : undefined}>
        <span class="fr-amount">
          <input class="fr-input fr-amount__box" inputMode="decimal" value={cost} placeholder={t('frame.money.placeholder')} onInput={(e) => setCost(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          <select class="fr-select" value={currency} aria-label={t('frame.money.currency')} onChange={(e) => setCurrency(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </span>
      </Field>
      <Field label={t('frame.money.trial.after')}>
        <select class="fr-select" value={rule} onChange={(e) => setRule(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          {AFTER.map((r) => <option key={r} value={r}>{t(`frame.money.trial.afterOption.${r || 'once'}`)}</option>)}
        </select>
      </Field>
      <Field label={t('frame.money.trial.cancel')} wide hint={t('frame.money.trial.cancelHint')}>
        <input class="fr-input" type="url" value={cancel} placeholder="https://" autoComplete="off" onInput={(e) => setCancel(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </Field>
      <p class="fr-hint fr-formfield is-wide">{t('frame.money.trial.how')}</p>
    </FormSheet>
  );
}

/** The button that opens it, with the form. @param {{ quiet?: boolean }} props */
export function AddTrial({ quiet = false }) {
  const ready = useWords('money');
  const [open, setOpen] = useState(false);
  if (!ready) return null;
  return (
    <>
      <button type="button" class={`fr-btn ${quiet ? 'fr-btn--quiet' : ''}`} onClick={() => setOpen(true)}><Icon name="plus" />{t('frame.money.trial.add')}</button>
      <TrialForm open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** The Bills list's totals (5.3.4): what the repeating ones come to, and what was paid this month. */
export function BillTotals() {
  const ready = useWords('money');
  const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
  const rows = /** @type {any[]} */ (useQuery('tasks.billTotals', { since: month.getTime() }).result.value ?? []);
  if (!ready || !rows.length) return null;
  const repeating = rows.filter((r) => r.repeat && r.status !== 'Done');
  const paid = rows.filter((r) => r.status === 'Done');
  const monthly = repeating.map((r) => ({ amount: perMonth(r.amount, r.repeat) ?? 0, currency: r.currency }));
  const yearly = repeating.map((r) => ({ amount: perYear(r.amount, r.repeat) ?? 0, currency: r.currency }));
  const parts = [
    repeating.length ? t('frame.money.totals', { month: totals(monthly), year: totals(yearly) }) : '',
    paid.length ? t('frame.money.paidThisMonth', { total: totals(paid) }) : '',
  ].filter(Boolean);
  return parts.length ? <p class="fr-hint fr-bills__totals" role="status">{parts.join(' · ')}</p> : null;
}
