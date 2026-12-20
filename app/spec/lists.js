// The standard lists forms pick from (Adam, December 19: "a user should be able to select a
// 2-digit state code from a dropdown"): each is [value, label] pairs, loaded the first time a form
// that uses it opens. The value is what's kept (OH, US, en, USD, a job title's commons ID); the
// label is what's shown. Big lists (job titles) are typed into with suggestions; short ones are a
// dropdown. Names of countries, languages and currencies come from the browser's own (Intl), so
// they're in the reader's language. Sources: scripts/standard-lists.mjs.

import { ISSUERS } from '../us-places.js';

/** @typedef {readonly [string, string]} Choice */

/** A job title's SOC code (29-1141), once the job titles have loaded. */
const SOC = new Map();
export const socOf = (/** @type {string} */ id) => SOC.get(id) ?? null;

/** Lists short enough for a dropdown; longer ones suggest as you type. */
export const DROPDOWN_MAX = 300;

/** Kinds of diet the design's forms name (Food > Nutrition, Family > Pets food). Diets by health and preference only. */
const DIETS = ['Vegetarian', 'Vegan', 'Pescatarian', 'Gluten-free', 'Dairy-free', 'Nut-free', 'Low sodium', 'Low carb', 'Keto', 'Mediterranean', 'DASH', 'Diabetic-friendly', 'Low FODMAP', 'Renal', 'Heart-healthy'];
/** Nutrients with an FDA Daily Value (21 CFR 101.9), the ones a food label lists. */
const NUTRIENTS = ['Calories', 'Total fat', 'Saturated fat', 'Trans fat', 'Cholesterol', 'Sodium', 'Total carbohydrate', 'Dietary fiber', 'Total sugars', 'Added sugars', 'Protein', 'Vitamin D', 'Calcium', 'Iron', 'Potassium',
  'Vitamin A', 'Vitamin C', 'Vitamin E', 'Vitamin K', 'Thiamin', 'Riboflavin', 'Niacin', 'Vitamin B6', 'Folate', 'Vitamin B12', 'Biotin', 'Pantothenic acid', 'Phosphorus', 'Iodine', 'Magnesium', 'Zinc', 'Selenium', 'Copper', 'Manganese', 'Chromium', 'Molybdenum', 'Chloride', 'Choline'];
const GAMING_PLATFORMS = ['PC (Windows)', 'Mac', 'Linux', 'Steam Deck', 'PlayStation 5', 'PlayStation 4', 'Xbox Series X|S', 'Xbox One', 'Nintendo Switch 2', 'Nintendo Switch', 'Meta Quest', 'iPhone and iPad', 'Android', 'Board or tabletop', 'Other'];
const SPORTS = ['Football', 'Basketball', 'Baseball', 'Softball', 'Soccer', 'Hockey', 'Volleyball', 'Tennis', 'Golf', 'Track and field', 'Cross country', 'Swimming', 'Wrestling', 'Lacrosse', 'Rugby', 'Cricket', 'Boxing',
  'Mixed martial arts', 'Auto racing', 'Cycling', 'Gymnastics', 'Figure skating', 'Skiing', 'Snowboarding', 'Bowling', 'Pickleball', 'Ultimate', 'Esports', 'Other'];
const plain = (/** @type {string[]} */ xs) => xs.map((x) => /** @type {Choice} */ ([x, x]));

/** @type {Record<string, () => Promise<readonly Choice[]>>} */
const LOADERS = {
  states: async () => ISSUERS.filter((p) => p.key.startsWith('state:')).map((p) => /** @type {Choice} */ ([p.key.slice(-2), `${p.key.slice(-2)}: ${p.name}`])),
  countries: async () => {
    const codes = /** @type {string[]} */ ((await import('../../core/lists/countries.json')).default);
    const names = new Intl.DisplayNames(undefined, { type: 'region' });
    return codes.map((c) => /** @type {Choice} */ ([c, names.of(c) ?? c])).sort((a, b) => a[1].localeCompare(b[1]));
  },
  languages: async () => {
    const rows = /** @type {[string, string][]} */ ((await import('../../core/lists/languages.json')).default);
    let names; try { names = new Intl.DisplayNames(undefined, { type: 'language' }); } catch { names = null; }
    return rows.map(([c, n]) => /** @type {Choice} */ ([c, (names && safe(() => names.of(c))) || n])).sort((a, b) => a[1].localeCompare(b[1]));
  },
  currencies: async () => {
    const rows = /** @type {[string, string, string][]} */ ((await import('../../core/lists/currencies.json')).default);
    return rows.map(([c, n]) => /** @type {Choice} */ ([c, `${c}: ${n}`]));
  },
  units: async () => ((await import('../../core/lists/units.json')).default).map((/** @type {string[]} */ [c, n, , s]) => /** @type {Choice} */ ([c, s ? `${n} (${s})` : n])),
  jobTitles: async () => ((await import('../../core/lists/jobTitles.json')).default).map((/** @type {string[]} */ [id, n, code]) => { if (code) SOC.set(id, code); return /** @type {Choice} */ ([id, code ? `${n} (${code})` : n]); }),
  occupations: async () => ((await import('../../core/lists/jobTitles.json')).default).filter((/** @type {string[]} */ r) => /^\d\d-\d\d\d[1-9]$/.test(r[2])).map((/** @type {string[]} */ [, n, code]) => /** @type {Choice} */ ([code, `${n} (${code})`])),
  genres: async () => ((await import('../../core/lists/genres.json')).default).map((/** @type {string[]} */ [id, n, medium]) => /** @type {Choice} */ ([id, medium ? `${n} (${medium})` : n])),
  industries: async () => ((await import('../../core/industries.json')).default.industries).filter((/** @type {string[]} */ [c]) => c.length === 6).map((/** @type {string[]} */ [c, n]) => /** @type {Choice} */ ([c, `${n} (${c})`])),
  subjects: async () => ((await import('../../core/subjects.json')).default.subjects).map((/** @type {string[]} */ [c, n]) => /** @type {Choice} */ ([c, `${n} (${c})`])),
  airports: async () => [...(await (await import('../airports.js')).loadAirports()).values()].map((a) => /** @type {Choice} */ ([a.code, `${a.code}: ${[a.name, a.city !== a.name ? a.city : null, a.region].filter(Boolean).join(', ')}`])),
  topics: async () => plain(['Arts and culture', 'Business', 'Crime', 'Disasters', 'Economy', 'Education', 'Environment', 'Health', 'Human interest', 'Labor', 'Lifestyle', 'Local news', 'Politics', 'Science and technology', 'Society', 'Sports', 'Weather', 'Careers', 'Entertainment', 'Food']),
  diets: async () => plain(DIETS),
  nutrients: async () => plain(NUTRIENTS),
  gamingPlatforms: async () => plain(GAMING_PLATFORMS),
  sports: async () => plain(SPORTS),
};

/** @template T @param {() => T} f @returns {T | null} */
function safe(f) { try { return f(); } catch { return null; } }

/** @type {Map<string, Promise<readonly Choice[]>>} */
const cache = new Map();

/** A list's choices, loaded once. @param {string} name @returns {Promise<readonly Choice[]>} */
export function loadList(name) {
  let p = cache.get(name);
  if (!p) {
    const load = LOADERS[name];
    p = load ? load() : Promise.resolve([]);
    p.catch(() => cache.delete(name));
    cache.set(name, p);
  }
  return p;
}

/** The names of the lists there are. */
export const LISTS = Object.keys(LOADERS);
