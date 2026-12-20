// Refreshes every standard list Seymour bundles (Adam, December 19: "Ensure easy ways to
// automatically update any data when new data becomes available"). Each list comes from
// commons' standard lists, which commons itself refreshes from the official sources every month
// (NAICS, CIP, SOC, ISO and CLDR lists, airports, topics). This runs each of Seymour's importers
// against a commons checkout, takes religion out (core/no-religion.js), and says what changed.
// The Data refresh workflow (.github/workflows/data.yml) runs it monthly and opens a pull request
// when anything changed; you can run it yourself the same way:
//
//   node scripts/refresh-data.mjs [path to a commons checkout]   (default ../commons)
//
// Lists you scrape or download yourself go through scripts/import-list.mjs (docs/data-refresh.md).
// Nothing here writes to Cloudflare or any paid service: the lists are static files in the app.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const commons = path.resolve(process.argv[2] ?? path.join(root, '../commons'));

/** Each bundled list: the importer that writes it and the files it writes. */
export const LISTS = [
  { id: 'airports', script: 'scripts/airports.mjs', files: ['core/airports.json'], source: 'commons Airports (airportsdata, MIT)' },
  { id: 'industries', script: 'scripts/industries.mjs', files: ['core/industries.json'], source: 'commons Industries (NAICS, U.S. Census Bureau, public domain)' },
  { id: 'subjects', script: 'scripts/subjects.mjs', files: ['core/subjects.json'], source: 'commons Subjects (CIP, NCES, public domain)' },
  { id: 'topics', script: 'scripts/topic-words.mjs', files: ['core/topic-words.json'], source: 'commons topic lists (IPTC Media Topics CC BY 4.0, IAB Content Taxonomy CC BY 3.0)' },
  { id: 'standard', script: 'scripts/standard-lists.mjs', files: ['core/lists/countries.json', 'core/lists/languages.json', 'core/lists/currencies.json', 'core/lists/units.json', 'core/lists/jobTitles.json', 'core/lists/genres.json'],
    source: 'commons standard lists (ISO 3166, ISO 639, ISO 4217, CLDR units, SOC 2018 job titles, genres)' },
  // Not from commons: the Mobility Database's catalog of open bike-share feeds (downloaded; the commons path is ignored).
  { id: 'bikeshare', script: 'scripts/gbfs-systems.mjs', files: ['core/lists/gbfs.js'], source: 'Mobility Database catalog (files.mobilitydatabase.org): US bike-share and scooter systems with CC BY 4.0 GBFS feeds' },
];

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!existsSync(path.join(commons, 'schemas'))) {
    console.error(`No commons checkout at ${commons}. Clone github.com/adamdemont/commons there, or pass its path.`);
    process.exit(1);
  }
  for (const list of LISTS) {
    process.stdout.write(`${list.id}: `);
    execFileSync(process.execPath, [path.join(root, list.script), commons], { cwd: root, stdio: ['ignore', 'inherit', 'inherit'] });
  }
  // The importers that don't filter religion themselves run it after; running it again changes nothing.
  execFileSync(process.execPath, [path.join(root, 'scripts/no-religion-lists.mjs')], { cwd: root, stdio: 'inherit' });
  const changed = execFileSync('git', ['status', '--porcelain', '--', ...LISTS.flatMap((l) => l.files)], { cwd: root, encoding: 'utf8' }).trim();
  console.log(changed ? `Changed:\n${changed}` : 'Every list is current.');
}
