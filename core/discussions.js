// Where it's discussed (6.7; Settings, Reading): the Hacker News and Lemmy threads about an
// article, found by its address, with their comments. Asked only when the setting is on,
// and only when the article's page is open: the address goes to Hacker News's search
// (Algolia) and to lemmy.world, which searches the Lemmy servers it knows. Each is asked
// once a session per article. The parts here are pure; app/Discussions.jsx shows them and
// gives them how addresses compare (db/v2/links.js urlKey: no tracking, no www).

/** @typedef {(address: string) => string | null} KeyOf */

/** How many of each are shown. */
export const EACH = 3;

/** Hacker News's search for stories with this address. @param {string} url */
export const hnQuery = (url) => `https://hn.algolia.com/api/v1/search?tags=story&restrictSearchableAttributes=url&hitsPerPage=10&query=${encodeURIComponent(url)}`;
/** Lemmy's search for posts linking this address, on lemmy.world (it federates with most servers). @param {string} url */
export const lemmyQuery = (url) => `https://lemmy.world/api/v3/search?type_=Url&sort=TopAll&limit=10&q=${encodeURIComponent(url)}`;

/**
 * @typedef {{ site: 'Hacker News' | 'Lemmy', title: string, where: string | null, comments: number, points: number, url: string, at: number }} Discussion
 */

/** Only the ones about this very page, the most commented first. @param {string | null} key @param {Discussion[]} list */
function same(key, list) {
  if (key == null) return [];
  return list.sort((a, b) => b.comments - a.comments || b.points - a.points).filter((d, i, all) => all.findIndex((x) => x.url === d.url) === i).slice(0, EACH);
}

/** Hacker News's answer: stories whose address is this one. @param {string} url @param {any} body @param {KeyOf} keyOf @returns {Discussion[]} */
export function fromHn(url, body, keyOf) {
  const key = keyOf(url);
  const hits = Array.isArray(body?.hits) ? body.hits : [];
  return same(key, hits.filter((/** @type {any} */ h) => h?.objectID && typeof h.url === 'string' && keyOf(h.url) === key).map((/** @type {any} */ h) => ({
    site: /** @type {const} */ ('Hacker News'), title: String(h.title ?? ''), where: null, comments: Math.max(0, Number(h.num_comments) || 0), points: Math.max(0, Number(h.points) || 0),
    url: `https://news.ycombinator.com/item?id=${encodeURIComponent(String(h.objectID))}`, at: (Number(h.created_at_i) || 0) * 1000,
  })));
}

/** Lemmy's answer: posts whose link is this one, each on its own server. @param {string} url @param {any} body @param {KeyOf} keyOf @returns {Discussion[]} */
export function fromLemmy(url, body, keyOf) {
  const key = keyOf(url);
  const posts = Array.isArray(body?.posts) ? body.posts : [];
  return same(key, posts.filter((/** @type {any} */ p) => typeof p?.post?.url === 'string' && keyOf(p.post.url) === key && typeof p.post.ap_id === 'string' && /^https:\/\//.test(p.post.ap_id) && !p.post.removed && !p.post.deleted)
    .map((/** @type {any} */ p) => ({
      site: /** @type {const} */ ('Lemmy'), title: String(p.post.name ?? ''), where: p.community?.name ? `!${p.community.name}` : null,
      comments: Math.max(0, Number(p.counts?.comments) || 0), points: Math.max(0, Number(p.counts?.score) || 0), url: String(p.post.ap_id), at: Date.parse(p.post.published ?? '') || 0,
    })));
}
