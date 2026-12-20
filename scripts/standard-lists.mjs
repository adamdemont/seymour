// Writes core/lists/*.json, the standard lists the design's forms pick from (app/spec/lists.js;
// Adam, December 19: dropdowns pre-filled with data), from commons' standard lists (docs/commons.md):
//
//   countries.json   ISO 3166-1 codes (commons CountryConventions, Unicode CLDR); names come from the browser (Intl.DisplayNames)
//   languages.json   ISO 639 codes and English names (commons Languages, CLDR and the Library of Congress)
//   currencies.json  ISO 4217 codes and names, current ones only (commons Currencies, CLDR)
//   units.json       units of measure by kind (commons Units, CLDR)
//   jobTitles.json   SOC 2018 occupations and direct-match job titles (commons JobTitles, BLS, public domain): [id, name, SOC code]
//   genres.json      genres by medium (commons Genres)
//   colleges.json    active US colleges, IPEDS (commons Colleges, US Department of Education, public domain): [name, state]
//   banks.json       FDIC banks and NCUA credit unions (commons FinancialInstitutions, public domain): [name, state]
//   medicationNames.json  RxNorm prescribable ingredient and brand names (commons MedicationNames, NLM): [RxCUI, name]
//   breeds.json      dog and cat breeds (commons AnimalBreeds, Wikidata, CC0): [species, name]
//   vehicles.json    vehicle makes and their models (commons VehicleMakes/VehicleModels, NHTSA vPIC, public domain): [make, [[model, type], ...]]
//
// Religious rows are left out (core/no-religion.js). A row's value is commons' code or ID, which
// never changes. Run after commons' lists change:
//
//   node scripts/standard-lists.mjs [path to a commons checkout]   (default ../commons)

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { isReligious, religiousCode } from '../core/no-religion.js';

const root = path.resolve(process.argv[2] ?? '../commons');
const read = (/** @type {string} */ f) => readFileSync(path.join(root, f), 'utf8');

/** The rows of one table's INSERTs, as objects. @param {string} sql @param {string} table */
function rows(sql, table) {
  const out = [];
  const re = new RegExp(`^INSERT INTO ${table} \\(([^)]*)\\) VALUES \\((.*)\\);$`, 'gm');
  for (const m of sql.matchAll(re)) {
    const cols = m[1].split(', ');
    /** @type {(string | number | null)[]} */ const vals = [];
    let s = m[2];
    while (s.length) {
      s = s.replace(/^\s*,?\s*/, '');
      if (!s.length) break;
      if (s.startsWith("'")) { let i = 1, v = ''; for (; i < s.length; i++) { if (s[i] === "'" && s[i + 1] === "'") { v += "'"; i++; } else if (s[i] === "'") break; else v += s[i]; } vals.push(v); s = s.slice(i + 1); }
      else { const t = /** @type {RegExpMatchArray} */ (s.match(/^[^,]*/))[0]; vals.push(t === 'NULL' ? null : Number(t)); s = s.slice(t.length); }
    }
    out.push(Object.fromEntries(cols.map((c, i) => [c, vals[i]])));
  }
  return out;
}

const ref = read('schemas/foundation/reference.seed.sql');
const lists = {
  countries: rows(ref, 'CountryConventions').map((r) => r.CountryCode).filter((c) => /^[A-Z]{2}$/.test(String(c))).sort(),
  languages: rows(ref, 'Languages').filter((r) => r.ISO6391 || r.HasCLDRLocale).map((r) => [r.Code, r.Name]).filter(([, n]) => !isReligious(String(n))),
  currencies: rows(ref, 'Currencies').filter((r) => r.IsCurrent).map((r) => [r.Code, r.Name, r.Symbol ?? '']),
  units: rows(ref, 'Units').map((r) => [r.Code, r.Name, r.Category, r.Symbol ?? '']),
  jobTitles: rows(read('schemas/learning-and-career/career.seed.sql'), 'JobTitles')
    .filter((r) => !(r.Code && religiousCode('soc', String(r.Code))) && !isReligious(String(r.Name)))
    .map((r) => [String(r.ID), r.Name, r.Code ?? '', r.ParentID ?? null]),
  colleges: rows(read('schemas/learning-and-career/colleges.seed.sql'), 'Colleges').filter((r) => !isReligious(String(r.Name))).map((r) => [r.Name, r.StateCode ?? '']),
  banks: rows(read('schemas/money-and-commerce/financial-institutions.seed.sql'), 'FinancialInstitutions').filter((r) => !isReligious(String(r.Name))).map((r) => [r.Name, r.StateCode ?? '']),
  medicationNames: rows(read('schemas/health-and-food/medication-names.seed.sql'), 'MedicationNames').filter((r) => !isReligious(String(r.Name))).map((r) => [String(r.RxCUI), r.Name]),
  breeds: rows(read('schemas/home-and-life/animal-breeds.seed.sql'), 'AnimalBreeds').filter((r) => !isReligious(String(r.Name))).map((r) => [r.Species, r.Name]),
  genres: rows(read('schemas/media-and-entertainment/entertainment.seed.sql'), 'Genres').filter((r) => !isReligious(String(r.Name))).map((r) => [String(r.ID), r.Name, r.Medium ?? '']),
};
// Vehicle makes in the order commons lists them (best known first), names in title case
// (NHTSA writes HONDA): words of three letters or fewer stay as written (BMW, GMC), a few as the maker writes them.
const MAKE_AS = { KIA: 'Kia', RAM: 'Ram', MINI: 'MINI', SMART: 'smart', MCLAREN: 'McLaren', DELOREAN: 'DeLorean' };
const titled = (/** @type {string} */ s) => MAKE_AS[s] ?? s.toLowerCase().replace(/[a-z0-9]+/g, (w, i) => (w.length <= 3 && !/[aeiou]/.test(w)) || (w.length <= 2) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1));
// NHTSA's vehicle kinds → Seymour's (db/v2/store-vehicles.js VEHICLE_TYPES): a multipurpose vehicle is an SUV or a van.
const KIND = { Car: 'Car', MPV: 'SUV', Truck: 'Truck', Motorcycle: 'Motorcycle' };
{
  const sql = read('schemas/home-and-life/vehicles.seed.sql');
  /** @type {Map<number, [string, [string, string][]]>} */ const makes = new Map();
  for (const m of rows(sql, 'VehicleMakes')) if (!isReligious(String(m.Name))) makes.set(Number(m.ID), [titled(String(m.Name)), []]);
  for (const r of rows(sql, 'VehicleModels')) {
    const make = makes.get(Number(r.VehicleMakeID));
    if (make && !isReligious(String(r.Name))) make[1].push([String(r.Name), KIND[String(r.VehicleType)] ?? 'Other']);
  }
  lists.vehicles = [...makes.values()].filter(([, ms]) => ms.length);
}
// Job titles under a religious occupation go too (a title's parent is its occupation).
const kept = new Set(lists.jobTitles.map((r) => r[0]));
lists.jobTitles = lists.jobTitles.filter((r) => r[3] == null || kept.has(String(r[3]))).map(([id, name, code, parent]) => [id, name, code || '', parent == null ? '' : String(parent)]);
mkdirSync('core/lists', { recursive: true });
for (const [name, list] of Object.entries(lists)) {
  writeFileSync(`core/lists/${name}.json`, `${JSON.stringify(list)}\n`);
  console.log(`core/lists/${name}.json: ${list.length}`);
}
