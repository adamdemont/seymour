// Search by name in Apple Podcasts' directory (3.5.2): no key, straight from the device
// when Apple lets the page read the answer, otherwise through the relay (core/fetch-text.js).

import { fetchText } from '../../core/fetch-text.js';
import { fromApple } from './results.js';

export default {
  /** @param {string} words */
  async search(words) {
    const url = `https://itunes.apple.com/search?media=podcast&entity=podcast&limit=25&term=${encodeURIComponent(words)}`;
    const r = await fetchText(url, { accept: 'application/json, text/javascript;q=0.9' });
    return fromApple(JSON.parse(r.text));
  },
};
