// Links into Saved (R9 step 5; modules/saved.md 3.6): an import file's links, or one link
// from the phone's share sheet. Each becomes a favorite under Added by you, its section
// guessed from the link as the main Add would put it (a video, a thread, a post, else an
// article), with its date, tags and note (as Why I saved it). A link already here is
// favorited where it is, not added twice. Each article's text is read when first opened.

import { guessSection } from '@core/saved-io.js';
import * as store from '@db/v2/store.js';
import { urlKey } from '@db/v2/links.js';
import { library } from './library.js';
import { cleanForLibrary } from '@core/clean.js';

const BATCH = 300;

/**
 * Keeps links as favorites. as: the section to put each in, instead of the guess (the
 * share sheet's Ask each time).
 * @param {import('@core/saved-io.js').ImportedLink[]} links @param {{ as?: string }} [opts]
 * @returns {Promise<{ added: number, already: number, keys: string[] }>}
 */
export async function keepLinks(links, opts = {}) {
  const r = await linksChanges(links, opts);
  for (let i = 0; i < r.changes.length; i += BATCH) await library.change(r.changes.slice(i, i + BATCH));
  return { added: r.added, already: r.already, keys: r.keys };
}

/**
 * The changes that keep links as favorites, without making them: for an import's preview
 * and its ledger (app/imports.js), and keepLinks.
 * @param {import('@core/saved-io.js').ImportedLink[]} links @param {{ as?: string }} [opts]
 * @returns {Promise<{ changes: any[], added: number, already: number, keys: string[], tags: number }>}
 */
export async function linksChanges(links, opts = {}) {
  const now = Date.now();
  const seen = new Set();
  const unique = links.filter((l) => { const k = urlKey(l.url); if (!k || seen.has(k)) return false; seen.add(k); return true; });
  const here = /** @type {any[]} */ (await library.query('saved.byUrl', { urlKeys: [...seen] }));
  /** @type {Map<string, any>} */ const byUrl = new Map(here.map((x) => [x.urlKey, x]));
  const tags = /** @type {any[]} */ (await library.query('panel.tags'));
  /** @type {Map<string, string>} */ const tagKey = new Map(tags.map((g) => [g.name.toLowerCase(), g.key]));
  /** @type {any[]} */ const changes = [];
  /** @type {string[]} */ const keys = [];
  let added = 0;
  let already = 0;
  let newTags = 0;
  for (const l of unique) {
    const at = l.savedAt ?? now;
    const found = byUrl.get(urlKey(l.url) ?? '');
    let key;
    if (found) {
      key = found.key;
      already += 1;
      if (!found.favoritedAt) changes.push(...store.favorite(key, at));
    } else {
      // Asked for a section: the link's own details when it is that, else an article there can't be made, so an article.
      const seen1 = guessSection(l.url);
      const guess = opts.as && opts.as !== seen1.section ? { section: opts.as } : seen1;
      const g = /** @type {any} */ (guess);
      /** @type {{ key: string, changes: any[] }} */ let made;
      if (g.section === 'videos' && g.platform) {
        made = await store.addKept('Videos', { externalId: l.url, title: l.title, url: l.url, publishedAt: at, kind: 'Video', details: { Platform: g.platform, VideoID: g.id } }, now);
      } else if (g.section === 'social' && g.network) {
        made = await store.addKept('Social', { externalId: l.url, title: l.title, url: l.url, publishedAt: at, kind: 'Post', details: { Network: g.network, Account: g.account } }, now);
      } else if (g.section === 'forums') {
        made = await store.addThread({ url: l.url, title: l.title, publishedAt: at, now });
      } else {
        made = await store.addArticle({ url: l.url, title: l.title, author: l.author ?? null, html: l.content ? cleanForLibrary(l.content, l.url).html ?? null : null, publishedAt: at, now });
      }
      key = made.key;
      changes.push(...made.changes, ...store.favorite(key, at));
      added += 1;
    }
    keys.push(key);
    for (const name of l.tags) {
      let g = tagKey.get(name.toLowerCase());
      if (!g) { const t = store.addTag({ name, now }); changes.push(...t.changes); g = t.key; tagKey.set(name.toLowerCase(), g); newTags += 1; }
      changes.push(...store.tagItem(key, g, true, now));
    }
    if (l.note) changes.push(...store.addMoment({ kind: 'Why I saved it', itemKey: key, note: l.note, now }).changes);
  }
  return { changes, added, already, keys, tags: newTags };
}
