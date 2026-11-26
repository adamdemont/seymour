// Money on a task (5.3.4; the module research, Money top ideas 1 to 3, added November 26):
// an amount kept in its currency's smallest unit (cents for dollars), read from what you
// type and shown the way your device writes money; what a repeating one comes to a month
// and a year. Plain arithmetic: no exchange rates, nothing fetched.

/** The currencies offered, the dollar first. */
export const CURRENCIES = ['USD', 'CAD', 'EUR', 'GBP', 'AUD', 'NZD', 'MXN', 'CHF', 'SEK', 'JPY', 'INR', 'BRL'];
/** A symbol typed before an amount, as a currency; the dollar is whichever dollar is yours. */
export const SYMBOLS = /** @type {Record<string, string | null>} */ ({ '$': null, '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR' });

const digitCache = new Map();
/** How many digits a currency has after the point: 2 for USD, 0 for JPY. @param {string} currency */
export function digitsOf(currency) {
  if (!digitCache.has(currency)) {
    let d = 2;
    try { d = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2; } catch { /* an unknown code: two */ }
    digitCache.set(currency, d);
  }
  return digitCache.get(currency);
}

/**
 * What you typed, in the currency's smallest unit: "15.49", "$15.49", "1,234.50" and the
 * decimal comma "15,49" all read; null when it isn't an amount.
 * @param {string} text @param {string} currency @returns {number | null}
 */
export function toMinor(text, currency) {
  let s = String(text ?? '').trim().replace(/[\s$€£¥₹]|[A-Z]{3}/g, '');
  if (!s || !/^\d[\d.,]*$/.test(s)) return null;
  const comma = s.lastIndexOf(',');
  const dot = s.lastIndexOf('.');
  // The last of a comma and a point, followed by one or two digits, is the decimal mark.
  if (comma > dot && /,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  if ((s.match(/\./g) ?? []).length > 1) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 10 ** digitsOf(currency));
}

/** An amount for its box: "15.49", "1000", "12". @param {number} minor @param {string} currency */
export const plainAmount = (minor, currency) => (minor / 10 ** digitsOf(currency)).toFixed(digitsOf(currency)).replace(/\.0+$/, '');

/**
 * An amount in words, as the device writes money: "$15.49", "€9.99", "¥1,200".
 * @param {number} minor @param {string} currency @param {string} [locale]
 */
export function moneyWords(minor, currency, locale) {
  const d = digitsOf(currency);
  const whole = minor % 10 ** d === 0;
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: whole ? 0 : d, maximumFractionDigits: d }).format(minor / 10 ** d);
  } catch {
    return `${plainAmount(minor, currency)} ${currency}`;
  }
}

/**
 * How many times a year a repeat rule comes around, or null when it isn't regular (from
 * when it's done, the times are what they'd be if done on time).
 * @param {string | null | undefined} rule e.g. FREQ=MONTHLY;INTERVAL=3
 */
export function timesAYear(rule) {
  if (!rule) return null;
  const part = (/** @type {string} */ k) => new RegExp(`(?:^|;)${k}=([^;]+)`, 'i').exec(rule)?.[1];
  const every = Math.max(1, Number(part('INTERVAL')) || 1);
  const days = (part('BYDAY') ?? '').split(',').filter(Boolean).length || 1;
  switch (String(part('FREQ') ?? '').toUpperCase()) {
    case 'DAILY': return 365 / every;
    case 'WEEKLY': return (52 * days) / every;
    case 'MONTHLY': return 12 / every;
    case 'YEARLY': return 1 / every;
    default: return null;
  }
}

/** A repeating amount over a year, in the smallest unit, or null. @param {number} minor @param {string | null | undefined} rule */
export const perYear = (minor, rule) => { const n = timesAYear(rule); return n == null ? null : Math.round(minor * n); };
/** And over a month. @param {number} minor @param {string | null | undefined} rule */
export const perMonth = (minor, rule) => { const n = timesAYear(rule); return n == null ? null : Math.round((minor * n) / 12); };
