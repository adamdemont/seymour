// node tools/show.mjs Table [Table...]   a planned table (or commons' version when it isn't planned yet)
// node tools/show.mjs --find word        tables and columns with that word, planned and in commons
// node tools/show.mjs --features F05     the approved features of a module
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadPlan, HERE } from './plan.mjs';
const COMMONS = process.env.COMMONS || path.resolve(HERE, '../../../commons');
const { loadCatalog } = await import(pathToFileURL(path.join(COMMONS, 'lib/schema/catalog.js')));
const { tables } = loadPlan({ lenient: true }); const commons = loadCatalog().tables;
const args = process.argv.slice(2);
const line = (c) => `  ${c.name} ${c.references ? `-> ${c.references}` : c.type}${c.required ? '!' : ''}${c.default !== undefined ? ` =${c.default}` : ''}${c.options ? ` [${c.options.join(', ')}]` : ''}${c.note ? ` | ${c.note.slice(0, 160)}` : ''}`;
if (args[0] === '--find') {
  const re = new RegExp(args.slice(1).join('|'), 'i');
  for (const [n, t] of [...tables].map(([a, b]) => [a, b, 'planned']).concat([...commons].filter(([k, v]) => v.spec && !tables.has(k)).map(([k, v]) => [k, v.spec, 'commons'])).map(([a, b, c]) => [`${a} (${c}${b.file ? `, ${b.file}` : ''})`, b])) {
    const cols = t.columns.filter((c) => re.test(c.name)).map((c) => c.name);
    if (re.test(n) || re.test(t.description || '') || cols.length) console.log(`${n}: ${(t.description || '').slice(0, 110)}${cols.length ? ` {${cols.join(', ')}}` : ''}`);
  }
} else if (args[0] === '--features') {
  const p = JSON.parse(readFileSync(path.join(HERE, 'plan.json'), 'utf8'));
  for (const f of p.features) if (args.slice(1).some((a) => f.id.startsWith(a))) console.log(`${f.id} | ${f.name} | ${f.notes} | ${f.tier}${f.call === 'Later' ? ' (later)' : ''} | with: ${f.also || '-'} | ${f.runs}`);
} else for (const a of args) {
  const t = tables.get(a); const c = commons.get(a)?.spec;
  if (!t && !c) { console.log(`${a}: not found`); continue; }
  const x = t || c;
  console.log(`${a} (${t ? `planned in ${t.file}, home ${t.meta.home}` : 'commons, not planned yet'}) ${x.description || ''}\n${x.columns.map(line).join('\n')}${x.checks.length ? `\n  checks: ${x.checks.join('; ')}` : ''}`);
}
