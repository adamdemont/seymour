// Writes core/airports.json from commons' Airports standard list (airportsdata, MIT license;
// docs/commons.md): every airport with an IATA code, its name, the city it serves, its region
// and country, and its IANA time zone. Flights (app/records/travel.jsx) loads it only when a
// flight is added or changed, to know an airport from its code and read its times in its own
// time zone; an airport's row is made in the library the first time a flight uses it. Run it
// after commons' list changes:
//
//   node scripts/airports.mjs [path to a commons checkout]   (default ../commons)

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? '../commons');
const sql = readFileSync(path.join(root, 'schemas/travel/travel.seed.sql'), 'utf8');
const head = sql.match(/^-- Refresh with: .*\((airportsdata [^)]+)\)/m)?.[1] ?? 'airportsdata';

/** One INSERT's values, as written by commons (strings in single quotes, '' for a quote). @param {string} s */
function values(s) {
  /** @type {(string | number | null)[]} */ const out = [];
  let i = 0;
  while (i < s.length) {
    if (s[i] === ' ' || s[i] === ',') { i++; continue; }
    if (s[i] === "'") {
      let j = i + 1, v = '';
      for (;;) {
        if (s[j] === "'" && s[j + 1] === "'") { v += "'"; j += 2; } else if (s[j] === "'") break; else v += s[j++];
      }
      out.push(v); i = j + 1;
    } else {
      const j = s.indexOf(',', i) === -1 ? s.length : s.indexOf(',', i);
      const raw = s.slice(i, j).trim();
      out.push(raw === 'NULL' ? null : Number(raw)); i = j;
    }
  }
  return out;
}

/** @type {string[]} */ const zones = [];
/** @type {(string | number | null)[][]} */ const rows = [];
for (const line of sql.split('\n')) {
  const m = line.match(/^INSERT INTO Airports \(([^)]+)\) VALUES \((.*)\);$/);
  if (!m) continue;
  const cols = m[1].split(', ');
  const v = values(m[2]);
  const r = Object.fromEntries(cols.map((c, i) => [c, v[i]]));
  let z = zones.indexOf(String(r.TimeZone));
  if (z === -1) z = zones.push(String(r.TimeZone)) - 1;
  // Code, name, city, region, country, time zone (an index into zones), ICAO code.
  rows.push([r.Code, r.Name, r.City, r.Region, r.CountryCode, z, r.ICAOCode]);
}
if (rows.length < 7000) throw new Error(`Only ${rows.length} airports: is that the commons travel seed?`);
rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
writeFileSync('core/airports.json', JSON.stringify({ source: head, zones, airports: rows }));
console.log(`core/airports.json: ${rows.length} airports, ${zones.length} time zones (${head})`);
