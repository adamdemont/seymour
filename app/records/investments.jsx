// Investments (Finances; Round 2, December 16): your net worth, and what makes it up. Holdings
// (commons Investments) sit in your Budget accounts; their prices are typed, read from your
// brokerage's positions file (Import: every brokerage exports one, and Seymour never signs in to
// one), or, for crypto, from Coinbase's public rates when you ask. Balances (AccountBalances) are
// statement balances, so net worth has a history. Assets (Assets, AssetValuations) are what you
// own that's worth something; vehicles, homes and belongings from other modules join with one
// button and stay the same row everywhere. Goals (SavingsGoals) follow an account's balance.

import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import { today } from '@db/v2/records.js';
import { RecordsScreen, SummaryList, day, dollars } from '../RecordsScreen.jsx';
import { createdKey } from '../record-save.js';
import { library, useQuery } from '../library.js';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { accountWorth, assetWorth, netWorth, worthByMonth, perMonth, gain, guessType, cryptoPrices, points } from '../net-worth.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */
/** @typedef {import('@db/v2/store.js').Change} Change */
/** @typedef {{ [query: string]: { key: string, name: string }[] }} Picks */

const whole = (/** @type {number} */ n) => n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const signed = (/** @type {number} */ n) => (0 > n ? '-' : '') + whole(Math.abs(n));
const plus = (/** @type {number} */ n) => (n > 0 ? '+' : 0 > n ? '-' : '') + dollars(Math.abs(n));
const DEBTS = ['Credit Card', 'Loan', 'Mortgage'];
/** An account's key from what the form says: picked or typed. @param {string} name @param {Picks} picks */
const accountKey = (name, picks) => (picks['budget.accountNames'] ?? []).find((p) => p.key === name || p.name.toLowerCase() === String(name).toLowerCase())?.key ?? createdKey('acct', name);
/** A typed account that isn't there yet: an investment account for a holding, else "Other". @param {string} type */
const ACCOUNT = (type) => ({ table: 'Accounts', col: 'Name', prefix: 'acct', extra: { AccountType: type, OpeningBalance: 0, IsClosed: 0, CurrencyCode: 'USD' } });

/** Whether a crypto price check is running, and what it last said. */
const pricing = signal(/** @type {'idle' | 'busy' | 'failed'} */ ('idle'));

/** Crypto prices for the holdings that are crypto, written to each holding. @param {any[]} rows */
async function updateCrypto(rows) {
  const crypto = rows.filter((r) => r.InvestmentType === 'Crypto' && r.Symbol);
  if (!crypto.length) return;
  pricing.value = 'busy';
  try {
    const prices = await cryptoPrices([...new Set(crypto.map((r) => String(r.Symbol).toUpperCase()))]);
    const at = Date.now();
    /** @type {Change[]} */ const changes = crypto.filter((r) => prices[String(r.Symbol).toUpperCase()] != null)
      .map((r) => ({ o: 'set', t: 'Investments', k: r.key, v: { CurrentPrice: prices[String(r.Symbol).toUpperCase()], PriceAsOf: at } }));
    const was = crypto.map((r) => ({ o: /** @type {const} */ ('set'), t: 'Investments', k: r.key, v: { CurrentPrice: r.CurrentPrice, PriceAsOf: r.PriceAsOf } }));
    await library.change(changes);
    pricing.value = 'idle';
    say(t('frame.investments.priced', { n: changes.length }), () => library.change(was), t('frame.undo'));
  } catch {
    pricing.value = 'failed';
  }
}

/** Above Holdings: crypto prices on request, and how a brokerage's file comes in. @param {{ rows: any[] }} props */
function HoldingsHead({ rows }) {
  const crypto = rows.some((r) => r.InvestmentType === 'Crypto' && r.Symbol);
  return (
    <div class="fr-trips__credit fr-invest__head">
      <p class="fr-hint">{t('frame.investments.importHint')}</p>
      {crypto && (
        <p class="fr-invest__prices">
          <button type="button" class="fr-btn" disabled={pricing.value === 'busy'} onClick={() => updateCrypto(rows)}><Icon name="refresh" />{t(pricing.value === 'busy' ? 'frame.investments.pricing' : 'frame.investments.priceCrypto')}</button>
          <span class="fr-hint" role="status">{pricing.value === 'failed' ? t('frame.investments.pricingFailed') : t('frame.investments.cryptoSource')}</span>
        </p>
      )}
    </div>
  );
}

/** The changes that make a vehicle, home or belonging an asset, with its price or value as its first valuation. @param {any} u @param {number} at @returns {Change[]} */
export function assetFrom(u, at) {
  const k = `asset:${u.key}`;
  const value = u.value ?? u.price;
  /** @type {Change[]} */ const out = [
    { o: 'put', t: 'Assets', k, v: { Name: u.name, AssetType: u.type, Identifier: u.identifier ?? null, PurchaseDate: u.bought ?? null, PurchasePrice: u.price ?? null, IsSold: 0, TrashedAt: null, CreatedAt: at } },
    { o: 'set', t: u.src, k: u.key, v: { AssetID: k } },
  ];
  if (typeof value === 'number') out.push({ o: 'put', t: 'AssetValuations', k: `${k}@${today()}`, v: { AssetID: k, ValuationDate: today(), Value: value, Source: u.value != null ? 'Estimate' : 'Purchase', TrashedAt: null, CreatedAt: at } });
  return out;
}

/** Above Assets: what other modules keep that's worth something and isn't counted yet. */
function AssetsHead() {
  const found = /** @type {any[] | null} */ (useQuery('worth.unlinked').result.value ?? null);
  if (!found?.length) return null;
  const add = async (/** @type {any[]} */ list) => {
    const at = Date.now();
    await library.change(list.flatMap((u) => assetFrom(u, at)));
    say(t('frame.investments.counted', { n: list.length }), () => library.change(list.flatMap((u) => [
      { o: /** @type {const} */ ('set'), t: u.src, k: u.key, v: { AssetID: null } }, { o: /** @type {const} */ ('set'), t: 'Assets', k: `asset:${u.key}`, v: { TrashedAt: Date.now() } },
    ])), t('frame.undo'));
  };
  return (
    <section class="fr-trips__credit fr-invest__found" aria-labelledby="invest-found-h">
      <h2 class="fr-records__h" id="invest-found-h">{t('frame.investments.found.h')}</h2>
      <p class="fr-hint">{t('frame.investments.found.text')}</p>
      <SummaryList label={t('frame.investments.found.h')} items={found.map((u) => ({
        key: `${u.src}:${u.key}`, title: u.name,
        meta: [t(`frame.investments.found.from.${u.src}`), typeof (u.value ?? u.price) === 'number' ? t('frame.investments.found.worth', { amount: whole(u.value ?? u.price) }) : t('frame.investments.found.noValue')],
        action: { text: t('frame.investments.found.add'), icon: 'plus', run: () => add([u]) },
      }))} />
      {found.length > 1 && <p><button type="button" class="fr-btn fr-btn--primary" onClick={() => add(found)}><Icon name="plus" />{t('frame.investments.found.addAll', { n: found.length })}</button></p>}
    </section>
  );
}

/** Net worth's list: what you have and what you owe, biggest first. @param {{ rows: any[], all: { [tab: string]: any[] } }} props */
function Worth({ rows, all }) {
  const have = [
    ...rows.map((a) => ({ a, w: accountWorth(a) })).filter((x) => x.w.value > 0).map(({ a, w }) => ({
      key: a.key, title: a.name, value: w.value,
      meta: [t(`frame.investments.o.AccountType.${a.type}`), a.holdings ? t('frame.investments.nHoldings', { n: all.holdings.filter((h) => h.AccountID === a.key).length }) : null,
        w.from === 'statement' ? t('frame.investments.fromStatement', { date: day(w.date) }) : null],
    })),
    ...all.assets.filter((s) => s.IsSold !== 1 && assetWorth(s) > 0).map((s) => ({
      key: s.key, title: s.Name, value: assetWorth(s),
      meta: [t(`frame.investments.o.AssetType.${s.AssetType}`), s.ValueDate ? t('frame.investments.valuedOn', { date: day(s.ValueDate) }) : t('frame.investments.atCost')],
    })),
  ].sort((a, b) => b.value - a.value);
  const owe = rows.map((a) => ({ a, w: accountWorth(a) })).filter((x) => 0 > x.w.value).sort((x, y) => x.w.value - y.w.value);
  const top = Math.max(1, ...have.map((x) => x.value), ...owe.map((x) => -x.w.value));
  if (!have.length && !owe.length) return <p class="fr-hint fr-records__none">{t('frame.investments.worthEmpty')}</p>;
  return (
    <>
      {have.length > 0 && <h2 class="fr-records__h">{t('frame.investments.have')}</h2>}
      {have.length > 0 && <SummaryList label={t('frame.investments.have')} items={have.map((x) => ({
        key: x.key, title: x.title, meta: x.meta, meter: { value: x.value, max: top, label: whole(x.value), tone: 'ok' },
      }))} />}
      {owe.length > 0 && <h2 class="fr-records__h">{t('frame.investments.owe')}</h2>}
      {owe.length > 0 && <SummaryList label={t('frame.investments.owe')} items={owe.map(({ a, w }) => ({
        key: a.key, title: a.name, meta: [t(`frame.investments.o.AccountType.${a.type}`), a.rate ? t('frame.investments.rate', { rate: String(a.rate) }) : null, w.from === 'statement' ? t('frame.investments.fromStatement', { date: day(w.date) }) : null],
        meter: { value: -w.value, max: top, label: whole(-w.value), tone: 'bad' },
      }))} />}
      <p class="fr-hint">{t('frame.investments.howCounted')}</p>
    </>
  );
}

/** A goal's progress: its account's newest figure, else what's saved so far. @param {any} r */
const saved = (r) => {
  if (!r.AccountID) return r.StartingAmount ?? 0;
  return accountWorth({ key: r.AccountID, name: '', type: '', computed: r.AccountBalance ?? 0, lastTx: r.LastDate, txCount: r.LastDate ? 1 : 0,
    statements: r.StatementDate ? [{ d: r.StatementDate, v: r.StatementBalance }] : [], holdings: null, pricedAt: null }).value;
};

/** @type {RecordModule} */
export const INVESTMENTS = {
  id: 'investments', group: 'finances', icon: 'trend', picks: ['budget.accountNames', 'worth.loanNames'], note: 'frame.investments.note',
  sub: (all) => {
    if (!all.worth.length && !all.assets.length) return t('frame.investments.subEmpty');
    const w = netWorth(all.worth, all.assets);
    return t('frame.investments.sub', { net: signed(w.net), have: whole(w.have), owe: whole(-w.owe) });
  },
  tabs: [
    {
      id: 'worth', table: 'Accounts', query: 'worth.accounts', icon: 'chart-pie', fields: [], title: (r) => r.name,
      addTo: 'holdings', always: true, count: () => /** @type {any} */ (undefined),
      stats: (rows, all) => {
        const w = netWorth(rows, all.assets);
        const line = worthByMonth(rows, all.assets, today());
        return [
          { label: t('frame.investments.stat.net'), value: signed(w.net), bad: 0 > w.net, ...(line ? { spark: line, note: t('frame.investments.stat.year') } : {}) },
          { label: t('frame.investments.stat.have'), value: whole(w.have) },
          { label: t('frame.investments.stat.owe'), value: whole(-w.owe) },
        ];
      },
      view: (rows, all) => <Worth rows={rows} all={all} />,
    },
    {
      id: 'holdings', table: 'Investments', query: 'worth.holdings', icon: 'trend',
      fields: [
        { col: 'AccountID', pick: 'budget.accountNames', hint: true, create: ACCOUNT('Investment'), aka: ['Account Name', 'Account Name/Number'] },
        { col: 'InvestmentType', words: true, aka: ['Security Type', 'Asset Class', 'Type'] },
        { col: 'Symbol', hint: true, aka: ['Ticker', 'Symbol/CUSIP'] },
        { col: 'Name', wide: true, aka: ['Description', 'Investment Name', 'Security Description', 'Security', 'Name'] },
        { col: 'Quantity', aka: ['Shares', 'Qty', 'Units', 'Quantity Held'] },
        { col: 'CurrentPrice', hint: true, aka: ['Last Price', 'Price', 'Share Price', 'Current Price', 'Market Price'] },
        { col: 'CostBasis', hint: true, aka: ['Cost Basis Total', 'Total Cost Basis', 'Cost Basis', 'Total Cost'] },
      ],
      defaults: () => ({ InvestmentType: 'Stock' }),
      before: (v, row) => {
        const sym = String(v.Symbol ?? '').trim().toUpperCase().replace(/\*+$/, '') || null;
        const price = typeof v.CurrentPrice === 'string' ? v.CurrentPrice.replace(/[$,\s]/g, '') : v.CurrentPrice;
        const cost = typeof v.CostBasis === 'string' ? v.CostBasis.replace(/[$,\s]/g, '') : v.CostBasis;
        const qty = typeof v.Quantity === 'string' ? v.Quantity.replace(/[,\s]/g, '') : v.Quantity;
        const changed = !row || String(price ?? '') !== String(row.CurrentPrice ?? '');
        return { ...v, Symbol: sym, CurrentPrice: price === '' ? null : price, CostBasis: cost === '' ? null : cost, Quantity: qty,
          InvestmentType: v.InvestmentType || guessType(String(v.Name ?? ''), sym), ...(changed && price != null && price !== '' ? { PriceAsOf: Date.now() } : {}) };
      },
      keyOf: (v, picks) => {
        const acct = accountKey(String(v.AccountID ?? ''), picks);
        const sym = String(v.Symbol ?? '').trim().toUpperCase().replace(/\*+$/, '');
        return sym ? `${acct}>${sym}` : `${acct}>${createdKey('holding', String(v.Name ?? ''))}`;
      },
      title: (r) => (r.Symbol ? `${r.Symbol} · ${r.Name}` : r.Name),
      meta: (r) => {
        const g = gain(r);
        return [
          r.AccountName, typeof r.Value === 'number' ? t('frame.investments.worthNow', { amount: dollars(r.Value) }) : null,
          t('frame.investments.qty', { n: String(+Number(r.Quantity).toFixed(6)) }) + (typeof r.CurrentPrice === 'number' ? ` × ${dollars(r.CurrentPrice)}` : ''),
          g !== null ? t('frame.investments.gain', { amount: plus(g), pct: r.CostBasis ? `${g >= 0 ? '+' : ''}${Math.round((g / r.CostBasis) * 1000) / 10}%` : '' }) : null,
          r.PriceAsOf ? t('frame.investments.priceAsOf', { date: new Date(r.PriceAsOf).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) }) : t('frame.investments.noPrice'),
        ];
      },
      tone: (r) => { const g = gain(r); return g === null ? null : 0 > g ? 'bad' : null; },
      badges: (r) => [r.InvestmentType !== 'Stock' && { text: t(`frame.investments.o.InvestmentType.${r.InvestmentType}`) }],
      actions: [
        { id: 'price', icon: 'edit', label: 'frame.investments.act.price', open: (r) => ({ tab: 'holdings', row: r.key }) },
      ],
      links: (r) => [
        r.Symbol && ['Stock', 'ETF', 'Mutual Fund'].includes(r.InvestmentType) && { href: `https://finance.yahoo.com/quote/${encodeURIComponent(r.Symbol)}`, text: t('frame.investments.quote'), icon: 'ext' },
        r.Symbol && r.InvestmentType === 'Stock' && { href: `https://www.sec.gov/edgar/search/#/entityName=${encodeURIComponent(r.Symbol)}`, text: t('frame.investments.filings'), icon: 'ext' },
      ],
      stats: (rows) => {
        const valued = rows.filter((r) => typeof r.Value === 'number');
        const value = valued.reduce((s, r) => s + r.Value, 0);
        const both = rows.filter((r) => gain(r) !== null);
        const g = both.reduce((s, r) => s + /** @type {number} */ (gain(r)), 0);
        const cost = both.reduce((s, r) => s + r.CostBasis, 0);
        return [
          { label: t('frame.investments.stat.value'), value: whole(value), note: valued.length !== rows.length ? t('frame.investments.stat.unpriced', { n: rows.length - valued.length }) : undefined },
          ...(both.length ? [{ label: t('frame.investments.stat.gain'), value: (0 > g ? '-' : '+') + whole(Math.abs(g)), bad: 0 > g, note: cost ? `${g >= 0 ? '+' : ''}${Math.round((g / cost) * 1000) / 10}%` : undefined }] : []),
          { label: t('frame.investments.stat.holdings'), value: rows.length },
        ];
      },
      head: (rows) => <HoldingsHead rows={rows} />,
    },
    {
      id: 'assets', table: 'Assets', query: 'worth.assets', icon: 'gem',
      fields: [
        { col: 'Name' }, { col: 'AssetType', words: true },
        { col: 'Value', virtual: { type: 'money', min: 0, max: 1e10 }, hint: true, table: false },
        { col: 'PurchasePrice' }, { col: 'PurchaseDate' },
        { col: 'LoanAccountID', pick: 'worth.loanNames', hint: true, table: false },
        { col: 'Identifier', hint: true, table: false },
        { col: 'IsSold' }, { col: 'SoldDate', show: (v) => v.IsSold === 1, table: false }, { col: 'SalePrice', show: (v) => v.IsSold === 1, table: false },
        { col: 'Notes', table: false },
      ],
      defaults: () => ({ AssetType: 'Other', IsSold: 0 }),
      toForm: (row) => ({ Value: row.Value_ ?? null }),
      after: (key, v, row) => {
        if (typeof v.Value !== 'number' || (row && v.Value === row.Value_)) return [];
        const d = today(), at = Date.now();
        return [
          { o: 'put', t: 'AssetValuations', k: `${key}@${d}`, v: { AssetID: key, ValuationDate: d, Value: v.Value, Source: 'Estimate', TrashedAt: null, CreatedAt: at } },
          { o: 'set', t: 'AssetValuations', k: `${key}@${d}`, v: { ValuationDate: d, Value: v.Value, Source: 'Estimate' } },
        ];
      },
      title: (r) => r.Name,
      meta: (r) => {
        const w = assetWorth(r);
        const first = points(r.History)[0];
        const since = r.IsSold !== 1 && first && points(r.History).length > 1 ? w - first.v : r.IsSold !== 1 && typeof r.PurchasePrice === 'number' && typeof r.Value_ === 'number' ? w - r.PurchasePrice : null;
        return [
          r.IsSold === 1 ? (typeof r.SalePrice === 'number' ? t('frame.investments.soldFor', { amount: whole(r.SalePrice), date: day(r.SoldDate) }) : t('frame.investments.sold')) : t('frame.investments.worthNow', { amount: whole(w) }),
          r.IsSold !== 1 && r.ValueDate ? t('frame.investments.valuedOn', { date: day(r.ValueDate) }) : null,
          typeof r.PurchasePrice === 'number' ? t('frame.investments.boughtFor', { amount: whole(r.PurchasePrice), date: r.PurchaseDate ? day(r.PurchaseDate) : '' }).trim() : null,
          since ? t(since > 0 ? 'frame.investments.up' : 'frame.investments.down', { amount: whole(Math.abs(since)) }) : null,
          typeof r.LoanBalance === 'number' && r.IsSold !== 1 ? t('frame.investments.equity', { owed: whole(Math.abs(Math.min(0, r.LoanBalance))), loan: r.LoanName, equity: signed(w + Math.min(0, r.LoanBalance)) }) : null,
          r.InsuredBy ? t('frame.investments.insuredBy', { names: r.InsuredBy }) : null,
        ];
      },
      badges: (r) => [r.IsSold === 1 && { text: t('frame.investments.sold') }],
      text: (r) => r.Notes,
      chips: [{ id: 'owned', test: (r) => r.IsSold !== 1 }, { id: 'sold', test: (r) => r.IsSold === 1 }],
      links: () => [{ href: '/insurance/coverage', text: t('frame.investments.insure'), icon: 'shield' }],
      stats: (rows) => {
        const own = rows.filter((r) => r.IsSold !== 1);
        const value = own.reduce((s, r) => s + assetWorth(r), 0);
        const loans = own.reduce((s, r) => s + Math.min(0, r.LoanBalance ?? 0), 0);
        return [
          { label: t('frame.investments.stat.assets'), value: whole(value) },
          ...(loans ? [{ label: t('frame.investments.stat.equity'), value: signed(value + loans), note: t('frame.investments.stat.afterLoans', { amount: whole(-loans) }) }] : []),
        ];
      },
      head: () => <AssetsHead />,
    },
    {
      id: 'balances', table: 'AccountBalances', query: 'worth.balances', icon: 'bank',
      fields: [
        { col: 'AccountID', as: 'BalanceAccount', pick: 'budget.accountNames', hint: true, create: ACCOUNT('Other'), aka: ['Account Name'] },
        { col: 'BalanceDate', aka: ['Date', 'Statement Date', 'As Of'] }, { col: 'Balance', hint: true, aka: ['Ending Balance', 'Statement Balance', 'Total Value'] },
        { col: 'Source', words: true },
      ],
      defaults: () => ({ BalanceDate: today(), Source: 'Statement' }),
      keyOf: (v, picks) => `${accountKey(String(v.AccountID ?? ''), picks)}@${String(v.BalanceDate ?? today())}`,
      title: (r) => r.AccountName,
      meta: (r) => [
        t('frame.investments.balanceOn', { amount: dollars(r.Balance), date: day(r.BalanceDate) }),
        typeof r.Before === 'number' && r.Before !== r.Balance ? t(r.Balance > r.Before ? 'frame.investments.up' : 'frame.investments.down', { amount: dollars(Math.abs(r.Balance - r.Before)) }) : null,
        r.Source ? t(`frame.investments.o.Source.${r.Source}`) : null,
      ],
      stats: (rows) => [
        { label: t('frame.investments.stat.accounts'), value: new Set(rows.map((r) => r.AccountID)).size },
        ...(rows[0] ? [{ label: t('frame.investments.stat.newest'), value: day(rows[0].BalanceDate) }] : []),
      ],
    },
    {
      id: 'goals', table: 'SavingsGoals', query: 'worth.goals', icon: 'target',
      fields: [
        { col: 'Name', hint: true }, { col: 'TargetAmount' }, { col: 'TargetDate', hint: true },
        { col: 'AccountID', as: 'GoalAccount', pick: 'budget.accountNames', hint: true },
        { col: 'StartingAmount', hint: true, show: (v) => !v.AccountID }, { col: 'Status', words: true }, { col: 'Notes', table: false },
      ],
      defaults: () => ({ Status: 'Active', StartingAmount: 0 }),
      before: (v) => ({ ...v, StartingAmount: v.StartingAmount ?? 0 }),
      title: (r) => r.Name,
      meter: (r) => {
        const have = saved(r);
        return { value: Math.max(0, have), max: r.TargetAmount, tone: have >= r.TargetAmount ? 'ok' : null, label: t('frame.investments.goalMeter', { have: whole(Math.max(0, have)), target: whole(r.TargetAmount) }) };
      },
      meta: (r) => {
        const have = saved(r);
        const pm = r.Status === 'Active' ? perMonth(r.TargetAmount, have, r.TargetDate, today()) : null;
        return [
          r.AccountName ? t('frame.investments.inAccount', { name: r.AccountName }) : null,
          r.TargetDate ? t('frame.investments.by', { date: day(r.TargetDate) }) : null,
          pm ? t('frame.investments.perMonth', { amount: whole(pm) }) : null,
        ];
      },
      badges: (r) => [
        r.Status === 'Reached' && { text: t('frame.investments.o.Status.Reached'), tone: /** @type {const} */ ('ok') },
        r.Status === 'Paused' && { text: t('frame.investments.o.Status.Paused') },
        r.Status === 'Active' && saved(r) >= r.TargetAmount && { text: t('frame.investments.there'), tone: /** @type {const} */ ('ok') },
      ],
      text: (r) => r.Notes,
      actions: [
        {
          id: 'reached', icon: 'done', label: 'frame.investments.act.reached', primary: true, when: (r) => r.Status === 'Active' && saved(r) >= r.TargetAmount,
          run: (r) => [{ o: 'set', t: 'SavingsGoals', k: r.key, v: { Status: 'Reached' } }], said: () => t('frame.investments.saidReached'),
          undo: (r) => [{ o: 'set', t: 'SavingsGoals', k: r.key, v: { Status: r.Status } }],
        },
      ],
      chips: [{ id: 'active', test: (r) => r.Status === 'Active' || r.Status === 'Paused' }, { id: 'done', test: (r) => r.Status === 'Reached' || r.Status === 'Cancelled' }], // (its API's spelling)
      stats: (rows) => {
        const on = rows.filter((r) => r.Status === 'Active');
        const pm = on.reduce((s, r) => s + (perMonth(r.TargetAmount, saved(r), r.TargetDate, today()) ?? 0), 0);
        return [
          { label: t('frame.investments.stat.goals'), value: on.length },
          ...(pm ? [{ label: t('frame.investments.stat.perMonth'), value: whole(pm) }] : []),
        ];
      },
    },
  ],
};

export function InvestmentsScreen() {
  useWords('investments');
  return <RecordsScreen m={INVESTMENTS} />;
}
