// YouTube from one box (3.10.2): what Add's box recognized (ids.js), turned into feed
// addresses. A channel or playlist ID needs no lookup; an @handle, an old username or a
// video asks the relay for its channel, with Seymour's key (1 unit, kept a day there). A
// watch address in a playlist offers both the channel and the playlist.

import { wanted, channelFeed, playlistFeed } from './ids.js';
import { ask } from './api.js';

/** @returns {Promise<import('../../core/modules.js').FindResult>} */
async function find(/** @type {string} */ text) {
  const w = wanted(text);
  if (!w) return { error: 'notFound' };
  if (w.channel) return { feeds: [channelFeed(w.channel)] };
  if (w.playlist && !w.video) return { feeds: [playlistFeed(w.playlist)] };
  try {
    if (w.handle || w.user) {
      const c = await ask('channel', w.handle ? { handle: w.handle } : { user: /** @type {string} */ (w.user) });
      return c?.channelId ? { feeds: [channelFeed(c.channelId)] } : { error: 'notFound' };
    }
    const feeds = w.playlist ? [playlistFeed(w.playlist)] : [];
    const c = await ask('channel', { video: /** @type {string} */ (w.video) }).catch((e) => { if (!feeds.length) throw e; return null; });
    if (c?.channelId) feeds.unshift(channelFeed(c.channelId));
    return feeds.length ? { feeds } : { error: 'notFound' };
  } catch {
    return { error: 'unavailable' };
  }
}

export default { find };
