// Brings a list you gathered yourself (a scraper you run, a download) into Seymour, checked row
// by row, so forms can use it (Adam, December 19: "I can run scripts locally to scrape data into a
// format we want to use"). The format each list takes is below and in docs/data-refresh.md: a
// CSV with a header row, or a JSON array of objects with the same names. Rows that don't pass are
// listed and left out; nothing is guessed or filled in. The list's file is replaced whole, sorted,
// so running it again with the same input changes nothing.
//
//   node scripts/import-list.mjs stateLinks path/to/state-links.csv
//
// Then run the tests (npm test) and commit the list's file.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATES } from '../app/spec/form-rules.js';

const root = fileURLToPath(new URL('../', import.meta.url));

/** Kinds of state page forms link to: each a page of the state's own government (or its official directory). */
export const STATE_LINK_KINDS = ['jobBank', 'unemployment', 'dmv', 'medicaid', 'snap', 'tax', 'courts', 'consumerProtection', 'businessSearch', 'elections', 'unclaimedProperty', 'licensing', 'housing', 'emergency', 'parks', 'health', 'education', 'veterans', 'childSupport', 'utilities'];

/**
 * The lists you can bring in: each column's name, whether it's required, and how it's checked.
 * @type {Record<string, { file: string, about: string, columns: { name: string, required?: boolean, test: (v: string) => boolean, hint: string }[], key: (r: Record<string, string>) => string }>}
 */
export const LOCAL_LISTS = {
  stateLinks: {
    file: 'core/lists/stateLinks.json',
    about: 'Official state pages by kind (a state\'s job bank, unemployment, DMV…), shown in forms that name that state.',
    columns: [
      { name: 'State', required: true, test: (v) => STATES.has(v), hint: 'two-letter code: OH' },
      { name: 'Kind', required: true, test: (v) => STATE_LINK_KINDS.includes(v), hint: STATE_LINK_KINDS.join(', ') },
      { name: 'Name', required: true, test: (v) => v.length > 2 && v.length <= 120, hint: 'what the page is called: OhioMeansJobs' },
      { name: 'URL', required: true, test: (v) => /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(v), hint: 'https only' },
      { name: 'Source', required: true, test: (v) => /^https:\/\//.test(v), hint: 'the page you found it on' },
      { name: 'CheckedOn', required: true, test: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v), hint: 'YYYY-MM-DD, when you checked it answers' },
    ],
    key: (r) => `${r.State}.${r.Kind}`,
  },
};

/** CSV text to rows of named values (quotes and commas inside quotes kept). @param {string} text */
export function parseCsv(text) {
  /** @type {string[][]} */ const rows = [];
  let row = /** @type {string[]} */ ([]), cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x !== '')) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x !== '')) rows.push(row);
  const [head = [], ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

/**
 * The rows of a list that pass, and what's wrong with the rest.
 * @param {string} id @param {Record<string, string>[]} input
 */
export function checkRows(id, input) {
  const list = LOCAL_LISTS[id];
  if (!list) throw new Error(`No list called ${id}. Lists: ${Object.keys(LOCAL_LISTS).join(', ')}`);
  /** @type {Map<string, Record<string, string>>} */ const kept = new Map();
  /** @type {string[]} */ const bad = [];
  input.forEach((raw, i) => {
    const r = Object.fromEntries(list.columns.map((c) => [c.name, String(raw[c.name] ?? '').trim()]));
    const wrong = list.columns.filter((c) => (c.required || r[c.name]) && !c.test(r[c.name]));
    if (wrong.length) { bad.push(`row ${i + 2}: ${wrong.map((c) => `${c.name} (${c.hint})`).join(', ')}`); return; }
    const k = list.key(r);
    if (kept.has(k)) bad.push(`row ${i + 2}: a second ${k}; the first is kept`);
    else kept.set(k, r);
  });
  const rows = [...kept.values()].sort((a, b) => list.key(a).localeCompare(list.key(b)));
  return { rows, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [id, file] = process.argv.slice(2);
  if (!id || !file) { console.error('usage: node scripts/import-list.mjs <list> <file.csv | file.json>'); process.exit(1); }
  const text = readFileSync(path.resolve(file), 'utf8');
  const input = /\.json$/i.test(file) ? JSON.parse(text) : parseCsv(text);
  const { rows, bad } = checkRows(id, input);
  for (const b of bad) console.warn(`Left out ${b}`);
  writeFileSync(path.join(root, LOCAL_LISTS[id].file), `${JSON.stringify(rows.map((r) => LOCAL_LISTS[id].columns.map((c) => r[c.name])))}\n`);
  console.log(`${id}: ${rows.length} rows kept, ${bad.length} left out.`);
}
