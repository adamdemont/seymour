// Takes religion out of the standard lists Seymour bundles (core/no-religion.js): run by
// scripts/industries.mjs, subjects.mjs and topic-words.mjs after they write their files, and
// once by hand on December 19, 2026. CIP family 38 keeps its philosophy programs and reads "Philosophy"; NAICS 813 keeps its other kinds of organization.
//
//   node scripts/no-religion-lists.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import { isReligious, religiousCode } from '../core/no-religion.js';

const read = (/** @type {string} */ f) => JSON.parse(readFileSync(f, 'utf8'));

// NAICS 813 is "Religious, Grantmaking, Civic, Professional, and Similar Organizations": it keeps its other kinds.
const unreligious = (/** @type {string} */ n) => n.replace(/^Religious, /, '');
export function cleanIndustries(/** @type {any} */ d) { return { ...d, industries: d.industries.filter((/** @type {string[]} */ [c]) => !religiousCode('naics', c)).map((/** @type {string[]} */ [c, n]) => [c, unreligious(n)]).filter((/** @type {string[]} */ [, n]) => !isReligious(n)) }; }
export function cleanSubjects(/** @type {any} */ d) {
  const families = Object.fromEntries(Object.entries(d.families).filter(([c]) => !religiousCode('cip', c)).map(([c, n]) => [c, c === '38' ? 'Philosophy' : n]));
  return { ...d, families, subjects: d.subjects.filter((/** @type {string[]} */ [c, n]) => !religiousCode('cip', c) && !isReligious(n)) };
}
export function cleanTopicWords(/** @type {any} */ d) {
  /** @type {Record<string, string[]>} */ const words = {};
  for (const [k, v] of Object.entries(d.words)) if (!isReligious(k)) words[k] = /** @type {string[]} */ (v).filter((w) => !isReligious(w) && !['bar', 'bat', 'belief', 'yom', 'qur', 'tor'].includes(w));
  return { ...d, words };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // Each file keeps its own ending (a trailing newline or not), so a rerun changes nothing.
  const clean = (/** @type {string} */ f, /** @type {(d: any) => any} */ fn) => { const was = readFileSync(f, 'utf8'); writeFileSync(f, JSON.stringify(fn(JSON.parse(was))) + (was.endsWith('\n') ? '\n' : '')); };
  clean('core/industries.json', cleanIndustries);
  clean('core/subjects.json', cleanSubjects);
  clean('core/topic-words.json', cleanTopicWords);
  console.log('Standard lists: religion taken out.');
}
