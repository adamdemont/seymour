import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, headerRow, guessColumns, parseDate, parseAmount, tidyPayee, payeeKey, readRows, guessSpendingPositive, rowKeys, importChanges } from './bank-csv.js';

const CHECKING = `Account: Everyday Checking ending 1234
Date range: 11/01/2026 - 11/30/2026

"Posting Date","Description","Amount","Balance"
11/14/2026,"POS DEBIT GREEN MARKET #1234 FORT MYERS FL","-64.20","1,935.80"
11/13/2026,"PAYROLL, ACME CO","2,000.00","2,000.00"
11/13/2026,"COFFEE CORNER",-5.00,
11/13/2026,"COFFEE CORNER",-5.00,
Total,,,
`;

test('a bank file: lines above the header skipped, quoted commas kept, columns guessed', () => {
  const rows = parseCsv(CHECKING);
  const h = headerRow(rows);
  assert.deepEqual(rows[h], ['Posting Date', 'Description', 'Amount', 'Balance']);
  const c = guessColumns(rows[h]);
  assert.deepEqual(c, { date: 0, payee: 1, amount: 2, debit: -1, credit: -1, id: -1 });
  assert.equal(guessSpendingPositive(rows.slice(h + 1), c.amount), false);
  const { rows: tx, skipped } = readRows(rows.slice(h + 1), c, false);
  assert.equal(skipped, 1); // the Total line
  assert.deepEqual(tx[0], { date: '2026-11-14', payee: 'Pos Debit Green Market #1234 Fort Myers FL', amount: -64.2, id: null });
  assert.equal(tx[1].amount, 2000);
  assert.equal(tx[1].payee, 'Payroll, Acme CO');
});

test('debit and credit columns, card files with spending positive, and the ways amounts are written', () => {
  const c = guessColumns(['Date', 'Merchant', 'Debit', 'Credit', 'Reference']);
  assert.deepEqual(c, { date: 0, payee: 1, amount: -1, debit: 2, credit: 3, id: 4 });
  const { rows } = readRows([['2026-12-01', 'Shell', '41.00', '', 'A1'], ['2026-12-02', 'Refund', '', '12.50', 'A2']], c, false);
  assert.deepEqual(rows.map((r) => r.amount), [-41, 12.5]);
  const card = [['12/01/26', 'Bookstore', '28.00'], ['12/02/26', 'Pizza', '32.50'], ['12/03/26', 'Payment thank you', '-500.00']];
  assert.equal(guessSpendingPositive(card, 2), true);
  assert.deepEqual(readRows(card, { date: 0, payee: 1, amount: 2, debit: -1, credit: -1, id: -1 }, true).rows.map((r) => r.amount), [-28, -32.5, 500]);
  assert.equal(parseAmount('(12.00)'), -12);
  assert.equal(parseAmount('$1,234.56'), 1234.56);
  assert.equal(parseAmount('12.00 DR'), -12);
  assert.equal(parseAmount('12.00-'), -12);
  assert.equal(parseAmount('n/a'), null);
  assert.equal(parseDate('Dec 14, 2026'), '2026-12-14');
  assert.equal(parseDate('20261214'), '2026-12-14');
  assert.equal(parseDate('2/30/2026'), null);
  assert.deepEqual(parseCsv('a;b\n"x;y";2'), [['a', 'b'], ['x;y', '2']]);
  assert.deepEqual(parseCsv('a,b\r\n"line\none","say ""hi"""'), [['a', 'b'], ['line\none', 'say "hi"']]);
});

test('the same file gives the same keys; a second import adds only what is new and sorts payees sorted before', () => {
  assert.equal(payeeKey('POS DEBIT GREEN MARKET #1234 FORT MYERS FL'), 'green market fort');
  assert.equal(payeeKey('Green Market #88 Fort Myers'), 'green market fort');
  assert.equal(tidyPayee('Coffee Corner'), 'Coffee Corner');
  const rows = [
    { date: '2026-11-13', payee: 'Coffee Corner', amount: -5, id: null },
    { date: '2026-11-13', payee: 'Coffee Corner', amount: -5, id: null },
    { date: '2026-11-14', payee: 'GREEN MARKET #1234', amount: -64.2, id: null },
  ];
  const keys = rowKeys(rows, 'acct:everyday-checking');
  assert.deepEqual(keys, ['tx:everyday-checking:2026-11-13:-500:coffee-corner:1', 'tx:everyday-checking:2026-11-13:-500:coffee-corner:2', 'tx:everyday-checking:2026-11-14:-6420:green-market:1']);
  assert.deepEqual(rowKeys(rows, 'acct:everyday-checking'), keys);
  const known = [
    { key: keys[0], payee: 'Coffee Corner', line: null, trashed: 0 },
    { key: keys[1], payee: 'Coffee Corner', line: null, trashed: 1 },
    { key: 'tx:old', payee: 'Green Market #77', line: 'line:groceries', trashed: 0 },
  ];
  const r = importChanges(rows, 'acct:everyday-checking', known, 1);
  assert.equal(r.same, 1);
  assert.equal(r.back, 1);
  assert.equal(r.sorted, 1);
  assert.deepEqual(r.changes[0], { o: 'set', t: 'Transactions', k: keys[1], v: { TrashedAt: null } });
  assert.equal(r.changes[1].v.BudgetLineID, 'line:groceries');
  assert.equal(r.changes[1].v.AccountID, 'acct:everyday-checking');
  assert.equal(r.changes[1].v.Status, 'Cleared');
  assert.deepEqual(rowKeys([{ date: '2026-11-13', payee: 'x', amount: -5, id: 'TX 991/2' }], 'acct:a'), ['tx:a:id:TX_991_2']);
});
