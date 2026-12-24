// Reads a bank download (CSV, OFX, QFX) on the device and works out what each line would do. No drawing, no saving.
import { today, addTo, daysBetween } from './dates.js';
import { r2, cleanName, ruleFor, leftOn, fits, usual } from './finance.js';
/** The kind of line, as OFX and QFX files spell it. */
const BANK_KIND = { CREDIT: 'Other credit', DEBIT: 'Other debit', INT: 'Interest', DIV: 'Dividend', FEE: 'Fee', SRVCHG: 'Service charge', DEP: 'Deposit', ATM: 'Cash machine', POS: 'Card purchase', XFER: 'Transfer', CHECK: 'Check', PAYMENT: 'Payment', CASH: 'Cash withdrawal', DIRECTDEP: 'Direct deposit', DIRECTDEBIT: 'Automatic payment', REPEATPMT: 'Automatic payment', HOLD: 'Hold', OTHER: 'Other' };

export function csvRows(text) {
  const rows = []; let row = []; let cell = ''; let q = false; const head = text.split('\n', 6).join('\n'); const sep = (head.match(/\t/g)?.length ?? 0) > 2 ? '\t' : (head.match(/;/g)?.length ?? 0) > (head.match(/,/g)?.length ?? 0) ? ';' : ',';
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; } else if (c === '"') q = true; else if (c === sep) { row.push(cell.trim()); cell = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell.trim()); cell = ''; rows.push(row); row = []; } else cell += c; }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); } return rows;
}
const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
export function readDate(s, format = '') {
  const x = String(s ?? '').trim(); let m; let y; let mo; let d;
  if ((m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(x)) || (m = /^(\d{4})(\d\d)(\d\d)/.exec(x))) [, y, mo, d] = m;
  else if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(x))) { [, mo, d, y] = m; if (/^D/i.test(format)) [mo, d] = [d, mo]; } else if ((m = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/.exec(x))) { mo = MON.indexOf(m[1].toLowerCase()) + 1; d = m[2]; y = m[3]; } else return null;
  y = Number(y) < 100 ? 2000 + Number(y) : Number(y); mo = Number(mo); d = Number(d); if (mo < 1 || mo > 12 || d < 1 || d > new Date(y, mo, 0).getDate()) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
export function readAmount(s) { let x = String(s ?? '').replace(/[$,\s]/g, ''); if (!x) return null; const neg = /^\(.*\)$/.test(x) || /-$/.test(x) || /DR$/i.test(x); x = x.replace(/[()]/g, '').replace(/-$/, '').replace(/(CR|DR)$/i, ''); const n = Number(x); return Number.isFinite(n) ? r2(neg ? -Math.abs(n) : n) : NaN; }
const GUESS = [['PostedDate', /post/i], ['TransactionDate', /date|when/i], ['AmountOut', /debit|withdraw|money out|paid out/i], ['AmountIn', /credit|deposit|money in|paid in/i], ['Balance', /balance/i], ['Amount', /amount|how much|value/i], ['OriginalText', /descr|payee|name|detail|memo|merchant|what/i], ['CheckNumber', /check/i], ['ExternalID', /reference|transaction id|fitid/i], ['Status', /status/i]];
export function guessColumns(header) { const map = {}; const used = new Set(); for (const h of header) { const g = GUESS.find(([k, re]) => !used.has(k) && re.test(h)); if (g) { map[h] = g[0]; used.add(g[0]); } } return map; }
/** { lines, problems, layout, map, header, balance, kind } from a file's text. */
export function readFile(store, text, { layout = null, sign = null } = {}) {
  const raw = String(text ?? '').replace(/^\uFEFF/, ''); const problems = []; const lines = [];
  if (/<STMTTRN>|OFXHEADER/i.test(raw)) {
    const tag = (b, t) => new RegExp(`<${t}>([^<\\r\\n]*)`, 'i').exec(b)?.[1]?.trim() ?? null; const l = store.where('BankFileLayouts', (x) => ['OFX', 'QFX'].includes(x.FileType))[0] ?? null;
    raw.split(/<STMTTRN>/i).slice(1).forEach((b, i) => { const date = readDate(tag(b, 'DTPOSTED')); const amount = readAmount(tag(b, 'TRNAMT')); const name = [tag(b, 'NAME'), tag(b, 'MEMO')].filter(Boolean).join(' '); if (!date || amount === null || Number.isNaN(amount)) problems.push({ row: i + 1, raw: b.replace(/\s+/g, ' ').slice(0, 120), field: date ? 'Amount' : 'Date' }); else lines.push({ n: i + 1, date, posted: date, text: name, amount, bankId: tag(b, 'FITID'), check: tag(b, 'CHECKNUM'), bank: BANK_KIND[(tag(b, 'TRNTYPE') ?? '').toUpperCase()] ?? null }); });
    const bal = readAmount(tag(raw, 'BALAMT')); return { kind: 'QFX', lines, problems, layout: layout ?? l, map: null, header: null, balance: Number.isFinite(bal) ? bal : null, balanceDate: readDate(tag(raw, 'DTASOF')), sure: true };
  }
  const rows = csvRows(raw).filter((r) => r.some((c) => c)); if (!rows.length) return { kind: 'CSV', lines, problems, layout, map: {}, header: [], balance: null, sure: false };
  const known = store.where('BankFileLayouts', (x) => x.HeaderText && x.FileType === 'CSV'); let at = -1; let lay = layout;
  for (let i = 0; i < Math.min(12, rows.length) && at < 0; i++) { const h = rows[i].join(',').toLowerCase(); const k = known.find((x) => x.HeaderText.toLowerCase() === h); if (k) { at = i; lay ??= k; } }
  const sure = at >= 0; if (at < 0) at = rows.findIndex((r) => { const g = Object.values(guessColumns(r)); return (g.includes('TransactionDate') || g.includes('PostedDate')) && (g.includes('Amount') || g.includes('AmountOut') || g.includes('AmountIn')); });
  if (at < 0) return { kind: 'CSV', lines, problems, layout: lay, map: {}, header: rows[0], balance: null, sure: false, lost: true };
  const header = rows[at]; let map = null; if (sure && lay?.ColumnMap) try { map = JSON.parse(lay.ColumnMap); } catch { map = null; } map ??= guessColumns(header);
  const col = Object.fromEntries(Object.entries(map).map(([h, k]) => [k, header.indexOf(h)])); const g = (r, k) => (col[k] >= 0 ? r[col[k]] : null);
  const style = sign ?? lay?.AmountStyle ?? null; const plus = style === 'One column with spending as positive'; let balance = null; let balanceDate = null;
  rows.slice(at + 1).forEach((r, i) => {
    const date = readDate(g(r, 'TransactionDate') ?? g(r, 'PostedDate'), lay?.DateFormat); let amount;
    if (col.Amount >= 0) { amount = readAmount(g(r, 'Amount')); if (plus && Number.isFinite(amount)) amount = r2(-amount); } else { const o = readAmount(g(r, 'AmountOut')); const n = readAmount(g(r, 'AmountIn')); amount = o === null && n === null ? null : r2(Math.abs(n ?? 0) - Math.abs(o ?? 0)); }
    if (!date || amount === null || Number.isNaN(amount)) { problems.push({ row: at + i + 2, raw: r.join(', ').slice(0, 120), field: date ? 'Amount' : 'Date' }); return; }
    const t = g(r, 'OriginalText') ?? ''; lines.push({ n: at + i + 2, date, posted: readDate(g(r, 'PostedDate'), lay?.DateFormat) ?? date, text: t, amount, bankId: g(r, 'ExternalID') || null, check: g(r, 'CheckNumber') || /\bCHECK\s*#?\s*(\d{2,})/i.exec(t)?.[1] || null, pending: /pending/i.test(g(r, 'Status') ?? '') });
    const b = readAmount(g(r, 'Balance')); if (Number.isFinite(b) && b !== null && (!balanceDate || date >= balanceDate)) { balance = b; balanceDate = date; }
  });
  return { kind: 'CSV', lines, problems, layout: lay, map, header, balance, balanceDate, sure };
}
const near = (a, b) => { const x = cleanName(a); const y = cleanName(b); if (!x || !y) return false; if (x.includes(y) || y.includes(x)) return true; const w = x.split(' ').filter((z) => z.length > 3); return w.some((z) => y.split(' ').some((q) => q.startsWith(z.slice(0, 5)))); };
/** What each line would do: Skip (already here), Update (a pending line posted), or Add, with the rule, bill, check or transfer it fits. */
export function planImport(store, account, lines) {
  const mine = store.where('Transactions', { AccountID: account.ID }); const used = new Set(); const usedBill = new Set(); const paired = new Set();
  return lines.map((l) => {
    const free = mine.filter((t) => !used.has(t.ID)); const T = (t) => t.OriginalText ?? t.PayeeName;
    let hit = (l.bankId && free.find((t) => t.ExternalID === l.bankId)) || null;
    hit ??= free.find((t) => t.Status !== 'Pending' && r2(t.Amount) === l.amount && Math.abs(daysBetween(t.TransactionDate, l.date)) <= 1 && ((l.check && t.CheckNumber === l.check) || near(T(t), l.text) || near(t.PayeeName, l.text))) ?? null;
    if (hit) { used.add(hit.ID); return { l, act: 'Skip', why: 'Already here', hit }; }
    const pend = free.find((t) => t.Status === 'Pending' && Math.sign(t.Amount) === Math.sign(l.amount) && daysBetween(t.TransactionDate, l.date) >= 0 && daysBetween(t.TransactionDate, l.date) <= 7 && near(T(t), l.text) && (r2(t.Amount) === l.amount || Math.abs(t.Amount) <= 1.01 || (Math.abs(l.amount) > Math.abs(t.Amount) && Math.abs(l.amount) <= Math.abs(t.Amount) * 1.35)));
    const rule = ruleFor(store, { text: l.text, amount: l.amount, accountId: account.ID });
    if (pend) { used.add(pend.ID); const tip = r2(Math.abs(l.amount) - Math.abs(pend.Amount)); return { l, act: 'Update', why: Math.abs(pend.Amount) <= 1.01 ? 'The $1 hold became the real amount' : tip > 0 ? `Pending line posted, $${tip.toFixed(2)} more with the tip` : 'Pending line posted', hit: pend, rule }; }
    const check = l.check && l.amount < 0 ? store.where('ChecksAndMoneyOrders', (c) => c.CheckNumber === l.check && c.Direction === 'Written' && !['Cleared', 'Void'].includes(c.Status) && (!c.AccountID || c.AccountID === account.ID))[0] ?? null : null;
    const bill = store.where('ExpectedPayments', (e) => { if (usedBill.has(e.ID) || !['Upcoming', 'Scheduled', 'Late', 'Extended', 'Partly paid'].includes(e.Status)) return false; const r = store.get('RecurringTransactions', e.RecurringTransactionID); const left = leftOn(store, e); return Math.sign(left) === Math.sign(l.amount) && Math.abs(daysBetween(e.DueDate, l.date)) <= 12 && Math.abs(left - l.amount) <= (Math.abs(left) * (r?.AmountTolerancePercent ?? 5)) / 100 + 0.005 && fits(r ?? { PayeeName: e.Name }, l.text); })[0] ?? null; if (bill) usedBill.add(bill.ID);
    const other = !bill && !check ? store.where('Transactions', (t) => t.AccountID && t.AccountID !== account.ID && !t.TransferTransactionID && !paired.has(t.ID) && r2(t.Amount) === r2(-l.amount) && Math.abs(daysBetween(t.TransactionDate, l.date)) <= 5 && (t.IsTransfer || /XFER|TRANSFER|AUTOPAY|PMT|PAYMENT/i.test(`${t.OriginalText ?? ''} ${t.PayeeName ?? ''} ${l.text}`)))[0] ?? null : null; if (other) paired.add(other.ID);
    const why = check ? `Clears check ${check.CheckNumber} to ${check.PayeeName ?? 'someone'}` : bill ? `Pays ${bill.Name}` : other ? `Transfer with ${store.get('Accounts', other.AccountID)?.Name}` : rule ? `Rule: ${rule.MatchText}` : 'New, no category yet';
    return { l, act: 'Add', why, rule, check, bill, other };
  });
}
export { today, addTo, usual };
