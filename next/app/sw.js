// Seymour's own service worker: the app's files are kept on this device, so it opens with no connection. Nothing of yours passes through here:
// the library is encrypted in IndexedDB. A new version waits until you press Reload (ui/update.js). scripts/build.mjs fills in the list.
const VERSION = '__VERSION__'; const FILES = '__FILES__'; const KEEP = `seymour-next-${VERSION}`; const HOME = new URL('./', self.location).pathname;
// Files named by their contents are copied from the last version instead of being fetched again.
self.addEventListener('install', (e) => { e.waitUntil((async () => { const c = await caches.open(KEEP); await Promise.all(FILES.map(async (f) => { const had = /\/assets\//.test(f) && (await caches.match(f)); if (had) await c.put(f, had); else { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${f}: ${r.status}`); await c.put(f, r); } })); })()); });
self.addEventListener('activate', (e) => { e.waitUntil((async () => { for (const n of await caches.keys()) if (n.startsWith('seymour-next-') && n !== KEEP) await caches.delete(n); await self.clients.claim(); })()); });
self.addEventListener('message', (e) => { if (e.data === 'skip-waiting') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const q = e.request; const u = new URL(q.url); if (q.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(HOME)) return;
  e.respondWith((async () => { const c = await caches.open(KEEP); return (await c.match(q.mode === 'navigate' ? HOME : u.pathname, { ignoreSearch: true })) ?? fetch(q); })());
});
