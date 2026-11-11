// The holding page (decided November 11, 2026): while the rebuild is developed, the public
// addresses show "Seymour is being developed and will be released soon." The rebuild itself
// runs at the workers.dev addresses (production and each pull request's preview), where
// Adam tests it. Remove this file's use in index.js at device checkpoint 1.
//
// Kept on the public addresses: the relay (/api/), the privacy policy and terms (Google's
// consent screen and the YouTube quota form link them), and the files those pages use.
// /sw.js becomes a service worker that removes itself and its caches, so a copy of the
// first build installed on a phone or computer turns into the holding page too.

export const HOLD_HOSTS = new Set(['seymourfeeds.com', 'www.seymourfeeds.com']);

const ALLOWED = /^\/(api\/|privacy(\.html)?$|terms(\.html)?$|legal\.css$|soon\/|fonts\/|favicon\.(svg|ico)$|apple-touch-icon\.png$|icon-[a-z0-9-]+\.png$|\.well-known\/)/;

const RETIRE_SW = `// Retires the first build's service worker: clears its caches, removes itself, reloads.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const key of await caches.keys()) await caches.delete(key);
  await self.registration.unregister();
  for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
})()));
`;

/** @param {URL} url */
export function held(url) {
  return HOLD_HOSTS.has(url.hostname) && !ALLOWED.test(url.pathname);
}

/**
 * The response for a held address: the retiring service worker, or the holding page.
 * @param {Request} request
 * @param {{ ASSETS: { fetch: (r: Request) => Promise<Response> } }} env
 * @param {URL} url
 */
export async function holding(request, env, url) {
  if (url.pathname === '/sw.js') {
    return new Response(RETIRE_SW, { headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  const page = await env.ASSETS.fetch(new Request(new URL('/soon/', url), { headers: request.headers }));
  const headers = new Headers(page.headers);
  headers.set('Cache-Control', 'no-store');
  return new Response(page.body, { status: url.pathname === '/' ? 200 : 404, headers });
}
