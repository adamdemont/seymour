// The sections (docs/screens.md, At a glance), in the panel's default order: the fixed
// ones (Weather, Jobs and Products, added December 11, are ones you turn on), the six content sections you can drag into your own order, Settings.
// Words are in the catalog under frame.section.<id>; `key` is the g-then-letter shortcut.

import { SPEC_MODULES } from './spec/index.js';

/** @typedef {{ id: string, key: string, content?: boolean, v2?: string }} Section */

/** @type {Section[]} */
export const SECTIONS = [
  { id: 'home', key: 'h' },
  { id: 'search', key: 's' },
  { id: 'saved', key: 'v' },
  { id: 'projects', key: 'j' },
  { id: 'tasks', key: 't' },
  { id: 'journal', key: 'l' },
  { id: 'weather', key: 'w' },
  { id: 'jobs', key: 'b' },
  { id: 'products', key: 'r' },
  { id: 'documents', key: 'i' },
  { id: 'lists', key: 'k' },
  { id: 'resume', key: 'u' },
  { id: 'schools', key: 'y' },
  { id: 'courses', key: 'q' },
  { id: 'contacts', key: 'n' },
  { id: 'bills', key: 'm' },
  { id: 'vehicles', key: 'c' },
  // Every letter has a section now: later modules have no g-then-letter key and are found through Go anywhere.
  { id: 'recalls', key: '' },
  { id: 'civic', key: '' },
  { id: 'updates', key: '' },
  { id: 'pets', key: '' },
  { id: 'collections', key: '' },
  { id: 'garden', key: '' },
  { id: 'medical', key: '' },
  { id: 'fitness', key: '' },
  { id: 'recipes', key: '' },
  { id: 'groceries', key: '' },
  { id: 'meals', key: '' },
  { id: 'budget', key: '' },
  { id: 'taxes', key: '' },
  { id: 'devices', key: '' },
  { id: 'systems', key: '' },
  { id: 'apps', key: '' },
  { id: 'systems', key: '' },
  { id: 'websites', key: '' },
  { id: 'gifts', key: '' },
  { id: 'notebook', key: '' },
  { id: 'books', key: '' },
  { id: 'games', key: '' },
  { id: 'music', key: '' },
  { id: 'trips', key: '' },
  { id: 'flights', key: '' },
  { id: 'feeds', key: '' },
  { id: 'sports', key: '' },
  { id: 'places', key: '' },
  { id: 'network', key: '' },
  { id: 'insurance', key: '' },
  { id: 'investments', key: '' },
  { id: 'restaurants', key: '' },
  { id: 'goals', key: '' },
  { id: 'credit', key: '' },
  { id: 'freestuff', key: '' },
  { id: 'income', key: '' },
  { id: 'liabilities', key: '' },
  { id: 'nutrition', key: '' },
  { id: 'sides', key: '' },
  { id: 'snacks', key: '' },
  { id: 'beverages', key: '' },
  { id: 'dental', key: '' },
  { id: 'hygiene', key: '' },
  { id: 'mental', key: '' },
  { id: 'institutions', key: '' },
  { id: 'laws', key: '' },
  { id: 'elections', key: '' },
  { id: 'knowledge', key: '' },
  { id: 'movies', key: '' },
  { id: 'radio', key: '' },
  { id: 'standup', key: '' },
  { id: 'television', key: '' },
  { id: 'theater', key: '' },
  { id: 'regulations', key: '' },
  { id: 'locals', key: '' },
  { id: 'heritage', key: '' },
  { id: 'attractions', key: '' },
  { id: 'fauna', key: '' },
  { id: 'flora', key: '' },
  { id: 'fungi', key: '' },
  { id: 'microbes', key: '' },
  { id: 'sources', key: '' },
  { id: 'apps', key: '' },
  { id: 'articles', key: 'a', content: true, v2: 'Articles' },
  { id: 'events', key: 'e', content: true, v2: 'Events' },
  { id: 'forums', key: 'f', content: true, v2: 'Forums' },
  { id: 'social', key: 'o', content: true, v2: 'Social' },
  { id: 'podcasts', key: 'p', content: true, v2: 'Podcasts' },
  { id: 'videos', key: 'd', content: true, v2: 'Videos' },
  // The in-depth design's new modules (app/spec/manifest.js, December 19): one section each, found through the panel and Go anywhere.
  ...SPEC_MODULES.map((m) => ({ id: m.sid, key: '' })),
  { id: 'settings', key: ',' },
];
export const BY_ID = Object.fromEntries(SECTIONS.map((s) => [s.id, s]));
export const FIXED = SECTIONS.filter((s) => !s.content && s.id !== 'settings').map((s) => s.id);
export const CONTENT = SECTIONS.filter((s) => s.content).map((s) => s.id);
/**
 * The phone's bottom bar, then More (layout pass, December 20): the places used every day (Today,
 * Inbox, Tasks, What changed) a thumb away. Search is the header's Find anything; Modules (switching
 * modules on and off, used rarely) is at the top of More and in Settings. Was Today, Search, What
 * changed and Modules (design round 1, C4; December 15).
 */
export const TAB_BAR = ['home', 'feeds', 'tasks', 'changed'];

/** The content sections in your order: any you dragged, then the rest in the default order. */
export function contentOrder(/** @type {unknown} */ saved) {
  const mine = Array.isArray(saved) ? saved.filter((id) => CONTENT.includes(id)) : [];
  return [...new Set([...mine, ...CONTENT])];
}

/** Moves `id` to where `to` is, for a drag or Alt+arrow; returns the new order. */
export function moved(/** @type {string[]} */ order, /** @type {string} */ id, /** @type {string} */ to) {
  const out = order.filter((x) => x !== id);
  const at = out.indexOf(to);
  out.splice(at === -1 ? out.length : order.indexOf(to) > order.indexOf(id) ? at + 1 : at, 0, id);
  return out;
}

/**
 * The sections you can switch off (Settings, Sections; the module manager, Development
 * Runbook, decided November 29): every one but Home, Search, Saved and Settings, which the
 * rest lean on. Off means hidden and quiet; what's in it is kept until you delete it.
 */
export const SWITCHABLE = ['projects', 'tasks', 'journal', 'weather', 'jobs', 'products', 'documents', 'lists', 'resume', 'schools', 'courses', 'contacts', 'bills', 'vehicles', 'recalls', 'civic', 'updates', 'pets', 'collections', 'garden', 'medical', 'fitness', 'recipes', 'groceries', 'meals', 'budget', 'taxes', 'devices', 'websites', 'gifts', 'notebook', 'books', 'games', 'music', 'trips', 'flights', 'feeds', 'sports', 'places', 'network', 'insurance', 'investments', 'restaurants', 'goals', 'credit', 'freestuff', 'income', 'liabilities', 'nutrition', 'sides', 'snacks', 'beverages', 'dental', 'hygiene', 'mental', 'institutions', 'laws', 'elections', 'knowledge', 'movies', 'radio', 'standup', 'television', 'theater', 'regulations', 'locals', 'heritage', 'attractions', 'fauna', 'flora', 'fungi', 'microbes', 'sources', 'apps', 'systems', ...CONTENT];
SWITCHABLE.push(...SPEC_MODULES.map((m) => m.sid));

/**
 * Sections that start off and are turned on. None since December 16: every module is on in a
 * new library, as in the prototype Adam approved ("42 of 42 on"); you turn off what you don't use.
 * The synced sections.on list still holds any turned on while this list had them.
 */
export const OPT_IN = /** @type {string[]} */ (SPEC_MODULES.filter((m) => m.sensitive).map((m) => m.sid));
// The design's sensitive modules (Recovery, Reproductive health, Immigration, Dating; decision F-07) start off: you turn each on yourself.

/** The ids in `ids` that are on, given the synced lists of those switched off and of those turned on. @param {string[]} ids @param {unknown} off @param {unknown} [on] */
export function onOnly(ids, off, on = []) {
  const out = new Set(Array.isArray(off) ? off.filter((id) => SWITCHABLE.includes(id)) : []);
  const turnedOn = new Set(Array.isArray(on) ? on : []);
  return ids.filter((id) => !out.has(id) && (!OPT_IN.includes(id) || turnedOn.has(id)));
}

const SPEC_IDS = new Set(SPEC_MODULES.map((m) => m.sid));
/** The section a screen belongs to, for the screens you can switch off; null for the rest. @param {string} screen @param {Record<string, string>} params */
export function sectionOfScreen(screen, params) {
  if (screen === 'section' || screen === 'item' || screen === 'source') return params.section ?? null;
  if (screen === 'tasks' || screen === 'task') return 'tasks';
  if (screen === 'projects' || screen === 'project') return 'projects';
  if (screen.startsWith('journal')) return 'journal';
  if (screen === 'weather') return 'weather';
  if (screen === 'jobs') return 'jobs';
  if (screen === 'products') return 'products';
  if (screen === 'documents') return 'documents';
  if (screen === 'lists') return 'lists';
  if (screen === 'resume' || screen === 'resumePrint') return 'resume';
  if (screen === 'schools') return 'schools';
  if (screen === 'courses') return 'courses';
  if (screen === 'contacts') return 'contacts';
  if (screen === 'bills') return 'bills';
  if (screen === 'vehicles') return 'vehicles';
  if (screen === 'recalls') return 'recalls';
  if (screen === 'civic') return 'civic';
  if (screen === 'updates') return 'updates';
  if (screen === 'pets') return 'pets';
  if (screen === 'collections') return 'collections';
  if (screen === 'garden') return 'garden';
  if (screen === 'medical') return 'medical';
  if (screen === 'fitness') return 'fitness';
  if (screen === 'recipes') return 'recipes';
  if (screen === 'groceries') return 'groceries';
  if (screen === 'meals') return 'meals';
  if (screen === 'budget') return 'budget';
  if (screen === 'taxes') return 'taxes';
  if (screen === 'devices') return 'devices';
  if (screen === 'websites') return 'websites';
  if (screen === 'gifts') return 'gifts';
  if (screen === 'notebook') return 'notebook';
  if (screen === 'books') return 'books';
  if (screen === 'games') return 'games';
  if (screen === 'music') return 'music';
  if (screen === 'trips') return 'trips';
  if (screen === 'flights') return 'flights';
  if (screen === 'feeds') return 'feeds';
  if (screen === 'sports') return 'sports';
  if (screen === 'places') return 'places';
  if (screen === 'network') return 'network';
  if (screen === 'insurance') return 'insurance';
  if (screen === 'investments') return 'investments';
  if (screen === 'restaurants') return 'restaurants';
  if (screen === 'goals') return 'goals';
  if (screen === 'credit') return 'credit';
  if (screen === 'freestuff') return 'freestuff';
  if (screen === 'income') return 'income';
  if (screen === 'liabilities') return 'liabilities';
  if (screen === 'nutrition') return 'nutrition';
  if (screen === 'sides') return 'sides';
  if (screen === 'snacks') return 'snacks';
  if (screen === 'beverages') return 'beverages';
  if (screen === 'dental') return 'dental';
  if (screen === 'hygiene') return 'hygiene';
  if (screen === 'mental') return 'mental';
  if (screen === 'institutions') return 'institutions';
  if (screen === 'laws') return 'laws';
  if (screen === 'elections') return 'elections';
  if (screen === 'knowledge') return 'knowledge';
  if (screen === 'movies') return 'movies';
  if (screen === 'radio') return 'radio';
  if (screen === 'standup') return 'standup';
  if (screen === 'television') return 'television';
  if (screen === 'theater') return 'theater';
  if (screen === 'regulations') return 'regulations';
  if (screen === 'locals') return 'locals';
  if (screen === 'heritage') return 'heritage';
  if (screen === 'attractions') return 'attractions';
  if (screen === 'fauna') return 'fauna';
  if (screen === 'flora') return 'flora';
  if (screen === 'fungi') return 'fungi';
  if (screen === 'microbes') return 'microbes';
  if (screen === 'sources') return 'sources';
  if (screen === 'apps') return 'apps';
  if (screen === 'systems') return 'systems';
  if (screen === 'podcastShows' || screen === 'podcastDownloads') return 'podcasts';
  if (screen === 'eventCalendars') return 'events';
  if (SPEC_IDS.has(screen)) return screen;
  return null;
}
