// How an Episode plays in the core's player (core/modules.js, PlayerPlug; core/player.js):
// the podcast's own options and this module's settings, the address with measurement
// services left out (privacy-enhanced mode), Up Next for what comes next, the sleep
// timer's end, marking read when played, the chapters, and the bar's own controls.

import { setting } from '../../core/settings.js';
import { markRead } from '../../core/actions.js';
import { setFeed } from '../../core/feed-actions.js';
import { fetchText } from '../../core/fetch-text.js';
import { playOptions, ownOptions, withOwn } from './options.js';
import { skipMeasurement } from './prefixes.js';
import { queue, dequeue } from './upnext.js';
import { sleep, setSleep } from './sleep.js';
import { readChapters } from './chapters.js';
import { Extras } from './Extras.jsx';

/** @type {Map<string, Promise<import('../../core/modules.js').Chapter[]>>} */
const chaptersRead = new Map();

/** An episode's chapters, read once per page from its chapters file. */
export function chaptersOf(/** @type {string} */ url) {
  let p = chaptersRead.get(url);
  if (!p) {
    p = fetchText(url, { accept: 'application/json+chapters, application/json;q=0.9, */*;q=0.5' }).then((r) => readChapters(JSON.parse(r.text)));
    p.catch(() => chaptersRead.delete(url));
    chaptersRead.set(url, p);
  }
  return p;
}

/** Whether this episode is in Up Next, and takes it out if so. */
async function leaveQueue(/** @type {string} */ key) {
  const rows = await queue().catch(() => []);
  if (rows.some((r) => r.key === key)) await dequeue(key);
}

/** @type {import('../../core/modules.js').PlayerPlug} */
export default {
  options: (row, get) => playOptions(row, get),
  address: (url) => (setting('podcasts_privacy') !== false ? skipMeasurement(url) : url),
  async next(row) {
    if (sleep.value.mode === 'end') { setSleep('off'); return false; }
    const rows = await queue();
    return rows.find((r) => r.key !== row.key)?.key ?? null;
  },
  async started(row) {
    if (setting('podcasts_mark_read_played') !== false && !row.read) await markRead([row.key], true);
    const by = String(setting('podcasts_sleep_timer') ?? 'off');
    if (by !== 'off' && sleep.value.mode === 'off') setSleep(by);
    await leaveQueue(row.key);
  },
  finished: (row) => leaveQueue(row.key),
  async chapters(row) {
    if (setting('podcasts_chapters') === 'hide' || !row.chaptersUrl) return [];
    return chaptersOf(row.chaptersUrl);
  },
  async setSpeed(row, percent) {
    if (!row.feedKey || !ownOptions(row.playbackOptions).speed) return false;
    const json = withOwn(row.playbackOptions, { speed: percent });
    row.playbackOptions = json;
    await setFeed(row.feedKey, { PlaybackOptions: json });
    return true;
  },
  Extras,
};
