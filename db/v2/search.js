// Searching your library (Search, 2.2 and 2.3) on schema version 2: items in every section,
// newest first, grouped by section with counts and a line of context; your notes, tasks
// and journal entries; and your sources, categories and tags that match, as chips. Things you could add
// (feeds found through the relay) come with the Search slice.
//
// Operators: source:name, tag:name, in:section, before:2026-11-01, after:..., is:unread,
// is:saved (favorites), and "quoted phrases". in:notes, in:tasks and in:journal keep to that
// group alone, and is:highlight, is:note and is:bookmark to your notes of that kind, with
// or without words (the module research, Knowledge Manager quick wins). The last word
// matches as a prefix, so results arrive as you type.

const SECTION_NAMES = /** @type {Record<string, string>} */ ({ articles: 'Articles', events: 'Events', forums: 'Forums', social: 'Social', podcasts: 'Podcasts', videos: 'Videos' });
/** Search's other groups, for in: (in:notes, in:tasks, in:journal). */
const GROUPS = new Set(['notes', 'tasks', 'journal']);
/** Your notes' kinds, for is: (is:highlight, is:note, is:bookmark). */
const MOMENT_KINDS = /** @type {Record<string, string>} */ ({ highlight: 'Highlight', highlights: 'Highlight', note: 'Note', notes: 'Note', bookmark: 'Bookmark', bookmarks: 'Bookmark' });

/**
 * A query typed in the box, taken apart. dates: read "last week" and "in October" in the
 * words as a span (Search's box; a section's own search keeps them as words).
 * @param {string} text
 */
export function parseQuery(text, now = Date.now(), dates = false) {
  /** @type {{ words: string[], phrases: string[], source: string | null, tag: string | null, section: string | null, group: string | null, moment: string | null, before: number | null, after: number | null, unread: boolean, saved: boolean }} */
  const q = { words: [], phrases: [], source: null, tag: null, section: null, group: null, moment: null, before: null, after: null, unread: false, saved: false };
  // Dates in words: "last week", "this month", "yesterday", "in October" (2.3.1), as a range.
  const said = dates ? datesIn(text, now) : null;
  if (said) { text = said.rest; q.after = said.after; q.before = said.before; }
  for (const m of text.matchAll(/(\w+):("[^"]*"|\S+)|"([^"]+)"|(\S+)/g)) {
    const [, op, raw, phrase, word] = m;
    const value = raw?.replace(/^"|"$/g, '') ?? '';
    if (phrase) q.phrases.push(phrase.trim());
    else if (op === 'source') q.source = value;
    else if (op === 'tag') q.tag = value.replace(/^#/, '');
    else if (op === 'in' && SECTION_NAMES[value.toLowerCase()]) q.section = SECTION_NAMES[value.toLowerCase()];
    else if (op === 'in' && GROUPS.has(value.toLowerCase())) q.group = value.toLowerCase();
    else if (op === 'is' && MOMENT_KINDS[value.toLowerCase()]) { q.moment = MOMENT_KINDS[value.toLowerCase()]; q.group = 'notes'; }
    else if (op === 'before' && dateWord(value, now)) q.before = /** @type {any} */ (dateWord(value, now)).after;
    else if (op === 'after' && dateWord(value, now)) q.after = /** @type {any} */ (dateWord(value, now)).after;
    else if (op === 'is' && value === 'unread') q.unread = true;
    else if (op === 'is' && (value === 'saved' || value === 'favorite')) q.saved = true;
    else if (word ?? m[0]) q.words.push((word ?? m[0]).replace(/[^\p{L}\p{N}_'-]/gu, ''));
  }
  q.words = q.words.filter(Boolean);
  return q;
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAY = 86_400_000;
const startOfDay = (/** @type {number} */ t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

/**
 * A date or a span in words, as from and to: a date (2026-11-01), today, yesterday,
 * this or last week, month or year, or a month's name (the most recent one, or with its
 * year). The week starts on Monday.
 * @param {string} v @param {number} now @returns {{ after: number, before: number } | null}
 */
export function dateWord(v, now = Date.now()) {
  const w = v.trim().toLowerCase().replace(/\s+/g, ' ');
  const today = startOfDay(now);
  if (w === 'today') return { after: today, before: today + DAY };
  if (w === 'yesterday') return { after: today - DAY, before: today };
  const d = new Date(today);
  const monday = today - ((d.getDay() + 6) % 7) * DAY;
  if (w === 'this week') return { after: monday, before: monday + 7 * DAY };
  if (w === 'last week') return { after: monday - 7 * DAY, before: monday };
  const month = (/** @type {number} */ y, /** @type {number} */ m) => ({ after: new Date(y, m, 1).getTime(), before: new Date(y, m + 1, 1).getTime() });
  if (w === 'this month') return month(d.getFullYear(), d.getMonth());
  if (w === 'last month') return month(d.getFullYear(), d.getMonth() - 1);
  if (w === 'this year') return { after: new Date(d.getFullYear(), 0, 1).getTime(), before: new Date(d.getFullYear() + 1, 0, 1).getTime() };
  if (w === 'last year') return { after: new Date(d.getFullYear() - 1, 0, 1).getTime(), before: new Date(d.getFullYear(), 0, 1).getTime() };
  const named = /^([a-z]+)(?: (\d{4}))?$/.exec(w);
  const m = named ? MONTHS.findIndex((x) => x === named[1] || (named[1].length >= 3 && x.startsWith(named[1]))) : -1;
  if (named && m >= 0) {
    const y = named[2] ? Number(named[2]) : m > d.getMonth() ? d.getFullYear() - 1 : d.getFullYear();
    return month(y, m);
  }
  if (/^\d{4}-\d{2}(-\d{2})?$/.test(w)) { const [y, mo, da] = w.split('-').map(Number); const t = new Date(y, mo - 1, da || 1).getTime(); return { after: t, before: da ? t + DAY : new Date(y, mo, 1).getTime() }; }
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : { after: t, before: t + DAY };
}

/** A span of dates said in the box ("last week", "in October 2025"), and the rest. @param {string} text @param {number} now */
function datesIn(text, now) {
  const re = /(?:^|\s)(today|yesterday|this week|last week|this month|last month|this year|last year|in (?:january|february|march|april|may|june|july|august|september|october|november|december)(?: \d{4})?)(?=\s|$)/i;
  const m = re.exec(text);
  if (!m) return null;
  const span = dateWord(m[1].replace(/^in /i, ''), now);
  return span ? { ...span, rest: `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`.trim() } : null;
}

/** The words and phrases as an FTS5 query; the last word as a prefix, as you type. */
export function ftsQuery(/** @type {{ words: string[], phrases: string[] }} */ q, prefix = true) {
  const quote = (/** @type {string} */ s) => `"${s.replace(/"/g, '""')}"`;
  const parts = [...q.phrases.map(quote), ...q.words.map((w, n) => (prefix && n === q.words.length - 1 ? `${quote(w)}*` : quote(w)))];
  return parts.join(' ');
}

/** A transcript as kept (start|speaker|text a line, core/media-text.js): its lines with their times, and its words. @param {string | null} t */
function spokenIn(t) {
  const lines = (t ?? '').split('\n').filter(Boolean).map((l) => {
    const m = /^([\d.]+)\|[^|]*\|(.*)$/.exec(l);
    return m ? { at: Math.floor(Number(m[1])), text: m[2] } : { at: null, text: l };
  });
  return { lines, text: lines.map((l) => l.text).join(' ') };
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
 * One of Search's other groups alone (in:notes, in:tasks, in:journal; is:highlight and the
 * other kinds of note): what the words match there, or, for notes with no words, your
 * latest of that kind.
 * @param {any} db @param {ReturnType<typeof parseQuery>} q @param {string} fts
 */
function groupOnly(db, q, fts) {
  const terms = [...q.phrases, ...q.words];
  const kind = q.moment ? ' AND m.Kind = ?' : '';
  const k = q.moment ? [q.moment] : [];
  const notes = q.group !== 'notes' ? [] : fts
    ? db.selectObjects(`SELECT m.ID AS id, m.Key AS key, m.Kind AS kind, m.Quote AS quote, m.Note AS note, m.ItemID AS itemId, m.AtSeconds AS atSeconds,
        i.Key AS itemKey, i.Title AS itemTitle, lower(i.Section) AS section FROM HighlightSearch s JOIN Highlights m ON m.ID = s.rowid LEFT JOIN Items i ON i.ID = m.ItemID
      WHERE HighlightSearch MATCH ? AND m.TrashedAt IS NULL AND (i.ID IS NULL OR NOT i.InTrash)${kind} ORDER BY m.CreatedAt DESC LIMIT 50`, [fts, ...k])
    : db.selectObjects(`SELECT m.ID AS id, m.Key AS key, m.Kind AS kind, m.Quote AS quote, m.Note AS note, m.ItemID AS itemId, m.AtSeconds AS atSeconds,
        i.Key AS itemKey, i.Title AS itemTitle, lower(i.Section) AS section FROM Highlights m LEFT JOIN Items i ON i.ID = m.ItemID
      WHERE m.TrashedAt IS NULL AND (i.ID IS NULL OR NOT i.InTrash)${kind} ORDER BY m.CreatedAt DESC LIMIT 50`, k);
  const tasks = q.group === 'tasks' && fts ? db.selectObjects(`SELECT t.ID AS id, t.Key AS key, t.Title AS title, t.Status AS status, t.DueAt AS dueAt FROM TaskSearch s JOIN Tasks t ON t.ID = s.rowid
    WHERE TaskSearch MATCH ? AND t.TrashedAt IS NULL ORDER BY t.Status IN ('Done', 'Dropped'), coalesce(t.DueAt, 9e15) LIMIT 50`, [fts]) : [];
  const journal = q.group === 'journal' && fts ? db.selectObjects(`SELECT j.ID AS id, j.Key AS key, j.Title AS title, j.EntryDate AS date, j.Status AS status, j.Body AS body FROM JournalSearch s
    JOIN JournalEntries j ON j.ID = s.rowid WHERE JournalSearch MATCH ? AND j.TrashedAt IS NULL ORDER BY j.EntryDate DESC LIMIT 50`, [fts])
    .map((/** @type {any} */ r) => ({ id: r.id, key: r.key, title: r.title, date: r.date, status: r.status, context: contextLine(r.body, terms) })) : [];
  return { notes, tasks, journal };
}

/**
 * Everything in your library matching what was typed.
 * @param {any} db
 * @param {string} text
 * @param {{ limit?: number, section?: string | null }} [options] section: a filter chip
 */
export function searchLibrary(db, text, { limit = 50, section = null } = {}) {
  const q = parseQuery(text, Date.now(), true);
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
  const hasQuery = fts || q.source || q.tag || q.before != null || q.after != null || q.unread || q.saved || q.moment || q.group === 'notes';
  if (!hasQuery) return { query: q, counts: {}, items: [], notes: [], tasks: [], journal: [], things: [] };
  // in:notes, in:tasks, in:journal or is:highlight: that group alone.
  if (q.group) return { query: q, counts: {}, items: [], things: [], didYouMean: null, ...groupOnly(db, q, fts) };
  const base = `FROM Items i WHERE ${where.join(' AND ')}`;
  const counts = Object.fromEntries(db.selectArrays(`SELECT i.Section, count(*) ${base} GROUP BY 1`, bind));
  const only = section ?? q.section;
  const items = db.selectObjects(`SELECT i.ID AS id, i.Key AS key, i.Section AS section, i.Kind AS kind, i.Title AS title, i.Author AS author, i.PublishedAt AS publishedAt,
      i.ReadAt AS readAt, i.FavoritedAt AS favoritedAt, (SELECT s.Name FROM Sources s WHERE s.ID = i.SourceID) AS sourceName,
      b.Summary AS summary, coalesce(b.FullContent, b.Content) AS content, b.Transcript AS transcript
    ${base.replace('FROM Items i', 'FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID')}${only ? ' AND i.Section = ?' : ''}
    ORDER BY i.PublishedAt DESC LIMIT ?`, [...bind, ...(only ? [only] : []), limit])
    .map((/** @type {any} */ r) => {
      const terms = [...q.phrases, ...q.words];
      const spoken = spokenIn(r.transcript);
      const body = plain(r.summary) || plain(r.content) || spoken.text;
      const inBody = terms.length ? [plain(r.summary), plain(r.content)].find((t) => terms.some((w) => fold(t).includes(fold(w)))) : null;
      const hit = !inBody && terms.length ? spoken.lines.find((l) => terms.some((w) => fold(l.text).includes(fold(w)))) : null;
      return { id: r.id, key: r.key, section: r.section, kind: r.kind, title: r.title, author: r.author, publishedAt: r.publishedAt, readAt: r.readAt,
        favoritedAt: r.favoritedAt, sourceName: r.sourceName, context: contextLine(hit?.text ?? inBody ?? body, terms), at: hit ? hit.at : null };
    });
  // Your notes and tasks, by their own indexes.
  const notes = fts ? db.selectObjects(`SELECT m.ID AS id, m.Key AS key, m.Kind AS kind, m.Quote AS quote, m.Note AS note, m.ItemID AS itemId, m.AtSeconds AS atSeconds,
      i.Key AS itemKey, i.Title AS itemTitle, lower(i.Section) AS section FROM HighlightSearch s JOIN Highlights m ON m.ID = s.rowid LEFT JOIN Items i ON i.ID = m.ItemID
    WHERE HighlightSearch MATCH ? AND m.TrashedAt IS NULL ORDER BY m.CreatedAt DESC LIMIT 20`, [fts]) : [];
  const tasks = fts ? db.selectObjects(`SELECT t.ID AS id, t.Key AS key, t.Title AS title, t.Status AS status, t.DueAt AS dueAt FROM TaskSearch s JOIN Tasks t ON t.ID = s.rowid
    WHERE TaskSearch MATCH ? AND t.TrashedAt IS NULL ORDER BY t.Status IN ('Done', 'Dropped'), coalesce(t.DueAt, 9e15) LIMIT 20`, [fts]) : [];
  const journal = fts ? db.selectObjects(`SELECT j.ID AS id, j.Key AS key, j.Title AS title, j.EntryDate AS date, j.Status AS status, j.Body AS body FROM JournalSearch s
    JOIN JournalEntries j ON j.ID = s.rowid WHERE JournalSearch MATCH ? AND j.TrashedAt IS NULL ORDER BY j.EntryDate DESC LIMIT 20`, [fts])
    .map((/** @type {any} */ r) => ({ id: r.id, key: r.key, title: r.title, date: r.date, status: r.status, context: contextLine(r.body, [...q.phrases, ...q.words]) })) : [];
  // Your things whose names match, as chips.
  const name = [...q.phrases, ...q.words].join(' ').trim();
  const like = `%${name.replace(/[%_\\]/g, '\\$&')}%`;
  const things = name ? [
    ...db.selectObjects("SELECT 'Source' AS kind, ID AS id, Key AS key, Name AS name, Section AS section FROM Sources WHERE TrashedAt IS NULL AND Name LIKE ? ESCAPE '\\' LIMIT 8", [like]),
    ...db.selectObjects("SELECT 'Category' AS kind, ID AS id, Key AS key, Name AS name, NULL AS section FROM Categories WHERE TrashedAt IS NULL AND Name LIKE ? ESCAPE '\\' LIMIT 8", [like]),
    ...db.selectObjects("SELECT 'Tag' AS kind, ID AS id, Key AS key, Name AS name, NULL AS section FROM Tags WHERE TrashedAt IS NULL AND Name LIKE ? ESCAPE '\\' LIMIT 8", [like]),
    ...db.selectObjects("SELECT 'View' AS kind, ID AS id, Key AS key, Name AS name, TableName AS section FROM SavedViews WHERE TrashedAt IS NULL AND Name LIKE ? ESCAPE '\\' LIMIT 8", [like]),
  ] : [];
  // Nothing at all for words typed: the nearest words the library holds (2.3.3).
  const didYouMean = !items.length && !notes.length && !tasks.length && q.words.length ? nearestWords(db, q.words) : null;
  return { query: q, counts, items, notes, tasks, journal, things, didYouMean };
}

/** Edits from one word to another (insert, delete, change, swap two neighbors). @param {string} a @param {string} b */
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/**
 * The words typed, each swapped for the closest word in the library when it isn't there
 * (one edit for short words, two for longer), the most used winning a tie; null when
 * nothing would change. Read from ItemSearchVocab, starting with the same letter.
 * @param {any} db @param {string[]} words
 */
export function nearestWords(db, words) {
  let changed = false;
  const out = words.map((w) => {
    const word = fold(w);
    if (word.length < 3 || db.selectValue('SELECT 1 FROM ItemSearchVocab WHERE term = ?', [word])) return w;
    const most = word.length > 5 ? 2 : 1;
    let best = null;
    let bestScore = Infinity;
    for (const [term, docs] of db.selectArrays('SELECT term, doc FROM ItemSearchVocab WHERE term >= ? AND term < ? AND length(term) BETWEEN ? AND ?',
      [word[0], String.fromCharCode(word.charCodeAt(0) + 1), word.length - most, word.length + most])) {
      const d = distance(word, term);
      if (d > most) continue;
      const score = d * 1e6 - docs;
      if (score < bestScore) { bestScore = score; best = term; }
    }
    if (best) { changed = true; return best; }
    return w;
  });
  return changed ? out.join(' ') : null;
}
