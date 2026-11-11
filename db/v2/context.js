// The Context panel's queries (docs/data-model.md, "Context"): what connects one item to
// the rest of your library, from facts already in it. Nothing comes from outside the
// library and nothing is guessed: people come from identities you confirmed (and
// suggestions you can answer), mentions from links inside items, the same subject from
// your categories and tags, and Yours from your own tasks and notes.
//
// Each group leaves out what an earlier group already showed, so an item appears once.

const ROW = `i.ID AS id, i.Section AS section, i.Kind AS kind, i.Title AS title, i.Author AS author, i.PublishedAt AS publishedAt,
  i.SourceID AS sourceId, i.CategoryID AS categoryId`;

/**
 * Everything the panel shows for one item.
 * @param {any} db an open sqlite3 oo1 database
 * @param {number} itemId
 * @param {{ perGroup?: number }} [options]
 */
export function contextFor(db, itemId, { perGroup = 3 } = {}) {
  const seen = new Set([itemId]);
  const take = (/** @type {any[]} */ rows, n = perGroup) => {
    const out = [];
    for (const r of rows) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      out.push(r);
      if (out.length >= n) break;
    }
    return out;
  };

  const people = db.selectObjects(`SELECT DISTINCT p.ID AS id, p.Name AS name, p.FollowedAt AS followedAt
    FROM ItemPeople ip JOIN People p ON p.ID = ip.PersonID WHERE ip.ItemID = ? AND p.TrashedAt IS NULL ORDER BY p.Name`, [itemId])
    .map((p) => {
      const others = db.selectObjects(`SELECT DISTINCT ${ROW} FROM ItemPeople ip JOIN Items i ON i.ID = ip.ItemID
        WHERE ip.PersonID = ? AND i.ID <> ? AND NOT i.InTrash ORDER BY i.PublishedAt DESC`, [p.id, itemId]);
      const bySection = {};
      for (const o of others) bySection[o.section] = (bySection[o.section] ?? 0) + 1;
      return { ...p, confirmed: true, bySection, items: take(others) };
    });

  // Suggestions about this item's own byline or guests: shown as "Maybe by", with Yes and No.
  const suggested = db.selectObjects(`SELECT DISTINCT s.PersonID AS id, p.Name AS name, s.Kind AS kind, s.Value AS value, s.SourceID AS sourceId
    FROM PersonSuggestions s JOIN People p ON p.ID = s.PersonID JOIN Items i ON i.ID = ?
    WHERE (s.Kind = 'Byline' AND s.Value = i.AuthorKey AND s.SourceID IS i.SourceID)
       OR (s.Kind = 'Guest' AND s.SourceID IS i.SourceID AND EXISTS (SELECT 1 FROM EpisodeDetails e, json_each(e.People) j
           WHERE e.ItemID = i.ID AND lower(trim(j.value ->> 'name')) = s.Value))`, [itemId])
    .filter((s) => !people.some((p) => p.id === s.id))
    .map((s) => {
      const others = db.selectObjects(`SELECT DISTINCT ${ROW} FROM ItemPeople ip JOIN Items i ON i.ID = ip.ItemID
        WHERE ip.PersonID = ? AND i.ID <> ? AND NOT i.InTrash ORDER BY i.PublishedAt DESC`, [s.id, itemId]);
      return { ...s, confirmed: false, items: take(others) };
    });

  const linksOut = take(db.selectObjects(`SELECT DISTINCT ${ROW}, 'out' AS direction FROM ItemLinks l JOIN Items i ON i.ID = l.ToID
    WHERE l.FromID = ? AND NOT i.InTrash ORDER BY i.PublishedAt DESC`, [itemId]), 50);
  const linksIn = take(db.selectObjects(`SELECT DISTINCT ${ROW}, 'in' AS direction FROM ItemLinks l JOIN Items i ON i.ID = l.FromID
    WHERE l.ToID = ? AND NOT i.InTrash ORDER BY i.PublishedAt DESC`, [itemId]), 50);

  // The same story from another source, or cross-posted: shown once, as "Also in" (0.11).
  const alsoIn = take(db.selectObjects(`SELECT ${ROW} FROM Items me JOIN Items i ON i.StoryHash = me.StoryHash AND i.ID <> me.ID
    WHERE me.ID = ? AND me.StoryHash IS NOT NULL AND NOT i.InTrash ORDER BY i.PublishedAt`, [itemId]), 10);

  // Other sections with the same subcategory first, then the same category, then a shared tag.
  const sameSubject = take(db.selectObjects(`WITH me AS (
      SELECT i.ID, i.Section, i.CategoryID, c.ParentID AS ParentCat FROM Items i LEFT JOIN Categories c ON c.ID = i.CategoryID WHERE i.ID = ?
    )
    SELECT ${ROW},
      CASE WHEN i.CategoryID = me.CategoryID THEN 'category'
           WHEN me.CategoryID IS NOT NULL AND (i.CategoryID = me.ParentCat OR c.ParentID = coalesce(me.ParentCat, me.CategoryID)) THEN 'parent'
           ELSE 'tag' END AS why,
      (SELECT t.Name FROM ItemTags a JOIN ItemTags b ON b.TagID = a.TagID JOIN Tags t ON t.ID = a.TagID
        WHERE a.ItemID = me.ID AND b.ItemID = i.ID AND t.TrashedAt IS NULL ORDER BY t.Name LIMIT 1) AS tag
    FROM me JOIN Items i ON i.Section <> me.Section AND NOT i.InTrash AND i.MutedAt IS NULL
    LEFT JOIN Categories c ON c.ID = i.CategoryID
    WHERE (me.CategoryID IS NOT NULL AND (i.CategoryID = me.CategoryID OR i.CategoryID = me.ParentCat OR c.ParentID = coalesce(me.ParentCat, me.CategoryID)))
       OR EXISTS (SELECT 1 FROM ItemTags a JOIN ItemTags b ON b.TagID = a.TagID WHERE a.ItemID = me.ID AND b.ItemID = i.ID)
    ORDER BY CASE why WHEN 'category' THEN 0 WHEN 'parent' THEN 1 ELSE 2 END, i.PublishedAt DESC
    LIMIT 40`, [itemId]), perGroup + 1);

  const tasks = db.selectObjects(`SELECT ID AS id, Title AS title, Status AS status, DueAt AS dueAt FROM Tasks
    WHERE FromItemID = ? AND TrashedAt IS NULL ORDER BY Status IN ('Done', 'Dropped'), coalesce(DueAt, 9e15)`, [itemId]);
  const moments = db.selectValue('SELECT count(*) FROM Moments WHERE ItemID = ? AND TrashedAt IS NULL', [itemId]);

  const count = people.reduce((n, p) => n + p.items.length, 0) + suggested.reduce((n, s) => n + s.items.length, 0)
    + linksOut.length + linksIn.length + alsoIn.length + sameSubject.length + tasks.length + (moments ? 1 : 0);
  return { count, people, suggested, mentions: { out: linksOut, in: linksIn }, alsoIn, sameSubject, yours: { tasks, moments } };
}
