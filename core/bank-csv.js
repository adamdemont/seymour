// A bank's CSV file, read on this device (Budget, December 16): Seymour never signs in to a bank,
// so transactions come from the file a bank's site lets you download. This reads the file, guesses
// which column is which (you can change each guess), and turns its rows into transactions with
// keys that come out the same however often the same file is imported, so a second import adds
// only what's new. A payee you sorted under a spending line before is sorted the same way again.
// Nothing here leaves the device.

/** @typedef {{ date: number, payee: number, amount: number, debit: number, credit: number, id: number }} Columns */
/** @typedef {{ date: string, payee: string, amount: number, id: string | null }} BankRow */

/** The most rows one file brings: a few years of a busy account. */
export const MAX_ROWS = 20000;

/**
 * A CSV file's rows, each a list of cells (RFC 4180: quoted cells may hold commas, quotes as
 * "" and line breaks). A tab or semicolon file is read the same way when its first line has
 * more of those than commas.
 * @param {string} text
 * @returns {string[][]}
 */
export function parseCsv(text) {
  const src = text.replace(/^﻿/, '');
  const first = src.slice(0, src.search(/\r?\n|$/));
  const count = (/** @type {string} */ c) => first.split(c).length - 1;
  const sep = count('\t') > count(',') ? '\t' : count(';') > count(',') ? ';' : ',';
  /** @type {string[][]} */ const rows = [];
  /** @type {string[]} */ let row = [];
  let cell = '', quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(cell); cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      if (rows.length > MAX_ROWS + 50) break;
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows.map((r) => r.map((c) => c.trim()));
}

/** The row that names the columns: the first with a date column, after any lines a bank puts above it. @param {string[][]} rows */
export function headerRow(rows) {
  const i = rows.slice(0, 15).findIndex((r) => r.length >= 2 && r.some((c) => /date/i.test(c)));
  return i < 0 ? 0 : i;
}

/** @param {string[]} header @param {RegExp[]} tests */
const find = (header, tests) => {
  for (const re of tests) {
    const i = header.findIndex((h) => re.test(h));
    if (i >= 0) return i;
  }
  return -1;
};

/**
 * Which column is which, guessed from the names a bank gives them (-1: none).
 * @param {string[]} header
 * @returns {Columns}
 */
export function guessColumns(header) {
  return {
    date: find(header, [/^(transaction |trans\.? |posting |post(ed)? )?date$/i, /date/i]),
    payee: find(header, [/^(payee|merchant|name)$/i, /^description$/i, /desc|payee|merchant|memo|details|name/i]),
    amount: find(header, [/^amount$/i, /amount/i]),
    debit: find(header, [/^(debit|withdrawals?|money out|spent)$/i, /debit|withdraw/i]),
    credit: find(header, [/^(credit|deposits?|money in|received)$/i, /credit|deposit/i]),
    id: find(header, [/^(transaction ?id|reference( number| no\.?)?|ref(erence)?|fitid|id)$/i]),
  };
}

/**
 * A date as YYYY-MM-DD, from the ways banks write it: 2026-12-14, 12/14/2026, 12/14/26,
 * 20261214, Dec 14, 2026. Month first, as US banks write it; null when it can't be read.
 * @param {string} s
 */
export function parseDate(s) {
  const v = s.trim();
  /** @param {number} y @param {number} m @param {number} d */
  const ok = (y, m, d) => {
    const x = new Date(Date.UTC(y, m - 1, d));
    return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null;
  };
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v);
  if (m) return ok(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/.exec(v);
  if (m) return ok(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[1], +m[2]);
  m = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
  if (m) return ok(+m[1], +m[2], +m[3]);
  m = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/.exec(v);
  if (m) {
    const month = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[1].toLowerCase()) + 1;
    return month ? ok(+m[3], month, +m[2]) : null;
  }
  return null;
}

/**
 * An amount as a number: "$1,234.56", "-12.00", "(12.00)" (negative), "12.00 CR", "12.00-". Empty
 * or unreadable: null.
 * @param {string} s
 */
export function parseAmount(s) {
  let v = s.trim();
  if (!v) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(v)) { sign = -1; v = v.slice(1, -1); }
  if (/\s*DR$/i.test(v)) { sign = -1; v = v.replace(/\s*DR$/i, ''); }
  v = v.replace(/\s*CR$/i, '');
  if (/-$/.test(v)) { sign = -sign; v = v.slice(0, -1); }
  v = v.replace(/[$€£\s,]/g, '');
  if (!/^[-+]?\d*\.?\d+$/.test(v)) return null;
  const n = Number(v) * sign;
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/** A payee as people write it: spaces tidied, and words in capitals (as many banks send them) in title case, short codes (FL) kept. @param {string} s */
export function tidyPayee(s) {
  const v = s.replace(/\s+/g, ' ').trim().slice(0, 200);
  if (v !== v.toUpperCase() || !/[A-Z]{3}/.test(v)) return v;
  return v.replace(/[A-Z][A-Z']{2,}/g, (w) => w[0] + w.slice(1).toLowerCase());
}

/** What's left of a payee once a bank's own words, store numbers and places are taken off, to match the same payee from month to month. @param {string} s */
export function payeeKey(s) {
  const words = s.toLowerCase().replace(/[^a-z\s&']/g, ' ').split(/\s+/)
    .filter((w) => w && !/^(pos|debit|credit|purchase|card|checkcard|check|ach|recurring|payment|online|web|sq|tst|pp|paypal|visa|mc|dbt|crd|ext|withdrawal|deposit|transfer|xx+)$/.test(w));
  return words.slice(0, 3).join(' ');
}

/**
 * A file's rows as transactions, by the columns chosen: dates and amounts read, rows that aren't
 * transactions (totals, blank amounts) left out. spendingPositive: the file shows money out as a
 * positive number (most card files); Seymour keeps it negative, as a bank's own account does.
 * @param {string[][]} body the rows under the header
 * @param {Columns} c
 * @param {boolean} spendingPositive
 * @returns {{ rows: BankRow[], skipped: number }}
 */
export function readRows(body, c, spendingPositive) {
  /** @type {BankRow[]} */ const rows = [];
  let skipped = 0;
  for (const r of body.slice(0, MAX_ROWS)) {
    const date = c.date >= 0 ? parseDate(r[c.date] ?? '') : null;
    let amount = null;
    if (c.amount >= 0) {
      const a = parseAmount(r[c.amount] ?? '');
      amount = a == null ? null : spendingPositive ? -a : a;
    } else if (c.debit >= 0 || c.credit >= 0) {
      const out = c.debit >= 0 ? parseAmount(r[c.debit] ?? '') : null;
      const inn = c.credit >= 0 ? parseAmount(r[c.credit] ?? '') : null;
      if (out != null || inn != null) amount = Math.round(((inn ? Math.abs(inn) : 0) - (out ? Math.abs(out) : 0)) * 100) / 100;
    }
    if (!date || amount == null || amount === 0) { skipped += 1; continue; }
    rows.push({ date, payee: tidyPayee(c.payee >= 0 ? r[c.payee] ?? '' : ''), amount, id: c.id >= 0 && r[c.id] ? r[c.id].slice(0, 120) : null });
  }
  return { rows, skipped };
}

/** Whether a one-amount file most likely shows money out as positive: most of a file's rows are spending. @param {string[][]} body @param {number} amount */
export function guessSpendingPositive(body, amount) {
  if (amount < 0) return false;
  let pos = 0, neg = 0;
  for (const r of body.slice(0, 500)) {
    const a = parseAmount(r[amount] ?? '');
    if (a == null) continue;
    if (a > 0) pos += 1; else if (a < 0) neg += 1;
  }
  return pos > neg;
}

/** @param {string} s */
const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

/**
 * Each row's key: the bank's own ID when the file gives one, else its account, date, amount and
 * payee, with a count for twins (two $5 coffees the same day), so the same file gives the same keys.
 * @param {BankRow[]} rows @param {string} account the account's key
 */
export function rowKeys(rows, account) {
  const acct = account.replace(/^acct:/, '');
  /** @type {Map<string, number>} */ const seen = new Map();
  return rows.map((r) => {
    if (r.id) return `tx:${acct}:id:${r.id.replace(/[^A-Za-z0-9._-]/g, '_')}`;
    const base = `tx:${acct}:${r.date}:${Math.round(r.amount * 100)}:${slug(payeeKey(r.payee) || r.payee) || 'none'}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return `${base}:${n}`;
  });
}

/**
 * The changes an import makes: new rows put (Cleared, as a bank's file lists what posted), rows
 * in the Trash brought back, and rows already here left alone. A new row's payee, sorted before,
 * goes under the same spending line.
 * @param {BankRow[]} rows
 * @param {string} account
 * @param {{ key: string, payee: string | null, line: string | null, trashed: number | boolean }[]} known oldest first
 * @param {number} now
 */
export function importChanges(rows, account, known, now) {
  const keys = rowKeys(rows, account);
  const byKey = new Map(known.map((k) => [k.key, k]));
  /** @type {Map<string, string>} */ const lineOf = new Map();
  for (const k of known) if (k.line && k.payee && !k.trashed) lineOf.set(payeeKey(k.payee), k.line);
  /** @type {import('../db/v2/store.js').Change[]} */ const changes = [];
  /** @type {string[]} */ const added = [];
  let sorted = 0, same = 0, back = 0;
  rows.forEach((r, i) => {
    const k = keys[i];
    const was = byKey.get(k);
    if (was && !was.trashed) { same += 1; return; }
    if (was) {
      changes.push({ o: 'set', t: 'Transactions', k, v: { TrashedAt: null } });
      back += 1; added.push(k);
      return;
    }
    const line = lineOf.get(payeeKey(r.payee)) ?? null;
    if (line) sorted += 1;
    changes.push({ o: 'put', t: 'Transactions', k, v: {
      AccountID: account, TransactionDate: r.date, Amount: r.amount, PayeeName: r.payee || null, BudgetLineID: line, Status: 'Cleared',
      ExternalID: r.id, IsTaxDeductible: 0, TrashedAt: null, CreatedAt: now,
    } });
    added.push(k);
  });
  return { changes, added, sorted, same, back };
}
