// Help search (December 3, 2026; app/HelpSearch.jsx): every heading of the help pages, with
// its page and the words under it, as app/public/help/topics.json, so the ? sheet can find
// the answer to "how do I..." without leaving the screen you're on. Written by this script
// and kept in step by its test (scripts/help-topics.test.js): run it after changing a help
// page. What's new is left out: it's a history, not answers.
// Usage: node scripts/help-topics.mjs

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIR = new URL('../app/public/help/', import.meta.url);
const SKIP = new Set(['whats-new']);

/** Text without tags, entities read. @param {string} html */
export const text = (html) => html.replace(/<[^>]+>/g, '').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/**
 * A help page's topics: the page itself (its title and description), then each h2 and h3
 * with an id, with up to 300 characters of what follows it.
 * @param {string} name @param {string} html
 * @returns {{ p: string, h: string, t: string, w: string }[]} page, heading id, title, words
 */
export function topicsOf(name, html) {
  const page = text(html.match(/<h1>([\s\S]*?)<\/h1>/)?.[1] ?? name);
  const about = html.match(/<meta name="description" content="([^"]*)">/)?.[1] ?? '';
  const out = [{ p: name, h: '', t: page, w: text(about) }];
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  const heads = [...main.matchAll(/<h([23]) id="([a-z0-9-]+)">([\s\S]*?)<\/h\1>/g)];
  heads.forEach((m, i) => {
    const end = heads[i + 1]?.index ?? main.length;
    const under = text(main.slice(/** @type {number} */ (m.index) + m[0].length, end)).slice(0, 300);
    out.push({ p: name, h: m[2], t: `${page}: ${text(m[3])}`, w: under });
  });
  return out;
}

export function allTopics() {
  const names = readdirSync(DIR).filter((f) => f.endsWith('.html')).map((f) => f.replace(/\.html$/, '')).filter((n) => !SKIP.has(n)).sort();
  return names.flatMap((n) => topicsOf(n === 'index' ? '' : n, readFileSync(new URL(`${n}.html`, DIR), 'utf8')));
}

export const topicsJson = () => `${JSON.stringify(allTopics())}\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL('topics.json', DIR), topicsJson());
  console.log(`app/public/help/topics.json: ${allTopics().length} topics`);
}
