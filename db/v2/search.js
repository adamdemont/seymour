// Searching your library (Search, 2.2 and 2.3) on schema version 2: items in every section,
// newest first, grouped by section with counts and a line of context; your notes, tasks
// and journal entries; and your sources, categories and tags that match, as chips. Things you could add
// (feeds found through the relay) come with the Search slice.
//
// Operators: source:name, tag:name, in:section, before:2026-11-01, after:..., is:unread,
// is:saved (favorites), and "quoted phrases". The last word matches as a prefix, so results
// arrive as you type.

const SECTION_NAMES = /** @type {Record<string, string>} */ ({ articles: 'Articles', events: 'Events', forums: 'Forums', social: 'Social', podcasts: 'Podcasts', videos: 'Videos' });

/**
 * A query typed in the box, taken apart.
 * @param {string} text
 */
export function parseQuery(text) {
  /** @type {{ words: string[], phrases: string[], source: string | null, tag: string | null, section: string | null, before: number | null, after: number | null, unread: boolean, saved: boolean }} */
  const q = { words: [], phrases: [], source: null, tag: null, section: null, before: null, after: null, unread: false, saved: false };
  for (const m of text.matchAll(/(\w+):("[^"]*"|\S+)|"([^"]+)"|(\S+)/g)) {
    const [, op, raw, phrase, word] = m;
    const value = raw?.replace(/^"|"$/g, '') ?? '';
    if (phrase) q.phrases.push(phrase.trim());
    else if (op === 'source') q.source = value;
    else if (op === 'tag') q.tag = value.replace(/^#/, '');
    else if (op === 'in' && SECTION_NAMES[value.toLowerCase()]) q.section = SECTION_NAMES[value.toLowerCase()];
    else if (op === 'before' && !Number.isNaN(Date.parse(value))) q.before = Date.parse(value);
    else if (op === 'after' && !Number.isNaN(Date.parse(value))) q.after = Date.parse(value);
    else if (op === 'is' && value === 'unread') q.unread = true;
    else if (op === 'is' && (value === 'saved' || value === 'favorite')) q.saved = true;
    else if (word ?? m[0]) q.words.push((word ?? m[0]).replace(/[^\p{L}\p{N}_'-]/gu, ''));
  }
  q.words = q.words.filter(Boolean);
  return q;
}

/** The words and phrases as an FTS5 query; the last word as a prefix, as you type. */
export function ftsQuery(/** @type {{ words: string[], phrases: string[] }} */ q, prefix = true) {
  const quote = (/** @type {string} */ s) => `"${s.replace(/"/g, '""')}"`;
  const parts = [...q.phrases.map(quote), ...q.words.map((w, n) => (prefix && n === q.words.length - 1 ? `${quote(w)}*` : quote(w)))];
  return parts.join(' ');
}

const plain = (/** @type {string | null} */ html) => (html ?? '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const fold = (/** @type {string} */ s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** A line of context around the first match, about 160 characters. */
export function contextLine(/** @type {string} */ text, /** @type {string[]} */ terms) {
  const folded = fold(text);
  let at = -1;
  for (const t of terms) { const i = folded.indexOf(fold(t)); if (i >= 0 && (at < 0 || i < at)) at = i; }
  if (at < 0) return text.slice(0, 160);
  const start = Math.max(0, at - 60);
  return `${start > 0 ? '…' : ''}${text.slice(start, start + 160).trim()}${start + 160 < text.length ? '…' : ''}`;
}

/**
 * Everything in your library matching what was typed.
 * @param {any} db
 * @param {string} text
 * @param {{ limit?: number, section?: string | null }} [options] section: a filter chip
 */
export function searchLibrary(db, text, { limit = 50, section = null } = {}) {
  const q = parseQuery(text);
  const fts = ftsQuery(q);
  const where = ['NOT i.InTrash'];
  /** @type {any[]} */ const bind = [];
  if (fts) { where.push('i.ID IN (SELECT rowid FROM ItemSearch WHERE ItemSearch MATCH ?)'); bind.push(fts); }
  if (q.source) { where.push('i.SourceID IN (SELECT ID FROM Sources WHERE Name LIKE ? ESCAPE \'\\\')'); bind.push(`%${q.source.replace(/[%_\\]/g, '\\$&')}%`); }
  if (q.tag) { where.push('i.ID IN (SELECT t.ItemID FROM ItemTags t JOIN Tags g ON g.ID = t.TagID WHERE lower(g.Name) = lower(?))'); bind.push(q.tag); }
  if (q.before != null) { where.push('i.PublishedAt < ?'); bind.push(q.before); }
  if (q.after != null) { where.push('i.PublishedAt >= ?'); bind.push(q.after); }
  if (q.unread) where.push('i.IsUnread');
  if (q.saved) where.push('i.IsFavorite');
  const hasQuery = fts || q.source || q.tag || q.before != null || q.after != null || q.unread || q.saved;
  if (!hasQuery) return { query: q, counts: {}, items: [], notes: [], tasks: [], journal: [], things: [] };
  const base = `FROM Items i WHERE ${where.join(' AND ')}`;
  const counts = Object.fromEntries(db.selectArrays(`SELECT i.Section, count(*) ${base} GROUP BY 1`, bind));
  const only = section ?? q.section;
  const items = db.selectObjects(`SELECT i.ID AS id, i.Section AS section, i.Kind AS kind, i.Title AS title, i.Author AS author, i.PublishedAt AS publishedAt,
      b.Summary AS summary, coalesce(b.FullContent, b.Content) AS content, b.Transcript AS transcript
    ${base.replace('FROM Items i', 'FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID')}${only ? ' AND i.Section = ?' : ''}
    ORDER BY i.PublishedAt DESC LIMIT ?`, [...bind, ...(only ? [only] : []), limit])
    .map((/** @type {any} */ r) => {
      const terms = [...q.phrases, ...q.words];
      const body = plain(r.summary) || plain(r.content) || (r.transcript ?? '');
      const inBody = terms.length ? [plain(r.summary), plain(r.content), r.transcript ?? ''].find((t) => terms.some((w) => fold(t).includes(fold(w)))) : null;
      return { id: r.id, section: r.section, kind: r.kind, title: r.title, author: r.author, publishedAt: r.publishedAt, context: contextLine(inBody ?? body, terms) };
    });
  // Your notes and tasks, by their own indexes.
  const notes = fts ? db.selectObjects(`SELECT m.ID AS id, m.Kind AS kind, m.Quote AS quote, m.Note AS note, m.ItemID AS itemId FROM MomentSearch s JOIN Moments m ON m.ID = s.rowid
    WHERE MomentSearch MATCH ? AND m.TrashedAt IS NULL ORDER BY m.CreatedAt DESC LIMIT 20`, [fts]) : [];
  const tasks = fts ? db.selectObjects(`SELECT t.ID AS id, t.Title AS title, t.Status AS status, t.DueAt AS dueAt FROM TaskSearch s JOIN Tasks t ON t.ID = s.rowid
    WHERE TaskSearch MATCH ? AND t.TrashedAt IS NULL ORDER BY t.Status IN ('Done', 'Dropped'), coalesce(t.DueAt, 9e15) LIMIT 20`, [fts]) : [];
  const journal = fts ? db.selectObjects(`SELECT j.ID AS id, j.Title AS title, j.EntryDate AS date, j.Status AS status, j.Body AS body FROM JournalSearch s
    JOIN JournalEntries j ON j.ID = s.rowid WHERE JournalSearch MATCH ? AND j.TrashedAt IS NULL ORDER BY j.EntryDate DESC LIMIT 20`, [fts])
    .map((/** @type {any} */ r) => ({ id: r.id, title: r.title, date: r.date, status: r.status, context: contextLine(r.body, [...q.phrases, ...q.words]) })) : [];
  // Your things whose names match, as chips.
  const name = [...q.phrases, ...q.words].join(' ').trim();
  const like = `%${name.replace(/[%_\\]/g, '\\$&')}%`;
  const things = name ? [
    ...db.selectObjects("SELECT 'Source' AS kind, ID AS id, Name AS name, Section AS section FROM Sources WHERE TrashedAt IS NULL AND Name LIKE ? ESCAPE '\\' LIMIT 8", [like]),
    ...db.selectObjects("SELECT 'Category' AS kind, ID AS id, Name AS name, NULL AS section FROM Categories WHERE TrashedAt IS NULL AND Name LIKE ? ESCAPE '\\' LIMIT 8", [like]),
    ...db.selectObjects("SELECT 'Tag' AS kind, ID AS id, Name AS name, NULL AS section FROM Tags WHERE TrashedAt IS NULL AND Name LIKE ? ESCAPE '\\' LIMIT 8", [like]),
    ...db.selectObjects("SELECT 'View' AS kind, ID AS id, Name AS name, Section AS section FROM SavedViews WHERE TrashedAt IS NULL AND Name LIKE ? ESCAPE '\\' LIMIT 8", [like]),
  ] : [];
  return { query: q, counts, items, notes, tasks, journal, things };
}
