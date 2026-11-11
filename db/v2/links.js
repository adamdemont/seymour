// Addresses as Mentions compares them (docs/data-model.md, "Context"). An item's page
// address is stored normalized in Items.URLKey and the addresses its text links to in
// ItemBodies.Links, so "this forum reply links to that video" is a join, not a search.
//
// Normalizing keeps what names the page and drops what doesn't: the scheme (http and
// https are the same page), "www.", a default port, the #fragment, tracking parameters,
// a trailing slash, and the order of the rest of the query. YouTube's short and long
// forms become one.

const TRACKING = /^(utm_[a-z]+|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igshid|ref|ref_src|ref_url|si|feature|_hsenc|_hsmi|mkt_tok|yclid|spm)$/i;

/**
 * The key an address is matched by, or null when it isn't a web address.
 * @param {string | null | undefined} address
 * @param {string} [base] for relative links
 * @returns {string | null}
 */
export function urlKey(address, base) {
  if (!address) return null;
  let u;
  try { u = new URL(address.trim(), base); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  let host = u.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
  let path = u.pathname.replace(/\/{2,}/g, '/');
  const params = [...u.searchParams].filter(([k]) => !TRACKING.test(k));
  // YouTube: youtu.be/ID, /shorts/ID, /live/ID and /embed/ID are watch?v=ID.
  if (host === 'youtu.be' || host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const id = host === 'youtu.be' ? path.slice(1) : path.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1] ?? (path === '/watch' ? u.searchParams.get('v') : null);
    if (id) return `youtube.com/watch?v=${id}`;
    host = 'youtube.com';
  }
  if (path.length > 1) path = path.replace(/\/$/, '');
  params.sort(([a, x], [b, y]) => (a < b ? -1 : a > b ? 1 : x < y ? -1 : x > y ? 1 : 0));
  const query = params.length ? `?${params.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}` : '';
  return `${host}${path === '/' ? '' : path}${query}`;
}

/**
 * The distinct keys of the links in an item's sanitized HTML, leaving out its own page.
 * @param {string | null | undefined} html
 * @param {string | null} [pageURL] the item's own address, also the base for relative links
 * @returns {string[]}
 */
export function linksIn(html, pageURL = null) {
  if (!html) return [];
  const self = urlKey(pageURL);
  const out = new Set();
  for (const m of html.matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    const raw = (m[1] ?? m[2] ?? m[3] ?? '').replace(/&amp;/g, '&');
    const key = urlKey(raw, pageURL ?? undefined);
    if (key && key !== self) out.add(key);
  }
  return [...out];
}
