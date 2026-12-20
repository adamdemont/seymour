// Demo Mode's plain values for any column (docs/demo.md). The jokes and in-jokes are hand-picked, tab
// by tab, in app/demo/rows/ (Adam, December 20: variety, a little something to recognize, never forced);
// this fills what a hand-picked row leaves out (a phone number, a date, an amount) and names a row
// another one needs, plainly and realistically, so nothing here repeats a reference. Fictional people
// and places only; links on example domains, phone numbers in the 555-01xx range kept for fiction,
// last fours only. Pure, so scripts/demo.test.js checks every field of every table gets a value its
// own check accepts.

/** @typedef {import('@db/v2/records.js').FieldSpec} FieldSpec */

const pick = (/** @type {readonly any[]} */ xs, /** @type {number} */ i) => xs[((i % xs.length) + xs.length) % xs.length];

// A person a row names when its hand-picked row doesn't (a gift's recipient): household-name characters,
// as Adam asked (December 20), each from a franchise the hand-picked rows don't use.
export const PEOPLE = ['Kevin Arnold', 'Daria Morgendorffer', 'Steve Urkel', 'Murphy Brown', 'Valerie Frizzle', 'Carmen Sandiego', 'Doug Funnie', 'Lizzie McGuire', 'Laverne DeFazio', 'Mork'];
export const ORGS = ['Riverside Credit Union', 'Main Street Clinic', 'Northgate Services', 'Lakeview Supply Co.', 'Hillcrest Partners', 'Summit Insurance Group', 'Oak Park Library'];
export const PLACES = ['Columbus, OH', 'Dayton, OH', 'Cleveland, OH', 'Cincinnati, OH', 'Toledo, OH'];
const THINGS = ['Spare charger', 'Storage bin', 'Desk lamp', 'Toolbox', 'Travel mug'];
const WORDS_BY_TABLE = /** @type {[RegExp, readonly string[]][]} */ ([
  [/People|Person|Contact|Doctor|Guest|Kid|Child|Patient|Member|Candidate|Official|Reference|Recipient|Date/, PEOPLE],
  [/Organization|Compan|Employer|Insurer|Provider|Bank|Business|Client|Vendor|Agency|Institution|School|Lender|Carrier|Union|Club|Group|Charit|Brand|Store|Shop|Utilit/, ORGS],
  [/Place|Attraction|Trip|Travel|Location|Heritage|Spot|Park|Venue|Establishment|Home|Room|Neighborhood|City/, PLACES],
]);

/** Plain words for a name in a table nothing hand-picked names. @param {string} table */
export const bankFor = (table) => WORDS_BY_TABLE.find(([re]) => re.test(table))?.[1] ?? THINGS;

const slug = (/** @type {string} */ s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'demo';
const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
const isoDay = (/** @type {Date} */ d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

const ENDED = /(Death|Died|Deceased|Passed|Stolen|Disposed|Sold(At|On|Date)|Ended|EndDate|EndedOn|Closed|Cancel|Archiv|Trashed|Retired|Left(At|On|Date)|Divorce|Lost)/;
/** Yes-or-no columns that hide or quiet a row: only the third demo row says yes (Archive, Muted). */
const QUIET = /(Archiv|Hidden|Muted|Paused|Disabled|Deleted|Inactive|Private|Sensitive|Ignored|Dismiss|Spoiler)/;
/** Living things by kingdom, for a species typed in Flora, Fauna, Fungi or Microbes. */
export const KINGDOMS = /** @type {Record<string, string[]>} */ ({
  Plantae: ['Common milkweed', 'Black-eyed Susan', 'Red maple'],
  Animalia: ['Northern cardinal', 'Eastern gray squirrel', 'Monarch butterfly'],
  Fungi: ['Turkey tail', 'Chicken of the woods', 'Oyster mushroom'],
  Bacteria: ['Lactobacillus acidophilus', 'Bacillus subtilis', 'Streptococcus thermophilus'],
});

/** Columns whose date is ahead (renewals, due dates), behind (paid, born), or long ago (born, founded). */
const AHEAD = /(Due|Expir|Renew|Next|Until|Deadline|Ends|EndDate|Review|FollowUp|Start(s)?(Date|At|On)|Scheduled|Departure|Arrival|Target|Goal|Planned|KeepUntil|Refill|Appointment|Event|Check(In|Out))/;
const LONG_AGO = /(Birth|Born|Founded|Built|Since|Hire|Graduat|Married|Adopt|Acquired|Purchase|Bought|Issued|Issue|Opened|Joined|Start)/;

/**
 * A value for one column of a demo row: valid for the field's own check (db/v2/records.js cleanValue), or
 * null where it can't make one (a ref, which the builder fills from rows it made).
 * @param {string} table @param {string} col @param {FieldSpec} f @param {number} i which demo row (0, 1, 2…)
 * @param {{ today: Date, choices?: readonly (readonly [string, string])[], checks?: readonly string[] }} at
 * @returns {string | number | null}
 */
export function demoValue(table, col, f, i, { today, choices, checks }) {
  const day = (/** @type {number} */ days) => isoDay(new Date(today.getTime() + days * 86_400_000));
  // An ending (a pet's death, a job left, a thing sold) stays empty unless the table needs one: the rows are alive and current.
  if (!f.required && ENDED.test(col) && ['date', 'datetime', 'partial', 'month'].includes(f.type)) return null;
  if (checks?.length) return checks.slice(0, 1 + (i % Math.min(2, checks.length))).join(', ');
  if (choices?.length) return pick(choices, i * 7 + 3)[0];
  switch (f.type) {
    case 'check': return QUIET.test(col) ? (i === 2 ? 1 : 0) : i % 2 === 0 ? 1 : 0;
    case 'choice': return f.options?.length ? pick(f.options, i) : null;
    case 'ref': case 'multi': return null;
    case 'date': {
      if (LONG_AGO.test(col) && !AHEAD.test(col)) return day(-(400 + 1210 * i));
      return AHEAD.test(col) ? day(9 + 23 * i) : day(-(3 + 17 * i));
    }
    case 'partial': return day(-(200 + 400 * i)).slice(0, 7);
    case 'month': return day(-(30 + 60 * i)).slice(0, 7);
    case 'datetime': {
      const ms = today.getTime() + (AHEAD.test(col) ? (2 + 5 * i) : -(1 + 6 * i)) * 86_400_000;
      const d = new Date(ms); d.setUTCHours(23 + (i % 3), 30, 0, 0); // evening, Eastern
      return d.getTime();
    }
    case 'time': return pick(['19:30', '22:00', '06:45', '12:15'], i);
    case 'url': return f.required ? `https://www.example.com/${slug(table)}/${i + 1}` : null;
    case 'whole': case 'number': case 'money': {
      const lo = f.min ?? (f.type === 'money' ? 0 : -1e9);
      const hi = f.max ?? 1e9;
      let n;
      if (/Year/.test(col)) n = today.getUTCFullYear() - pick([0, 1, 3], i);
      else if (/Rating|Stars|Score|Level|Priority|Rank/.test(col)) n = 3 + (i % 3);
      else if (/P(er)?c(en)?t|Percent|Rate$/.test(col)) n = pick([4, 12.5, 25, 50], i);
      else if (/Hours|Minutes|Duration|Days|Weeks|Months|Count|Quantity|Qty|Number|Seats|Size|Servings|Reps|Sets|Pages|Episodes|Season/.test(col)) n = pick([3, 7, 12, 1, 24], i);
      else if (/Miles|Mileage|Odometer|Distance/.test(col)) n = pick([3.1, 42000, 86500], i);
      else if (f.type === 'money' || /Amount|Price|Cost|Paid|Value|Balance|Fee|Premium|Salary|Income|Total|Budget|Limit|Payment/.test(col)) n = pick([24.99, 120, 450, 1200, 85.5, 13], i);
      else n = pick([2, 5, 9, 13, 42], i);
      if (n < lo || n > hi) n = Math.min(hi, Math.max(lo, f.type === 'whole' ? Math.round((lo + Math.min(hi, lo + 10)) / 2) : lo));
      return f.type === 'whole' ? Math.round(n) : n;
    }
    case 'long': return f.required ? 'Notes for later.' : null;
    case 'text': {
      if (f.digits) return f.required ? '1'.repeat(f.digits - 4) + pick(['4821', '3307', '9154'], i) : null; // an ID number (a provider's NPI): only when needed, since some are unique
      if (f.last4 || /LastFour|Last4/.test(col)) return pick(['4821', '3307', '9154'], i);
      let s;
      if (/Email/.test(col)) s = `${slug(pick(PEOPLE, i)).replace(/-/g, '.')}@example.com`;
      else if (/Phone|Fax|Mobile/.test(col)) s = `(614) 555-01${pad(10 + (i * 13) % 90)}`;
      else if (/Zip|ZIP|Postal/.test(col)) s = pick(['43215', '43085', '43201'], i);
      else if (/Address|Street/.test(col)) s = `${120 + 37 * i} Main Street, ${pick(PLACES, i)}`;
      else if (/City|Town|PlaceName|Where|Location|Place$|Venue|Region/.test(col)) s = pick(PLACES, i);
      else if (/State$|StateCode/.test(col)) s = 'OH';
      else if (/Country/.test(col)) s = 'US';
      else if (/Currency/.test(col)) s = 'USD';
      else if (/Language/.test(col)) s = 'en';
      else if (/Color/.test(col)) s = pick(['Black', 'Navy', 'Gray'], i);
      else if (/Unit$/.test(col)) s = pick(['each', 'box', 'pack'], i);
      else if (/Code|Number|ID$|Id$|SKU|UPC|Serial|Reference|Receipt|Confirmation|Model|Version/.test(col)) s = `A-${4821 + i * 117}`;
      else if (/Note|Reason|Description|Summary|About|Details|Comment|Why|What|Step|Plan|Tip|Lesson|Feedback|Goal|Result|Outcome|Symptom|Task/.test(col)) { if (!f.required) return null; s = 'See notes'; }
      else if (/Person|Owner|Author|Artist|By$|Name/.test(col) && !/Name$/.test(table) && /Person|Owner|Author|Artist|Contact|Doctor|Teacher|Guest|Host|With/.test(col)) s = pick(PEOPLE, i);
      else if (/Organization|Company|Employer|Issuer|Provider|Insurer|Lender|Bank|Store|Merchant|Payee|Vendor|School/.test(col)) s = pick(ORGS, i);
      else { if (!f.required && !/Name$|^Title$/.test(col)) return null; s = String(pick(bankFor(table), i + col.length)); }
      return s.slice(0, f.max ?? 200);
    }
    default: return null;
  }
}
