// Tabs for a module whose views are screens of their own (the prototype Adam approved,
// December 16): Feeds keeps Articles, Forums, Social, Videos (Round 3), Saved and Highlights;
// Podcasts keeps Up next; Shopping opens Gifts and Recalls; Tasks keeps Projects; Calendar's views and its calendars. Each of those screens shows its module's tabs under its
// head (ScreenHead asks here), so moving between them feels like one module.

import { t } from '@core/catalog.js';
import { signal } from '@preact/signals';
import { ModuleTabs } from './ModuleTabs.jsx';
import { pref } from './prefs.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { dropProps } from './favorites.jsx';
import { say } from './toast.jsx';

/**
 * A hub's tab: where it goes (a path, maybe with a query), its name, other paths that are it,
 * for a tab that's a view of one screen, whether that view is showing (on), and away for a tab
 * that opens another module's view with tabs of its own (Shopping's Gifts), so the hub's tabs
 * aren't shown there.
 * @typedef {{ id: string, to: string, label: () => string, also?: RegExp, on?: () => boolean, away?: boolean }} HubTab
 */

/** @type {Record<string, HubTab[]>} */
export const HUBS = {
  feeds: [
    { id: 'latest', to: '/feeds', label: () => t('frame.feeds.tab.latest') },
    { id: 'articles', to: '/articles', label: () => t('frame.section.articles'), also: /^\/articles\/view\// },
    { id: 'forums', to: '/forums', label: () => t('frame.section.forums'), also: /^\/forums\/view\// },
    { id: 'social', to: '/social', label: () => t('frame.section.social'), also: /^\/social\/view\// },
    { id: 'videos', to: '/videos', label: () => t('frame.section.videos'), also: /^\/videos\/view\// },
    { id: 'sources', to: '/feeds/sources', label: () => t('frame.feeds.tab.sources'), also: /^\/following$/ },
    { id: 'saved', to: '/saved', label: () => t('frame.feeds.tab.saved'), also: /^\/saved\/(tag|cat)\// },
    { id: 'highlights', to: '/saved/notes', label: () => t('frame.feeds.tab.highlights') },
  ],
  podcasts: [
    { id: 'queue', to: '/queue', label: () => t('frame.hub.queue'), also: /^\/player$/ },
    { id: 'episodes', to: '/podcasts', label: () => t('frame.hub.episodes'), also: /^\/podcasts\/view\// },
    { id: 'shows', to: '/podcasts/shows', label: () => t('frame.hub.shows') },
    { id: 'downloads', to: '/podcasts/downloads', label: () => t('frame.hub.downloads') },
  ],
  tasks: [
    { id: 'today', to: '/tasks?list=today', label: () => t('frame.hub.today'), on: () => taskList() === 'today' },
    { id: 'upcoming', to: '/tasks?list=upcoming', label: () => t('frame.hub.upcoming'), on: () => taskList() === 'upcoming' },
    { id: 'all', to: '/tasks?list=open', label: () => t('frame.hub.allTasks'), on: () => !['today', 'upcoming', 'modules'].includes(taskList()) },
    { id: 'projects', to: '/projects', label: () => t('frame.section.projects') },
    { id: 'modules', to: '/tasks?list=modules', label: () => t('frame.hub.fromModules'), on: () => taskList() === 'modules' },
  ],
  events: [
    { id: 'agenda', to: '/events?view=agenda', label: () => t('frame.hub.agenda'), on: () => !['month', 'week', 'year'].includes(String(pref('events.view'))) },
    { id: 'month', to: '/events?view=month', label: () => t('frame.hub.month'), on: () => ['month', 'week', 'year'].includes(String(pref('events.view'))) },
    { id: 'calendars', to: '/events/calendars', label: () => t('frame.hub.calendars') },
  ],
  // What changed and its watches (spine pages: no About).
  changed: [
    { id: 'changes', to: '/changed', label: () => t('frame.hub.changes') },
    { id: 'watches', to: '/watches', label: () => t('frame.screen.watches') },
  ],
  // Modules of one screen: their tab, and About.
  weather: [
    { id: 'forecast', to: '/weather', label: () => t('frame.hub.forecast'), also: /^\/weather\/(?!alerts$|plans$)[^/]+$/ },
    { id: 'alerts', to: '/weather/alerts', label: () => t('frame.hub.alerts') },
    { id: 'plans', to: '/weather/plans', label: () => t('frame.hub.plans') },
  ],
  products: [
    { id: 'watching', to: '/products', label: () => t('frame.hub.watching') },
    { id: 'wishlist', to: '/products/wishlist', label: () => t('frame.hub.wishlist') },
    { id: 'purchases', to: '/products/purchases', label: () => t('frame.hub.purchases') },
    // Views of their own inside Shopping (Round 3): their screens keep their own tabs.
    { id: 'gifts', to: '/gifts', label: () => t('frame.section.gifts'), away: true },
    { id: 'recalls', to: '/recalls', label: () => t('frame.section.recalls'), away: true },
  ],
  journal: [
    { id: 'write', to: '/journal/write', label: () => t('frame.hub.write') },
    { id: 'entries', to: '/journal', label: () => t('frame.hub.entries'), also: /^\/journal\/day\// },
    { id: 'mood', to: '/journal/mood', label: () => t('frame.hub.mood') },
  ],
};

/** Hubs that are spine pages, not modules: no About tab. */
const SPINE = new Set(['changed']);

/** The list Tasks shows now (its filters), read without loading Tasks. */
export const taskListNow = signal('open');
const taskList = () => taskListNow.value;

/** Feeds' Saved tab takes a row dropped on it: the item becomes a favorite (modules/saved.md 3.8). */
const savedDrop = dropProps((key) => { library.change(store.favorite(key, Date.now())); say(t('frame.saved.droppedFavorite')); }, () => {});

/** The hub and tab a path is, or null. @param {string} path */
export function hubOf(path) {
  const p = path.replace(/\/+$/, '') || '/';
  for (const [hub, tabs] of Object.entries(HUBS)) {
    const here = tabs.filter((x) => !x.away && (x.to.split('?')[0] === p || x.also?.test(p)));
    if (!here.length) continue;
    const tab = here.find((x) => x.on?.()) ?? here.find((x) => !x.on) ?? here[0];
    return { hub, tab: tab.id };
  }
  return null;
}

/** The module tabs for the screen at `path`, if it is one of a hub's views. @param {{ path: string }} props */
export function HubTabs({ path }) {
  const at = hubOf(path);
  if (!at) return null;
  const tabs = HUBS[at.hub];
  const spine = SPINE.has(at.hub);
  return <ModuleTabs base={tabs[0].to} module={at.hub} label={spine ? t(`frame.screen.${at.hub}`) : t(`frame.section.${at.hub}`)} current={at.tab} about={!spine}
    tabs={tabs.map((x) => ({ id: x.id, label: x.label(), to: x.to, ...(x.id === 'saved' ? { extra: savedDrop } : {}) }))} />;
}
