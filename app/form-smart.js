// How every records form lays itself out and helps (Adam, December 20: "forms need way more work
// to be ready with pre-loaded data for dropdowns and lookups, and for the aesthetics and number of
// relevant form fields"). The form and UX designers' rules, applied by what a field IS, so all of
// Seymour's ~300 forms get them, and every form added later does too:
//
// - Width by kind: short values (dates, amounts, counts, a short choice) sit three to a row on a
//   computer and two on a phone; names, addresses, links and notes take the whole row.
// - Sections in long forms: what it is first, then When, Money, Where and how to reach, Notes, and
//   More details folded away (currency, time zone, file links, outside IDs: the fields most people
//   never change). The fold opens by itself when one of them has a value.
// - Standard lists by what a column holds (a currency code, a country, a state, a time zone), and
//   suggestions from your own earlier rows for plain words (an aisle, a store, a color).
// - Defaults a person would type anyway: US dollars, the United States, this device's time zone,
//   today for a log's date, now for a log's moment.
// - The right keyboard and a unit beside the box ($, mi, min, %), and tidying when you leave a box
//   (a phone number written (555) 555-0123, an email in lower case, a web address with https://).
//
// Pure: no screen, no library. app/RecordsScreen.jsx renders what this says.

/** @typedef {import('@db/v2/records.js').FieldSpec} FieldSpec */
/** @typedef {'s' | 'm' | 'l'} Size */
/** @typedef {'main' | 'when' | 'money' | 'reach' | 'notes' | 'more'} Section */
/**
 * What a field gets: its width, its section, its input's kind, keyboard and unit, a list to pick
 * from or suggestions to type from, and how it's tidied.
 * @typedef {{ size: Size, section: Section, type?: string, inputMode?: string, prefix?: string, suffix?: string,
 *   choices?: string, suggest?: string, history?: boolean, tidy?: 'phone' | 'email' | 'url' | 'zip' }} Smart
 */

/** The order of a long form's sections. */
export const SECTIONS = /** @type {const} */ (['main', 'when', 'money', 'reach', 'notes', 'more']);

/** A form this long gets section headings (shorter ones read fine as one list). */
export const SECTION_MIN = 7;

/** Columns that hold a phone number, an email address, a ZIP code. */
const PHONE = /(^|[a-z])(Phone|PhoneNumber|Mobile|Fax)$/;
const EMAIL = /(^|[a-z])Email$/;
const ZIP = /^(Zip|ZipCode|PostalCode|Zip5)$/;
/** Columns about where something is, or how to reach it. */
const REACH = /(^|[a-z])(Address|AddressText|Street|City|County|PlaceName|Location|LocationText|Email|Phone|ZipCode|Zip|PostalCode)$|^(URL|WebsiteURL|Website|MeetingURL|ProfileURL|PortalURL|LinkedIn|LinkedInSlug|SupportURL|OutageURL)$/;
/** Columns most people never change, folded under More details. */
const MORE = /^(CurrencyCode|TimeZone|Icon|IsArchived|SortOrder)$|(Slug|TaxonID|ReferenceNumber|ExternalID|WikidataID)$|^(Photo|Receipt|File|Document|Certificate|Credential|Calendar|Results|FullText|Info|Cover|Image|Observation|Repository|Platform)URL$/;
/** Plain words worth suggesting from earlier rows (never names, numbers or anything private). */
const NO_HISTORY = /(Name|^Title|Notes?|Description|Summary|Content|Body|Text|Number|Serial|Identifier|LastFour|Last4|Code|URL|Email|Phone|Username|Address|Key|ID|Review|Story|Steps|Instructions|Ingredients|Why|Reason|Citation|Note|Comment|Question|Answer|Password|Secret)$/;

/** Units shown beside a number box, by what its column counts. */
const UNITS = /** @type {[RegExp, string][]} */ ([
  [/(Miles|Mileage|Odometer)$/, 'mi'], [/Minutes$/, 'min'], [/Hours$/, 'hr'], [/(Days|DaysBefore|DaysAfter)$/, 'days'], [/Weeks$/, 'wk'],
  [/Months$/, 'mo'], [/(^Years|Years$|YearsOf[A-Z]\w*)$/, 'yr'], [/(Percent|Pct|Rate|APR|APY|Share)$/, '%'], [/(Pounds|WeightLb|Weight)$/, 'lb'],
  [/Ounces$/, 'oz'], [/Inches$/, 'in'], [/Feet$/, 'ft'], [/(SquareFeet|Sqft)$/, 'sq ft'], [/Acres$/, 'acres'], [/Gallons$/, 'gal'],
  [/(Calories|CaloriesBurned|Kcal)$/, 'cal'], [/HeartRate$/, 'bpm'], [/(Fahrenheit|TempF)$/, '°F'], [/Grams$/, 'g'], [/Milligrams$|Mg$/, 'mg'],
]);
/** Rates that are not percentages (a heart rate, an hourly rate). */
const NOT_PERCENT = /(HeartRate|HourlyRate|PayRate|Rate[A-Z]|BillRate|ExchangeRate)$/;

/** Standard lists by what a text column holds. */
const LISTED = /** @type {[RegExp, string][]} */ ([
  [/^(CurrencyCode|Currency)$/, 'currencies'],
  [/^(Country|CountryCode|IssuingCountry|IssuingCountryCode|BirthCountry|Citizenship|Nationality)$/, 'countries'],
  [/(^|[a-z])(State|StateCode)$/, 'states'],
  [/^(Language|LanguageCode|PreferredLanguage)$/, 'languages'],
  [/^TimeZone$/, 'timeZones'],
]);
/** Suggestions (typed freely, with a list to pick from) by what a text column holds. */
const SUGGESTED = /** @type {[RegExp, string][]} */ ([
  [/^(Unit|Units|QuantityUnit|DoseUnit|ServingUnit)$/, 'measureUnits'],
  [/^(Color|PaintColor|Colors)$/, 'colors'],
  [/^(Relationship|RelationshipType|Relation)$/, 'relationships'],
  [/^(Size|ShoeSize|ShirtSize|PantsSize|DressSize)$/, 'sizes'],
  [/^Breed$/, 'breeds'],
  [/^(MedicationName|DrugName|MedicineName)$/, 'medicationNames'],
  [/^(Bank|BankName|Lender|LenderName|Servicer|CreditUnion|InstitutionName|FinancialInstitution)$/, 'banks'],
  [/^(School|SchoolName|College|CollegeName|University)$/, 'colleges'],
]);

/** Lists too long to offer whole: they offer the closest names once two letters are typed. */
export const SEARCHED = new Set(['breeds', 'medicationNames', 'banks', 'colleges']);

/**
 * The closest names in a long list for what's typed: names that start with it first, then names
 * with a word that does, then any that hold it; at most `max`.
 * @param {readonly (readonly [string, string])[]} list @param {string} typed @param {number} [max]
 * @returns {(readonly [string, string])[]}
 */
export function closest(list, typed, max = 30) {
  const q = typed.trim().toLowerCase();
  if (q.length < 2) return [];
  /** @type {(readonly [string, string])[][]} */ const tiers = [[], [], []];
  for (const c of list) {
    const n = c[0].toLowerCase(), i = n.indexOf(q);
    if (i < 0) continue;
    const tier = i === 0 ? 0 : /[\s(-]/.test(n[i - 1]) ? 1 : 2;
    if (tiers[0].length >= max) break;
    tiers[tier].push(c);
  }
  // Within each kind of match, the shortest name first ("Beagle" before "Beaglier").
  return tiers.flatMap((x) => x.sort((a, b) => a[0].length - b[0].length)).slice(0, max);
}

/** Whether a choice's options are all short (a dropdown that fits a third of the row). @param {readonly string[] | undefined} o */
const shortOptions = (o) => Boolean(o && o.length && o.every((x) => x.length <= 16));

/**
 * What one field gets, from its column and its kind. A module's own field can say otherwise
 * (size, section, more), and what the module already gives it (a list, a pick, options) wins.
 * @param {{ col: string, wide?: boolean, more?: boolean, size?: Size, section?: Section, choices?: unknown, pick?: string, create?: unknown, suggest?: unknown, place?: string, checks?: unknown, options?: readonly string[], loose?: boolean, lookup?: string }} f
 * @param {FieldSpec} spec
 * @returns {Smart}
 */
export function smartOf(f, spec) {
  const col = f.col;
  /** @type {Smart} */ const s = { size: 'm', section: 'main' };
  const plainText = spec.type === 'text' && !f.choices && !f.pick && !f.create && !f.suggest && !f.checks;
  // Lists by what the column holds.
  if (plainText) {
    for (const [re, name] of LISTED) if (re.test(col) && (spec.max == null || spec.max >= 2) && !(name === 'states' && (spec.max ?? 200) > 60 && !/Code$/.test(col) && col !== 'State')) { s.choices = name; break; }
    if (!s.choices) for (const [re, name] of SUGGESTED) if (re.test(col)) { s.suggest = name; break; }
    if (!s.choices && !s.suggest && !NO_HISTORY.test(col) && !spec.last4 && !spec.digits && (spec.max ?? 200) <= 120) s.history = true;
  }
  if (f.lookup) { s.suggest = f.lookup; s.history = false; }
  // Kind of input, keyboard, unit and tidying.
  if (spec.type === 'text' && PHONE.test(col)) Object.assign(s, { type: 'tel', inputMode: 'tel', tidy: 'phone' });
  else if (spec.type === 'text' && EMAIL.test(col)) Object.assign(s, { type: 'email', inputMode: 'email', tidy: 'email' });
  else if (spec.type === 'text' && ZIP.test(col)) Object.assign(s, { inputMode: 'numeric', tidy: 'zip' });
  else if (spec.type === 'url') s.tidy = 'url';
  if (spec.type === 'money') s.prefix = '$';
  if (spec.type === 'whole' || spec.type === 'number') {
    for (const [re, unit] of UNITS) if (re.test(col) && !(unit === '%' && NOT_PERCENT.test(col))) { s.suffix = unit; break; }
  }
  // Width.
  const typed = (spec.type === 'ref' && f.create) || (spec.type === 'text' && f.pick);
  if (spec.type === 'long' || spec.type === 'multi' || f.checks || f.place || f.wide) s.size = 'l';
  else if (spec.type === 'url' || (spec.type === 'text' && (/(^Name|Name$|^Title$|Address|AddressText|Street|Headline)$/.test(col) || (spec.max ?? 200) > 200))) s.size = 'l';
  else if (['date', 'month', 'time', 'whole', 'number', 'money', 'partial'].includes(spec.type) || spec.last4 || spec.digits || s.tidy === 'zip') s.size = 's';
  else if (spec.type === 'choice' && shortOptions(f.options ?? spec.options) && !typed) s.size = 's';
  else if (spec.type === 'text' && (spec.max ?? 200) <= 12 && !s.choices) s.size = 's';
  // Section.
  // A field the form must have is never folded away.
  if ((f.more || MORE.test(col) || s.choices === 'currencies' || s.choices === 'timeZones') && !spec.required) s.section = 'more';
  else if (spec.type === 'long') s.section = 'notes';
  else if (['date', 'datetime', 'month', 'time', 'partial'].includes(spec.type)) s.section = 'when';
  else if (spec.type === 'money' || (s.suffix === '%' && /(Rate|APR|APY)$/.test(col))) s.section = 'money';
  else if (f.place || REACH.test(col)) s.section = 'reach';
  if (f.size) s.size = f.size;
  if (f.section && !(f.section === 'more' && spec.required)) s.section = f.section;
  return s;
}

/** Log columns whose date is usually today when a row is added (a reading, a workout, a purchase). */
const TODAY = /^(Done|Taken|Logged|Practice|Balance|Visit|Entry|Reading|Checked|Measured|Recorded|Scored|Pulled|Changed|Eaten|Seen|Sent|Received|Transaction|Purchase|Purchased|Paid|Spotted|Observed|Played|Watched|Read|Log|Session|Workout|Meeting|Note)(Date|At|On)$|^(Date|LogDate|EntryDate)$/;

/**
 * Values a new row starts with, by what its columns are, where nothing else gave them one: US
 * dollars, the United States, this device's time zone, today for a log's date, now for its moment.
 * @param {readonly { col: string }[]} fields @param {Record<string, FieldSpec>} specs @param {Date} now @param {string} [zone]
 * @returns {{ [col: string]: any }}
 */
export function smartDefaults(fields, specs, now, zone) {
  /** @type {{ [col: string]: any }} */ const out = {};
  const p2 = (/** @type {number} */ n) => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`;
  for (const f of fields) {
    const spec = specs[f.col];
    if (!spec) continue;
    const ok = (/** @type {string} */ x) => spec.type !== 'choice' || (spec.options ?? []).includes(x);
    if (/^(CurrencyCode|Currency)$/.test(f.col) && ok('USD') && (spec.type === 'text' || spec.type === 'choice')) out[f.col] = 'USD';
    else if (/^(Country|CountryCode)$/.test(f.col) && spec.type === 'text' && (spec.max ?? 2) >= 2) out[f.col] = 'US';
    else if (f.col === 'TimeZone' && spec.type === 'text' && zone) out[f.col] = zone;
    else if (TODAY.test(f.col) && spec.type === 'date') out[f.col] = today;
    else if (TODAY.test(f.col) && spec.type === 'datetime') out[f.col] = Math.floor(now.getTime() / 60_000) * 60_000;
  }
  return out;
}

/**
 * A value tidied when you leave its box: a US phone number as (555) 555-0123, an email address in
 * lower case, a web address with https:// in front, a ZIP code as its five digits. Anything that
 * isn't clearly one of those is left as typed.
 * @param {'phone' | 'email' | 'url' | 'zip' | undefined} kind @param {string} v
 */
export function tidyValue(kind, v) {
  const s = v.trim();
  if (!s || !kind) return v;
  if (kind === 'phone') {
    const ext = s.match(/\s*(?:x|ext\.?|extension)\s*(\d{1,6})\s*$/i);
    const main = ext ? s.slice(0, ext.index) : s;
    if (/[a-z]/i.test(main) || main.startsWith('+') && !main.startsWith('+1')) return v;
    let d = main.replace(/\D/g, '');
    if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
    if (d.length !== 10) return v;
    return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}${ext ? ` x${ext[1]}` : ''}`;
  }
  if (kind === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s.toLowerCase() : v;
  if (kind === 'url') {
    if (/^https?:\/\//i.test(s)) return s;
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(s) ? `https://${s}` : v;
  }
  if (kind === 'zip') { const m = s.match(/^(\d{5})(?:-?\d{4})?$/); return m ? s.replace(/^(\d{5})-?(\d{4})$/, '$1-$2') : v; }
  return v;
}

/**
 * Earlier rows' values for a column, most used first, for suggestions as you type.
 * @param {readonly any[]} rows @param {string} col @param {number} [max]
 */
export function historyOf(rows, col, max = 60) {
  /** @type {Map<string, { word: string, n: number }>} */ const seen = new Map();
  for (const r of rows) {
    const x = r?.[col];
    if (typeof x !== 'string' || !x.trim() || x.length > 120) continue;
    const k = x.trim().toLowerCase();
    const had = seen.get(k);
    if (had) had.n += 1; else seen.set(k, { word: x.trim(), n: 1 });
  }
  return [...seen.values()].sort((a, b) => b.n - a.n || a.word.localeCompare(b.word)).slice(0, max).map((x) => x.word);
}

/**
 * Fields in sections, in the sections' order (each keeping its own order inside), when the form is
 * long enough for headings; else one section, in the module's own order, with only More details
 * folded away.
 * @template {{ col: string }} F
 * @param {readonly F[]} fields @param {(f: F) => Smart} smart
 * @returns {{ id: Section, fields: F[] }[]}
 */
export function sectionsOf(fields, smart) {
  const more = fields.filter((f) => smart(f).section === 'more');
  const rest = fields.filter((f) => smart(f).section !== 'more');
  if (fields.length < SECTION_MIN) return [{ id: /** @type {Section} */ ('main'), fields: rest }, ...(more.length ? [{ id: /** @type {Section} */ ('more'), fields: more }] : [])];
  const by = new Map(SECTIONS.map((s) => [s, /** @type {F[]} */ ([])]));
  for (const f of fields) /** @type {F[]} */ (by.get(smart(f).section)).push(f);
  // A section of one field joins the main one (a heading over a single date reads as clutter), except More details.
  const out = SECTIONS.map((id) => ({ id, fields: /** @type {F[]} */ (by.get(id)) })).filter((s) => s.fields.length);
  const main = out.find((s) => s.id === 'main') ?? (() => { const m = { id: /** @type {Section} */ ('main'), fields: /** @type {F[]} */ ([]) }; out.unshift(m); return m; })();
  for (const s of out) if (s.id !== 'main' && s.id !== 'more' && s.fields.length === 1) { main.fields.push(...s.fields); s.fields = []; }
  return out.filter((s) => s.fields.length);
}
