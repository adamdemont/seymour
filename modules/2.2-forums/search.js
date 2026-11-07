// Finding a forum by name in Add (2.2.2), a tab each, each asked only when its tab is
// chosen (SearchPlug.lazy), so a podcast search never reaches them:
//   Hacker News     the words as a feed of new stories that mention them (hnrss.org)
//   Lemmy           communities across the network, as lemmy.world knows them
//   Stack Exchange  Stack Overflow's tags, each as its feed of new questions (no key: a few hundred searches a day)

import { fetchText } from '../../core/fetch-text.js';
import { serviceUsable } from '../../core/services.js';
import { t } from '../../core/catalog.js';

/** @typedef {import('../../core/modules.js').SearchResult} SearchResult */

const json = async (/** @type {string} */ url) => JSON.parse((await fetchText(url, { accept: 'application/json' })).text);

/** Hacker News: the words as a feed, with how many stories mention them lately (Algolia). @returns {Promise<SearchResult[]>} */
export async function fromHackerNews(/** @type {string} */ words) {
  if (!(await serviceUsable('hackerNews'))) return [];
  const r = await json(`https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=1&query=${encodeURIComponent(words)}`);
  const n = Number(r?.nbHits) || 0;
  if (!n) return [];
  return [{ name: t('forums.search.hnWords', { words }), by: 'Hacker News', feedUrl: `https://hnrss.org/newest?q=${encodeURIComponent(words)}`, image: null, count: n }];
}

/** Lemmy: communities by name. @returns {Promise<SearchResult[]>} */
export async function fromLemmy(/** @type {string} */ words) {
  if (!(await serviceUsable('lemmy'))) return [];
  const r = await json(`https://lemmy.world/api/v3/search?type_=Communities&sort=TopAll&limit=20&q=${encodeURIComponent(words)}`);
  return (r?.communities ?? []).filter((/** @type {any} */ c) => c?.community?.actor_id && !c.community.deleted && !c.community.removed).map((/** @type {any} */ c) => {
    const actor = new URL(c.community.actor_id);
    const name = actor.host === 'lemmy.world' ? c.community.name : `${c.community.name}@${actor.host}`;
    return { name: c.community.title || c.community.name, by: `!${c.community.name}@${actor.host}`, feedUrl: `https://lemmy.world/feeds/c/${name}.xml?sort=New`, image: c.community.icon ?? null, count: Number(c.counts?.subscribers) || null };
  });
}

/** Stack Exchange: Stack Overflow's tags. @returns {Promise<SearchResult[]>} */
export async function fromStackExchange(/** @type {string} */ words) {
  if (!(await serviceUsable('stackExchange'))) return [];
  const tag = words.trim().toLowerCase().replace(/\s+/g, '-');
  const r = await json(`https://api.stackexchange.com/2.3/tags?order=desc&sort=popular&site=stackoverflow&pagesize=20&inname=${encodeURIComponent(tag)}`);
  return (r?.items ?? []).filter((/** @type {any} */ x) => typeof x?.name === 'string').map((/** @type {any} */ x) => ({
    name: t('forums.search.seTag', { tag: x.name }), by: 'Stack Overflow', feedUrl: `https://stackoverflow.com/feeds/tag/${encodeURIComponent(x.name)}`, image: null, count: Number(x.count) || null,
  }));
}

export const SOURCES = {
  hackerNews: { search: fromHackerNews },
  lemmy: { search: fromLemmy },
  stackExchange: { search: fromStackExchange },
};
