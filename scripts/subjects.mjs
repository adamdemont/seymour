// Writes core/subjects.json from commons' Subjects standard list (CIP 2020, National Center for
// Education Statistics, public domain; docs/commons.md): each program's six-digit code and name,
// with the two-digit family it sits in. Schools and Courses (app/records/schools.jsx, courses.jsx)
// load it only when a form that picks a subject opens; a subject's row is made in the library
// (key subject:<code>) the first time it's picked. Run it after commons' list changes:
//
//   node scripts/subjects.mjs [path to a commons checkout]   (default ../commons)

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { cleanSubjects } from './no-religion-lists.mjs';

const root = path.resolve(process.argv[2] ?? '../commons');
const sql = readFileSync(path.join(root, 'schemas/learning-and-career/education.seed.sql'), 'utf8');
const source = sql.match(/^-- Standard list: [^(]+\(CIP\) (\d{4})/m)?.[1];
/** @type {Map<string, string>} */ const families = new Map();
/** @type {[string, string, string][]} */ const rows = [];
for (const line of sql.split('\n')) {
  const m = line.match(/^INSERT INTO Subjects \(ID, ParentID, Code, Name\) VALUES \(\d+, (?:\d+|NULL), '([^']+)', '((?:[^']|'')*)'\);$/);
  if (!m) continue;
  const [code, name] = [m[1], m[2].replace(/''/g, "'").replace(/\.$/, '')];
  if (/^\d{2}$/.test(code)) families.set(code, name.toLowerCase().replace(/(^|[\s/-])(\w)/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(And|Of|The|In|For|Or|To)\b/g, (w) => w.toLowerCase()));
  else if (/^\d{2}\.\d{4}$/.test(code)) rows.push([code, name, code.slice(0, 2)]);
}
if (rows.length < 1500) throw new Error(`Only ${rows.length} subjects: is that the commons education seed?`);
writeFileSync('core/subjects.json', JSON.stringify(cleanSubjects({ source: `CIP ${source ?? ''}`.trim(), families: Object.fromEntries(families), subjects: rows })));
console.log(`core/subjects.json: ${rows.length} subjects in ${families.size} families (CIP ${source})`);
