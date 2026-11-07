// Saved articles from another app (8.1.2; core/saved-files.js reads the file): each becomes
// an item added by hand, kept as the app had it. Unread ones are in Read later from when you
// saved them; finished ones are read; starred ones are starred; the app's tags (Pocket's,
// Instapaper's folders and tags, Omnivore's labels) become tags. An article already in the
// library, by its link (Items.StoryHash), is left as it is, so importing twice adds nothing.

import { library } from './library.js';
import { keyFor, storyHash } from '../db/keys.js';
import { cleanLink } from '../security/trackers.js';
import { cleanForLibrary, wordCount } from './clean.js';
import { addTag } from './taxonomy.js';

const BATCH = 400;

/**
 * Which of a file's articles are new here, by link.
 * @param {import('./saved-files.js').SavedArticle[]} articles
 */
export async function sortSaved(articles) {
  const prepared = [];
  for (const a of articles) {
    const link = cleanLink(a.url);
    if (!link.url) continue;
    prepared.push({ a, link, story: await storyHash(link.url) });
  }
  /** @type {Set<number>} */ const here = new Set();
  for (let i = 0; i < prepared.length; i += 1000) {
    const rows = await library.query('items.byStories', { stories: prepared.slice(i, i + 1000).map((p) => p.story) });
    for (const r of rows) here.add(Number(r.story));
  }
  return { fresh: prepared.filter((p) => !here.has(p.story)), already: prepared.length - prepared.filter((p) => !here.has(p.story)).length };
}

/**
 * Adds a file's new articles. Resolves with how many were added.
 * @param {import('./saved-files.js').SavedFile} file
 * @param {{ onProgress?: (done: number, of: number) => void }} [o]
 */
export async function importSaved(file, { onProgress } = {}) {
  const { fresh, already } = await sortSaved(file.articles);
  /** @type {any[]} */ const tagRows = await library.query('tags.all');
  /** @type {Map<string, string>} */ const tags = new Map(tagRows.map((r) => [String(r.name).trim().toLowerCase(), r.key]));
  const tagKey = async (/** @type {string} */ name) => {
    const k = name.trim().toLowerCase();
    if (!tags.has(k)) tags.set(k, await addTag(name, await library.query('tags.all')));
    return /** @type {string} */ (tags.get(k));
  };
  const now = Date.now();
  let done = 0;
  for (let i = 0; i < fresh.length; i += BATCH) {
    /** @type {import('./library.js').LocalChange[]} */ const changes = [];
    for (const { a, link, story } of fresh.slice(i, i + BATCH)) {
      const key = await keyFor.item('read-later', link.url);
      const text = cleanForLibrary(a.summary, link.url);
      const at = a.savedAt ?? now;
      changes.push({
        o: 'put', t: 'Items', k: key,
        v: {
          FeedID: null, ContentType: null, Name: a.title.slice(0, 500), AuthorName: a.author, PublishedAt: at, StoryHash: story,
          WordCount: wordCount(text.text) || null, TrackersRemoved: link.removed + text.trackers, CategoryID: null, FiledBy: null,
          SavedAt: a.read ? null : at, ReadAt: a.read ? at : null, FavoritedAt: a.starred ? at : null, CreatedAt: now,
          'ItemBodies.ExternalID': link.url, 'ItemBodies.ItemURL': link.url, 'ItemBodies.Summary': text.html, 'ItemBodies.ImageURL': null,
        },
      });
      for (const name of a.tags) {
        const k = `${key} ${await tagKey(name)}`;
        changes.push({ o: 'put', t: 'ItemTags', k, v: { CreatedAt: now } }, { o: 'set', t: 'ItemTags', k, v: { present: true } });
      }
    }
    await library.change(changes);
    done = Math.min(fresh.length, i + BATCH);
    onProgress?.(done, fresh.length);
  }
  await library.logEvent('data.imported', { imported: fresh.length, file: file.app }, {});
  return { added: fresh.length, already };
}
