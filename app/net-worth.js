// Net worth (Finances, Round 2, December 16): what you have minus what you owe, from what
// Seymour already keeps. Each open account counts its newest figure: a statement balance
// (AccountBalances) when it's newer than the account's last transaction and its holdings'
// prices, else its balance from transactions plus its holdings' value. Each asset you still
// own counts its newest valuation, else what it cost. A loan on an asset is an account, so it's
// counted once, as what you owe. Nothing here leaves the device.

/** @typedef {{ d: string, v: number }} Point */
/**
 * @typedef {{ key: string, name: string, type: string, computed: number, lastTx: string | null, txCount: number,
 *   statements: string | Point[] | null, holdings: number | null, pricedAt: number | null, creditLimit?: number | null, rate?: number | null }} WorthAccount
 * @typedef {{ key: string, Name: string, IsSold: number, PurchasePrice: number | null, PurchaseDate: string | null, Value_: number | null, History: string | Point[] | null }} WorthAsset
 */

/** @param {string | Point[] | null | undefined} x @returns {Point[]} */
export const points = (x) => {
  if (Array.isArray(x)) return x;
  try { const v = JSON.parse(x ?? '[]'); return Array.isArray(v) ? v.filter((p) => p && typeof p.d === 'string' && typeof p.v === 'number') : []; } catch { return []; }
};
/** A moment as its UTC day. @param {number} ms */
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);

/**
 * An account's worth now and where the figure comes from.
 * @param {WorthAccount} a
 * @returns {{ value: number, from: 'statement' | 'transactions', date: string | null }}
 */
export function accountWorth(a) {
  const st = points(a.statements);
  const last = st[st.length - 1];
  const own = Math.round(((a.computed ?? 0) + (a.holdings ?? 0)) * 100) / 100;
  if (!last) return { value: own, from: 'transactions', date: a.lastTx ?? null };
  const newest = [a.lastTx ?? '', a.pricedAt ? ymd(a.pricedAt) : ''].sort().pop() ?? '';
  if (last.d >= newest || (!a.txCount && !a.holdings)) return { value: last.v, from: 'statement', date: last.d };
  return { value: own, from: 'transactions', date: newest || null };
}

/** An asset's worth now: its newest valuation, else what it cost; nothing once sold. @param {WorthAsset} s */
export const assetWorth = (s) => (s.IsSold === 1 ? 0 : s.Value_ ?? s.PurchasePrice ?? 0);

/**
 * Net worth now: what you have (positive accounts and assets) and what you owe (negative accounts).
 * @param {WorthAccount[]} accounts @param {WorthAsset[]} assets
 */
export function netWorth(accounts, assets) {
  let have = 0, owe = 0;
  for (const a of accounts) { const v = accountWorth(a).value; if (v >= 0) have += v; else owe += v; }
  for (const s of assets) have += assetWorth(s);
  const r = (/** @type {number} */ n) => Math.round(n * 100) / 100;
  return { have: r(have), owe: r(owe), net: r(have + owe) };
}

/** The last day of a month (YYYY-MM). @param {string} m */
const monthEnd = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10);

/**
 * Net worth at the end of each of the last n months (oldest first), from what's dated: statement
 * balances and asset valuations. An account with no statements counts its figure now in every
 * month, so the line shows what statements and valuations say changed. Null when nothing dated
 * is older than this month (no history to draw yet).
 * @param {WorthAccount[]} accounts @param {WorthAsset[]} assets @param {string} today YYYY-MM-DD @param {number} [n]
 * @returns {number[] | null}
 */
export function worthByMonth(accounts, assets, today, n = 12) {
  const months = Array.from({ length: n }, (_, i) => new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1 - (n - 1 - i), 1)).toISOString().slice(0, 7));
  const first = monthEnd(months[0]);
  const dated = accounts.some((a) => points(a.statements).some((p) => p.d < today.slice(0, 7))) || assets.some((s) => points(s.History).some((p) => p.d < today.slice(0, 7)));
  if (!dated) return null;
  const out = months.map((m, i) => {
    const end = i === n - 1 ? today : monthEnd(m);
    let sum = 0;
    for (const a of accounts) {
      const st = points(a.statements);
      if (!st.length) { sum += accountWorth(a).value; continue; }
      const at = [...st].reverse().find((p) => end >= p.d);
      sum += i === n - 1 ? accountWorth(a).value : at ? at.v : 0;
    }
    for (const s of assets) {
      if (s.IsSold === 1) continue;
      const h = points(s.History);
      const at = [...h].reverse().find((p) => end >= p.d);
      if (at) sum += at.v;
      else if (s.PurchasePrice != null && (!s.PurchaseDate || end >= s.PurchaseDate)) sum += s.PurchasePrice;
    }
    return Math.round(sum);
  });
  return first ? out : null;
}

/**
 * How much of a card's limit is used, 0 to 100 and over (what you owe over the limit), or null
 * without a limit.
 * @param {number} owed what the card shows (negative when you owe) @param {number | null | undefined} limit
 */
export const utilization = (owed, limit) => (limit && limit > 0 ? Math.round((Math.max(0, -owed) / limit) * 100) : null);

/** A month's interest on what you owe at a yearly rate (percent). @param {number} owed @param {number | null | undefined} rate */
export const monthlyInterest = (owed, rate) => (rate && 0 > owed ? Math.round(-owed * (rate / 100 / 12) * 100) / 100 : 0);

/**
 * What to put aside each month to reach a goal by its date (null without a date, 0 once reached).
 * @param {number} target @param {number} have @param {string | null} by YYYY-MM(-DD) or YYYY @param {string} today
 */
export function perMonth(target, have, by, today) {
  if (!by) return null;
  if (have >= target) return 0;
  const [y, m] = [+by.slice(0, 4), by.length >= 7 ? +by.slice(5, 7) : 12];
  const left = (y - +today.slice(0, 4)) * 12 + (m - +today.slice(5, 7));
  return Math.round((target - have) / Math.max(1, left));
}

/** A holding's gain or loss: value less what it cost (null without both). @param {{ Value?: number | null, CostBasis?: number | null }} h */
export const gain = (h) => (typeof h.Value === 'number' && typeof h.CostBasis === 'number' ? Math.round((h.Value - h.CostBasis) * 100) / 100 : null);

/**
 * A holding's type, guessed from its name when a brokerage's file doesn't say (it can be changed).
 * @param {string} name @param {string | null | undefined} symbol
 */
export function guessType(name, symbol) {
  const s = `${name} ${symbol ?? ''}`;
  if (/\b(ETF|ETN)\b/i.test(s)) return 'ETF';
  if (/\b(fund|index|admiral|investor shares|institutional|portfolio)\b/i.test(s)) return 'Mutual Fund';
  if (/\b(bond|treasury|t-bill|note due|municipal)\b/i.test(s)) return 'Bond';
  if (/\b(certificate of deposit|CD)\b/.test(s)) return 'CD';
  if (/\b(bitcoin|ethereum|BTC|ETH|SOL|crypto)\b/i.test(s)) return 'Crypto';
  return 'Stock';
}

/**
 * Crypto prices in dollars from Coinbase's public exchange rates (one request, no account or
 * key; rates are units of each currency per dollar). Only symbols asked for come back.
 * @param {string[]} symbols @param {AbortSignal} [signal]
 * @returns {Promise<Record<string, number>>}
 */
export async function cryptoPrices(symbols, signal) {
  const r = await fetch('https://api.coinbase.com/v2/exchange-rates?currency=USD', { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error(`rates ${r.status}`);
  return pricesFrom(await r.json(), symbols);
}
/** @param {any} body @param {string[]} symbols @returns {Record<string, number>} */
export function pricesFrom(body, symbols) {
  const rates = body?.data?.rates ?? {};
  /** @type {Record<string, number>} */ const out = {};
  for (const s of symbols) {
    const rate = Number(rates[s.toUpperCase()]);
    if (Number.isFinite(rate) && rate > 0) out[s.toUpperCase()] = Math.round((1 / rate) * 1e8) / 1e8;
  }
  return out;
}

/** A savings goal's progress: its account's newest figure, else what's saved so far. @param {any} r */
export const saved = (r) => {
  if (!r.AccountID) return r.StartingAmount ?? 0;
  return accountWorth({ key: r.AccountID, name: '', type: '', computed: r.AccountBalance ?? 0, lastTx: r.LastDate, txCount: r.LastDate ? 1 : 0,
    statements: r.StatementDate ? [{ d: r.StatementDate, v: r.StatementBalance }] : [], holdings: null, pricedAt: null }).value;
};
