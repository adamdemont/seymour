// Bills (Finances; modules redesign, December 15; prototype "Bills"): the bills and
// subscriptions you pay, on commons RecurringTransactions. No bank login: you add each once
// and Seymour keeps the dates. Tabs Upcoming (soonest first, with what's due this week and
// what it all costs a month), Subscriptions (what they cost a month and a year, price changes
// coming, a reminder to decide before one renews) and Canceled.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as bills from '@db/v2/store-bills.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';
import { FormSheet, Field } from '../FormSheet.jsx';
import { say } from '../toast.jsx';
import { restoreRow } from '../trash.js';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { route } from '../router.js';
import { ModuleTabs } from '../ModuleTabs.jsx';
import { EditTable, useView } from '../EditTable.jsx';
import { repeating } from '@core/repeating.js';
import { pref, setPref } from '../prefs.js';

/** @typedef {{ key: string, payee: string, type: string, amount: number, variable: number, frequency: string, due: string, autopay: number, active: number, notes: string | null, newAmount: number | null, newAmountDate: string | null }} Bill */

const TABS = /** @type {const} */ (['upcoming', 'subscriptions', 'canceled']);
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dayNumber = (/** @type {string} */ d) => Math.round(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 86_400_000);
/** Days from today to a date (negative = past). @param {string} d */
const daysTo = (d) => dayNumber(d) - dayNumber(today());
/** Within the next week, or late. @param {number} n */
const thisWeek = (n) => !(n > 7);
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const cash = (/** @type {number} */ n) => usd.format(Math.abs(n));
/** "Dec 28", or "Feb 14, 2027" for another year. @param {string} d */
const shortDate = (d) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(y === new Date().getFullYear() ? {} : { year: 'numeric' }) });
};
/** "Due today", "In 3 days", "2 days late". @param {string} d */
const dueWords = (d) => { const n = daysTo(d); return n === 0 ? t('frame.bills.dueToday') : n < 0 ? t('frame.bills.late', { n: -n }) : t('frame.bills.inDays', { n }); };

export function BillsScreen() {
  const ready = useWords('bills');
  const rows = /** @type {Bill[] | null} */ (useQuery('bills.list').result.value ?? null);
  const [adding, setAdding] = useState(false);
  const [view, setView] = useView('bills');
  const tab = /** @type {typeof TABS[number]} */ (TABS.find((x) => x === route.value.params.tab) ?? 'upcoming');
  if (!ready || rows === null) return <div class="fr-screen fr-resume fr-g-finances" />;
  const active = rows.filter((b) => b.active);
  const subs = active.filter((b) => b.type === 'Subscription');
  const canceled = rows.filter((b) => !b.active);
  const monthly = active.reduce((s, b) => s + bills.costs(b.amount, b.frequency).month, 0);
  const counts = { upcoming: active.length, subscriptions: subs.length, canceled: canceled.length };
  return (
    <div class="fr-screen fr-resume fr-g-finances">
      <ScreenHead title={t('frame.section.bills')} sub={active.length ? t('frame.bills.sub', { amount: cash(monthly) }) : t('frame.bills.subEmpty')}
        actions={<button type="button" class="fr-btn fr-btn--primary" onClick={() => setAdding(true)}><Icon name="plus" />{t('frame.bills.add')}</button>} />
      <ModuleTabs base="/bills" module="bills" label={t('frame.section.bills')} current={tab}
        tabs={TABS.map((id) => ({ id, label: t(`frame.bills.tab.${id}`), n: counts[id] }))} view={{ value: view, onChange: setView }} />
      <BillForm key={tab} open={adding} bill={null} type={tab === 'subscriptions' ? 'Subscription' : 'Bill'} onClose={() => setAdding(false)} />
      {view === 'table' && (tab === 'upcoming' ? active : tab === 'subscriptions' ? subs : canceled).length > 0
        ? <BillsTable rows={tab === 'upcoming' ? active : tab === 'subscriptions' ? subs : canceled} label={t(`frame.bills.tab.${tab}`)} />
        : <>
          {tab !== 'canceled' && <Found have={rows} type={tab === 'subscriptions' ? 'Subscription' : null} />}
          {tab === 'upcoming' && <Upcoming rows={active} monthly={monthly} />}
          {tab === 'subscriptions' && <Subscriptions rows={subs} />}
        </>}
      {tab === 'canceled' && view !== 'table' && (canceled.length ? <ul class="fr-resume__list">{canceled.map((b) => <BillRow key={b.key} b={b} />)}</ul>
        : <Empty title={t('frame.bills.empty.canceled.title')} text={t('frame.bills.empty.canceled.text')} />)}
    </div>
  );
}

/**
 * Repeating payments in the bank files Budget imported that aren't bills yet (core/repeating.js):
 * each one added with a tap (with Undo), or set aside for good with Not a bill.
 * @param {{ have: Bill[], type: string | null }} props
 */
function Found({ have, type }) {
  const txs = /** @type {{ payee: string, date: string, amount: number }[] | null} */ (useQuery('bills.repeating').result.value ?? null);
  const [open, setOpen] = useState(true);
  if (!txs?.length) return null;
  const notBills = /** @type {string[]} */ (pref('bills.notBills') ?? []);
  const found = repeating(txs, have, notBills, today()).filter((r) => !type || type !== 'Subscription' || !r.variable);
  if (!found.length) return null;
  const add = (/** @type {import('@core/repeating.js').Repeating} */ r, /** @type {string} */ as) => {
    const made = bills.addBill({ payee: r.payee, type: as, amount: r.amount, variable: r.variable, frequency: r.frequency, due: r.due, autopay: false }, Date.now());
    library.change(made.changes);
    say(t('frame.bills.found.added', { name: r.payee }), () => library.change(bills.trashBill(made.key, Date.now())), t('frame.undo'));
  };
  const no = (/** @type {import('@core/repeating.js').Repeating} */ r) => {
    setPref('bills.notBills', [...notBills, r.key].slice(-300));
    say(t('frame.bills.found.dismissed', { name: r.payee }), () => setPref('bills.notBills', notBills), t('frame.undo'));
  };
  return (
    <section class="fr-bills__found" aria-labelledby="fr-bills-found">
      <div class="fr-bills__foundHead">
        <h2 id="fr-bills-found" class="fr-bills__foundTitle"><Icon name="search" />{t('frame.bills.found.title', { n: found.length })}</h2>
        <button type="button" class="fr-btn fr-btn--quiet" aria-expanded={open} onClick={() => setOpen(!open)}>{t(open ? 'frame.bills.found.hide' : 'frame.bills.found.show')}</button>
      </div>
      {open && <p class="fr-hint">{t('frame.bills.found.how')}</p>}
      {open && (
        <ul class="fr-resume__list">
          {found.slice(0, 12).map((r) => (
            <li key={r.key} class="fr-resume__row">
              <div>
                <div class="fr-resume__name">{r.payee}</div>
                <div class="fr-resume__meta">{t('frame.bills.found.meta', { n: r.times, last: shortDate(r.last), next: shortDate(r.due) })}</div>
              </div>
              <div class="fr-bills__amount">
                <b class="fr-num">{r.variable ? t('frame.bills.about', { amount: cash(r.amount) }) : cash(r.amount)}</b>
                <div class="fr-resume__meta">{t(`frame.bills.each.${r.frequency}`)}</div>
              </div>
              <div class="fr-resume__acts">
                <button type="button" class="fr-btn fr-btn--primary" onClick={() => add(r, type ?? 'Bill')} aria-label={t(type ? 'frame.bills.found.addSubLabel' : 'frame.bills.found.addLabel', { name: r.payee })}><Icon name="plus" />{t(type ? 'frame.bills.found.addSub' : 'frame.bills.found.add')}</button>
                {!type && <button type="button" class="fr-btn" onClick={() => add(r, 'Subscription')} aria-label={t('frame.bills.found.addSubLabel', { name: r.payee })}>{t('frame.bills.found.addSub')}</button>}
                <button type="button" class="fr-btn fr-btn--quiet" onClick={() => no(r)} aria-label={t('frame.bills.found.noLabel', { name: r.payee })}>{t('frame.bills.found.no')}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** @param {{ label: string, value: string, note?: string }} props */
function Stat({ label, value, note }) {
  return <div class="fr-bills__stat"><div class="fr-bills__statLabel">{label}</div><div class="fr-bills__statValue fr-num">{value}</div>{note && <div class="fr-resume__meta">{note}</div>}</div>;
}

/** @param {{ rows: Bill[], monthly: number }} props */
function Upcoming({ rows, monthly }) {
  if (!rows.length) return <Empty title={t('frame.bills.empty.upcoming.title')} text={t('frame.bills.empty.upcoming.text')} />;
  const week = rows.filter((b) => thisWeek(daysTo(b.due)));
  const yourself = week.filter((b) => !b.autopay).length;
  return (
    <>
      <div class="fr-bills__stats">
        <Stat label={t('frame.bills.stat.week')} value={cash(week.reduce((s, b) => s + b.amount, 0))}
          note={week.length ? t('frame.bills.stat.weekNote', { n: week.length, yourself }) : t('frame.bills.stat.weekNone')} />
        <Stat label={t('frame.bills.stat.month')} value={cash(monthly)} note={t('frame.bills.stat.monthNote')} />
        <Stat label={t('frame.bills.stat.autopay')} value={t('frame.bills.stat.autopayValue', { n: rows.filter((b) => b.autopay).length, of: rows.length })} />
      </div>
      <ul class="fr-resume__list">{rows.map((b) => <BillRow key={b.key} b={b} />)}</ul>
    </>
  );
}

/** @param {{ rows: Bill[] }} props */
function Subscriptions({ rows }) {
  if (!rows.length) return <Empty title={t('frame.bills.empty.subscriptions.title')} text={t('frame.bills.empty.subscriptions.text')} />;
  const sum = rows.reduce((s, b) => { const c = bills.costs(b.amount, b.frequency); return { month: s.month + c.month, year: s.year + c.year }; }, { month: 0, year: 0 });
  return (
    <>
      <div class="fr-bills__stats">
        <Stat label={t('frame.bills.stat.subs')} value={String(rows.length)} />
        <Stat label={t('frame.bills.stat.perMonth')} value={cash(sum.month)} />
        <Stat label={t('frame.bills.stat.perYear')} value={cash(sum.year)} />
      </div>
      <ul class="fr-resume__list">{rows.map((b) => <BillRow key={b.key} b={b} subs />)}</ul>
    </>
  );
}

/** @param {{ b: Bill, subs?: boolean }} props */
function BillRow({ b, subs = false }) {
  const [editing, setEditing] = useState(false);
  const paid = () => {
    const r = bills.markPaid({ key: b.key, due: b.due, frequency: b.frequency, amount: b.amount, newAmount: b.newAmount, newAmountDate: b.newAmountDate });
    library.change(r.changes);
    say(t('frame.bills.paid', { name: b.payee, date: shortDate(r.due) }), () => library.change(r.undo), t('frame.undo'));
  };
  const decide = () => {
    const [y, m, d] = b.due.split('-').map(Number);
    const dueAt = new Date(y, m - 1, d - 3).getTime();
    library.change(store.addTask({ title: t('frame.bills.decideTask', { name: b.payee }), dueAt: Math.max(dueAt, Date.now()), now: Date.now() }).changes);
    say(t('frame.bills.decideAdded', { name: b.payee }));
  };
  const each = t(`frame.bills.each.${b.frequency}`);
  const meta = [
    b.active ? (subs ? t('frame.bills.renews', { date: shortDate(b.due) }) : t('frame.bills.due', { date: shortDate(b.due) })) : t('frame.bills.stopped'),
    b.autopay ? t('frame.bills.autopay') : t('frame.bills.payYourself'),
    b.notes ?? '',
  ].filter(Boolean);
  return (
    <li class="fr-resume__row">
      <div>
        <div class="fr-resume__name">
          {b.payee}
          {b.newAmount !== null && b.newAmountDate && <span class="fr-chip fr-chip--static is-warn fr-bills__up">{t('frame.bills.goingUp', { amount: cash(b.newAmount), date: shortDate(b.newAmountDate) })}</span>}
        </div>
        <div class="fr-resume__meta">{meta.join(' · ')}</div>
      </div>
      <div class="fr-bills__amount">
        <b class="fr-num">{b.variable ? t('frame.bills.about', { amount: cash(b.amount) }) : cash(b.amount)}</b>
        <div class="fr-resume__meta">{each}</div>
        {b.active ? <div class={`fr-resume__meta ${daysTo(b.due) < 0 ? 'fr-bills__late' : ''}`}>{dueWords(b.due)}</div> : null}
      </div>
      <div class="fr-resume__acts">
        {b.active ? <button type="button" class="fr-btn fr-btn--primary" onClick={paid} aria-label={t('frame.bills.markPaidLabel', { name: b.payee })}><Icon name="done" />{t('frame.bills.markPaid')}</button> : null}
        {b.active && subs ? <button type="button" class="fr-btn" onClick={decide} aria-label={t('frame.bills.decideLabel', { name: b.payee })}><Icon name="calendar-clock" />{t('frame.bills.decide')}</button> : null}
        <button type="button" class="fr-btn" onClick={() => setEditing(true)} aria-label={t('frame.bills.changeLabel', { name: b.payee })}><Icon name="edit" />{t('frame.bills.change')}</button>
        {b.active
          ? <ConfirmButton label={t(b.type === 'Subscription' ? 'frame.bills.cancel' : 'frame.bills.stop')} confirm={t('frame.bills.cancelConfirm')} onConfirm={() => {
            library.change(bills.setActive(b.key, false));
            say(t('frame.bills.canceled', { name: b.payee }), () => library.change(bills.setActive(b.key, true)), t('frame.undo'));
          }} />
          : <button type="button" class="fr-btn" onClick={() => { library.change(bills.setActive(b.key, true)); say(t('frame.bills.restarted', { name: b.payee })); }}><Icon name="restart" />{t('frame.bills.restart')}</button>}
        {!b.active && <ConfirmButton icon="trash" label={t('frame.bills.remove')} confirm={t('frame.bills.removeConfirm')} onConfirm={() => {
          library.change(bills.trashBill(b.key, Date.now()));
          say(t('frame.bills.removed', { name: b.payee }), () => restoreRow('RecurringTransactions', b.key), t('frame.undo'));
        }} />}
      </div>
      {editing && <BillForm open bill={b} type={b.type} onClose={() => setEditing(false)} />}
    </li>
  );
}

/** A bill as the form and the table write it: amounts as you'd say them, not signed. @param {Bill} b */
const plain = (b) => ({ payee: b.payee, type: b.type, amount: Math.abs(b.amount), variable: !!b.variable, frequency: b.frequency, due: b.due, autopay: !!b.autopay,
  notes: b.notes, newAmount: b.newAmount != null ? Math.abs(b.newAmount) : null, newAmountDate: b.newAmountDate });

/** The table's columns (app/EditTable.jsx). @type {import('../EditTable.jsx').Column<Bill>[]} */
const COLUMNS = [
  { id: 'payee', label: '', type: 'text', get: (b) => b.payee, required: true, maxLength: 200 },
  { id: 'amount', label: '', type: 'money', get: (b) => Math.abs(b.amount), show: (_, v) => (typeof v === 'number' ? cash(v) : ''), required: true, min: 0, max: 1e8 },
  { id: 'frequency', label: '', type: 'select', get: (b) => b.frequency, required: true, show: (_, v) => t(`frame.bills.freq.${v}`) },
  { id: 'due', label: '', type: 'date', get: (b) => b.due, required: true, show: (_, v) => (typeof v === 'string' ? shortDate(v) : '') },
  { id: 'type', label: '', type: 'select', get: (b) => b.type, required: true, show: (_, v) => t(`frame.bills.type.${v}`) },
  { id: 'autopay', label: '', type: 'check', get: (b) => b.autopay },
  { id: 'notes', label: '', type: 'text', get: (b) => b.notes, maxLength: 2000 },
];

/** Bills as a table you change in place. @param {{ rows: Bill[], label: string }} props */
function BillsTable({ rows, label }) {
  const words = /** @type {Record<string, string>} */ ({ payee: 'frame.bills.payee', amount: 'frame.bills.col.amount', frequency: 'frame.bills.frequency', due: 'frame.bills.col.due',
    type: 'frame.bills.kind', autopay: 'frame.bills.col.autopay', notes: 'frame.bills.col.notes' });
  const columns = COLUMNS.map((c) => ({ ...c, label: t(words[c.id]),
    options: c.id === 'frequency' ? bills.FREQUENCIES.map((x) => /** @type {[string, string]} */ ([x, t(`frame.bills.freq.${x}`)]))
      : c.id === 'type' ? bills.BILL_TYPES.map((x) => /** @type {[string, string]} */ ([x, t(`frame.bills.type.${x}`)])) : undefined }));
  return <EditTable label={label} rows={rows} rowKey={(b) => b.key} rowName={(b) => b.payee} columns={columns}
    save={(b, patch) => bills.editBill(b.key, { ...plain(b), ...patch, autopay: 'autopay' in patch ? !!patch.autopay : !!b.autopay })} />;
}

/** Add or change a bill. @param {{ open: boolean, bill: Bill | null, type: string, onClose: () => void }} props */
function BillForm({ open, bill, type: startType, onClose }) {
  const [payee, setPayee] = useState(bill?.payee ?? '');
  const [type, setType] = useState(bill?.type ?? startType);
  const [amount, setAmount] = useState(bill ? String(Math.abs(bill.amount)) : '');
  const [variable, setVariable] = useState(!!bill?.variable);
  const [frequency, setFrequency] = useState(bill?.frequency ?? 'Monthly');
  const [due, setDue] = useState(bill?.due ?? '');
  const [autopay, setAutopay] = useState(bill ? !!bill.autopay : startType === 'Subscription');
  const [notes, setNotes] = useState(bill?.notes ?? '');
  const [newAmount, setNewAmount] = useState(bill?.newAmount != null ? String(Math.abs(bill.newAmount)) : '');
  const [newAmountDate, setNewAmountDate] = useState(bill?.newAmountDate ?? '');
  const reset = () => { setPayee(''); setType(startType); setAmount(''); setVariable(false); setFrequency('Monthly'); setDue(''); setAutopay(startType === 'Subscription'); setNotes(''); setNewAmount(''); setNewAmountDate(''); };
  const n = Number(amount);
  const ok = !!payee.trim() && amount !== '' && Number.isFinite(n) && n >= 0 && /^\d{4}-\d{2}-\d{2}$/.test(due);
  const save = () => {
    const b = { payee, type, amount: n, variable, frequency, due, autopay, notes, newAmount: newAmount ? Number(newAmount) : null, newAmountDate: newAmountDate || null };
    if (bill) library.change(bills.editBill(bill.key, b));
    else library.change(bills.addBill(b, Date.now()).changes);
    say(t(bill ? 'frame.bills.saved' : 'frame.bills.added', { name: payee.trim() }));
    if (!bill) reset();
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id={bill ? `fr-bill-${bill.key}` : 'fr-billform'} title={bill ? t('frame.bills.changeTitle', { name: bill.payee }) : t('frame.bills.add')}
      onSubmit={save} onClear={reset} submit={t(bill ? 'frame.bills.save' : 'frame.bills.addIt')} canSubmit={ok}>
      <Field label={t('frame.bills.payee')} wide><input class="fr-input" type="text" value={payee} maxLength={200} required autoComplete="off" placeholder={t('frame.bills.payeePlaceholder')} onInput={(e) => setPayee(val(e))} /></Field>
      <Field label={t('frame.bills.kind')}>
        <select class="fr-select" value={type} onChange={(e) => setType(val(e))}>{bills.BILL_TYPES.map((x) => <option key={x} value={x}>{t(`frame.bills.type.${x}`)}</option>)}</select>
      </Field>
      <Field label={t('frame.bills.amount')} hint={t('frame.bills.amountHelp')}>
        <input class="fr-input" type="number" inputMode="decimal" min="0" step="0.01" value={amount} required onInput={(e) => setAmount(val(e))} />
      </Field>
      <Field label={t('frame.bills.frequency')}>
        <select class="fr-select" value={frequency} onChange={(e) => setFrequency(val(e))}>{bills.FREQUENCIES.map((x) => <option key={x} value={x}>{t(`frame.bills.freq.${x}`)}</option>)}</select>
      </Field>
      <Field label={t('frame.bills.nextDue')}><input class="fr-input" type="date" value={due} required onInput={(e) => setDue(val(e))} /></Field>
      <label class="fr-check"><input type="checkbox" checked={autopay} onChange={(e) => setAutopay(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} /> {t('frame.bills.autopayLabel')}</label>
      <label class="fr-check"><input type="checkbox" checked={variable} onChange={(e) => setVariable(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} /> {t('frame.bills.variableLabel')}</label>
      <Field label={t('frame.bills.notes')} wide><input class="fr-input" type="text" value={notes} maxLength={2000} autoComplete="off" placeholder={t('frame.bills.notesPlaceholder')} onInput={(e) => setNotes(val(e))} /></Field>
      <Field label={t('frame.bills.newAmount')} hint={t('frame.bills.newAmountHelp')}>
        <input class="fr-input" type="number" inputMode="decimal" min="0" step="0.01" value={newAmount} onInput={(e) => setNewAmount(val(e))} />
      </Field>
      {newAmount && <Field label={t('frame.bills.newAmountDate')}><input class="fr-input" type="date" value={newAmountDate} onInput={(e) => setNewAmountDate(val(e))} /></Field>}
    </FormSheet>
  );
}
