// Moving a source to another section (asked for November 19: a podcast followed as
// Articles by mistake). The source takes the new section, and its feed is read again and
// stored in that section under the same keys, so what you did with its items (read,
// favorites, positions, notes, tags) stays with them (sync/merge.js: a newer put changes
// the fixed columns, a deliberate change is kept). Items the feed no longer lists can't be
// made into the new section's kind (an old post has no audio), so the ones that are yours
// stay where they are, and the rest go to the Trash (restorable for 30 days).

import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { fetchFeed, storeNew } from './checker.js';

const SECTION = /** @type {Record<string, string>} */ ({ articles: 'Articles', events: 'Events', forums: 'Forums', social: 'Social', podcasts: 'Podcasts', videos: 'Videos' });
/** What a source is in each section (app/Add.jsx). */
const KIND = /** @type {Record<string, string>} */ ({ articles: 'Site', events: 'Calendar', forums: 'Forum', social: 'Account', podcasts: 'Show', videos: 'Channel' });

/**
 * @param {{ key: string, name: string, address: string, platform?: string | null, platformId?: string | null }} s
 * @param {string} to the section, as the frame names it (podcasts)
 * @returns {Promise<{ ok: true, moved: number, kept: number, trashed: number } | { ok: false, code: string }>}
 */
export async function moveSource(s, to) {
  if (!SECTION[to]) return { ok: false, code: 'section' };
  const r = await fetchFeed({ url: s.address });
  if (!r.ok) return { ok: false, code: r.code ?? 'unreachable' };
  const now = Date.now();
  await library.change([{ o: 'put', t: 'Sources', k: s.key, v: { Section: SECTION[to], SourceKind: KIND[to] }, again: true }]);
  const moved = await storeNew({ key: s.key, section: to, kind: KIND[to], name: s.name, address: s.address, platform: s.platform ?? null, platformId: s.platformId ?? null }, r.feed, now, { again: true });
  const left = /** @type {{ key: string, yours: number }[]} */ (await library.query('source.left', { key: s.key, section: SECTION[to] }));
  const goes = left.filter((x) => !x.yours);
  if (goes.length) await library.change(goes.flatMap((x) => store.trash('Items', x.key, now)));
  return { ok: true, moved, kept: left.length - goes.length, trashed: goes.length };
}
