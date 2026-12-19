// Liabilities (Finances; Round 3, December 17, Adam’s notes): what you owe, as Accounts (credit
// cards, loans, mortgages, the commons table Banking uses) with their terms in LoanDetails, a payoff
// plan comparing highest-rate-first with smallest-balance-first, and credit card utilization.
// LoanDetails is Seymour’s own until commons has it.

import { t } from '@core/catalog.js';
import { RecordsScreen, dollars } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { useState } from 'preact/hooks';
import { payoff } from '../payoff.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'Federal Student Aid: Loan Simulator', url: 'https://studentaid.gov/loan-simulator/', about: 'Compare federal student loan repayment plans, including ones based on your income.' },
  { name: 'Public Service Loan Forgiveness', url: 'https://studentaid.gov/manage-loans/forgiveness-cancellation/public-service', about: 'Federal loans forgiven after 10 years of payments while working for government or a nonprofit.' },
  { name: 'NFCC nonprofit credit counseling', url: 'https://www.nfcc.org/', about: 'Free or low-cost help from a certified counselor, including debt management plans.' },
  { name: 'HUD housing counselors', url: 'https://www.hud.gov/findacounselor', about: 'Free help if you’re behind on your mortgage or rent.' },
  { name: 'CFPB: Debt collection', url: 'https://www.consumerfinance.gov/consumer-tools/debt-collection/', about: 'Your rights with debt collectors, and letters to send them.' },
];

/** The free help list. */
function Resources() {
  return (
    <ul class="fr-resume__list fr-r3res">
      {RESOURCES.map((x) => (
        <li key={x.url} class="fr-resume__row">
          <a class="fr-r3res__name" href={x.url} target="_blank" rel="noopener noreferrer">{x.name}<Icon name="ext" /></a>
          <p class="fr-muted">{x.about}</p>
        </li>
      ))}
    </ul>
  );
}

/** The debts with what the plan needs: balance, APR from the account, minimum. @param {{ [tab: string]: any[] }} all */
function debtsOf(all) {
  const apr = new Map((all.debts ?? []).map((a) => [a.key, a.InterestRate ?? 0]));
  return (all.terms ?? []).filter((r) => r.Balance > 0).map((r) => ({ name: r.AccountName ?? '', balance: r.Balance, apr: apr.get(r.AccountID) ?? 0, min: r.MinimumPayment ?? 0 }));
}

/** A date this many months from now. @param {number} n */
const monthsAhead = (n) => { const d = new Date(); d.setMonth(d.getMonth() + n); return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); };

/** Avalanche and snowball side by side, with what an extra payment each month does. @param {{ all: { [tab: string]: any[] } }} props */
function Payoff({ all }) {
  const [extra, setExtra] = useState(() => Number(localStorage.getItem('seymour.payoff.extra')) || 0);
  const debts = debtsOf(all);
  if (!debts.length) return <div class="fr-r3view"><p class="fr-muted">{t('frame.liabilities.payoff.none')}</p></div>;
  const plans = [
    { id: 'avalanche', order: debts.slice().sort((a, b) => b.apr - a.apr) },
    { id: 'snowball', order: debts.slice().sort((a, b) => a.balance - b.balance) },
  ].map((p) => ({ ...p, ...payoff(p.order, extra) }));
  const owed = debts.reduce((s, d) => s + d.balance, 0);
  return (
    <div class="fr-r3view fr-payoff">
      <p class="fr-payoff__lead">{t('frame.liabilities.payoff.total', { owed: dollars(owed), n: debts.length })}</p>
      <label class="fr-formfield fr-payoff__extra">
        <span class="fr-label">{t('frame.liabilities.payoff.extra')}</span>
        <input class="fr-input" type="number" min="0" step="10" inputMode="decimal" value={extra || ''}
          onInput={(e) => { const v = Math.max(0, Number(/** @type {HTMLInputElement} */ (e.currentTarget).value) || 0); setExtra(v); localStorage.setItem('seymour.payoff.extra', String(v)); }} />
        <span class="fr-hint">{t('frame.liabilities.payoff.extraHint')}</span>
      </label>
      <div class="fr-payoff__plans">
        {plans.map((p) => (
          <section key={p.id} class="fr-payoff__plan" aria-labelledby={`payoff-${p.id}`}>
            <h2 id={`payoff-${p.id}`}>{t(`frame.liabilities.payoff.${p.id}`)}</h2>
            <p class="fr-muted">{t(`frame.liabilities.payoff.${p.id}Why`)}</p>
            {p.months == null
              ? <p class="fr-payoff__never" role="status">{t('frame.liabilities.payoff.never')}</p>
              : <p class="fr-payoff__when">{t('frame.liabilities.payoff.free', { when: monthsAhead(p.months), interest: dollars(Math.round(p.interest)) })}</p>}
            <ol class="fr-payoff__order">
              {p.order.map((d) => <li key={d.name}><strong>{d.name}</strong> <span class="fr-muted">{d.month ? t('frame.liabilities.payoff.paidBy', { when: monthsAhead(d.month) }) : ''}</span></li>)}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}

/** Each card's balance against its limit, and all of them together. @param {{ all: { [tab: string]: any[] } }} props */
function Cards({ all }) {
  const cards = (all.debts ?? []).filter((a) => a.AccountType === 'Credit Card');
  const owe = new Map((all.terms ?? []).map((r) => [r.AccountID, r.Balance ?? 0]));
  const rows = cards.map((c) => ({ name: c.Name, owed: owe.get(c.key) ?? 0, limit: c.CreditLimit ?? 0 }));
  const limit = rows.reduce((s, r) => s + r.limit, 0), owed = rows.reduce((s, r) => s + r.owed, 0);
  const pct = (/** @type {number} */ a, /** @type {number} */ b) => (b > 0 ? Math.round((a / b) * 100) : null);
  const all_ = pct(owed, limit);
  return (
    <div class="fr-r3view fr-payoff">
      {!rows.length && <p class="fr-muted">{t('frame.liabilities.cards.none')}</p>}
      {rows.length > 0 && <>
        <p class="fr-payoff__lead">{all_ == null ? t('frame.liabilities.cards.noLimits') : t('frame.liabilities.cards.all', { pct: all_ })}</p>
        <p class="fr-muted">{t('frame.liabilities.cards.why')}</p>
        <ul class="fr-resume__list">
          {rows.map((r) => {
            const p = pct(r.owed, r.limit);
            return (
              <li key={r.name} class="fr-resume__row">
                <span class="fr-resume__name">{r.name}</span>
                <span class="fr-resume__meta">{p == null ? t('frame.liabilities.cards.noLimit') : t('frame.liabilities.cards.one', { pct: p, owed: dollars(r.owed), limit: dollars(r.limit) })}</span>
                {p != null && <span class={`fr-badge fr-records__badge--${p > 30 ? 'warn' : 'ok'}`}>{p > 30 ? t('frame.liabilities.cards.high') : t('frame.liabilities.cards.ok')}</span>}
              </li>
            );
          })}
        </ul>
      </>}
    </div>
  );
}

/** @type {RecordModule} */
export const LIABILITIES = {
  id: 'liabilities', group: 'finances', icon: 'scale', picks: ['r3.accountsNames'],
  sub: (all) => (all.debts.length ? t('frame.liabilities.sub', { n: all.debts.length }) : t('frame.liabilities.subEmpty')),
  tabs: [
    {
      id: 'debts', table: 'Accounts', query: 'liabilities.debts', icon: 'card',
      fields: [{ col: 'Name', hint: true }, { col: 'AccountType', words: true, options: ['Credit Card', 'Loan', 'Mortgage'] }, { col: 'LastFour', hint: true }, { col: 'InterestRate', hint: true }, { col: 'CreditLimit', hint: true }, { col: 'Notes', wide: true, table: false }],
      defaults: () => ({ AccountType: 'Loan' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.AccountType ? t(`frame.liabilities.o.AccountType.${r.AccountType}`) : null), (r.InterestRate ? t('frame.liabilities.m.InterestRate', { v: r.InterestRate }) : null), (r.CreditLimit != null ? t('frame.liabilities.m.CreditLimit', { v: dollars(r.CreditLimit) }) : null), (r.LastFour ? `…${r.LastFour}` : null)],
      text: (r) => r.Notes,
    },
    {
      id: 'terms', table: 'LoanDetails', query: 'liabilities.terms', icon: 'receipt',
      fields: [{ col: 'AccountID', hint: true, pick: 'r3.accountsNames', create: { table: 'Accounts', col: 'Name', prefix: 'acct', extra: { AccountType: 'Loan' } } }, { col: 'LoanType', words: true }, { col: 'StatementBalance', hint: true }, { col: 'StatementDate' }, { col: 'MinimumPayment' }, { col: 'PaymentDueDay' }, { col: 'OriginalAmount' }, { col: 'TermMonths', hint: true }, { col: 'StartDate' }, { col: 'PayoffDate' }, { col: 'Servicer', hint: true }, { col: 'Notes', wide: true, table: false }],
      defaults: () => ({ LoanType: 'Credit Card' }),
      title: (r, typed) => (r.AccountName ?? typed?.AccountID ?? ''),
      meta: (r) => [(r.LoanType ? t(`frame.liabilities.o.LoanType.${r.LoanType}`) : null), (r.StatementBalance != null ? t('frame.liabilities.m.StatementBalance', { v: dollars(r.StatementBalance) }) : null), (r.MinimumPayment != null ? t('frame.liabilities.m.MinimumPayment', { v: dollars(r.MinimumPayment) }) : null), (r.PaymentDueDay ? t('frame.liabilities.m.PaymentDueDay', { v: r.PaymentDueDay }) : null), r.Servicer],
      text: (r) => r.Notes,
    },
    {
      id: 'payoff', table: 'Accounts', query: 'liabilities.debts', icon: 'target', fields: [], title: () => '', noTable: true, noImport: true,
      view: (rows, all) => <Payoff all={all} />, count: () => null, always: true, addable: false,
    },
    {
      id: 'cards', table: 'Accounts', query: 'liabilities.debts', icon: 'card', fields: [], title: () => '', noTable: true, noImport: true,
      view: (rows, all) => <Cards all={all} />, count: () => null, always: true, addable: false,
    },
    {
      id: 'help', table: 'Accounts', query: 'liabilities.debts', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

export function LiabilitiesScreen() {
  useWords('liabilities');
  return <RecordsScreen m={LIABILITIES} />;
}
