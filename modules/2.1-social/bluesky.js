// A Bluesky account's posts from Bluesky's public reader (core/modules.js, PlatformPart):
// its newest on each check, in place of its feed file, which has its own posts only
// (latest), and its whole history a page at a time (older). Both with its reposts and
// replies, each picture with its description, a link's preview and a quoted post
// (posts.js), less what the Social settings leave out (choose.js). When Bluesky can't be
// asked, or is switched off in Connections, the feed file is read instead.

import { askJson, AskFailed, BLUESKY } from './api.js';
import { blueskyItem } from './posts.js';
import { leaveOutUnwanted } from './choose.js';

const who = /** @type {const} */ ({ service: 'bluesky', site: 'Bluesky' });
const feedOf = (/** @type {string} */ actor, /** @type {number} */ limit, /** @type {string | null} */ cursor) =>
  `${BLUESKY}/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(actor)}&limit=${limit}&filter=posts_with_replies${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;

/** @param {any} json */
async function itemsOf(json) {
  const items = /** @type {import('../../core/feed-parse.js').ParsedItem[]} */ ((json?.feed ?? []).map(blueskyItem).filter(Boolean));
  await leaveOutUnwanted(items);
  return items;
}

/** @type {import('../../core/modules.js').PlatformPart} */
export default {
  async latest(actor) {
    try {
      const r = await askJson(feedOf(actor, 30, null), who);
      return r ? { items: await itemsOf(r.json), via: r.via } : null;
    } catch (e) {
      if (e instanceof AskFailed) return null;
      throw e;
    }
  },
  async older(actor, cursor) {
    const r = await askJson(feedOf(actor, 100, cursor), who);
    if (!r) return { items: [], next: null };
    const items = await itemsOf(r.json);
    return { items, next: typeof r.json?.cursor === 'string' && (r.json.feed ?? []).length ? r.json.cursor : null };
  },
};
