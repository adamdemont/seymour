// Writes core/lists/gbfs.js: the US bike-share and scooter systems that publish an open GBFS feed
// under CC BY 4.0, from the Mobility Database catalog (files.mobilitydatabase.org/feeds_v2.csv). The
// relay's /api/svc/bikes only asks systems on this list, so it can never be pointed at another address.
// Systems under their own data agreements (Bird, Lime, Bolt) stay out until their terms are read.
// The Data refresh workflow runs it monthly with the other lists (scripts/refresh-data.mjs):
//
//   node scripts/gbfs-systems.mjs [ignored commons path] [feeds_v2.csv path; default: download it]

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const CATALOG = 'https://files.mobilitydatabase.org/feeds_v2.csv';
const OPEN_LICENSE = 'https://creativecommons.org/licenses/by/4.0/';
const out = fileURLToPath(new URL('../core/lists/gbfs.js', import.meta.url));

/** RFC 4180 rows (quoted fields, doubled quotes, line breaks inside quotes). @param {string} text */
export function csvRows(text) {
  /** @type {string[][]} */ const rows = [];
  /** @type {string[]} */ let row = [];
  let field = ''; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (c === '"') quoted = false; else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/** The systems Seymour may ask, from the catalog's text. @param {string} text */
export function gbfsSystems(text) {
  const [head, ...rows] = csvRows(text);
  const at = (/** @type {string} */ name) => head.indexOf(name);
  const col = Object.fromEntries(['id', 'data_type', 'location.country_code', 'location.subdivision_name', 'location.municipality', 'provider', 'urls.direct_download', 'urls.authentication_type', 'urls.license', 'status',
    'location.bounding_box.minimum_latitude', 'location.bounding_box.maximum_latitude', 'location.bounding_box.minimum_longitude', 'location.bounding_box.maximum_longitude'].map((n) => [n, at(n)]));
  if (Object.values(col).some((i) => i < 0)) throw new Error('The Mobility Database catalog changed its columns; check feeds_v2.csv.');
  const num = (/** @type {string} */ v) => (v !== '' && Number.isFinite(Number(v)) ? Math.round(Number(v) * 1000) / 1000 : null);
  return rows
    .filter((r) => r[col.data_type] === 'gbfs' && r[col['location.country_code']] === 'US' && r[col.status] === 'active'
      && r[col['urls.authentication_type']] === '0' && r[col['urls.license']] === OPEN_LICENSE && /^https:\/\/[^\s"<>]+$/.test(r[col['urls.direct_download']]))
    .map((r) => ({
      id: r[col.id].replace(/^gbfs-/, ''),
      name: r[col.provider].trim(),
      city: r[col['location.municipality']].trim(),
      state: r[col['location.subdivision_name']].trim(),
      url: r[col['urls.direct_download']],
      box: ['minimum_latitude', 'maximum_latitude', 'minimum_longitude', 'maximum_longitude'].map((k) => num(r[col[`location.bounding_box.${k}`]])),
    }))
    // Bikes and scooters only: a car-share system (GBFS covers those too) isn't what "Bikes near me" asks.
    // An area wider than about 100 miles is a catalog error (a campus system boxed across half the country).
    .filter((s) => s.box.every((n) => n != null) && s.name && !/car ?share/i.test(s.name)
      && /** @type {number} */ (s.box[1]) - /** @type {number} */ (s.box[0]) <= 1.5 && /** @type {number} */ (s.box[3]) - /** @type {number} */ (s.box[2]) <= 1.5)
    .sort((a, b) => a.id.localeCompare(b.id));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const local = process.argv[3];
  const text = local ? readFileSync(local, 'utf8') : await (await fetch(CATALOG)).text();
  const systems = gbfsSystems(text);
  if (systems.length < 20) throw new Error(`Only ${systems.length} systems; not writing (the catalog may have failed to download).`);
  writeFileSync(out, `// Written by scripts/gbfs-systems.mjs from the Mobility Database catalog; don't edit by hand.\n// Each system's feed is CC BY 4.0: show its name with what it answers.\nexport default ${JSON.stringify(systems)};\n`);
  console.log(`${systems.length} bike-share and scooter systems (core/lists/gbfs.js)`);
}
