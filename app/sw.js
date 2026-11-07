// The service worker (0.3.1, opens offline): the app's own files are cached when it
// installs, so Seymour opens from the home screen with no network. Everything else, feeds
// and images and the relay, goes to the network untouched: the library is the offline
// store for those, not this cache. A new version installs beside the old one and waits;
// the page offers Reload (app/main.jsx).
//
// scripts/build.mjs fills in the file list and the version from the build.
// @ts-nocheck: the service worker's globals aren't the page's.

const VERSION = '__VERSION__';
const FILES = /** @type {string[]} */ (/** @type {unknown} */ ('__FILES__'));
const CACHE = `seymour-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    await (await caches.open(CACHE)).addAll(FILES);
    // Versions before v0.17.2 kept the page as '/index.html', which Cloudflare answers with
    // a redirect: a browser won't open a page from one, so after its first visit the app
    // didn't open again. Replacing one of those can't wait for its tabs to close.
    for (const name of await caches.keys()) {
      if (name === CACHE || !name.startsWith('seymour-')) continue;
      if ((await (await caches.open(name)).match('/index.html'))?.redirected) { await self.skipWaiting(); return; }
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('seymour-') && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

/** The app's page for any screen address, the cached file for its own files, the network for the rest. */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || /^\/(0\d-[a-z-]+|spikes)(\/|$)/.test(url.pathname)) return;
  // The privacy policy and terms are pages of their own, not the app's (app/public).
  if (/^\/(privacy|terms)(\.html)?\/?$/.test(url.pathname)) return;
  const isPage = req.mode === 'navigate' || req.destination === 'document';
  const path = isPage ? '/' : url.pathname;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(path, { ignoreSearch: true });
    // A page must never be answered with a redirect, which the browser refuses to open.
    if (hit && !(isPage && hit.redirected)) return hit;
    try {
      const fresh = await fetch(req);
      // Files Vite names by their hash never change, so any it loads later can be kept too.
      if (fresh.ok && url.pathname.startsWith('/assets/')) cache.put(path, fresh.clone());
      return fresh;
    } catch (e) {
      if (isPage && hit) return new Response(await hit.blob(), { status: hit.status, statusText: hit.statusText, headers: hit.headers });
      throw e;
    }
  })());
});
