// What Connections' Test asks each forum site (0.11.1), loaded when it's pressed: the
// cheapest real question. Discourse's and Lemmy's are asked of their own projects' sites.

import { timed } from '../../core/connection-tests.js';
import { fetchText } from '../../core/fetch-text.js';

const json = async (/** @type {string} */ url) => JSON.parse((await fetchText(url, { accept: 'application/json' })).text);

/** @type {Record<'hackerNews' | 'lobsters' | 'lemmy' | 'discourse' | 'stackExchange', () => Promise<import('../../core/modules.js').ConnectionResult>>} */
export const TESTS = {
  hackerNews: () => timed('hackerNews', async () => typeof (await json('https://hn.algolia.com/api/v1/items/1'))?.id === 'number'),
  lobsters: () => timed('lobsters', async () => Array.isArray(await json('https://lobste.rs/hottest.json'))),
  lemmy: () => timed('lemmy', async () => typeof (await json('https://lemmy.world/api/v3/site'))?.site_view?.site?.name === 'string'),
  discourse: () => timed('discourse', async () => Array.isArray((await json('https://meta.discourse.org/latest.json'))?.topic_list?.topics)),
  stackExchange: () => timed('stackExchange', async () => Array.isArray((await json('https://api.stackexchange.com/2.3/info?site=stackoverflow'))?.items)),
};
