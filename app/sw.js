// The service worker (Quality step 1; docs/quality-plan.md): Seymour opens without a
// connection. The app's own files are kept when the worker installs, so the page and its
// scripts come from this device; the library is the offline store for everything else.
// A new version installs beside the old one and waits until you choose Reload
// (app/app-shell.js), so nothing changes under you mid-task. Favorites' pictures, kept by
// app/offline.js, are answered from this device when a page shows them.
//
// scripts/build.mjs fills in the file list and the version from the build.
// @ts-nocheck: the service worker's globals aren't the page's.

const VERSION = '__VERSION__';
const FILES = /** @type {string[]} */ (/** @type {unknown} */ ('__FILES__'));
const APP = `seymour-app-${VERSION}`;
/** Favorites' pictures (app/offline.js): kept until the favorite no longer needs them. */
const PICTURES = 'seymour-pictures';
/** Whether the bare address is the Welcome page now (relay/src/front.js), as the relay last said. Until it says so, '/' opens this app at once. */
const FRONT = 'seymour-front';
async function askFront() {
  try { const r = await fetch('/', { method: 'HEAD', cache: 'no-store' }); if (!r.ok) return; const c = await caches.open(FRONT); if (r.headers.get('x-seymour-front') === 'welcome') await c.put('/__front', new Response('welcome')); else await c.delete('/__front'); } catch { /* offline: what it said before still counts */ }
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(APP).then((cache) => cache.addAll(FILES)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // The app's earlier versions go; favorites' pictures and episodes stay. The first build
    // named its caches seymour-<version>.
    for (const name of await caches.keys()) {
      if ((name.startsWith('seymour-app-') && name !== APP) || /^seymour-[0-9a-f]{12}$/.test(name)) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

// Reload, chosen on the page: the waiting version takes over.
self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // A picture from elsewhere: from this device when a favorite kept it, else as usual.
  if (req.destination === 'image' && url.origin !== self.location.origin) {
    event.respondWith((async () => {
      const pictures = await caches.open(PICTURES);
      const hit = await pictures.match(req.url, { ignoreVary: true });
      if (hit) return hit;
      try {
        return await fetch(req);
      } catch (e) {
        // Offline, a kept picture asked for at another size answers with the size kept.
        const aliases = await pictures.match('/offline/picture-aliases').then((r) => r?.json()).catch(() => null);
        const kept = aliases?.[req.url] ? await pictures.match(aliases[req.url], { ignoreVary: true }) : null;
        if (kept) return kept;
        throw e;
      }
    })());
    return;
  }
  if (url.origin !== self.location.origin) return;
  // The relay, the spikes, the new app being built (/next/), the policies, the About page, the beta page, the help pages, a shared reading list's page and kept audio are not the app's own files.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/offline/') || /^\/(0\d-[a-z-]+|spikes|next)(\/|$)/.test(url.pathname)) return;
  if (/^\/(privacy|terms|about|beta|list|welcome|contact|accessibility|whats-new|changelog|credits|licenses?|sources-and-licenses|faq)(\.html)?\/?$/.test(url.pathname) || /^\/(help|blog|welcome)(\/|$)/.test(url.pathname) || url.pathname === '/legal.css' || url.pathname === '/list.js') return;
  // Every screen's address is the one page; its own files by their path.
  const isPage = req.mode === 'navigate' || req.destination === 'document';
  const path = isPage ? '/home' : url.pathname;
  const bare = isPage && url.pathname === '/'; if (bare) event.waitUntil(askFront());
  event.respondWith((async () => {
    const cache = await caches.open(APP);
    const hit = await cache.match(path, { ignoreSearch: true });
    // The Welcome page comes from the network; without one, this app still opens.
    if (bare && await (await caches.open(FRONT)).match('/__front')) try { return await fetch(req); } catch { /* the app, below */ }
    // A page must never be answered with a redirect, which the browser refuses to open.
    if (hit && !(isPage && hit.redirected)) return hit;
    try {
      const fresh = await fetch(req);
      // Files named by their contents never change, so any loaded later are kept too.
      if (fresh.ok && /^\/(assets|fonts)\//.test(url.pathname)) cache.put(path, fresh.clone());
      return fresh;
    } catch (e) {
      if (isPage && hit) return new Response(await hit.blob(), { status: hit.status, statusText: hit.statusText, headers: hit.headers });
      throw e;
    }
  })());
});

void VERSION;
