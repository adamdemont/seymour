// Writes core/industries.json from commons' Industries standard list (NAICS 2022, U.S. Census
// Bureau, public domain; docs/commons.md): every industry's code and name. Jobs (app/records/
// jobs.jsx) loads it only when an organization is added or changed, to find an industry by
// name; an industry's row is made in the library (key industry:<code>) the first time an
// organization uses it. Run it after commons' list changes:
//
//   node scripts/industries.mjs [path to a commons checkout]   (default ../commons)

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { cleanIndustries } from './no-religion-lists.mjs';

const root = path.resolve(process.argv[2] ?? '../commons');
const sql = readFileSync(path.join(root, 'schemas/people-and-organizations/business.seed.sql'), 'utf8');
const source = sql.match(/^-- Standard list: [^.]+\(NAICS\) (\d{4})/m)?.[1];
/** @type {[string, string][]} */ const rows = [];
for (const line of sql.split('\n')) {
  const m = line.match(/^INSERT INTO Industries \(ID, ParentID, Code, Name\) VALUES \(\d+, (?:\d+|NULL), '([^']+)', '((?:[^']|'')*)'\);$/);
  if (m) rows.push([m[1], m[2].replace(/''/g, "'")]);
}
if (rows.length < 1000) throw new Error(`Only ${rows.length} industries: is that the commons business seed?`);
writeFileSync('core/industries.json', JSON.stringify(cleanIndustries({ source: `NAICS ${source ?? ''}`.trim(), industries: rows })));
console.log(`core/industries.json: ${rows.length} industries (NAICS ${source})`);
