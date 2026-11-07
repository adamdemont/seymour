// Addresses are real paths (docs/screens.md, Addresses): /items/unread, /feeds/<key>,
// /settings/storage. The route is a signal; screens read it, links call navigate().
// The app host serves the page for any path that isn't a file, so a path can be
// bookmarked, shared to, and reopened after the phone discards the tab.

import { signal } from '@preact/signals';

/** @typedef {{ screen: string, params: Record<string, string>, path: string, query: URLSearchParams }} Route */

/** The screen patterns, first match wins. ":name" takes one path segment. */
const PATTERNS = [
  ['/', 'items'],
  ['/items', 'items'],
  ['/items/category/:ckey', 'items'],
  ['/items/category/:ckey/:key', 'items'],
  ['/items/tag/:tkey', 'items'],
  ['/items/tag/:tkey/:key', 'items'],
  ['/items/type/:type', 'items'],
  ['/items/type/:type/:key', 'items'],
  ['/items/:view', 'items'],
  ['/items/:view/:key', 'items'],
  ['/item/:key', 'item'],
  ['/dashboard', 'dashboard'],
  ['/feeds', 'feeds'],
  ['/feeds/health', 'feedHealth'],
  ['/feeds/:key', 'feed'],
  ['/entertainment', 'entertainment'],
  ['/entertainment/:section', 'entertainment'],
  ['/entertainment/:section/title/:key', 'title'],
  ['/entertainment/:section/:list', 'entertainment'],
  ['/organize', 'organize'],
  ['/organize/:kind', 'organize'],
  ['/organize/:kind/:key', 'organize'],
  ['/logs', 'logs'],
  ['/logs/:key', 'logs'],
  ['/settings', 'settings'],
  ['/settings/:section', 'settings'],
  ['/trash', 'trash'],
  ['/trash/:kind', 'trash'],
  ['/add', 'add'],
  ['/share', 'share'],
  ['/setup', 'setup'],
  ['/setup/:step', 'setup'],
  ['/help', 'help'],
  ['/about', 'about'],
  // Where a cloud provider's sign-in page sends the person back (sync/cloud/signin.js).
  ['/connect/done', 'connectDone'],
];

/** @param {string} path */
export function match(path) {
  const parts = path.replace(/\/+$/, '').split('/').filter(Boolean);
  for (const [pattern, screen] of PATTERNS) {
    const want = pattern.split('/').filter(Boolean);
    if (want.length !== parts.length) continue;
    /** @type {Record<string, string>} */
    const params = {};
    let ok = true;
    for (let i = 0; i < want.length; i++) {
      if (want[i].startsWith(':')) params[want[i].slice(1)] = decodeURIComponent(parts[i]);
      else if (want[i] !== parts[i]) { ok = false; break; }
    }
    if (ok) return { screen, params };
  }
  return { screen: 'notFound', params: {} };
}

const read = () => {
  const url = new URL(location.href);
  return /** @type {Route} */ ({ ...match(url.pathname), path: url.pathname, query: url.searchParams });
};

export const route = signal(typeof location === 'undefined' ? /** @type {Route} */ ({ screen: 'items', params: {}, path: '/', query: new URLSearchParams() }) : read());

/** Goes to a path, adding it to the browser's history unless replace is set. */
export function navigate(/** @type {string} */ path, { replace = false } = {}) {
  if (path === route.value.path) return;
  history[replace ? 'replaceState' : 'pushState'](null, '', path);
  route.value = read();
}

/** Addresses that are pages of their own rather than the app's screens. */
export const PAGES = /^\/(privacy|terms)\/?(?:[?#]|$)/;

if (typeof addEventListener !== 'undefined') {
  addEventListener('popstate', () => { route.value = read(); });
  // Links inside the app navigate without a reload; outside links and modified clicks
  // behave as the browser does.
  addEventListener('click', (/** @type {MouseEvent} */ e) => {
    const a = /** @type {HTMLElement | null} */ (e.target instanceof Element ? e.target.closest('a[href]') : null);
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const href = a.getAttribute('href') || '';
    if (!href.startsWith('/') || href.startsWith('//') || a.getAttribute('target') === '_blank' || a.hasAttribute('download')) return;
    // The privacy policy and terms are pages of their own (app/public), opened as pages.
    if (PAGES.test(href)) return;
    e.preventDefault();
    navigate(href);
  });
}
