// Related (6.2.5): earlier articles from your own library at the end of an article, found by
// the words of its title in the full-text index. Nothing comes from outside. A match has to
// share at least two of those words in its own title or summary (one, when the title has only
// one worth matching), so a common word alone doesn't make two articles related; the same
// story from another source (Also in) isn't listed.

// Short and common words say nothing about what an article is about.
const COMMON = new Set(('about above after again against also among another around because been before being below between both came come could does doing down during each even every first from further going have having here how into just last later like made make makes making many more most much must never next only other ought over same says said should since some such than that their them then there these they thing things this those though through today under until upon very want were what when where which while whom whose will with within without would year years your yours').split(' '));

/** The words of a text worth matching on, each once. @param {string} text */
const wordsOf = (text) => new Set((text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
  .filter((w) => w.length >= 4 && !COMMON.has(w) && !/^\d+$/.test(w)));

/** A title's words worth matching on, longest first, at most eight. @param {string} title */
export const titleWords = (title) => [...wordsOf(title)].sort((a, b) => b.length - a.length).slice(0, 8);

const plain = (/** @type {string | null} */ html) => (html ?? '').replace(/<[^>]+>/g, ' ');

/**
 * Up to `limit` earlier articles that share the title's words, best first.
 * @param {any} db an open sqlite3 oo1 database
 * @param {number} itemId
 * @param {{ limit?: number }} [options]
 */
export function relatedFor(db, itemId, { limit = 3 } = {}) {
  const me = db.selectObject("SELECT ID, Title, PublishedAt, StoryHash FROM Items WHERE ID = ? AND Section = 'Articles'", [itemId]);
  if (!me?.Title) return [];
  const words = titleWords(me.Title);
  if (!words.length) return [];
  const need = Math.min(2, words.length);
  const match = words.map((w) => `"${w}"`).join(' OR ');
  const rows = db.selectObjects(`SELECT i.ID AS id, i.Key AS key, i.Title AS title, i.PublishedAt AS publishedAt, i.ReadAt AS readAt, s.Name AS sourceName,
      substr(b.Summary, 1, 2000) AS summary
    FROM (SELECT rowid, bm25(ItemSearch, 6.0, 0.5, 2.0, 1.0, 0.0) AS score FROM ItemSearch WHERE ItemSearch MATCH ? ORDER BY score LIMIT 60) m
    JOIN Items i ON i.ID = m.rowid LEFT JOIN Sources s ON s.ID = i.SourceID LEFT JOIN ItemBodies b ON b.ItemID = i.ID
    WHERE i.Section = 'Articles' AND i.ID <> ? AND NOT i.InTrash AND i.PublishedAt < ? AND (?4 IS NULL OR i.StoryHash IS NOT ?4)
    ORDER BY m.score`, [match, itemId, me.PublishedAt ?? Date.now(), me.StoryHash ?? null]);
  const out = [];
  for (const r of rows) {
    const has = wordsOf(`${r.title ?? ''} ${plain(r.summary)}`);
    if (words.filter((w) => has.has(w)).length < need) continue;
    out.push({ id: r.id, key: r.key, title: r.title, publishedAt: r.publishedAt, readAt: r.readAt, sourceName: r.sourceName });
    if (out.length >= limit) break;
  }
  return out;
}
