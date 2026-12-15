// The Context panel's queries (docs/data-model.md, "Context"): what connects one item to
// the rest of your library, from facts already in it. Nothing comes from outside the
// library and nothing is guessed: people come from identities you confirmed (and
// suggestions you can answer), mentions from links inside items, the same subject from
// your categories and tags, and Yours from your own tasks and notes.
//
// Every query starts from the one item and follows indexes, so the panel costs the same in
// a library of 100 items or 100,000 (db/v2/measure.js). Each group leaves out what an
// earlier group already showed, so an item appears once.

const SECTIONS = ['Articles', 'Events', 'Forums', 'Social', 'Podcasts', 'Videos'];
const COLS = 'ID AS id, Key AS key, Section AS section, Kind AS kind, Title AS title, Author AS author, PublishedAt AS publishedAt, SourceID AS sourceId, CategoryShown AS categoryId';
const ICOLS = COLS.replace(/(\w+) AS/g, 'i.$1 AS');

// The items a person's confirmed identities point to (ItemPeople, one person at a time):
// each identity is one indexed lookup, so a prolific byline never means reading every item.
function itemsOfPerson(/** @type {any} */ db, /** @type {number} */ personId, /** @type {number} */ exceptId) {
  const ids = new Set();
  for (const x of db.selectObjects("SELECT Kind, Value, SourceID FROM PersonIdentities WHERE PersonID = ? AND Answer = 'Yes'", [personId])) {
    const found = x.Kind === 'Account' ? db.selectValues('SELECT ItemID FROM PostDetails WHERE lower(Account) = ?', [x.Value])
      : x.Kind === 'Guest' || x.Kind === 'Host' ? db.selectValues('SELECT ItemID FROM EpisodePeople WHERE NameKey = ?', [x.Value])
      : x.SourceID == null ? db.selectValues('SELECT ID FROM Items WHERE AuthorKey = ? AND Author IS NOT NULL', [x.Value])
      : db.selectValues('SELECT ID FROM Items WHERE AuthorKey = ? AND Author IS NOT NULL AND SourceID = ?', [x.Value, x.SourceID]);
    for (const id of found) if (id !== exceptId) ids.add(id);
  }
  if (!ids.size) return { bySection: {}, newest: [] };
  const list = JSON.stringify([...ids]);
  const bySection = Object.fromEntries(db.selectArrays('SELECT Section, count(*) FROM Items WHERE ID IN (SELECT value FROM json_each(?)) AND NOT InTrash GROUP BY 1', [list]));
  const newest = db.selectObjects(`SELECT ${COLS} FROM Items WHERE ID IN (SELECT value FROM json_each(?)) AND NOT InTrash ORDER BY PublishedAt DESC LIMIT 20`, [list]);
  return { bySection, newest };
}

/**
 * Everything the panel shows for one item.
 * @param {any} db an open sqlite3 oo1 database
 * @param {number} itemId
 * @param {{ perGroup?: number }} [options]
 */
export function contextFor(db, itemId, { perGroup = 3 } = {}) {
  const me = db.selectObject(`SELECT i.ID, i.Section, i.SourceID, i.CategoryShown AS CategoryID, i.AuthorKey, i.StoryHash, ct.ShownParentID AS ParentCat
    FROM Items i LEFT JOIN CategoryTree ct ON ct.ID = i.CategoryShown WHERE i.ID = ?`, [itemId]);
  if (!me) return null;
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
  const personItems = (/** @type {number} */ personId) => itemsOfPerson(db, personId, itemId);

  // People: whose confirmed identities this item matches (its byline, account or guests).
  const people = db.selectObjects(`SELECT DISTINCT p.ID AS id, p.Key AS key, p.Name AS name, p.FollowedAt AS followedAt FROM (
      SELECT x.PersonID FROM PersonIdentities x WHERE x.Kind IN ('Byline', 'Channel') AND x.Value = ?2 AND x.Answer = 'Yes' AND (x.SourceID IS NULL OR x.SourceID = ?3)
      UNION SELECT x.PersonID FROM PostDetails d JOIN PersonIdentities x ON x.Kind = 'Account' AND x.Value = lower(d.Account) AND x.Answer = 'Yes' WHERE d.ItemID = ?1
      UNION SELECT x.PersonID FROM EpisodePeople e JOIN PersonIdentities x ON x.Kind IN ('Guest', 'Host') AND x.Value = e.NameKey AND x.Answer = 'Yes' WHERE e.ItemID = ?1
    ) m JOIN People p ON p.ID = m.PersonID WHERE p.TrashedAt IS NULL ORDER BY p.Name`, [itemId, me.AuthorKey ?? '', me.SourceID])
    .map((/** @type {any} */ p) => { const { bySection, newest } = personItems(p.id); return { ...p, confirmed: true, bySection, items: take(newest) }; });

  // Suggestions about this item's own byline or guests: a person whose name, or one of whose
  // confirmed identities, matches, where you haven't answered. Shown as "Maybe by".
  const known = new Set(people.map((/** @type {any} */ p) => p.id));
  const suggested = db.selectObjects(`WITH mine AS (
      SELECT 'Byline' AS Kind, ?2 AS Value, ?3 AS SourceID WHERE ?2 <> ''
      UNION SELECT 'Guest', NameKey, ?3 FROM EpisodePeople WHERE ItemID = ?1
    ), matches AS (
      SELECT mine.*, p.ID AS PersonID FROM mine JOIN People p ON lower(trim(p.Name)) = mine.Value AND p.TrashedAt IS NULL
      UNION SELECT mine.*, x.PersonID FROM mine JOIN PersonIdentities x ON x.Value = mine.Value AND x.Answer = 'Yes'
        AND x.Kind IN ('Byline', 'Guest', 'Host', 'Channel') AND x.PersonID IS NOT NULL
    )
    SELECT DISTINCT m.PersonID AS id, p.Key AS key, p.Name AS name, m.Kind AS kind, m.Value AS value, m.SourceID AS sourceId,
      (SELECT s.Key FROM Sources s WHERE s.ID = m.SourceID) AS sourceKey
    FROM matches m JOIN People p ON p.ID = m.PersonID
    WHERE NOT EXISTS (SELECT 1 FROM PersonIdentities a WHERE a.Kind = m.Kind AND a.Value = m.Value AND (a.SourceID IS NULL OR a.SourceID IS m.SourceID))
    ORDER BY p.Name`, [itemId, me.AuthorKey ?? '', me.SourceID])
    .filter((/** @type {any} */ s) => !known.has(s.id))
    .map((/** @type {any} */ s) => ({ ...s, confirmed: false, items: take(personItems(s.id).newest) }));

  const linksOut = take(db.selectObjects(`SELECT DISTINCT ${ICOLS}, 'out' AS direction FROM ItemOutLinks o JOIN Items i ON i.URLKey = o.URLKey
    WHERE o.ItemID = ? AND i.ID <> o.ItemID AND NOT i.InTrash ORDER BY i.PublishedAt DESC LIMIT 50`, [itemId]), 50);
  const linksIn = take(db.selectObjects(`SELECT DISTINCT ${ICOLS}, 'in' AS direction FROM Items me JOIN ItemOutLinks o ON o.URLKey = me.URLKey
    JOIN Items i ON i.ID = o.ItemID WHERE me.ID = ? AND me.URLKey IS NOT NULL AND i.ID <> me.ID AND NOT i.InTrash
    ORDER BY i.PublishedAt DESC LIMIT 50`, [itemId]), 50);

  // The same story from another source, or cross-posted: shown once, as "Also in" (0.11).
  const alsoIn = me.StoryHash == null ? [] : take(db.selectObjects(`SELECT ${COLS} FROM Items WHERE StoryHash = ? AND ID <> ? AND NOT InTrash
    ORDER BY PublishedAt LIMIT 10`, [me.StoryHash, itemId]), 10);

  // Other sections: the same subcategory, then the same category, then a shared tag.
  const others = SECTIONS.filter((/** @type {any} */ s) => s !== me.Section);
  const n = perGroup + 1;
  const newestIn = (/** @type {number[]} */ cats) => cats.length === 0 ? [] : db.selectObjects(
    cats.flatMap((/** @type {any} */ c) => others.map((/** @type {any} */ s) => `SELECT * FROM (SELECT ${COLS} FROM Items WHERE CategoryShown = ${c} AND Section = '${s}'
      AND NOT InTrash AND MutedAt IS NULL ORDER BY PublishedAt DESC LIMIT ${n})`)).join(' UNION ALL ') + ` ORDER BY publishedAt DESC LIMIT ${n * 4}`);
  const top = me.CategoryID == null ? null : (me.ParentCat ?? me.CategoryID);
  const family = top == null ? [] : [top, ...db.selectValues('SELECT c.ID FROM Categories c JOIN CategoryTree ct ON ct.ID = c.ID WHERE ct.ShownParentID = ? AND c.TrashedAt IS NULL', [top])]
    .filter((/** @type {any} */ c) => c !== me.CategoryID);
  const tagged = db.selectObjects(`SELECT ${ICOLS}, t.Name AS tag FROM ItemTags mine JOIN Tags t ON t.ID = mine.TagID AND t.TrashedAt IS NULL
    JOIN ItemTags o ON o.TagID = mine.TagID JOIN Items i ON i.ID = o.ItemID
    WHERE mine.ItemID = ? AND i.Section <> ? AND NOT i.InTrash AND i.MutedAt IS NULL ORDER BY i.PublishedAt DESC LIMIT ${n * 4}`, [itemId, me.Section]);
  const sameSubject = take([
    ...(me.CategoryID == null ? [] : newestIn([me.CategoryID]).map((/** @type {any} */ r) => ({ ...r, why: 'category', tag: null }))),
    ...newestIn(family).map((/** @type {any} */ r) => ({ ...r, why: 'parent', tag: null })),
    ...tagged.map((/** @type {any} */ r) => ({ ...r, why: 'tag' })),
  ], n);

  const tasks = db.selectObjects(`SELECT ID AS id, Key AS key, Title AS title, Status AS status, DueAt AS dueAt FROM Tasks
    WHERE FromItemID = ? AND TrashedAt IS NULL ORDER BY Status IN ('Done', 'Dropped'), coalesce(DueAt, 9e15)`, [itemId]);
  const moments = db.selectValue('SELECT count(*) FROM Highlights WHERE ItemID = ? AND TrashedAt IS NULL', [itemId]);
  // Journal entries that link to it (added November 14), newest day first.
  const journal = db.selectObjects(`SELECT j.ID AS id, j.Key AS key, j.Title AS title, j.EntryDate AS date, j.Status AS status, substr(j.Body, 1, 200) AS excerpt
    FROM Items i JOIN JournalLinks l ON l.TargetTable = 'Items' AND l.TargetKey = i.Key AND l.LinkedAt IS NOT NULL
    JOIN JournalEntries j ON j.ID = l.EntryID AND j.TrashedAt IS NULL WHERE i.ID = ? ORDER BY j.EntryDate DESC LIMIT 10`, [itemId]);

  const count = people.reduce((/** @type {number} */ k, /** @type {any} */ p) => k + p.items.length, 0) + suggested.reduce((/** @type {number} */ k, /** @type {any} */ s) => k + s.items.length, 0)
    + linksOut.length + linksIn.length + alsoIn.length + sameSubject.length + tasks.length + (moments ? 1 : 0) + journal.length;
  const title = db.selectValue('SELECT Title FROM Items WHERE ID = ?', [itemId]);
  return { title, count, people, suggested, mentions: { out: linksOut, in: linksIn }, alsoIn, sameSubject, yours: { tasks, moments, journal } };
}

/**
 * A source page's "Also by them" (0.11.2): the people behind this source's items, from the
 * identities you confirmed, and the other sources their work comes from, followed or
 * not; and sources that carry the same stories (cross-posting, Items.StoryHash).
 * @param {any} db
 * @param {number} sourceId
 */
export function alsoByThem(db, sourceId) {
  const people = db.selectObjects(`SELECT DISTINCT p.ID AS id, p.Name AS name, p.FollowedAt AS followedAt FROM People p
    WHERE p.TrashedAt IS NULL AND p.ID IN (
      SELECT x.PersonID FROM PersonIdentities x WHERE x.Answer = 'Yes' AND x.SourceID = ?1
      UNION SELECT x.PersonID FROM PersonIdentities x JOIN Items i ON i.AuthorKey = x.Value AND i.Author IS NOT NULL
        WHERE x.Answer = 'Yes' AND x.SourceID IS NULL AND x.Kind IN ('Byline', 'Channel') AND i.SourceID = ?1
      UNION SELECT x.PersonID FROM PersonIdentities x JOIN EpisodePeople e ON e.NameKey = x.Value JOIN Items i ON i.ID = e.ItemID
        WHERE x.Answer = 'Yes' AND x.Kind IN ('Guest', 'Host') AND i.SourceID = ?1
      UNION SELECT x.PersonID FROM PersonIdentities x JOIN PostDetails d ON lower(d.Account) = x.Value JOIN Items i ON i.ID = d.ItemID
        WHERE x.Answer = 'Yes' AND x.Kind = 'Account' AND i.SourceID = ?1)
    ORDER BY p.Name`, [sourceId])
    .map((/** @type {any} */ p) => {
      const { newest } = itemsOfPerson(db, p.id, -1);
      const ids = [...new Set(itemsOfPersonAll(db, p.id))];
      const sources = ids.length ? db.selectObjects(`SELECT s.ID AS id, s.Name AS name, s.Section AS section, s.TrashedAt IS NULL AS following, count(*) AS items
        FROM Items i JOIN Sources s ON s.ID = i.SourceID WHERE i.ID IN (SELECT value FROM json_each(?)) AND s.ID <> ? GROUP BY s.ID ORDER BY count(*) DESC, s.Name`,
        [JSON.stringify(ids), sourceId]) : [];
      return { ...p, sources, newest: newest.slice(0, 3) };
    });
  const crossPosted = db.selectObjects(`SELECT s.ID AS id, s.Name AS name, s.Section AS section, count(DISTINCT mine.StoryHash) AS stories
    FROM Items mine JOIN Items other ON other.StoryHash = mine.StoryHash AND other.SourceID <> mine.SourceID
    JOIN Sources s ON s.ID = other.SourceID
    WHERE mine.SourceID = ? AND mine.StoryHash IS NOT NULL GROUP BY s.ID ORDER BY stories DESC LIMIT 10`, [sourceId]);
  return { people, crossPosted };
}

/** Every item id a person's confirmed identities point to. */
function itemsOfPersonAll(/** @type {any} */ db, /** @type {number} */ personId) {
  const out = [];
  for (const x of db.selectObjects("SELECT Kind, Value, SourceID FROM PersonIdentities WHERE PersonID = ? AND Answer = 'Yes'", [personId])) {
    out.push(...(x.Kind === 'Account' ? db.selectValues('SELECT ItemID FROM PostDetails WHERE lower(Account) = ?', [x.Value])
      : x.Kind === 'Guest' || x.Kind === 'Host' ? db.selectValues('SELECT ItemID FROM EpisodePeople WHERE NameKey = ?', [x.Value])
      : x.SourceID == null ? db.selectValues('SELECT ID FROM Items WHERE AuthorKey = ? AND Author IS NOT NULL', [x.Value])
      : db.selectValues('SELECT ID FROM Items WHERE AuthorKey = ? AND Author IS NOT NULL AND SourceID = ?', [x.Value, x.SourceID])));
  }
  return out;
}
