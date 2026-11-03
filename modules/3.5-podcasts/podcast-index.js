// Search by name in Podcast Index (3.5.2), through the relay's route with Seymour's key
// (relay/src/podcast-index.js): the key never reaches the page. A failure is logged as
// the service not answering (connection.unavailable), and cleared when it answers again.

import { library } from '../../core/library.js';
import { fromPodcastIndex } from './results.js';

const SERVICE = 'Podcast Index';

export default {
  /** @param {string} words */
  async search(words) {
    const device = library?.info?.deviceId ?? '';
    let r;
    try {
      r = await fetch(`/api/svc/podcastIndex/search?q=${encodeURIComponent(words)}`, { credentials: 'omit', referrerPolicy: 'no-referrer', headers: device ? { 'x-seymour-device': device } : {} });
    } catch (e) { r = null; }
    if (!r || !r.ok) {
      if (r?.status !== 429) await library.logProblem('connection.unavailable', { service: SERVICE }, { about: 'podcastIndex', detail: r ? `the relay answered ${r.status}` : 'no connection' }).catch(() => {});
      throw new Error(r ? `Podcast Index search answered ${r.status}` : 'no connection');
    }
    library.logClear('connection-ok', { about: 'podcastIndex' }).catch(() => {});
    return fromPodcastIndex(await r.json());
  },
};
