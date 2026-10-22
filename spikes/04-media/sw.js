// Spike 4's service worker:
//   - keeps this page's files so it opens with no connection
//   - plays episodes saved in the browser's cache (/04-media/saved/<id>)
//   - finishes downloads made with the app closed (Background Fetch, Chrome and Edge)

const SHELL = 'seymour-media-shell-v1';
const MEDIA = 'seymour-media';
const BASE = new URL('./', self.location).pathname; // /04-media/
const FILES = ['', 'index.html', 'app.js', 'download-worker.js'].map((f) => BASE + f);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('seymour-media-shell-') && key !== SHELL) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith(`${BASE}saved/`)) {
    // An episode saved in the cache. The whole file is returned even when the player
    // asks for part of it; whether the player can still skip around is what's tested.
    event.respondWith(caches.open(MEDIA).then((c) => c.match(url.pathname)).then((r) => r || new Response('Not saved', { status: 404 })));
    return;
  }
  if (event.request.method !== 'GET' || !FILES.includes(url.pathname)) return;
  // The page's own files: the network first, so changes arrive at once; the copy here
  // when there's no connection.
  event.respondWith((async () => {
    try {
      const fresh = await fetch(event.request);
      if (fresh.ok) (await caches.open(SHELL)).put(event.request, fresh.clone());
      return fresh;
    } catch {
      return (await caches.open(SHELL)).match(url.pathname) || Response.error();
    }
  })());
});

/* ---------------------------------------------------- Background Fetch */

async function mediaDir() {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle('media', { create: true });
}

async function readMeta(dir, id) {
  try { return JSON.parse(await (await (await dir.getFileHandle(`${id}.json`)).getFile()).text()); } catch { return { id }; }
}

async function writeMeta(dir, id, meta) {
  const writable = await (await dir.getFileHandle(`${id}.json`, { create: true })).createWritable();
  await writable.write(JSON.stringify(meta));
  await writable.close();
}

self.addEventListener('backgroundfetchsuccess', (event) => {
  event.waitUntil((async () => {
    const id = event.registration.id.replace(/^seymour-/, '');
    const dir = await mediaDir();
    const meta = await readMeta(dir, id);
    const [record] = await event.registration.matchAll();
    const response = await record.responseReady;
    // Into the app's own files if the service worker can write them; otherwise the cache.
    try {
      if (typeof FileSystemFileHandle !== 'undefined' && 'createWritable' in FileSystemFileHandle.prototype) {
        const writable = await (await dir.getFileHandle(`${id}.audio`, { create: true })).createWritable();
        await response.body.pipeTo(writable);
        meta.store = 'files';
      } else {
        await (await caches.open(MEDIA)).put(`${BASE}saved/${id}`, response);
        meta.store = 'cache';
      }
      meta.state = 'saved';
    } catch (e) {
      meta.state = 'failed';
      meta.failure = `Couldn't store it: ${e.message || e}`;
    }
    Object.assign(meta, { finishedAt: new Date().toISOString(), downloaded: event.registration.downloaded });
    await writeMeta(dir, id, meta);
    await event.updateUI({ title: `Saved: ${meta.title || 'episode'}` });
    for (const client of await self.clients.matchAll()) client.postMessage({ type: 'background-done', id });
  })());
});

self.addEventListener('backgroundfetchfail', (event) => {
  event.waitUntil((async () => {
    const id = event.registration.id.replace(/^seymour-/, '');
    const dir = await mediaDir();
    const meta = await readMeta(dir, id);
    Object.assign(meta, { state: 'failed', failure: event.registration.failureReason, finishedAt: new Date().toISOString() });
    await writeMeta(dir, id, meta);
    for (const client of await self.clients.matchAll()) client.postMessage({ type: 'background-done', id });
  })());
});

self.addEventListener('backgroundfetchclick', (event) => {
  event.waitUntil(self.clients.openWindow(BASE));
});
