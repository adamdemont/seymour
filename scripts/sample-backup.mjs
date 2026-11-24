// A big, realistic library as a Seymour backup file, to restore in the app for looking for
// glitches by hand or in a test (Settings, Import and export, Restore): sources in every
// section, items with their text and details, tags, notes, tasks, projects, a journal,
// people, shows and movies (db/v2/sample-library.js, with everything). Seeded, so the same
// file every time. Usage: node scripts/sample-backup.mjs [items] [file]

import { writeFileSync } from 'node:fs';
import { syncDevice } from '../db/v2/testing.js';
import { buildLibrary } from '../db/v2/sample-library.js';

const items = Number(process.argv[2] ?? 20000);
const out = process.argv[3] ?? `sample-${items}.seymour`;
const d = await syncDevice(0);
buildLibrary(d.db, { items, everything: true });
d.db.exec('ANALYZE');
const r = await d.ops.backupOut({ device: 'Sample library' });
if (!r.applied) throw new Error(`No backup: ${JSON.stringify(r.error)}`);
writeFileSync(out, new Uint8Array(await r.blob.arrayBuffer()));
console.log(`${out}: ${items} items, ${(r.blob.size / 1e6).toFixed(1)} MB`);
d.close();
