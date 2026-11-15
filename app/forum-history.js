// A forum's whole history (8.3.2), where its platform gives one (Discourse, Lemmy): older
// threads a page at a time, named as its feed names them so none comes in twice; where it
// got to is this device's (Sources.BackCatalogCursor), END once there's nothing older.

import { historyAddress, historyItems } from '@core/forum-platform.js';
import { fetchText, storeNew } from './checker.js';
import { library } from './library.js';
import { END } from './youtube-history.js';

/**
 * Loads the next page of a forum's older threads.
 * @param {{ key: string, name: string, address: string, platform: string | null, cursor?: string | null, boards?: any }} s
 * @returns {Promise<{ ok: boolean, added: number, more: boolean }>}
 */
export async function loadOlderThreads(s) {
  if (s.cursor === END) return { ok: true, added: 0, more: false };
  // The first page is the feed's own threads: history starts at the next.
  const page = Number(s.cursor ?? 1) || 1;
  const url = historyAddress(s.platform, s.address, page);
  if (!url) return { ok: false, added: 0, more: false };
  const r = await fetchText({ url });
  if (!r.ok) return { ok: false, added: 0, more: true };
  let json;
  try { json = JSON.parse(r.text); } catch { return { ok: false, added: 0, more: true }; }
  const { items, more } = historyItems(s.platform, json, s.address);
  const added = await storeNew({ key: s.key, section: 'forums', kind: 'Forum', name: s.name, address: s.address, platform: s.platform, boards: s.boards ?? null }, { items, link: new URL(s.address).origin });
  await library.deviceWrite([{ table: 'Sources', key: s.key, values: { BackCatalogCursor: more ? String(page + 1) : END } }]);
  return { ok: true, added, more };
}
