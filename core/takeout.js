// Take it all out (R15 step 5; prototype round 7): the pieces of the one zip that holds
// everything, in files other apps read, so nothing in it needs Seymour. Pure: the app
// gathers the rows (app/takeout.js) and writes the zip (core/zip-write.js).

/** A file name from a title: what file systems refuse is taken out, and it's kept short. @param {string} title @param {string} [fallback] */
export function safeName(title, fallback = 'untitled') {
  const s = String(title ?? '').replace(/[\u0000-\u001f<>:"/\\|?*]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+|\.+$/g, '').slice(0, 80).trim();
  return s || fallback;
}

/** Names made unique within a folder: a second "Notes.md" becomes "Notes (2).md". */
export function uniqueNames() {
  const used = new Set();
  return (/** @type {string} */ path) => {
    const m = /^(.*?)(\.[^./]+)?$/.exec(path) ?? ['', path, ''];
    let name = path;
    for (let n = 2; used.has(name.toLowerCase()); n += 1) name = `${m[1]} (${n})${m[2] ?? ''}`;
    used.add(name.toLowerCase());
    return name;
  };
}

const yamlValue = (/** @type {string} */ v) => (/^[\w .,'’()-]*$/.test(v) && !/^[\s-]|:\s|\s$/.test(v) ? v : JSON.stringify(v));

/**
 * One journal entry as its own Markdown file, journal/<year>/<day> <title>.md, its facts in
 * front matter at the top (as Obsidian and most Markdown apps read them, and as Seymour
 * reads them back): the day, title, tags, Draft when it is one, and what it links to.
 * @param {{ date: string, title?: string | null, status: string, body: string, tags?: string[], links?: { name: string | null, url: string }[] }} e
 */
export function journalFile(e) {
  const head = ['---', `date: ${e.date}`];
  if (e.title?.trim()) head.push(`title: ${yamlValue(e.title.trim())}`);
  if (e.tags?.length) head.push(`tags: [${e.tags.map(yamlValue).join(', ')}]`);
  if (e.status === 'Draft') head.push('status: Draft');
  head.push('---', '');
  const links = e.links?.length ? ['', 'Linked to:', ...e.links.map((l) => `- [${(l.name ?? l.url).replace(/[[\]]/g, '')}](${l.url})`)] : [];
  return {
    name: `journal/${e.date.slice(0, 4)}/${safeName(`${e.date}${e.title?.trim() ? ` ${e.title.trim()}` : ''}`)}.md`,
    text: `${[...head, e.body.trim(), ...links].join('\n').trimEnd()}\n`,
  };
}

const csvCell = (/** @type {unknown} */ v) => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const iso = (/** @type {number | null | undefined} */ ms) => (ms ? new Date(ms).toISOString() : '');

/**
 * What you read, played and watched, and when, as CSV: a row each, newest first.
 * @param {{ title: string, section: string, kind?: string | null, source?: string | null, url?: string | null, readAt: number, progress?: number | null, favoritedAt?: number | null }[]} rows
 * @param {(section: string) => string} sectionName
 */
export function historyCsv(rows, sectionName) {
  const head = ['When', 'Section', 'Kind', 'Title', 'From', 'Link', 'Favorite'];
  const lines = rows.map((r) => [iso(r.readAt), sectionName(r.section), r.kind ?? '', r.title, r.source ?? '', r.url ?? '', r.favoritedAt ? 'yes' : ''].map(csvCell).join(','));
  return `${[head.join(','), ...lines].join('\r\n')}\r\n`;
}

const esc = (/** @type {string} */ s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The README that opens first: what each file is, how many things it holds, and which apps
 * open it. A plain page with its own styles and no scripts, readable in any browser.
 * @param {{ title: string, lead: string, made: string, columns: [string, string, string], parts: { file: string, what: string, n?: string, opens: string }[], foot: string[], lang?: string }} r
 */
export function readmeHtml(r) {
  const rows = r.parts.map((p) => `<tr><td><code>${esc(p.file)}</code></td><td>${esc(p.what)}${p.n ? ` <span class="n">${esc(p.n)}</span>` : ''}</td><td>${esc(p.opens)}</td></tr>`).join('\n');
  return `<!doctype html>
<html lang="${esc(r.lang ?? 'en')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(r.title)}</title>
<style>
body { font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; color: #1d1d1f; background: #fff; max-width: 52rem; margin: 2rem auto; padding: 0 1rem; }
h1 { font-size: 1.6rem; margin: 0 0 .25rem; }
p { margin: .5rem 0; }
.made { color: #5f6368; }
table { border-collapse: collapse; width: 100%; margin: 1.25rem 0; }
th, td { text-align: left; vertical-align: top; padding: .5rem .6rem; border-bottom: 1px solid #ddd; }
th { font-size: .85rem; color: #5f6368; font-weight: 600; }
code { font: .9rem ui-monospace, SFMono-Regular, Menlo, monospace; white-space: nowrap; }
.n { color: #5f6368; white-space: nowrap; }
@media (prefers-color-scheme: dark) { body { background: #151515; color: #eee; } th, .made, .n { color: #aaa; } th, td { border-color: #333; } }
</style>
</head>
<body>
<h1>${esc(r.title)}</h1>
<p class="made">${esc(r.made)}</p>
<p>${esc(r.lead)}</p>
<table>
<thead><tr><th>${esc(r.columns[0])}</th><th>${esc(r.columns[1])}</th><th>${esc(r.columns[2])}</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>
${r.foot.map((f) => `<p>${esc(f)}</p>`).join('\n')}
</body>
</html>
`;
}
