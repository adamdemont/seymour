// Takes a snapshot of commons' definitions of the tables the design's new modules keep (commons
// 1.27.0 has all but one), so scripts/spec-app.mjs builds them in commons' own shape: its column
// names, types, options and required columns ("Commons first", CLAUDE.md). CI can't read the
// private commons repository, so the snapshot is committed; rerun it after commons changes:
//
//   node scripts/commons-shapes.mjs [path to a commons checkout]   (default ../commons)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const commons = path.resolve(process.argv[2] ?? path.join(root, '../commons'));
const { loadCatalog } = await import(path.join(commons, 'lib/schema/catalog.js'));
const version = JSON.parse(fs.readFileSync(path.join(commons, 'package.json'), 'utf8')).version;
const cat = loadCatalog();
const all = cat.tables instanceof Map ? Object.fromEntries(cat.tables) : cat.tables;
/** @type {Record<string, any>} */ const out = {};
for (const [name, e] of Object.entries(all)) {
  const t = e.group?.tables?.find((/** @type {any} */ x) => x.name === name) ?? e.spec;
  if (!t?.columns) continue;
  out[name] = { group: e.group?.id ?? e.group ?? null, about: t.description ?? '',
    columns: t.columns.map((/** @type {any} */ c) => ({ name: c.name, type: c.type, ...(c.required ? { required: true } : {}), ...(c.references ? { ref: c.references } : {}), ...(c.options ? { options: c.options } : {}), ...(c.default != null ? { default: c.default } : {}), ...(c.note ? { note: c.note } : {}) })),
    ...(t.checks?.length ? { checks: t.checks } : {}), ...(t.unique?.length ? { unique: t.unique } : {}), ...(t.oneOf?.length ? { oneOf: t.oneOf } : {}) };
}
fs.writeFileSync(path.join(root, 'design/everything/commons/shapes.json'), `${JSON.stringify({ commons: version, tables: out })}\n`);
console.log(`commons ${version}: ${Object.keys(out).length} tables`);
