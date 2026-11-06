// A paper's citation (6.1.1), as BibTeX for LaTeX and most reference managers, or RIS for
// Zotero, Mendeley, EndNote and the rest. Made on the device from what the feed said.

/**
 * @typedef {{ title: string, url: string | null, publishedAt: number | null, summary?: string | null, paper: import('./paper.js').Paper }} Citable
 */

const year = (/** @type {number | null} */ ms) => (ms ? String(new Date(ms).getUTCFullYear()) : '');
/** Plain words from HTML, for an abstract. */
const plain = (/** @type {string | null | undefined} */ html) => String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

/** A name's last part, for the key: "Ada Lovelace" and "Lovelace, Ada" are both Lovelace. */
function lastName(/** @type {string} */ name) {
  const n = name.trim();
  return n.includes(',') ? n.split(',')[0].trim() : (n.split(/\s+/).pop() ?? n);
}

/** BibTeX's key: the first author's last name, the year and the title's first long word, in plain letters. */
export function citeKey(/** @type {Citable} */ c) {
  const ascii = (/** @type {string} */ s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '');
  const who = c.paper.authors[0] ? ascii(lastName(c.paper.authors[0])).toLowerCase() : 'anon';
  const word = (c.title.match(/[\p{L}\p{N}]{4,}/u)?.[0] ?? '').toLowerCase();
  return `${who || 'anon'}${year(c.publishedAt)}${ascii(word)}` || 'paper';
}

/** LaTeX's special characters, as BibTeX writes them. @type {Record<string, string>} */
const LATEX = { '\\': '\\textbackslash{}', '&': '\\&', '%': '\\%', $: '\\$', '#': '\\#', _: '\\_', '{': '\\{', '}': '\\}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}' };

/** A BibTeX value: braces kept balanced, LaTeX's special characters escaped, in one pass. */
const bib = (/** @type {string} */ s) => s.replace(/[\\&%$#_{}~^]/g, (ch) => LATEX[ch]);

/** @param {Citable} c */
export function bibtex(c) {
  const p = c.paper;
  /** @type {[string, string | null][]} */ const fields = [
    ['title', c.title],
    ['author', p.authors.length ? p.authors.join(' and ') : null],
    [p.arxiv ? 'howpublished' : 'journal', p.arxiv ? null : p.journal],
    ['year', year(c.publishedAt) || null],
    ['volume', p.volume], ['number', p.issue], ['pages', p.pages ? p.pages.replace('–', '--') : null],
    ['doi', p.doi],
    ['eprint', p.arxiv], ['archivePrefix', p.arxiv ? 'arXiv' : null],
    ['url', c.url],
  ];
  const body = fields.filter(([, v]) => v).map(([k, v]) => `  ${k} = {${k === 'url' || k === 'doi' ? String(v) : bib(String(v))}}`).join(',\n');
  return `@${p.arxiv ? 'misc' : 'article'}{${citeKey(c)},\n${body}\n}\n`;
}

/** @param {Citable} c */
export function ris(c) {
  const p = c.paper;
  /** @type {string[]} */ const lines = [`TY  - ${p.arxiv || /rxiv$/i.test(p.journal ?? '') ? 'GEN' : 'JOUR'}`];
  const add = (/** @type {string} */ tag, /** @type {string | null | undefined} */ v) => { if (v) lines.push(`${tag}  - ${String(v).replace(/[\r\n]+/g, ' ')}`); };
  add('TI', c.title);
  for (const a of p.authors) add('AU', a);
  add('T2', p.journal);
  add('PY', year(c.publishedAt));
  if (c.publishedAt) add('DA', new Date(c.publishedAt).toISOString().slice(0, 10).replace(/-/g, '/'));
  add('VL', p.volume); add('IS', p.issue);
  const [sp, ep] = (p.pages ?? '').split('–');
  add('SP', sp); add('EP', ep);
  add('DO', p.doi);
  add('UR', c.url);
  if (p.arxiv) add('M1', `arXiv:${p.arxiv}`);
  add('AB', plain(c.summary).slice(0, 5000));
  lines.push('ER  - ');
  return `${lines.join('\r\n')}\r\n`;
}
