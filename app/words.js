// The catalog's parts (docs/architecture.md, "No words in components"): long words only a
// few screens show, such as every setting's help, the Switching from… guides and the
// takeout's README, are files of their own that load with the screens that show them, so
// the first download keeps to its budget (docs/quality-plan.md, Found). A screen names the
// parts it needs (lazyScreen in app/lazy.js); a sheet or a job that can start elsewhere
// asks for them itself (useWords, wordsFor). The code rules check that every file using a
// part's words names that part (scripts/rules.test.js).

import { useEffect, useState } from 'preact/hooks';
import { addWords, getLocale } from '@core/catalog.js';
import { PARTS } from './catalog/parts.js';
import { SPEC_FILES } from './catalog/spec/files.js';

export { PARTS };

/** @typedef {keyof typeof PARTS} Part */

/** @type {Record<string, Record<Part, () => Promise<{ default: Record<string, any> }>>>} */
const FILES = {
  'en-US': {
    ...SPEC_FILES,
    switching: () => import('./catalog/en-switching.js'),
    takeout: () => import('./catalog/en-takeout.js'),
    imports: () => import('./catalog/en-imports.js'),
    settings: () => import('./catalog/en-settings.js'),
    help: () => import('./catalog/en-help.js'),
    starters: () => import('./catalog/en-starters.js'),
    pile: () => import('./catalog/en-pile.js'),
    look: () => import('./catalog/en-look.js'),
    prompts: () => import('./catalog/en-prompts.js'),
    eventform: () => import('./catalog/en-eventform.js'),
    pdates: () => import('./catalog/en-pdates.js'),
    goals: () => import('./catalog/en-goals.js'),
    credit: () => import('./catalog/en-credit.js'),
    freestuff: () => import('./catalog/en-freestuff.js'),
    income: () => import('./catalog/en-income.js'),
    liabilities: () => import('./catalog/en-liabilities.js'),
    nutrition: () => import('./catalog/en-nutrition.js'),
    sides: () => import('./catalog/en-sides.js'),
    snacks: () => import('./catalog/en-snacks.js'),
    beverages: () => import('./catalog/en-beverages.js'),
    dental: () => import('./catalog/en-dental.js'),
    hygiene: () => import('./catalog/en-hygiene.js'),
    mental: () => import('./catalog/en-mental.js'),
    institutions: () => import('./catalog/en-institutions.js'),
    laws: () => import('./catalog/en-laws.js'),
    elections: () => import('./catalog/en-elections.js'),
    knowledge: () => import('./catalog/en-knowledge.js'),
    movies: () => import('./catalog/en-movies.js'),
    radio: () => import('./catalog/en-radio.js'),
    standup: () => import('./catalog/en-standup.js'),
    television: () => import('./catalog/en-television.js'),
    theater: () => import('./catalog/en-theater.js'),
    regulations: () => import('./catalog/en-regulations.js'),
    locals: () => import('./catalog/en-locals.js'),
    heritage: () => import('./catalog/en-heritage.js'),
    attractions: () => import('./catalog/en-attractions.js'),
    fauna: () => import('./catalog/en-fauna.js'),
    flora: () => import('./catalog/en-flora.js'),
    fungi: () => import('./catalog/en-fungi.js'),
    microbes: () => import('./catalog/en-microbes.js'),
    sources: () => import('./catalog/en-sources.js'),
    apps: () => import('./catalog/en-apps.js'),
    systems: () => import('./catalog/en-systems.js'),
    checkin: () => import('./catalog/en-checkin.js'),
    money: () => import('./catalog/en-money.js'),
    habit: () => import('./catalog/en-habit.js'),
    weather: () => import('./catalog/en-weather.js'),
    watches: () => import('./catalog/en-watches.js'),
    jobs: () => import('./catalog/en-jobs.js'),
    products: () => import('./catalog/en-products.js'),
    documents: () => import('./catalog/en-documents.js'),
    lists: () => import('./catalog/en-lists.js'),
    resume: () => import('./catalog/en-resume.js'),
    schools: () => import('./catalog/en-schools.js'),
    courses: () => import('./catalog/en-courses.js'),
    contacts: () => import('./catalog/en-contacts.js'),
    bills: () => import('./catalog/en-bills.js'),
    vehicles: () => import('./catalog/en-vehicles.js'),
    watchlist: () => import('./catalog/en-watchlist.js'),
    recalls: () => import('./catalog/en-recalls.js'),
    civic: () => import('./catalog/en-civic.js'),
    updates: () => import('./catalog/en-updates.js'),
    pets: () => import('./catalog/en-pets.js'),
    network: () => import('./catalog/en-network.js'),
    insurance: () => import('./catalog/en-insurance.js'),
    investments: () => import('./catalog/en-investments.js'),
    restaurants: () => import('./catalog/en-restaurants.js'),
    flights: () => import('./catalog/en-flights.js'),
    trips: () => import('./catalog/en-trips.js'),
    music: () => import('./catalog/en-music.js'),
    games: () => import('./catalog/en-games.js'),
    books: () => import('./catalog/en-books.js'),
    notebook: () => import('./catalog/en-notebook.js'),
    gifts: () => import('./catalog/en-gifts.js'),
    websites: () => import('./catalog/en-websites.js'),
    devices: () => import('./catalog/en-devices.js'),
    taxes: () => import('./catalog/en-taxes.js'),
    budget: () => import('./catalog/en-budget.js'),
    meals: () => import('./catalog/en-meals.js'),
    groceries: () => import('./catalog/en-groceries.js'),
    recipes: () => import('./catalog/en-recipes.js'),
    fitness: () => import('./catalog/en-fitness.js'),
    medical: () => import('./catalog/en-medical.js'),
    garden: () => import('./catalog/en-garden.js'),
    collections: () => import('./catalog/en-collections.js'),
    expire: () => import('./catalog/en-expire.js'),
    brief: () => import('./catalog/en-brief.js'),
    trip: () => import('./catalog/en-trip.js'),
    rows: () => import('./catalog/en-rows.js'),
    menus: () => import('./catalog/en-menus.js'),
    services: () => import('./catalog/en-services.js'),
    source: () => import('./catalog/en-source.js'),
    social: () => import('./catalog/en-social.js'),
    feedback: () => import('./catalog/en-feedback.js'),
    guide: () => import('./catalog/en-guide.js'),
    modules: () => import('./catalog/en-modules.js'),
    go: () => import('./catalog/en-go.js'),
  },
};

/** @type {Map<string, Promise<void>>} */
const loading = new Map();
/** @type {Set<string>} */
const loaded = new Set();
const id = (/** @type {Part} */ part) => `${getLocale()}:${part}`;

/** Loads a part of the catalog for the words' language, once. @param {Part} part */
export function wordsFor(part) {
  const key = id(part);
  let p = loading.get(key);
  if (!p) {
    const load = (FILES[getLocale()] ?? FILES['en-US'])[part];
    p = load().then((m) => { addWords(m.default); loaded.add(key); });
    p.catch(() => loading.delete(key)); // tried again next time, after a failed load (offline before it was kept)
    loading.set(key, p);
  }
  return p;
}

/** Whether the parts are in already. @param {Part[]} parts */
export const haveWords = (parts) => parts.every((p) => loaded.has(id(p)));

/**
 * For a component that shows a part's words: true once they're in. Until then it draws
 * nothing (or a busy box), which is rarely seen, since the parts load soon after the app
 * opens (preloadWords) and with the screens that show them.
 * @param {...Part} parts
 */
export function useWords(...parts) {
  const [ready, setReady] = useState(() => haveWords(parts));
  useEffect(() => {
    if (ready) return;
    let on = true;
    Promise.all(parts.map(wordsFor)).then(() => { if (on) setReady(true); }).catch((e) => console.error('Loading words', e));
    return () => { on = false; };
  }, [ready]);
  return ready;
}

/** Every part's loader, for the idle fetch soon after the app opens (preloadScreens in app/lazy.js). */
export function preloadWords() {
  return /** @type {Part[]} */ (Object.keys(PARTS)).map((p) => () => wordsFor(p));
}
