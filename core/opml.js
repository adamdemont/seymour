// OPML (8.1.1): subscriptions in and out, categories as folders. Read with
// fast-xml-parser (no DOM, so it runs anywhere); written by hand.

import { XMLParser, XMLValidator } from 'fast-xml-parser';

/** @typedef {{ url: string, title: string, site: string | null, folder: string[], category?: string | null }} OpmlFeed */

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', isArray: (name) => name === 'outline', trimValues: true, htmlEntities: true, processEntities: true, parseTagValue: false, parseAttributeValue: false });

/** Every feed in an OPML file with the folders above it. */
export function readOpml(/** @type {string} */ text) {
  if (XMLValidator.validate(text) !== true) throw new Error('not an OPML file');
  const doc = parser.parse(text);
  const body = doc?.opml?.body;
  if (!body) throw new Error('not an OPML file');
  /** @type {OpmlFeed[]} */ const out = [];
  const seen = new Set();
  const walk = (/** @type {any[]} */ outlines, /** @type {string[]} */ folder) => {
    for (const o of outlines ?? []) {
      const url = (o['@xmlUrl'] ?? o['@xmlurl'] ?? o['@url'] ?? '').trim();
      const title = (o['@title'] ?? o['@text'] ?? '').trim();
      if (url && /^https?:/i.test(url)) {
        if (!seen.has(url)) { seen.add(url); out.push({ url, title, site: (o['@htmlUrl'] ?? o['@htmlurl'] ?? null) || null, folder, ...((o['@category'] ?? '').trim() ? { category: o['@category'].trim() } : {}) }); }
      } else if (o.outline) {
        walk(o.outline, title ? [...folder, title].slice(0, 2) : folder);
      }
    }
  };
  walk(body.outline, []);
  return out;
}

const esc = (/** @type {string | null | undefined} */ s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/**
 * An OPML file of the feeds given, grouped by category then subcategory.
 * @param {{ name: string, url: string, site?: string | null, type?: string, folder: string[] }[]} feeds
 */
export function writeOpml(feeds, title = 'Seymour subscriptions') {
  /** @type {Map<string, any>} */ const tree = new Map();
  const leaf = (/** @type {typeof feeds[number]} */ f) => `    <outline type="rss" text="${esc(f.name)}" title="${esc(f.name)}" xmlUrl="${esc(f.url)}"${f.site ? ` htmlUrl="${esc(f.site)}"` : ''}${f.type ? ` category="${esc(f.type)}"` : ''}/>`;
  const lines = [];
  for (const f of feeds) {
    if (!f.folder.length) { lines.push(leaf(f)); continue; }
    let node = tree;
    for (const name of f.folder) { if (!node.has(name)) node.set(name, { children: new Map(), feeds: [] }); const n = node.get(name); if (name === f.folder.at(-1)) n.feeds.push(f); node = n.children; }
  }
  /** @returns {string[]} */
  const folders = (/** @type {Map<string, any>} */ m, /** @type {string} */ indent) => {
    /** @type {string[]} */ const out = [];
    for (const [name, n] of m) {
      out.push(`${indent}<outline text="${esc(name)}" title="${esc(name)}">`);
      out.push(...folders(n.children, indent + '  '));
      out.push(...n.feeds.map((/** @type {any} */ f) => indent + leaf(f).trimStart().replace(/^/, '  ')));
      out.push(`${indent}</outline>`);
    }
    return out;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head>\n    <title>${esc(title)}</title>\n    <dateCreated>${new Date().toUTCString()}</dateCreated>\n  </head>\n  <body>\n${[...folders(tree, '    '), ...lines].join('\n')}\n  </body>\n</opml>\n`;
}
