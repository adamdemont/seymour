// Every word the app shows comes from a catalog by key (docs/architecture.md, "No words
// in components"), so the whole app can be translated by adding a catalog, and so the
// spelling test can check the words in one place. English (US) ships; a catalog for
// another language has the same keys.
//
//   t('frame.section.articles')            → 'Articles'
//   t('frame.add.items', { n: 1204 })      → '1,204 items'   (plural forms by Intl)
//
// A catalog value is a string, with {name} holes, or an object of plural forms
// ({ one: '{n} item', other: '{n} items' }) chosen by Intl.PluralRules for the number in
// values.n. Numbers in holes are formatted for the locale.
//
// Formats (0.12.2): the words are the catalog's language; dates, times and numbers are
// written as that language is written in this device's region (en-US words on a German
// device give "5 Nov" and "1.204"), or with the clock, first day of the week and date
// order chosen in General settings (core/language.js sets them). Every date and number on
// screen goes through num() here and core/time.js, so they all change together.

/** @typedef {string | { zero?: string, one?: string, two?: string, few?: string, many?: string, other: string }} Entry */
/** @typedef {'mdy' | 'dmy' | 'ymd'} DateOrder */

let locale = 'en-US';
/** @type {Record<string, Entry>} */
let entries = {};
let plurals = new Intl.PluralRules(locale);
let formatLocale = 'en-US';
let numbers = new Intl.NumberFormat(formatLocale);
/** @type {{ dateOrder: DateOrder | null, firstDay: number | null }} */
let chosen = { dateOrder: null, firstDay: null };

/** Installs a catalog. Keys missing from it keep English. */
export function setCatalog(/** @type {string} */ loc, /** @type {Record<string, Entry>} */ cat) {
  locale = loc;
  entries = cat;
  plurals = new Intl.PluralRules(locale);
  setFormats({});
}

export const getLocale = () => locale;

/**
 * Adds one part of the catalog, loaded after the rest (app/words.js): words only some
 * screens show, kept out of the first download. Installing a catalog again forgets them.
 */
export function addWords(/** @type {Record<string, Entry>} */ part) {
  entries = { ...entries, ...part };
}

/**
 * The locale dates and numbers are written in: the words' language with a region (this
 * device's, when formats follow it), and the chosen clock as a Unicode extension.
 * @param {string} language the catalog's, 'en-US'
 * @param {string | null | undefined} device the device's locale, navigator.language
 * @param {'h12' | 'h23' | null} [clock]
 */
export function formatLocaleFor(language, device, clock = null) {
  let region;
  try { region = device ? new Intl.Locale(device).maximize().region : undefined; } catch { region = undefined; }
  try {
    const base = new Intl.Locale(language);
    const tag = new Intl.Locale(base.language, { region: region ?? base.region, ...(clock ? { hourCycle: clock } : {}) }).toString();
    return Intl.NumberFormat.supportedLocalesOf([tag]).length ? tag : language;
  } catch { return language; }
}

/**
 * Sets how dates, times and numbers are written. With nothing given, they're written as
 * the catalog's language is in the United States.
 * @param {{ device?: string | null, clock?: 'h12' | 'h23' | null, dateOrder?: DateOrder | null, firstDay?: number | null }} f
 */
export function setFormats({ device = null, clock = null, dateOrder = null, firstDay = null }) {
  formatLocale = formatLocaleFor(locale, device, clock);
  numbers = new Intl.NumberFormat(formatLocale);
  chosen = { dateOrder, firstDay };
}

/** The locale for Intl's dates and numbers (core/time.js). */
export const getFormatLocale = () => formatLocale;
/** The date order chosen in General settings, or null to follow the locale. */
export const getDateOrder = () => chosen.dateOrder;

/** The first day of the week: 1 is Monday, 7 Sunday, as Intl.Locale's week info says. */
export function firstDayOfWeek() {
  if (chosen.firstDay) return chosen.firstDay;
  try {
    const l = /** @type {any} */ (new Intl.Locale(formatLocale));
    const info = typeof l.getWeekInfo === 'function' ? l.getWeekInfo() : l.weekInfo;
    if (Number.isInteger(info?.firstDay)) return info.firstDay;
  } catch { /* an engine without week info */ }
  return 7;
}

/** A number in the locale's digits and grouping, with Intl's options if given. */
export const num = (/** @type {number} */ n, /** @type {Intl.NumberFormatOptions | undefined} */ options = undefined) => (options ? new Intl.NumberFormat(formatLocale, options).format(n) : numbers.format(n));

/**
 * The words for a key, with values filled in. An unknown key returns the key itself,
 * so a missing entry shows up on screen (and in the catalog test) instead of hiding.
 * @param {string} key
 * @param {Record<string, string | number>} [values]
 */
export function t(key, values = {}) {
  const entry = entries[key];
  if (entry === undefined) return key;
  const count = Number(values.n ?? 0);
  // "zero" is a form of its own where the catalog gives one, whatever the language's rules
  // say (English's have no zero form, so "Imported 0 feeds" would read for "Imported nothing").
  const form = typeof entry === 'string' ? entry : ((count === 0 && entry.zero) || (entry[plurals.select(count)] ?? entry.other));
  return form.replace(/\{(\w+)\}/g, (_, name) => {
    const v = values[name];
    if (v === undefined) return `{${name}}`;
    return typeof v === 'number' ? numbers.format(v) : String(v);
  });
}

/** Every key the catalog holds, for the test that each one the app uses exists. */
export const keys = () => Object.keys(entries);

/** A list's count as words: past the cap a list counts to (db/v2/queries.js, LIST_CAP), "1,000+". @param {number} n @param {number} cap */
export const countWords = (n, cap) => (n > cap ? `${numbers.format(cap)}+` : n);
