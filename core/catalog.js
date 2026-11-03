// Every word the app shows comes from a catalog by key (docs/architecture.md, "No words
// in components"), so the whole app can be translated by adding a catalog, and so the
// spelling test can check the words in one place. English (US) ships; a catalog for
// another language has the same keys.
//
//   t('items.unread')                      → 'Unread'
//   t('items.count', { n: 1204 })          → '1,204 items'   (plural forms by Intl)
//   t('notice.undo')
//
// A catalog value is a string, with {name} holes, or an object of plural forms
// ({ one: '{n} item', other: '{n} items' }) chosen by Intl.PluralRules for the number in
// values.n. Numbers in holes are formatted for the locale.

/** @typedef {string | { zero?: string, one?: string, two?: string, few?: string, many?: string, other: string }} Entry */

let locale = 'en-US';
/** @type {Record<string, Entry>} */
let entries = {};
let plurals = new Intl.PluralRules(locale);
let numbers = new Intl.NumberFormat(locale);

/** Installs a catalog. Keys missing from it keep English. */
export function setCatalog(/** @type {string} */ loc, /** @type {Record<string, Entry>} */ cat) {
  locale = loc;
  entries = cat;
  plurals = new Intl.PluralRules(locale);
  numbers = new Intl.NumberFormat(locale);
}

export const getLocale = () => locale;

/** A number in the locale's digits and grouping. */
export const num = (/** @type {number} */ n) => numbers.format(n);

/**
 * The words for a key, with values filled in. An unknown key returns the key itself,
 * so a missing entry shows up on screen (and in the catalog test) instead of hiding.
 * @param {string} key
 * @param {Record<string, string | number>} [values]
 */
export function t(key, values = {}) {
  const entry = entries[key];
  if (entry === undefined) return key;
  const form = typeof entry === 'string' ? entry : (entry[plurals.select(Number(values.n ?? 0))] ?? entry.other);
  return form.replace(/\{(\w+)\}/g, (_, name) => {
    const v = values[name];
    if (v === undefined) return `{${name}}`;
    return typeof v === 'number' ? numbers.format(v) : String(v);
  });
}

/** Every key the catalog holds, for the test that each one the app uses exists. */
export const keys = () => Object.keys(entries);
