// A bank's OFX file (December 16): the old SGML form and the XML form, read the same way.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOfx, readOfx, ofxDate } from './bank-ofx.js';

const sgml = `OFXHEADER:100
DATA:OFXSGML
VERSION:102

<OFX>
<SIGNONMSGSRSV1><SONRS><FI><ORG>Harbor Credit Union<FID>1234</FI></SONRS></SIGNONMSGSRSV1>
<BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>USD
<BANKACCTFROM><BANKID>063100277<ACCTID>000123456789<ACCTTYPE>CHECKING</BANKACCTFROM>
<BANKTRANLIST><DTSTART>20240301<DTEND>20240331
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20240305120000.000[-5:EST]<TRNAMT>-42.17<FITID>2024030501<NAME>GREEN GROCER #12<MEMO>POS PURCHASE
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20240315<TRNAMT>1500.00<FITID>2024031502<NAME>PAYROLL ACME &amp; CO
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>bad<TRNAMT>-1.00<FITID>x
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

const xml = `<?xml version="1.0" encoding="UTF-8"?><?OFX OFXHEADER="200" VERSION="220"?>
<OFX><SIGNONMSGSRSV1><SONRS><FI><ORG>Brightline Card</ORG></FI></SONRS></SIGNONMSGSRSV1>
<CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS><CCACCTFROM><ACCTID>4111111111111111</ACCTID></CCACCTFROM>
<BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20240402</DTPOSTED><TRNAMT>-9.99</TRNAMT><FITID>A1</FITID><NAME>STREAMBOX</NAME></STMTTRN></BANKTRANLIST>
</CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1></OFX>`;

test("an SGML OFX file's transactions, signs as the bank gives them, its bank and only the last four of the account", () => {
  assert.equal(isOfx(sgml), true);
  const r = readOfx(sgml);
  assert.deepEqual(r.rows, [
    { date: '2024-03-05', payee: 'GREEN GROCER #12', amount: '-42.17', id: '2024030501' },
    { date: '2024-03-15', payee: 'PAYROLL ACME & CO', amount: '1500.00', id: '2024031502' },
  ]);
  assert.deepEqual([r.bank, r.lastFour, r.type], ['Harbor Credit Union', '6789', 'Checking']);
  assert.ok(!JSON.stringify(r).includes('123456789'), 'the whole account number is never kept');
});

test('an XML OFX (QFX) credit card file reads the same way', () => {
  assert.equal(isOfx(xml), true);
  const r = readOfx(xml);
  assert.deepEqual(r.rows, [{ date: '2024-04-02', payee: 'STREAMBOX', amount: '-9.99', id: 'A1' }]);
  assert.deepEqual([r.bank, r.lastFour, r.type], ['Brightline Card', '1111', 'Credit Card']);
});

test('a CSV is not OFX, and bad dates read as nothing', () => {
  assert.equal(isOfx('Date,Description,Amount\n2024-03-05,Coffee,-3.00\n'), false);
  assert.equal(ofxDate('20241332'), '');
  assert.equal(ofxDate('19991231'), '1999-12-31');
});
