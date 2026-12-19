// Writes core/topic-words.json from commons' standard topic lists (IPTC Media Topics and the
// IAB Content Taxonomy; docs/commons.md): for each topic's name, the words of the topics
// under it. Category suggestions (core/category-suggest.js) lend a category those words when
// its name matches a topic's, so "Movies" knows "animation" and "cartoon" before you've filed
// anything there. Run it after commons' topic lists change:
//
//   node scripts/topic-words.mjs [path to a commons checkout]   (default ../commons)

import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { wordsOf } from '../core/category-suggest.js';
import { cleanTopicWords } from './no-religion-lists.mjs';

const root = path.resolve(process.argv[2] ?? '../commons');
const { loadCatalog, memoryDb, tableSql } = await import(pathToFileURL(path.join(root, 'lib/schema/catalog.js')).href);
const { categoryTree, SHORTHANDS } = await import(pathToFileURL(path.join(root, 'lib/schema/categories.js')).href);

/** How many words one name keeps: the ones most of its topics share first. */
const KEEP = 40;
const norm = (/** @type {string} */ s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();

const topics = loadCatalog().tables.get('Topics');
const db = memoryDb();
db.exec(tableSql(topics.spec));
for (const line of topics.seed) db.exec(line);
/** @type {{ ID: number, ParentID: number | null, Name: string }[]} */
const rows = db.prepare('SELECT ID, ParentID, Name FROM Topics WHERE IsRetired = 0 ORDER BY ID').all();
db.close();
const children = new Map();
for (const r of rows) if (r.ParentID) (children.get(r.ParentID) ?? children.set(r.ParentID, []).get(r.ParentID)).push(r);
/** @param {{ ID: number }} r @returns {{ ID: number, Name: string }[]} */
const under = (r) => (children.get(r.ID) ?? []).flatMap((c) => [c, ...under(c)]);

/** @type {Map<string, Map<string, number>>} name → word → how many of its topics use it */
const by = new Map();
/** @param {string} name @param {string[]} names */
const add = (name, names) => {
  const key = norm(name);
  if (!key) return;
  const m = by.get(key) ?? new Map();
  for (const n of names) for (const w of new Set(wordsOf(n))) m.set(w, (m.get(w) ?? 0) + 1);
  by.set(key, m);
};
for (const r of rows) add(r.Name, [r.Name, ...under(r).map((x) => x.Name)]);
// commons' designed categories and subcategories (Career → Job Search...) cover their topics too.
for (const tree of categoryTree(Object.keys(SHORTHANDS))) {
  const all = tree.subs.flatMap((s) => [s.name, ...s.topics.map((x) => x.name)]);
  add(tree.name, [tree.name, ...all]);
  for (const s of tree.subs) add(s.name, [s.name, ...s.topics.map((x) => x.name)]);
}

/** @type {Record<string, string[]>} */
const words = {};
for (const [name, m] of [...by].sort(([a], [b]) => a.localeCompare(b))) {
  const own = new Set(wordsOf(name));
  const list = [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, KEEP).map(([w]) => w).filter((w) => !own.has(w));
  // A name whose topics add nothing beyond its own words is left out: the category's name already lends those.
  if (list.length) words[name] = list;
}
const out = {
  about: 'Words for category suggestions, from commons\' standard topic lists (scripts/topic-words.mjs). Media Topics © IPTC (CC BY 4.0); IAB Tech Lab Content Taxonomy (CC BY 3.0).',
  words,
};
const file = path.join(path.dirname(new URL(import.meta.url).pathname), '../core/topic-words.json');
writeFileSync(file, `${JSON.stringify(cleanTopicWords(out))}\n`);
console.log(`core/topic-words.json: ${Object.keys(words).length} names`);
