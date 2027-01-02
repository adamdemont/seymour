// Seymour's addresses (docs/screens.md, Addresses): real paths, so Back and the browser's
// history work and a reload lands on the same screen. The host serves the page for any
// path that isn't a file. BASE is what's taken off the front of every path and put back on
// every link (empty since the frame became the app, R2 step 4).

import { signal } from '@preact/signals';
import { CONTENT } from './sections.js';
import { SPEC_MODULES } from './spec/index.js';

export const BASE = '';

/** Addresses that are pages of their own (app/public), opened as pages: the policies, the beta page and the help pages. */
export const PAGES = /^\/(privacy|terms|about|beta|help|blog|list|welcome|contact|accessibility|whats-new|changelog|credits|licenses?|sources-and-licenses|faq)(\/[a-z-]*)?\/?(?:[?#]|$)/;

/** Whether this tab opened at the bare address, so the Opening screen setting decides where it lands. */
export let openedBare = false;

/** @typedef {{ screen: string, params: Record<string, string>, path: string, query: URLSearchParams }} Route */

/** The screen patterns, first match wins. ":name" takes one path segment; ":section" a content section. */
export const PATTERNS = [
  ['/home', 'home'],
  ['/feeds', 'feeds'],
  ['/feeds/sources', 'sources'],
  ['/posts', 'feeds'],
  ['/feeds/:tab', 'feeds'],
  ['/sports', 'sports'],
  ['/sports/:tab', 'sports'],
  ['/places', 'places'],
  ['/places/:id', 'places'],
  ['/follow', 'follow'],
  ['/setup', 'setup'],
  ['/podcasts/shows', 'podcastShows'],
  ['/podcasts/downloads', 'podcastDownloads'],
  ['/events/calendars', 'eventCalendars'],
  ['/car', 'car'],
  ['/connect/social', 'connectSocial'],
  ['/connect/done', 'connectDone'],
  // Send feedback's own address, for the help and policy pages (December 10): Home, with the form open.
  ['/feedback', 'feedback'],
  ['/search', 'search'],
  ['/saved', 'saved'],
  ['/share', 'share'],
  ['/saved/notes', 'savedNotes'],
  ['/saved/tag/:tag', 'saved'],
  ['/saved/cat/:cat', 'saved'],
  ['/projects', 'projects'],
  ['/projects/:id', 'project'],
  ['/tasks', 'tasks'],
  ['/tasks/:id', 'task'],
  ['/journal', 'journal'],
  ['/journal/write', 'journal'],
  ['/journal/mood', 'journal'],
  ['/journal/day/:day', 'journalDay'],
  ['/journal/:id', 'journalEntry'],
  ['/weather', 'weather'],
  ['/watches', 'watches'],
  ['/changed', 'changed'],
  ['/modules', 'modules'],
  ['/modules/:id', 'module'],
  ['/weather/alerts', 'weather'],
  ['/weather/plans', 'weather'],
  ['/weather/:id', 'weather'],
  ['/jobs', 'jobs'],
  ['/jobs/:tab', 'jobs'],
  ['/network', 'network'],
  ['/network/:tab', 'network'],
  ['/insurance', 'insurance'],
  ['/insurance/:tab', 'insurance'],
  ['/investments', 'investments'],
  ['/investments/:tab', 'investments'],
  ['/restaurants', 'restaurants'],
  ['/restaurants/:tab', 'restaurants'],
  ['/goals', 'goals'],
  ['/goals/:tab', 'goals'],
  ['/credit', 'credit'],
  ['/credit/:tab', 'credit'],
  ['/freestuff', 'freestuff'],
  ['/freestuff/:tab', 'freestuff'],
  ['/income', 'income'],
  ['/income/:tab', 'income'],
  ['/liabilities', 'liabilities'],
  ['/liabilities/:tab', 'liabilities'],
  ['/nutrition', 'nutrition'],
  ['/nutrition/:tab', 'nutrition'],
  ['/sides', 'sides'],
  ['/sides/:tab', 'sides'],
  ['/snacks', 'snacks'],
  ['/snacks/:tab', 'snacks'],
  ['/beverages', 'beverages'],
  ['/beverages/:tab', 'beverages'],
  ['/dental', 'dental'],
  ['/dental/:tab', 'dental'],
  ['/hygiene', 'hygiene'],
  ['/hygiene/:tab', 'hygiene'],
  ['/mental', 'mental'],
  ['/mental/:tab', 'mental'],
  ['/institutions', 'institutions'],
  ['/institutions/:tab', 'institutions'],
  ['/laws', 'laws'],
  ['/laws/:tab', 'laws'],
  ['/elections', 'elections'],
  ['/elections/:tab', 'elections'],
  ['/knowledge', 'knowledge'],
  ['/knowledge/:tab', 'knowledge'],
  ['/movies', 'movies'],
  ['/movies/:tab', 'movies'],
  ['/radio', 'radio'],
  ['/radio/:tab', 'radio'],
  ['/standup', 'standup'],
  ['/standup/:tab', 'standup'],
  ['/television', 'television'],
  ['/television/:tab', 'television'],
  ['/theater', 'theater'],
  ['/theater/:tab', 'theater'],
  ['/regulations', 'regulations'],
  ['/regulations/:tab', 'regulations'],
  ['/locals', 'locals'],
  ['/locals/:tab', 'locals'],
  ['/heritage', 'heritage'],
  ['/heritage/:tab', 'heritage'],
  ['/attractions', 'attractions'],
  ['/attractions/:tab', 'attractions'],
  ['/fauna', 'fauna'],
  ['/fauna/:tab', 'fauna'],
  ['/flora', 'flora'],
  ['/flora/:tab', 'flora'],
  ['/fungi', 'fungi'],
  ['/fungi/:tab', 'fungi'],
  ['/microbes', 'microbes'],
  ['/microbes/:tab', 'microbes'],
  ['/sources', 'sources'],
  ['/sources/:tab', 'sources'],
  ['/apps', 'apps'],
  ['/apps/:tab', 'apps'],
  ['/systems', 'systems'],
  ['/systems/:tab', 'systems'],
  ['/products', 'products'],
  ['/products/:tab', 'products'],
  ['/documents', 'documents'],
  ['/documents/:tab', 'documents'],
  ['/lists', 'lists'],
  ['/lists/:key', 'lists'],
  ['/resume', 'resume'],
  ['/resume/print/:key', 'resumePrint'],
  ['/resume/:tab', 'resume'],
  ['/schools', 'schools'],
  ['/schools/:tab', 'schools'],
  ['/courses', 'courses'],
  ['/courses/:tab', 'courses'],
  ['/contacts', 'contacts'],
  ['/contacts/:tab', 'contacts'],
  ['/bills', 'bills'],
  ['/bills/:tab', 'bills'],
  ['/vehicles', 'vehicles'],
  ['/vehicles/:tab', 'vehicles'],
  // Watchlist split into Movies and Television (December 17): its old links open Movies.
  ['/watchlist', 'movies'],
  ['/watchlist/:old', 'movies'],
  ['/recalls', 'recalls'],
  ['/recalls/:tab', 'recalls'],
  ['/civic', 'civic'],
  ['/updates', 'updates'],
  ['/updates/:tab', 'updates'],
  ['/pets', 'pets'],
  ['/pets/:tab', 'pets'],
  ['/collections', 'collections'],
  ['/collections/:tab', 'collections'],
  ['/garden', 'garden'],
  ['/garden/:tab', 'garden'],
  ['/medical', 'medical'],
  ['/medical/:tab', 'medical'],
  ['/fitness', 'fitness'],
  ['/fitness/:tab', 'fitness'],
  ['/recipes', 'recipes'],
  ['/recipes/:tab', 'recipes'],
  ['/groceries', 'groceries'],
  ['/groceries/:tab', 'groceries'],
  ['/meals', 'meals'],
  ['/meals/:tab', 'meals'],
  ['/budget', 'budget'],
  ['/budget/:tab', 'budget'],
  ['/taxes', 'taxes'],
  ['/taxes/:tab', 'taxes'],
  ['/devices', 'devices'],
  ['/devices/:tab', 'devices'],
  ['/websites', 'websites'],
  ['/websites/:tab', 'websites'],
  ['/gifts', 'gifts'],
  ['/gifts/:tab', 'gifts'],
  ['/notebook', 'notebook'],
  ['/notebook/:tab', 'notebook'],
  ['/books', 'books'],
  ['/books/:tab', 'books'],
  ['/games', 'games'],
  ['/games/:tab', 'games'],
  ['/music', 'music'],
  ['/music/:tab', 'music'],
  ['/trips', 'trips'],
  ['/trips/:tab', 'trips'],
  ['/flights', 'flights'],
  ['/flights/:tab', 'flights'],
  ['/cat/:cat', 'category'],
  ['/tag/:tag', 'tag'],
  ['/unfiled', 'unfiled'],
  ['/people', 'people'],
  ['/people/:id', 'person'],
  ['/player', 'player'],
  ['/queue', 'queue'],
  ['/settings', 'settings'],
  ['/settings/:group', 'settings'],
  ['/following', 'following'],
  ['/needs-attention', 'needsAttention'],
  ['/trash', 'trash'],
  ['/bring', 'bring'],
  ['/more', 'more'],
  // Movies and shows moved to Watchlist (December 15), now Movies and Television.
  ['/videos/watch', 'movies'],
  ['/videos/watch/:old', 'movies'],
  ['/:section', 'section'],
  // The in-depth design's new modules (app/spec/manifest.js): /<module> and /<module>/<tab>.
  ...SPEC_MODULES.flatMap((m) => [[`/${m.sid}`, m.sid], [`/${m.sid}/:tab`, m.sid]]),
  ['/:section/view/:id', 'section'],
  ['/:section/source/:id', 'source'],
  ['/:section/item/:id', 'item'],
];

/** The screen a path names (without BASE), or notFound. @param {string} path */
export function match(path) {
  const parts = path.replace(/\/+$/, '').split('/').filter(Boolean);
  for (const [pattern, screen] of PATTERNS) {
    const want = pattern.split('/').filter(Boolean);
    if (want.length !== parts.length) continue;
    /** @type {Record<string, string>} */
    const params = {};
    let ok = true;
    for (let i = 0; i < want.length; i++) {
      if (want[i] === ':section' && !CONTENT.includes(parts[i])) { ok = false; break; }
      if (want[i].startsWith(':')) params[want[i].slice(1)] = decodeURIComponent(parts[i]);
      else if (want[i] !== parts[i]) { ok = false; break; }
    }
    if (ok) return { screen, params };
  }
  return { screen: 'notFound', params: {} };
}

/** A frame path as a link: BASE in front. */
export const href = (/** @type {string} */ path) => BASE + path;

const read = () => {
  const url = new URL(location.href);
  let path = url.pathname.startsWith(BASE) ? url.pathname.slice(BASE.length) : url.pathname;
  if (path === '' || path === '/') path = '/home';
  return /** @type {Route} */ ({ ...match(path), path, query: url.searchParams });
};

export const route = signal(typeof location === 'undefined'
  ? /** @type {Route} */ ({ screen: 'home', params: {}, path: '/home', query: new URLSearchParams() })
  : read());

/** Goes to a frame path, adding it to the browser's history unless replace is set. */
export function navigate(/** @type {string} */ path, { replace = false } = {}) {
  // Already there, query included (a section's ?cat= and the same section without it are two places).
  if (href(path) === location.pathname + location.search + location.hash || (path === route.value.path && !location.search && !location.hash)) return;
  history[replace ? 'replaceState' : 'pushState'](null, '', href(path));
  route.value = read();
}

/**
 * Whether a link goes to another site (http or https, another origin) and would replace
 * Seymour in this tab: no target of its own and not a download.
 * @param {HTMLAnchorElement} a
 */
export function opensElsewhere(a) {
  if (a.hasAttribute('target') || a.hasAttribute('download') || !/^https?:$/.test(a.protocol)) return false;
  return a.origin !== location.origin;
}

if (typeof addEventListener !== 'undefined') {
  // The bare page opens Home, with an address of its own, until the Opening screen setting
  // is read (app/main.jsx).
  if (location.pathname.replace(/\/+$/, '') === BASE) { openedBare = true; history.replaceState(null, '', href('/home') + location.search); }
  // The installed app starts here, since the bare address can be the Welcome page (relay/src/front.js).
  if (location.pathname === href('/home') && location.search === '?bare') { openedBare = true; history.replaceState(null, '', href('/home')); }
  addEventListener('popstate', () => { route.value = read(); });
  // Links inside the frame navigate without a reload; outside links and modified clicks
  // behave as the browser does.
  addEventListener('click', (/** @type {MouseEvent} */ e) => {
    const a = /** @type {HTMLElement | null} */ (e.target instanceof Element ? e.target.closest('a[href]') : null);
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    // A link to another site opens in a new tab, wherever it is (Adam, December 3), so
    // Seymour stays where you were; Settings, Reading can still send links in what you read
    // to the preview or the reader (app/link-open.js), which handle the click before this.
    if (a instanceof HTMLAnchorElement && opensElsewhere(a)) { a.target = '_blank'; if (!/\bnoopener\b/.test(a.rel)) a.rel = `${a.rel} noopener`.trim(); return; }
    const to = a.getAttribute('href') || '';
    if (!to.startsWith(BASE + '/') || to.startsWith('//') || PAGES.test(to.slice(BASE.length)) || a.getAttribute('target') === '_blank' || a.hasAttribute('download')) return;
    e.preventDefault();
    const url = new URL(to, location.href);
    navigate(url.pathname.slice(BASE.length) + url.search + url.hash);
  });
}
