// Videos in a list (core/shown.js, the item type's lists part): DeArrow's titles and
// thumbnails for the ones showing (3.10.8), looked up a few at a time and put on screen
// together, never in the library. Off, the feed's own come straight back.

import { effect } from '@preact/signals';
import { setting } from '../../core/settings.js';
import { showAs, showOriginals } from '../../core/shown.js';
import { branding, PER_QUESTION } from './dearrow.js';
import { videoIdOf } from './ids.js';

/** How many of a list's videos are asked about: more than a screenful, fewer than a page. */
const AT_MOST = 60;
/** One question to the relay's worth at a time (dearrow.js gathers them). */
const AT_ONCE = PER_QUESTION;
const FLUSH_MS = 150;

/** @type {Set<string>} item keys already asked about this page */ const asked = new Set();
/** @type {{ key: string, id: string, name: string }[]} */ const waiting = [];
/** @type {[string, import('../../core/shown.js').ShownAs][]} */ let found = [];
let busy = 0;
/** @type {ReturnType<typeof setTimeout> | null} */ let flushing = null;

const on = () => setting('youtube_dearrow') !== false;

function flush() {
  flushing = null;
  if (!on()) { found = []; return; }
  showAs(found);
  found = [];
}

async function work() {
  while (busy < AT_ONCE && waiting.length) {
    const job = /** @type {{ key: string, id: string, name: string }} */ (waiting.shift());
    busy += 1;
    branding(job.id).then((b) => {
      if (b.title || b.thumbnail) found.push([job.key, { name: b.title, image: b.thumbnail, original: job.name }]);
      if (found.length && !flushing) flushing = setTimeout(flush, FLUSH_MS);
    }).finally(() => { busy -= 1; work(); });
  }
}

/** Asks DeArrow about videos not yet asked about. @param {{ key: string, name: string, url?: string | null, externalId?: string | null }[]} rows */
export function brand(rows) {
  if (!on()) return;
  for (const row of rows) {
    if (asked.has(row.key)) continue;
    const id = videoIdOf(row);
    if (!id) continue;
    asked.add(row.key);
    waiting.push({ key: row.key, id, name: row.name });
  }
  work();
}

// DeArrow switched off: the originals come back; on again, they're asked for afresh.
let wasOn = true;
effect(() => {
  const now = on();
  if (wasOn && !now) { showOriginals(); asked.clear(); waiting.length = 0; }
  wasOn = now;
});

/** @param {any[]} rows the videos a list is showing, in order */
export default function listed(rows) { brand(rows.slice(0, AT_MOST)); }
