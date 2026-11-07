// The service worker as it was until v0.17.1 (app/sw.js then), for the test that a new one
// replaces it at once: it kept the app's page as '/index.html', which Cloudflare answers with
// a redirect, so the app opened only once. Kept as it was; nothing loads it but that test.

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
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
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
  const path = isPage ? '/index.html' : url.pathname;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(path, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const fresh = await fetch(req);
      // Files Vite names by their hash never change, so any it loads later can be kept too.
      if (fresh.ok && url.pathname.startsWith('/assets/')) cache.put(path, fresh.clone());
      return fresh;
    } catch (e) {
      if (isPage) { const page = await cache.match('/index.html'); if (page) return page; }
      throw e;
    }
  })());
});
