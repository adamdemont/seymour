// Favorites out of Seymour (R9; modules/saved.md 3.4.2, 3.6): all of them, a section's or
// a tag's, as a browser bookmarks file, Markdown, CSV or JSON. Each format opens in the
// app it's for: a bookmarks file in any browser's Import bookmarks, Markdown in a notes app,
// CSV in a spreadsheet, JSON back into Seymour or anything else.

/**
 * @typedef {{ title: string, url?: string | null, section: string, sourceName?: string | null, favoritedAt: number, doneAt?: number | null,
 *   tags?: string | null, why?: string | null }} Favorite
 */

const SECTION_NAMES = /** @type {Record<string, string>} */ ({ articles: 'Articles', events: 'Events', forums: 'Forums', social: 'Social', podcasts: 'Podcasts', videos: 'Videos' });
const tagList = (/** @type {Favorite} */ f) => (f.tags ? f.tags.split(', ').filter(Boolean) : []);
const esc = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const day = (/** @type {number} */ ms) => new Date(ms).toISOString().slice(0, 10);

/**
 * The Netscape bookmarks file every browser imports: a folder per section, each link with
 * the date it was favorited and its tags.
 * @param {Favorite[]} rows @param {string} title
 */
export function bookmarksHtml(rows, title) {
  const bySection = groupBySection(rows);
  const out = ['<!DOCTYPE NETSCAPE-Bookmark-file-1>', '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">', `<TITLE>${esc(title)}</TITLE>`, `<H1>${esc(title)}</H1>`, '<DL><p>'];
  for (const [section, list] of bySection) {
    out.push(`  <DT><H3>${esc(SECTION_NAMES[section] ?? section)}</H3>`, '  <DL><p>');
    for (const f of list) {
      if (!f.url) continue;
      const tags = tagList(f);
      out.push(`    <DT><A HREF="${esc(f.url)}" ADD_DATE="${Math.floor(f.favoritedAt / 1000)}"${tags.length ? ` TAGS="${esc(tags.join(','))}"` : ''}>${esc(f.title)}</A>`);
      if (f.why) out.push(`    <DD>${esc(f.why)}`);
    }
    out.push('  </DL><p>');
  }
  out.push('</DL><p>');
  return `${out.join('\n')}\n`;
}

/** Markdown: a heading per section, a link a line, tags and why after it. @param {Favorite[]} rows @param {string} title */
export function favoritesMarkdown(rows, title) {
  const out = [`# ${title}`, ''];
  for (const [section, list] of groupBySection(rows)) {
    out.push(`## ${SECTION_NAMES[section] ?? section}`, '');
    for (const f of list) {
      const name = f.title.replace(/([[\]])/g, '\\$1');
      const tags = tagList(f).map((g) => `#${g.replace(/\s+/g, '-')}`).join(' ');
      const bits = [f.sourceName, `favorited ${day(f.favoritedAt)}`, f.doneAt ? `done ${day(f.doneAt)}` : '', tags].filter(Boolean).join(' · ');
      out.push(`- ${f.url ? `[${name}](${f.url})` : name} — ${bits}`);
      if (f.why) out.push(`  > ${f.why}`);
    }
    out.push('');
  }
  return out.join('\n');
}

const CSV_HEAD = ['Title', 'URL', 'Section', 'Source', 'Favorited', 'Done', 'Tags', 'Why I saved it'];
const cell = (/** @type {unknown} */ v) => {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** CSV with a header row, dates as YYYY-MM-DD. @param {Favorite[]} rows */
export function favoritesCsv(rows) {
  const lines = [CSV_HEAD.join(',')];
  for (const f of rows) {
    lines.push([f.title, f.url ?? '', SECTION_NAMES[f.section] ?? f.section, f.sourceName ?? '', day(f.favoritedAt), f.doneAt ? day(f.doneAt) : '', tagList(f).join('; '), f.why ?? ''].map(cell).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

/** JSON Seymour reads back (format "seymour-favorites"). @param {Favorite[]} rows */
export function favoritesJson(rows) {
  return `${JSON.stringify({ format: 'seymour-favorites', version: 1, favorites: rows.map((f) => ({
    title: f.title, url: f.url ?? null, section: f.section, source: f.sourceName ?? null, favoritedAt: new Date(f.favoritedAt).toISOString(),
    doneAt: f.doneAt ? new Date(f.doneAt).toISOString() : null, tags: tagList(f), why: f.why ?? null,
  })) }, null, 2)}\n`;
}

/** The export a format names: its text, file type and extension. @param {'html' | 'md' | 'csv' | 'json'} format @param {Favorite[]} rows @param {string} title */
export function exportFavorites(format, rows, title) {
  if (format === 'html') return { text: bookmarksHtml(rows, title), type: 'text/html', ext: 'html' };
  if (format === 'md') return { text: favoritesMarkdown(rows, title), type: 'text/markdown', ext: 'md' };
  if (format === 'csv') return { text: favoritesCsv(rows), type: 'text/csv', ext: 'csv' };
  return { text: favoritesJson(rows), type: 'application/json', ext: 'json' };
}

/** @param {Favorite[]} rows */
function groupBySection(rows) {
  /** @type {Map<string, Favorite[]>} */ const m = new Map();
  for (const f of rows) {
    const list = m.get(f.section) ?? [];
    list.push(f);
    m.set(f.section, list);
  }
  return m;
}

/**
 * @typedef {{ kind: string, quote?: string | null, note?: string | null, atSeconds?: number | null, createdAt: number, itemTitle?: string | null,
 *   url?: string | null, section?: string | null, sourceName?: string | null, link: string }} Moment
 * link: the moment in Seymour, as an absolute address.
 */

const clockOf = (/** @type {number} */ s) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(Math.floor(s % 60)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};

/**
 * Notes as Markdown (3.5.2): a heading per thing they're on, with links back to it and to
 * Seymour; each quote as a quote, each note under it, its kind and date.
 * @param {Moment[]} rows
 */
export function notesMarkdown(rows) {
  const out = ['# Notes from Seymour', ''];
  /** @type {Map<string, Moment[]>} */ const on = new Map();
  for (const m of rows) {
    const k = `${m.itemTitle ?? m.sourceName ?? ''}\u0000${m.url ?? ''}`;
    on.set(k, [...(on.get(k) ?? []), m]);
  }
  for (const list of on.values()) {
    const first = list[0];
    out.push(`## ${first.itemTitle ?? first.sourceName ?? 'Notes'}`);
    const about = [first.section ? (SECTION_NAMES[first.section] ?? first.section) : '', first.itemTitle ? first.sourceName : '', first.url ? `[Original](${first.url})` : '',
      `[In Seymour](${first.link.replace(/#.*$/, '').replace(/\?t=\d+$/, '')})`].filter(Boolean).join(' · ');
    out.push(about, '');
    for (const m of list) {
      if (m.quote) out.push(...m.quote.split('\n').map((l) => `> ${l}`));
      if (m.note) out.push(m.note);
      const at = m.atSeconds != null ? ` at [${clockOf(m.atSeconds)}](${m.link})` : '';
      out.push(`— ${m.kind}${at}, ${day(m.createdAt)}`, '');
    }
  }
  return out.join('\n');
}
