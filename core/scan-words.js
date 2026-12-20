// What a scanned page's words say about it (Files, December 20; app/ocr.js reads the words):
// the first date written on it and what kind of paper it looks like. No DOM; tested in
// core/scan-words.test.js.

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
const real = (/** @type {number} */ y, /** @type {number} */ m, /** @type {number} */ d) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return y >= 1900 && y <= 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
};

/**
 * The first date written on a page (12/05/2026, 2026-12-05, December 5, 2026, Dec 5 2026), as
 * YYYY-MM-DD, or null. US order for slashes, as US papers write them.
 * @param {string} text
 */
export function firstDate(text) {
  /** @type {{ at: number, day: string }[]} */ const found = [];
  for (const m of text.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/g)) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const day = real(y, Number(m[1]), Number(m[2]));
    if (day) found.push({ at: /** @type {number} */ (m.index), day });
  }
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    const day = real(Number(m[1]), Number(m[2]), Number(m[3]));
    if (day) found.push({ at: /** @type {number} */ (m.index), day });
  }
  for (const m of text.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})\b/gi)) {
    const month = MONTHS.findIndex((x) => x.startsWith(m[1].toLowerCase().slice(0, 3))) + 1;
    const day = real(Number(m[3]), month, Number(m[2]));
    if (day) found.push({ at: /** @type {number} */ (m.index), day });
  }
  return found.sort((a, b) => a.at - b.at)[0]?.day ?? null;
}

/** Words that say what kind of paper it is, most telling first (Files' kinds). */
const KIND_WORDS = /** @type {const} */ ([
  ['Tax form', /\b(form\s+(w-?2|1099|1098|1040|1095)|w-?2\b|1099-[a-z]+|internal revenue service)/i],
  ['Medical', /\b(patient|diagnosis|prescription|explanation of benefits|provider|clinic)\b/i],
  ['Statement', /\b(statement (date|period)|account summary|beginning balance|ending balance|closing date)\b/i],
  ['Receipt', /\b(subtotal|total due|amount paid|change due|receipt|thank you for (shopping|your purchase))\b/i],
  ['Policy', /\b(policy (number|period)|declarations page|insured|premium)\b/i],
  ['Contract', /\b(agreement|this contract|hereinafter|terms and conditions|signature of)\b/i],
  ['School', /\b(transcript|report card|semester|grade level|student id)\b/i],
  ['Manual', /\b(user'?s? (guide|manual)|instructions|warranty|troubleshooting)\b/i],
  ['Letter', /^\s*dear\b/im],
]);

/** What kind of paper the text looks like, or null. @param {string} text */
export function kindOf(text) {
  return KIND_WORDS.find(([, re]) => re.test(text))?.[0] ?? null;
}
