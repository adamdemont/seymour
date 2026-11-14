// The service worker, for now a retiring one (R2, device checkpoint 1): the new frame
// doesn't register a service worker yet, so a copy of the first build installed on a phone
// or computer that never saw the holding page finds this one, clears the first build's
// caches, removes itself and reloads into the new app. Opening offline comes back with its
// own slice, with an update that offers Reload.
//
// scripts/build.mjs fills in a version from the build, so each build is a new worker.
// @ts-nocheck: the service worker's globals aren't the page's.

const VERSION = '__VERSION__';
const FILES = '__FILES__'; // the file list the build writes; unused while this only retires

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('seymour-')) await caches.delete(key);
  await self.registration.unregister();
  for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
})()));
void VERSION;
void FILES;
