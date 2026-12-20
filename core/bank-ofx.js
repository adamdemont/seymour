// A bank's OFX file (Quicken's .qfx and QuickBooks' .qbo are the same format), read on this
// device (Budget, December 16). Most U.S. banks and card issuers offer one beside CSV, and it
// says the same things every time: each transaction's date, amount (spending already negative),
// payee and the bank's own id for it, so nothing has to be matched by hand. Both the older SGML
// form (tags left open) and the XML form are read. Only the last four characters of an account
// number are ever kept.

/** @typedef {{ date: string, payee: string, amount: string, id: string }} OfxRow */

/** Whether a file's text is OFX. @param {string} text */
export const isOfx = (text) => /^﻿?\s*(OFXHEADER:|<\?xml[^>]*\?>\s*<\?OFX|<OFX>)/i.test(text.slice(0, 2000)) || /<OFX>/i.test(text.slice(0, 4000));

/** A tag's value inside a piece of OFX: up to the next tag or line end (SGML leaves tags open). @param {string} block @param {string} tag */
function value(block, tag) {
  const m = new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i').exec(block);
  return m ? m[1].trim().replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>') : '';
}

/** OFX's date (20240315, 20240315120000.000[-5:EST]) as 2024-03-15, or ''. @param {string} s */
export function ofxDate(s) {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(s);
  if (!m) return '';
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return y > 1900 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${m[1]}-${m[2]}-${m[3]}` : '';
}

/** The account kinds OFX names, as Budget's account types. */
const KINDS = /** @type {Record<string, string>} */ ({ CHECKING: 'Checking', SAVINGS: 'Savings', MONEYMRKT: 'Savings', CD: 'Savings', CREDITLINE: 'Credit Card' });

/**
 * An OFX file's transactions, as rows of text (date, payee, amount, the bank's id), and a name
 * for its account: the bank's name and the last four characters of the account number, never
 * the whole number. @param {string} text
 * @returns {{ rows: OfxRow[], bank: string, lastFour: string, type: string | null }}
 */
export function readOfx(text) {
  const rows = [];
  for (const m of text.matchAll(/<STMTTRN>([\s\S]*?)(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>)/gi)) {
    const b = m[1];
    const date = ofxDate(value(b, 'DTPOSTED') || value(b, 'DTUSER'));
    const amount = value(b, 'TRNAMT').replace(/,/g, '.');
    if (!date || !/^[+-]?\d+(\.\d+)?$/.test(amount)) continue;
    const name = value(b, 'NAME') || value(b, 'PAYEE') || value(b, 'MEMO');
    rows.push({ date, payee: name.slice(0, 200), amount, id: value(b, 'FITID').slice(0, 120) });
  }
  const acct = value(text, 'ACCTID').replace(/\s/g, '');
  const card = /<CCACCTFROM>/i.test(text);
  return {
    rows,
    bank: value(text, 'ORG').slice(0, 80),
    lastFour: acct.length >= 4 ? acct.slice(-4) : '',
    type: card ? 'Credit Card' : KINDS[value(text, 'ACCTTYPE').toUpperCase()] ?? null,
  };
}
