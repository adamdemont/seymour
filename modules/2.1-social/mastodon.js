// A Mastodon account's posts from its own server (core/modules.js, PlatformPart): its
// newest on each check, in place of its feed file, which leaves out its boosts and
// replies (latest), and its whole history a page at a time (older), each picture with its
// description, its content warning, a link's preview and a poll (posts.js), less what the
// Social settings leave out (choose.js). A server that wants you signed in to read its
// accounts isn't asked again for a few hours, and its feed file is read instead; so it is
// when Mastodon is switched off in Connections.

import { askJson, AskFailed } from './api.js';
import { mastodonItem } from './posts.js';
import { leaveOutUnwanted } from './choose.js';
import { splitMastodon } from './addresses.js';

const PAGE = 40;
const REFUSED_FOR = 6 * 60 * 60 * 1000;
/** Each account's id on its server, once looked up. @type {Map<string, string>} */ const ids = new Map();
/** Servers that wanted a sign-in, until when. @type {Map<string, number>} */ const refused = new Map();

/** The account's id on its server, or null when there's no such account. */
async function accountId(/** @type {string} */ host, /** @type {string} */ name) {
  const key = `${host}/${name}`.toLowerCase();
  const had = ids.get(key);
  if (had) return had;
  const r = await askJson(`https://${host}/api/v1/accounts/lookup?acct=${encodeURIComponent(name)}`, { service: 'mastodon', site: host });
  const id = r?.json?.id;
  if (typeof id !== 'string' || !/^\w+$/.test(id)) return null;
  ids.set(key, id);
  return id;
}

/** A page of the account's statuses, newest first, before max (null: the newest). */
async function page(/** @type {string} */ platformId, /** @type {string | null} */ max) {
  const { host, name } = splitMastodon(platformId);
  const id = await accountId(host, name);
  if (!id) return null;
  const r = await askJson(`https://${host}/api/v1/accounts/${id}/statuses?limit=${PAGE}${max ? `&max_id=${encodeURIComponent(max)}` : ''}`, { service: 'mastodon', site: host });
  if (!r || !Array.isArray(r.json)) return null;
  const items = /** @type {import('../../core/feed-parse.js').ParsedItem[]} */ (r.json.map((/** @type {any} */ st) => mastodonItem(st, host)).filter(Boolean));
  await leaveOutUnwanted(items);
  const last = r.json[r.json.length - 1]?.id;
  return { items, via: r.via, next: typeof last === 'string' && r.json.length ? last : null };
}

/** @type {import('../../core/modules.js').PlatformPart} */
export default {
  async latest(platformId) {
    const { host } = splitMastodon(platformId);
    if ((refused.get(host) ?? 0) > Date.now()) return null;
    try {
      const p = await page(platformId, null);
      return p ? { items: p.items, via: p.via } : null;
    } catch (e) {
      if (!(e instanceof AskFailed)) throw e;
      if (e.status === 401 || e.status === 403) refused.set(host, Date.now() + REFUSED_FOR);
      return null;
    }
  },
  async older(platformId, cursor) {
    const p = await page(platformId, cursor);
    return p ? { items: p.items, next: p.next } : { items: [], next: null };
  },
};

/** Forgets what's been looked up (the tests). */
export function forget() { ids.clear(); refused.clear(); }
