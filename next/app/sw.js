// Seymour's own service worker: the app's files are kept on this device, so it opens with no connection. Nothing of yours passes through here:
// the library is encrypted in IndexedDB. A new version waits until you press Reload (ui/update.js). scripts/build.mjs fills in the list.
const VERSION = '__VERSION__'; const FILES = '__FILES__'; const KEEP = `seymour-next-${VERSION}`; const HOME = new URL('./', self.location).pathname;
// Files named by their contents are copied from the last version instead of being fetched again.
const keep = async (c, list) => { await Promise.all(list.map(async (f) => { const had = /\/assets\//.test(f) && (await caches.match(f)); if (had) await c.put(f, had); else { const r = await fetch(f, { cache: /\/assets\//.test(f) ? 'default' : 'no-cache' }); if (!r.ok) throw new Error(`${f}: ${r.status}`); await c.put(f, r); } })); };
self.addEventListener('install', (e) => { e.waitUntil((async () => { await keep(await caches.open(KEEP), FILES); })()); });
// A browser may clear these files and leave this worker in place (Safari does), and then nothing opens offline. So every opening looks, and gets
// what is gone, the page itself last. Only while the site still serves this version: files of two versions never mix.
let filling = null;
const fill = () => (filling ??= (async () => {
  const c = await caches.open(KEEP); const have = new Set((await c.keys()).map((r) => new URL(r.url).pathname)); const gone = FILES.filter((f) => !have.has(f)); if (!gone.length) return;
  const now = await fetch(new URL('sw.js', self.location), { cache: 'no-cache' }); if (!now.ok || !(await now.text()).includes(VERSION)) return;
  await keep(c, gone.filter((f) => f !== HOME)); if (gone.includes(HOME)) await keep(c, [HOME]);
})().catch(() => { /* no connection: the next opening tries again */ }).finally(() => { filling = null; }));
self.addEventListener('activate', (e) => { e.waitUntil((async () => { for (const n of await caches.keys()) if (n.startsWith('seymour-next-') && n !== KEEP) await caches.delete(n); await self.clients.claim(); })()); });
self.addEventListener('message', (e) => { if (e.data === 'skip-waiting') self.skipWaiting(); else if (e.data === 'fill') e.waitUntil(fill()); });
// The readers for barcodes and for words in a photo are big, so they come the first time someone uses them, and stay from then on.
const first = async (c, u) => { if (!/\/ocr\/|\/assets\/(?:zxing_reader|tesseract)/.test(u.pathname)) return null; const r = await fetch(u.pathname); if (r.ok) await c.put(u.pathname, r.clone()); return r; };
self.addEventListener('fetch', (e) => {
  const q = e.request; const u = new URL(q.url); if (q.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(HOME)) return;
  e.respondWith((async () => {
    const c = await caches.open(KEEP); const kept = () => c.match(q.mode === 'navigate' ? HOME : u.pathname, { ignoreSearch: true }); const had = await kept(); if (had) return had;
    // The connection may drop while the page is still loading: by then the file may have been kept, or may be on its way.
    try { return (await first(c, u)) ?? (await fetch(q)); } catch (x) { if (filling) await filling; const now = await kept(); if (now) return now; throw x; }
  })());
});
