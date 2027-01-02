// The privacy policy and terms (app/public/privacy.html, terms.html) keep up with the app,
// and the help pages (app/public/help/) hang together.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const page = (/** @type {string} */ name) => readFileSync(new URL(`./public/${name}.html`, import.meta.url), 'utf8');

test('the policy names the servers the page asks straight from the device for Nostr and Threads', () => {
  const policy = page('privacy');
  const reader = readFileSync(new URL('./social-reader.js', import.meta.url), 'utf8');
  const relays = [...(reader.match(/export const RELAYS = \[([^\]]+)\]/)?.[1] ?? '').matchAll(/'wss:\/\/([^']+)'/g)].map((m) => m[1]);
  assert.ok(relays.length >= 1, 'the Nostr relays are found');
  for (const host of relays) assert.ok(policy.includes(host), `the policy names the Nostr relay ${host}`);
  const threads = reader.match(/export const THREADS_VIA = '([^']+)'/)?.[1];
  assert.ok(threads && policy.includes(`${threads} for a Threads account`), `the policy names ${threads} for Threads`);
});

// The check that the policy names every outside service on the Connections screen comes
// back with that screen (Settings, Connections), which lists them again.

/** What the policy calls each outside address the relay asks (relay/src). A new address needs its name here and a row in the policy. */
const RELAY_ASKS = /** @type {Record<string, string>} */ ({
  'sponsor.ajay.app': 'SponsorBlock', 'graph.microsoft.com': 'OneDrive', 'login.microsoftonline.com': 'Microsoft', 'oauth2.googleapis.com': 'Google Drive',
  'api.ashbyhq.com': 'Ashby', 'api.lever.co': 'Lever', 'api.smartrecruiters.com': 'SmartRecruiters', 'jobs.smartrecruiters.com': 'SmartRecruiters', 'apply.workable.com': 'Workable', 'boards-api.greenhouse.io': 'Greenhouse',
  'api.congress.gov': 'Congress.gov', 'api.open.fec.gov': 'Federal Election Commission', 'api.data.gov': 'College Scorecard', 'api.nal.usda.gov': 'FoodData Central', 'api.govinfo.gov': 'GovInfo', 'api.fda.gov': 'openFDA',
  'www.googleapis.com': 'Google Civic Information', 'factchecktools.googleapis.com': 'Google Fact Check', 'www.airnowapi.org': 'AirNow', 'data.usajobs.gov': 'USAJOBS', 'ridb.recreation.gov': 'Recreation.gov', 'api.openalex.org': 'OpenAlex',
  'api.careeronestop.org': 'CareerOneStop', 'api.steampowered.com': 'Steam', 'developer.nps.gov': 'National Park Service', 'api.census.gov': 'U.S. Census Bureau', 'developer.nlr.gov': 'National Laboratory of the Rockies',
  'data.epa.gov': 'Environmental Protection Agency', 'firms.modaps.eosdis.nasa.gov': 'NASA FIRMS', 'hazards.fema.gov': "FEMA's flood map", 'mobile.fmcsa.dot.gov': 'FMCSA', 'www.cisa.gov': 'CISA', 'www.huduser.gov': 'HUD',
  'api2.marginalia-search.com': 'Marginalia Search', 'data.adamdemont.com': "Seymour's own places service", 'nominatim.openstreetmap.org': 'OpenStreetMap', 'www.wikidata.org': 'Wikidata', 'api.podcastindex.org': 'Podcast Index',
  'api.nhtsa.gov': 'NHTSA', 'www.nhtsa.gov': 'NHTSA', 'www.saferproducts.gov': 'CPSC', 'himalayas.app': 'Himalayas', 'jobicy.com': 'Jobicy', 'remoteok.com': 'Remote OK', 'remotive.com': 'Remotive', 'www.arbeitnow.com': 'Arbeitnow',
  'api.tvmaze.com': 'TVmaze', 'cadataapi.state.gov': 'Department of State', 'travel.state.gov': 'Department of State', 'nasstatus.faa.gov': 'FAA', 'api.met.no': 'MET Norway', 'api.weather.gov': 'National Weather Service',
  'www.youtube.com': 'YouTube',
});
/** Asked by nothing yet: the relay could, but neither app has a feature that does. */
const NOT_ASKED = new Set(['api.regulations.gov', 'v3.openstates.org']);

test('the policy names every outside service the relay asks (Adam, December 31)', () => {
  const policy = page('privacy');
  const dir = new URL('../relay/src/', import.meta.url);
  const src = readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => readFileSync(new URL(f, dir), 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '')).join('\n');
  const hosts = new Set([...src.matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]+)/g)].map((m) => m[1]).filter((h) => h !== 'seymourfeeds.com'));
  assert.ok(hosts.size > 40);
  for (const h of hosts) {
    if (NOT_ASKED.has(h)) continue;
    assert.ok(RELAY_ASKS[h], `the relay asks ${h}: add its name here, and a row in the policy`);
    assert.ok(policy.includes(RELAY_ASKS[h]), `the policy names ${RELAY_ASKS[h]}`);
  }
});

test('the policy has a row for every outside service of the new app, and none it dropped', () => {
  const dir = new URL('../next/sample/', import.meta.url);
  const keys = new Set(readdirSync(dir).flatMap((f) => [...readFileSync(new URL(f, dir), 'utf8').matchAll(/"ServiceKey":\s*"([^"]+)"/g)].map((m) => m[1])));
  const rows = [...page('privacy').matchAll(/data-services="([^"]+)"/g)].flatMap((m) => m[1].split(' '));
  assert.ok(keys.size > 100);
  assert.deepEqual([...rows].sort(), [...keys].sort());
});

test('the pages carry a date, link each other and the contact address, and run no script', () => {
  for (const name of ['privacy', 'terms', 'about', 'beta', 'welcome', 'credits']) {
    const html = page(name);
    assert.match(html, /<p class="updated">Last updated (January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, 20\d\d<\/p>/, `${name} has its Last updated date`);
    assert.match(html, /href="\/privacy"/);
    assert.match(html, /href="\/terms"/);
    // A way to reach us: the privacy address, or the feedback form (Adam, December 10: the web form, no phone).
    assert.match(html, /(dev|privacy)@seymourfeeds\.com|href="\/feedback"/);
    assert.doesNotMatch(html, /<script/i, `${name} runs no script`);
  }
});

test("public pages call Seymour's maker Adam, with no full name or county (Adam, December 31)", () => {
  const dir = new URL('./public/', import.meta.url);
  const files = /** @type {string[]} */ (readdirSync(dir, { recursive: true })).filter((f) => f.endsWith('.html'));
  assert.ok(files.includes('privacy.html') && files.length > 20);
  for (const f of files) assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /\bAdam (?:de ?)?[A-Z]|[A-Z][a-z]+ County, Florida/, `${f} names him Adam only`);
  for (const f of ['../README.md', '../CONTRIBUTING.md']) assert.doesNotMatch(readFileSync(new URL(f, import.meta.url), 'utf8'), /\bAdam (?:de ?)?[A-Z]/, `${f} names him Adam only`);
});

const helpDir = new URL('./public/help/', import.meta.url);
const helpPages = readdirSync(helpDir).filter((f) => f.endsWith('.html')).map((f) => f.replace(/\.html$/, ''));
const help = (/** @type {string} */ name) => readFileSync(new URL(`${name}.html`, helpDir), 'utf8');

test('every help page carries a date, its title, the way home, and no script but the search box', () => {
  for (const name of helpPages) {
    const html = help(name);
    assert.match(html, /<p class="updated">Last updated (January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, 20\d\d<\/p>/, `${name} has its Last updated date`);
    assert.match(html, /<title>[^<]+ · Seymour<\/title>/, `${name} has a title`);
    assert.match(html, /<h1>[^<]+<\/h1>/, `${name} has a heading`);
    assert.match(html, /href="\/help\/"/, `${name} links the index`);
    assert.match(html, /href="\/privacy"/);
    assert.doesNotMatch(html.replace('<script type="module" src="/help-files/help.js"></script>', ''), /<script|\sstyle=|\son[a-z]+=/i, `${name} runs no script but the search box's, and has no inline styles`);
  }
});

test('the help index lists every page, and every help link lands on a page and its heading', () => {
  const index = help('index');
  for (const name of helpPages.filter((n) => n !== 'index')) assert.match(index, new RegExp(`href="/help/${name}"`), `the index lists ${name}`);
  const ids = Object.fromEntries(helpPages.map((n) => [n, new Set([...help(n).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))]));
  for (const name of helpPages) {
    for (const m of help(name).matchAll(/href="\/help\/([a-z-]*)(?:#([a-z-]+))?"/g)) {
      const to = m[1] || 'index';
      assert.ok(helpPages.includes(to), `${name} links /help/${m[1]}, a page that exists`);
      if (m[2]) assert.ok(ids[to].has(m[2]), `${name} links /help/${m[1]}#${m[2]}, a heading that exists`);
    }
    for (const m of help(name).matchAll(/href="#([a-z-]+)"/g)) assert.ok(ids[name].has(m[1]), `${name} links #${m[1]} on itself`);
  }
});

test("the app's ? sheet sends each screen to a help page that exists", () => {
  const sheet = readFileSync(new URL('./Help.jsx', import.meta.url), 'utf8');
  const pages = [...sheet.slice(sheet.indexOf('const PAGE')).split('});')[0].matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);
  assert.ok(pages.length > 10);
  for (const p of pages) assert.ok(helpPages.includes(p), `${p} is a help page`);
});

test('the About page is a page of its own, linked from Help, Settings, Welcome and every policy and help page', () => {
  const sw = readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
  const router = readFileSync(new URL('./router.js', import.meta.url), 'utf8');
  assert.match(sw, /privacy\|terms\|about\|/, 'the service worker leaves /about to the network');
  assert.match(router, /PAGES = .*\|about\|/, 'the router opens /about as a page');
  for (const file of ['./Help.jsx', './screens/Settings.jsx', './Starters.jsx']) {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8');
    for (const to of ['/privacy', '/terms', '/about']) assert.ok(src.includes(`href="${to}"`), `${file} links ${to}`);
  }
  for (const name of ['privacy', 'terms', 'beta']) assert.match(page(name), /href="\/about"/, `${name} links /about`);
  for (const name of helpPages) assert.match(help(name), /href="\/about"/, `help/${name} links /about`);
});

test('every link to another site on the policies and help pages opens in a new tab (Adam, December 3)', () => {
  const pages = [...['privacy', 'terms', 'about', 'beta', 'welcome', 'credits'].map((n) => [n, page(n)]), ...helpPages.map((n) => [`help/${n}`, help(n)])];
  for (const [name, html] of pages) {
    for (const m of html.matchAll(/<a\s[^>]*href="https?:\/\/[^"]*"[^>]*>/g)) {
      assert.match(m[0], /target="_blank"/, `${name}: ${m[0]} opens in a new tab`);
      assert.match(m[0], /rel="[^"]*noopener/, `${name}: ${m[0]} has rel=noopener`);
    }
  }
  assert.match(readFileSync(new URL('./public/list.js', import.meta.url), 'utf8'), /a\.target = '_blank'/, 'a shared list opens its links in a new tab');
});

test('the privacy policy says how to end Seymour\'s access at every cloud Seymour syncs to', () => {
  const policy = page('privacy');
  const at = policy.indexOf('id="end-access"');
  assert.ok(at > 0);
  const part = policy.slice(at, policy.indexOf('<h2', at));
  for (const p of ['Google Drive', 'OneDrive', 'Dropbox', 'Box', 'A folder on your computer']) assert.ok(part.includes(`<strong>${p}`), `it covers ${p}`);
});

test('no link on a page or in the app leads nowhere: help pages and their headings, the policies, and Settings groups (December 10)', async () => {
  const { GROUPS } = await import('./settings-list.js');
  const ids = (/** @type {string} */ html) => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const helpIds = Object.fromEntries(helpPages.map((n) => [n, ids(help(n))]));
  const pageIds = Object.fromEntries(['privacy', 'terms', 'about', 'beta', 'welcome'].map((n) => [n, ids(page(n))]));
  /** @param {string} where @param {string} src */
  const check = (where, src) => {
    for (const m of src.matchAll(/href=["'`{]+\/help\/([a-z-]*)(?:#([a-z-]+))?["'`]/g)) {
      const to = m[1] || 'index';
      assert.ok(helpPages.includes(to), `${where} links /help/${m[1]}, a page that exists`);
      if (m[2]) assert.ok(helpIds[to].has(m[2]), `${where} links /help/${m[1]}#${m[2]}, a heading that exists`);
    }
    for (const m of src.matchAll(/href=["'`{]+\/(privacy|terms|about|beta)(?:#([a-z-]+))?["'`]/g)) {
      if (m[2]) assert.ok(pageIds[m[1]].has(m[2]), `${where} links /${m[1]}#${m[2]}, a heading that exists`);
    }
    for (const m of src.matchAll(/['"`]\/settings\/([a-z]+)['"`]/g)) assert.ok(GROUPS.includes(m[1]), `${where} links /settings/${m[1]}, a group that exists`);
  };
  for (const name of ['privacy', 'terms', 'about', 'beta', 'welcome']) check(name, page(name));
  for (const name of helpPages) check(`help/${name}`, help(name));
  const walk = (/** @type {URL} */ dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'public' || e.name === 'catalog' ? [] : walk(new URL(`${e.name}/`, dir))) : /\.jsx?$/.test(e.name) && !e.name.endsWith('.test.js') ? [new URL(e.name, dir)] : []));
  for (const file of walk(new URL('./', import.meta.url))) check(file.pathname.split('/app/')[1], readFileSync(file, 'utf8'));
});

test('every help and policy page ends with the same footer: the app, help, what\'s new, the feedback form and the policies (December 10)', () => {
  const pages = [...['privacy', 'terms', 'about', 'beta', 'welcome', 'credits'].map((n) => [n, page(n)]), ...helpPages.map((n) => [`help/${n}`, help(n)])];
  for (const [name, html] of pages) {
    const foot = html.match(/<footer>([\s\S]*?)<\/footer>/)?.[1] ?? '';
    for (const to of [name === 'welcome' ? '/home' : '/', '/help/', '/blog/', '/help/whats-new', '/feedback', '/about', '/privacy', '/terms']) assert.ok(foot.includes(`href="${to}"`), `${name}'s footer links ${to}`);
    assert.doesNotMatch(foot, /mailto:|tel:/, `${name}'s footer offers the form, not an email address or a phone number`);
  }
});
