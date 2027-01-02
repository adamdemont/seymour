// What seymourfeeds.com itself shows: this app (the older one), or the Welcome page that leads to the new one.
// One setting turns it: FRONT = "welcome" under "vars" in wrangler.jsonc. Anything else, or nothing, is the older app,
// so taking it away is the way back. The older app keeps every address it has, /home first, and its library either way.
// Replacing the front page needs Adam's own yes.
export const frontIsWelcome = (/** @type {any} */ env) => env?.FRONT === 'welcome';

/** The Welcome page as the front page: search engines may list it there. /welcome itself stays out of them. */
export async function welcomeFront(/** @type {any} */ env, /** @type {Request} */ request, /** @type {URL} */ url) {
  const page = await env.ASSETS.fetch(new Request(new URL('/welcome', url), { method: 'GET', headers: { accept: 'text/html' } })); if (!page.ok) return null;
  const headers = new Headers({ 'content-type': 'text/html; charset=utf-8', 'x-seymour-front': 'welcome' });
  return new Response(request.method === 'HEAD' ? null : (await page.text()).replace(/<meta name="robots" content="noindex">\n?/, ''), { headers });
}
