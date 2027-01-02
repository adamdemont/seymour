// The Sources and licenses page, app/public/credits.html: where facts come from, and whose software, icons and fonts are inside. The list for the
// new version comes from its own list of outside services (next/sample), and the software's licenses from the packages themselves, so neither can
// fall behind. Kept in step by scripts/credits.test.js. Change the words or the date here, then: node scripts/credits.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const UPDATED = 'January 1, 2027';
const at = (/** @type {string} */ p) => new URL(`../${p}`, import.meta.url);
const esc = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const out = (/** @type {string} */ url, /** @type {string} */ words) => `<a href="${url}" target="_blank" rel="noopener">${words}</a>`;
const CC = (/** @type {string} */ kind, /** @type {string} */ v) => out(`https://creativecommons.org/licenses/${kind}/${v}/`, `CC ${kind.toUpperCase()} ${v}`);
const CC0 = out('https://creativecommons.org/publicdomain/zero/1.0/', 'CC0');

/** Every outside service of the new version, once each. @returns {{ key: string, name: string, why: string, license: string }[]} */
export function services() {
  const all = new Map();
  for (const f of readdirSync(at('next/sample/')).filter((x) => x.endsWith('.json')).sort()) {
    const walk = (/** @type {any} */ o) => { if (!o || typeof o !== 'object') return; if (typeof o.ServiceKey === 'string' && o.License) all.set(o.ServiceKey, { key: o.ServiceKey, name: o.Name, why: o.Purpose, license: o.License }); for (const v of Object.values(o)) walk(v); };
    walk(JSON.parse(readFileSync(at(`next/sample/${f}`), 'utf8')));
  }
  return [...all.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'));
}
const isFree = (/** @type {string} */ l) => /^(Public domain( \((CC0|U\.S\. government)\)| in the United States)?|CC0(, free to use)?)$/.test(l);
const isCredit = (/** @type {string} */ l) => /^(CC BY|ODbL|MIT|CC0 and CC BY)|credit/.test(l);
const table = (/** @type {ReturnType<typeof services>} */ l) => `<div class="table">
<table>
<thead><tr><th scope="col">Source</th><th scope="col">What it's for</th><th scope="col">License or terms</th></tr></thead>
<tbody>
${l.map((x) => `<tr><td>${esc(x.name)}</td><td data-label="What it's for">${esc(x.why.replace(/\.$/, ''))}</td><td data-label="License or terms">${esc(x.license)}</td></tr>`).join('\n')}
</tbody>
</table>
</div>`;

/** The packages whose code runs in Seymour, and what each does. */
export const SOFTWARE = [['preact', 'Preact', 'draws the screens'], ['@preact/signals', 'Preact Signals', 'keeps the screens up to date'], ['@sqlite.org/sqlite-wasm', 'SQLite', 'keeps your library'], ['dompurify', 'DOMPurify', 'cleans articles before you see them'], ['hash-wasm', 'hash-wasm', 'turns your password into a key'], ['@mozilla/readability', 'Readability, by Mozilla', 'finds the article on a page'], ['fast-xml-parser', 'fast-xml-parser', 'reads feeds'], ['maplibre-gl', 'MapLibre GL JS', 'draws maps'], ['tesseract.js', 'Tesseract.js', 'reads the words in a photo'], ['zxing-wasm', 'zxing-wasm', 'reads barcodes']];
const license = (/** @type {string} */ p) => String(JSON.parse(readFileSync(at(`node_modules/${p}/package.json`), 'utf8')).license).replace(/[()]/g, '').replace(' OR ', ' or ');

export function credits() {
  const l = services(); const free = l.filter((x) => isFree(x.license)); const credit = l.filter((x) => !isFree(x.license) && isCredit(x.license)); const own = l.filter((x) => !isFree(x.license) && !isCredit(x.license));
  return `<!doctype html>
<html lang="en-US">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sources and licenses · Seymour</title>
<meta name="description" content="Where Seymour's facts come from, the license each source uses, and the software, icons and fonts inside Seymour.">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/legal.css">
</head>
<body>
<a class="skip" href="#credits">Skip to the page</a>
<header>
  <a class="home" href="/"><img src="/favicon.svg" alt="" width="32" height="32">Seymour</a>
  <nav aria-label="Seymour's help and policies">
    <a href="/help/">Help</a>
    <a href="/privacy">Privacy policy</a>
    <a href="/terms">Terms of use</a>
    <a href="/about">About</a>
  </nav>
</header>
<main id="credits">
<h1>Sources and licenses</h1>
<p class="updated">Last updated ${UPDATED}</p>

<p class="short">Seymour looks things up in public records and open projects, and says here which ones. Most are government records or free projects that anyone may use. What each one sees when Seymour asks is in the <a href="/privacy#services">privacy policy</a>.</p>

<p>Something missing or wrong? Write to <a href="mailto:dev@seymourfeeds.com">dev@seymourfeeds.com</a>.</p>

<ul>
  <li><a href="#yours">What you follow</a></li>
  <li><a href="#app">The app at seymourfeeds.com</a></li>
  <li><a href="#new">The new version being tested</a></li>
  <li><a href="#places">Places</a></li>
  <li><a href="#inside">Software, icons and fonts</a></li>
</ul>

<h2 id="yours">What you follow</h2>
<p>Feeds, articles, podcasts and videos belong to the people who publish them. Seymour keeps a copy on your devices for you to read, and links to the original.</p>

<h2 id="app">The app at seymourfeeds.com</h2>
<ul>
  <li><strong>Series:</strong> episodes and air dates from ${out('https://www.tvmaze.com/', 'TVmaze')}, under ${CC('by-sa', '4.0')}.</li>
  <li><strong>Movies:</strong> names and release dates from ${out('https://www.wikidata.org/', 'Wikidata')}, under ${CC0}.</li>
  <li><strong>Music:</strong> artists and albums from ${out('https://musicbrainz.org/', 'MusicBrainz')}, the open music encyclopedia.</li>
  <li><strong>Books:</strong> authors, first year and page counts from ${out('https://openlibrary.org/', 'Open Library')}, a project of the Internet Archive.</li>
  <li><strong>Recalls:</strong> the ${out('https://www.nhtsa.gov/recalls', 'National Highway Traffic Safety Administration')} (vehicles) and the ${out('https://www.cpsc.gov/Recalls', 'Consumer Product Safety Commission')} (products). Both are US government works in the public domain.</li>
  <li><strong>Airports:</strong> ${out('https://github.com/mborsetti/airportsdata', 'airportsdata')} (MIT License), © 2020- Mike Borsetti, including data from ${out('https://github.com/mwgg/Airports', 'mwgg/Airports')} © 2014 mwgg.</li>
  <li><strong>Sponsor segments and better titles:</strong> ${out('https://sponsor.ajay.app/', 'SponsorBlock')} and ${out('https://dearrow.ajay.app/', 'DeArrow')}, under ${CC('by-nc-sa', '4.0')}, used with their author's permission.</li>
  <li><strong>Finding podcasts and sites:</strong> ${out('https://podcastindex.org/', 'Podcast Index')} and ${out('https://marginalia-search.com/', 'Marginalia Search')}.</li>
  <li><strong>Maps and weather:</strong> ${out('https://openfreemap.org/', 'OpenFreeMap')}, with map data © ${out('https://www.openstreetmap.org/copyright', 'OpenStreetMap contributors')}, and ${out('https://www.met.no/en', 'MET Norway')} (${CC('by', '4.0')}).</li>
  <li><strong>Category suggestions:</strong> Media Topics © ${out('https://iptc.org/standards/media-topics/', 'IPTC')} (${CC('by', '4.0')}) and the ${out('https://iabtechlab.com/standards/content-taxonomy/', 'IAB Tech Lab Content Taxonomy')} (${CC('by', '3.0')}).</li>
  <li><strong>World news topics:</strong> ${out('https://www.gdeltproject.org/', 'the GDELT Project')}.</li>
</ul>

<h2 id="new">The new version being tested</h2>
<p>It can ask ${l.length} services. Each one is asked only for the part of Seymour that needs it. The license is the one we have on record for each.</p>
<details id="free">
<summary>Public domain, ${free.length} sources</summary>
<p>Mostly US government records. Anyone may use them.</p>
${table(free)}
</details>
<details id="credit">
<summary>Free to use with credit, ${credit.length} sources</summary>
${table(credit)}
</details>
<details id="own">
<summary>Their own terms, ${own.length} sources</summary>
${table(own)}
</details>

<h2 id="places">Places</h2>
<p>Seymour's own places service puts together towns, ZIP codes, counties, districts and holidays from:</p>
<ul>
  <li>${out('https://www.geonames.org/', 'GeoNames')} (${CC('by', '4.0')}) and ${out('https://www.wikidata.org/', 'Wikidata')} (${CC0}).</li>
  <li>US government records, in the public domain: the Census Bureau, the Bureau of Labor Statistics, the Bureau of Economic Analysis, the Department of Labor and NOAA's climate normals.</li>
  <li>Electric companies by ZIP code: National Renewable Energy Laboratory, from U.S. EIA Form 861 data (${CC('by', '4.0')}).</li>
  <li>Plant hardiness zones: 2023 USDA Plant Hardiness Zone Map data, by the PRISM Climate Group at Oregon State University and the USDA Agricultural Research Service.</li>
  <li>Country populations: World Bank, World Development Indicators (${CC('by', '4.0')}). Country names and address formats: Unicode CLDR (Unicode License v3) and Google's libaddressinput (Apache 2.0).</li>
  <li>Members of Congress: the @unitedstates project (${CC0}).</li>
</ul>
<p>Place searches that it can't answer go to ${out('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} (© OpenStreetMap contributors).</p>

<h2 id="inside">Software, icons and fonts</h2>
<p>Seymour itself is free software under the <a href="/about#license">GNU Affero General Public License, version 3</a>. It is built with:</p>
<ul>
${SOFTWARE.map(([p, n, why]) => `  <li><strong>${n}</strong> ${why} (${license(p)}).</li>`).join('\n')}
  <li><strong>Icons</strong> beside Seymour's own are from ${out('https://lucide.dev/', 'Lucide')}, under the ${out('https://lucide.dev/license', 'ISC License')}.</li>
  <li><strong>Marks</strong> of the places Seymour reads from and syncs to are from ${out('https://fontawesome.com', 'Font Awesome Free')} by Fonticons (${CC('by', '4.0')}). Each mark belongs to its owner and is shown only to say where something comes from.</li>
  <li><strong>Typefaces</strong> are Literata, Fraunces and Atkinson Hyperlegible Next, under the SIL Open Font License.</li>
</ul>
</main>
<footer>
  <p><a href="/">Open Seymour</a> · <a href="/help/">All help pages</a> · <a href="/blog/">Blog</a> · <a href="/help/whats-new">What's new</a> · <a href="/feedback">Send feedback</a></p>
  <p><a href="/about">About Seymour</a> · <a href="/privacy">Privacy policy</a> · <a href="/terms">Terms of use</a></p>
</footer>
</body>
</html>
`;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(at('app/public/credits.html'), credits());
