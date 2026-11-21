// Share a reading list (round 9, item 5): a tag's or a category's favorites as a plain page
// anyone with its link can open (seymourfeeds.com/list), with no account and nothing kept
// on Seymour's side. The list's file is kept in the library's cloud folder (shared/), as
// calendar feeds are, and written again after a sync when it changed; the link is to
// Seymour's page, carrying the cloud's link to the file, which the page reads through the
// relay. What goes on it: titles, links (when a favorite has one) and where each is from, and "Why I saved it" only
// when asked; never other notes. Where the cloud can't make a link (OneDrive, a folder on
// this computer, a library that doesn't sync), the page is a file to send instead.

import { library } from './library.js';
import { pref, setPref } from './prefs.js';

/** @typedef {{ from: 'tag' | 'cat', key: string, title: string, notes: boolean, link: string }} Shared */

/** The lists that are shared, by id. @returns {Record<string, Shared>} */
export const sharedLists = () => /** @type {Record<string, Shared>} */ (pref('share.lists') ?? {});

/** The list shared from a tag or category, if it is. @param {'tag' | 'cat'} from @param {string} key */
export function sharedFrom(from, key) {
  const hit = Object.entries(sharedLists()).find(([, s]) => s.from === from && s.key === key);
  return hit ? { id: hit[0], ...hit[1] } : null;
}

const fileOf = (/** @type {string} */ id) => `${id}.json`;
const newId = () => `list-${[...crypto.getRandomValues(new Uint8Array(10))].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
const web = (/** @type {string | null | undefined} */ u) => { try { return u && /^https?:$/.test(new URL(u).protocol) ? u : null; } catch { return null; } };

/** The favorites a list shows, in the order they're kept. @param {'tag' | 'cat'} from @param {string} key */
async function itemsOf(from, key) {
  return /** @type {any[]} */ (await library.query(from === 'tag' ? 'saved.tagItems' : 'saved.categoryItems', { key, done: false }));
}

/**
 * What a list's file holds: only what the page shows.
 * @param {{ title: string, notes: boolean }} s @param {any[]} rows @param {number} at
 */
export function listData(s, rows, at = Date.now()) {
  return {
    kind: 'seymour-list', version: 1, title: String(s.title).slice(0, 120), updatedAt: at,
    items: rows.filter((r) => r.title || web(r.url)).slice(0, 500).map((r) => ({
      title: String(r.title ?? '').slice(0, 300), url: web(r.url), source: r.sourceName ? String(r.sourceName).slice(0, 120) : null, section: r.section ?? null,
      ...(s.notes && r.why ? { why: String(r.why).slice(0, 1000) } : {}),
    })),
  };
}

/** The link to give people: Seymour's page, carrying the cloud's link to the file. @param {string} cloudLink */
export const pageLink = (cloudLink) => `${location.origin}/list#${encodeURIComponent(cloudLink)}`;

/** What a list holds, leaving out when it was written. @param {any} data */
async function hashOf(data) {
  const bytes = new TextEncoder().encode(JSON.stringify({ ...data, updatedAt: 0 }));
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Shares a tag's or category's favorites as a page, or updates its title and notes.
 * @param {'tag' | 'cat'} from @param {string} key @param {{ title: string, notes: boolean }} how
 * @returns {Promise<{ link: string } | { error: string }>} error: 'unsupported' (OneDrive, a folder here), 'scope' (Dropbox asks for permission), 'not-connected', or another sync problem's code
 */
export async function shareList(from, key, how) {
  const was = sharedFrom(from, key);
  const id = was?.id ?? newId();
  const data = listData(how, await itemsOf(from, key));
  const r = /** @type {any} */ (await library.sharedLists({ write: [{ name: fileOf(id), text: JSON.stringify(data) }], share: true }).catch(() => ({ error: { code: 'unreachable' } })));
  if (r?.error || !r?.links?.[fileOf(id)]) return { error: r?.error?.code ?? 'unreachable' };
  const link = pageLink(String(r.links[fileOf(id)]));
  await setPref('share.lists', { ...sharedLists(), [id]: { from, key, title: how.title, notes: how.notes, link } });
  await setPref('share.written', { ...(pref('share.written') ?? {}), [id]: await hashOf(data) });
  return { link };
}

/** Stops sharing: the file deleted, which ends the link. @param {string} id */
export async function stopSharing(id) {
  const { [id]: _gone, ...rest } = sharedLists();
  await setPref('share.lists', Object.keys(rest).length ? rest : null);
  await library.sharedLists({ remove: [fileOf(id)] }).catch(() => null); // a device that syncs later deletes it if this one couldn't
}

/** After a sync: each shared list written again when what's on it changed (on any device), and one stopped elsewhere deleted. */
export async function keepLists() {
  const lists = sharedLists();
  const written = /** @type {Record<string, string>} */ ({ ...(pref('share.written') ?? {}) });
  const write = [];
  for (const [id, s] of Object.entries(lists)) {
    const data = listData(s, await itemsOf(s.from, s.key));
    const hash = await hashOf(data);
    if (written[id] === hash) continue;
    write.push({ name: fileOf(id), text: JSON.stringify(data) });
    written[id] = hash;
  }
  const gone = Object.keys(written).filter((id) => !lists[id]);
  for (const id of gone) delete written[id];
  if (!write.length && !gone.length) return;
  const r = /** @type {any} */ (await library.sharedLists({ write, remove: gone.map(fileOf) }).catch(() => null));
  if (r && !r.error) await setPref('share.written', written);
}

const esc = (/** @type {string} */ s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/**
 * The page as one file to send, where the cloud can't make a link: the same page, with the
 * list in it. @param {'tag' | 'cat'} from @param {string} key @param {{ title: string, notes: boolean }} how @param {{ by: string, updated: string, made: string }} words
 */
export async function listFile(from, key, how, words) {
  const data = listData(how, await itemsOf(from, key));
  const items = data.items.map((i) => `<li>${i.url ? `<a href="${esc(String(i.url))}">${esc(i.title || String(i.url))}</a>` : `<strong>${esc(i.title)}</strong>`}${i.source ? `<span>${esc(i.source)}</span>` : ''}${i.why ? `<em>${esc(i.why)}</em>` : ''}</li>`).join('\n');
  return `<!doctype html>
<html lang="en-US"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(data.title)}</title>
<style>body{font:17px/1.6 system-ui,sans-serif;max-width:42rem;margin:2rem auto;padding:0 1rem;color:#1c1a17;background:#fbf8f1}h1{font-family:Georgia,serif;line-height:1.2}li{margin:0 0 1rem}li span{display:block;color:#666;font-size:.9rem}li em{display:block;margin-top:.25rem}.by,.foot{color:#666;font-size:.9rem}a{color:#1f6f31}</style>
</head><body><p class="by">${esc(words.by)}</p><h1>${esc(data.title)}</h1><ol>
${items}
</ol><p class="foot">${esc(words.updated)} · ${esc(words.made)}</p></body></html>
`;
}
