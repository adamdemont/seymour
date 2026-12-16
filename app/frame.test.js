// The frame built, in Chromium, under the real security headers
// (security/csp.js), served as the Worker serves it: any address that isn't a
// file gets the frame's page. Its library is schema version 2, seeded through the page with
// changes from the write layer (db/v2/store.js), as the frame's own screens will write.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launch, ENGINE, engineReady } from '../security/browser.js';
import { headers, APP } from '../security/csp.js';
import * as store from '../db/v2/store.js';
import { urlKey } from '../db/v2/links.js';
import { conflictKey } from '../db/v2/conflicts.js';
import { encode } from '../sync/hlc.js';
import { fakeClouds } from '../sync/cloud/fakes.js';
import { sqlite } from '../db/testing.js';
import { zipOf } from '../scripts/zip-testing.js';
import { readZip } from '../core/zip.js';
import { GROUPS } from './settings-list.js';
import { holidaysBetween } from '../core/holidays.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json', '.wasm': 'application/wasm' };
const skip = engineReady() ? false : 'Chromium not found (set SEYMOUR_CHROMIUM)';
/** Skipped in one engine, for a reason in the test setup there rather than in Seymour (the Engines job). @param {string} engine @param {string} why */
const notIn = (engine, why) => (ENGINE === engine ? `${why} (Playwright's ${engine})` : skip);
const AXE = readFileSync(join(root, 'node_modules/axe-core/axe.min.js'), 'utf8');

// Feeds and a page the tests publish on the same origin, so the fetch worker reads them directly.
const site = { productPrice: 49.99, watchV: 0, linksV: 0, items: 3, showMore: 0, broken: false, calendarMoved: false, forumMore: 0, upsMore: 0, boardMore: 0, swBump: 0 };
/** Follows a forum from Forums' Add, every board. @param {any} page @param {string} address */
async function followForumFromAdd(page, address) {
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a forum' }).click();
  await page.fill('dialog[open] input.fr-input', address);
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-forumfound');
  await page.locator('dialog[open] .fr-forumfound button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] .fr-sheet__lead:has-text("Following")');
  await page.locator('dialog[open] button', { hasText: 'Done' }).click();
}
const rss = (/** @type {string} */ title, /** @type {string} */ items) => `<?xml version="1.0"?><rss version="2.0"><channel><title>${title}</title><link>http://example.org/</link>${items}</channel></rss>`;
const SITE = {
  '/__feed.xml': () => rss('Field Notes', Array.from({ length: site.items }, (_, i) => `<item><guid>fn-${i}</guid><title>Field note ${i + 1}</title><link>http://example.org/${i}</link><pubDate>${new Date(Date.now() - i * 3600_000).toUTCString()}</pubDate><description>&lt;p&gt;Note ${i + 1}&lt;/p&gt;</description></item>`).join('')),
  '/__pod.xml': () => rss('The Quiet Hour', '<item><guid>q1</guid><title>Episode one</title><enclosure url="http://example.org/e1.mp3" type="audio/mpeg" length="1000"/></item>'),
  '/__other.xml': () => rss('Plain Words', '<item><guid>p1</guid><title>On short sentences</title></item>'),
  '/__pod-quiet.xml': () => rss('Slow Radio', ''),
};

function serveDist() {
  const app = headers(APP);
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname in SITE) {
      if (site.broken && url.pathname === '/__feed.xml') { res.writeHead(500); res.end(); return; }
      res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'no-store' });
      res.end(SITE[/** @type {keyof typeof SITE} */ (url.pathname)]());
      return;
    }
    // An article's page, whole, for the reader to fetch; a site that refuses.
    if (url.pathname.startsWith('/__article/')) {
      const paras = Array.from({ length: 40 }, (_, i) => `<p>Paragraph ${i + 1} of the whole article, long enough that Readability takes this page for an article and keeps every word of it in the text.</p>`).join('');
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<!doctype html><html><head><title>Dark skies</title></head><body><nav><a href="/">Home</a></nav><article><h1>Dark skies</h1>${paras}</article><footer>Footer</footer><script>window.ran = true</script><script src="/__nothing.js"></script></body></html>`);
      return;
    }
    // A few seconds of quiet, for the player.
    if (url.pathname.startsWith('/__audio/')) {
      const seconds = Number(url.pathname.split('/')[2]) || 4;
      const rate = 8000;
      const data = Buffer.alloc(seconds * rate, 128);
      const head = Buffer.alloc(44);
      head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVE', 8); head.write('fmt ', 12);
      head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate, 28);
      head.writeUInt16LE(1, 32); head.writeUInt16LE(8, 34); head.write('data', 36); head.writeUInt32LE(data.length, 40);
      const all = Buffer.concat([head, data]);
      // Ranges, as podcast hosts serve them, so the player can seek.
      const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '');
      if (range) {
        const from = Number(range[1]);
        const to = range[2] ? Math.min(Number(range[2]), all.length - 1) : all.length - 1;
        res.writeHead(206, { 'content-type': 'audio/wav', 'content-range': `bytes ${from}-${to}/${all.length}`, 'content-length': String(to - from + 1), 'accept-ranges': 'bytes', 'cache-control': 'no-store' });
        res.end(all.subarray(from, to + 1));
        return;
      }
      res.writeHead(200, { 'content-type': 'audio/wav', 'content-length': String(all.length), 'accept-ranges': 'bytes', 'cache-control': 'no-store' });
      res.end(all);
      return;
    }
    // A show's feed, the open index's answer about it, and an episode's page.
    if (url.pathname === '/__show.xml' || url.pathname === '/api/svc/podcastIndex/search' || url.pathname === '/__episode') {
      const here = `http://${req.headers.host}`;
      if (url.pathname === '/__show.xml') {
        res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'no-store' });
        // site.showMore: new episodes since, minutes old, for checks that bring something new.
        const fresh = Array.from({ length: site.showMore }, (_, i) => `<item><guid>nsr-new-${i + 1}</guid><title>Night sky new ${i + 1}</title><pubDate>${new Date(Date.now() - (site.showMore - i) * 60_000).toUTCString()}</pubDate><enclosure url="${here}/__audio/20" type="audio/wav" length="160044"/></item>`);
        res.end(rss('Night Sky Radio', [...fresh.reverse(), ...[1, 2, 3].map((n) => `<item><guid>nsr-${n}</guid><title>Night sky ${n}</title><pubDate>${new Date(Date.now() - n * DAY).toUTCString()}</pubDate><enclosure url="${here}/__audio/20" type="audio/wav" length="160044"/></item>`)].join('')));
        return;
      }
      if (url.pathname === '/__episode') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        res.end(`<!doctype html><html><head><title>Comets | Night Sky Radio</title><meta property="og:title" content="Comets, up close"><meta property="og:site_name" content="Night Sky Radio"><meta property="og:description" content="Where comets come from."><meta property="og:audio" content="/__audio/12"><link rel="alternate" type="application/rss+xml" title="Night Sky Radio" href="/__show.xml"></head><body><h1>Comets</h1></body></html>`);
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ feeds: url.searchParams.get('q')?.toLowerCase().includes('night') ? [{ id: 1, title: 'Night Sky Radio', url: `${here}/__show.xml`, author: 'Ana Ruiz', image: null, episodeCount: 3 }] : [] }));
      return;
    }
    // Watchlist (December 15): TVmaze's and Wikidata's answers, as the relay trims them, around today.
    if (url.pathname.startsWith('/api/svc/titles/')) {
      const q = url.pathname.slice('/api/svc/titles/'.length);
      const day = (/** @type {number} */ n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
      const ep = (/** @type {number} */ id, /** @type {number} */ season, /** @type {number} */ number, /** @type {string} */ name, /** @type {number} */ from) => ({ id, season, number, name, airdate: day(from), runtime: 50 });
      const keepers = { type: 'tv', id: 7, name: 'The Lighthouse Keepers', year: '2023', premiered: '2023-01-04', ended: null, status: 'Returning', network: 'PBS', runtime: 50, imdb: 'tt0000007', site: null,
        summary: 'Three families keep one light on a rock.', episodes: [ep(71, 1, 1, 'The Long Night', -400), ep(72, 1, 2, 'Low Tide', -393), ep(81, 2, 1, 'Northbound', -14), ep(82, 2, 2, 'Salt', -7), ep(83, 2, 3, 'Fog Signal', 3)] };
      const quiet = { type: 'movie', id: 'Q603', name: 'Quiet Water', description: '2026 film by Ana Ruiz', releases: [{ date: day(10), country: 'US' }], runtime: 104, imdb: 'tt0000603', site: null, wikipedia: 'Quiet_Water' };
      const words = url.searchParams.get('q') ?? '';
      const answers = /** @type {Record<string, any>} */ ({
        search: { shows: /keep/i.test(words) ? [{ type: 'tv', id: 7, name: 'The Lighthouse Keepers', year: '2023', network: 'PBS', status: 'Returning' }] : [],
          movies: /quiet/i.test(words) ? [{ type: 'movie', id: 'Q603', name: 'Quiet Water', year: '2026', note: '2026 film by Ana Ruiz' }] : [], partial: false },
        show: keepers,
        movie: quiet,
      });
      site.titlesAsked = (site.titlesAsked ?? 0) + 1;
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(answers[q] ?? {}));
      return;
    }
    // Civic (December 16): members of Congress for a state and district, as the relay trims them.
    if (url.pathname === '/api/svc/places/officials') {
      site.civicAsked = [...(site.civicAsked ?? []), String(url.searchParams)];
      const m = (/** @type {string} */ name, /** @type {any} */ more) => ({ name, party: 'Independent', termEnd: '2029-01-03', website: 'https://example.senate.gov/', pressFeed: `http://${req.headers.host}/__feed.xml`, contactForm: 'https://example.senate.gov/contact', phone: '202-224-0000', office: '1 Senate Office Building', ...more });
      const fourteen = url.searchParams.get('district') === '14';
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ state: 'Florida', senators: [m('Ana Whitcomb', { title: 'Senator', chamber: 'Senate', rank: 'senior' }), m('Miles Okafor', { title: 'Senator', chamber: 'Senate', rank: 'junior', termEnd: '2031-01-03' })],
        district: url.searchParams.get('district') ? { asked: `FL-${url.searchParams.get('district')}`, name: fourteen ? "Florida's 14th Congressional District" : null, found: fourteen, representative: fourteen ? m('Dana Ruiz', { title: 'Representative', chamber: 'House', termEnd: '2027-01-03', pressFeed: null }) : null } : null,
        delegates: [], credit: 'x' }));
      return;
    }
    // Recalls (December 16): NHTSA's and CPSC's answers, as the relay trims them.
    if (url.pathname.startsWith('/api/svc/recalls/')) {
      const q = url.pathname.slice('/api/svc/recalls/'.length);
      site.recallsAsked = [...(site.recallsAsked ?? []), `${q}?${url.searchParams}`];
      const heater = { id: 9001, number: '27041', date: '2026-12-10', title: 'Hearthwell Recalls Ceramic Space Heaters Due to Fire Hazard', description: 'This recall involves ceramic space heaters.',
        url: 'https://www.cpsc.gov/Recalls/2027/Hearthwell-Recalls-Heaters', products: [{ name: 'Hearthwell ceramic space heater', model: 'HW-1500C and HW-1500D', units: 'About 210,000' }],
        makers: ['Hearthwell Inc.'], sellers: [], hazard: 'The heater can overheat, posing a fire hazard.', remedy: 'Stop using it and contact Hearthwell for a free repair kit.', options: ['Repair'] };
      const answers = /** @type {Record<string, any>} */ ({
        vehicle: { recalls: url.searchParams.get('make') === 'Example' ? [{ campaign: '21V123000', date: '2021-02-15', component: 'ELECTRICAL SYSTEM', summary: 'A wire under the seat may chafe.', consequence: 'A fire may start.',
          remedy: 'Dealers will add a cover, free of charge.', parkIt: false, parkOutside: true, url: 'https://www.nhtsa.gov/recalls?nhtsaId=21V123000' }] : [] },
        products: { recalls: /hearthwell/i.test(url.searchParams.get('brand') ?? '') ? [heater] : [], partial: false },
        recent: { recalls: [{ ...heater, id: 9002, number: '27050', title: 'Ridgeway Recalls Children’s Bike Helmets', url: 'https://www.cpsc.gov/Recalls/2027/Ridgeway' }], partial: false },
      });
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(answers[q] ?? {}));
      return;
    }
    // A YouTube channel's feed, and the relay's answer about its videos' lengths.
    if (url.pathname === '/__watch.html') {
      // A page with no feed (6.10), that changes when the test says.
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<!doctype html><html lang="en"><head><title>Library hours</title></head><body><nav><a href="/">Home</a></nav><main><article><h1>Library hours</h1>
        <p>The branch is open Monday to Friday, nine in the morning to five in the evening, every week of the year.</p>
        <p>It is closed on public holidays, and the book drop stays open for returns at any hour of the day.</p>
        ${site.watchV ? '<p>New this month: late nights on Thursdays, until nine, with homework help for students.</p>' : ''}
        <p>Ask at the front desk about meeting rooms, which can be booked a week ahead by anyone with a card.</p></article></main></body></html>`);
      return;
    }
    if (url.pathname === '/__links.html') {
      // A page with no feed, but a list of notices on it (6.10), that grows when the test says; a menu and a footer to pass over.
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<!doctype html><html lang="en"><head><title>Town notices</title></head><body>
        <header><nav class="menu-main"><ul><li><a href="/">Home</a></li><li><a href="/about">About the town</a></li><li><a href="/contact">Contact the clerk</a></li><li><a href="/services">Town services and permits</a></li></ul></nav></header>
        <main><h1>Town notices</h1><ul class="notices">
        ${site.linksV ? '<li><h2><a href="/notices/road-closure">Road closure on Elm Street next Tuesday</a></h2><p>Crews will repave the street from eight in the morning until four.</p></li>' : ''}
        <li><h2><a href="/notices/leaves">Leaf collection starts in November</a></h2><p>Bag the leaves and leave them at the curb by seven on your day.</p></li>
        <li><h2><a href="/notices/budget">The budget hearing moves to the library</a></h2><p><time datetime="2026-11-10T18:00:00Z">November 10</time>, in the community room, open to everyone.</p></li>
        <li><h2><a href="/notices/water">Water meter readings this week</a></h2><p>Readers will visit homes on the east side of the river.</p><p>By <a href="/people/clerk">the clerk</a> in <a href="/topics/water">Water</a> and <a href="/topics/homes">Homes</a>, <a href="/notices/water#comments">2 comments</a></p></li>
        </ul></main>
        <footer class="site-footer"><a href="/privacy">Privacy policy for the town site</a> <a href="/terms">Terms of use for the town site</a> <a href="/access">Accessibility statement for the town</a></footer></body></html>`);
      return;
    }
    if (url.pathname === '/__calendar.ics') {
      // Noon on days from today: a weekly series of three, a one-off that's free, one in Tokyo's time, and one that's past.
      // In this machine's own time (the browser's too), so "tomorrow" is tomorrow here.
      const day = (/** @type {number} */ n, /** @type {number} */ hour = 12) => { const d = new Date(); d.setHours(hour, 0, 0, 0); d.setDate(d.getDate() + n); return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };
      const ev = (/** @type {string} */ uid, /** @type {string} */ title, /** @type {string} */ lines) => `BEGIN:VEVENT\r\nUID:${uid}\r\nSUMMARY:${title}\r\n${lines}END:VEVENT\r\n`;
      res.writeHead(200, { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'no-store' });
      // Once moved, the star party is a day later and the Tokyo event is canceled.
      const moved = Boolean(site.calendarMoved);
      res.end(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:Harbor Astronomy Club\r\n${ev('story', 'Story time', `DTSTART:${day(1)}\r\nDTEND:${day(1, 13)}\r\nLOCATION:Parkside Library\r\nRRULE:FREQ=WEEKLY;COUNT=3\r\n`)}${ev('party', 'Star party', `DTSTART:${day(moved ? 4 : 3, 23)}\r\nDTEND:${day(moved ? 5 : 4, 1)}\r\nLOCATION:Harbor Point\r\nORGANIZER;CN=Harbor Astronomy Club:mailto:club@example.org\r\nDESCRIPTION:Free\\, bring a chair\r\n`)}${ev('tokyo', 'Live from Tokyo', `DTSTART;TZID=Asia/Tokyo:${day(5).slice(0, 8)}T090000\r\nLOCATION:Online\r\n${moved ? 'STATUS:CANCEL\u004cED\r\n' : ''}`)}${ev('sale', 'Old book sale', `DTSTART:${day(-5)}\r\nDTEND:${day(-5, 14)}\r\nLOCATION:Parkside Library\r\n`)}END:VCALENDAR\r\n`);
      return;
    }
    if (url.pathname === '/__event-page') {
      const start = new Date(Date.now() + 86_400_000);
      start.setUTCHours(23, 30, 0, 0);
      const ld = { '@context': 'https://schema.org', '@type': 'MusicEvent', name: 'Harbor Jazz Night', startDate: start.toISOString(), endDate: new Date(start.getTime() + 2.5 * 3600_000).toISOString(),
        location: { '@type': 'Place', name: 'The Pier Hall', address: '1 Pier Rd, Harbor City' }, offers: { price: '15', priceCurrency: 'USD' }, organizer: { name: 'Harbor Arts' }, description: 'Live jazz by the water.' };
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<!doctype html><html><head><title>Jazz</title><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body><h1>Harbor Jazz Night</h1><a href="/__calendar.ics">Subscribe to our calendar</a></body></html>`);
      return;
    }
    if (url.pathname === '/__channel.xml') {
      const entry = (/** @type {string} */ id, /** @type {string} */ title, /** @type {number} */ ago) => `<entry><id>yt:video:${id}</id><yt:videoId>${id}</yt:videoId><title>${title}</title><link rel="alternate" href="https://www.youtube.com/watch?v=${id}"/><published>${new Date(Date.now() - ago).toISOString()}</published><media:group><media:description>About ${title}.</media:description></media:group></entry>`;
      res.writeHead(200, { 'content-type': 'application/atom+xml; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/"><title>Backyard Astronomy</title><link rel="alternate" href="https://www.youtube.com/channel/UCxyz"/>${entry('vid00000001', 'Finding Andromeda', 3600_000)}${entry('vid00000002', 'Cleaning a mirror', 2 * 3600_000)}${entry('vid00000003', 'Quick tip', 3 * 3600_000)}</feed>`);
      return;
    }
    // The relay's settings: Dropbox is set up (R14's tests sign in to a stand-in for it).
    if (url.pathname === '/api/config') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ dropbox: { appKey: 'dbx-test', ready: true }, google: null, microsoft: null }));
      return;
    }
    if (url.pathname === '/api/svc/marginalia/search') {
      const here = `http://${req.headers.host}`;
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      const q = url.searchParams.get('q')?.toLowerCase() ?? '';
      res.end(JSON.stringify({ results: q.includes('field') ? [{ url: `${here}/__site`, title: 'Field Notes', description: 'Notes from the field' }]
        : q.includes('library') ? [{ url: `${here}/__library`, title: 'Parkside Library', description: 'Events at the library' }] : [] }));
      return;
    }
    if (url.pathname === '/api/svc/youtube/playlists') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ playlists: url.searchParams.get('channel') === 'UCbackyard0000000000000000' ? [{ id: 'PLbackyard00000001', title: 'Star parties', count: 3, image: null }] : [] }));
      return;
    }
    if (url.pathname === '/api/svc/youtube/list') {
      const at = (/** @type {number} */ h) => Date.now() - h * 3600_000;
      const v = (/** @type {string} */ id, /** @type {string} */ title, /** @type {number} */ hours, /** @type {number} */ duration) => ({ id, title, description: `About ${title}.`, publishedAt: at(hours), image: null, channel: 'Backyard Astronomy', duration, kind: null });
      const known = url.searchParams.get('playlist') === 'UUbackyard0000000000000000';
      const older = url.searchParams.get('page') === 'P2';
      res.writeHead(known ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(!known ? '{"error":"not_found"}' : JSON.stringify(older
        ? { videos: [v('vid00000006', 'My first telescope', 400, 300)], next: null, total: 6 }
        : { videos: [v('vid00000001', 'Finding Andromeda', 1, 100), v('vid00000002', 'Cleaning a mirror', 2, 600), v('vid00000003', 'Quick tip', 3, 45), v('vid00000004', 'Saturn tonight', 50, 900), v('vid00000005', 'Comet season', 90, 1200)], next: 'P2', total: 6 }));
      return;
    }
    if (url.pathname === '/api/svc/youtube/channel') {
      const known = url.searchParams.get('handle')?.toLowerCase() === '@backyardastronomy' || url.searchParams.get('video') === 'vid00000001';
      res.writeHead(known ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(known ? JSON.stringify({ channelId: 'UCbackyard0000000000000000', title: 'Backyard Astronomy', image: null }) : '{"error":"not_found"}');
      return;
    }
    if (url.pathname === '/api/svc/dearrow/branding') {
      // DeArrow's answer for each prefix asked (relay/src/ajay.js): one video rewritten, one left as it was.
      site.dearrowAsked = [...(site.dearrowAsked ?? []), ...(url.searchParams.get('prefixes') ?? '').split(',')];
      const one = { vidbrand001: { titles: [{ title: 'How a >NASA mirror is polished', original: false, votes: 4 }], thumbnails: [{ timestamp: 12, original: false, votes: 2 }] },
        vidbrand002: { titles: [{ title: 'Its own title stands', original: true, votes: 5 }], thumbnails: [{ original: true, votes: 1 }] } };
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(Object.fromEntries((url.searchParams.get('prefixes') ?? '').split(',').filter(Boolean).map((p) => [p, one]))));
      return;
    }
    if (url.pathname === '/api/svc/sponsorblock/segments') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify([{ videoID: 'vidsponsor1', segments: [{ category: 'sponsor', segment: [30, 50], UUID: 'x' }, { category: 'intro', segment: [0, 5], UUID: 'y' }] }]));
      return;
    }
    if (url.pathname === '/api/svc/youtube/videos') {
      const lengths = /** @type {Record<string, number>} */ ({ vid00000001: 100, vid00000002: 600, vid00000003: 45 });
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      // full=1 (the 30-day refresh, app/platform-refresh.js): every video is still there, and
      // the one marked gone isn't.
      const full = url.searchParams.get('full') === '1';
      res.end(JSON.stringify({ videos: (url.searchParams.get('ids') ?? '').split(',').filter((id) => (full ? id !== 'vidgone0001' : lengths[id]))
        .map((id) => ({ id, ...(lengths[id] ? { duration: lengths[id] } : {}), kind: null })) }));
      return;
    }
    if (url.pathname === '/__chapters.json') {
      res.writeHead(200, { 'content-type': 'application/json+chapters', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ version: '1.2.0', chapters: [{ startTime: 0, title: 'Welcome' }, { startTime: 10, title: 'Owls at dusk' }, { startTime: 20, title: 'Your questions' }] }));
      return;
    }
    if (url.pathname === '/__transcript.vtt') {
      res.writeHead(200, { 'content-type': 'text/vtt', 'cache-control': 'no-store' });
      res.end('WEBVTT\n\n00:00:01.000 --> 00:00:05.000\n<v Ana>Welcome to the quiet hour.\n\n00:00:11.000 --> 00:00:15.000\n<v Sam>The barn owl hunts at dusk.\n\n00:00:21.000 --> 00:00:25.000\n<v Ana>Now, your questions about nesting.');
      return;
    }
    if (url.pathname === '/__blocked') { res.writeHead(403); res.end(); return; }
    // A blog post that names its blog's feed, and that feed, which lists the post too.
    if (url.pathname === '/__post' || url.pathname === '/__blog.xml') {
      const here = `http://${req.headers.host}`;
      if (url.pathname === '/__blog.xml') {
        res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'no-store' });
        res.end(rss('Night Walks', `<item><guid>nw-1</guid><title>Owls at dusk</title><link>${here}/__post</link><pubDate>${new Date(Date.now() - DAY).toUTCString()}</pubDate></item><item><guid>nw-2</guid><title>Frost on the gate</title><link>${here}/__frost</link><pubDate>${new Date(Date.now() - 2 * DAY).toUTCString()}</pubDate></item>`));
        return;
      }
      const paras = Array.from({ length: 30 }, (_, i) => `<p>Owl paragraph ${i + 1}: the barn owl hunts along the hedge at dusk, quartering the field low and slow, and the whole walk is spent waiting for it.</p>`).join('');
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<!doctype html><html><head><title>Owls at dusk</title><meta property="og:site_name" content="Night Walks"><meta name="author" content="Kit Marsh"><link rel="alternate" type="application/rss+xml" title="Night Walks" href="/__blog.xml"></head><body><article><h1>Owls at dusk</h1>${paras}</article></body></html>`);
      return;
    }
    // Updates (December 16): a status page's incident history (Statuspage's form) and a project's releases.
    if (url.pathname === '/history.atom') {
      const here = `http://${req.headers.host}`;
      const iso = (/** @type {number} */ ago) => new Date(Date.now() - ago).toISOString();
      const open = site.statusResolved
        ? '&lt;p&gt;&lt;small&gt;Dec 16&lt;/small&gt;&lt;br&gt;&lt;strong&gt;Resolved&lt;/strong&gt; - Sync is back to normal.&lt;/p&gt;&lt;p&gt;&lt;strong&gt;Identified&lt;/strong&gt; - A storage cluster is overloaded.&lt;/p&gt;'
        : '&lt;p&gt;&lt;small&gt;Dec 16&lt;/small&gt;&lt;br&gt;&lt;strong&gt;Identified&lt;/strong&gt; - A storage cluster is overloaded. Fix in progress.&lt;/p&gt;&lt;p&gt;&lt;strong&gt;Investigating&lt;/strong&gt; - Some users see delays syncing files.&lt;/p&gt;';
      res.writeHead(200, { 'content-type': 'application/atom+xml; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><id>tag:status.example,2005:/history</id><link rel="alternate" type="text/html" href="${here}/__status"/><title>Example Cloud Status - Incident History</title><updated>${iso(0)}</updated>`
        + `<entry><id>tag:status.example,2005:Incident/2</id><published>${iso(3_600_000)}</published><updated>${iso(site.statusResolved ? 0 : 1_800_000)}</updated><link rel="alternate" type="text/html" href="${here}/__status/incidents/2"/><title>Delays syncing files</title><content type="html">${open}</content></entry>`
        + `<entry><id>tag:status.example,2005:Incident/1</id><published>${iso(5 * DAY)}</published><updated>${iso(5 * DAY)}</updated><link rel="alternate" type="text/html" href="${here}/__status/incidents/1"/><title>Slow sign-in</title><content type="html">&lt;p&gt;&lt;strong&gt;Resolved&lt;/strong&gt; - Fixed.&lt;/p&gt;</content></entry></feed>`);
      return;
    }
    if (url.pathname === '/__status') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end('<!doctype html><html><head><title>Example Cloud Status</title></head><body>All systems operational</body></html>');
      return;
    }
    if (url.pathname === '/__releases.atom') {
      const here = `http://${req.headers.host}`;
      const iso = (/** @type {number} */ ago) => new Date(Date.now() - ago).toISOString();
      res.writeHead(200, { 'content-type': 'application/atom+xml; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><id>tag:code.example,2008:/acme/widget/releases</id><link rel="alternate" type="text/html" href="${here}/__widget/releases"/><title>Release notes from widget</title><updated>${iso(0)}</updated>`
        + `<entry><id>tag:code.example,2008:Release/3</id><updated>${iso(2 * DAY)}</updated><link rel="alternate" type="text/html" href="${here}/__widget/releases/v2.4.1"/><title>v2.4.1</title><content type="html">&lt;h2&gt;Fixes&lt;/h2&gt;&lt;ul&gt;&lt;li&gt;Fixes CVE-2026-40001 in the upload page&lt;/li&gt;&lt;li&gt;Faster start&lt;/li&gt;&lt;/ul&gt;</content></entry>`
        + `<entry><id>tag:code.example,2008:Release/2</id><updated>${iso(20 * DAY)}</updated><link rel="alternate" type="text/html" href="${here}/__widget/releases/v2.4.0"/><title>v2.4.0</title><content type="html">&lt;p&gt;New dashboard.&lt;/p&gt;</content></entry>`
        + `<entry><id>tag:code.example,2008:Release/1</id><updated>${iso(40 * DAY)}</updated><link rel="alternate" type="text/html" href="${here}/__widget/releases/v2.3.0"/><title>v2.3.0</title><content type="html">&lt;p&gt;Smaller.&lt;/p&gt;</content></entry></feed>`);
      return;
    }
    if (url.pathname === '/__civic') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end('<!doctype html><html><head><title>Redmond, WA - Official Website</title></head><body><a href="/__civic/news">News</a></body></html>');
      return;
    }
    if (url.pathname === '/RSSFeed.aspx' && url.searchParams.get('ModID') === '58') {
      // A CivicPlus city's calendar RSS: its dates and times in its own elements.
      const d = new Date(Date.now() + 3 * 86_400_000);
      const day = d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
      res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<?xml version="1.0"?><rss version="2.0" xmlns:calendarEvent="https://www.civicplus.com/Calendar"><channel><title>Redmond, WA - Calendar</title><link>http://example.org/Calendar.aspx</link><item><title>Committee of the Whole</title><link>http://example.org/Calendar.aspx?EID=1</link><guid isPermaLink="false">c-1</guid><description>&lt;strong&gt;Event date:&lt;/strong&gt; ${day}</description><calendarEvent:EventDates> ${day} </calendarEvent:EventDates><calendarEvent:EventTimes>04:30 PM - 05:30 PM</calendarEvent:EventTimes><calendarEvent:Location>Redmond, WA 98052</calendarEvent:Location></item></channel></rss>`);
      return;
    }
    if (url.pathname === '/__venue' || url.pathname === '/__arena' || url.pathname === '/__hall') {
      // A stadium whose events feed its page names, and an arena and a hall on The Events Calendar (WordPress).
      const arena = url.pathname !== '/__venue';
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<!doctype html><html><head><title>${({ '/__venue': 'Harbor Coliseum', '/__arena': 'Harbor Arena', '/__hall': 'Harbor Hall' })[url.pathname]}</title><link rel="alternate" type="application/rss+xml" title="Feed" href="${url.pathname}/feed/"><link rel="alternate" type="application/rss+xml" title="Events Feed" href="${url.pathname}/events/feed/"></head><body><a href="/__about">About</a></body></html>`);
      return;
    }
    if (['/__venue/events/feed/', '/__arena/events/feed/', '/__hall/events/feed/'].includes(url.pathname)) {
      // The stadium writes each game's day without its year; the arena's and hall's items only in their dates
      // (the hall has no iCal).
      const hall = url.pathname.startsWith('/__hall');
      const arena = !url.pathname.startsWith('/__venue');
      const d = new Date(Date.now() + 10 * 86_400_000);
      const day = d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }).replace(/^(\w+), (\w+) /, '$1, $2. ');
      const item = arena
        ? `<item><title>${hall ? 'Harbor Hall Quartet' : 'Harbor Lights Tour'}</title><link>http://example.org/event/lights/</link><guid isPermaLink="false">http://example.org/?post_type=tribe_events&amp;p=${hall ? 78 : 77}</guid><pubDate>${new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 8)).toUTCString()}</pubDate><description>An evening of songs.</description></item>`
        : `<item><title>Harbor Gulls vs. Bay Herons</title><link>http://example.org/event/gulls/</link><guid isPermaLink="false">http://example.org/?post_type=event&amp;p=12</guid><pubDate>${new Date(Date.now() - 7 * 86_400_000).toUTCString()}</pubDate><description>&lt;p&gt;The Gulls host the Herons on ${day}. Kickoff at 3:15 p.m.&lt;/p&gt;</description></item>`;
      res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<?xml version="1.0"?><rss version="2.0"><channel><title>${hall ? 'Harbor Hall Events' : arena ? 'Harbor Arena Events' : 'Harbor Coliseum Events'}</title><link>http://example.org/</link>${item}</channel></rss>`);
      return;
    }
    if (url.pathname === '/__arena/events/' && url.searchParams.get('ical') === '1') {
      const d = new Date(Date.now() + 12 * 86_400_000);
      const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
      res.writeHead(200, { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Harbor Arena - ECPv6//NONSGML v1.0//EN\r\nX-WR-CALNAME:Harbor Arena\r\nBEGIN:VEVENT\r\nUID:77-arena\r\nDTSTART:${ymd}T030000Z\r\nSUMMARY:Harbor Lights Tour\r\nURL:http://example.org/event/lights/\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`);
      return;
    }
    if (/^\/t\/\d+\.json$/.test(url.pathname)) {
      // A Discourse topic, whole: the first post, then its replies; one answers another, one quotes at length, one is the accepted answer.
      const id = Number(url.pathname.match(/\d+/)?.[0]);
      const n = id === 2 ? 12 + site.upsMore : id === 1 ? 40 + site.forumMore : 7;
      const quote = '<aside class="quote"><blockquote><p>' + 'A UPS buys you minutes, not hours, and the battery wears out in three years or so. '.repeat(5) + '</p></blockquote></aside>';
      const posts = Array.from({ length: n + 1 }, (_, i) => ({
        id: id * 1000 + i, post_number: i + 1, username: i % 4 === 0 ? `member${id}` : `replier${i}`, name: '', post_type: 1,
        created_at: new Date(Date.now() - (n + 2 - i) * 600_000).toISOString(), reply_to_post_number: i === 3 ? 3 : null,
        cooked: i === 0 ? '<p>Is a UPS worth it for a small home server?</p>' : i === 5 ? `${quote}<p>Reply ${i}: agreed.</p>` : `<p>Reply ${i} about power.</p>`,
        like_count: i === 2 ? 4 : 0, accepted_answer: id === 2 && i === 6,
      }));
      const titles = /** @type {Record<number, string>} */ ({ 1: 'What are you backing up to?', 2: 'Is a UPS worth it?', 3: 'Reverse proxy showdown', 9: 'UPS batteries, a year on' });
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ id, title: titles[id] ?? 'Topic', posts_count: n + 1, last_posted_at: posts[n].created_at, post_stream: { posts } }));
      return;
    }
    if (url.pathname === '/latest.json') {
      // A Discourse forum's history: one older page, then no more.
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify(url.searchParams.get('page') === '1' ? { users: [{ id: 3, username: 'oldgrowth' }], topic_list: { topics: [
        { id: 4, title: 'An old backup story', slug: 'old-backup', posts_count: 3, created_at: new Date(Date.now() - 400 * 86_400_000).toISOString(), last_posted_at: new Date(Date.now() - 300 * 86_400_000).toISOString(), posters: [{ user_id: 3, description: 'Original Poster' }] }] } } : { topic_list: { topics: [] } }));
      return;
    }
    if (url.pathname === '/__board/app.php/feed') {
      // A phpBB board's feed of its newest posts, from several threads.
      const here = `http://${req.headers.host}`;
      const post = (/** @type {number} */ t, /** @type {number} */ p, /** @type {string} */ title, /** @type {number} */ hoursAgo) => `<item><title>${title}</title><link>${here}/__board/viewtopic.php?f=3&amp;t=${t}&amp;p=${p}#p${p}</link>`
        + `<guid isPermaLink="false">${here}/__board/viewtopic.php?t=${t}&amp;p=${p}</guid><dc:creator>member${p}</dc:creator><category>Finishing</category><pubDate>${new Date(Date.now() - hoursAgo * 3_600_000).toUTCString()}</pubDate><description>Post ${p} of ${title}</description></item>`;
      res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<?xml version="1.0"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>Woodworkers’ Board</title><link>${here}/__board</link><generator>phpBB</generator>`
        + `${site.boardMore ? post(1, 5, 'Re: Finish for a kitchen table?', 1) : ''}${post(1, 3, 'Re: Finish for a kitchen table?', 5)}${post(2, 4, 'Re: Shop lighting', 6)}${post(1, 2, 'Re: Finish for a kitchen table?', 20)}${post(1, 1, 'Finish for a kitchen table?', 30)}</channel></rss>`);
      return;
    }
    if (url.pathname === '/categories.json') {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ category_list: { categories: [{ id: 5, name: 'Backups', slug: 'backups', topic_count: 31 }, { id: 6, name: 'Hardware', slug: 'hardware', topic_count: 12 },
        { id: 7, name: 'Networking', slug: 'networking', topic_count: 8 }, { id: 8, name: 'Staff', slug: 'staff', read_restricted: true }] } }));
      return;
    }
    if (url.pathname === '/search.json') {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ topics: [{ id: 2, title: 'Is a UPS worth it?', slug: 'topic-2', posts_count: 13, created_at: new Date(Date.now() - 3 * 3_600_000).toISOString() },
        { id: 9, title: 'UPS batteries, a year on', slug: 'topic-9', posts_count: 8, created_at: new Date(Date.now() - 40 * 86_400_000).toISOString() }] }));
      return;
    }
    if (url.pathname === '/__forum') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end('<!doctype html><html><head><title>Self-Hosted Forum</title><link rel="alternate" type="application/rss+xml" title="Latest topics" href="/__forum/latest.rss"></head><body><h1>Self-Hosted Forum</h1></body></html>');
      return;
    }
    if (url.pathname === '/__nofeed') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end('<!doctype html><html><head><title>A plain page</title></head><body><p>Nothing to follow here.</p></body></html>');
      return;
    }
    if (url.pathname === '/__hn.rss') {
      res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'no-store' });
      res.end(rss('Hacker News: Front Page', `<item><title>A tiny web server in C</title><link>https://tinyserver.example/</link><guid isPermaLink="false">https://news.ycombinator.com/item?id=101</guid><pubDate>${new Date(Date.now() - 3_600_000).toUTCString()}</pubDate><comments>https://news.ycombinator.com/item?id=101</comments><description>&lt;a href="https://news.ycombinator.com/item?id=101"&gt;Comments&lt;/a&gt;</description></item>`));
      return;
    }
    if (url.pathname === '/__tile.png') {
      res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' });
      res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64'));
      return;
    }
    if (url.pathname === '/@ada.rss') {
      // A Mastodon account's feed: its posts with their pictures, descriptions and hashtags.
      const here = `http://${req.headers.host}`;
      const pic = (/** @type {string} */ alt) => `<media:content url="${here}/__tile.png?${encodeURIComponent(alt || 'none')}" type="image/png" medium="image">${alt ? `<media:description type="plain">${alt}</media:description>` : ''}</media:content>`;
      const item = (/** @type {number} */ n, /** @type {string} */ words, /** @type {number} */ hoursAgo, /** @type {string} */ extra) => `<item><guid isPermaLink="true">https://social.example/@ada/${n}</guid>`
        + `<link>https://social.example/@ada/${n}</link><pubDate>${new Date(Date.now() - hoursAgo * 3_600_000).toUTCString()}</pubDate><description>&lt;p&gt;${words}&lt;/p&gt;</description>${extra}</item>`;
      res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<?xml version="1.0"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>Ada</title><link>https://social.example/@ada</link><description>Public posts from @ada@social.example</description>`
        + item(3, 'Tiles at dawn on the stairway #Lisbon', 1, `${pic('Blue and white tiles on a stairway')}${pic('')}<category>lisbon</category>`)
        + item(2, 'Story time is back on Saturdays at 10.', 3, '')
        + item(1, 'Sunlight through the tram window this morning.', 26, `${pic('A yellow tram in low sun')}`)
        + '</channel></rss>');
      return;
    }
    if (url.pathname === '/__forum/latest.rss') {
      const here = `http://${req.headers.host}`;
      // A Discourse forum's latest topics, each with its reply count and board.
      const topic = (/** @type {number} */ id, /** @type {string} */ title, /** @type {string} */ board, /** @type {number} */ replies, /** @type {number} */ hoursAgo) => `<item><title>${title}</title>`
        + `<link>${here}/t/topic-${id}/${id}</link><guid isPermaLink="false">forum.example-topic-${id}</guid><dc:creator>member${id}</dc:creator><category>${board}</category>`
        + `<pubDate>${new Date(Date.now() - hoursAgo * 3_600_000).toUTCString()}</pubDate><slash:comments>${replies}</slash:comments><description>First post of ${title}</description></item>`;
      res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<?xml version="1.0"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:slash="http://purl.org/rss/1.0/modules/slash/"><channel><title>Self-Hosted Forum - Latest topics</title><link>${here}/__forum</link><generator>Discourse</generator>`
        + `${topic(1, 'What are you backing up to?', 'Backups', 40 + site.forumMore, 1)}${topic(2, 'Is a UPS worth it?', 'Hardware', 12 + site.upsMore, 3)}${topic(3, 'Reverse proxy showdown', 'Networking', 7, 30)}</channel></rss>`);
      return;
    }
    if (url.pathname === '/__city') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end('<!doctype html><html><body><a href="/__city/event-calendar">City Event Calendar</a></body></html>');
      return;
    }
    if (url.pathname === '/__city/event-calendar') {
      // The calendar embedded the way Trumba's are, with no link to its file.
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end('<!doctype html><html><body><div id="cal"></div><script src="https://www.trumba.com/scripts/spuds.js"></script><script>$Trumba.addSpud({ webName: "harborcity-city-wide", spudType: "main" });</script></body></html>');
      return;
    }
    if (url.pathname === '/__branch') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end('<!doctype html><html><head><title>Parkside Branch</title></head><body><a href="/__branch-events">What\'s on</a> <a href="/__about">About us</a></body></html>');
      return;
    }
    if (url.pathname === '/__branch-events') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end('<!doctype html><html><body><h1>Events</h1><a href="/__calendar.ics?branch=1">Subscribe in your calendar</a></body></html>');
      return;
    }
    // Where an event is, and its weather (7.1.1, 7.2.8): Tampa, and a mild, partly cloudy fortnight.
    if (url.pathname === '/api/svc/places/locate') {
      site.located = (site.located ?? 0) + 1;
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify((url.searchParams.get('q') ?? '').toLowerCase().includes('nowhere') ? { lat: null, lon: null, credit: null } : { lat: 27.95, lon: -82.46, credit: '© OpenStreetMap contributors' }));
      return;
    }
    if (url.pathname === '/api/svc/weather') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      const start = Math.floor(Date.now() / 3600_000) * 3600_000;
      res.end(JSON.stringify({ updated: start, credit: 'MET Norway (CC BY 4.0)', series: Array.from({ length: 240 }, (_, i) => ({ at: start + i * 3600_000, temp: 18, symbol: 'partlycloudy_day', rain: 0 })) }));
      return;
    }
    // My places and Weather's warnings (December 11): Fort Myers by name, and one advisory there.
    if (url.pathname === '/api/svc/places/find') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ credit: '© OpenStreetMap contributors', results: url.searchParams.get('q') === 'Nowhere' ? []
        : [{ name: 'Fort Myers', label: 'Fort Myers, Florida, US', lat: 26.64, lon: -81.87, country: 'US' }, { name: 'London', label: 'London, England, United Kingdom', lat: 51.51, lon: -0.13, country: 'GB' }] }));
      return;
    }
    if (url.pathname === '/api/svc/weather/alerts') {
      site.alertsAsked = (site.alertsAsked ?? 0) + 1;
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ credit: 'US National Weather Service', alerts: [{ id: 'a1', event: 'Coastal Flood Advisory', severity: 'Moderate', urgency: 'Expected', headline: 'Coastal Flood Advisory until 4 AM', description: 'Up to one foot of water.', instruction: 'Move valuables to higher ground.', area: 'Coastal Lee', sender: 'NWS Tampa Bay', onset: Date.now() - 3600_000, ends: Date.now() + 36_000_000 }] }));
      return;
    }
    // Jobs (December 11): Acme's Greenhouse board, three open jobs; no board called nobody.
    if (url.pathname === '/api/svc/jobs/board') {
      const org = url.searchParams.get('org');
      if (org !== 'acme') { res.writeHead(404, { 'content-type': 'application/json' }); res.end('{"error":"not_found"}'); return; }
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      const now = Date.now();
      res.end(JSON.stringify({ company: 'Acme Rockets', credit: 'Greenhouse', jobs: [
        ...(site.moreJobs ? [{ id: '4', title: 'Staff Engineer', where: 'Remote', kind: 'remote', team: 'Platform', pay: null, type: null, posted: now, url: 'https://example.com/jobs/4' }] : []),
        { id: '3', title: 'Product Designer', where: 'New York, NY', kind: 'hybrid', team: 'Design', pay: null, type: null, posted: now - 3600_000, url: 'https://example.com/jobs/3' },
        { id: '2', title: 'Senior Engineer', where: 'Remote - US', kind: 'remote', team: 'Platform', pay: '$150K – $180K', type: 'Full-time', posted: now - 2 * 86_400_000, url: 'https://example.com/jobs/2' },
        { id: '1', title: 'Support Engineer', where: 'Austin, TX', kind: null, team: 'Support', pay: null, type: null, posted: now - 40 * 86_400_000, url: 'https://example.com/jobs/1' },
      ] }));
      return;
    }
    if (url.pathname === '/api/svc/places/search') {
      const here = `http://${req.headers.host}`;
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      const q = url.searchParams.get('q')?.toLowerCase() ?? '';
      res.end(JSON.stringify({ credit: '© OpenStreetMap contributors', results: q.includes('library')
        ? [{ name: 'Parkside Branch', url: `${here}/__branch`, kind: 'library', where: 'Harbor City' }]
        : q === 'harbor city' ? [{ name: 'Harbor City', url: `${here}/__city`, kind: 'city', where: 'Washington, US' }]
        : q === 'redmond' ? [{ name: 'Redmond', url: `${here}/__civic`, kind: 'city', where: 'Washington, US' }]
        : q.includes('coliseum') ? [{ name: 'Harbor Coliseum', url: `${here}/__venue`, kind: 'stadium', where: 'Harbor City' }]
        : q.includes('arena') ? [{ name: 'Harbor Arena', url: `${here}/__arena`, kind: 'arena', where: 'Harbor City' }]
        : q.includes('hall') ? [{ name: 'Harbor Hall', url: `${here}/__hall`, kind: 'theatre', where: 'Harbor City' }] : [] }));
      return;
    }
    // Products (December 11): a store's product page publishing its price; one that doesn't.
    if (url.pathname === '/__product') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<!doctype html><html><head><title>Kettle</title><script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', name: 'Copper Kettle', offers: { '@type': 'Offer', price: String(site.productPrice ?? 49.99), priceCurrency: 'USD', availability: 'https://schema.org/InStock' } })}</script></head><body><h1>Copper Kettle</h1></body></html>`);
      return;
    }
    if (url.pathname === '/__noprice') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end('<!doctype html><html><head><title>Kettles</title></head><body><h1>All kettles</h1></body></html>');
      return;
    }
    if (url.pathname === '/__library') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end('<!doctype html><html><head><title>Parkside Library</title></head><body><h1>Events</h1><a href="/__calendar.ics">Subscribe (iCal)</a></body></html>');
      return;
    }
    if (url.pathname === '/__events.rss') {
      // A calendar as RSS, the way Trumba writes it: each item's date at the top of its words.
      const d = new Date(Date.now() + 2 * 86_400_000);
      const words = `${d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}, 8:45&amp;nbsp;&amp;ndash;&amp;nbsp;11am&lt;br/&gt;Green Lake Park`;
      res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'no-store' });
      res.end(`<?xml version="1.0"?><rss version="2.0"><channel><title>City-Wide</title><link>http://example.org/</link><item><guid isPermaLink="false">t1</guid><title>Green Lake Litter Patrol</title><description>${words}</description><link>http://example.org/e/1</link></item></channel></rss>`);
      return;
    }
    if (url.pathname === '/__site') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end('<!doctype html><html><head><title>Field Notes</title><link rel="alternate" type="application/rss+xml" href="/__feed.xml"></head><body>Hello</body></html>');
      return;
    }
    let file = normalize(join(dist, decodeURIComponent(url.pathname)));
    if (!file.startsWith(dist)) { res.writeHead(403); res.end(); return; }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file) && existsSync(`${file}.html`)) file = `${file}.html`; // a plain page by its name, as Cloudflare serves it (/list, /beta)
    if (!existsSync(file) && !/\.[a-z0-9]+$/i.test(url.pathname)) file = join(dist, 'index.html');
    if (!existsSync(file)) { res.writeHead(404); res.end('Not found'); return; }
    /** @type {Record<string, string>} */
    const h = { 'content-type': TYPES[/** @type {keyof typeof TYPES} */ (extname(file))] || 'application/octet-stream', 'cache-control': 'no-store' };
    for (const [k, v] of Object.entries(app)) h[k] = k === 'Content-Security-Policy' ? v.replace(/;\s*upgrade-insecure-requests/, '') : v;
    res.writeHead(200, h);
    // A new version of the service worker, when a test asks for one.
    res.end(url.pathname === '/sw.js' && site.swBump ? Buffer.concat([readFileSync(file), Buffer.from(`\n// version ${site.swBump}\n`)]) : readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ origin: `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`, close: () => new Promise((r) => server.close(r)) })));
}

/** @type {any} */ let browser;
/** @type {any} */ let served;
before(async () => {
  if (skip) return;
  if (!existsSync(join(dist, 'index.html'))) execFileSync('node', [join(root, 'scripts/build.mjs')], { stdio: 'inherit' });
  [browser, served] = await Promise.all([launch({ engine: ENGINE }), serveDist()]);
  // Every page in Firefox, the ones tests make for themselves too, is steadied (below).
  if (ENGINE === 'firefox') {
    const make = browser.newContext.bind(browser);
    browser.newContext = async (/** @type {any} */ o) => {
      const c = await make(o);
      const newPage = c.newPage.bind(c);
      c.newPage = async () => steady(await newPage());
      return c;
    };
  }
});
after(async () => { await browser?.close(); await served?.close(); });

/** A fresh browser profile (its own storage, so its own library) at a frame address. */
/**
 * Playwright's Firefox: a page load that hangs under the tests' routing now and then (the
 * reason Firefox runs weekly, not on every change) gets one more try; and since its network
 * seldom goes quiet while screens load in the background, "networkidle" waits for load
 * there. Chromium is untouched.
 * @param {any} page
 */
function steady(page) {
  if (page.steadied) return page;
  page.steadied = true;
  // What the page last wrote reaches the library before it goes: Firefox drops a write still
  // on its way when the page is replaced (a setting changed just before a reload).
  const written = () => Promise.race([
    page.evaluate(() => /** @type {any} */ (window).seymour?.library?.query('home.stats', { since: Date.now() })).catch(() => null),
    new Promise((r) => setTimeout(r, 3000)),
  ]);
  // What "networkidle" gave Chromium's tests, without waiting on a network that never goes
  // quiet: a quiet moment if one comes soon, the library open, and the settings read (the
  // page's own first read of them is ahead of this one in the library's queue).
  const ready = async () => {
    await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
    await page.waitForFunction(() => { const s = /** @type {any} */ (window).seymour; return !s || s.library?.state?.value?.open === true; }, null, { timeout: 10_000 }).catch(() => {});
    await page.evaluate(() => /** @type {any} */ (window).seymour?.library?.query('settings.all')).catch(() => {});
    await page.waitForTimeout(100);
  };
  for (const name of /** @type {const} */ (['goto', 'reload'])) {
    const real = page[name].bind(page);
    const settle = (/** @type {any} */ o) => ({ ...o, waitUntil: o?.waitUntil === 'networkidle' ? 'load' : o?.waitUntil, timeout: o?.timeout ?? 20_000 });
    page[name] = async (/** @type {any[]} */ ...args) => {
      await written();
      const call = () => (name === 'goto' ? real(args[0], settle(args[1])) : real(settle(args[0])));
      let answer;
      try { answer = await call(); } catch (e) {
        if (!/Timeout/i.test(String(/** @type {any} */ (e)?.message))) throw e;
        answer = await call();
      }
      if ((name === 'goto' ? args[1] : args[0])?.waitUntil === 'networkidle') await ready();
      return answer;
    };
  }
  return page;
}

async function open(path = '/', { width = 1280, height = 800, scheme = 'dark', bypassCSP = false, worker = false, touch = false, guide = false, timezoneId = /** @type {string | undefined} */ (undefined) } = {}) {
  // The service worker answers requests the tests' fakes need to see, so it's off unless a test is about it.
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, bypassCSP, serviceWorkers: worker ? 'allow' : 'block', hasTouch: touch, ...(timezoneId ? { timezoneId } : {}) });
  // Getting started and the tips stay away unless a test is about them (app/guide-watch.js, quietGuide).
  if (!guide) await context.addInitScript(() => { try { localStorage.setItem('seymour.quiet', '1'); } catch { /* a page without storage */ } });
  const outside = /** @type {string[]} */ ([]);
  const errors = /** @type {string[]} */ ([]);
  await context.route('**/*', (/** @type {any} */ route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  const said = /** @type {string[]} */ ([]); // warnings too, to say why when the library doesn't open
  page.on('console', (/** @type {any} */ m) => { if (m.type() === 'error') errors.push(m.text()); if (m.type() === 'error' || m.type() === 'warning') said.push(m.text()); });
  page.on('pageerror', (/** @type {any} */ e) => { errors.push(String(e)); said.push(String(e)); });
  // Firefox's network seldom goes quiet for long while screens load in the background; the library opening is what matters.
  await page.goto(served.origin + path, { waitUntil: ENGINE === 'chromium' ? 'networkidle' : 'load' });
  const opened = () => page.waitForFunction(() => /** @type {any} */ (window).seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await opened().catch(async (/** @type {any} */ first) => {
    // Playwright's Firefox now and then leaves a load hanging under the tests' routing: once more.
    if (ENGINE !== 'firefox') throw first;
    await page.reload();
    await opened();
  }).catch((/** @type {any} */ e) => {
    throw new Error(`The library didn't open in ${ENGINE}: ${said.slice(0, 5).join(' | ') || 'nothing logged'}`, { cause: e });
  });
  return { page, context, outside, errors };
}

const NOW = Date.now();
const DAY = 86_400_000;
/** A small library: categories, a tag, three sources in two sections, items in each. */
async function seedChanges() {
  const hobbies = store.addCategory({ name: 'Hobbies', now: NOW });
  const astronomy = store.addCategory({ name: 'Astronomy', parentKey: hobbies.key, now: NOW });
  const local = store.addCategory({ name: 'Local', color: '#3366aa', now: NOW });
  const weekend = store.addTag({ name: 'weekend', now: NOW });
  const blog = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Deep Sky Notes', address: 'https://deepsky.example/feed', format: 'RSS', categoryKey: astronomy.key, now: NOW });
  const plain = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Plain Words', address: 'https://plain.example/feed', format: 'RSS', now: NOW });
  const library = await store.followSource({ section: 'Events', kind: 'Calendar', name: 'Parkside Library', address: 'https://library.example/events.ics', format: 'iCal', categoryKey: local.key, now: NOW });
  const items = await Promise.all([
    store.storeFetched({ key: blog.key, section: 'Articles' }, { externalId: 'a1', title: 'Seeing the Ring Nebula', publishedAt: NOW - 3600_000 }, NOW),
    store.storeFetched({ key: blog.key, section: 'Articles' }, { externalId: 'a2', title: 'Choosing an eyepiece', publishedAt: NOW - 7200_000 }, NOW),
    store.storeFetched({ key: plain.key, section: 'Articles' }, { externalId: 'a3', title: 'On short sentences', publishedAt: NOW - 9000_000 }, NOW),
    store.storeFetched({ key: library.key, section: 'Events' }, { externalId: 'e1', title: 'Star party', publishedAt: NOW - DAY, details: { StartsAt: NOW + 2 * DAY } }, NOW),
  ]);
  return {
    keys: { plain: plain.key, blog: blog.key, a1: items[0].key, a2: items[1].key, a3: items[2].key, e1: items[3].key, weekend: weekend.key, hobbies: hobbies.key },
    changes: [...hobbies.changes, ...astronomy.changes, ...local.changes, ...weekend.changes, ...blog.changes, ...plain.changes, ...library.changes,
      ...items.map((i) => i.change), ...store.tagItem(items[0].key, weekend.key, true, NOW)],
  };
}

/**
 * Waits until an async check in the page is true. page.waitForFunction doesn't wait for a
 * promise: it counts the promise itself as true.
 * @param {any} page @param {(arg: any) => Promise<unknown>} fn @param {any} [arg] @param {{ timeout?: number }} [opts]
 */
async function until(page, fn, arg = null, { timeout = 15_000 } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    if (await page.evaluate(fn, arg)) return;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${String(fn).slice(0, 160)}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** The page's accessibility problems, if any, named for where they were found. @param {any} page @param {string} label */
async function axeFinds(page, label) {
  // Colors are checked as they settle: a row still fading in would read as low contrast.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))));
  await page.addScriptTag({ content: AXE });
  const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
  return r.violations.map((/** @type {any} */ v) => `${label}: ${v.id}: ${v.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`);
}

const entries = (/** @type {any} */ page, /** @type {string} */ sel) => page.locator(sel).evaluateAll((els) => els.map((e) => /** @type {HTMLElement} */ (e).innerText.replace(/\s+/g, ' ').trim()));

test('the frame opens at Today with the spine, the module groups and Settings, under the policy', { skip }, async () => {
  const { page, context, outside, errors } = await open('/');
  assert.equal(new URL(page.url()).pathname, '/home');
  assert.deepEqual(await page.locator('.fr-panel [data-section]').evaluateAll((els) => els.map((e) => e.getAttribute('data-section'))),
    ['home', 'changed', 'search', 'articles', 'forums', 'social', 'podcasts', 'videos', 'events', 'tasks', 'projects', 'saved', 'journal', 'modules', 'settings']);
  assert.equal(await page.locator('.fr-panel a[aria-current="page"]').getAttribute('data-section'), 'home');
  assert.equal(await page.title(), 'Today · Seymour');
  // Seymour's own fonts, from its own address.
  await page.waitForFunction(() => document.fonts.check('600 20px Fraunces') && document.fonts.check('15px "Atkinson Hyperlegible Next"'));
  // A link moves without a reload, and a reload stays.
  await page.locator('.fr-panel a[data-section="journal"]').click();
  assert.equal(new URL(page.url()).pathname, '/journal');
  assert.equal(await page.locator('#fr-title').textContent(), 'Journal');
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.locator('.fr-panel a[aria-current="page"]').getAttribute('data-section'), 'journal');
  assert.deepEqual(errors, []);
  assert.deepEqual(outside, []);
  await context.close();
});

test('the panel counts and lists what the library holds, in all three tabs', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  // Sections: counts, and the categories inside a section (a subcategory rolls up).
  await page.waitForSelector('.fr-panel a[data-section="articles"] .fr-count');
  assert.deepEqual(await entries(page, '.fr-panel a[data-section="articles"], .fr-panel a[data-section="events"]'), ['Articles 3 unread', 'Events 1 coming up this week']);
  // A section's categories start folded, so the panel stays short; Expand opens them (UX review, November 29).
  assert.deepEqual(await entries(page, '.fr-panel .fr-entry--sub'), []);
  await page.locator('.fr-panel button[aria-label="Expand Articles"]').click();
  await page.locator('.fr-panel button[aria-label="Expand Events"]').click();
  assert.deepEqual(await entries(page, '.fr-panel .fr-entry--sub'), ['Hobbies 2 unread', 'Local 1 unread']);
  await page.locator('.fr-panel button[aria-label="Collapse Articles"]').click();
  await page.waitForSelector('.fr-panel button[aria-label="Expand Articles"]');
  assert.deepEqual(await entries(page, '.fr-panel .fr-entry--sub'), ['Local 1 unread']);
  // Taxonomy: the tree, folded until opened; tags; Unfiled.
  await page.locator('.fr-panel [role="tab"]', { hasText: 'Categories' }).click();
  await page.waitForSelector('.fr-panel .fr-tabpanel .fr-entry:has-text("weekend")');
  assert.deepEqual(await entries(page, '.fr-panel .fr-tabpanel .fr-entry'), ['Hobbies 2 unread', 'Local 1 unread', '# weekend 1 unread', 'New category', 'New tag', 'Unfiled 1 unread']);
  await page.locator('.fr-panel button[aria-label="Expand Hobbies"]').click();
  await page.locator('.fr-panel button[aria-label="Expand Astronomy"]').click();
  assert.deepEqual((await entries(page, '.fr-panel .fr-tabpanel .fr-entry')).slice(0, 3), ['Hobbies 2 unread', 'Astronomy 2 unread', 'Articles 2 unread']);
  await page.fill('.fr-panel input[type="search"]', 'loc');
  assert.deepEqual(await entries(page, '.fr-panel .fr-tabpanel .fr-entry'), ['Local 1 unread', 'Events 1 unread']);
  // Feeds: by section, with health; a broken one shows in Needs attention.
  await page.locator('.fr-panel [role="tab"]', { hasText: 'Sources' }).click();
  await page.waitForSelector('.fr-panel .fr-entry--source');
  assert.deepEqual(await entries(page, '.fr-panel .fr-entry--source'), ['Deep Sky Notes , Working 2 unread', 'Plain Words , Working 1 unread', 'Parkside Library , Working 1 unread']);
  assert.equal(await page.locator('.fr-panel .fr-attention').count(), 0);
  await page.evaluate((k) => /** @type {any} */ (window).seymour.library.deviceWrite([{ table: 'Feeds', key: k, values: { Health: 'Broken', ErrorCount: 3 } }]), seed.keys.plain);
  await page.waitForSelector('.fr-panel .fr-status .fr-attention:has-text("1 needs attention")');
  await page.waitForSelector('.fr-panel .fr-entry--source .fr-health--bad');
  assert.equal(await page.locator('.fr-panel .fr-entry--source .fr-health--bad').count(), 1);
  // Reading an item takes it off every count.
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), store.markRead(seed.keys.a1, NOW));
  await page.locator('.fr-panel [role="tab"]', { hasText: 'Sections' }).click();
  await page.waitForSelector('.fr-panel a[data-section="articles"] .fr-count:has-text("2")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('A category, a tag and Unfiled: everything filed there from every section, each section\'s count opening it; the ? sheet describes them', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/home', { bypassCSP: true }); // for the accessibility check
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  // From the panel's Taxonomy tab: a category takes in its subcategory's items.
  await page.locator('.fr-panel [role="tab"]', { hasText: 'Categories' }).click();
  await page.locator('.fr-panel .fr-tabpanel a.fr-entry', { hasText: 'Hobbies' }).first().click();
  await page.waitForSelector('.fr-taxonomy .fr-rows__row');
  assert.equal(await page.locator('#fr-title').innerText(), 'Hobbies');
  assert.equal(await page.locator('.fr-head__sub').innerText(), '2 items, 2 unread');
  assert.deepEqual(await entries(page, '.fr-taxonomy__section'), ['Articles 2 items · 2 unread Open in Articles']);
  assert.equal(await page.locator('.fr-taxonomy .fr-rows__row').count(), 2);
  assert.equal(await page.locator('.fr-soon').count(), 0);
  // ? says what this screen is, not that it's being built.
  await page.keyboard.press('?');
  await page.waitForSelector('dialog[open] #fr-help-title');
  // The descriptions are a catalog part that loads the first time the sheet opens.
  await page.waitForSelector('dialog[open] p:has-text("Everything filed under this category and its subcategories")');
  await page.keyboard.press('Escape');
  // Its section's count opens Articles kept to the category.
  await page.locator('.fr-taxonomy__section a', { hasText: 'Open in Articles' }).click();
  await page.waitForURL(/\/articles\?cat=/);
  // A tag, and Unfiled.
  await page.goto(`${new URL(page.url()).origin}/tag/${encodeURIComponent(seed.keys.weekend)}`);
  await page.waitForSelector('.fr-taxonomy .fr-rows__row');
  assert.equal(await page.locator('#fr-title').innerText(), '#weekend');
  assert.equal(await page.locator('.fr-taxonomy .fr-rows__row').count(), 1);
  await page.goto(`${new URL(page.url()).origin}/unfiled`);
  await page.waitForSelector('.fr-taxonomy .fr-rows__row');
  assert.equal(await page.locator('#fr-title').innerText(), 'Unfiled');
  assert.equal(await page.locator('.fr-taxonomy .fr-rows__row').count(), 1);
  assert.deepEqual(await axeFinds(page, 'Unfiled'), []);
  // A row opens the item.
  await page.locator('.fr-taxonomy a.fr-rows__title').first().click();
  await page.waitForURL(/\/item\//);
  assert.deepEqual(errors, []);
  await context.close();
});

test('the content sections move by keyboard within their group and stay moved; the panel collapses and stays collapsed', { skip }, async () => {
  const { page, context, errors } = await open('/home');
  await page.locator('.fr-panel a[data-section="articles"]').focus();
  await page.keyboard.press('Alt+ArrowDown');
  await page.waitForFunction(() => document.querySelectorAll('.fr-panel [data-section]')[3]?.getAttribute('data-section') === 'forums');
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-section')), 'articles', 'focus stays on what moved');
  await page.locator('.fr-panel button[aria-label="Collapse the panel"]').click();
  await page.waitForSelector('.fr.fr--collapsed');
  // Both are kept: the order in Settings (it follows you), the panel's state on this device.
  await page.waitForTimeout(300);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.fr.fr--collapsed');
  assert.deepEqual((await page.locator('.fr-panel [data-section]').evaluateAll((els) => els.map((e) => e.getAttribute('data-section')))).slice(3, 5), ['forums', 'articles']);
  const panel = await page.locator('.fr-panel').boundingBox();
  assert.equal(Math.round(panel?.width ?? 0), 64);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Modules: every module by group with its switch and About page; turning one on adds its group to the panel; What changed starts empty', { skip }, async () => {
  const { page, context, errors } = await open('/modules');
  await page.waitForSelector('.fr-modgroupcard');
  assert.deepEqual(await page.locator('.fr-modgroupcard h2').evaluateAll((els) => els.map((e) => e.firstChild?.nextSibling?.textContent)),
    ['Career', 'Education', 'Entertainment', 'Finances', 'Food', 'Government', 'Health', 'Home', 'Local', 'News', 'Personal', 'Planning', 'Technology', 'Travel']);
  assert.equal(await page.locator('.fr-mod.is-coming').count(), 0, 'only modules that work are shown');
  assert.equal(await page.locator('.fr-panel .fr-g-local').count(), 0, 'no group until one of its modules is on');
  await page.locator('.fr-mod', { hasText: 'Weather' }).locator('input[role="switch"]').check();
  await page.waitForSelector('.fr-panel a[data-section="weather"]');
  await page.locator('.fr-mod a', { hasText: 'Shopping' }).click();
  await page.waitForSelector('.fr-module__about');
  assert.match(await page.locator('.fr-module__about').innerText(), /at most four times a day/);
  await page.locator('.fr-panel a[data-section="changed"]').click();
  await page.waitForSelector('.fr-changed .fr-empty');
  assert.deepEqual(errors, []);
  await context.close();
});

test('on a phone: a header, the bottom bar, and More with the panel\'s tabs; nothing scrolls sideways', { skip }, async () => {
  const { page, context, errors } = await open('/home', { width: 390, height: 844 });
  assert.equal(await page.locator('.fr-panel').isVisible(), false);
  assert.deepEqual(await entries(page, '.fr-tabbar a'), ['Today', 'Search', 'What changed', 'Modules', 'More']);
  await page.locator('.fr-tabbar a', { hasText: 'More' }).click();
  assert.equal(new URL(page.url()).pathname, '/more');
  assert.equal(await page.locator('.fr-more [role="tab"][aria-selected="true"]').textContent(), 'Sections');
  await page.locator('.fr-more a[data-section="podcasts"]').click();
  assert.equal(await page.locator('.fr-header__title').textContent(), 'Podcasts');
  // Podcasts lives under More: More is lit, as the place you're in, not as this page.
  assert.equal(await page.locator('.fr-tabbar a[aria-current="true"]').textContent(), 'More');
  // Modules lights Modules (design round 1, C4).
  await page.evaluate(() => { history.pushState(null, '', '/modules/recalls'); dispatchEvent(new PopStateEvent('popstate')); });
  assert.equal(await page.locator('.fr-tabbar a[aria-current]').textContent(), 'Modules');
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= 390, `the page is ${width} pixels wide`);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Following: every source with its health, filtered; Pause and Unfollow; the Trash restores, deletes and empties', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg) => page.evaluate(([f, a]) => /** @type {any} */ (window).seymour.library[f](a), [fn, arg]);
  await lib('change', seed.changes);
  await page.locator('.fr-panel [role="tab"]', { hasText: 'Sources' }).click();
  await page.locator('.fr-panel a', { hasText: 'Manage all sources' }).click();
  assert.equal(new URL(page.url()).pathname, '/following');
  await page.waitForSelector('.fr-table tbody tr');
  const names = () => entries(page, '.fr-table tbody th');
  assert.deepEqual(await names(), ['Deep Sky Notes', 'Parkside Library', 'Plain Words']);
  assert.equal(await page.locator('.fr-head__sub').textContent(), '3 of 3 sources');
  await page.selectOption('select[aria-label="Section"]', 'events');
  assert.deepEqual(await names(), ['Parkside Library']);
  await page.selectOption('select[aria-label="Section"]', '');
  await lib('deviceWrite', [{ table: 'Feeds', key: seed.keys.plain, values: { Health: 'Broken', ErrorCount: 3 } }]);
  await page.locator('button', { hasText: 'Broken or moved' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-table tbody tr').length === 1);
  assert.deepEqual(await entries(page, '.fr-table tbody tr .fr-chip'), ['Can’t be read']);
  await page.locator('button', { hasText: 'Broken or moved' }).click();
  // Pause one, then unfollow it.
  await page.locator('input[aria-label="Select Plain Words"]').check();
  await page.locator('.fr-picked button', { hasText: 'Pause' }).click();
  await page.waitForSelector('.fr-table tbody tr:has-text("Plain Words") .fr-chip:has-text("Paused")');
  await page.locator('input[aria-label="Select Plain Words"]').check();
  await page.locator('.fr-picked button', { hasText: 'Unfollow' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-table tbody tr').length === 2);
  // In the Trash, with its item; Restore brings it back.
  await page.goto(served.origin + '/trash', { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-rows__row');
  assert.match(await page.locator('.fr-rows__row').first().innerText(), /Plain Words\s+Source · Articles · with its 1 item · deleted/);
  await page.locator('.fr-rows__row button', { hasText: 'Restore' }).click();
  await page.waitForSelector('.fr-empty:has-text("The Trash is empty")');
  // Deleting for good asks first, then takes the source and its items, except favorites.
  await lib('change', [...store.favorite(seed.keys.a1, NOW), ...store.unfollow(seed.keys.plain, NOW), ...store.unfollow(seed.keys.blog, NOW)]);
  await page.waitForFunction(() => document.querySelectorAll('.fr-rows__row').length === 2);
  const row = page.locator('.fr-rows__row', { hasText: 'Plain Words' });
  await row.locator('button', { hasText: 'Delete now' }).click();
  await row.locator('button', { hasText: 'Cancel' }).click();
  await row.locator('button', { hasText: 'Delete now' }).click();
  await row.locator('button', { hasText: 'Delete for good' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-rows__row').length === 1);
  await page.locator('button', { hasText: 'Empty Trash' }).click();
  await page.locator('button', { hasText: 'Delete everything for good' }).click();
  await page.waitForSelector('.fr-empty:has-text("The Trash is empty")');
  const left = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('frame.following', { now: Date.now() }));
  assert.deepEqual(left.map((/** @type {any} */ s) => s.name), ['Parkside Library']);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Notifications for what you pick: Notify me on a source\'s page; what arrives from it is one notice, or one each; nothing from other sources; Settings, Notifications lists it', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/home');
  // The browser's notifications, kept to look at: allowed, as after Allow.
  await page.evaluate(() => {
    const w = /** @type {any} */ (window);
    w.notices = [];
    function Fake(/** @type {string} */ title, /** @type {any} */ o) { w.notices.push({ title, body: o?.body ?? '' }); w.silent = o?.silent; /** @type {any} */ (this).close = () => {}; }
    Fake.permission = 'granted';
    Fake.requestPermission = async () => 'granted';
    w.Notification = Fake;
  });
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg) => page.evaluate(([f, a]) => /** @type {any} */ (window).seymour.library[f](a), [fn, arg]);
  await lib('change', seed.changes);
  const check = () => page.evaluate(() => /** @type {any} */ (window).seymour.checkNotify());
  const notices = () => page.evaluate(() => /** @type {any} */ (window).notices);
  await page.evaluate((k) => { history.pushState(null, '', `/articles/source/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, seed.keys.blog);
  await page.locator('label', { hasText: 'Notify me of new posts' }).locator('input').check();
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('notify.sources').then((/** @type {any} */ r) => r.some((x) => x.key === k)), seed.keys.blog);
  await check(); // from now on: what was already here isn't news
  assert.deepEqual(await notices(), []);
  const arrive = async (/** @type {string} */ source, /** @type {string[]} */ titles) => {
    const at = Date.now() + 5;
    const made = await Promise.all(titles.map((title, n) => store.storeFetched({ key: source, section: 'Articles' }, { externalId: `${title}-${n}`, title, publishedAt: at + n }, at + n)));
    await lib('change', made.map((x) => x.change));
  };
  await arrive(seed.keys.blog, ['Comet season', 'A new eyepiece']);
  await arrive(seed.keys.plain, ['Not followed closely']);
  await check();
  assert.deepEqual(await notices(), [{ title: '2 new from what you follow', body: 'Deep Sky Notes: Comet season\nDeep Sky Notes: A new eyepiece' }]);
  await check();
  assert.equal((await notices()).length, 1, 'each told once');
  // One each, when asked.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('notify.group', 'each'));
  await arrive(seed.keys.blog, ['Jupiter tonight']);
  await check();
  assert.deepEqual((await notices()).slice(1), [{ title: 'Deep Sky Notes', body: 'Jupiter tonight' }]);
  // With a sound (12.7), unless Settings, Notifications says silently.
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).silent), false);
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('notify.sound', false));
  await arrive(seed.keys.blog, ['Mars at opposition']);
  await check();
  assert.deepEqual((await notices()).slice(2), [{ title: 'Deep Sky Notes', body: 'Mars at opposition' }]);
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).silent), true);
  // Once a day at 8 AM: nothing before it; at it, what came since in one notice; nothing more that day.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('notify.digest', '8'));
  const day = (/** @type {number} */ h) => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(h, 0, 0, 0); return d.getTime(); };
  const checkAt = (/** @type {number} */ at) => page.evaluate((x) => /** @type {any} */ (window).seymour.checkNotify(x), at);
  await checkAt(day(9) - 86_400_000); // 9 AM today: today's digest, due at 8, comes now, with nothing in it
  await arrive(seed.keys.blog, ['Saturn rings', 'Moon map']);
  const before = (await notices()).length;
  await checkAt(day(7));
  assert.equal((await notices()).length, before, 'held until 8');
  await checkAt(day(8) + 60_000);
  assert.deepEqual((await notices()).slice(before), [{ title: 'Today: 2 new from what you follow', body: 'Deep Sky Notes: Saturn rings\nDeep Sky Notes: Moon map' }]);
  await arrive(seed.keys.blog, ['Late news']);
  await checkAt(day(15));
  assert.equal((await notices()).length, before + 1, 'once a day');
  // Settings, Notifications: this device allowed, and the source listed.
  await page.goto(served.origin + '/settings/notifications', { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-notify-list li');
  assert.deepEqual(await page.locator('.fr-notify-list .fr-rows__title').allInnerTexts(), ['Deep Sky Notes']);
  assert.match(await page.locator('.fr-setcard', { hasText: 'Quiet hours' }).innerText(), /Several at once[\s\S]*When to tell you[\s\S]*Quiet hours/);
  // Recent notifications (12.7): what this device showed, newest first, each opening what it was about; Clear the list.
  const recent = page.locator('.fr-notify-recent .fr-rows__title');
  await recent.first().waitFor();
  assert.deepEqual(await recent.allInnerTexts(), ['Today: 2 new from what you follow', 'Deep Sky Notes', 'Deep Sky Notes', '2 new from what you follow']);
  await page.locator('button', { hasText: 'Clear the list' }).click();
  await page.waitForSelector('.fr-setcard :text("None on this device yet.")');
  assert.deepEqual(errors, []);
  await context.close();
});

/**
 * A finger on the page, as a phone's touches come: down at (x, y) in the element, moved by
 * (dx, dy) in ten steps, and lifted.
 * @param {any} page @param {string} selector @param {number} dx @param {number} [dy] @param {{ x?: number, y?: number }} [at]
 */
const drag = (page, selector, dx, dy = 0, at = {}) => page.evaluate(([sel, ddx, ddy, ax, ay]) => {
  const el = /** @type {HTMLElement} */ (document.querySelector(sel));
  const r = el.getBoundingClientRect();
  const x = ax ?? r.left + 40;
  const y = ay ?? r.top + Math.min(r.height / 2, 30);
  const touch = (/** @type {number} */ cx, /** @type {number} */ cy) => new Touch({ identifier: 1, target: el, clientX: cx, clientY: cy });
  const fire = (/** @type {string} */ type, /** @type {number} */ cx, /** @type {number} */ cy, down = true) =>
    el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: down ? [touch(cx, cy)] : [], changedTouches: [touch(cx, cy)] }));
  fire('touchstart', x, y);
  for (let i = 1; i <= 10; i++) fire('touchmove', x + (ddx * i) / 10, y + (ddy * i) / 10);
  fire('touchend', x + ddx, y + ddy, false);
}, [selector, dx, dy, at.x ?? null, at.y ?? null]);

test('On the phone: swipe a row right for read, left for a favorite, with Undo; a short or a sideways-not-enough swipe does nothing; Swipe a row off; pull a list down to check now', { skip: skip || ENGINE !== 'chromium', timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles', { width: 390, height: 844, touch: true });
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.evaluate(() => /** @type {any} */ (window).seymour.gestures());
  const item = (/** @type {string} */ key) => page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('swipe.item', { key: k }), key);
  const row = `.fr-art-rows li[data-swipe="${seed.keys.a1}"]`;
  await page.waitForSelector(row);
  // Right: read, said, and Undo puts it back.
  await drag(page, row, 140);
  await page.waitForSelector('.fr-toast:has-text("Marked read")');
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('swipe.item', { key: k }).then((/** @type {any} */ r) => r.readAt != null), seed.keys.a1);
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('swipe.item', { key: k }).then((/** @type {any} */ r) => r.readAt == null), seed.keys.a1);
  // Left: a favorite. (Read, it had left the Unread only list; Undo brings it back.)
  await page.waitForSelector(row);
  await drag(page, row, -140);
  await page.waitForSelector('.fr-toast:has-text("Made a favorite")');
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('swipe.item', { key: k }).then((/** @type {any} */ r) => r.favoritedAt != null), seed.keys.a1);
  // Too short, or more down than across: nothing.
  const before = await item(seed.keys.a2);
  await drag(page, `.fr-art-rows li[data-swipe="${seed.keys.a2}"]`, 50);
  await drag(page, `.fr-art-rows li[data-swipe="${seed.keys.a2}"]`, 120, 140);
  await page.waitForTimeout(300);
  assert.deepEqual(await item(seed.keys.a2), before);
  // Settings, Reading, Swipe a row off: nothing either.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('reading.swipe', false));
  await drag(page, `.fr-art-rows li[data-swipe="${seed.keys.a2}"]`, 140);
  await page.waitForTimeout(300);
  assert.deepEqual(await item(seed.keys.a2), before);
  assert.equal(await page.locator('.fr-art-rows [data-swipe].is-swiping').count(), 0, 'every row back in place');
  // Pull Articles down from the top: it says what letting go does, then checks now.
  await drag(page, '#fr-main', 0, 220, { x: 200, y: 160 });
  await page.waitForSelector('.fr-toast:has-text("Reading your sources now")');
  assert.equal(await page.locator('.fr-pull').evaluate((el) => el.getBoundingClientRect().height), 0, 'the note goes once you let go');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Read as I scroll past: in Articles\' rows, what you scroll past is marked read and stays in the list; off, nothing is', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles', { width: 390, height: 844 });
  const seed = await seedChanges();
  const many = await Promise.all(Array.from({ length: 30 }, (_, i) => store.storeFetched({ key: seed.keys.plain, section: 'Articles' },
    { externalId: `long-${i}`, title: `A long list, number ${i + 1}`, publishedAt: NOW - (i + 3) * 3600_000 }, NOW)));
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, ...many.map((x) => x.change)]);
  const unread = () => page.evaluate(() => /** @type {any} */ (window).seymour.library.query('articles.totals').then((/** @type {any} */ r) => r.unread));
  await page.waitForSelector('.fr-art-rows li:has-text("A long list, number 30")');
  const all = await unread();
  // Off (the default): scrolling marks nothing.
  await page.locator('#fr-main').evaluate((el) => { el.scrollTop = 1500; });
  await page.waitForTimeout(1200);
  assert.equal(await unread(), all);
  // On: what went up past the top is read, and still listed.
  await page.locator('#fr-main').evaluate((el) => { el.scrollTop = 0; });
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('reading.markScrolled', true));
  await page.waitForTimeout(300);
  await page.locator('#fr-main').evaluate((el) => { el.scrollTop = 1500; });
  await until(page, (n) => /** @type {any} */ (window).seymour.library.query('articles.totals').then((/** @type {any} */ r) => r.unread < n), all);
  assert.ok(await unread() > 0, 'what you haven\'t reached stays unread');
  assert.equal(await page.locator('.fr-art-rows li', { hasText: 'Seeing the Ring Nebula' }).count(), 1, 'still in the list');
  assert.deepEqual(errors, []);
  await context.close();
});

test('The count on Seymour\'s icon: new since you last looked (nothing while you look), everything unread, tasks due today, or none', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/home');
  // The browser's badge, kept to look at, from before Seymour starts.
  await page.addInitScript(() => {
    const w = /** @type {any} */ (window);
    w.badges = [];
    Object.defineProperty(navigator, 'setAppBadge', { value: async (/** @type {number} */ n) => { w.badges.push(n); }, configurable: true });
    Object.defineProperty(navigator, 'clearAppBadge', { value: async () => { w.badges.push(0); }, configurable: true });
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => /** @type {any} */ (window).seymour?.library?.state?.value?.open === true);
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  const badge = async () => { await page.evaluate(() => /** @type {any} */ (window).seymour.updateBadge()); return page.evaluate(() => /** @type {any} */ (window).badges.at(-1)); };
  assert.equal(await badge(), 0, 'nothing is new while you look');
  // Leaving Seymour starts the count; two things arrive.
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  const at = Date.now() + 10;
  const made = await Promise.all(['Comet season', 'A new eyepiece'].map((title, n) => store.storeFetched({ key: seed.keys.blog, section: 'Articles' }, { externalId: `b-${n}`, title, publishedAt: at + n }, at + n)));
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), made.map((x) => x.change));
  assert.equal(await badge(), 2);
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('notify.badge', 'unread'));
  assert.equal(await badge(), 5, 'three articles from before and the two new; events aren\'t counted');
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), store.addTask({ title: 'Clean the lens', dueAt: Date.now() - 3600_000, now: Date.now() }).changes);
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('notify.badge', 'due'));
  assert.equal(await badge(), 1);
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('notify.badge', 'off'));
  assert.equal(await badge(), 0);
  // The choice is in Settings, Notifications.
  await page.goto(served.origin + '/settings/notifications', { waitUntil: 'networkidle' });
  await page.locator('label, .fr-setrow', { hasText: 'Count on Seymour’s icon' }).first().waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});


test('Save from any page: the Save to Seymour bookmark, clicked on another site\'s page, opens Share on it, which keeps it as a favorite', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/saved');
  const link = page.locator('.fr-saved-more a', { hasText: 'Save to Seymour' });
  const code = String(await link.getAttribute('href'));
  assert.match(code, /^javascript:/);
  assert.ok(code.includes(`${served.origin}/share?url=`), 'it opens this Seymour');
  // Clicked here, it only says to drag it.
  await link.click();
  await page.waitForSelector('.fr-toast:has-text("Drag it to your bookmarks bar instead")');
  // On another page, as a bookmark: what it would open.
  const other = await context.newPage();
  await other.goto(`${served.origin}/__article/dark-skies`);
  const opened = await other.evaluate((c) => { let got = ''; window.open = (/** @type {any} */ u) => { got = String(u); return null; }; (0, eval)(decodeURIComponent(c.slice('javascript:'.length))); return got; }, code);
  assert.equal(opened, `${served.origin}/share?url=${encodeURIComponent(`${served.origin}/__article/dark-skies`)}&title=Dark%20skies`);
  await other.close();
  await page.goto(opened, { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-share :text("Kept as a favorite in Articles.")');
  assert.deepEqual(errors, []);
  await context.close();
});


test('A video while offline: it says it plays when you\'re online, instead of the browser\'s error page, and the player comes back with the connection', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const ch = await store.followSource({ section: 'Videos', kind: 'Channel', name: 'Sky Channel', address: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCabcdefghijklmnopqrstuv', format: 'Atom', platform: 'YouTube', now: NOW });
  const v = await store.storeFetched({ key: ch.key, section: 'Videos' }, { externalId: 'yt:abcdefghijk', title: 'Comet timelapse', publishedAt: NOW, details: { Platform: 'YouTube', VideoID: 'abcdefghijk', DurationSeconds: 300 } }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...ch.changes, v.change]);
  await page.evaluate((k) => { history.pushState(null, '', `/videos/item/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, v.key);
  await page.waitForSelector('.fr-video iframe');
  await context.setOffline(true);
  await page.waitForSelector('.fr-video[role="note"]:has-text("Videos play when you’re online")');
  assert.equal(await page.locator('.fr-video iframe').count(), 0);
  await context.setOffline(false);
  await page.waitForSelector('.fr-video iframe');
  assert.deepEqual(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(e)), []);
  await context.close();
});

test('Clear the pile: a big unread pile one at a time; read, keep for later, skip, undo, open; oldest first; mark the rest read; offered whenever there\'s something unread, never by a count', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  const many = await Promise.all(Array.from({ length: 22 }, (_, i) => store.storeFetched({ key: seed.keys.plain, section: 'Articles' },
    { externalId: `pile-${i}`, title: `Pile item ${i + 1}`, summary: `<p>What item ${i + 1} is about.</p>`, publishedAt: NOW - (i + 4) * 3600_000 }, NOW)));
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, ...many.map((x) => x.change)]);
  const item = (/** @type {string} */ key) => page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('swipe.item', { key: k }), key);
  const unread = () => page.evaluate(() => /** @type {any} */ (window).seymour.library.query('articles.totals').then((/** @type {any} */ r) => r.unread));
  await until(page, () => /** @type {any} */ (window).seymour.library.query('articles.totals').then((/** @type {any} */ r) => r.unread === 25));
  await page.locator('.fr-head button', { hasText: 'Clear the pile' }).click();
  const sheet = page.locator('dialog.fr-pile[open]');
  await sheet.locator('h2', { hasText: 'Clear the pile: Articles' }).waitFor();
  await sheet.locator('.fr-pile__count', { hasText: '1 of 25' }).waitFor();
  assert.equal(await sheet.locator('.fr-pile__title').innerText(), 'Seeing the Ring Nebula', 'newest first');
  // Read, by button.
  await sheet.locator('.fr-pile__acts button', { hasText: 'Read' }).click();
  await sheet.locator('.fr-pile__count', { hasText: '2 of 25' }).waitFor();
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('swipe.item', { key: k }).then((/** @type {any} */ r) => r.readAt != null), seed.keys.a1);
  // Keep for later, by key: a favorite, and read.
  assert.equal(await sheet.locator('.fr-pile__title').innerText(), 'Choosing an eyepiece');
  await page.keyboard.press('k');
  await sheet.locator('.fr-pile__count', { hasText: '3 of 25' }).waitFor();
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('swipe.item', { key: k }).then((/** @type {any} */ r) => r.readAt != null && r.favoritedAt != null), seed.keys.a2);
  // Skip leaves it as it is; Undo takes back the keep too.
  await page.keyboard.press('s');
  await sheet.locator('.fr-pile__count', { hasText: '4 of 25' }).waitFor();
  assert.equal((await item(seed.keys.a3)).readAt, null);
  await page.keyboard.press('z');
  await page.keyboard.press('z');
  await sheet.locator('.fr-pile__count', { hasText: '2 of 25' }).waitFor();
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('swipe.item', { key: k }).then((/** @type {any} */ r) => r.readAt == null && r.favoritedAt == null), seed.keys.a2);
  // Oldest first starts over from the other end.
  await sheet.locator('select').selectOption('oldest');
  await sheet.locator('.fr-pile__title', { hasText: 'Pile item 22' }).waitFor();
  // Open it: the item's page (which counts it read), the pile put away; it opens again from the section.
  await sheet.locator('button', { hasText: 'Open it' }).click();
  await page.waitForURL((u) => u.pathname === `/articles/item/${encodeURIComponent(many[21].key)}`);
  assert.equal(await page.locator('dialog.fr-pile[open]').count(), 0);
  await until(page, () => /** @type {any} */ (window).seymour.library.query('articles.totals').then((/** @type {any} */ r) => r.unread === 23));
  await page.evaluate(() => { history.pushState(null, '', '/articles'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('.fr-head button', { hasText: 'Clear the pile' }).click();
  await sheet.locator('.fr-pile__count', { hasText: '1 of 23' }).waitFor();
  // Mark the rest read: all clear, with what was done.
  await sheet.locator('button', { hasText: 'Mark the 23 left read' }).waitFor();
  await page.keyboard.press('ArrowRight');
  await sheet.locator('button', { hasText: 'Mark the 22 left read' }).click();
  await sheet.locator('[role="status"]', { hasText: 'All clear.' }).waitFor();
  assert.match(await sheet.innerText(), /Read 23, kept 0 for later, skipped 0\./);
  await until(page, () => /** @type {any} */ (window).seymour.library.query('articles.totals').then((/** @type {any} */ r) => r.unread === 0));
  await sheet.locator('button', { hasText: 'Done' }).click();
  await page.waitForSelector('dialog.fr-pile[open]', { state: 'detached' });
  // Nothing unread: nothing offered.
  assert.equal(await page.locator('.fr-head button', { hasText: 'Clear the pile' }).count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Sort the new ones on Podcasts: whenever there are new episodes; Up next (and Q) queues one and takes it out of the pile, Undo takes it out of Up next; ends All caught up with what was done', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/podcasts');
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Slow Radio', address: served.origin + '/__pod-quiet.xml', format: 'RSS', now: NOW });
  const ep = (/** @type {string} */ id, /** @type {string} */ title, /** @type {number} */ ago) => store.storeFetched({ key: show.key, section: 'Podcasts' },
    { externalId: id, title, publishedAt: Date.now() - ago * 60_000, details: { AudioURL: `http://example.org/${id}.mp3`, AudioType: 'audio/mpeg', DurationSeconds: 1800 } }, NOW);
  const eps = await Promise.all([ep('s1', 'Rain on a tin roof', 10), ep('s2', 'A night train', 20), ep('s3', 'Harbor at dawn', 30), ep('s4', 'Old radio plays', 40)]);
  // Already in Up next: sorted, so not in the pile.
  await lib('change', [...show.changes, ...eps.map((e) => e.change), ...store.queue(eps[3].key, 'a0', NOW)]);
  await page.locator('.fr-head button', { hasText: 'Sort the new ones' }).click();
  const sheet = page.locator('dialog.fr-pile');
  await sheet.locator('h2:text-is("Sort new episodes")').waitFor();
  await sheet.locator('.fr-pile__count:text-is("1 of 3")').waitFor();
  await sheet.locator('.fr-pile__title:text-is("Rain on a tin roof")').waitFor();
  // Up next: queued at the end, still new.
  await sheet.locator('.fr-pile__acts button', { hasText: 'Up next' }).click();
  await sheet.locator('.fr-pile__title:text-is("A night train")').waitFor();
  await until(page, async (k) => (await /** @type {any} */ (window).seymour.library.query('upnext.list')).map((/** @type {any} */ x) => x.key).join() === k, [eps[3].key, eps[0].key].join());
  // Undo takes it out of Up next again.
  await sheet.locator('.fr-pile__more button', { hasText: 'Undo' }).click();
  await sheet.locator('.fr-pile__title:text-is("Rain on a tin roof")').waitFor();
  await until(page, async (k) => (await /** @type {any} */ (window).seymour.library.query('upnext.list')).map((/** @type {any} */ x) => x.key).join() === k, eps[3].key);
  // Q for Up next, then Played and Skip.
  await page.keyboard.press('q');
  await sheet.locator('.fr-pile__title:text-is("A night train")').waitFor();
  await sheet.locator('.fr-pile__acts button', { hasText: 'Played' }).click();
  await sheet.locator('.fr-pile__title:text-is("Harbor at dawn")').waitFor();
  await sheet.locator('.fr-pile__acts button', { hasText: 'Skip' }).click();
  await sheet.locator('.fr-sheet__lead:text-is("All caught up.")').waitFor();
  await sheet.locator('p:text-is("Up next 1, played 1, kept 0 for later, skipped 1.")').waitFor();
  await until(page, async (k) => (await /** @type {any} */ (window).seymour.library.query('upnext.list')).map((/** @type {any} */ x) => x.key).join() === k, [eps[3].key, eps[0].key].join());
  await sheet.locator('button', { hasText: 'Done' }).click();
  // Opened again: only what was skipped.
  await page.locator('.fr-head button', { hasText: 'Sort the new ones' }).click();
  await sheet.locator('.fr-pile__count:text-is("1 of 1")').waitFor();
  await sheet.locator('.fr-pile__title:text-is("Harbor at dawn")').waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('Clear the pile past the 300 it loads at once: the count is the whole pile, the next cards follow the last, Mark the rest read takes all of it, and muted words keep theirs out of both', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  const many = await Promise.all(Array.from({ length: 330 }, (_, i) => store.storeFetched({ key: seed.keys.plain, section: 'Articles' },
    { externalId: `big-${i}`, title: `Big pile ${i + 1}`, publishedAt: NOW - (i + 4) * 60_000 }, NOW)));
  // A muted word: one among the 300 loaded, two past them.
  const ads = await Promise.all([30_000, 1000 * 60_000, 1001 * 60_000].map((ago, i) => store.storeFetched({ key: seed.keys.plain, section: 'Articles' },
    { externalId: `ad-${i}`, title: `Sponsored: deal ${i + 1}`, publishedAt: NOW - ago }, NOW)));
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c),
    [...seed.changes, ...[...many, ...ads].map((x) => x.change), ...store.addMutedWord({ phrase: 'sponsored', now: Date.now() }).changes]);
  const unread = (/** @type {number} */ n) => until(page, (m) => /** @type {any} */ (window).seymour.library.query('articles.totals').then((/** @type {any} */ r) => r.unread === m), n);
  await unread(336);
  const sheet = page.locator('dialog.fr-pile[open]');
  await page.locator('.fr-head button', { hasText: 'Clear the pile' }).click();
  await sheet.locator('.fr-pile__count', { hasText: '1 of 333' }).waitFor();
  await sheet.locator('button', { hasText: 'Mark the 333 left read' }).waitFor();
  // Through the 299 cards loaded (the muted one isn't among them); the next ones follow.
  for (let i = 0; i < 299; i++) await page.keyboard.press('s');
  await sheet.locator('.fr-pile__count', { hasText: '300 of 333' }).waitFor();
  assert.match(await sheet.locator('.fr-pile__title').innerText(), /^Big pile \d+$/);
  await page.keyboard.press('ArrowRight');
  await sheet.locator('.fr-pile__count', { hasText: '301 of 333' }).waitFor({ timeout: 5000 }).catch(async () => console.log('DBG', JSON.stringify(await sheet.innerText()), await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120))));
  await unread(335);
  await sheet.locator('.fr-sheet__head button').click();
  await page.waitForSelector('dialog.fr-pile[open]', { state: 'detached' });
  // Mark the rest read at once: all of it, past the cards loaded, but the muted ones; Undo takes it back.
  await page.locator('.fr-head button', { hasText: 'Clear the pile' }).click();
  await sheet.locator('.fr-pile__count', { hasText: '1 of 332' }).waitFor();
  await sheet.locator('button', { hasText: 'Mark the 332 left read' }).click();
  await sheet.locator('[role="status"]', { hasText: 'All clear.' }).waitFor();
  assert.match(await sheet.innerText(), /Read 332, kept 0 for later, skipped 0\./);
  await unread(3);
  for (const ad of ads) assert.equal((await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('swipe.item', { key: k }), ad.key)).readAt, null);
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await unread(335);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Busy sources you rarely open: Following lists the ones filling your unread, and counting them read on arrival, muting, unfollowing (with Undo) or It\'s fine puts each away', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const at = Date.now();
  const follow = (/** @type {string} */ name, /** @type {string} */ address) => store.followSource({ section: 'Articles', kind: 'Site', name, address, format: 'RSS', now: at - 20 * DAY });
  const wire = await follow('Busy Wire', 'https://wire.example/feed');
  const daily = await follow('Daily Paper', 'https://paper.example/feed');
  const loved = await follow('Loved Blog', 'https://loved.example/feed');
  const make = (/** @type {any} */ src, /** @type {string} */ id, /** @type {number} */ n) => Promise.all(Array.from({ length: n }, (_, i) =>
    store.storeFetched({ key: src.key, section: 'Articles' }, { externalId: `${id}-${i}`, title: `${id} ${i}`, publishedAt: at - i * 3600_000 }, at - i * 3600_000)));
  const [w, d, l] = await Promise.all([make(wire, 'wire', 40), make(daily, 'paper', 35), make(loved, 'loved', 40)]);
  const opened = [...w.slice(0, 1), ...l.slice(0, 10)].map((x) => ({ o: 'set', t: 'Posts', k: x.key, v: { Progress: 500, ReadAt: at } }));
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...wire.changes, ...daily.changes, ...loved.changes, ...[...w, ...d, ...l].map((x) => x.change), ...opened]);
  await page.evaluate(() => { history.pushState(null, '', '/following'); dispatchEvent(new PopStateEvent('popstate')); });
  const card = page.locator('.fr-busy');
  await card.locator('li').nth(1).waitFor();
  assert.deepEqual(await card.locator('.fr-rows__title').allInnerTexts(), ['Busy Wire', 'Daily Paper'], 'the busiest first; one you open isn\'t listed');
  assert.match(await card.locator('li', { hasText: 'Busy Wire' }).innerText(), /sent 40, you opened 1/);
  // Count it read on arrival: it goes from the card, and its page says so; Undo brings it back.
  await card.locator('li', { hasText: 'Busy Wire' }).locator('button', { hasText: 'Count as read on arrival' }).click();
  await page.waitForSelector('.fr-toast:has-text("New ones from Busy Wire count as read when they arrive")');
  await card.locator('li', { hasText: 'Busy Wire' }).waitFor({ state: 'detached' });
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await card.locator('li', { hasText: 'Busy Wire' }).waitFor();
  await card.locator('li', { hasText: 'Busy Wire' }).locator('button', { hasText: 'Count as read on arrival' }).click();
  await card.locator('li', { hasText: 'Busy Wire' }).waitFor({ state: 'detached' });
  // It's fine: put away for two months.
  await card.locator('li', { hasText: 'Daily Paper' }).locator('button', { hasText: 'It’s fine' }).click();
  await page.waitForSelector('.fr-busy', { state: 'detached' });
  await page.evaluate((k) => { history.pushState(null, '', `/articles/source/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, wire.key);
  assert.equal(await page.locator('label, .fr-setrow', { hasText: 'Mark read on arrival' }).first().locator('input').isChecked(), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test('A back catalog in Podcasts: keep the newest few from each show and mark the rest played, begun, favorited and queued ones kept; Undo; Not now', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const at = Date.now();
  const big = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Long Runner', address: 'https://long.example/feed', format: 'RSS', now: at - 30 * DAY });
  const small = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Short Run', address: 'https://short.example/feed', format: 'RSS', now: at - 30 * DAY });
  const ep = (/** @type {any} */ src, /** @type {string} */ id, /** @type {number} */ ago) => store.storeFetched({ key: src.key, section: 'Podcasts' },
    { externalId: id, title: `${id}`, publishedAt: at - ago * DAY, details: { AudioURL: `${served.origin}/__audio/30` } }, at);
  const a = await Promise.all(Array.from({ length: 120 }, (_, i) => ep(big, `long-${i}`, i + 1)));
  const b = await Promise.all(Array.from({ length: 5 }, (_, i) => ep(small, `short-${i}`, i + 1)));
  // An old one begun, one favorited, one in Up next: they stay.
  const kept = [{ o: 'set', t: 'Posts', k: a[100].key, v: { Progress: 300, ProgressAt: at } }, ...store.favorite(a[101].key, at), ...store.queue(a[102].key, 'a0', at)];
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...big.changes, ...small.changes, ...[...a, ...b].map((x) => x.change), ...kept]);
  await page.evaluate(() => { history.pushState(null, '', '/podcasts'); dispatchEvent(new PopStateEvent('popstate')); });
  const note = page.locator('.fr-backlog');
  await note.waitFor();
  assert.match(await note.innerText(), /116 older episodes are unplayed/);
  await note.locator('select').selectOption('1');
  await note.locator('button', { hasText: 'Mark 120 played' }).waitFor();
  await note.locator('select').selectOption('3');
  await note.locator('button', { hasText: 'Mark 116 played' }).click();
  await page.waitForSelector('.fr-toast:has-text("Marked 116 older episodes played")');
  const unplayed = () => page.evaluate(() => /** @type {any} */ (window).seymour.library.query('podcasts.totals', {}).then((/** @type {any} */ r) => r.unread));
  await until(page, () => /** @type {any} */ (window).seymour.library.query('podcasts.totals', {}).then((/** @type {any} */ r) => r.unread === 9));
  await note.waitFor({ state: 'detached' });
  // Undo brings them back, and the note with them; Not now puts it away.
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await note.waitFor();
  assert.equal(await unplayed(), 125);
  await note.locator('button', { hasText: 'Not now' }).click();
  await note.waitFor({ state: 'detached' });
  assert.deepEqual(errors, []);
  await context.close();
});

test('On a phone, a section\'s filters fold behind Filters, with a count of those changed; Tasks\' lists are one menu; on a computer they show in place', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles', { width: 400, height: 800 });
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, ...store.addTask({ title: 'Clean the lens', dueAt: Date.now() + 3600_000, now: Date.now() }).changes]);
  // Articles: Unread only is folded away until Filters opens it.
  const filtersBtn = page.locator('.fr-filters-btn');
  await filtersBtn.waitFor();
  assert.equal(await page.locator('.fr-screen .fr-chip', { hasText: 'Unread only' }).count(), 0);
  await filtersBtn.click();
  await page.locator('#fr-articles-filters .fr-chip', { hasText: 'Unread only' }).click();
  await page.waitForSelector('.fr-filters-btn .fr-count:has-text("1")');
  // Tasks: the lists are one menu, and Any priority sits behind Filters.
  await page.evaluate(() => { history.pushState(null, '', '/tasks'); dispatchEvent(new PopStateEvent('popstate')); });
  const lists = page.locator('.fr-tasks select[aria-label="Lists"]');
  await lists.waitFor();
  assert.ok((await lists.locator('option').allInnerTexts()).some((o) => o.startsWith('Today')));
  assert.equal(await page.locator('.fr-tasks .fr-chip', { hasText: 'Today' }).count(), 0);
  await page.locator('.fr-tasks .fr-filters-btn').click();
  await page.locator('#fr-tasks-filters select[aria-label="Priority"]').waitFor();
  // A computer: no Filters button, the chips in place.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator('.fr-tasks .fr-chip', { hasText: 'Today' }).waitFor();
  assert.equal(await page.locator('.fr-filters-btn').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('On a phone, the header\'s + is the section\'s own Add, and the screen\'s head leaves out its Add button', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/podcasts', { width: 390, height: 844 });
  assert.equal(await page.locator('.fr-head .fr-head-add').isVisible(), false);
  await page.locator('.fr-header button:is([aria-label="Add"], [aria-label="Follow anything"])').click();
  await page.waitForSelector('dialog[open] .fr-option:has-text("Follow a show")');
  await page.keyboard.press('Escape');
  await page.evaluate(() => { history.pushState(null, '', '/home'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('.fr-header button:is([aria-label="Add"], [aria-label="Follow anything"])').click();
  await page.waitForSelector('dialog[open] h2:has-text("Follow anything")');
  assert.equal(await page.locator('dialog[open] .fr-option').count(), 0, 'from Today, the main Add: Follow anything');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Needs attention: a broken source with what to do, snoozed for a week and back; the Trash empties itself', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg) => page.evaluate(([f, a]) => /** @type {any} */ (window).seymour.library[f](a), [fn, arg]);
  await lib('change', seed.changes);
  await lib('deviceWrite', [{ table: 'Feeds', key: seed.keys.plain, values: { Health: 'Broken', ErrorCount: 3 } }]);
  await page.locator('.fr-panel .fr-status .fr-attention').click();
  assert.equal(new URL(page.url()).pathname, '/needs-attention');
  await page.waitForSelector('.fr-rows__row');
  assert.equal(await page.locator('.fr-rows__title').first().textContent(), 'Plain Words can’t be read');
  assert.equal(await page.locator('.fr-rows__row a', { hasText: 'Open' }).getAttribute('href'), `/articles/source/${encodeURIComponent(seed.keys.plain)}`);
  await page.locator('button', { hasText: 'Snooze a week' }).click();
  await page.waitForSelector('.fr-empty:has-text("All quiet")');
  assert.equal(await page.locator('.fr-panel .fr-status .fr-attention').count(), 0);
  await page.locator('button', { hasText: 'Unsnooze' }).click();
  await page.waitForSelector('.fr-panel .fr-status .fr-attention');
  // Something deleted ten days ago goes when the Trash empties after a week.
  await lib('change', store.trash('Posts', seed.keys.a1, NOW - 10 * DAY));
  await page.goto(served.origin + '/trash', { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-rows__row');
  await page.selectOption('select[aria-label="Empty on its own"]', '7');
  await page.waitForTimeout(300);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-empty:has-text("The Trash is empty")');
  assert.match(await page.locator('.fr-head__sub').textContent(), /emptied on its own after 7 days/i);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Changed on two devices: Needs attention shows both versions; Compare marks the words; the task\'s note; Keep this one instead and Keep both settle it; the switch hides it', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg) => page.evaluate(([f, a]) => /** @type {any} */ (window).seymour.library[f](a), [fn, arg]);
  const at = Date.now();
  const task = store.addTask({ title: 'Sunday review', now: at });
  const before = 'Long day. Finished the porch railing before the rain came in.\n\nCalled Mom about Thanksgiving.';
  const after = 'Long day. Finished the porch railing before the rain came in.\n\nCalled Mom about Thanksgiving, and I’m bringing the pies.';
  const entry = store.addJournalEntry({ date: '2026-11-18', body: before, now: at });
  // As the engine makes them (workers/library-ops.js, noteClashes): the later change kept, the other beside it, from two other devices.
  const mine = encode(at - 60_000, 0, 'aaaaaaaaaaaa');
  const theirs = encode(at - 120_000, 0, 'bbbbbbbbbbbb');
  const clash = (/** @type {string} */ t, /** @type {string} */ k, /** @type {string} */ group, /** @type {object} */ kept, /** @type {object} */ other) => ({ o: 'put', t: 'Conflicts', k: conflictKey(t, k, group, mine, theirs), v: {
    TableName: t, RowKey: k, GroupName: group, KeptStamp: mine, KeptValues: JSON.stringify(kept), OtherStamp: theirs, OtherValues: JSON.stringify(other), FoundAt: at, CreatedAt: at } });
  await lib('change', [...task.changes, ...entry.changes,
    clash('Tasks', task.key, 'title', { Title: 'Sunday review' }, { Title: 'Weekly review and planning' }),
    clash('JournalEntries', entry.key, 'body', { Body: before }, { Body: after })]);
  // The status line counts them, and Needs attention lists them first, with both versions.
  await page.locator('.fr-panel .fr-status .fr-attention').click();
  await page.waitForSelector('.fr-clashrow');
  assert.equal(await page.locator('#fr-clashes').textContent(), 'Changed on two devices');
  assert.equal(await page.locator('.fr-clashrow').count(), 2);
  const row = page.locator('.fr-clashrow', { hasText: 'Sunday review' });
  assert.equal(await row.locator('.fr-rows__title').textContent(), 'Task “Sunday review” was renamed on two devices');
  assert.equal(await row.locator('.fr-rows__title a').getAttribute('href'), `/tasks/${encodeURIComponent(task.key)}`);
  assert.equal(await row.locator('.fr-rows__meta').textContent(), 'Kept: “Sunday review” from another device. Also: “Weekly review and planning” from another device.');
  assert.equal(await page.locator('.fr-clashrow .fr-rows__title', { hasText: 'Your entry for' }).textContent(), 'Your entry for Wednesday, November 18 was changed on two devices');
  // Compare: both side by side, the words the other lacks marked.
  await row.locator('button', { hasText: 'Compare' }).click();
  await page.waitForSelector('dialog.fr-clash[open]');
  assert.equal(await page.locator('#fr-clash-title').textContent(), 'Task: Sunday review');
  assert.deepEqual(await page.locator('.fr-clash__side:not(.is-kept) mark').allTextContents(), ['Weekly', 'and planning']);
  assert.deepEqual(await page.locator('.fr-clash__side.is-kept mark').allTextContents(), ['Sunday']);
  assert.equal(await page.locator('.fr-clash__both').count(), 0, 'Keep both is for long text only');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog.fr-clash[open]', { state: 'detached' }).catch(() => {});
  assert.equal(await page.locator('dialog.fr-clash[open]').count(), 0);
  // The task itself says so; Keep this one instead puts the other back, and the note goes.
  await row.locator('.fr-rows__title a').click();
  await page.waitForSelector('.fr-clashnote');
  assert.match(await page.locator('.fr-clashnote').textContent() ?? '', /Also named “Weekly review and planning” on another device/);
  await page.locator('.fr-clashnote button', { hasText: 'Compare' }).click();
  await page.locator('dialog.fr-clash[open] button', { hasText: 'Keep this one instead' }).click();
  await page.waitForSelector('.fr-clashnote', { state: 'detached' });
  await page.waitForSelector('h1:has-text("Weekly review and planning")');
  assert.equal(await page.locator('dialog.fr-clash[open]').count(), 0);
  // The entry: Keep both makes the other text a draft for the same day.
  await page.goto(served.origin + '/needs-attention', { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-clashrow');
  assert.equal(await page.locator('.fr-clashrow').count(), 1);
  assert.match(await page.locator('.fr-clashrow .fr-rows__meta').textContent() ?? '', /^Kept: the version from another device, .+\. The one from another device is kept beside it until you choose\.$/);
  await page.locator('.fr-clashrow button', { hasText: 'Compare' }).click();
  assert.deepEqual(await page.locator('.fr-clash__side:not(.is-kept) mark').allTextContents(), ['Thanksgiving, and I’m bringing the pies.']);
  await page.locator('dialog.fr-clash[open] .fr-clash__both button', { hasText: 'Keep both' }).click();
  await page.waitForSelector('.fr-clashrow', { state: 'detached' });
  const days = /** @type {{ status: string }[]} */ (await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('journal.list', { day: '2026-11-18' })));
  assert.deepEqual(days.map((d) => d.status).sort(), ['Draft', 'Final']);
  // Keep it as is settles one, and the switch in Sync and devices hides them all.
  const third = store.addTask({ title: 'Renew passport', now: at });
  await lib('change', [...third.changes, clash('Tasks', third.key, 'title', { Title: 'Renew passport' }, { Title: 'Renew both passports' })]);
  await page.waitForSelector('.fr-clashrow');
  await page.goto(served.origin + '/settings/sync', { waitUntil: 'networkidle' });
  await page.getByLabel('Tell me when two devices change the same thing').uncheck();
  await page.goto(served.origin + '/needs-attention', { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-head__sub, .fr-empty');
  assert.equal(await page.locator('.fr-clashrow').count(), 0);
  await page.goto(served.origin + '/settings/sync', { waitUntil: 'networkidle' });
  await page.getByLabel('Tell me when two devices change the same thing').check();
  await page.goto(served.origin + '/needs-attention', { waitUntil: 'networkidle' });
  await page.locator('.fr-clashrow button', { hasText: 'Keep it as is' }).click();
  await page.waitForSelector('.fr-clashrow', { state: 'detached' });
  assert.deepEqual(errors, []);
  await context.close();
});

test('Settings: groups, search, a theme, counts and the opening screen, Changed from default and Reset', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/settings');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  assert.equal((await entries(page, '.fr-snav__item')).length, 11, 'eleven groups; the library screens are in the panel');
  assert.equal(await page.locator('.fr-setcard__title').first().textContent(), 'General');
  assert.equal(await page.locator('.fr-head__sub').textContent(), 'Everything at its default');
  // Appearance: the theme (this device's) and the panel's counts (they follow you).
  await page.locator('.fr-snav a', { hasText: 'Appearance' }).click();
  assert.equal(new URL(page.url()).pathname, '/settings/appearance');
  // As the device is set (dark, in these tests; Playwright's Firefox doesn't pass that on).
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), await page.evaluate(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'midnight' : 'daylight')));
  await page.selectOption('#setting-appearance-theme', 'light');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'daylight');
  assert.match(await page.locator('.fr-setrow', { hasText: 'Theme' }).innerText(), /This device/);
  await page.waitForSelector('.fr-panel [data-section="articles"] .fr-count');
  await page.locator('#setting-panel-showCounts').uncheck();
  await page.waitForFunction(() => !document.querySelector('.fr-panel .fr-count'));
  // The count of changed settings follows once the pref is written, a moment after the panel.
  await page.waitForSelector('.fr-head__sub:text-is("2 settings changed from their defaults")');
  // Search finds a setting in any group.
  await page.fill('input[aria-label="Search settings"]', 'trash');
  assert.deepEqual(await entries(page, '.fr-setrow__label'), ['Empty the Trash on its own', 'Most items kept from each source']);
  await page.fill('input[aria-label="Search settings"]', '');
  // The opening screen, kept and used the next time the frame opens at its bare address.
  await page.locator('.fr-snav a', { hasText: 'General' }).click();
  await page.selectOption('#setting-general-opening', 'journal');
  await page.waitForTimeout(300);
  await page.goto(served.origin + '/', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => location.pathname === '/journal');
  // Changed from default, and Reset everything.
  await page.goto(served.origin + '/settings', { waitUntil: 'networkidle' });
  await page.locator('button', { hasText: 'Changed from default' }).click();
  assert.deepEqual(await entries(page, '.fr-setrow__label'), ['Opening screen', 'Theme', 'Counts in the panel']);
  await page.locator('button', { hasText: 'Reset everything to its default' }).click();
  await page.waitForSelector('text=Nothing changed. Every setting is at its default.');
  await page.waitForFunction(() => document.documentElement.dataset.theme === (matchMedia('(prefers-color-scheme: dark)').matches ? 'midnight' : 'daylight'));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Add finds the feed a page names, follows it in its section and brings its items; checks keep it current and notice when it breaks', { skip, timeout: 90_000 }, async () => {
  Object.assign(site, { items: 3, broken: false });
  const { page, context, errors } = await open('/home');
  await page.locator('.fr-panel button:is([aria-label="Add"], [aria-label="Follow anything"])').click();
  const sheet = page.locator('dialog.fr-sheet[open]');
  await sheet.locator('input').fill(`${served.origin}/__site`);
  await sheet.locator('button', { hasText: 'Find' }).click();
  await sheet.locator('.fr-rows__row').waitFor();
  assert.match(await sheet.locator('.fr-rows__row').innerText(), /Field Notes\s+3 items · newest/);

  assert.equal(await sheet.locator('select').inputValue(), 'articles');
  await sheet.locator('button', { hasText: 'Follow' }).click();
  await sheet.locator('[role="status"]').waitFor();
  assert.match(await sheet.locator('[role="status"]').innerText(), /Following Field Notes in Articles\.\s+3 items came in\./);
  await sheet.locator('button', { hasText: 'Done' }).click();
  await page.waitForSelector('.fr-panel a[data-section="articles"] .fr-count:has-text("3")');
  // The same address again: already followed.
  await page.locator('.fr-panel button:is([aria-label="Add"], [aria-label="Follow anything"])').click();
  await sheet.locator('input').fill(`${served.origin}/__feed.xml`);
  await sheet.locator('button', { hasText: 'Find' }).click();
  await sheet.locator('.fr-badge:has-text("Already following")').waitFor();
  await page.keyboard.press('Escape');
  // A new entry comes in on the next check; three failures in a row and it needs attention.
  site.items = 4;
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
  await page.waitForSelector('.fr-panel a[data-section="articles"] .fr-count:has-text("4")');
  site.broken = true;
  for (let i = 0; i < 3; i += 1) await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
  await page.waitForSelector('.fr-panel .fr-status .fr-attention:has-text("1 needs attention")');
  site.broken = false;
  assert.deepEqual(errors, []);
  await context.close();
});

test('The most kept from each source (12.15): past its newest few, read items with nothing of yours go to the Trash after a check; favorites, ones with a task, and unread ones stay', { skip, timeout: 90_000 }, async (t) => {
  site.items = 5;
  t.after(() => { site.items = 3; });
  const { page, context, errors } = await open('/articles');
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const src = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Field Notes', address: `${served.origin}/__feed.xml`, format: 'RSS', now: NOW });
  // What the feed lists, already here and read: as the feed numbers them, newest first.
  const items = await Promise.all([0, 1, 2, 3, 4].map((i) => store.storeFetched({ key: src.key, section: 'Articles' },
    { externalId: `fn-${i}`, title: `Field note ${i + 1}`, url: `http://example.org/${i}`, publishedAt: Date.now() - i * 3600_000 }, NOW)));
  const keys = items.map((x) => x.key);
  const task = store.addTask({ title: 'Answer field note 3', fromItemKey: keys[2], now: NOW });
  await lib('change', [...src.changes, ...items.map((x) => x.change), ...store.markRead(keys, NOW), ...store.favorite(keys[3], NOW), ...task.changes]);
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('advanced.keepPerSource', 2));
  // The next check brings one more, and the cap applies.
  site.items = 6;
  await until(page, async (k) => {
    await /** @type {any} */ (window).seymour.checkDue({ all: true });
    return (await /** @type {any} */ (window).seymour.library.query('articles.item', { key: k }))?.inTrash === 1;
  }, keys[4], { timeout: 30_000 });
  const inTrash = async (/** @type {string} */ k) => (await lib('query', 'articles.item', { key: k }))?.inTrash;
  assert.deepEqual(await Promise.all(keys.map(inTrash)), [0, 0, 0, 0, 1], 'the newest two, the one with a task and the favorite stay');
  const known = /** @type {any[]} */ (await lib('query', 'checker.known', { key: src.key })).map((r) => r.id);
  assert.ok(known.includes('fn-5'), 'the new one came in');
  // It's in the Trash, to restore.
  await page.evaluate(() => { history.pushState(null, '', '/trash'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('text=Field note 5');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Bring your stuff: an OPML file brings its sources into their sections and folders, then their items', { skip, timeout: 60_000 }, async () => {
  Object.assign(site, { items: 3, broken: false });
  const { page, context, errors } = await open('/bring');
  const opml = `<?xml version="1.0"?><opml version="2.0"><head><title>Mine</title></head><body><outline text="Tech">
    <outline type="rss" text="Plain Words" xmlUrl="${served.origin}/__other.xml"/>
    <outline type="rss" text="The Quiet Hour podcast" xmlUrl="${served.origin}/__pod.xml"/></outline></body></opml>`;
  await page.setInputFiles('.fr-drop input', { name: 'subscriptions.opml', mimeType: 'text/x-opml', buffer: Buffer.from(opml) });
  await page.waitForSelector('dialog[open] h2:has-text("Bring in from An OPML file")');
  assert.match(await page.locator('dialog[open]').innerText(), /1 · Articles[\s\S]*1 · Podcasts[\s\S]*1 · Categories/);
  await page.locator('dialog[open] button', { hasText: 'Bring it in' }).click();
  await page.waitForSelector('dialog[open] :text("Brought in 2 sources.")');
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();
  await page.waitForSelector('.fr-panel a[data-section="podcasts"] .fr-count:has-text("1")');
  await page.locator('.fr-panel [role="tab"]', { hasText: 'Categories' }).click();
  await page.waitForSelector('.fr-panel .fr-tabpanel .fr-entry:has-text("Tech")');
  await page.locator('a', { hasText: 'Finish' }).click();
  assert.equal(new URL(page.url()).pathname, '/home');
  assert.deepEqual(errors, []);
  await context.close();
});


test('Starter sets: an empty Home welcomes you with interests to pick; what each brings, ticked; Follow these; Undo; Not now; Add\'s Starter sets mark what you follow', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/home');
  // Every starter source answers with a small feed of its own, as the sites would.
  const feeds = /** @type {string[]} */ ([]);
  await context.route(/^https:\/\/(?!127\.0\.0\.1)/, (/** @type {any} */ route) => {
    const u = route.request().url();
    feeds.push(u);
    const host = new URL(u).hostname;
    const items = [1, 2].map((n) => `<item><guid>${host}-${n}</guid><title>${host} story ${n}</title><link>https://${host}/${n}</link><pubDate>${new Date(Date.now() - n * 3600_000).toUTCString()}</pubDate></item>`).join('');
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'access-control-allow-origin': '*' },
      body: `<?xml version="1.0"?><rss version="2.0"><channel><title>${host}</title><link>https://${host}/</link>${items}</channel></rss>` });
  });
  const welcome = page.locator('.fr-welcome');
  await welcome.locator('h2', { hasText: 'Welcome to Seymour' }).waitFor();
  assert.equal(await page.locator('.fr-wgrid').count(), 0, 'no wall of empty widgets');
  assert.match(await welcome.innerText(), /Pick one or more to see what comes with it/);
  const chip = (/** @type {string} */ name) => welcome.locator('.fr-start__chips button', { hasText: name });
  await chip('Science').click();
  assert.equal(await chip('Science').getAttribute('aria-pressed'), 'true');
  const sum = welcome.locator('.fr-start__sum');
  assert.equal(await sum.innerText(), '7 sources to follow · 3 sites, 2 shows, 2 channels');
  assert.equal(await welcome.locator('.fr-start__set[aria-label="Science: what comes with it"] li').count(), 7);
  // Untick one; pick a second interest.
  await welcome.locator('.fr-start__row', { hasText: 'Radiolab' }).locator('input').uncheck();
  assert.equal(await sum.innerText(), '6 sources to follow · 3 sites, 1 show, 2 channels');
  await chip('Space').click();
  assert.equal(await sum.innerText(), '12 sources to follow · 6 sites, 1 show, 4 channels, 1 forum');
  // Picked again, an interest starts with everything ticked.
  await chip('Space').click();
  await chip('Space').click();
  assert.equal(await sum.innerText(), '12 sources to follow · 6 sites, 1 show, 4 channels, 1 forum');
  await welcome.locator('button', { hasText: 'Follow these 12' }).click();
  await page.waitForSelector('.fr-toast:has-text("Following 12 sources. Their newest items are on the way.")');
  // Home becomes Home: Welcome goes, the widgets come, and the sources' items arrive.
  await page.waitForSelector('.fr-wgrid');
  assert.equal(await welcome.count(), 0);
  await page.waitForSelector('.fr-widget a:has-text("www.quantamagazine.org story 1")', { timeout: 30_000 });
  const lib = (/** @type {string} */ q, /** @type {any} */ p = {}) => page.evaluate(([n, a]) => /** @type {any} */ (window).seymour.library.query(n, a), [q, p]);
  const sources = /** @type {any[]} */ (await lib('panel.sources'));
  assert.equal(sources.length, 12);
  const cats = /** @type {any[]} */ (await lib('panel.categories'));
  assert.deepEqual(cats.map((c) => c.name).sort(), ['Science', 'Space']);
  const byName = Object.fromEntries(sources.map((x) => [x.name, x]));
  assert.equal(byName['Quanta Magazine'].section, 'articles');
  assert.equal(byName['Short Wave'].section, 'podcasts');
  assert.equal(byName.Veritasium.section, 'videos');
  assert.equal(byName['Space Exploration Stack Exchange'].section, 'forums');
  assert.equal(byName['Quanta Magazine'].categoryKey, cats.find((c) => c.name === 'Science').key);
  assert.equal(byName['Radiolab'], undefined, 'the one unticked stays out');
  assert.ok(feeds.some((u) => u.startsWith('https://www.quantamagazine.org/feed/')), 'each was read at once');
  // Undo takes the whole set out, and Welcome is back.
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await welcome.waitFor();
  assert.equal((/** @type {any[]} */ (await lib('panel.sources'))).length, 0);
  assert.equal((/** @type {any[]} */ (await lib('panel.categories'))).length, 0);
  // Add's Starter sets: what you follow already is marked, and only the rest is followed.
  await chip('Cooking').click();
  await welcome.locator('.fr-start__row', { hasText: 'Budget Bytes' }).locator('input').uncheck();
  await welcome.locator('button', { hasText: 'Follow these 5' }).click();
  await page.waitForSelector('.fr-wgrid');
  await page.locator('.fr-panel button:is([aria-label="Add"], [aria-label="Follow anything"])').click();
  const sheet = page.locator('dialog[open]');
  await sheet.locator('button', { hasText: 'Browse starter sets' }).click();
  await sheet.locator('h2', { hasText: 'Starter sets' }).waitFor();
  await sheet.locator('.fr-start__chips button', { hasText: 'Cooking' }).click();
  // What you follow is looked up as the sheet opens.
  await sheet.locator('.fr-start__row .fr-badge', { hasText: 'Following' }).nth(4).waitFor();
  assert.equal(await sheet.locator('.fr-start__row:has(.fr-badge:text("Following"))').count(), 5);
  assert.equal(await sheet.locator('.fr-start__row', { hasText: 'Budget Bytes' }).locator('input').isChecked(), true);
  assert.equal(await sheet.locator('.fr-start__sum').innerText(), '1 source to follow · 1 site');
  await sheet.locator('button', { hasText: 'Follow it' }).click();
  await page.waitForSelector('dialog[open]', { state: 'detached' });
  assert.equal((/** @type {any[]} */ (await lib('panel.sources'))).length, 6);
  assert.equal((/** @type {any[]} */ (await lib('panel.categories'))).length, 1, 'Cooking, once');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Welcome on a phone: no Customize; Not sure picks a popular mix; what comes with it starts folded; Follow stays in view and lands on a full Home', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/home', { width: 390, height: 844, touch: true });
  await context.route(/^https:\/\/(?!127\.0\.0\.1)/, (/** @type {any} */ route) => {
    const host = new URL(route.request().url()).hostname;
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'access-control-allow-origin': '*' },
      body: `<?xml version="1.0"?><rss version="2.0"><channel><title>${host}</title><link>https://${host}/</link><item><guid>${host}-1</guid><title>${host} story</title><link>https://${host}/1</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>` });
  });
  const welcome = page.locator('.fr-welcome');
  await welcome.locator('h2', { hasText: 'Welcome to Seymour' }).waitFor();
  assert.equal(await page.locator('.fr-head button', { hasText: 'Customize' }).count(), 0, 'nothing to arrange yet');
  await welcome.locator('button', { hasText: 'Not sure? Start with News, Technology and Science' }).click();
  assert.deepEqual(await welcome.locator('.fr-start__chips button[aria-pressed="true"]').allInnerTexts(), ['News', 'Technology', 'Science']);
  const review = welcome.locator('details.fr-start__review');
  assert.equal(await review.evaluate((d) => /** @type {HTMLDetailsElement} */ (d).open), false, 'folded on a phone');
  assert.equal(await welcome.locator('.fr-start__row').first().isVisible(), false);
  const go = welcome.locator('.fr-start__go button', { hasText: 'Follow these 21' });
  assert.ok(await go.isVisible());
  // Unfolded, the list runs past the screen, and Follow stays at its foot.
  await review.locator('summary').click();
  await welcome.locator('.fr-start__row', { hasText: 'Radiolab' }).waitFor();
  await page.locator('.fr-main').evaluate((m) => m.scrollTo(0, 300));
  const box = await go.boundingBox();
  const bar = await page.locator('.fr-tabbar').boundingBox();
  assert.ok(box && bar && box.y + box.height <= bar.y && box.y > bar.y - 120, `Follow sits just above the tab bar (${box?.y}, ${bar?.y})`);
  await go.click();
  await page.waitForSelector('.fr-wgrid');
  assert.equal(await page.locator('.fr-main').evaluate((m) => m.scrollTop), 0, 'back at the top of Home');
  await page.locator('.fr-head button', { hasText: 'Customize' }).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('Getting started after Welcome: steps done by doing or skipping, tips once a screen with a way to turn them off, and help search in the ? sheet (Adam, December 3)', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/home', { width: 390, height: 844, touch: true, guide: true });
  await context.route(/^https:\/\/(?!127\.0\.0\.1)/, (/** @type {any} */ route) => {
    const host = new URL(route.request().url()).hostname;
    return route.fulfill({ status: 200, headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'access-control-allow-origin': '*' },
      body: `<?xml version="1.0"?><rss version="2.0"><channel><title>${host}</title><item><guid>${host}-1</guid><title>${host} story</title><link>https://${host}/1</link></item></channel></rss>` });
  });
  // No tip over Welcome.
  await page.locator('.fr-welcome').waitFor();
  await page.waitForTimeout(2000);
  assert.equal(await page.locator('.fr-tip').count(), 0, 'no tip over Welcome');
  await page.locator('.fr-welcome button', { hasText: 'Not sure?' }).click();
  await page.locator('.fr-start__go button').click();
  const guide = page.locator('.fr-guide');
  await guide.waitFor();
  // The step counts once the library has the new sources, a moment after the guide shows.
  await guide.locator('.fr-guide__progress', { hasText: '1 of 5 done' }).waitFor({ timeout: 10_000 });
  assert.match(await guide.locator('.fr-guide__step.is-open').innerText(), /Open something/);
  // The first tip says where help is, once the toast has gone; Got it puts it away.
  const tip = page.locator('.fr-tip');
  await tip.waitFor({ timeout: 30_000 });
  assert.match(await tip.innerText(), /Tap \? at the top of any screen/);
  await tip.locator('button', { hasText: 'Got it' }).click();
  assert.equal(await tip.count(), 0);
  // Skipped steps count; Install offers the help page for this device, in a new tab.
  await guide.locator('.fr-guide__step.is-open button', { hasText: 'Skip' }).click();
  const how = guide.locator('.fr-guide__step.is-open a', { hasText: 'Show me how' });
  assert.match(String(await how.getAttribute('href')), /^\/help\/install#(android|iphone|computer)$/);
  assert.equal(await how.getAttribute('target'), '_blank');
  await guide.locator('.fr-guide__step.is-open button', { hasText: 'Skip' }).click();
  assert.match(await guide.locator('.fr-guide__step.is-open').innerText(), /Keep your library safe/);
  await guide.locator('.fr-guide__step.is-open button', { hasText: 'Skip' }).click();
  // Choose: tips on to start; usage counts only where they're taken, and off.
  const tips = guide.locator('#guide-tips');
  assert.equal(await tips.isChecked(), true);
  if (await guide.locator('#guide-usage').count()) assert.equal(await guide.locator('#guide-usage').isChecked(), false, 'usage counts start off');
  await guide.locator('button', { hasText: 'Done' }).click();
  await guide.locator('text=You’re all set').waitFor();
  await guide.locator('button', { hasText: 'Close' }).click();
  assert.equal(await guide.count(), 0);
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.pref('guide.hidden')), true);
  // A screen's own tip, the first time it opens; Turn off tips turns them off.
  // Saved isn't in the bottom bar any more (design round 1, C4): through More.
  await page.locator('.fr-tabbar a', { hasText: 'More' }).click();
  await page.locator('.fr-more a[data-section="saved"]').click();
  await tip.waitFor({ timeout: 10_000 });
  assert.match(await tip.innerText(), /Everything you make a favorite lands here/);
  await tip.locator('button', { hasText: 'Turn off tips' }).click();
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.pref('help.tips')), false);
  await page.locator('.fr-tabbar a', { hasText: 'More' }).click();
  await page.locator('.fr-more a[data-section="tasks"]').click();
  await page.waitForTimeout(2500);
  assert.equal(await tip.count(), 0, 'no tips once they are off');
  // Help is one tap away on a phone; it finds answers without leaving the screen, and shows this screen's tip on request.
  await page.locator('.fr-header button[aria-label="Help"]').click();
  const sheet = page.locator('dialog[open]');
  await sheet.locator('#fr-helpsearch-q').fill('unfollow');
  await sheet.locator('.fr-helpsearch__list summary', { hasText: 'Pause, mute or unfollow' }).click();
  await sheet.locator('.fr-helpsearch__list details[open] p', { hasText: 'Unfollow' }).waitFor();
  assert.match(String(await sheet.locator('.fr-helpsearch__list details[open] a').getAttribute('href')), /^\/help\/following#/);
  await sheet.locator('button', { hasText: 'Show this screen’s tip' }).click();
  await tip.waitFor();
  assert.match(await tip.innerText(), /Quick add understands plain words/);
  assert.match(page.url(), /\/tasks$/, 'still where they were');
  assert.deepEqual(errors.filter((e) => !/502|Failed to load resource/.test(e)), []);
  await context.close();
});

test('a link to another site opens in a new tab and Seymour stays where it was; its own links stay in the tab (Adam, December 3)', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/home');
  await context.route(/^https:\/\/example\.com\//, (/** @type {any} */ route) => route.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: '<p>Elsewhere</p>' }));
  await page.locator('.fr-welcome').waitFor();
  await page.evaluate(() => {
    const a = document.createElement('a'); a.href = 'https://example.com/story'; a.textContent = 'Somewhere else'; a.id = 'away';
    const b = document.createElement('a'); b.href = '/saved'; b.textContent = 'Saved here'; b.id = 'here';
    document.getElementById('fr-main')?.prepend(a, b);
  });
  const [popup] = await Promise.all([context.waitForEvent('page'), page.locator('#away').click()]);
  await popup.waitForLoadState();
  assert.equal(popup.url(), 'https://example.com/story');
  assert.match(page.url(), /\/home$/, 'Seymour stays on Home');
  assert.equal(await page.locator('#away').getAttribute('target'), '_blank');
  assert.match(String(await page.locator('#away').getAttribute('rel')), /noopener/);
  await popup.close();
  await page.locator('#here').click();
  await page.waitForURL(/\/saved$/);
  assert.equal(context.pages().length, 1, 'its own link opened no tab');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Starter sets: Not now puts Welcome away for good, and Home shows its widgets; a library with anything in it gets no Welcome', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/home');
  await page.locator('.fr-welcome button', { hasText: 'Not now' }).click();
  await page.waitForSelector('.fr-wgrid');
  await page.waitForSelector('.fr-caughtup');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-wgrid');
  assert.equal(await page.locator('.fr-welcome').count(), 0);
  await context.close();
  // Only a task, nothing followed: Home as it is, no Welcome.
  const second = await open('/home');
  await second.page.locator('.fr-welcome').waitFor();
  await second.page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), store.addTask({ title: 'Water the plants', now: Date.now() }).changes);
  await second.page.waitForSelector('.fr-wgrid');
  assert.equal(await second.page.locator('.fr-welcome').count(), 0);
  assert.deepEqual([...errors, ...second.errors], []);
  await second.context.close();
  // An empty section offers its own part of the sets: Podcasts, only shows.
  const third = await open('/podcasts');
  await third.page.locator('.fr-empty button', { hasText: 'Browse starter sets' }).click();
  const sheet = third.page.locator('dialog[open]');
  await sheet.locator('h2', { hasText: 'Starter sets: Podcasts' }).waitFor();
  await sheet.locator('.fr-start__chips button').first().waitFor();
  assert.deepEqual(await sheet.locator('.fr-start__chips button').allInnerTexts(), ['News', 'Technology', 'Science', 'Sports', 'Movies and TV', 'Design', 'Money', 'Health', 'Music']);
  await sheet.locator('.fr-start__chips button', { hasText: 'Science' }).click();
  assert.deepEqual(await sheet.locator('.fr-start__name').allInnerTexts(), ['Short Wave', 'Radiolab']);
  assert.equal(await sheet.locator('.fr-start__sum').innerText(), '2 sources to follow · 2 shows');
  assert.deepEqual(third.errors, []);
  await third.context.close();
});

test('Today\'s picks: the newest unread from each source, the sources you open most first, one each, with why', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const at = Date.now();
  const often = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Often Opened', address: 'https://often.example/feed', format: 'RSS', now: at - 30 * DAY });
  const busy = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Busy Wire', address: 'https://busy.example/feed', format: 'RSS', now: at - 30 * DAY });
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Fresh Show', address: 'https://fresh.example/feed', format: 'RSS', now: at - DAY });
  const item = (/** @type {any} */ src, /** @type {string} */ section, /** @type {string} */ id, /** @type {number} */ ago) =>
    store.storeFetched({ key: src.key, section }, { externalId: id, title: `${src.changes[0].v.Name} ${id}`, publishedAt: at - ago,
      details: section === 'Podcasts' ? { AudioURL: `${served.origin}/__audio/30` } : undefined }, at - ago);
  // Often Opened: ten in the last weeks, six of them begun or kept; Busy Wire: twenty, none opened; Fresh Show: new.
  const olds = await Promise.all([
    ...Array.from({ length: 10 }, (_, i) => item(often, 'Articles', `o${i}`, (i + 5) * DAY)),
    ...Array.from({ length: 20 }, (_, i) => item(busy, 'Articles', `b${i}`, (i + 5) * DAY)),
  ]);
  const news = await Promise.all([item(often, 'Articles', 'today', 5 * 3600_000), item(busy, 'Articles', 'now', 3600_000), item(busy, 'Articles', 'earlier', 2 * 3600_000),
    item(show, 'Podcasts', 'one', 4 * 3600_000), item(busy, 'Articles', 'old', 5 * DAY)]);
  const opened = olds.slice(0, 6).map((x) => ({ o: 'set', t: 'Posts', k: x.key, v: { Progress: 600, ReadAt: at - DAY } }));
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...often.changes, ...busy.changes, ...show.changes, ...olds.map((x) => x.change), ...news.map((x) => x.change), ...opened]);
  const picks = page.locator('.fr-widget:has(h2:has-text("Today’s picks"))');
  await picks.locator('li').nth(2).waitFor();
  const rows = await picks.locator('li').allInnerTexts();
  assert.equal(rows.length, 3, 'one from each source, nothing older than three days');
  assert.match(rows[0], /^Often Opened today\n.*Often Opened.*you often open these/);
  assert.match(rows[1], /^Fresh Show one\n/);
  assert.doesNotMatch(rows[1], /often|most/, 'a source you\'ve barely seen gets no reason');
  assert.match(rows[2], /^Busy Wire now\n/);
  assert.doesNotMatch(rows.join('\n'), /Busy Wire earlier|Busy Wire old/);
  // Read one, and the next unread from that source takes its place.
  await page.evaluate((k) => /** @type {any} */ (window).seymour.library.change([{ o: 'set', t: 'Posts', k, v: { ReadAt: Date.now() } }]), news[1].key);
  await picks.locator('li', { hasText: 'Busy Wire earlier' }).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('Go anywhere: Ctrl+K finds a source, a category, a setting and something to do by a few letters; arrows and Enter; Search for anything else; Go to on a phone', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  const go = async (/** @type {string} */ typed) => {
    await page.keyboard.press('Control+k');
    await page.waitForSelector('dialog.fr-go[open]');
    assert.equal(await page.evaluate(() => document.activeElement?.closest('.fr-go__box') != null), true, 'the box has the focus');
    if (typed) await page.keyboard.type(typed);
  };
  const options = () => page.locator('.fr-go__item .fr-go__name').allInnerTexts();
  // Opened with nothing typed: the screens first.
  await go('');
  assert.deepEqual((await options()).slice(0, 3), ['Today', 'Search', 'Saved']);
  assert.equal(await page.locator('.fr-go__item[aria-selected="true"] .fr-go__name').innerText(), 'Today');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForSelector('dialog.fr-go[open]', { state: 'detached' }).catch(() => {});
  assert.equal(new URL(page.url()).pathname, '/saved');
  // One Escape closes it, even with words typed (a search field's own Escape only emptied them).
  await go('deep');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.fr-go[open]'));
  // A source by a few letters of its name.
  await go('deep');
  assert.match((await options())[0], /^Deep Sky Notes\nArticles$/);
  await page.keyboard.press('Enter');
  await page.waitForFunction((k) => location.pathname === `/articles/source/${encodeURIComponent(k)}`, seed.keys.blog);
  // A subcategory, under its parent.
  await go('astro');
  assert.match((await options())[0], /^Hobbies › Astronomy\nCategory$/);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname.startsWith('/cat/'));
  // A setting: its group opens with the setting in view and focused.
  await go('line width');
  assert.match((await options())[0], /^Line width\nReading$/);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname === '/settings/reading');
  await page.waitForFunction(() => document.activeElement?.closest('.fr-setrow')?.textContent?.includes('Line width'));
  // Something to do.
  await go('add some');
  await page.keyboard.press('Enter');
  await page.waitForSelector('dialog[open] :text("Follow anything")');
  await page.keyboard.press('Escape');
  // Anything else is a search of the library.
  await go('zzzz');
  assert.equal(await page.locator('.fr-go__none').count(), 1);
  assert.equal(await page.locator('.fr-go__item[aria-selected="true"] .fr-go__name').innerText(), 'Search your library for “zzzz”');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname === '/search' && new URLSearchParams(location.search).get('q') === 'zzzz');
  // Escape closes; so does Ctrl+K again.
  await go('');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog.fr-go[open]', { state: 'detached' });
  await go('');
  await page.keyboard.press('Control+k');
  await page.waitForSelector('dialog.fr-go[open]', { state: 'detached' });
  // On a phone: Go to at the top of More.
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(served.origin + '/more', { waitUntil: 'networkidle' });
  await page.locator('.fr-go-btn').click();
  await page.waitForSelector('dialog.fr-go[open]');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'nothing scrolls sideways');
  assert.deepEqual(errors, []);
  await context.close();
});

test('the keys: a number and g then a letter go to sections, ? opens help for the screen, a opens Add', { skip }, async () => {
  const { page, context, errors } = await open('/following');
  await page.locator('body').click();
  await page.keyboard.press('7');
  await page.waitForFunction(() => location.pathname === '/articles');
  await page.keyboard.press('g');
  await page.keyboard.press('l');
  await page.waitForFunction(() => location.pathname === '/journal');
  await page.goto(served.origin + '/trash', { waitUntil: 'networkidle' });
  await page.locator('body').click();
  await page.keyboard.press('?');
  await page.waitForSelector('dialog[open] #fr-help-title');
  await page.waitForSelector('dialog[open] p:has-text("What you deleted waits here")'); // its words load with the sheet
  await page.keyboard.press('Escape');
  await page.keyboard.press('a');
  await page.waitForSelector('dialog[open] #fr-add-title');
  // Typing in a field is typing, not keys.
  await page.locator('dialog[open] input').type('g/7');
  assert.equal(await page.locator('dialog[open] input').inputValue(), 'g/7');
  assert.equal(new URL(page.url()).pathname, '/trash');
  assert.deepEqual(errors, []);
  await context.close();
});

test('New since you were last here: leaving Articles notes the time; what arrived since is counted, marked and lined off, and Jump goes to the line; back again, nothing is new', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg) => page.evaluate(([f, a]) => /** @type {any} */ (window).seymour.library[f](a), [fn, arg]);
  await lib('change', seed.changes);
  await page.waitForSelector('.fr-art-table tbody tr');
  assert.equal(await page.locator('.is-new').count(), 0, 'a first visit marks nothing');
  // Leave, two articles arrive, come back.
  await page.locator('.fr-panel a', { hasText: 'Today' }).first().click();
  await page.waitForFunction(() => location.pathname === '/home');
  await page.waitForTimeout(300);
  const later = Date.now() + 5;
  const fresh = await Promise.all([1, 2].map((n) => store.storeFetched({ key: seed.keys.blog, section: 'Articles' }, { externalId: `new${n}`, title: `Fresh ${n}`, publishedAt: later + n }, later)));
  await lib('change', fresh.map((x) => x.change));
  await page.locator('.fr-panel a[data-section="articles"]').click();
  await page.waitForSelector('.fr-since-note');
  assert.match(await page.locator('.fr-since-note').innerText(), /^2 new since you were last here, .+\.\s*Jump to where I left off$/);
  assert.deepEqual(await page.locator('.fr-art-table tbody tr.is-new th a').allInnerTexts(), ['Fresh 2', 'Fresh 1']);
  // The line comes right after the new ones.
  assert.equal(await page.evaluate(() => document.querySelector('.fr-art-table tbody tr.fr-since-line')?.previousElementSibling?.textContent?.includes('Fresh 1')), true);
  await page.locator('.fr-since-note button', { hasText: 'Jump to where I left off' }).click();
  // In rows too, with the same line.
  await page.locator('.fr-art-views [role="radio"][aria-label="Rows"]').click();
  await page.waitForSelector('.fr-art-rows li.fr-since-line');
  assert.equal(await page.locator('.fr-art-rows li.is-new').count(), 2);
  // Reading one keeps the visit's marks; leaving and coming back clears them.
  await page.goto(served.origin + '/home', { waitUntil: 'networkidle' });
  await page.locator('.fr-panel a[data-section="articles"]').click();
  await page.waitForSelector('.fr-art-rows li');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.is-new').count(), 0);
  assert.equal(await page.locator('.fr-since-note').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('A column header\'s menu: right-click or the menu key for Sort, Move left and right, Hide with Undo and Choose columns; drag a header onto another; the order kept on this device', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.waitForSelector('.fr-art-table tbody tr');
  const heads = () => page.locator('.fr-art-table thead th').allInnerTexts().then((x) => x.map((h) => h.trim().toUpperCase()));
  assert.deepEqual(await heads(), ['TITLE', 'SOURCE', 'PUBLISHED', 'READ TIME']);
  const menu = page.locator('.fr-colmenu');
  // Sort from the menu: the title column, ascending.
  await page.locator('th[data-col="title"]').click({ button: 'right' });
  await menu.waitFor();
  assert.deepEqual(await menu.locator('[role^="menuitem"]').allInnerTexts(), ['Sort ascending', 'Sort descending'], 'the first column only sorts');
  await menu.locator('button', { hasText: 'Sort ascending' }).click();
  await page.waitForSelector('th[data-col="title"][aria-sort="ascending"]');
  await page.waitForFunction(() => [...document.querySelectorAll('.fr-art-table tbody th a')].map((a) => a.textContent).join('|') === 'Choosing an eyepiece|On short sentences|Seeing the Ring Nebula');
  // Move Source right, past Published.
  await page.locator('th[data-col="source"]').click({ button: 'right' });
  assert.equal(await menu.locator('button', { hasText: 'Move left' }).isDisabled(), true, 'already first');
  await menu.locator('button', { hasText: 'Move right' }).click();
  assert.deepEqual(await heads(), ['TITLE', 'PUBLISHED', 'SOURCE', 'READ TIME']);
  assert.match(await page.locator('.fr-art-table tbody tr').first().locator('td').nth(1).innerText(), /Deep Sky Notes|Plain Words/, 'the cells follow their column');
  // From the keyboard: the menu key on a header's button opens the same menu.
  await page.locator('th[data-col="time"] button').focus();
  await page.keyboard.press('Shift+F10');
  await menu.waitFor();
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Sort descending');
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'detached' });
  // Hide one, with Undo.
  await page.locator('th[data-col="published"]').click({ button: 'right' });
  await menu.locator('button', { hasText: 'Hide this column' }).click();
  assert.deepEqual(await heads(), ['TITLE', 'SOURCE', 'READ TIME']);
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  assert.deepEqual(await heads(), ['TITLE', 'PUBLISHED', 'SOURCE', 'READ TIME']);
  // Choose columns opens the table's own list; a column shown again lands in its place.
  await page.locator('th[data-col="time"]').click({ button: 'right' });
  await menu.locator('button', { hasText: 'Choose columns…' }).click();
  await page.waitForSelector('details[data-columns-menu][open]');
  await page.locator('details[data-columns-menu] label', { hasText: 'Author' }).locator('input').check();
  assert.deepEqual(await heads(), ['TITLE', 'PUBLISHED', 'SOURCE', 'READ TIME', 'AUTHOR']);
  await page.keyboard.press('Escape');
  // Drag Read time onto the left half of Published.
  const to = await page.locator('th[data-col="published"]').boundingBox();
  await page.locator('th[data-col="time"]').dragTo(page.locator('th[data-col="published"]'), { targetPosition: { x: 4, y: (to?.height ?? 20) / 2 } });
  assert.deepEqual(await heads(), ['TITLE', 'READ TIME', 'PUBLISHED', 'SOURCE', 'AUTHOR']);
  // Kept on this device.
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-art-table tbody tr');
  assert.deepEqual(await heads(), ['TITLE', 'READ TIME', 'PUBLISHED', 'SOURCE', 'AUTHOR']);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Articles: unread newest first as a table, then rows; search, favorites, a source, sorting, Mark all as read and Undo', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg) => page.evaluate(([f, a]) => /** @type {any} */ (window).seymour.library[f](a), [fn, arg]);
  await lib('change', seed.changes);
  await page.waitForSelector('.fr-art-table tbody tr');
  const titles = () => entries(page, '.fr-art-table tbody th a');
  assert.deepEqual(await titles(), ['Seeing the Ring Nebula', 'Choosing an eyepiece', 'On short sentences']);
  assert.match(await page.locator('.fr-head__sub').innerText(), /^3 of 3 articles/);
  // A header sorts; pressed again, the other way.
  await page.locator('.fr-art-table th button', { hasText: 'Title' }).click();
  await page.waitForFunction(() => document.querySelector('.fr-art-table tbody th a')?.textContent === 'Choosing an eyepiece');
  assert.equal(await page.locator('th[aria-sort="ascending"]').innerText(), 'TITLE');
  await page.locator('.fr-art-table th button', { hasText: 'Published' }).click();
  // Search inside Articles.
  await page.fill('input[aria-label="Search articles"]', 'nebula');
  await page.waitForFunction(() => document.querySelectorAll('.fr-art-table tbody tr').length === 1);
  await page.fill('input[aria-label="Search articles"]', '');
  await page.waitForFunction(() => document.querySelectorAll('.fr-art-table tbody tr').length === 3);
  // The source picker.
  await page.selectOption('select[aria-label="Source"]', seed.keys.plain);
  await page.waitForFunction(() => document.querySelectorAll('.fr-art-table tbody tr').length === 1);
  await page.selectOption('select[aria-label="Source"]', '');
  // Favorites: none yet, so nothing matches and Clear the filters puts them back.
  await page.locator('button', { hasText: 'Favorites' }).click();
  await page.waitForSelector('.fr-empty:has-text("Nothing matches")');
  await page.locator('button', { hasText: 'Clear the filters' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-art-table tbody tr').length === 3);
  // Rows, remembered on this device.
  await page.locator('[role="radio"]', { hasText: 'Rows' }).click();
  await page.waitForSelector('.fr-art-rows li');
  assert.deepEqual(await entries(page, '.fr-art-rows .fr-rows__title a'), ['Seeing the Ring Nebula', 'Choosing an eyepiece', 'On short sentences']);
  // Mark all as read, then Undo.
  await page.locator('button', { hasText: 'Mark all as read' }).click();
  await page.waitForSelector('.fr-empty:has-text("You’re caught up")');
  assert.equal(await page.locator('.fr-toast span').first().innerText(), 'Marked 3 articles as read');
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-art-rows li').length === 3);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-art-rows li');
  // A title opens its article.
  await page.locator('.fr-art-rows a', { hasText: 'Choosing an eyepiece' }).click();
  assert.match(new URL(page.url()).pathname, /^\/articles\/item\//);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Articles on a phone: rows, with nothing scrolling sideways; with nothing followed, how to start', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/articles', { width: 390 });
  await page.waitForSelector('.fr-empty:has-text("No articles yet")');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.waitForSelector('.fr-art-rows li');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.getElementById('fr-main')?.scrollWidth === document.getElementById('fr-main')?.clientWidth), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Views on a phone: one View button on the search row says which view you are in; it opens the views by name, and picking one switches and closes it', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/articles', { width: 390, height: 844 });
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.waitForSelector('.fr-art-rows li');
  const button = page.locator('.fr-viewmenu > summary');
  assert.equal(await button.getAttribute('aria-label'), 'View: Rows');
  // On the search row, not a row of its own.
  const [field, view] = await Promise.all([page.locator('.fr-toolbar[role="search"] > .fr-field').boundingBox(), button.boundingBox()]);
  assert.ok(field && view && Math.abs(field.y + field.height / 2 - (view.y + view.height / 2)) < 4);
  await button.click();
  assert.deepEqual(await page.locator('.fr-viewmenu .fr-art-views__name').allInnerTexts(), ['Table', 'Rows', 'Cards', 'Magazine', 'Digest']);
  await page.locator('.fr-viewmenu [role="radio"][aria-label="Cards"]').click();
  await page.waitForSelector('.fr-art-cards .fr-art-card');
  assert.equal(await page.locator('.fr-viewmenu').evaluate((d) => /** @type {HTMLDetailsElement} */ (d).open), false);
  assert.equal(await button.getAttribute('aria-label'), 'View: Cards');
  // On a computer the views show in place, as before.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForSelector('.fr-toolbar[role="search"] > .fr-art-views');
  assert.equal(await page.locator('.fr-viewmenu').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('The reader: opening marks read, the whole article fetched with Show original, progress kept, j and k, s, and a site that refuses', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  const at = (/** @type {string} */ p) => served.origin + p;
  const extra = await Promise.all([
    store.storeFetched({ key: seed.keys.plain, section: 'Articles' }, { externalId: 'w1', title: 'Dark skies', url: at('/__article/1'), publishedAt: NOW - 60_000, summary: '<p>A short summary.</p>' }, NOW),
    store.storeFetched({ key: seed.keys.plain, section: 'Articles' }, { externalId: 'w2', title: 'Behind a wall', url: at('/__blocked'), publishedAt: NOW - 120_000, summary: '<p>Only this much.</p>' }, NOW),
  ]);
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg) => page.evaluate(([f, a]) => /** @type {any} */ (window).seymour.library[f](a), [fn, arg]);
  await lib('change', [...seed.changes, ...extra.map((x) => x.change)]);
  const item = (/** @type {string} */ key) => page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('articles.item', { key: k }), key);
  await page.locator('.fr-art-table a', { hasText: 'Dark skies' }).click();
  await page.waitForSelector('.fr-reader__text :text("Paragraph 40 of the whole article")');
  assert.equal(await page.locator('h1#fr-title').innerText(), 'Dark skies');
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).ran), undefined, 'the page’s own script never ran');
  const got = await item(extra[0].key);
  assert.ok(got.readAt, 'opening it marked it read');
  assert.ok(got.fullContent.includes('Paragraph 40'), 'the whole article is kept in the library');
  assert.ok(got.words > 400);
  // Show original goes back to what the feed sent, and is kept for the article.
  await page.locator('button', { hasText: 'Show original' }).click();
  await page.waitForSelector('.fr-reader__text :text("A short summary.")');
  assert.equal((await item(extra[0].key)).fullTextChoice, 'Summary');
  await page.locator('button', { hasText: 'Show the whole article' }).click();
  await page.waitForSelector('.fr-reader__text :text("Paragraph 1 of the whole article")');
  // s favorites; progress is kept as you scroll to the end and leave.
  await page.keyboard.press('s');
  await page.waitForSelector('.fr-reader__bar button[aria-pressed="true"]');
  await page.evaluate(() => { const m = /** @type {HTMLElement} */ (document.getElementById('fr-main')); m.scrollTo(0, m.scrollHeight); });
  await page.waitForFunction(() => document.querySelector('.fr-reader__progress')?.getAttribute('aria-valuenow') === '100');
  // j moves to the next in the list (newest first: Dark skies, then Behind a wall), which refuses.
  await page.keyboard.press('j');
  await page.waitForFunction(() => document.getElementById('fr-title')?.textContent === 'Behind a wall');
  const read = await item(extra[0].key);
  assert.equal(read.progress, 1000, 'finished, and kept on leaving');
  assert.ok(read.favoritedAt);
  await page.waitForSelector('.fr-reader__note:has-text("wouldn’t give Seymour the whole article")');
  assert.ok(await page.locator('.fr-reader__text :text("Only this much.")').isVisible(), 'the summary still shows');
  assert.equal(await page.locator('.fr-reader__foot a', { hasText: 'Open on the site' }).getAttribute('href'), at('/__blocked'));
  // k goes back; m marks unread.
  await page.keyboard.press('k');
  await page.waitForFunction(() => document.getElementById('fr-title')?.textContent === 'Dark skies');
  await page.keyboard.press('m');
  await page.waitForSelector('.fr-toast:has-text("Marked as unread")');
  assert.equal((await item(extra[0].key)).readAt, null);
  // Back in the list, the article you read is still there under Unread only.
  await page.locator('.fr-reader__back').click();
  await page.waitForSelector('.fr-art-table');
  assert.ok((await entries(page, '.fr-art-table tbody th a')).includes('Behind a wall'));
  // An address for an article that isn't there.
  await page.goto(at('/articles/item/nothing-here'), { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-empty:has-text("isn’t in your library")');
  assert.deepEqual(errors.filter((e) => !/403/.test(e)), []);
  await context.close();
});

test('Add one article from a link: fetched, a favorite, its blog followed too without bringing it twice; added again, it opens', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.waitForSelector('dialog[open] .fr-option');
  await page.locator('dialog[open] .fr-option', { hasText: 'Add one article from a link' }).click();
  assert.equal(await page.locator('#fr-add-title').innerText(), 'Add one article from a link');
  await page.fill('input[aria-label="The article’s address"]', served.origin + '/__post');
  await page.locator('dialog[open] button', { hasText: 'Fetch' }).click();
  await page.waitForSelector('dialog[open] .fr-found');
  assert.equal(await page.locator('dialog[open] .fr-found .fr-card__title').innerText(), 'Owls at dusk');
  assert.match(await page.locator('dialog[open] .fr-found .fr-hint').innerText(), /^Night Walks · Kit Marsh · .*\d+ words$/);
  assert.equal(await page.inputValue('dialog[open] label:has-text("Title") input'), 'Owls at dusk');
  assert.equal(await page.isChecked('dialog[open] label:has-text("Favorite it") input'), true, 'a favorite, to read later');
  const also = page.locator('dialog[open] label:has-text("Also follow Night Walks") input');
  assert.equal(await also.isChecked(), false, 'Also follow starts unticked');
  await also.check();
  await page.locator('dialog[open] button', { hasText: 'Add the article' }).click();
  await page.waitForSelector('dialog[open] :text("Added “Owls at dusk” to Articles.")');
  await page.waitForSelector('dialog[open] :text("Its blog is followed too")');
  await page.locator('dialog[open] button', { hasText: 'Read it now' }).click();
  await page.waitForSelector('.fr-reader__text :text("Owl paragraph 30")');
  assert.equal(await page.locator('.fr-reader__kind').innerText(), 'ADDED BY YOU');
  assert.equal(await page.locator('.fr-reader__bar button[aria-pressed="true"]').count(), 1, 'a favorite');
  // The blog's other post came in; this one didn't come in a second time.
  await page.locator('.fr-reader__back').click();
  await page.waitForSelector('.fr-art-table tbody tr:has-text("Frost on the gate")');
  assert.equal(await page.locator('.fr-art-table tbody tr', { hasText: 'Owls at dusk' }).count(), 1);
  assert.equal(await page.locator('.fr-art-table tbody tr', { hasText: 'Owls at dusk' }).locator('.fr-badge').innerText(), 'Added');
  // Added again from the general Add, it's already there: it opens.
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Add one article from a link' }).click();
  await page.fill('input[aria-label="The article’s address"]', served.origin + '/__post');
  await page.locator('dialog[open] button', { hasText: 'Fetch' }).click();
  await page.waitForSelector('dialog[open] :text("is already in your library")');
  await page.locator('dialog[open] button', { hasText: 'Open it' }).click();
  await page.waitForFunction(() => document.getElementById('fr-title')?.textContent === 'Owls at dusk');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Articles’ other views: cards, a magazine, the reader beside the list, and a digest that marks read as you scroll past', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles', { width: 1280, height: 640 });
  const seed = await seedChanges();
  const more = await Promise.all(Array.from({ length: 10 }, (_, i) => store.storeFetched({ key: seed.keys.plain, section: 'Articles' },
    { externalId: `v${i}`, title: `Long read ${i + 1}`, publishedAt: NOW - (20 + i) * 3600_000, summary: `<p>${'Words to read down the page. '.repeat(30)}</p>`, imageUrl: i === 0 ? served.origin + '/icons/icon-192.png' : null }, NOW)));
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, ...more.map((m) => m.change)]);
  await page.waitForSelector('.fr-art-table tbody tr');
  const view = async (/** @type {string} */ name, /** @type {string} */ sel) => { await page.locator(`.fr-art-views [role="radio"][aria-label="${name}"]`).click(); await page.waitForSelector(sel); };
  await view('Cards', '.fr-art-cards .fr-art-card');
  assert.equal(await page.locator('.fr-art-card').count(), 13);
  await view('Magazine', '.fr-art-card--lead');
  assert.equal(await page.locator('.fr-art-card--lead .fr-art-card__title a').innerText(), 'Seeing the Ring Nebula');
  // The reader beside the list: picking a row shows it there, without leaving the list.
  await view('Reader', '.fr-art-split__pane .fr-reader__title');
  assert.equal(await page.locator('.fr-art-split__pane .fr-reader__title').innerText(), 'Seeing the Ring Nebula');
  await page.locator('.fr-art-split__list a', { hasText: 'On short sentences' }).click();
  await page.waitForFunction(() => document.querySelector('.fr-art-split__pane .fr-reader__title')?.textContent === 'On short sentences');
  assert.equal(new URL(page.url()).pathname, '/articles');
  await page.keyboard.press('j');
  await page.waitForFunction(() => document.querySelector('.fr-art-split__pane .fr-reader__title')?.textContent === 'Long read 1');
  assert.equal(await page.locator('.fr-art-split__list [aria-current="true"]').innerText(), 'Long read 1');
  // The digest: scrolling past the first two marks them read; the rest stay unread.
  await view('Digest', '.fr-art-dig');
  // It has an end when the whole list is here: no count of what's left, a way home.
  assert.equal(await page.locator('.fr-digest-end').count(), (await page.locator('.fr-more-btn').count()) ? 0 : 1);
  const unread = () => page.evaluate(() => /** @type {any} */ (window).seymour.library.query('articles.totals').then((r) => r.unread));
  const before = await unread();
  await page.evaluate(() => {
    const main = /** @type {HTMLElement} */ (document.getElementById('fr-main'));
    const third = /** @type {HTMLElement} */ (document.querySelectorAll('.fr-art-dig')[2]);
    main.scrollTo(0, third.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop + 4);
  });
  await page.waitForFunction((b) => /** @type {any} */ (window).seymour.library.query('articles.totals').then((r) => r.unread <= b - 2), before);
  assert.ok(await unread() >= before - 3, 'only what was scrolled past');
  // Other views don't mark read by scrolling.
  await view('Rows', '.fr-art-rows li');
  await page.waitForTimeout(1000); // what the digest had counted lands as it closes
  const after = await unread();
  await page.evaluate(() => { const m = /** @type {HTMLElement} */ (document.getElementById('fr-main')); m.scrollTo(0, m.scrollHeight); });
  await page.waitForTimeout(1200);
  assert.equal(await unread(), after);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Articles’ columns and filters: a column added and sorted, More filters, a muted word folding a row, the same story once, and Older than', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/settings/reading');
  const seed = await seedChanges();
  const put = (/** @type {any} */ f) => store.storeFetched({ key: seed.keys.plain, section: 'Articles' }, { publishedAt: NOW - DAY, ...f }, NOW);
  const extra = await Promise.all([
    put({ externalId: 'x1', title: 'Election night, explained', author: 'Ana Ruiz', details: { WordCount: 4000, HasImages: true } }),
    put({ externalId: 'x2', title: 'The same story', url: 'https://news.example/story' }),
    store.storeFetched({ key: seed.keys.blog, section: 'Articles' }, { externalId: 'x3', title: 'The same story', url: 'https://www.news.example/story?utm_medium=rss', publishedAt: NOW - DAY }, NOW),
    put({ externalId: 'x4', title: 'From last spring', publishedAt: NOW - 200 * DAY }),
  ]);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, ...extra.map((x) => x.change)]);
  // Mute a word in Settings > Reading. As you type, it says what it would hide; whole words
  // unless you untick it.
  const preview = page.locator('.fr-muted-preview');
  await page.fill('input[aria-label="Word or phrase to mute"]', 'elect');
  await page.waitForFunction(() => /^Matches nothing in your latest \d+ items\.$/.test(document.querySelector('.fr-muted-preview')?.textContent ?? ''));
  await page.locator('label:has-text("Whole words only") input').uncheck();
  await page.waitForFunction(() => /^Would hide 1 of your latest \d+ items: “Election night, explained”\.$/.test(document.querySelector('.fr-muted-preview')?.textContent ?? ''));
  await page.locator('label:has-text("Whole words only") input').check();
  await page.fill('input[aria-label="Word or phrase to mute"]', 'election');
  await page.waitForFunction(() => /^Would hide 1 of your latest \d+ items: “Election night, explained”\.$/.test(document.querySelector('.fr-muted-preview')?.textContent ?? ''));
  await page.locator('button', { hasText: 'Mute' }).click();
  await preview.waitFor({ state: 'detached' });
  await page.waitForSelector('.fr-muted-list :text("election")');
  await page.goto(served.origin + '/articles', { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-art-table tbody tr');
  // Folded to one line, naming the word; Show anyway brings it back.
  const folded = page.locator('.fr-art-folded', { hasText: 'Hidden: mentions “election” · Plain Words' });
  await folded.waitFor();
  await folded.locator('button', { hasText: 'Show anyway' }).click();
  await page.waitForSelector('.fr-art-table th a:has-text("Election night, explained")');
  // The same story from two sources is one row, also in the other.
  const same = page.locator('.fr-art-table tbody tr', { hasText: 'The same story' });
  assert.equal(await same.count(), 1);
  assert.match(await same.locator('.fr-art__also').innerText(), /^also in (Deep Sky Notes|Plain Words)$/);
  // A column added, then sorted by.
  await page.locator('.fr-menu summary', { hasText: 'Columns' }).click();
  await page.locator('.fr-menu__item', { hasText: 'Author' }).locator('input').check();
  await page.keyboard.press('Escape');
  await page.locator('.fr-art-table th button', { hasText: 'Author' }).click();
  await page.waitForSelector('th[aria-sort="ascending"]:has-text("Author")');
  // More filters: has images, then a read time band.
  await page.locator('button', { hasText: 'More filters' }).click();
  await page.locator('#fr-art-more button', { hasText: 'Has images' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-art-table tbody tr').length === 1);
  await page.locator('#fr-art-more button', { hasText: 'Has images' }).click();
  await page.locator('#fr-art-more button', { hasText: 'Over 15' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-art-table tbody tr').length === 1);
  assert.equal(await page.locator('button:has-text("More filters") .fr-count').innerText(), '1');
  await page.locator('#fr-art-more button', { hasText: 'Over 15' }).click();
  // Older than: the old article leaves the list, and comes back in a search.
  await page.waitForSelector('.fr-art-table tbody tr:has-text("From last spring")');
  await page.evaluate(() => /** @type {any} */ (window).seymour.library.change([{ o: 'put', t: 'Settings', k: 'articles.olderThan', v: { SettingValue: '90', CreatedAt: Date.now() } }]));
  await page.waitForFunction(() => ![...document.querySelectorAll('.fr-art-table tbody tr')].some((r) => r.textContent?.includes('From last spring')));
  await page.fill('input[aria-label="Search articles"]', 'spring');
  await page.waitForSelector('.fr-art-table tbody tr:has-text("From last spring")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Smaller promises kept: a source\'s usual days and hour on its page; Events\' agenda prints; done projects archived after the time Settings says, or never', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  // Tuesdays and Fridays around 3 PM, on this machine's clock (the browser's too).
  const local = (/** @type {number} */ weeksAgo, /** @type {number} */ weekday) => { const d = new Date(NOW - weeksAgo * 7 * 86_400_000); d.setDate(d.getDate() - d.getDay() + weekday); d.setHours(15, 5, 0, 0); return d.getTime(); };
  // A source of their own: the seed's post, at whatever hour the test runs, would move the usual hour.
  const weekly = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Twice Weekly', address: 'https://twice.example/feed', format: 'RSS', now: NOW });
  const posts = await Promise.all([1, 2, 3, 4].flatMap((w) => [2, 5].map((day) => store.storeFetched({ key: weekly.key, section: 'Articles' },
    { externalId: `sched-${w}-${day}`, title: `Week ${w}, day ${day}`, publishedAt: local(w, day) }, NOW))));
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, ...weekly.changes, ...posts.map((p) => p.change)]);
  await page.goto(served.origin + `/articles/source/${encodeURIComponent(weekly.key)}`, { waitUntil: 'networkidle' });
  const tue = await page.evaluate(() => new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(new Date(2026, 0, 6)));
  await page.waitForSelector(`.fr-head__sub:has-text("usually ${tue} and")`);
  assert.match(await page.locator('.fr-head__sub').innerText(), /usually \S+ and \S+, around 3\s?PM/);
  // Events' agenda: Print, which prints the days without the controls.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('events.view', 'agenda'));
  await page.goto(served.origin + '/events', { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-agenda');
  await page.evaluate(() => { /** @type {any} */ (window).print = () => { /** @type {any} */ (window).printed = true; }; });
  await page.locator('button.fr-events__print', { hasText: 'Print' }).click();
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).printed), true);
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('.fr-events .fr-chips').isVisible(), false, 'no filters on paper');
  assert.equal(await page.locator('.fr-agenda').isVisible(), true);
  await page.emulateMedia({ media: 'screen' });
  // Done projects: Never keeps a done one where it is; a month archives one done long ago.
  const made = store.addProject({ name: 'Old shed', now: NOW - 400 * 86_400_000 });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...made.changes, ...store.editProject(made.key, { status: 'Done' })]);
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('projects.archiveAfter', 0));
  await page.goto(served.origin + '/projects', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const status = () => page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('projects.list', { today: 0, archived: true, q: '' }).then((/** @type {any[]} */ r) => r.find((p) => p.key === k)?.status), made.key);
  assert.equal(await status(), 'Done');
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('projects.archiveAfter', 365));
  await page.goto(served.origin + '/projects', { waitUntil: 'networkidle' });
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('projects.list', { today: 0, archived: true, q: '' }).then((/** @type {any[]} */ r) => r.find((p) => p.key === k)?.status === 'Archived'), made.key);
  assert.deepEqual(errors, []);
  await context.close();
});

test('A source’s page: rules, Check now, a new name, words that fold its posts, and Unfollow with Undo', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  const notes = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Field Notes', address: served.origin + '/__feed.xml', format: 'RSS', now: NOW });
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg) => page.evaluate(([f, a]) => /** @type {any} */ (window).seymour.library[f](a), [fn, arg]);
  await lib('change', [...seed.changes, ...notes.changes]);
  await lib('deviceWrite', [{ table: 'Feeds', key: notes.key, values: { NextFetchAt: NOW + DAY } }]); // not due: it waits for Check now
  // From a row's source, to its page.
  await page.locator('.fr-art-table tbody tr', { hasText: 'On short sentences' }).locator('a', { hasText: 'Plain Words' }).click();
  await page.waitForFunction(() => /** @type {HTMLInputElement | null} */ (document.querySelector('.fr-source__input'))?.value === 'Plain Words');
  assert.match(new URL(page.url()).pathname, /^\/articles\/source\//);
  await page.goto(served.origin + `/articles/source/${encodeURIComponent(notes.key)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-source :text("Nothing from it yet.")');
  // Mark read on arrival, then Check now: its posts come in read.
  await page.locator('label:has-text("Mark read on arrival") input').check();
  await page.locator('button', { hasText: 'Check now' }).click();
  await page.waitForSelector('.fr-source .fr-rows li:has-text("Field note 3")');
  assert.ok((await entries(page, '.fr-source .fr-rows__meta')).every((m) => m.endsWith('Read')), 'they arrived read');
  // A new name.
  await page.fill('.fr-source__input', 'Field Notes Weekly');
  await page.keyboard.press('Enter');
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('source.page', { key: k }).then((r) => r.name === 'Field Notes Weekly'), notes.key);
  // Words that fold its posts, then all its posts in Articles.
  await page.fill('.fr-source__skip', 'note 2');
  await page.keyboard.press('Enter');
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('source.page', { key: k }).then((r) => JSON.parse(r.rules).skip?.[0] === 'note 2'), notes.key);
  await page.locator('button', { hasText: 'Show all its posts' }).click();
  // Now and then on CI this line never shows (not seen here): say what the list held instead.
  await page.waitForSelector('.fr-art-folded:has-text("Hidden: mentions “note 2” · Field Notes Weekly")').catch(async (e) => {
    const seen = await page.evaluate(() => ({ path: location.pathname, list: document.querySelector('.fr-art-table, .fr-art-rows, .fr-main')?.textContent?.replace(/\s+/g, ' ').slice(0, 600) }));
    const rows = await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('source.page', { key: k }).then((r) => ({ name: r.name, rules: r.rules })), notes.key);
    throw new Error(`${e.message}\nThe page: ${JSON.stringify(seen)}\nThe source: ${JSON.stringify(rows)}`);
  });
  assert.equal(await page.locator('.fr-art-table tbody th a').count(), 2);
  // Unfollow, from its page; Undo brings it back.
  await page.goto(served.origin + `/articles/source/${encodeURIComponent(notes.key)}`, { waitUntil: 'networkidle' });
  await page.locator('.fr-source button', { hasText: 'Unfollow' }).click();
  await page.waitForSelector('.fr-toast:has-text("Unfollowed Field Notes Weekly")');
  assert.equal(new URL(page.url()).pathname, '/articles');
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('source.page', { key: k }).then((r) => r.trashedAt === null), notes.key);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Translate in the reader: with the browser\'s own translator, paragraph by paragraph, then Show the original; the same language says so; without one, no button', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  const french = await store.storeFetched({ key: seed.keys.plain, section: 'Articles' }, { externalId: 'fr-1', title: 'La nébuleuse de l’Anneau', publishedAt: NOW - 3600_000,
    summary: '<p>La nébuleuse est une coquille de gaz.</p><p>On la voit en juin.</p>', language: 'fr-FR' }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, french.change]);
  // No translator in this browser: no button.
  await context.addInitScript(() => { delete (/** @type {any} */ (window)).Translator; delete (/** @type {any} */ (window)).LanguageDetector; });
  await page.goto(served.origin + `/articles/item/${encodeURIComponent(french.key)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-reader__text');
  assert.equal(await page.locator('.fr-reader__tools button', { hasText: 'Translate' }).count(), 0);
  // A stand-in for the browser's translator, as Chrome has it.
  await context.addInitScript(() => {
    /** @type {any} */ (window).Translator = {
      availability: async (/** @type {any} */ o) => (o.sourceLanguage === 'fr' && o.targetLanguage === 'en' ? 'available' : 'unavailable'),
      create: async (/** @type {any} */ o) => ({ translate: async (/** @type {string} */ text) => `[${o.sourceLanguage}→${o.targetLanguage}] ${text}`, destroy() {} }),
    };
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-reader__text');
  await page.locator('.fr-reader__tools button', { hasText: 'Translate' }).click();
  await page.waitForSelector('.fr-reader__note:has-text("Translated from French on this device.")');
  assert.deepEqual(await page.locator('.fr-reader__text p').allInnerTexts(), ['[fr→en] La nébuleuse est une coquille de gaz.', '[fr→en] On la voit en juin.']);
  await page.locator('.fr-reader__note button', { hasText: 'Show the original' }).click();
  await page.waitForFunction(() => document.querySelector('.fr-reader__text p')?.textContent === 'La nébuleuse est une coquille de gaz.');
  assert.equal(await page.locator('.fr-reader__note:has-text("Translated")').count(), 0);
  // An English article: already in English.
  const english = await store.storeFetched({ key: seed.keys.plain, section: 'Articles' }, { externalId: 'en-1', title: 'Rings of gas', publishedAt: NOW - 7200_000,
    summary: '<p>The nebula is a shell of gas.</p>', language: 'en-US' }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [english.change]);
  await page.goto(served.origin + `/articles/item/${encodeURIComponent(english.key)}`, { waitUntil: 'networkidle' });
  await page.locator('.fr-reader__tools button', { hasText: 'Translate' }).click();
  await page.waitForSelector('.fr-toast:has-text("It’s already in English.")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Related at the end of an article: earlier articles of yours that share its title\'s words, opening in the reader; none, nothing shown', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  const earlier = await store.storeFetched({ key: seed.keys.plain, section: 'Articles' }, { externalId: 'rel-1', title: 'When the Ring Nebula is highest', publishedAt: NOW - 30 * 86_400_000 }, NOW);
  const oneWord = await store.storeFetched({ key: seed.keys.plain, section: 'Articles' }, { externalId: 'rel-2', title: 'A ring for the kitchen', publishedAt: NOW - 20 * 86_400_000 }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, earlier.change, oneWord.change]);
  await page.goto(served.origin + `/articles/item/${encodeURIComponent(seed.keys.a1)}`, { waitUntil: 'networkidle' });
  const related = page.locator('.fr-related');
  await related.waitFor();
  assert.equal(await related.locator('h2').textContent(), 'Earlier in your library');
  assert.deepEqual(await related.locator('a').allInnerTexts(), ['When the Ring Nebula is highest'], 'one shared word is not enough');
  await related.locator('a').click();
  await page.waitForURL((u) => u.pathname === `/articles/item/${encodeURIComponent(earlier.key)}`);
  await page.waitForSelector('h1#fr-title:has-text("When the Ring Nebula is highest")');
  // The earlier one has nothing earlier still: no section.
  await page.waitForTimeout(500);
  assert.equal(await page.locator('.fr-related').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Links in what you read: the site, Seymour\'s preview (Read in Seymour, Save, Open on the site, always the site for this site), or the reader; the sites listed in Settings, Reading', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  const paras = Array.from({ length: 30 }, (_, i) => `<p>Paragraph ${i + 1} about the river park, long enough that Readability takes this page for an article.</p>`).join('');
  await context.route('https://news.example/story', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'text/html', headers: { 'access-control-allow-origin': '*' },
    body: `<!doctype html><html><head><title>River park reopens</title></head><body><article><h1>River park reopens</h1>${paras}</article></body></html>` }));
  await context.route('https://news.example/', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>News</p>' }));
  const linked = await store.storeFetched({ key: seed.keys.plain, section: 'Articles' }, { externalId: 'lk-1', title: 'Weekend plans', publishedAt: NOW - 3600_000,
    summary: '<p>Read <a href="https://news.example/story">the story</a> before Saturday.</p>' }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, linked.change]);
  const go = () => page.goto(served.origin + `/articles/item/${encodeURIComponent(linked.key)}`, { waitUntil: 'networkidle' });
  // Seymour's preview: the page's article in a sheet; nothing kept until asked.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('reading.links', 'preview'));
  await go();
  await page.locator('.fr-reader__text a', { hasText: 'the story' }).click();
  const sheet = page.locator('dialog.fr-linkpreview[open]');
  await sheet.locator('h2', { hasText: 'River park reopens' }).waitFor();
  await sheet.locator('.fr-linkpreview__text p', { hasText: 'Paragraph 30' }).waitFor();
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('articles.byUrl', { url: 'news.example/story' })), null, 'nothing kept yet');
  await sheet.locator('button', { hasText: 'Save to Articles' }).click();
  await page.waitForSelector('.fr-toast:has-text("Added to Articles")');
  // Always this site on the site: it opens there, and the site is listed in Settings, Reading.
  await page.locator('.fr-reader__text a', { hasText: 'the story' }).click();
  const popup = context.waitForEvent('page');
  await sheet.locator('button', { hasText: 'Always open links to news.example on the site' }).click();
  await (await popup).close();
  await page.goto(served.origin + '/settings/reading', { waitUntil: 'networkidle' });
  const sites = page.locator('section[aria-labelledby="group-linksites"]');
  await sites.locator('.fr-setrow__label', { hasText: 'news.example' }).waitFor();
  await sites.locator('button', { hasText: 'Remove' }).click();
  await sites.waitFor({ state: 'detached' });
  // The reader: the page kept (already, here) and opened.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('reading.links', 'reader'));
  await go();
  await page.locator('.fr-reader__text a', { hasText: 'the story' }).click();
  await page.waitForSelector('h1#fr-title:has-text("River park reopens")');
  assert.match(page.url(), /\/articles\/item\//);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Reading settings: Aa in the reader changes the size, width, font and spacing in place; + and − too; kept on this device and in Settings, Reading', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.goto(served.origin + `/articles/item/${encodeURIComponent(seed.keys.a1)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-reader__text', { state: 'attached' });
  const look = () => page.evaluate(() => {
    const text = /** @type {HTMLElement} */ (document.querySelector('.fr-reader__text'));
    const s = getComputedStyle(text);
    return { size: s.fontSize, leading: s.lineHeight, font: s.fontFamily, width: getComputedStyle(/** @type {HTMLElement} */ (document.querySelector('.fr-reader'))).maxWidth };
  });
  const sized = (/** @type {string} */ px) => page.waitForFunction((x) => getComputedStyle(/** @type {HTMLElement} */ (document.querySelector('.fr-reader__text'))).fontSize === x, px);
  const first = await look();
  assert.equal(first.size, '18px', 'Medium is the size the reader always had');
  assert.equal(first.width, '760px');
  assert.match(first.font, /Literata/);
  const aa = page.locator('button[aria-controls="fr-aa"]');
  assert.equal(await aa.getAttribute('aria-expanded'), 'false');
  await aa.click();
  await page.waitForSelector('#fr-aa');
  await page.locator('#fr-aa button', { hasText: 'A+' }).click();
  assert.equal(await page.locator('.fr-aa__now').textContent(), 'Large');
  await page.locator('#fr-aa [role="radio"]', { hasText: 'Wide' }).click();
  await page.locator('#fr-aa [role="radio"]', { hasText: 'Atkinson Hyperlegible' }).click();
  await page.locator('#fr-aa [role="radio"]', { hasText: 'Roomy' }).click();
  await sized('21px');
  await page.waitForFunction(() => getComputedStyle(/** @type {HTMLElement} */ (document.querySelector('.fr-reader'))).maxWidth === '960px');
  const changed = await look();
  assert.equal(changed.size, '21px');
  assert.equal(changed.width, '960px');
  assert.match(changed.font, /Atkinson/);
  assert.equal(Math.round(parseFloat(changed.leading) / 21 * 100) / 100, 1.95);
  // + and − while reading, within the five sizes.
  await aa.click();
  await page.locator('.fr-reader__title').click();
  await page.keyboard.press('+');
  await sized('25px');
  await page.keyboard.press('+');
  await page.waitForTimeout(200);
  assert.equal((await look()).size, '25px', 'Larger is the largest');
  await page.keyboard.press('-');
  await sized('21px');
  // Kept on this device, and the same four in Settings, Reading.
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-reader__text', { state: 'attached' });
  await sized('21px');
  assert.deepEqual(await look(), changed);
  await page.goto(served.origin + '/settings/reading', { waitUntil: 'networkidle' });
  await page.waitForSelector('#setting-reading-size');
  assert.equal(await page.locator('#setting-reading-size').inputValue(), '3');
  assert.equal(await page.locator('[role="radio"][aria-checked="true"]', { hasText: 'Atkinson Hyperlegible' }).count(), 1);
  await page.selectOption('#setting-reading-size', '2');
  await page.goto(served.origin + `/articles/item/${encodeURIComponent(seed.keys.a1)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-reader__text', { state: 'attached' });
  await sized('18px');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Reading extras: a highlight and a note kept and painted, exported as Markdown; I have 10 minutes; reading stats; read at the end', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  const paras = Array.from({ length: 30 }, (_, i) => `<p>Line ${i + 1} about owls and the long, slow dusk over the field.</p>`).join('');
  const long = await store.storeFetched({ key: seed.keys.plain, section: 'Articles' }, { externalId: 'r1', title: 'Owls in winter', publishedAt: NOW - 60_000, content: paras, details: { WordCount: 3000 } }, NOW);
  const short = await Promise.all([1, 2, 3].map((n) => store.storeFetched({ key: seed.keys.blog, section: 'Articles' }, { externalId: `q${n}`, title: `Quick read ${n}`, publishedAt: NOW - n * DAY, content: '<p>Brief.</p>', details: { WordCount: 900 } }, NOW)));
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, long.change, ...short.map((x) => x.change)]);
  // I have 10 minutes: the short ones that fit, shortest first.
  await page.waitForSelector('.fr-art-table tbody tr');
  await page.locator('summary', { hasText: 'I have…' }).click();
  await page.locator('.fr-menu__item', { hasText: '10 min' }).click();
  await page.waitForSelector('.fr-reader__note:has-text("articles fit")');
  assert.deepEqual((await entries(page, '.fr-art-table tbody th a')).sort(), ['Quick read 1', 'Quick read 2']);
  await page.locator('.fr-budget__off').click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-art-table tbody tr').length === 7);
  // A highlight from a selection, with h; a note from the bar.
  await page.locator('.fr-art-table a', { hasText: 'Owls in winter' }).click();
  await page.waitForSelector('.fr-reader__text :text("Line 30 about owls")');
  const select = (/** @type {string} */ words) => page.evaluate((w) => {
    const p = [...document.querySelectorAll('.fr-reader__text p')].find((x) => x.textContent?.includes(w));
    const node = /** @type {Text} */ (p?.firstChild);
    const at = (node.nodeValue ?? '').indexOf(w);
    const r = document.createRange(); r.setStart(node, at); r.setEnd(node, at + w.length);
    getSelection()?.removeAllRanges(); getSelection()?.addRange(r);
  }, words);
  await select('the long, slow dusk');
  await page.waitForSelector('.fr-selbar');
  await page.keyboard.press('h');
  await page.waitForSelector('.fr-moment__quote:has-text("the long, slow dusk")');
  await page.waitForFunction(() => /** @type {any} */ (CSS).highlights?.get('seymour')?.size === 1); // painted in the text
  await select('Line 7 about owls');
  await page.locator('.fr-selbar button', { hasText: 'Note' }).click();
  await page.waitForFunction(() => document.activeElement?.classList.contains('fr-moment__note'));
  await page.keyboard.type('Ask the warden about the barn.');
  await page.locator('h1#fr-title').click();
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('articles.moments', { key: k }).then((r) => r.some((m) => m.note === 'Ask the warden about the barn.')), long.key);
  // Removed, then back with Undo.
  await page.locator('.fr-moment', { hasText: 'the long, slow dusk' }).locator('button[aria-label="Remove"]').click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-moment').length === 1);
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-moment').length === 2);
  // Exported as Markdown, with the highlights after the text.
  await page.locator('summary', { hasText: 'Export' }).click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('.fr-menu__item', { hasText: 'As Markdown' }).click()]);
  assert.equal(file.suggestedFilename(), 'owls-in-winter.md');
  const text = readFileSync(await file.path(), 'utf8');
  assert.match(text, /^# Owls in winter\n/);
  assert.match(text, /Line 30 about owls/);
  assert.match(text, /## Your highlights and notes\n\n> the long, slow dusk/);
  assert.match(text, /> Line 7 about owls\n\nAsk the warden about the barn\./);
  // Reading stats.
  await page.locator('.fr-reader__back').click();
  await page.locator('button[aria-label="Reading stats"]').click();
  await page.waitForSelector('dialog[open] .fr-stat');
  assert.match(await page.locator('dialog[open] .fr-stat', { hasText: 'Read this week' }).innerText(), /\d/);
  assert.match(await page.locator('dialog[open] .fr-stat', { hasText: 'Days you read this month' }).innerText(), /1 day/);
  assert.match(await page.locator('dialog[open] .fr-stat', { hasText: 'With your highlights' }).innerText(), /1/);
  await page.keyboard.press('Escape');
  // Count as read at the end: opening doesn't mark it; reaching the end does.
  await page.evaluate(() => /** @type {any} */ (window).seymour.library.change([{ o: 'put', t: 'Settings', k: 'reading.markRead', v: { SettingValue: '"end"', CreatedAt: Date.now() } }]));
  await page.waitForTimeout(300);
  await page.locator('.fr-art-table a', { hasText: 'Quick read 3' }).click();
  await page.waitForSelector('h1#fr-title:has-text("Quick read 3")');
  const q3 = short[2].key;
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('articles.item', { key: k }).then((r) => r.readAt), q3); // it fits on the screen, so its end is reached at once
  assert.deepEqual(errors, []);
  await context.close();
});

// Pictures (round 14; app/pictures.js, app/picture-dress.js, app/PictureViewer.jsx): pictures
// from an outside site, a 400 by 300 one or a 16-pixel icon, each request noted.
/** @param {any} context @param {string[]} asked */
const fakePictures = (context, asked) => context.route('https://pics.example/**', (/** @type {any} */ route) => {
  const url = route.request().url();
  asked.push(url);
  const [w, h] = url.includes('tiny') ? [16, 16] : [400, 300];
  route.fulfill({ status: 200, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#3a7"/></svg>` });
});
const HERONS = '<p>Herons wait.</p>'
  + '<figure><img src="https://pics.example/heron.svg" alt="A heron standing in shallow water" width="400" height="300"></figure><p>Then they strike.</p>'
  + '<p><img src="https://pics.example/IMG_2041.svg" alt="IMG_2041.JPG"></p><p>More words about herons.</p>'
  + '<p><a href="https://site.example/herons"><img src="https://pics.example/linked.svg" alt="A heron guide on another site"></a></p>'
  + '<p><a href="https://pics.example/big.jpg"><img src="https://pics.example/small.svg" alt="A wading bird, larger when opened"></a></p>'
  + '<p>A smile <img src="https://pics.example/tiny.svg" alt=":smile:" width="16" height="16"> here.</p>';

test('Pictures: a description under a picture, one seen whole with the next a key away, zoom and Esc; a link to a page stays a link; a post\'s pictures; Load pictures When I tap', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const asked = /** @type {string[]} */ ([]);
  await fakePictures(context, asked);
  const seed = await seedChanges();
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('reading.fullText', false));
  const herons = await store.storeFetched({ key: seed.keys.plain, section: 'Articles' }, { externalId: 'pic1', title: 'How herons fish', publishedAt: NOW - 60_000, content: HERONS, details: { WordCount: 900 } }, NOW);
  // The same, at addresses this page hasn't loaded yet, for When I tap.
  const held = await store.storeFetched({ key: seed.keys.plain, section: 'Articles' }, { externalId: 'pic2', title: 'How herons nest', publishedAt: NOW - 120_000, content: HERONS.replaceAll('https://pics.example/', 'https://pics.example/held/'), details: { WordCount: 900 } }, NOW);
  const ada = await store.followSource({ section: 'Social', kind: 'Account', name: 'Ada', address: served.origin + '/@ada.rss', format: 'RSS', platform: 'Mastodon', now: NOW });
  const post = await store.storeFetched({ key: ada.key, section: 'Social' }, { externalId: 'pp1', title: 'Tiles at dawn', kind: 'Photo', content: '<p>Tiles at dawn</p>', publishedAt: NOW - 3600_000,
    media: [{ url: 'https://pics.example/tiles.svg', alt: 'Blue and white tiles' }, { url: 'https://pics.example/tiles2.svg', alt: null }], details: { Network: 'Mastodon', Account: '@ada@social.example' } }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, herons.change, held.change, ...ada.changes, post.change]);
  const go = (/** @type {string} */ p) => page.evaluate((to) => { history.pushState(null, '', to); dispatchEvent(new PopStateEvent('popstate')); }, p);
  await go(`/articles/item/${encodeURIComponent(herons.key)}`);
  // Descriptions that say something show under their pictures; a file name and an icon's don't.
  await page.waitForSelector('.sy-item-text .sy-alt');
  assert.deepEqual(await page.locator('.sy-item-text .sy-alt').allInnerTexts(), ['A heron standing in shallow water', 'A heron guide on another site', 'A wading bird, larger when opened']);
  assert.equal(await page.locator('.sy-item-text .sy-alt').first().getAttribute('aria-hidden'), 'true');
  // A picture is a button; one in a link to a page stays the link's.
  await page.waitForSelector('.sy-item-text img[src*="heron.svg"][role="button"]');
  assert.equal(await page.locator('.sy-item-text img[src*="linked.svg"]').getAttribute('data-sy-open'), null);
  assert.equal(await page.locator('.sy-item-text img[src*="tiny.svg"]').getAttribute('data-sy-open'), null);
  // Seen whole: its description, 1 of 3 (the link to a page and the icon aren't among them).
  await page.locator('.sy-item-text img[src*="heron.svg"]').click();
  const viewer = page.locator('dialog.fr-viewer[open]');
  await viewer.waitFor();
  assert.equal(await viewer.locator('.fr-viewer__count').innerText(), '1 of 3');
  assert.equal(await viewer.locator('.fr-viewer__alt').innerText(), 'A heron standing in shallow water');
  assert.match(await viewer.locator('img.fr-viewer__pic').getAttribute('src') ?? '', /heron\.svg$/);
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector('.fr-viewer__count:text("2 of 3")');
  assert.equal(await viewer.locator('.fr-viewer__alt').count(), 0, 'a file name is no description');
  await page.keyboard.press('ArrowRight');
  // A picture inside a link to a picture opens the linked one, often bigger.
  await page.waitForFunction(() => /big\.jpg$/.test(document.querySelector('img.fr-viewer__pic')?.getAttribute('src') ?? ''));
  assert.equal(await viewer.locator('.fr-viewer__step.is-next').isDisabled(), true);
  await viewer.locator('.fr-viewer__step.is-prev').click();
  await page.waitForSelector('.fr-viewer__count:text("2 of 3")');
  // A double click zooms in; 0 goes back.
  await viewer.locator('img.fr-viewer__pic').dblclick();
  await page.waitForSelector('dialog.fr-viewer.is-zoomed');
  await page.keyboard.press('0');
  await page.waitForSelector('dialog.fr-viewer:not(.is-zoomed)');
  assert.equal(await viewer.locator('a.fr-viewer__open').getAttribute('target'), '_blank');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog.fr-viewer', { state: 'detached' });
  // From the keyboard: Enter on a picture.
  await page.locator('.sy-item-text img[src*="heron.svg"]').focus();
  await page.keyboard.press('Enter');
  await viewer.waitFor();
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog.fr-viewer', { state: 'detached' });
  // A post's pictures: each opens whole, the rest a key away.
  await go(`/social/item/${encodeURIComponent(post.key)}`);
  await page.locator('.fr-post-media__open').first().click();
  await viewer.waitFor();
  assert.equal(await viewer.locator('.fr-viewer__count').innerText(), '1 of 2');
  assert.equal(await viewer.locator('.fr-viewer__alt').innerText(), 'Blue and white tiles');
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector('.fr-viewer__count:text("2 of 2")');
  assert.equal(await viewer.locator('.fr-viewer__alt').count(), 0, 'no description, no line');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog.fr-viewer', { state: 'detached' });
  // When I tap: nothing loads from the pictures' site until Show picture.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('reading.pictures', 'tap'));
  await go('/articles');
  await page.waitForSelector('.fr-art-table');
  asked.length = 0;
  await go(`/articles/item/${encodeURIComponent(held.key)}`);
  await page.waitForSelector('.sy-item-text .sy-held');
  assert.equal(await page.locator('.sy-item-text .sy-held').count(), 4);
  assert.equal(await page.locator('.sy-item-text .sy-pic-word').innerText(), ':smile:');
  await page.waitForTimeout(500);
  assert.deepEqual(asked, [], 'no picture was asked for');
  assert.equal(await page.locator('.sy-item-text .sy-held').first().getAttribute('aria-label'), 'Show picture: A heron standing in shallow water');
  await page.locator('.sy-item-text .sy-held').first().click();
  await page.waitForSelector('.sy-item-text img[src*="held/heron.svg"][role="button"]');
  await page.waitForFunction(() => /** @type {HTMLImageElement | null} */ (document.querySelector('.sy-item-text img[src*="held/heron.svg"]'))?.naturalWidth === 400);
  assert.deepEqual(asked.map((u) => new URL(u).pathname), ['/held/heron.svg']);
  assert.equal(await page.locator('.sy-item-text .sy-held').count(), 3);
  await go(`/social/item/${encodeURIComponent(post.key)}`);
  await page.locator('.fr-post-media__held', { hasText: 'Show 2 pictures' }).click();
  await page.waitForSelector('.fr-post-media__open img[src*="tiles.svg"]');
  // Always again: they load at once.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('reading.pictures', 'always'));
  await go(`/articles/item/${encodeURIComponent(held.key)}`);
  await page.waitForSelector('.sy-item-text img[src*="held/IMG_2041.svg"]');
  assert.equal(await page.locator('.sy-item-text .sy-held').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

/**
 * A finger in the picture viewer, as pointer events come: down at the stage's middle, moved
 * by (dx, dy) in ten steps, and lifted.
 * @param {any} page @param {number} dx @param {number} dy
 */
const slide = (page, dx, dy) => page.evaluate(([ddx, ddy]) => {
  const el = /** @type {HTMLElement} */ (document.querySelector('.fr-viewer__stage'));
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const fire = (/** @type {string} */ type, /** @type {number} */ cx, /** @type {number} */ cy) =>
    el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: cx, clientY: cy, button: 0 }));
  fire('pointerdown', x, y);
  for (let i = 1; i <= 10; i++) fire('pointermove', x + (ddx * i) / 10, y + (ddy * i) / 10);
  fire('pointerup', x + ddx, y + ddy);
}, [dx, dy]);

test('Pictures on a phone: a tap on a post\'s picture, swipe to the next and back, a swipe down closes; the viewer passes the accessibility checks', { skip: skip || ENGINE !== 'chromium', timeout: 60_000 }, async () => {
  // Without the page's rules, so the accessibility checker can run in it (the computer's test keeps them).
  const { page, context, errors } = await open('/social', { width: 390, height: 844, touch: true, bypassCSP: true });
  await fakePictures(context, []);
  const ada = await store.followSource({ section: 'Social', kind: 'Account', name: 'Ada', address: served.origin + '/@ada.rss', format: 'RSS', platform: 'Mastodon', now: NOW });
  const post = await store.storeFetched({ key: ada.key, section: 'Social' }, { externalId: 'pp2', title: 'Three herons', kind: 'Photo', content: '<p>Three herons</p>', publishedAt: NOW - 3600_000,
    media: ['one', 'two', 'three'].map((n) => ({ url: `https://pics.example/${n}.svg`, alt: `Heron ${n}` })), details: { Network: 'Mastodon', Account: '@ada@social.example' } }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...ada.changes, post.change]);
  await page.waitForSelector('.fr-post-cardrow .fr-post-media__open');
  await page.locator('.fr-post-media__open').nth(1).tap();
  const viewer = page.locator('dialog.fr-viewer[open]');
  await viewer.waitFor();
  assert.equal(await viewer.locator('.fr-viewer__count').innerText(), '2 of 3');
  await page.addScriptTag({ content: AXE });
  const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document.querySelector('dialog.fr-viewer'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
  assert.deepEqual(r.violations.map((/** @type {any} */ x) => `${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
  await slide(page, -150, 0);
  await page.waitForSelector('.fr-viewer__count:text("3 of 3")');
  await slide(page, 150, 10);
  await page.waitForSelector('.fr-viewer__count:text("2 of 3")');
  await slide(page, 20, 10); // too short: nothing
  assert.equal(await viewer.locator('.fr-viewer__count').innerText(), '2 of 3');
  await slide(page, 0, 200);
  await page.waitForSelector('dialog.fr-viewer', { state: 'detached' });
  assert.deepEqual(errors, []);
  await context.close();
});

test('Lists you can drive: j and k, s, m and Enter; x to select, the bar acts on all with one Undo; a row\'s menu on right-click, Move to Trash; single-key shortcuts off', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  const state = (/** @type {string} */ key) => page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('swipe.item', { key: k }), key);
  const row = (/** @type {string} */ key) => page.locator(`.fr-art-table tr[data-item="${key}"]`);
  await row(seed.keys.a1).waitFor();
  // j marks the first row, then the next; k goes back.
  await page.keyboard.press('j');
  await page.waitForSelector(`tr[data-item="${seed.keys.a1}"][data-cursor]`);
  await page.keyboard.press('j');
  await page.waitForSelector(`tr[data-item="${seed.keys.a2}"][data-cursor]`);
  assert.equal(await page.locator('[data-cursor]').count(), 1);
  // s favorites the marked one, with Undo.
  await page.keyboard.press('s');
  await page.waitForSelector('[role="status"]:has-text("Made a favorite")');
  assert.ok((await state(seed.keys.a2)).favoritedAt);
  // x selects it, k and x the one above: the bar acts on both, and Undo puts each back.
  await page.keyboard.press('x');
  await page.waitForSelector('.fr-picked:has-text("1 selected")');
  await page.keyboard.press('k');
  await page.keyboard.press('x');
  await page.waitForSelector('.fr-picked:has-text("2 selected")');
  assert.equal(await page.locator('[data-picked]').count(), 2);
  await page.locator('.fr-picked button', { hasText: 'Mark read' }).click();
  await page.waitForSelector('[role="status"]:has-text("Marked 2 read")');
  assert.equal(await page.locator('.fr-picked').count(), 0, 'the selection is done with');
  assert.ok((await state(seed.keys.a1)).readAt && (await state(seed.keys.a2)).readAt);
  await page.locator('[role="status"] button', { hasText: 'Undo' }).click();
  await page.waitForFunction(async (keys) => {
    const lib = /** @type {any} */ (window).seymour.library;
    return (await Promise.all(keys.map((k) => lib.query('swipe.item', { key: k })))).every((s) => s.readAt === null);
  }, [seed.keys.a1, seed.keys.a2]);
  // A right-click opens the row's menu; Move to Trash, then Undo.
  await row(seed.keys.a3).waitFor();
  await row(seed.keys.a3).click({ button: 'right' });
  const menu = page.locator('.fr-rowmenu[role="menu"]');
  await menu.locator('[role="menuitem"]', { hasText: 'Move to Trash' }).waitFor();
  assert.deepEqual(await menu.locator('[role="menuitem"]').allInnerTexts(), ['Open', 'Mark as read', 'Make a favorite', 'Add Task', 'Select', 'Move to Trash']);
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Open', 'the first item has the focus');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Mark as read');
  await menu.locator('[role="menuitem"]', { hasText: 'Move to Trash' }).click();
  await page.waitForSelector('[role="status"]:has-text("Moved 1 to the Trash")');
  await row(seed.keys.a3).waitFor({ state: 'detached' });
  await page.locator('[role="status"] button', { hasText: 'Undo' }).click();
  await row(seed.keys.a3).waitFor();
  // Select from the menu; then a click on another row selects it rather than opening it.
  await row(seed.keys.a3).click({ button: 'right' });
  await menu.locator('[role="menuitem"]', { hasText: 'Select' }).click();
  await page.waitForSelector('.fr-picked:has-text("1 selected")');
  await row(seed.keys.a1).locator('a', { hasText: 'Seeing the Ring Nebula' }).click();
  await page.waitForSelector('.fr-picked:has-text("2 selected")');
  assert.equal(new URL(page.url()).pathname, '/articles');
  // On a picked row, the menu acts on them all.
  await row(seed.keys.a1).click({ button: 'right' });
  await page.waitForSelector('.fr-rowmenu:has-text("2 selected")');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.fr-rowmenu', { state: 'detached' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.fr-picked', { state: 'detached' });
  // Enter opens the marked row.
  await page.keyboard.press('j');
  await page.waitForSelector('[data-cursor]');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname.startsWith('/articles/item/'));
  // Single-key shortcuts off: j, / and the rest do nothing; Settings, Keyboard lists every key.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('keyboard.single', false));
  await page.goBack();
  await row(seed.keys.a1).waitFor();
  await page.keyboard.press('j');
  await page.keyboard.press('/');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('[data-cursor]').count(), 0);
  assert.equal(new URL(page.url()).pathname, '/articles');
  await page.evaluate(() => { history.pushState(null, '', '/settings/keyboard'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('.fr-setcard:has-text("Every key") :text("Down the list")');
  assert.equal(await page.locator('#setting-keyboard-single').isChecked(), false);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Lists on a phone: a long press opens a row\'s menu, Select, then taps select more; the bar marks them all read; the menu passes the accessibility checks', { skip: skip || ENGINE !== 'chromium', timeout: 60_000 }, async () => {
  // Without the page's rules, so the accessibility checker can run in it.
  const { page, context, errors } = await open('/articles', { width: 390, height: 844, touch: true, bypassCSP: true });
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.evaluate(() => /** @type {any} */ (window).seymour.gestures());
  const sel = (/** @type {string} */ key) => `.fr-rows__row[data-item="${key}"]`;
  await page.waitForSelector(sel(seed.keys.a2));
  // A finger held still on a row.
  await page.evaluate((s) => {
    const el = /** @type {HTMLElement} */ (document.querySelector(s));
    const r = el.getBoundingClientRect();
    const touch = new Touch({ identifier: 3, target: el, clientX: r.left + 60, clientY: r.top + 20 });
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [touch], changedTouches: [touch] }));
  }, sel(seed.keys.a2));
  await page.waitForSelector('.fr-rowmenu[role="menu"]');
  await page.evaluate((s) => {
    const el = /** @type {HTMLElement} */ (document.querySelector(s));
    const touch = new Touch({ identifier: 3, target: el, clientX: 0, clientY: 0 });
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: [touch] }));
  }, sel(seed.keys.a2));
  await page.addScriptTag({ content: AXE });
  const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document.querySelector('.fr-rowmenu'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
  assert.deepEqual(r.violations.map((/** @type {any} */ x) => `${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
  await page.locator('.fr-rowmenu [role="menuitem"]', { hasText: 'Select' }).tap();
  await page.waitForSelector('.fr-picked:has-text("1 selected")');
  await page.locator(sel(seed.keys.a3)).tap();
  await page.waitForSelector('.fr-picked:has-text("2 selected")');
  assert.equal(new URL(page.url()).pathname, '/articles');
  const r2 = await page.evaluate(() => /** @type {any} */ (window).axe.run(document.querySelector('.fr-picked'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
  assert.deepEqual(r2.violations.map((/** @type {any} */ x) => `${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
  await page.locator('.fr-picked button', { hasText: 'Mark read' }).tap();
  await page.waitForSelector('[role="status"]:has-text("Marked 2 read")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('How Seymour looks: Paper and Sepia, a larger text size, more contrast, less motion, larger controls; the reader in its own colors, justified', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/settings/appearance');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  const root = (/** @type {string} */ name) => page.evaluate((n) => document.documentElement.dataset[n] ?? null, name);
  await page.selectOption('#setting-appearance-theme', 'sepia');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'sepia');
  // The phone's bar above the page takes the theme's background.
  assert.equal(await page.evaluate(() => document.querySelector('meta[name="theme-color"]')?.getAttribute('content')), await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim()));
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(230, 220, 200)');
  await page.selectOption('#setting-appearance-theme', 'paper');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'paper');
  // Seymour's own words larger; the body's size follows.
  await page.selectOption('#setting-appearance-textSize', 'large');
  await page.waitForFunction(() => getComputedStyle(document.body).fontSize === '16.875px');
  // Accessibility: more contrast, less motion, larger controls.
  await page.locator('.fr-snav a', { hasText: 'Accessibility' }).click();
  await page.locator('.fr-setrow', { hasText: 'Contrast' }).locator('[role="radio"]', { hasText: 'More' }).click();
  await page.waitForFunction(() => document.documentElement.dataset.contrast === 'more');
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--muted').trim()), '#3a3630');
  await page.locator('.fr-setrow', { hasText: 'Motion' }).locator('[role="radio"]', { hasText: 'Less' }).click();
  await page.waitForFunction(() => document.documentElement.dataset.motion === 'less');
  assert.equal(await page.evaluate(() => getComputedStyle(/** @type {Element} */ (document.querySelector('.fr-switch')), '::after').transitionDuration), '0s');
  await page.locator('#setting-access-largeControls').check();
  await page.waitForFunction(() => document.documentElement.dataset.controls === 'large');
  assert.ok(await page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('.fr-snav__item')).getBoundingClientRect().height >= 44));
  await page.selectOption('#setting-access-longPress', '800');
  // The reader: Sepia on its own, justified.
  await page.locator('.fr-snav a', { hasText: 'Reading' }).click();
  await page.selectOption('#setting-reading-theme', 'sepia');
  await page.locator('#setting-reading-justify').check();
  await page.evaluate((k) => { history.pushState(null, '', `/articles/item/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, seed.keys.a1);
  await page.waitForSelector('article.fr-reader[data-theme="sepia"]');
  assert.equal(await page.evaluate(() => getComputedStyle(/** @type {Element} */ (document.querySelector('article.fr-reader'))).backgroundColor), 'rgb(230, 220, 200)');
  assert.equal(await page.evaluate(() => getComputedStyle(/** @type {Element} */ (document.querySelector('.fr-reader__text'))).textAlign), 'justify');
  assert.equal(await root('theme'), 'paper', 'the app around it keeps its own');
  // Kept on this device: still so after the page opens again.
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'paper' && document.documentElement.dataset.contrast === 'more' && document.documentElement.style.fontSize === '112.5%');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Paper and Sepia, each also with more contrast, pass the color checks on a list, the reader and Settings', { skip: skip || ENGINE !== 'chromium', timeout: 240_000 }, async () => {
  const seed = await seedChanges();
  for (const theme of ['paper', 'sepia']) {
    for (const contrast of ['system', 'more']) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, bypassCSP: true, serviceWorkers: 'block' });
      const page = await context.newPage();
      await page.goto(served.origin + '/articles', { waitUntil: 'networkidle' });
      await page.waitForFunction(() => /** @type {any} */ (window).seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
      await page.evaluate(async ([c, th, co]) => {
        const s = /** @type {any} */ (window).seymour;
        await s.library.change(c);
        await s.setPref('appearance.theme', th);
        await s.setPref('access.contrast', co);
      }, [seed.changes, theme, contrast]);
      await page.waitForFunction((th) => document.documentElement.dataset.theme === th, theme);
      for (const path of ['/articles', `/articles/item/${encodeURIComponent(seed.keys.a1)}`, '/settings/accessibility']) {
        await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
        await page.waitForTimeout(600);
        if (!(await page.evaluate(() => Boolean(/** @type {any} */ (window).axe)))) await page.addScriptTag({ content: AXE });
        const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['color-contrast'] }));
        assert.deepEqual(r.violations.flatMap((/** @type {any} */ x) => x.nodes.slice(0, 4).map((/** @type {any} */ n) => `${theme} ${contrast} ${path}: ${n.target.join(' ')}: ${n.any?.[0]?.message ?? ''}`)), []);
      }
      await context.close();
    }
  }
});

test('The requests log: off until you turn it on; then each request that leaves, what for, where (no query, keys hidden) and how it went; Clear the log', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/settings/privacy');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  const count = () => page.evaluate(() => /** @type {any} */ (window).seymour.library.query('privacy.requests', {}).then((/** @type {any[]} */ r) => r.length));
  // Off: a check of every source leaves nothing noted.
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
  await page.waitForTimeout(1500);
  assert.equal(await count(), 0);
  assert.equal(await page.locator('section[aria-labelledby="group-requests"]').count(), 0, 'nothing shown while off and empty');
  // On: the sources' checks, and the page's own requests, with the address cleaned.
  await page.locator('.fr-setrow', { hasText: 'Keep a log of what leaves this device' }).locator('input').check();
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
  await page.evaluate(() => fetch('/api/fetch?url=' + encodeURIComponent('https://example.org/feed/0123456789abcdef0123?token=secret'), { method: 'HEAD' }).catch(() => null));
  await page.locator('section[aria-labelledby="group-requests"] tbody tr').first().waitFor();
  await page.waitForSelector('section[aria-labelledby="group-requests"] td:has-text("Checking a source")');
  const looked = page.locator('section[aria-labelledby="group-requests"] tbody tr', { hasText: 'example.org' });
  await looked.waitFor();
  assert.match(await looked.innerText(), /A page or picture[\s\S]*through Seymour’s relay[\s\S]*example\.org\/feed\/•••/);
  assert.doesNotMatch(await page.locator('section[aria-labelledby="group-requests"]').innerText(), /secret|token/);
  // Clear the log.
  await page.locator('section[aria-labelledby="group-requests"] button', { hasText: 'Clear the log' }).click();
  await page.waitForSelector('section[aria-labelledby="group-requests"]:has-text("Nothing yet.")');
  assert.equal(await count(), 0);
  // Off again: nothing more noted.
  await page.locator('.fr-setrow', { hasText: 'Keep a log of what leaves this device' }).locator('input').uncheck();
  await page.evaluate(() => fetch('/api/config').catch(() => null));
  await page.waitForTimeout(800);
  assert.equal(await count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Settings\' housekeeping: history cleared by kind with Undo (searches, how far you read, where you were); Recent changes with Undo; a settings file saved and brought in', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/settings/privacy');
  const seed = await seedChanges();
  await page.evaluate(async ([c, a1]) => {
    const s = /** @type {any} */ (window).seymour;
    await s.library.change(c);
    await s.library.change([{ o: 'set', t: 'Posts', k: a1, v: { Progress: 420, ProgressAt: Date.now() } }]);
    await s.setPref('search.recent', ['owls', 'ring nebula']);
  }, [seed.changes, seed.keys.a1]);
  const row = (/** @type {string} */ label) => page.locator('.fr-setrow', { has: page.locator('.fr-setrow__label', { hasText: label }) });
  await row('Recent searches').locator('.fr-setrow__help', { hasText: '2 kept on this device' }).waitFor();
  await row('How far you’ve read').locator('.fr-setrow__help', { hasText: 'One article reopens where you stopped' }).waitFor();
  assert.equal(await row('Where you were in episodes and videos').locator('button').isDisabled(), true, 'nothing to clear');
  // How far you read: forgotten, the article still unread; Undo puts it back.
  await row('How far you’ve read').locator('button', { hasText: 'Clear' }).click();
  await page.waitForSelector('.fr-toast:has-text("Forgot how far you’d read in one article")');
  await until(page, () => /** @type {any} */ (window).seymour.library.query('privacy.progress', { sections: ['Articles'] }).then((/** @type {any[]} */ r) => r.length === 0));
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await until(page, () => /** @type {any} */ (window).seymour.library.query('privacy.progress', { sections: ['Articles'] }).then((/** @type {any[]} */ r) => r.length === 1 && r[0].progress === 420));
  // Recent searches: cleared.
  await row('Recent searches').locator('button', { hasText: 'Clear' }).click();
  await row('Recent searches').locator('.fr-setrow__help', { hasText: 'None kept on this device.' }).waitFor();
  // Recent changes: a theme changed, then put back from Advanced.
  await page.goto(served.origin + '/settings/appearance', { waitUntil: 'networkidle' });
  await page.selectOption('#setting-appearance-theme', 'light');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'daylight');
  await context.route('**/api/health', (/** @type {any} */ r) => r.fulfill({ status: 200, contentType: 'text/plain', body: 'ok' }));
  await page.evaluate(() => { history.pushState(null, '', '/settings/advanced'); dispatchEvent(new PopStateEvent('popstate')); });
  const change = page.locator('.fr-history li', { hasText: 'Theme' });
  await change.waitFor();
  assert.match(await change.innerText(), /From This device’s to Light/);
  await change.locator('button', { hasText: 'Undo' }).click();
  await page.waitForSelector('.fr-toast:has-text("Put Theme back")');
  // Back to the device's own (dark in Chromium's tests; Playwright's Firefox says light, the same as Light).
  await page.waitForFunction(() => document.documentElement.dataset.theme === (matchMedia('(prefers-color-scheme: dark)').matches ? 'midnight' : 'daylight'));
  // A settings file: saved with what's changed, then one brought in (a key Seymour doesn't know, and a value a setting doesn't take, left out).
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('reading.justify', true));
  const saving = page.waitForEvent('download');
  await page.locator('button', { hasText: 'Save a settings file' }).click();
  const saved = JSON.parse(readFileSync(await (await saving).path(), 'utf8'));
  assert.equal(saved.format, 'seymour-settings');
  assert.equal(saved.settings['reading.justify'], true);
  const bringing = page.waitForEvent('filechooser');
  await page.locator('button', { hasText: 'Bring in a settings file…' }).click();
  await (await bringing).setFiles({ name: 'mine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'seymour-settings', version: 1,
    settings: { 'reading.justify': false, 'playback.speed': 1.5, 'no.such.setting': 1, 'playback.back': 999 } })) });
  await page.waitForSelector('.fr-toast:has-text("Brought in 2 settings")');
  await until(page, () => /** @type {any} */ (window).seymour.library.query('settings.all').then((/** @type {any[]} */ r) => r.some((x) => x.key === 'playback.speed' && x.value === '1.5')));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Accent and density: chosen in Settings, Appearance, the accent toned for each theme passes the color checks, and density moves the rows closer or apart', { skip: skip || ENGINE !== 'chromium', timeout: 240_000 }, async () => {
  const seed = await seedChanges();
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, bypassCSP: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.goto(served.origin + '/settings/appearance', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => /** @type {any} */ (window).seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  await page.evaluate(async (c) => { await /** @type {any} */ (window).seymour.library.change(c); }, seed.changes);
  // Chosen in Settings: the page takes the accent at once.
  await page.selectOption('#setting-appearance-accent', 'orange');
  await page.waitForFunction(() => document.documentElement.dataset.accent === 'orange');
  const accent = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
  for (const [theme, accentName] of [['dark', 'orange'], ['light', 'orange'], ['sepia', 'purple'], ['light', 'teal'], ['dark', 'rose'], ['paper', 'blue']]) {
    await page.evaluate(async ([th, a]) => { const s = /** @type {any} */ (window).seymour; await s.setPref('appearance.theme', th); await s.setPref('appearance.accent', a); }, [theme, accentName]);
    await page.waitForFunction((a) => document.documentElement.dataset.accent === a, accentName);
    assert.notEqual(await accent(), '#267937', `${theme} ${accentName} isn't the default green`);
    for (const path of ['/articles', `/articles/item/${encodeURIComponent(seed.keys.a1)}`, '/settings/appearance']) {
      await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
      await page.waitForTimeout(500);
      if (!(await page.evaluate(() => Boolean(/** @type {any} */ (window).axe)))) await page.addScriptTag({ content: AXE });
      const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['color-contrast'] }));
      assert.deepEqual(r.violations.flatMap((/** @type {any} */ x) => x.nodes.slice(0, 4).map((/** @type {any} */ n) => `${theme} ${accentName} ${path}: ${n.target.join(' ')}: ${n.any?.[0]?.message ?? ''}`)), []);
    }
  }
  // Green again takes the attribute away.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('appearance.accent', 'green'));
  await page.waitForFunction(() => document.documentElement.dataset.accent === undefined);
  // Density: the rows of a table sit closer, then further apart.
  await page.evaluate(() => { history.pushState(null, '', '/articles'); dispatchEvent(new PopStateEvent('popstate')); });
  const cell = () => page.evaluate(() => { const td = document.querySelector('.fr-table tbody td, .fr-rows__row'); return td ? parseFloat(getComputedStyle(td).paddingTop) : -1; });
  await page.waitForSelector('.fr-table tbody td, .fr-rows__row');
  assert.equal(await cell(), 9);
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('appearance.density', 'compact'));
  await page.waitForFunction(() => document.documentElement.dataset.density === 'compact');
  assert.equal(await cell(), 4);
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('appearance.density', 'roomy'));
  await page.waitForFunction(() => document.documentElement.dataset.density === 'roomy');
  assert.equal(await cell(), 14);
  // Labels on icons: the switch in Appearance; then the screen's icon-only buttons show their names, and the reader's bar too.
  await page.evaluate(() => { history.pushState(null, '', '/settings/appearance'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('#setting-appearance-iconLabels').check();
  await page.waitForFunction(() => document.documentElement.dataset.labels === 'on');
  await page.evaluate(() => { history.pushState(null, '', '/articles'); dispatchEvent(new PopStateEvent('popstate')); });
  const stats = page.locator('.fr-head button[aria-label="Reading stats"]');
  await stats.waitFor();
  assert.equal(await stats.evaluate((b) => getComputedStyle(b, '::after').content), '"Reading stats"');
  assert.ok((await stats.evaluate((b) => b.getBoundingClientRect().width)) > 100, 'wide enough for its words');
  await page.evaluate((k) => { history.pushState(null, '', `/articles/item/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, seed.keys.a1);
  await page.waitForSelector('.fr-reader__bar .fr-iconbtn');
  assert.match(await page.locator('.fr-reader__bar .fr-iconbtn').first().evaluate((b) => getComputedStyle(b, '::after').content), /^"Previous/);
  const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['color-contrast', 'button-name', 'target-size'] }));
  assert.deepEqual(r.violations.map((/** @type {any} */ x) => `labels on: ${x.id}`), []);
  // Off again, the buttons are round icons.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('appearance.iconLabels', false));
  await page.waitForFunction(() => document.documentElement.dataset.labels === undefined);
  assert.equal(await page.locator('.fr-reader__bar .fr-iconbtn').first().evaluate((b) => getComputedStyle(b, '::after').content), 'none');
  await context.close();
});

test('Undo stays as long as Settings, General says; Advanced has how long to wait for an answer', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/settings/general');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.selectOption('#setting-general-undoFor', '5');
  await page.goto(served.origin + '/articles', { waitUntil: 'networkidle' });
  await page.locator('button', { hasText: 'Mark all as read' }).click();
  const toast = page.locator('.fr-toast', { has: page.locator('button', { hasText: 'Undo' }) });
  await toast.waitFor();
  const shown = Date.now();
  await toast.waitFor({ state: 'detached', timeout: 9000 });
  const lasted = Date.now() - shown;
  assert.ok(lasted > 3500 && lasted < 7000, `about five seconds (${lasted} ms)`);
  await context.route('**/api/health', (/** @type {any} */ r) => r.fulfill({ status: 200, contentType: 'text/plain', body: 'ok' }));
  await page.evaluate(() => { history.pushState(null, '', '/settings/advanced'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.selectOption('#setting-advanced-timeout', '60');
  await until(page, () => /** @type {any} */ (window).seymour.library.query('settings.all').then((/** @type {any[]} */ r) => r.some((x) => x.key === 'advanced.timeout' && x.value === '60')));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Check sources, in Settings, General: a source without its own waits that long after a check, and its page says what the usual is (12.2)', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/settings/general');
  const notes = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Field Notes', address: served.origin + '/__feed.xml', format: 'RSS', now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), notes.changes);
  assert.equal(await page.locator('#setting-general-checkEvery').inputValue(), '60', 'every hour, unless changed');
  await page.selectOption('#setting-general-checkEvery', '1440');
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
  const due = (/** @type {number} */ hours) => page.evaluate(([k, h]) => /** @type {any} */ (window).seymour.library.query('checker.due', { now: Date.now() + Number(h) * 3600_000 })
    .then((/** @type {any[]} */ r) => r.some((x) => x.key === k)), [notes.key, hours]);
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('source.page', { key: k }).then((r) => r.lastFetchedAt > 0), notes.key);
  assert.equal(await due(2), false, 'not in two hours');
  assert.equal(await due(25), true, 'in a day');
  // Its page: the first choice is the usual, as Settings has it.
  await page.evaluate((k) => { history.pushState(null, '', `/articles/source/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, notes.key);
  const pick = page.locator('label:has-text("Check it") select');
  await pick.waitFor();
  assert.equal(await pick.locator('option').first().innerText(), 'Once a day (the usual)');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Settings, Advanced: Diagnostics says which Seymour, the device, the library, sync and the server, and copies it for a report; the developer log, all or only problems', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/home');
  await context.route('**/api/health', (/** @type {any} */ r) => r.fulfill({ status: 200, contentType: 'text/plain', body: 'ok' }));
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const seed = await seedChanges();
  await page.evaluate(async (c) => {
    const lib = /** @type {any} */ (window).seymour.library;
    await lib.change(c);
    await lib.logEvent('items.refreshed', { platform: 'YouTube', count: 3, gone: 0 }, {});
    await lib.logProblem('item.full-text-failed', { site: 'paywall.example' }, { about: 'paywall.example', detail: 'answered 403' });
  }, seed.changes);
  await page.evaluate(() => { history.pushState(null, '', '/settings/advanced'); dispatchEvent(new PopStateEvent('popstate')); });
  const row = (/** @type {string} */ k) => page.locator('.fr-diag__row', { has: page.locator('dt', { hasText: new RegExp(`^${k}$`) }) }).locator('dd');
  await page.waitForSelector('.fr-setcard:has-text("Diagnostics")');
  assert.match(await row('Seymour').innerText(), /^Version .+, built \d{4}-\d\d-\d\d$/);
  assert.match(await row('This device').innerText(), /Chrome|Firefox/);
  await page.waitForFunction(() => /4 items, 3 sources/.test(document.querySelector('.fr-diag')?.textContent ?? ''));
  assert.match(await row('Sync').innerText(), /Not connected/);
  await page.waitForFunction(() => /Answers \(\d+ ms\)/.test(document.querySelector('.fr-diag')?.textContent ?? ''));
  assert.equal(await page.locator('.fr-setcard', { hasText: 'Its settings come with' }).count(), 0, 'no placeholder in Advanced any more');
  // The developer log: newest first; Only warnings and errors.
  await page.waitForSelector('.fr-log__entry.is-warning, .fr-log__entry.is-error');
  const texts = await page.locator('.fr-log__text').allInnerTexts();
  assert.ok(texts.some((x) => /paywall\.example/.test(x)), texts.join(' | '));
  await page.locator('label:has-text("Only warnings and errors") input').check();
  await page.waitForFunction(() => [...document.querySelectorAll('.fr-log__entry')].every((e) => e.matches('.is-warning, .is-error')));
  // Copy for a report.
  await page.locator('button', { hasText: 'Copy for a report' }).click();
  await page.waitForSelector('[role="status"]:has-text("Diagnostics copied"), [role="status"]:has-text("didn’t allow copying")');
  if (await page.locator('[role="status"]:has-text("Diagnostics copied")').count()) {
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(copied, /^Seymour: Version /);
    assert.match(copied, /Recent problems:\n.*Warning.*item\.full-text-failed/s);
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test('Listening and playing: Listen\'s voice and speed with Hear it; Play Up next on, off; back 5 seconds after a long pause', { skip: notIn('firefox', 'audio doesn\'t play in headless Firefox'), timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/settings/reading');
  // What the browser is asked to say, kept instead of said.
  await page.evaluate(() => {
    /** @type {any} */ (window).__spoken = [];
    speechSynthesis.speak = (u) => { /** @type {any} */ (window).__spoken.push({ text: u.text, rate: u.rate }); setTimeout(() => u.onend?.(new Event('end')), 5); };
  });
  await page.waitForSelector('#setting-reading-voice');
  assert.equal(await page.locator('#setting-reading-voice option').first().innerText(), 'This device’s');
  await page.selectOption('#setting-reading-rate', '1.5');
  await page.locator('.fr-voicepick button', { hasText: 'Hear it' }).click();
  await page.waitForFunction(() => /** @type {any} */ (window).__spoken.length === 1);
  assert.deepEqual(await page.evaluate(() => /** @type {any} */ (window).__spoken[0]), { text: 'This is how Seymour reads an article aloud.', rate: 1.5 });
  // Listen in the reader at that speed.
  const seed = await seedChanges();
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('reading.fullText', false));
  const a = await store.storeFetched({ key: seed.keys.plain, section: 'Articles' }, { externalId: 'l1', title: 'Owls at night', publishedAt: NOW - 60_000, content: '<p>Owls hunt at night.</p><p>They hear very well.</p>', details: { WordCount: 900 } }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, a.change]);
  await page.evaluate((k) => { history.pushState(null, '', `/articles/item/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, a.key);
  await page.waitForSelector('.fr-reader__text :text("They hear very well")');
  await page.evaluate(() => { /** @type {any} */ (window).__spoken = []; });
  await page.keyboard.press('l');
  await page.waitForFunction(() => /** @type {any} */ (window).__spoken.length >= 2);
  assert.ok((await page.evaluate(() => /** @type {any} */ (window).__spoken)).every((/** @type {any} */ u) => u.rate === 1.5));
  // Play Up next on, off: an episode that ends doesn't start the next.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('playback.continue', false));
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'The Quiet Hour', address: served.origin + '/__pod.xml', format: 'RSS', now: NOW });
  const ep = (/** @type {string} */ id, /** @type {string} */ title, /** @type {number} */ secs) => store.storeFetched({ key: show.key, section: 'Podcasts' },
    { externalId: id, title, publishedAt: NOW - 60_000, details: { AudioURL: `${served.origin}/__audio/${secs}`, AudioType: 'audio/wav', DurationSeconds: secs } }, NOW);
  const eps = await Promise.all([ep('q1', 'Short one', 3), ep('q2', 'Next one', 20), ep('q3', 'Long one', 30)]);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...show.changes, ...eps.map((e) => e.change), ...store.queue(eps[1].key, 'a0', NOW)]);
  await page.evaluate(() => { history.pushState(null, '', '/podcasts'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('button[aria-label="Play Short one"]').click();
  await page.waitForSelector('.fr-pbar .fr-pbar__title:has-text("Short one")');
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }).then((r) => r.readAt != null), eps[0].key, { timeout: 20_000 });
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('.fr-pbar .fr-pbar__title').innerText(), 'Short one', 'it stopped at the end');
  assert.ok((await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }), eps[1].key)).queued, 'the next is still waiting in Up next');
  // Back 5 seconds after a pause of a minute or more (the clock moved on, not the test).
  await page.locator('button[aria-label="Play Long one"]').click();
  await page.waitForSelector('.fr-pbar .fr-pbar__title:has-text("Long one")');
  await page.evaluate(() => { const a = /** @type {HTMLAudioElement} */ (/** @type {any} */ (window).seymour.media()); a.currentTime = 12; });
  await page.waitForFunction(() => { const a = /** @type {HTMLAudioElement | null} */ (/** @type {any} */ (window).seymour.media()); return a != null && a.currentTime >= 12 && !a.paused; });
  const at = await page.evaluate(async () => {
    const a = /** @type {HTMLAudioElement} */ (/** @type {any} */ (window).seymour.media());
    a.pause();
    await new Promise((r) => setTimeout(r, 100));
    const was = a.currentTime;
    const realNow = Date.now;
    Date.now = () => realNow() + 90_000;
    const played = new Promise((r) => a.addEventListener('play', () => setTimeout(r, 50), { once: true }));
    await a.play();
    await played;
    const now = a.currentTime;
    Date.now = realNow;
    return { was, now };
  });
  assert.ok(at.was - at.now >= 4.5 && at.was - at.now <= 5.5, `went back 5 seconds (${at.was} to ${at.now})`);
  assert.deepEqual(errors, []);
  await context.close();
});

test('The panel\'s menus: New category and New tag; a category renamed, given a subcategory, marked read and moved to the Trash with Undo; a source checked and unfollowed with Undo; a section\'s menu; a category\'s page has the same menu; a source filed under a new category', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  const lib = (/** @type {string} */ q, /** @type {any} */ p) => page.evaluate(([qq, pp]) => /** @type {any} */ (window).seymour.library.query(qq, pp), [q, p]);
  const menu = page.locator('.fr-rowmenu[role="menu"]');
  const items = async () => { await menu.locator('[role="menuitem"]').last().waitFor(); await page.waitForTimeout(100); return menu.locator('[role="menuitem"]').allInnerTexts(); };
  const choose = async (/** @type {string} */ words) => { await menu.locator('[role="menuitem"]', { hasText: words }).waitFor(); await menu.locator('[role="menuitem"]', { hasText: words }).click(); };
  const name = async (/** @type {string} */ typed) => {
    await page.waitForSelector('dialog.fr-namesheet[open] input');
    await page.fill('dialog.fr-namesheet[open] input', typed);
    await page.keyboard.press('Enter');
    await page.waitForSelector('dialog.fr-namesheet[open]', { state: 'detached' }).catch(() => {});
  };
  // The Taxonomy tab: New category, New tag.
  await page.locator('.fr-tabs [role="tab"]', { hasText: 'Categories' }).click();
  await page.locator('.fr-panel button', { hasText: 'New category' }).click();
  await name('Gardening');
  await page.waitForSelector('[role="status"]:has-text("Made the category Gardening")');
  await page.locator('.fr-panel button', { hasText: 'New tag' }).click();
  await name('later');
  await page.waitForSelector('[role="status"]:has-text("Made the tag later")');
  // A category's menu: Rename, New subcategory.
  const cat = page.locator('.fr-panel a[data-menu="category"]', { hasText: 'Gardening' }).first();
  await cat.waitFor();
  await cat.click({ button: 'right' });
  await choose('Rename…');
  await name('Garden');
  await page.waitForSelector('.fr-panel a[data-menu="category"]:has-text("Garden")');
  const garden = page.locator('.fr-panel a[data-menu="category"]', { hasText: 'Garden' }).first();
  await garden.click({ button: 'right' });
  assert.deepEqual(await items(), ['Open', 'Mark everything as read', 'Rename…', 'New subcategory…', 'Move to Trash']);
  await choose('New subcategory…');
  await name('Seeds');
  await page.waitForSelector('[role="status"]:has-text("Made the category Seeds")');
  // A source filed under a new category, from its page's picker.
  await page.evaluate((k) => { history.pushState(null, '', `/articles/source/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, seed.keys.plain);
  const picker = page.locator('.fr-setrow:has-text("Category") select');
  await picker.waitFor();
  await picker.selectOption({ label: 'New category…' });
  await name('Writing');
  await page.waitForFunction(async (k) => (await /** @type {any} */ (window).seymour.library.query('source.page', { key: k })).categoryKey !== null, seed.keys.plain);
  const filed = await lib('source.page', { key: seed.keys.plain });
  const writing = await lib('panel.thing', { kind: 'category', key: filed.categoryKey });
  assert.equal(writing.name, 'Writing');
  // Its page's More is the same menu: everything there marked read, with Undo.
  await page.evaluate((k) => { history.pushState(null, '', `/cat/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, filed.categoryKey);
  await page.locator('.fr-head button', { hasText: 'More' }).click();
  await choose('Mark everything as read');
  await page.waitForSelector('[role="status"]:has-text("Marked 1 as read")');
  assert.ok((await lib('swipe.item', { key: seed.keys.a3 })).readAt);
  await page.locator('[role="status"] button', { hasText: 'Undo' }).click();
  await page.waitForFunction(async (k) => (await /** @type {any} */ (window).seymour.library.query('swipe.item', { key: k })).readAt === null, seed.keys.a3);
  // Move to Trash takes its subcategories; Undo brings both back.
  await page.locator('.fr-tabs [role="tab"]', { hasText: 'Categories' }).click();
  await garden.click({ button: 'right' });
  await choose('Move to Trash');
  await page.waitForSelector('[role="status"]:has-text("Garden is in the Trash")');
  await page.waitForFunction(() => ![...document.querySelectorAll('.fr-panel a[data-menu="category"]')].some((a) => /Garden|Seeds/.test(a.textContent ?? '')));
  await page.locator('[role="status"] button', { hasText: 'Undo' }).click();
  await page.waitForSelector('.fr-panel a[data-menu="category"]:has-text("Garden")');
  // A source's menu: Check now, then Unfollow with Undo.
  await page.locator('.fr-tabs [role="tab"]', { hasText: 'Sources' }).click();
  const src = page.locator('.fr-panel a[data-menu="source"]', { hasText: 'Plain Words' });
  await src.click({ button: 'right' });
  assert.deepEqual(await items(), ['Open its page', 'Check now', 'Mark everything as read', 'Unfollow']);
  await choose('Unfollow');
  await page.waitForSelector('[role="status"]:has-text("Unfollowed Plain Words")');
  await src.waitFor({ state: 'detached' });
  await page.locator('[role="status"] button', { hasText: 'Undo' }).click();
  await src.waitFor();
  // A section's menu.
  await page.locator('.fr-tabs [role="tab"]', { hasText: 'Sections' }).click();
  await page.locator('.fr-panel a[data-section="articles"]').click({ button: 'right' });
  assert.deepEqual(await items(), ['Open', 'Add to Articles', 'Mark everything as read', 'Clear the pile', 'Check every source now', 'Hide this count', 'Switch off this section']);
  await page.keyboard.press('Escape');
  await page.waitForSelector('.fr-rowmenu', { state: 'detached' });
  // Hide this count: Articles' count goes, and its sources' (in Feeds) with it; others stay; Undo; then Show this count.
  const articlesCount = page.locator('.fr-panel a[data-section="articles"] .fr-count');
  await articlesCount.waitFor();
  await page.locator('.fr-panel a[data-section="articles"]').click({ button: 'right' });
  await choose('Hide this count');
  await page.waitForSelector('[role="status"]:has-text("Counts hidden for Articles")');
  await articlesCount.waitFor({ state: 'detached' });
  await page.locator('.fr-tabs [role="tab"]', { hasText: 'Sources' }).click();
  await page.waitForSelector('.fr-panel a[data-menu="source"]:has-text("Plain Words")');
  assert.equal(await page.locator('.fr-panel a[data-menu="source"]', { hasText: 'Plain Words' }).locator('.fr-count').count(), 0, 'nor its sources');
  await page.locator('.fr-tabs [role="tab"]', { hasText: 'Sections' }).click();
  await page.locator('[role="status"] button', { hasText: 'Undo' }).click();
  await articlesCount.waitFor();
  await page.locator('.fr-panel a[data-section="articles"]').click({ button: 'right' });
  await choose('Hide this count');
  await articlesCount.waitFor({ state: 'detached' });
  await page.locator('.fr-panel a[data-section="articles"]').click({ button: 'right' });
  assert.ok((await items()).includes('Show this count'));
  await choose('Show this count');
  await articlesCount.waitFor();
  assert.deepEqual(await page.evaluate(() => /** @type {any} */ (window).seymour.pref('panel.quietCounts')), []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Weather (December 11): off until turned on; a place found by name goes into My places, with the forecast, the hours, nine days and US warnings; units switch; renamed and removed', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/weather');
  // Off for everyone at first: its screen says so, and the panel leaves it out.
  await page.waitForSelector('.fr-empty:has-text("Weather is switched off")');
  assert.equal(await page.locator('.fr-panel a[data-section="weather"]').count(), 0);
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-panel a[data-section="weather"]');
  assert.deepEqual(await page.evaluate(() => /** @type {any} */ (window).seymour.pref('sections.on')), ['weather']);
  // No places yet: find one by name.
  await page.waitForSelector('.fr-empty:has-text("Add a place to see its weather")');
  await page.fill('#wx-q', 'Nowhere');
  await page.click('.fr-wx__find button[type="submit"]');
  await page.waitForSelector('.fr-wx__note:has-text("No town or ZIP code matches")');
  await page.fill('#wx-q', 'Fort Myers');
  await page.click('.fr-wx__find button[type="submit"]');
  await page.getByRole('button', { name: 'Add Fort Myers, Florida, US' }).click();
  await page.waitForSelector('.fr-wx__temp');
  assert.match(page.url(), /\/weather\/[^/]+$/);
  const places = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('places.list'));
  assert.deepEqual(places.map((/** @type {any} */ p) => [p.name, p.lat, p.lon, p.country]), [['Fort Myers', 26.64, -81.87, 'US']]);
  // Now in °F, the hours, nine days, and the warning first.
  assert.equal(await page.locator('.fr-wx__temp').textContent(), '64°F');
  assert.equal(await page.locator('.fr-wx__hours li').count(), 24);
  assert.equal(await page.locator('.fr-wx__days li').count(), 9);
  await page.waitForSelector('.fr-wx__alert:has-text("Coastal Flood Advisory")');
  await page.locator('.fr-wx__alert summary').click();
  await page.waitForSelector('.fr-wx__do:has-text("Move valuables to higher ground.")');
  // Units: °C everywhere on the page.
  await page.getByRole('button', { name: 'Manage places' }).click();
  await page.locator('.fr-wx__units label', { hasText: '°C' }).click();
  await page.waitForSelector('.fr-wx__temp:has-text("18°C")');
  // A place outside the US gets no warnings asked for; switching between places.
  await page.getByRole('button', { name: 'Add a place' }).click();
  await page.fill('#wx-q', 'London');
  await page.click('.fr-wx__find button[type="submit"]');
  await page.getByRole('button', { name: 'Add London, England, United Kingdom' }).click();
  await page.waitForSelector('.fr-wx__places a[aria-current="page"]:has-text("London")');
  await page.waitForSelector('.fr-wx__temp');
  assert.equal(await page.locator('.fr-wx__alerts, .fr-wx__calm').count(), 0, 'no US warnings for London');
  // Rename and remove.
  await page.getByRole('button', { name: 'Manage places' }).click();
  const london = page.locator('.fr-wx__list li', { hasText: 'London, England' });
  await london.getByRole('button', { name: 'Rename' }).click();
  await page.locator('.fr-wx__list input.fr-input').fill('Gran\u2019s');
  await page.locator('.fr-wx__list').getByRole('button', { name: 'Save' }).click();
  await page.waitForSelector('.fr-wx__places a:has-text("Gran’s")');
  await page.locator('.fr-wx__list li', { hasText: 'London, England' }).getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('button', { name: 'Remove Gran’s' }).click();
  await page.waitForSelector('.fr-wx__places', { state: 'detached' });
  assert.equal((await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('places.list'))).length, 1);
  assert.deepEqual(errors, []);
});

test('Jobs (December 11): off until turned on; follow a company by its board link, search its jobs, track one and move it along with a next step; add one by hand; export; stop following', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/jobs');
  await page.waitForSelector('.fr-empty:has-text("Jobs is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-panel a[data-section="jobs"]');
  await page.waitForSelector('.fr-empty:has-text("Follow a company to see its open jobs")');
  // Links that aren't a board, and a board that isn't there, say so.
  await page.fill('#jobs-link', 'https://example.com/careers');
  await page.getByRole('button', { name: 'Follow', exact: true }).click();
  await page.waitForSelector('.fr-wx__note:has-text("isn’t a Greenhouse, Lever, Ashby, SmartRecruiters or Workable jobs page")');
  await page.fill('#jobs-link', 'https://job-boards.greenhouse.io/nobody');
  await page.getByRole('button', { name: 'Follow', exact: true }).click();
  await page.waitForSelector('.fr-wx__note:has-text("doesn’t exist")');
  await page.fill('#jobs-link', 'https://job-boards.greenhouse.io/acme/jobs/2');
  await page.getByRole('button', { name: 'Follow', exact: true }).click();
  await page.waitForSelector('.fr-jobs__job:has-text("Senior Engineer")');
  const boards = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('jobs.boards'));
  assert.deepEqual(boards.map((/** @type {any} */ b) => [b.company, b.ats, b.org]), [['Acme Rockets', 'greenhouse', 'acme']]);
  assert.equal(await page.locator('.fr-jobs__list > li').count(), 3);
  // Search: words, a place (remote jobs count), remote only, posted within.
  await page.getByLabel('Job title or words').fill('engineer');
  await page.waitForSelector('.fr-hint:has-text("2 of 3 open jobs")');
  await page.getByLabel('Where').fill('austin');
  await page.waitForSelector('.fr-hint:has-text("2 of 3 open jobs")');
  await page.getByLabel('Remote only').check();
  await page.waitForSelector('.fr-hint:has-text("0 of 3 open jobs")');
  await page.getByLabel('Where').fill('');
  await page.waitForSelector('.fr-hint:has-text("1 of 3 open jobs")');
  await page.getByLabel('Remote only').uncheck();
  await page.getByLabel('Job title or words').fill('');
  await page.getByLabel('Posted').selectOption('7');
  await page.waitForSelector('.fr-hint:has-text("2 of 3 open jobs")');
  assert.equal(await page.locator('.fr-jobs__title a[target="_blank"]').first().getAttribute('rel'), 'noopener noreferrer');
  // Watch a search: the jobs there now are already seen; a new one is told once, and kept on it.
  await page.getByLabel('Posted').selectOption('0');
  await page.getByLabel('Job title or words').fill('engineer');
  await page.waitForSelector('.fr-hint:has-text("2 of 3 open jobs")');
  await page.getByRole('button', { name: 'Tell me about new jobs like these' }).click();
  await page.waitForSelector('.fr-jobs__watch:has-text("You’ll hear about new jobs like these.")');
  await page.waitForSelector('.fr-jobs__searches li:has-text("engineer"):has-text("Nothing new yet")');
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkJobSearches());
  await page.waitForSelector('.fr-jobs__searches li:has-text("Nothing new yet")');
  site.moreJobs = true;
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkJobSearches());
  await page.waitForSelector('.fr-jobs__searches li:has-text("1 new since you saved it")');
  await page.waitForSelector('.fr-jobs__hits a[target="_blank"]:has-text("Staff Engineer")');
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkJobSearches());
  const [search] = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('jobs.searches'));
  assert.equal(JSON.parse(search.hits).length, 1, 'told once');
  assert.deepEqual(JSON.parse(search.query), { q: 'engineer', where: '', remote: false, board: null });
  site.moreJobs = false;
  await page.getByLabel('Job title or words').fill('');
  // Track one: it shows its stage there, and in My applications.
  await page.getByRole('button', { name: 'Track Senior Engineer' }).click();
  await page.waitForSelector('.fr-jobs__job:has-text("Senior Engineer") a.fr-chip:has-text("Saved")');
  await page.locator('.fr-chips a', { hasText: 'My applications' }).click();
  await page.waitForSelector('.fr-jobs__mine:has-text("Senior Engineer")');
  await page.getByLabel('Where “Senior Engineer” stands').selectOption('Applied');
  await page.waitForSelector('.fr-jobs__mine .fr-setrow__help:has-text("applied")');
  await page.getByLabel('Where “Senior Engineer” stands').selectOption('Interviewing');
  await page.locator('.fr-jobs__mine summary').click();
  await page.locator('.fr-jobs__mine').getByLabel('Next step', { exact: true }).fill('Phone screen');
  await page.locator('.fr-jobs__mine').getByLabel('On', { exact: true }).fill('2030-01-05');
  await page.locator('.fr-jobs__mine').getByLabel('Notes').fill('Ask about the team');
  await page.locator('.fr-jobs__mine').getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForSelector('.fr-jobs__next:has-text("Phone screen")');
  await page.waitForSelector('.fr-jobs__history li:has-text("Interviewing")');
  let [job] = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('jobs.tracked'));
  assert.equal(job.stage, 'Interviewing');
  assert.ok(job.appliedAt, 'the day you applied is kept');
  assert.deepEqual(JSON.parse(job.statuses).map((/** @type {any} */ h) => h.stage), ['Saved', 'Applied', 'Interviewing']);
  assert.equal(job.notes, 'Ask about the team');
  assert.equal(job.boardJob, 'greenhouse:acme:2');
  // Add one found elsewhere, already applied.
  await page.getByRole('button', { name: 'Add a job' }).click();
  await page.getByLabel('Job title').fill('Data Analyst');
  await page.getByLabel('Company', { exact: true }).fill('Harbor Health');
  await page.getByLabel('Where it stands').selectOption('Applied');
  await page.getByRole('button', { name: 'Add job' }).click();
  await page.waitForSelector('.fr-jobs__mine:has-text("Data Analyst")');
  assert.equal((await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('jobs.tracked'))).length, 2);
  // Export.
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export as spreadsheet (CSV)' }).click()]);
  assert.match(file.suggestedFilename(), /^seymour-jobs-\d{4}-\d{2}-\d{2}\.csv$/);
  // Stop following: tracked jobs stay.
  await page.locator('.fr-chips a', { hasText: 'Find jobs' }).click();
  await page.getByRole('button', { name: 'Companies' }).click();
  await page.getByRole('button', { name: 'Stop following' }).click();
  await page.getByRole('button', { name: /^Stop following Acme Rockets/ }).click();
  await page.waitForSelector('.fr-empty:has-text("Follow a company to see its open jobs")');
  assert.equal((await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('jobs.tracked'))).length, 2);
  assert.deepEqual(errors.filter((e) => !/^Failed to load resource.*404/.test(e)), [], 'only the board that isn’t there');
});

test('Products (December 11): off until turned on; Amazon refused, a page without a price says so; a product tracked with its price, a target set, and a drop under it found by Check now', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/products');
  await page.waitForSelector('.fr-empty:has-text("Products is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-panel a[data-section="products"]');
  await page.waitForSelector('.fr-empty:has-text("Track a price")');
  const origin = new URL(page.url()).origin;
  await page.fill('#products-link', 'https://www.amazon.com/dp/B000TEST');
  await page.getByRole('button', { name: 'Track price' }).click();
  await page.waitForSelector('.fr-wx__note:has-text("Amazon doesn’t allow")');
  await page.fill('#products-link', `${origin}/__noprice`);
  await page.getByRole('button', { name: 'Track price' }).click();
  await page.waitForSelector('.fr-wx__note:has-text("doesn’t publish its price")');
  site.productPrice = 49.99;
  await page.fill('#products-link', `${origin}/__product`);
  await page.getByRole('button', { name: 'Track price' }).click();
  await page.waitForSelector('.fr-products__item:has-text("Copper Kettle")');
  await page.waitForSelector('.fr-products__price:has-text("$49.99")');
  await page.waitForSelector('.fr-products__item:has-text("In stock")');
  assert.equal(await page.locator('.fr-products__item a[target="_blank"]').getAttribute('rel'), 'noopener noreferrer');
  await page.getByLabel('Tell me when it’s at or under').fill('45');
  await page.locator('.fr-products__target').getByRole('button', { name: 'Save' }).click();
  await page.waitForSelector('.fr-toast:has-text("$45.00 or less")');
  site.productPrice = 44;
  await page.getByRole('button', { name: 'Check now' }).click();
  await page.waitForSelector('.fr-products__price:has-text("$44.00")');
  await page.waitForSelector('.fr-products__price:has-text("At or under your price")');
  await page.waitForSelector('.fr-products__price:has-text("Down 12%")');
  const [p] = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('products.list'));
  assert.deepEqual([p.price, p.lowest, p.target, JSON.parse(p.prices).map((/** @type {any} */ h) => h.price)], [44, 44, 45, [49.99, 44]]);
  assert.ok(p.toldAt, 'told once');
  assert.equal(await page.locator('.fr-products__chart').count(), 1);
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByRole('button', { name: 'Stop tracking Copper Kettle?' }).click();
  await page.waitForSelector('.fr-empty:has-text("Track a price")');
  assert.deepEqual(errors, []);
});

test('Documents (December 15): off until turned on; a passport added with only its last four kept, listed under Renew soon, renewed with a new date; a record with no expiry on its own tab; removed', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/documents');
  await page.waitForSelector('.fr-empty:has-text("Documents is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-panel a[data-section="documents"]');
  await page.waitForSelector('.fr-empty:has-text("No IDs yet")');
  const soon = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10);
  await page.getByRole('button', { name: 'Add a document' }).click();
  await page.getByLabel('What it is').selectOption('Passport');
  await page.getByLabel('Issued by').selectOption('country:US');
  await page.getByLabel('Expires (leave empty if it doesn’t)').fill(soon);
  await page.getByLabel('Last four characters of the number (optional)').fill('A12345678');
  await page.getByLabel('Where the paper is kept (optional)').fill('Fire safe');
  // commons' renewal rule for a U.S. passport fills in the official page and its processing time
  await page.waitForSelector('.fr-docs__rule:has-text("Last confirmed")');
  assert.equal(await page.getByLabel('Official renewal page (optional)').inputValue(), 'https://travel.state.gov/content/travel/en/passports/have-passport/renew.html');
  assert.equal(await page.getByLabel('Start renewing this many days before').inputValue(), '56');
  await page.getByRole('dialog').getByRole('button', { name: 'Add it' }).click();
  await page.waitForSelector('.fr-toast:has-text("Added Passport.")');
  await page.waitForSelector('.fr-docs__row:has-text("Ends in …5678")');
  await page.waitForSelector('.fr-docs__row:has-text("United States")');
  await page.waitForSelector('.fr-docs__soon:has-text("Renew soon: Passport")');
  const [d] = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('documents.list'));
  assert.deepEqual([d.last, d.place, d.expires, d.category, d.lead, d.ruleId], ['5678', 'country:US', soon, 'ID', 56, 1]);
  await page.locator('.fr-docs__row summary', { hasText: 'About renewing' }).click();
  assert.equal(await page.locator('.fr-docs__row a', { hasText: 'the issuer’s page' }).getAttribute('target'), '_blank');
  assert.ok(!JSON.stringify(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('documents.list'))).includes('A1234'), 'the whole number is never kept');
  const later = new Date(Date.now() + 3650 * 86_400_000).toISOString().slice(0, 10);
  await page.locator('.fr-docs__row').getByRole('button', { name: 'Renewed' }).click();
  await page.getByLabel('New expiry date').fill(later);
  await page.locator('.fr-docs__row').getByRole('button', { name: 'Save' }).click();
  await page.waitForSelector('.fr-toast:has-text("Passport now expires")');
  await page.waitForSelector('.fr-docs__soon', { state: 'detached' });
  await page.getByRole('button', { name: 'Add a document' }).click();
  await page.getByLabel('What it is').selectOption('Trusted Traveler');
  assert.equal(await page.getByRole('dialog').locator('.fr-docs__rule').count(), 0, 'no rule until a program is chosen');
  await page.getByLabel('Program').selectOption('Global Entry');
  await page.getByRole('dialog').locator('.fr-docs__rule', { hasText: 'Can be renewed online' }).waitFor();
  assert.equal(await page.getByLabel('Start renewing this many days before').inputValue(), '365');
  await page.getByRole('dialog').getByRole('button', { name: 'Add it' }).click();
  await page.waitForSelector('.fr-docs__row:has-text("Global Entry")');
  await page.locator('.fr-modtabs a', { hasText: 'Records' }).click();
  await page.waitForSelector('.fr-empty:has-text("No records yet")');
  await page.getByRole('button', { name: 'Add a document' }).click();
  await page.getByLabel('What it is').selectOption('Birth Certificate');
  await page.getByLabel('Issued by').selectOption('state:US-FL');
  await page.getByRole('dialog').getByRole('button', { name: 'Add it' }).click();
  await page.waitForSelector('.fr-docs__row:has-text("Birth certificate")');
  await page.waitForSelector('.fr-docs__row:has-text("Doesn’t expire")');
  await page.waitForSelector('.fr-docs__row:has-text("Florida")');
  assert.equal(new URL(page.url()).pathname, '/documents/records');
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByRole('button', { name: 'Remove it' }).click();
  await page.waitForSelector('.fr-empty:has-text("No records yet")');
  assert.deepEqual(errors, []);
});

test('Lists (December 15): off until turned on; a checklist made with items, checked, reordered, an item added and removed with Undo, copied unchecked to reuse, and the list removed to the Trash with Undo', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/lists');
  await page.waitForSelector('.fr-empty:has-text("Lists is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-panel a[data-section="lists"]');
  await page.waitForSelector('.fr-empty:has-text("No lists yet")');
  await page.getByRole('button', { name: 'New list' }).first().click();
  const form = page.getByRole('dialog', { name: 'New list' });
  await form.getByLabel('List name').fill('Asheville packing');
  await form.getByLabel('Kind').selectOption('Checklist');
  await form.getByLabel('Items (optional)').fill('Warm jacket\nHiking boots\n\nGloves');
  await form.getByRole('button', { name: 'Make it' }).click();
  await page.waitForSelector('#fr-list-name:has-text("Asheville packing")');
  assert.match(new URL(page.url()).pathname, /^\/lists\/.+/);
  await page.getByRole('checkbox', { name: 'Warm jacket' }).check();
  await page.waitForSelector('.fr-lists__open .fr-lists__meta:has-text("1 of 3 done")');
  await page.getByRole('button', { name: 'Move Gloves up' }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('.fr-lists__item')].map((x) => x.textContent?.trim()).join('|') === 'Warm jacket|Gloves|Hiking boots');
  await page.getByLabel('Add an item').fill('Board game');
  await page.getByLabel('Add an item').press('Enter');
  await page.waitForSelector('.fr-lists__item:has-text("Board game")');
  await page.getByRole('button', { name: 'Remove Board game' }).click();
  await page.waitForSelector('.fr-lists__item:has-text("Board game")', { state: 'detached' });
  await page.locator('.fr-toast').getByRole('button', { name: 'Undo' }).click();
  await page.waitForSelector('.fr-lists__item:has-text("Board game")');
  await page.getByRole('button', { name: 'Copy to reuse' }).click();
  await page.waitForSelector('#fr-list-name:has-text("Asheville packing (copy)")');
  await page.waitForSelector('.fr-lists__open .fr-lists__meta:has-text("0 of 4 done")');
  const all = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('lists.all'));
  assert.deepEqual(all.map((/** @type {any} */ l) => [l.name, l.n, l.done]).sort((/** @type {any} */ a, /** @type {any} */ b) => a[0].localeCompare(b[0])), [['Asheville packing', 4, 1], ['Asheville packing (copy)', 4, 0]]);
  await page.getByRole('button', { name: 'Remove list' }).click();
  await page.getByRole('button', { name: 'Remove it' }).click();
  await page.waitForSelector('.fr-lists__pick:has-text("(copy)")', { state: 'detached' });
  await page.locator('.fr-toast').getByRole('button', { name: 'Undo' }).click();
  await page.waitForSelector('.fr-lists__pick:has-text("(copy)")');
  assert.deepEqual(errors, []);
});

test('Résumé (December 15): off until turned on; a job as "Job title, Organization (Location)", a skill with its level, an achievement at that job, a certification, titles from Experience, and Copy as text', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/resume');
  await page.waitForSelector('.fr-empty:has-text("Résumé is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-panel a[data-section="resume"]');
  await page.waitForSelector('.fr-empty:has-text("No jobs yet")');
  const add = async (/** @type {string} */ title, /** @type {string} */ org, /** @type {string} */ where, /** @type {string} */ start, /** @type {string} */ end) => {
    await page.getByRole('button', { name: 'Add a job' }).click();
    const form = page.getByRole('dialog', { name: 'Add a job' });
    await form.getByLabel('Job title').fill(title);
    await form.getByLabel('Organization').fill(org);
    if (where === 'Remote') await form.getByRole('combobox', { name: /^Where you work/ }).selectOption('Remote'); // commons 1.19.0: Location reads "Remote", no place key
    else await form.getByLabel('Location').fill(where);
    await form.getByLabel('Started').fill(start);
    if (end) await form.getByLabel('Ended').fill(end);
    await form.getByLabel('What you did').fill('Kept 40 clinics online\nWrote the help center');
    await form.getByRole('button', { name: 'Add it' }).click();
  };
  await add('Support Engineer', 'Brightline', 'Tampa, FL', '2022-03', '');
  await page.waitForSelector('.fr-resume__name:has-text("Support Engineer, Brightline (Tampa, FL)")');
  await add('Help Desk Analyst', 'Brightline', 'Remote', '2017-01', '2019-05');
  await page.waitForSelector('.fr-resume__name:has-text("Help Desk Analyst, Brightline (Remote)")');
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('career.orgs').then((r) => r.length)), 1, 'one Brightline');
  assert.equal(await page.locator('.fr-resume__points li').count(), 4);
  await page.locator('.fr-modtabs a', { hasText: 'Skills' }).click();
  await page.getByRole('button', { name: 'Add a skill' }).click();
  await page.getByRole('dialog', { name: 'Add a skill' }).getByLabel('Skill').fill('SQL');
  await page.getByRole('dialog', { name: 'Add a skill' }).getByLabel('How well').selectOption('Advanced');
  await page.getByRole('dialog', { name: 'Add a skill' }).getByRole('button', { name: 'Add it' }).click();
  await page.waitForSelector('.fr-resume__skill:has-text("SQL")');
  await page.getByLabel('How well you know SQL').selectOption('Expert');
  await page.waitForFunction(() => /** @type {any} */ (window).seymour.library.query('career.skills').then((r) => r[0]?.level === 'Expert'));
  await page.locator('.fr-modtabs a', { hasText: 'Achievements' }).click();
  await page.getByRole('button', { name: 'Add an achievement' }).click();
  const ach = page.getByRole('dialog', { name: 'Add an achievement' });
  await ach.getByLabel('What you achieved').fill('Support hero of the year');
  await ach.getByLabel('Kind').selectOption('Award');
  await ach.getByRole('combobox', { name: /^Job/ }).selectOption({ label: 'Support Engineer, Brightline (Tampa, FL)' });
  await ach.getByRole('button', { name: 'Add it' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Support hero of the year"):has-text("Support Engineer, Brightline")');
  await page.getByRole('button', { name: 'Add a certification' }).click();
  const cert = page.getByRole('dialog', { name: 'Add a certification' });
  await cert.getByLabel('Certification').fill('CompTIA A+');
  await cert.getByLabel('Issued by').fill('CompTIA');
  await cert.getByLabel('Expires (optional)').fill(new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10));
  await cert.getByRole('button', { name: 'Add it' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("CompTIA A+") .fr-resume__soon');
  await page.locator('.fr-modtabs a', { hasText: 'Titles' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Help Desk Analyst"):has-text("2017 to 2019")');
  await page.waitForSelector('.fr-resume__row:has-text("Support Engineer"):has-text("2022 to now")');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy as text' }).click();
  await page.waitForSelector('.fr-toast:has-text("Copied your résumé")');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(text, /^EXPERIENCE\n\nSupport Engineer, Brightline \(Tampa, FL\)\nMar 2022 to now\n• Kept 40 clinics online/);
  assert.match(text, /SKILLS\nSQL/);
  assert.deepEqual(errors, []);
});

test('Schools (December 15): off until turned on; a finished school and one in progress as "School (Location)", changed, and in Résumé\'s Copy as text', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/schools');
  await page.waitForSelector('.fr-empty:has-text("Schools is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-empty:has-text("No schools yet")');
  const add = async (/** @type {string} */ school, /** @type {string} */ cred, /** @type {string} */ where, /** @type {string} */ start, /** @type {string} */ end, /** @type {string} */ expected) => {
    await page.getByRole('button', { name: 'Add a school' }).click();
    const form = page.getByRole('dialog', { name: 'Add a school' });
    await form.getByLabel('School', { exact: true }).fill(school);
    await form.getByLabel('Degree, diploma or certificate').fill(cred);
    if (where === 'Online') await form.getByRole('combobox', { name: /^How you attend/ }).selectOption('Remote');
    else await form.getByLabel('Location').fill(where);
    await form.getByLabel('Started').fill(start);
    if (end) await form.getByLabel('Finished').fill(end);
    if (expected) await form.getByLabel('Expected to finish (optional)').fill(expected);
    await form.getByRole('button', { name: 'Add it' }).click();
  };
  await add('University of South Florida', 'B.S. Information Technology', 'Tampa, FL', '2013-08', '2017-05', '');
  await page.waitForSelector('.fr-resume__row:has-text("University of South Florida (Tampa, FL)"):has-text("Aug 2013 to May 2017")');
  await add('Western Governors University', 'M.S. Cloud Computing', 'Online', '2025-01', '', '2027-06');
  await page.waitForSelector('.fr-resume__row:has-text("Western Governors University (Online)"):has-text("expected Jun 2027")');
  await page.locator('.fr-resume__row', { hasText: 'South Florida' }).getByRole('button', { name: 'Change' }).click();
  await page.getByRole('dialog', { name: 'Change this school' }).getByLabel('Honors (optional)').fill('Cum laude');
  await page.getByRole('dialog', { name: 'Change this school' }).getByRole('button', { name: 'Save' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Cum laude")');
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('sections.on', ['schools', 'resume']));
  await page.goto(new URL('/resume', page.url()).href);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Add a job' }).waitFor();
  await page.getByRole('button', { name: 'Add a job' }).click();
  const form = page.getByRole('dialog', { name: 'Add a job' });
  await form.getByLabel('Job title').fill('Support Engineer');
  await form.getByLabel('Organization').fill('Brightline');
  await form.getByRole('button', { name: 'Add it' }).click();
  await page.getByRole('button', { name: 'Copy as text' }).click();
  await page.waitForSelector('.fr-toast:has-text("Copied your résumé")');
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^EXPERIENCE\n\nSupport Engineer, Brightline\n\nEDUCATION\n\nM\.S\. Cloud Computing, Western Governors University \(Online\)\nExpected Jun 2027\n\nB\.S\. Information Technology, University of South Florida \(Tampa, FL\)\nAug 2013 to May 2017\nCum laude/);
  assert.deepEqual(errors, []);
});

test('Courses (December 15): off until turned on; a course added in progress with what\'s next, its percent set, finished and dated; a planned course started', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/courses');
  await page.waitForSelector('.fr-empty:has-text("Courses is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-empty:has-text("Nothing in progress")');
  await page.getByRole('button', { name: 'Add a course' }).click();
  const form = page.getByRole('dialog', { name: 'Add a course' });
  await form.getByLabel('Course', { exact: true }).fill('Kubernetes basics');
  await form.getByLabel('Offered by').fill('Linux Foundation');
  await form.getByRole('combobox', { name: /^Status/ }).selectOption('In Progress');
  await form.getByLabel('Next').fill('Lesson 2: Pods');
  await form.getByRole('button', { name: 'Add it' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Kubernetes basics"):has-text("Linux Foundation")');
  await page.getByLabel('Done, %').fill('40');
  await page.getByLabel('Done, %').press('Tab');
  await page.waitForFunction(() => /** @type {any} */ (window).seymour.library.query('career.courses').then((r) => r[0]?.percent === 40 && r[0]?.next === 'Lesson 2: Pods'));
  await page.getByRole('button', { name: 'Finished' }).click();
  await page.waitForSelector('.fr-toast:has-text("Finished Kubernetes basics")');
  await page.locator('.fr-modtabs a', { hasText: 'Completed' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Kubernetes basics"):has-text("finished")');
  await page.locator('.fr-modtabs a', { hasText: 'Planned' }).click();
  await page.getByRole('button', { name: 'Add a course' }).click();
  await form.getByLabel('Course', { exact: true }).fill('Linux command line basics');
  await form.getByLabel('Offered by').fill('Linux Foundation');
  await form.getByRole('button', { name: 'Add it' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Linux command line basics")');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.locator('.fr-modtabs a', { hasText: 'In progress' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Linux command line basics"):has-text("started")');
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('career.orgs').then((r) => r.length)), 1, 'one Linux Foundation');
  assert.deepEqual(errors, []);
});

test('Contacts (December 15): off until turned on; a friend to call every 2 weeks shows under Reach out this week until called; a coworker on Work with a logged coffee, removed and undone', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/contacts');
  await page.waitForSelector('.fr-empty:has-text("Contacts is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-empty:has-text("No contacts yet")');
  await page.getByRole('button', { name: 'Add a contact' }).click();
  let form = page.getByRole('dialog', { name: 'Add a contact' });
  await form.getByLabel('Name').fill('Sam Rivera');
  await form.getByRole('combobox', { name: /^Keep in touch/ }).selectOption('14');
  await form.getByRole('button', { name: 'Add them' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Sam Rivera"):has-text("Friend · Every 2 weeks · Not in touch yet")');
  const due = page.locator('.fr-contacts__due');
  await due.getByText('You haven’t logged a time in touch yet').waitFor();
  await due.getByRole('button', { name: 'You called Sam Rivera today' }).click();
  await page.waitForSelector('.fr-toast:has-text("Logged a time in touch with Sam Rivera")');
  await due.waitFor({ state: 'detached' });
  await page.waitForSelector('.fr-resume__row:has-text("Sam Rivera"):has-text("(call)")');
  await page.locator('.fr-modtabs a', { hasText: 'Work' }).click();
  await page.waitForSelector('.fr-empty:has-text("No work contacts yet")');
  await page.getByRole('button', { name: 'Add a contact' }).click();
  form = page.getByRole('dialog', { name: 'Add a contact' });
  await form.getByLabel('Name').fill('Priya Nair');
  assert.equal(await form.getByRole('combobox', { name: /^Relationship/ }).inputValue(), 'Coworker', 'the Work tab starts a coworker');
  await form.getByRole('button', { name: 'Add them' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Priya Nair"):has-text("Coworker · Not in touch yet")');
  assert.equal(await page.locator('.fr-resume__row').count(), 1, 'Work shows coworkers only');
  await page.getByRole('button', { name: 'Log a time in touch with Priya Nair' }).click();
  form = page.getByRole('dialog', { name: 'In touch with Priya Nair' });
  await form.getByRole('combobox', { name: /^How/ }).selectOption('Coffee');
  await form.getByLabel('When').fill('2026-12-01');
  await form.getByLabel('Notes (optional)').fill('Intro to her manager');
  await form.getByRole('button', { name: 'Log it' }).click();
  await page.locator('.fr-contacts__past summary', { hasText: '1 time in touch' }).click();
  await page.waitForSelector('.fr-contacts__history li:has-text("Coffee"):has-text("Intro to her manager")');
  await page.locator('.fr-resume__row', { hasText: 'Priya Nair' }).getByRole('button', { name: 'Remove', exact: true }).first().click();
  await page.getByRole('button', { name: 'Remove from Contacts?' }).click();
  await page.waitForSelector('.fr-toast:has-text("Removed Priya Nair from Contacts")');
  await page.locator('.fr-toast').getByRole('button', { name: 'Undo' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Priya Nair")');
  await page.locator('.fr-modtabs a', { hasText: 'Everyone' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-resume__row').length === 2);
  assert.deepEqual(errors, []);
});

test('Bills (December 15): off until turned on; a bill due this week marked paid moves a month on (and back with Undo); a subscription with a price change, totals, a decide task, canceled and started again', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/bills');
  await page.waitForSelector('.fr-empty:has-text("Bills is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-empty:has-text("No bills yet")');
  const day = (/** @type {number} */ n) => page.evaluate((n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, n);
  await page.getByRole('button', { name: 'Add a bill' }).click();
  let form = page.getByRole('dialog', { name: 'Add a bill' });
  await form.getByLabel('Who you pay').fill('Duke Energy');
  await form.getByLabel('Amount, $').fill('142.50');
  await form.getByLabel('Next due').fill(await day(3));
  await form.getByRole('button', { name: 'Add it' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Duke Energy"):has-text("$142.50"):has-text("In 3 days"):has-text("pay yourself")');
  await page.waitForSelector('.fr-bills__stat:has-text("Due this week"):has-text("$142.50"):has-text("1 bill · 1 to pay yourself")');
  await page.getByRole('button', { name: 'Mark Duke Energy paid' }).click();
  await page.waitForSelector('.fr-toast:has-text("Marked Duke Energy paid")');
  await page.waitForSelector('.fr-bills__stat:has-text("Nothing due")');
  await page.locator('.fr-toast').getByRole('button', { name: 'Undo' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Duke Energy"):has-text("In 3 days")');
  await page.locator('.fr-modtabs a', { hasText: 'Subscriptions' }).click();
  await page.waitForSelector('.fr-empty:has-text("No subscriptions yet")');
  await page.getByRole('button', { name: 'Add a bill' }).click();
  form = page.getByRole('dialog', { name: 'Add a bill' });
  assert.equal(await form.getByRole('combobox', { name: /^Kind/ }).inputValue(), 'Subscription', 'the Subscriptions tab starts a subscription');
  assert.equal(await form.getByLabel('Paid automatically (autopay)').isChecked(), true);
  await form.getByLabel('Who you pay').fill('Streamline TV');
  await form.getByLabel('Amount, $').fill('15.49');
  await form.getByLabel('Next due').fill(await day(20));
  await form.getByLabel('New price, $ (optional)').fill('17.99');
  await form.getByLabel('Starting').fill(await day(30));
  await form.getByRole('button', { name: 'Add it' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Streamline TV"):has-text("Going to $17.99")');
  await page.waitForSelector('.fr-bills__stat:has-text("Per year"):has-text("$185.88")');
  await page.getByRole('button', { name: 'Remind me to decide on Streamline TV before it renews' }).click();
  await page.waitForSelector('.fr-toast:has-text("Added a task to decide on Streamline TV")');
  assert.ok(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('tasks.list', { list: 'open', sort: 'due', limit: 50 }).then((/** @type {any[]} */ r) => r.some((x) => x.title === 'Decide: keep or cancel Streamline TV'))));
  await page.locator('.fr-resume__row', { hasText: 'Streamline TV' }).getByRole('button', { name: 'Cancel it' }).click();
  await page.getByRole('button', { name: 'No more payments?' }).click();
  await page.waitForSelector('.fr-empty:has-text("No subscriptions yet")');
  await page.locator('.fr-modtabs a', { hasText: 'Canceled' }).click();
  await page.locator('.fr-resume__row', { hasText: 'Streamline TV' }).getByRole('button', { name: 'Start again' }).click();
  await page.waitForSelector('.fr-empty:has-text("Nothing canceled")');
  await page.locator('.fr-modtabs a', { hasText: 'Upcoming' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-resume__row').length === 2);
  assert.deepEqual(errors, []);
});

test('A table you edit in place (December 16): Bills as a table; two values changed by clicking into them, saved together by a click outside, with Undo; Escape puts one back; a value that doesn\'t fit isn\'t saved; the choice is kept', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/bills', { bypassCSP: true }); // bypassed only so axe can run at the end
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  const day = (/** @type {number} */ n) => page.evaluate((n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, n);
  for (const [name, amount, due] of /** @type {[string, string, number][]} */ ([['Duke Energy', '142.50', 3], ['City Water', '40', 12]])) {
    await page.getByRole('button', { name: 'Add a bill' }).click();
    const form = page.getByRole('dialog', { name: 'Add a bill' });
    await form.getByLabel('Who you pay').fill(name);
    await form.getByLabel('Amount, $').fill(amount);
    await form.getByLabel('Next due').fill(await day(due));
    await form.getByRole('button', { name: 'Add it' }).click();
    await page.waitForSelector(`.fr-resume__row:has-text("${name}")`);
  }
  await page.getByRole('group', { name: 'Show as' }).getByRole('button', { name: 'Table' }).click();
  const table = page.getByRole('table', { name: /Upcoming, as a table/ });
  await table.waitFor();
  assert.equal(await page.getByRole('button', { name: 'Table', pressed: true }).count(), 1);
  // Two values changed; nothing saved until a click outside.
  await table.getByRole('button', { name: /^Amount for Duke Energy: \$142\.50/ }).click();
  await table.getByRole('textbox', { name: 'Amount for Duke Energy' }).fill('150');
  await table.getByRole('textbox', { name: 'Amount for Duke Energy' }).press('Enter');
  await table.getByRole('button', { name: /^Notes for City Water/ }).click();
  await table.getByRole('textbox', { name: 'Notes for City Water' }).fill('Paid at the office');
  await page.waitForSelector('.fr-edittable__bar:has-text("2 changes waiting")');
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('bills.list').then((/** @type {any[]} */ r) => r.find((b) => b.payee === 'Duke Energy').amount)), -142.5, 'not saved yet');
  await page.locator('.fr-screen h1').click();
  await page.waitForSelector('.fr-toast:has-text("Saved 2 changes.")');
  await table.getByRole('button', { name: /^Amount for Duke Energy: \$150\.00/ }).waitFor();
  await table.getByRole('button', { name: /^Notes for City Water: Paid at the office/ }).waitFor();
  await page.locator('.fr-toast').getByRole('button', { name: 'Undo' }).click();
  await table.getByRole('button', { name: /^Amount for Duke Energy: \$142\.50/ }).waitFor();
  await table.getByRole('button', { name: /^Notes for City Water: empty/ }).waitFor();
  // Escape puts back the value being changed; a second Escape discards what's waiting.
  await table.getByRole('button', { name: /^Who you pay for City Water/ }).click();
  await table.getByRole('textbox', { name: 'Who you pay for City Water' }).fill('Water');
  await table.getByRole('textbox', { name: 'Who you pay for City Water' }).press('Escape');
  await table.getByRole('button', { name: /^Who you pay for City Water: City Water\. Change it/ }).waitFor();
  // A value that doesn't fit is marked and isn't saved.
  await table.getByRole('button', { name: /^Amount for City Water/ }).click();
  await table.getByRole('textbox', { name: 'Amount for City Water' }).fill('forty');
  assert.equal(await table.getByRole('textbox', { name: 'Amount for City Water' }).getAttribute('aria-invalid'), 'true');
  await page.locator('.fr-screen h1').click();
  await page.waitForSelector('.fr-toast:has-text("That change wasn’t saved because it didn’t fit.")');
  // Autopay is a box to tick, saved the same way; Save saves without leaving.
  await table.getByRole('checkbox', { name: /^Autopay for Duke Energy/ }).check();
  await page.locator('.fr-edittable__bar').getByRole('button', { name: 'Save' }).click();
  await page.waitForSelector('.fr-toast:has-text("Saved 1 change.")');
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('bills.list').then((/** @type {any[]} */ r) => r.find((b) => b.payee === 'Duke Energy').autopay)), 1);
  // The choice is kept on this device; the table passes the accessibility checks, with a change waiting too.
  await page.reload();
  await page.getByRole('table', { name: /Upcoming, as a table/ }).waitFor();
  await page.getByRole('table').getByRole('button', { name: /^Notes for Duke Energy/ }).click();
  await page.getByRole('table').getByRole('textbox', { name: 'Notes for Duke Energy' }).fill('Online');
  await page.getByRole('table').getByRole('textbox', { name: 'Notes for Duke Energy' }).press('Tab');
  assert.deepEqual(await axeFinds(page, 'bills table'), []);
  await page.locator('.fr-edittable__bar').getByRole('button', { name: 'Discard' }).click();
  await page.waitForSelector('.fr-toast:has-text("Changes discarded.")');
  assert.deepEqual(errors, []);
});

test('Vehicles (December 15): off until turned on; a car with mileage and an oil reminder, service done resets it, registration expiring soon, two full tanks give mpg, sold to past vehicles', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/vehicles');
  await page.waitForSelector('.fr-empty:has-text("Vehicles is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-empty:has-text("No vehicles yet")');
  const day = (/** @type {number} */ n) => page.evaluate((n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, n);
  await page.getByRole('button', { name: 'Add a vehicle' }).click();
  let form = page.getByRole('dialog', { name: 'Add a vehicle' });
  await form.getByLabel('Year').fill('2019');
  await form.getByLabel('Make').fill('Honda');
  await form.getByLabel('Model').fill('CR-V');
  await form.getByLabel('Trim (optional)').fill('EX');
  await form.getByLabel('Mileage now').fill('37600');
  await form.getByLabel(/Oil change, every 5,000 miles/).check();
  await form.getByRole('button', { name: 'Add it' }).click();
  const card = page.locator('.fr-vehicles__card', { hasText: '2019 Honda CR-V EX' });
  await card.getByText('37,600 mi').waitFor();
  await card.getByText('log the last one to start counting').waitFor();
  await card.getByRole('button', { name: 'Log Oil change done' }).click();
  form = page.getByRole('dialog', { name: 'Log service' });
  assert.equal(await form.getByLabel('Odometer (optional)').inputValue(), '37600');
  await form.getByLabel('Cost, $ (optional)').fill('89');
  await form.getByRole('button', { name: 'Log it' }).click();
  await card.getByText('at 42,600 mi (about 5,000 miles)').waitFor();
  await card.getByRole('button', { name: 'Add the date' }).click();
  form = page.getByRole('dialog', { name: 'Registration for 2019 Honda CR-V EX' });
  await form.getByLabel('Expires').fill(await day(16));
  await form.getByRole('button', { name: 'Save' }).click();
  await card.locator('.fr-vehicles__warn', { hasText: 'in 16 days' }).waitFor();
  await page.locator('.fr-modtabs a', { hasText: 'Fuel' }).click();
  for (const [odo, gal] of [['37700', '12'], ['38000', '10']]) {
    await page.getByRole('button', { name: 'Log fuel' }).click();
    form = page.getByRole('dialog', { name: 'Log fuel' });
    await form.getByLabel('Odometer (optional)').fill(odo);
    await form.getByLabel('Gallons').fill(gal);
    await form.getByLabel('Total, $').fill('35');
    await form.getByRole('button', { name: 'Log it' }).click();
    await page.waitForSelector(`.fr-resume__row:has-text("${gal} gal")`);
  }
  await page.waitForSelector('.fr-bills__stat:has-text("Fuel economy"):has-text("30 mpg")');
  await page.locator('.fr-modtabs a', { hasText: 'Service' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Oil change"):has-text("$89.00")');
  await page.locator('.fr-modtabs a', { hasText: 'Vehicles' }).first().click();
  await card.getByText('38,000 mi').first().waitFor();
  await page.getByRole('button', { name: 'Change 2019 Honda CR-V EX' }).click();
  form = page.getByRole('dialog', { name: 'Change 2019 Honda CR-V EX' });
  await form.getByRole('combobox', { name: /^Status/ }).selectOption('Sold');
  await form.getByRole('button', { name: 'Save' }).click();
  await page.waitForSelector('.fr-vehicles__past summary:has-text("1 past vehicle")');
  assert.deepEqual(errors, []);
});

test('Maintenance (December 15): off until turned on; a home with a starter job, Done sets the next date (Undo puts it back), an appliance with its filter, a repair by a pro in History', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/maintenance');
  await page.waitForSelector('.fr-empty:has-text("Maintenance is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-empty:has-text("Start with your home")');
  await page.getByRole('button', { name: 'Add your home' }).click();
  let form = page.getByRole('dialog', { name: 'Add your home' });
  await form.getByLabel('Year built (optional)').fill('1987');
  await form.getByLabel(/Replace the HVAC filter, every 3 months/).check();
  await form.getByRole('button', { name: 'Add it' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Replace the HVAC filter"):has-text("Not started")');
  await page.getByText('Home, house, built 1987. Nothing due this week.').waitFor();
  await page.getByRole('button', { name: 'Mark Replace the HVAC filter done today' }).click();
  await page.waitForSelector('.fr-toast:has-text("Logged Replace the HVAC filter. Next due")');
  await page.waitForSelector('.fr-resume__row:has-text("Replace the HVAC filter"):has-text("In 90 days")');
  await page.locator('.fr-toast').getByRole('button', { name: 'Undo' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Replace the HVAC filter"):has-text("Not started")');
  await page.locator('.fr-modtabs a', { hasText: 'Appliances' }).click();
  await page.getByRole('button', { name: 'Add an appliance' }).first().click();
  form = page.getByRole('dialog', { name: 'Add an appliance' });
  await form.getByLabel('Filter size (optional)').fill('16x25x1');
  await form.getByRole('button', { name: 'Add it' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Air conditioning (HVAC)"):has-text("Filter 16x25x1")');
  await page.locator('.fr-modtabs a', { hasText: 'History' }).click();
  await page.waitForSelector('.fr-empty:has-text("Nothing logged yet")');
  await page.getByRole('button', { name: 'Log work done' }).click();
  form = page.getByRole('dialog', { name: 'Log work done' });
  await form.getByLabel('What was done').fill('Fixed the kitchen faucet');
  await form.getByLabel('Who did it (optional)').fill('Ace Plumbing');
  await form.getByLabel('Cost, $ (optional)').fill('140');
  await form.getByRole('button', { name: 'Log it' }).click();
  await page.waitForSelector('.fr-resume__row:has-text("Fixed the kitchen faucet"):has-text("by Ace Plumbing"):has-text("$140.00")');
  assert.deepEqual(errors, []);
});

test('Watchlist (December 15): off until turned on; a show from TVmaze picks up after the last episode watched, Watched moves on (Undo puts it back); a movie from Wikidata comes out in Upcoming', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/watchlist');
  await page.waitForSelector('.fr-empty:has-text("Watchlist is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-empty:has-text("Nothing on your watchlist yet")');
  await page.getByRole('button', { name: 'Add a movie or series' }).first().click();
  let form = page.getByRole('dialog', { name: 'Add a movie or series' });
  await form.getByLabel('Movie or series name').fill('lighthouse keepers');
  await form.getByRole('button', { name: 'Search' }).click();
  await form.locator('.fr-watch__result:has-text("The Lighthouse Keepers")').getByRole('button', { name: 'Add' }).click();
  await form.getByLabel('Status').selectOption({ label: 'Watching' });
  await form.getByLabel('Last episode you watched').selectOption({ label: 'S2 E1 · Northbound' });
  await form.getByLabel('Where you watch it (optional)').fill('PBS Passport');
  await form.getByRole('button', { name: 'Add it' }).click();
  await page.locator('.fr-modtabs a', { hasText: 'Television' }).click();
  const card = page.locator('.fr-watch__card:has-text("The Lighthouse Keepers")');
  await card.filter({ hasText: 'Watching · PBS Passport' }).waitFor();
  await card.filter({ hasText: 'Season 2: 1 of 3 watched' }).waitFor();
  await card.getByRole('button', { name: 'Watched S2 E2' }).click();
  await page.waitForSelector('.fr-toast:has-text("Marked S2 E2 of The Lighthouse Keepers watched.")');
  await card.filter({ hasText: 'Season 2: 2 of 3 watched' }).waitFor();
  await card.filter({ hasText: /Next: S2 E3, / }).waitFor();
  await page.locator('.fr-toast').getByRole('button', { name: 'Undo' }).click();
  await card.filter({ hasText: 'Season 2: 1 of 3 watched' }).waitFor();
  await page.getByRole('button', { name: 'Add a movie or series' }).first().click();
  form = page.getByRole('dialog', { name: 'Add a movie or series' });
  await form.getByLabel('Movie or series name').fill('quiet water');
  await form.getByRole('button', { name: 'Search' }).click();
  await form.locator('.fr-watch__result:has-text("Quiet Water")').getByRole('button', { name: 'Add' }).click();
  await form.getByRole('button', { name: 'Add it' }).click();
  await page.locator('.fr-modtabs a', { hasText: 'Movies' }).click();
  await page.locator('.fr-watch__card:has-text("Quiet Water")').filter({ hasText: /Want to watch · 1 h 44 min/ }).filter({ hasText: /Comes out .* \(US\)/ }).waitFor();
  await page.locator('.fr-modtabs a', { hasText: 'Upcoming' }).click();
  await page.locator('.fr-watch__coming', { hasText: 'Quiet Water comes out' }).waitFor();
  await page.locator('.fr-watch__coming', { hasText: 'The Lighthouse Keepers, S2 E3 Fog Signal' }).waitFor();
  await page.getByText('1 series in progress, 1 movie to see, 1 new this week.').waitFor();
  assert.deepEqual(errors, []);
});

test('Recalls (December 16): off until turned on; a thing added by brand and model is offered a matching CPSC recall, said to be yours it is open with what to do, a task, and fixed into Resolved; a vehicle\'s NHTSA recall is kept as found; nothing but brand, make, model and year is asked', { skip, timeout: 120_000 }, async () => {
  site.recallsAsked = [];
  const { page, errors } = await open('/recalls', { bypassCSP: true }); // bypassed only so axe can run at the end
  await page.waitForSelector('.fr-empty:has-text("Recalls is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-empty:has-text("Nothing to check yet")');
  assert.deepEqual(site.recallsAsked, [], 'nothing is asked with nothing to check');
  await page.getByRole('button', { name: 'Add something you own' }).first().click();
  const form = page.getByRole('dialog', { name: 'Add something you own' });
  await form.getByLabel('What it is').fill('Space heater');
  await form.getByLabel('Brand').fill('Hearthwell');
  await form.getByLabel('Model number').fill('HW-1500C');
  await form.getByLabel('Kind of thing').selectOption({ label: 'Appliance' });
  await form.getByRole('button', { name: 'Add it' }).click();
  const offer = page.locator('.fr-recalls__card--maybe', { hasText: 'Hearthwell Recalls Ceramic Space Heaters' });
  await offer.filter({ hasText: 'model HW-1500C matches your Space heater' }).waitFor();
  await page.locator('.fr-recalls__recent', { hasText: 'Ridgeway Recalls Children’s Bike Helmets' }).waitFor();
  await offer.getByRole('button', { name: 'It’s mine' }).click();
  const card = page.locator('.fr-recalls__card:not(.fr-recalls__card--maybe)', { hasText: 'Space heater' });
  await card.filter({ hasText: 'What to do' }).filter({ hasText: 'free repair kit' }).waitFor();
  await page.locator('.fr-stat', { hasText: 'Open recalls' }).filter({ hasText: '1' }).waitFor();
  await card.getByRole('button', { name: 'Make a task' }).click();
  await page.waitForSelector('.fr-toast:has-text("Task added for your Space heater.")');
  // A vehicle (added in Vehicles) is checked by its make, model and year.
  await page.evaluate(() => /** @type {any} */ (window).seymour.library.change([
    { o: 'put', t: 'VehicleMakes', k: 'make:example', v: { Name: 'Example', CreatedAt: Date.now() } },
    { o: 'put', t: 'VehicleModels', k: 'model:example:wagon', v: { VehicleMakeID: 'make:example', Name: 'Wagon', VehicleType: 'Car', CreatedAt: Date.now() } },
    { o: 'put', t: 'Vehicles', k: 'car-1', v: { VehicleModelID: 'model:example:wagon', ModelYear: 2019, Status: 'Active', CreatedAt: Date.now() } },
  ]));
  const carCard = page.locator('.fr-recalls__card--urgent', { hasText: '2019 Example Wagon' });
  await carCard.filter({ hasText: 'PARK OUTSIDE' }).filter({ hasText: 'NHTSA 21V123000' }).waitFor();
  await carCard.getByRole('button', { name: 'Mark fixed' }).click();
  await page.waitForSelector('.fr-toast:has-text("Marked fixed for your 2019 Example Wagon.")');
  await page.locator('.fr-modtabs a', { hasText: 'Resolved' }).click();
  await page.locator('.fr-resume__row', { hasText: '2019 Example Wagon: ELECTRICAL SYSTEM' }).filter({ hasText: /Fixed / }).waitFor();
  await page.locator('.fr-modtabs a', { hasText: 'Belongings' }).click();
  await page.locator('.fr-resume__row', { hasText: 'Space heater' }).filter({ hasText: 'Recall' }).filter({ hasText: 'Hearthwell · model HW-1500C · Appliance' }).waitFor();
  const asked = site.recallsAsked.join(' ');
  assert.match(asked, /products\?brand=hearthwell/);
  assert.match(asked, /vehicle\?make=Example&model=Wagon&year=2019/);
  assert.ok(!/HW-1500C|serial|vin/i.test(asked), 'no model number, serial or VIN is asked about');
  assert.deepEqual(await axeFinds(page, 'Recalls'), []);
  assert.deepEqual(errors, []);
});

test('Civic (December 16): off until turned on; a state and district set once show two senators and the representative with how to reach them; a district the data lacks is said so; only a state and number are asked', { skip, timeout: 120_000 }, async () => {
  site.civicAsked = [];
  const { page, errors } = await open('/civic', { bypassCSP: true }); // bypassed only so axe can run at the end
  await page.waitForSelector('.fr-empty:has-text("Civic is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-empty:has-text("Where do you vote?")');
  await page.locator('.fr-empty').getByRole('button', { name: 'Set your state and district' }).click();
  let form = page.getByRole('dialog', { name: 'Your state and district' });
  await form.locator('select').selectOption({ label: 'Florida' });
  await form.getByLabel('Congressional district').fill('14');
  await form.getByRole('button', { name: 'Save' }).click();
  await page.getByText('Who represents Florida, district FL-14 in Congress.').waitFor();
  const ana = page.locator('.fr-civic__card', { hasText: 'Ana Whitcomb' });
  await ana.filter({ hasText: /Senior senator · Independent · term ends January 3, 2029/ }).waitFor();
  assert.equal(await ana.getByRole('link', { name: 'Contact' }).getAttribute('target'), '_blank');
  assert.equal(await ana.getByRole('link', { name: 'Call 202-224-0000' }).getAttribute('href'), 'tel:2022240000');
  await page.locator('.fr-civic__card', { hasText: 'Dana Ruiz' }).filter({ hasText: 'Representative' }).waitFor();
  assert.equal(await page.locator('.fr-civic__card', { hasText: 'Dana Ruiz' }).getByRole('button', { name: 'Follow their news' }).count(), 0, 'no feed, no button');
  assert.deepEqual(await axeFinds(page, 'Civic'), []);
  await ana.getByRole('button', { name: 'Follow their news' }).click();
  await page.getByRole('dialog').first().waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.fr-head').getByRole('button', { name: 'Change' }).click();
  form = page.getByRole('dialog', { name: 'Your state and district' });
  await form.getByLabel('Congressional district').fill('99');
  await form.getByRole('button', { name: 'Save' }).click();
  await page.getByText('The places data has no district FL-99.').waitFor();
  assert.deepEqual(site.civicAsked, ['state=FL&district=14', 'state=FL&district=99']);
  assert.deepEqual(await page.evaluate(() => /** @type {any} */ (window).seymour.pref('civic.where')), { state: 'FL', district: '99' });
  assert.deepEqual(errors, []);
});

test('Updates (December 16): off until turned on; a status page found from its address shows an open incident as a problem, and its update as resolved; a releases feed shows its newest version as a security fix with the ones before', { skip, timeout: 120_000 }, async () => {
  site.statusResolved = false;
  const { page, errors } = await open('/updates', { bypassCSP: true }); // bypassed only so axe can run at the end
  await page.waitForSelector('.fr-empty:has-text("Updates is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-empty:has-text("No services watched yet")');
  await page.locator('.fr-empty').getByRole('button', { name: 'Watch a service or project' }).click();
  let form = page.getByRole('dialog', { name: 'Watch a service or project' });
  await form.getByLabel('Status page address').fill(`${served.origin}/__status`);
  await form.getByRole('button', { name: 'Watch', exact: true }).click();
  await page.getByText('Watching Example Cloud.').waitFor();
  const card = page.locator('.fr-updates__card', { hasText: 'Example Cloud' });
  await card.filter({ hasText: 'Problem now' }).filter({ hasText: 'Identified: Delays syncing files' }).waitFor();
  await card.getByText('A storage cluster is overloaded. Fix in progress.', { exact: true }).waitFor();
  await page.locator('.fr-stat', { hasText: 'Problems now' }).filter({ hasText: 'Example Cloud' }).waitFor();
  await page.getByText('1 service and no projects. One service has a problem right now.').waitFor();
  assert.equal(await card.getByRole('link', { name: 'Status page' }).getAttribute('target'), '_blank');
  // Checked every 30 minutes, kept in Articles with its own kind.
  const src = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('updates.list'));
  assert.equal(src[0].kind, 'Status page');
  assert.equal(src[0].address.endsWith('/history.atom'), true, 'its incident history feed');
  // The page updates the incident: stored again, and the card says so.
  site.statusResolved = true;
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
  await card.filter({ hasText: 'No open incidents' }).filter({ hasText: 'Resolved: Delays syncing files' }).waitFor();
  await page.getByText('1 service and no projects.').waitFor();
  assert.deepEqual(await axeFinds(page, 'Updates, Status'), []);
  // A project's releases.
  await page.locator('.fr-modtabs a', { hasText: 'Releases' }).click();
  await page.waitForSelector('.fr-empty:has-text("No projects watched yet")');
  await page.locator('.fr-head').getByRole('button', { name: 'Watch a service or project' }).click();
  form = page.getByRole('dialog', { name: 'Watch a service or project' });
  assert.equal(await form.getByLabel('A software project’s releases').isChecked(), true, 'starts on releases from the Releases tab');
  await form.getByLabel('Project or feed').fill(`${served.origin}/__releases.atom`);
  await form.getByLabel('Name (optional)').fill('Widget');
  await form.getByRole('button', { name: 'Watch', exact: true }).click();
  await page.getByText('Watching Widget.').waitFor();
  const rel = page.locator('.fr-updates__card', { hasText: 'Widget' });
  await rel.filter({ hasText: 'Security' }).filter({ hasText: 'v2.4.1' }).waitFor();
  await rel.getByText(/Earlier: v2\.4\.0 \(.+\), v2\.3\.0/).waitFor();
  await rel.getByText('Fixes · Fixes CVE-2026-40001 in the upload page · Faster start').waitFor();
  assert.deepEqual(await axeFinds(page, 'Updates, Releases'), []);
  // Read it opens the notes in the reader.
  await rel.getByRole('link', { name: 'Read it' }).click();
  await page.waitForURL(/\/articles\/item\//);
  await page.goBack();
  // Stop watching, with Undo.
  await page.locator('.fr-updates__card', { hasText: 'Widget' }).getByRole('button', { name: 'Stop watching' }).click();
  await page.locator('.fr-updates__card', { hasText: 'Widget' }).locator('.fr-confirm').getByRole('button', { name: 'Stop watching' }).click();
  await page.waitForSelector('.fr-empty:has-text("No projects watched yet")');
  assert.deepEqual(errors, []);
});

test('Pets (December 16): a pet, a vaccine coming due that is given again on its interval, a visit marked done; a table edit; delete with Undo', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/pets', { bypassCSP: true }); // bypassed only so axe can run at the end
  const iso = (/** @type {number} */ days) => page.evaluate((d) => { const x = new Date(); x.setDate(x.getDate() + d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }, days);
  await page.waitForSelector('.fr-empty:has-text("Pets is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-empty:has-text("No pets yet")');
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a pet' }).click();
  let form = page.getByRole('dialog', { name: 'Add a pet' });
  assert.equal(await form.getByRole('button', { name: 'Add a pet' }).isDisabled(), true, 'a name first');
  await form.getByLabel('Name').fill('Biscuit');
  await form.getByLabel('Born').fill('2021-04');
  await form.getByRole('button', { name: 'Add a pet' }).click();
  await page.getByText('Added Biscuit.').waitFor();
  await page.locator('.fr-records__card', { hasText: 'Biscuit' }).filter({ hasText: /Dog · \d+ years old/ }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Pets'), []);
  // A vaccine given a year ago, due in 20 days.
  await page.locator('.fr-modtabs a', { hasText: 'Vaccines' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a vaccine' }).click();
  form = page.getByRole('dialog', { name: 'Add a vaccine' });
  await form.locator('select').first().selectOption({ label: 'Biscuit' });
  await form.getByLabel(/^Vaccine/).fill('Rabies');
  await form.getByLabel('Given').fill(await iso(-345));
  await form.getByLabel('Next due').fill(await iso(20));
  await form.getByRole('button', { name: 'Add a vaccine' }).click();
  const rabies = page.locator('.fr-records__card', { hasText: 'Rabies, Biscuit' });
  await rabies.filter({ has: page.locator('.fr-records__badge--warn') }).waitFor();
  await page.getByText('Your 1 pet. One vaccine is due soon or overdue.').waitFor();
  await page.locator('.fr-modtabs a', { hasText: 'Pets' }).first().click();
  await page.locator('.fr-records__card', { hasText: 'Biscuit' }).locator('.fr-records__badge--warn').waitFor();
  await page.locator('.fr-stat', { hasText: 'Vaccines due soon' }).filter({ hasText: 'Biscuit' }).waitFor();
  // Given today: the next dose, due the same 365 days on; the earlier one is marked so.
  await page.locator('.fr-modtabs a', { hasText: 'Vaccines' }).click();
  await rabies.getByRole('button', { name: 'Given today' }).click();
  await page.getByText('Logged Rabies for Biscuit today.').waitFor();
  const next = await iso(365);
  const rows = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('pets.vaccines'));
  assert.equal(rows.length, 2);
  assert.equal(rows[0].NextDueDate, next, 'due a year on, as before');
  assert.equal(rows[0].IsLatest, 1);
  await page.locator('.fr-records__card', { hasText: 'Earlier dose' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Pets, Vaccines'), []);
  // A visit today, marked done.
  await page.locator('.fr-modtabs a', { hasText: 'Visits' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a visit' }).click();
  form = page.getByRole('dialog', { name: 'Add a visit' });
  await form.locator('select').first().selectOption({ label: 'Biscuit' });
  await form.getByLabel('When').fill(`${await iso(0)}T23:30`);
  await form.getByLabel('Reason').fill('Yearly checkup');
  await form.getByRole('button', { name: 'Add a visit' }).click();
  const visit = page.locator('.fr-records__card', { hasText: 'Vet visit, Biscuit' });
  await visit.filter({ hasText: 'Upcoming' }).filter({ hasText: 'Yearly checkup' }).waitFor();
  await visit.getByRole('button', { name: 'Mark done' }).click();
  await visit.filter({ hasText: 'Done' }).waitFor();
  // The Pets table: a breed typed in place, saved by a click outside.
  await page.locator('.fr-modtabs a', { hasText: 'Pets' }).first().click();
  await page.getByRole('group', { name: 'Show as' }).getByRole('button', { name: 'Table' }).click();
  const table = page.getByRole('table', { name: /Pets, as a table/ });
  await table.getByRole('button', { name: /^Breed for Biscuit/ }).click();
  await table.getByRole('textbox', { name: 'Breed for Biscuit' }).fill('Beagle');
  await page.locator('.fr-screen h1').click();
  await page.waitForSelector('.fr-toast:has-text("Saved 1 change.")');
  assert.deepEqual(await axeFinds(page, 'Pets table'), []);
  await page.getByRole('group', { name: 'Show as' }).getByRole('button', { name: 'List' }).click();
  const card = page.locator('.fr-records__card', { hasText: 'Biscuit' });
  await card.filter({ hasText: 'Dog, Beagle' }).waitFor();
  // Change opens the same form, filled in.
  await card.getByRole('button', { name: 'Change' }).click();
  form = page.getByRole('dialog', { name: 'Change pet' });
  assert.equal(await form.getByLabel('Breed').inputValue(), 'Beagle');
  await form.getByLabel('Notes').fill('Loves the beach.');
  await form.getByRole('button', { name: 'Save' }).click();
  await card.filter({ hasText: 'Loves the beach.' }).waitFor();
  // Delete, with Undo.
  await card.getByRole('button', { name: 'Delete' }).click();
  await card.locator('.fr-confirm').getByRole('button', { name: 'Delete' }).click();
  await page.getByText('Biscuit went to the Trash.').waitFor();
  await page.waitForSelector('.fr-empty:has-text("No pets yet")');
  await page.locator('.fr-toast').getByRole('button', { name: 'Undo' }).click();
  await page.locator('.fr-records__card', { hasText: 'Biscuit' }).waitFor();
  assert.deepEqual(errors, []);
});

test('Collections (December 16): an item makes its collection, the next item goes in it, sold moves it to Gone and back', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/collections', { bypassCSP: true }); // bypassed only so axe can run at the end
  await page.waitForSelector('.fr-empty:has-text("Collections is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add an item' }).click();
  let form = page.getByRole('dialog', { name: 'Add an item' });
  await form.getByLabel('Name', { exact: true }).fill('1952 Topps Mickey Mantle');
  await form.getByLabel(/^Collection/).fill('Baseball cards');
  await form.getByLabel('Year').fill('1952');
  await form.getByLabel(/^Grade(?!d)/).fill('3');
  await form.getByLabel(/^Graded by/).fill('PSA');
  await form.getByLabel(/^Kept where/).fill('Safe');
  await form.getByRole('button', { name: 'Add an item' }).click();
  await page.getByText('Added 1952 Topps Mickey Mantle.').waitFor();
  const mantle = page.locator('.fr-records__card', { hasText: 'Mickey Mantle' });
  await mantle.filter({ hasText: 'Baseball cards · 1952 · PSA 3' }).filter({ hasText: 'In Safe' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Collections'), []);
  // The next item starts in the same collection, which the first one made.
  await page.locator('.fr-screen').getByRole('button', { name: 'Add an item' }).first().click();
  form = page.getByRole('dialog', { name: 'Add an item' });
  assert.equal(await form.getByLabel(/^Collection/).inputValue(), 'Baseball cards');
  await form.getByLabel('Name', { exact: true }).fill('1989 Upper Deck Ken Griffey Jr.');
  await form.getByLabel('How many').fill('3');
  await form.getByLabel('Status').selectOption({ label: 'For sale' });
  await form.getByRole('button', { name: 'Add an item' }).click();
  const griffey = page.locator('.fr-records__card', { hasText: 'Griffey' });
  await griffey.filter({ hasText: 'For sale' }).filter({ hasText: '3 of them' }).waitFor();
  await page.getByText('4 items in 1 collection.').waitFor();
  const cols = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('collections.list'));
  assert.deepEqual(cols.map((/** @type {any} */ c) => [c.key, c.Name, c.Items]), [['collection:baseball-cards', 'Baseball cards', 4]]);
  // Sold, with Undo; it moves to Gone, and back.
  await griffey.getByRole('button', { name: 'Sold' }).click();
  await page.getByText('Marked 1989 Upper Deck Ken Griffey Jr. sold. It’s in Gone.').waitFor();
  await griffey.waitFor({ state: 'detached' });
  await page.locator('.fr-modtabs a', { hasText: 'Gone' }).click();
  const gone = page.locator('.fr-records__card', { hasText: 'Griffey' });
  await gone.filter({ hasText: 'Sold' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Collections, Gone'), []);
  await gone.getByRole('button', { name: 'Have it again' }).click();
  await gone.waitFor({ state: 'detached' });
  await page.locator('.fr-modtabs a', { hasText: 'Collections' }).first().click();
  await page.locator('.fr-records__card', { hasText: 'Baseball cards' }).filter({ hasText: '4 items' }).waitFor();
  assert.deepEqual(errors, []);
});

test('Garden (December 16): a plant makes its species and garden, care done moves on by its interval and is logged, toxic to pets, ready about', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/garden', { bypassCSP: true }); // bypassed only so axe can run at the end
  const iso = (/** @type {number} */ days) => page.evaluate((d) => { const x = new Date(); x.setDate(x.getDate() + d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }, days);
  await page.waitForSelector('.fr-empty:has-text("Garden is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a plant' }).click();
  let form = page.getByRole('dialog', { name: 'Add a plant' });
  assert.equal(await form.getByLabel(/^Where it grows/).inputValue(), 'My garden', 'a first garden has a name ready');
  await form.getByLabel(/^Kind of plant/).fill('Tomato');
  await form.getByLabel(/^Variety/).fill('Cherokee Purple');
  await form.getByLabel(/^Where it grows/).fill('Back bed');
  await form.getByLabel('Planted').fill(await iso(-10));
  await form.getByRole('button', { name: 'Add a plant' }).click();
  await page.getByText('Added Tomato, Cherokee Purple.').waitFor();
  const tomato = page.locator('.fr-records__card', { hasText: 'Tomato, Cherokee Purple' });
  await tomato.filter({ hasText: 'Back bed' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Garden'), []);
  // The species gets its days to maturity and is toxic to pets; the plant shows both.
  await page.locator('.fr-modtabs a', { hasText: 'Species' }).click();
  const species = page.locator('.fr-records__card', { hasText: 'Tomato' });
  await species.filter({ hasText: '1 growing' }).waitFor();
  await species.getByRole('button', { name: 'Change' }).click();
  form = page.getByRole('dialog', { name: 'Change species' });
  await form.getByLabel(/^Days to maturity/).fill('80');
  await form.getByLabel(/^Toxic to pets/).check();
  await form.getByRole('button', { name: 'Save' }).click();
  await species.locator('.fr-records__badge--bad', { hasText: 'Toxic to pets' }).waitFor();
  await page.locator('.fr-modtabs a', { hasText: 'Plants' }).click();
  await tomato.locator('.fr-records__badge--bad', { hasText: 'Toxic to pets' }).waitFor();
  await tomato.filter({ hasText: 'Ready about' }).waitFor();
  // Water every 3 days, due today; Done moves it on 3 days and logs it.
  await page.locator('.fr-modtabs a', { hasText: 'Care' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a care job' }).click();
  form = page.getByRole('dialog', { name: 'Add a care job' });
  await form.locator('select').first().selectOption({ label: 'Tomato, Cherokee Purple, Back bed' });
  await form.getByLabel(/^Every how many days/).fill('3');
  await form.getByRole('button', { name: 'Add a care job' }).click();
  const water = page.locator('.fr-records__card', { hasText: 'Water, Tomato' });
  await water.locator('.fr-records__badge--warn', { hasText: 'Due today' }).waitFor();
  await page.getByText('1 plant growing. One care job is due.').waitFor();
  await water.getByRole('button', { name: 'Done' }).click();
  await page.getByText(/^Logged Water for Tomato, Cherokee Purple\. Next is /).waitFor();
  const [job] = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('garden.care'));
  assert.equal(job.NextDueDate, await iso(3));
  assert.ok(job.LastDoneAt > Date.now() - 60_000);
  assert.deepEqual(await axeFinds(page, 'Garden, Care'), []);
  // Undo puts the date back and takes the log away.
  await page.locator('.fr-toast').getByRole('button', { name: 'Undo' }).click();
  await water.locator('.fr-records__badge--warn', { hasText: 'Due today' }).waitFor();
  assert.equal((await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('garden.log'))).length, 0);
  await water.getByRole('button', { name: 'Done' }).click();
  await page.locator('.fr-modtabs a', { hasText: 'History' }).click();
  await page.locator('.fr-records__card', { hasText: 'Water, Tomato' }).waitFor();
  // A note of what you saw.
  await page.locator('.fr-screen').getByRole('button', { name: 'Add a note' }).first().click();
  form = page.getByRole('dialog', { name: 'Add a note' });
  await form.locator('select').first().selectOption({ label: 'Tomato, Cherokee Purple, Back bed' });
  await form.getByLabel('Notes').fill('First flowers.');
  await form.getByRole('button', { name: 'Add a note' }).click();
  await page.locator('.fr-records__card', { hasText: 'Note, Tomato' }).filter({ hasText: 'First flowers.' }).waitFor();
  // The garden the plant made.
  await page.locator('.fr-modtabs a', { hasText: 'Gardens' }).click();
  await page.locator('.fr-records__card', { hasText: 'Back bed' }).filter({ hasText: '1 growing' }).waitFor();
  assert.deepEqual(errors, []);
});

test('Medical (December 16): a medicine typed by name with its kind, a refill coming due, Took it with Undo; an allergy; a blood pressure reading as two numbers', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/medical', { bypassCSP: true }); // bypassed only so axe can run at the end
  const iso = (/** @type {number} */ days) => page.evaluate((d) => { const x = new Date(); x.setDate(x.getDate() + d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }, days);
  await page.waitForSelector('.fr-empty:has-text("Medical is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a medicine' }).click();
  let form = page.getByRole('dialog', { name: 'Add a medicine' });
  await form.getByLabel(/^Medicine/).fill('Cetirizine');
  await form.getByLabel(/^Kind/).selectOption({ label: 'Over the counter' });
  await form.getByLabel(/^Dose/).fill('10 mg');
  await form.getByLabel(/^Refill by/).fill(await iso(3));
  await form.getByRole('button', { name: 'Add a medicine' }).click();
  await page.getByText('Added Cetirizine, 10 mg.').waitFor();
  const med = page.locator('.fr-records__card', { hasText: 'Cetirizine, 10 mg' });
  await med.filter({ hasText: 'Over the counter · Daily' }).locator('.fr-records__badge--warn', { hasText: 'Refill by' }).waitFor();
  const [m] = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('medical.medicines'));
  assert.equal(m.MedicationID, 'medicine:cetirizine');
  assert.equal(m.MedicationType, 'Over-the-counter', 'the kind is kept on the medicine');
  await page.locator('.fr-stat', { hasText: 'Refills due' }).filter({ hasText: 'Cetirizine' }).waitFor();
  await page.locator('.fr-recalls__note', { hasText: 'Lock Seymour' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Medical'), []);
  // Took it, then Undo; then again.
  await med.getByRole('button', { name: 'Took it' }).click();
  await page.getByText('Logged Cetirizine.').waitFor();
  await med.filter({ hasText: 'Last taken' }).waitFor();
  await page.locator('.fr-toast').getByRole('button', { name: 'Undo' }).click();
  await med.filter({ hasText: 'Last taken' }).waitFor({ state: 'detached' });
  await med.getByRole('button', { name: 'Took it' }).click();
  await med.filter({ hasText: 'Last taken' }).waitFor();
  // An allergy, severe.
  await page.locator('.fr-modtabs a', { hasText: 'Conditions' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a condition' }).click();
  form = page.getByRole('dialog', { name: 'Add a condition' });
  await form.getByLabel(/^Name/).fill('Penicillin');
  await form.getByLabel('Severity').selectOption({ label: 'Severe' });
  await form.getByLabel(/^Reaction/).fill('Hives');
  await form.getByRole('button', { name: 'Add a condition' }).click();
  await page.locator('.fr-records__card', { hasText: 'Penicillin' }).filter({ hasText: 'Reaction: Hives' }).locator('.fr-records__badge--bad', { hasText: 'Severe allergy' }).waitFor();
  // Blood pressure: both numbers in one form; the second is its own row, shown with the first.
  await page.locator('.fr-modtabs a', { hasText: 'Measurements' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a measurement' }).click();
  form = page.getByRole('dialog', { name: 'Add a measurement' });
  assert.equal(await form.getByLabel('Measurement').inputValue(), 'Blood Pressure Systolic');
  await form.getByLabel(/^Reading/).fill('122');
  assert.equal(await form.getByRole('button', { name: 'Add a measurement' }).isDisabled(), true, 'both numbers');
  await form.getByLabel(/^Bottom number/).fill('79');
  await form.getByRole('button', { name: 'Add a measurement' }).click();
  await page.locator('.fr-records__card', { hasText: 'Blood pressure: 122/79 mmHg' }).waitFor();
  await page.locator('.fr-stat', { hasText: 'Blood pressure' }).filter({ hasText: '122/79' }).waitFor();
  const rows = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('medical.measurements'));
  assert.equal(rows.length, 1);
  // A weight, in pounds, without a unit typed.
  await page.locator('.fr-screen').getByRole('button', { name: 'Add a measurement' }).first().click();
  form = page.getByRole('dialog', { name: 'Add a measurement' });
  await form.getByLabel('Measurement').selectOption({ label: 'Weight' });
  assert.equal(await form.getByLabel(/^Bottom number/).count(), 0, 'one number for a weight');
  await form.getByLabel(/^Reading/).fill('171.4');
  await form.getByRole('button', { name: 'Add a measurement' }).click();
  await page.locator('.fr-records__card', { hasText: 'Weight: 171.4 lb' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Medical, Measurements'), []);
  // Changing the blood pressure reading changes both numbers.
  await page.locator('.fr-records__card', { hasText: 'Blood pressure' }).getByRole('button', { name: 'Change' }).click();
  form = page.getByRole('dialog', { name: 'Change measurement' });
  assert.equal(await form.getByLabel(/^Bottom number/).inputValue(), '79');
  await form.getByLabel(/^Bottom number/).fill('77');
  await form.getByRole('button', { name: 'Save' }).click();
  await page.locator('.fr-records__card', { hasText: 'Blood pressure: 122/77 mmHg' }).waitFor();
  assert.deepEqual(errors, []);
});

test('Fitness (December 16): a run with its pace, Again with Undo, a night of sleep from last night', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/fitness', { bypassCSP: true }); // bypassed only so axe can run at the end
  await page.waitForSelector('.fr-empty:has-text("Fitness is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a workout' }).click();
  let form = page.getByRole('dialog', { name: 'Add a workout' });
  await form.getByLabel('Kind').selectOption({ label: 'Run' });
  await form.getByLabel(/^Name/).fill('River loop');
  await form.getByLabel('How long (minutes)').fill('32');
  await form.getByLabel('Distance (miles)').fill('3.2');
  await form.getByRole('button', { name: 'Add a workout' }).click();
  const run = page.locator('.fr-records__card', { hasText: 'River loop' });
  await run.filter({ hasText: 'Run' }).filter({ hasText: '32 min · 3.2 miles · 10:00 per mile' }).waitFor();
  await page.getByText('1 workout in the last 7 days, 32 min.').waitFor();
  assert.deepEqual(await axeFinds(page, 'Fitness'), []);
  await run.first().getByRole('button', { name: 'Again' }).click();
  await page.getByText('Logged River loop again, now.').waitFor();
  await page.getByText('2 workouts in the last 7 days, 1 h 4 min.').waitFor();
  await page.locator('.fr-toast').getByRole('button', { name: 'Undo' }).click();
  await page.getByText('1 workout in the last 7 days, 32 min.').waitFor();
  // Sleep: last night is filled in.
  await page.locator('.fr-modtabs a', { hasText: 'Sleep' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a night' }).click();
  form = page.getByRole('dialog', { name: 'Add a night' });
  assert.match(await form.getByLabel('Went to sleep').inputValue(), /T23:00$/);
  assert.match(await form.getByLabel('Woke up').inputValue(), /T07:00$/);
  await form.getByLabel(/^How well/).fill('4');
  await form.getByRole('button', { name: 'Add a night' }).click();
  await page.locator('.fr-records__card', { hasText: '8 h,' }).filter({ hasText: 'Slept 4 of 5' }).waitFor();
  await page.locator('.fr-stat', { hasText: 'Average night' }).filter({ hasText: '8 h' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Fitness, Sleep'), []);
  assert.deepEqual(errors, []);
});

test('Recipes, Groceries and Meals (December 16): a recipe with ingredients planned for tonight, shopped for, checked off, put away in the pantry, eaten and logged', { skip, timeout: 180_000 }, async () => {
  const { page, errors } = await open('/recipes', { bypassCSP: true }); // bypassed only so axe can run at the end
  const iso = (/** @type {number} */ days) => page.evaluate((d) => { const x = new Date(); x.setDate(x.getDate() + d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }, days);
  await page.waitForSelector('.fr-empty:has-text("Recipes is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-empty:has-text("Nothing planned")');
  await page.locator('.fr-modtabs a', { hasText: 'Recipes' }).last().click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a recipe' }).click();
  let form = page.getByRole('dialog', { name: 'Add a recipe' });
  await form.getByLabel('Name', { exact: true }).fill('Black bean tacos');
  await form.getByLabel(/^Ingredients/).fill('2 cans black beans\n8 tortillas\n1 lime\n\nCilantro');
  await form.getByLabel('Cooking (minutes)').fill('20');
  await form.getByRole('button', { name: 'Add a recipe' }).click();
  const tacos = page.locator('.fr-records__card', { hasText: 'Black bean tacos' });
  await tacos.filter({ hasText: '20 min · 4 ingredients' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Recipes'), []);
  // A line taken out goes; the rest keep their order.
  await tacos.getByRole('button', { name: 'Change' }).click();
  form = page.getByRole('dialog', { name: 'Change recipe' });
  assert.equal(await form.getByLabel(/^Ingredients/).inputValue(), '2 cans black beans\n8 tortillas\n1 lime\nCilantro');
  await form.getByLabel(/^Ingredients/).fill('2 cans black beans\n8 tortillas\n1 lime');
  await form.getByRole('button', { name: 'Save' }).click();
  await tacos.filter({ hasText: '3 ingredients' }).waitFor();
  // Make tonight: on the plan for today.
  await tacos.getByRole('button', { name: 'Make tonight' }).click();
  await page.getByText('Planned Black bean tacos for dinner tonight.').waitFor();
  await page.locator('.fr-modtabs a', { hasText: 'Meal plan' }).click();
  const tonight = page.locator('.fr-records__card', { hasText: 'Black bean tacos' });
  await tonight.locator('.fr-records__badge--going', { hasText: 'Today' }).waitFor();
  // A meal planned by name for tomorrow; the form starts on the next day without a dinner.
  await page.locator('.fr-screen').getByRole('button', { name: 'Plan a meal' }).first().click();
  form = page.getByRole('dialog', { name: 'Plan a meal' });
  assert.equal(await form.getByLabel('Day').inputValue(), await iso(1));
  await form.getByLabel(/^Name/).fill('Leftovers');
  await form.getByRole('button', { name: 'Plan a meal' }).click();
  await page.locator('.fr-records__card', { hasText: 'Leftovers' }).filter({ hasText: 'Tomorrow · Dinner' }).waitFor();
  await page.locator('.fr-stat', { hasText: 'Dinners planned' }).filter({ hasText: '2 of 7' }).waitFor();
  // Shop for the week: the ingredients go on the list once, with Undo.
  await page.getByRole('button', { name: 'Shop for the next 7 days' }).click();
  await page.getByText('Put 3 things on the shopping list.').waitFor();
  await page.locator('.fr-toast').getByRole('button', { name: 'Undo' }).click();
  await page.waitForFunction(async () => (await /** @type {any} */ (window).seymour.library.query('pantry.list')).length === 0);
  await page.getByRole('button', { name: 'Shop for the next 7 days' }).click();
  await page.getByText('Put 3 things on the shopping list.').waitFor();
  // Groceries: check two off, put them away.
  await page.goto(`${served.origin}/groceries`);
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  const limes = page.locator('.fr-records__card', { hasText: '1 lime' });
  await limes.waitFor();
  await page.getByText('3 things to buy.').waitFor();
  await limes.getByRole('button', { name: 'Got it' }).click();
  await limes.locator('.fr-records__badge--ok', { hasText: 'In the cart' }).waitFor();
  await page.locator('.fr-records__card', { hasText: '8 tortillas' }).getByRole('button', { name: 'Got it' }).click();
  assert.deepEqual(await axeFinds(page, 'Groceries'), []);
  await page.getByRole('button', { name: 'Put the cart away in the pantry' }).click();
  await page.getByText('Put 2 things away in the pantry.').waitFor();
  await page.getByText('1 thing to buy.').waitFor();
  await page.locator('.fr-modtabs a', { hasText: 'Pantry' }).click();
  await page.locator('.fr-records__card', { hasText: '1 lime' }).filter({ hasText: 'Pantry · Bought' }).waitFor();
  // A pantry item past its use-by date, and one running low.
  await page.locator('.fr-screen').getByRole('button', { name: 'Add to the pantry' }).first().click();
  form = page.getByRole('dialog', { name: 'Add to the pantry' });
  await form.getByLabel('Name').fill('Milk');
  await form.getByLabel('Kept in').selectOption({ label: 'Fridge' });
  await form.getByLabel(/^Use by/).fill(await iso(-1));
  await form.getByRole('button', { name: 'Add to the pantry' }).click();
  await page.locator('.fr-records__card', { hasText: 'Milk' }).locator('.fr-records__badge--bad', { hasText: 'Past its use-by date' }).waitFor();
  await page.locator('.fr-records__card', { hasText: 'Milk' }).getByRole('button', { name: 'Used up' }).click();
  await page.getByText('Milk is used up.').waitFor();
  assert.deepEqual(await axeFinds(page, 'Groceries, Pantry'), []);
  // Ate it: logged in Meals, from the recipe.
  await page.goto(`${served.origin}/recipes/plan`);
  await page.locator('.fr-records__card', { hasText: 'Black bean tacos' }).getByRole('button', { name: 'Ate it' }).click();
  await page.getByText('Logged Black bean tacos in Meals.').waitFor();
  await page.locator('.fr-records__card', { hasText: 'Black bean tacos' }).locator('.fr-records__badge--ok', { hasText: 'Eaten' }).waitFor();
  await page.goto(`${served.origin}/meals`);
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.locator('.fr-records__card', { hasText: 'Black bean tacos' }).filter({ hasText: 'Dinner' }).filter({ hasText: 'From your recipes' }).waitFor();
  // A meal from a recipe with no name typed takes the recipe's.
  await page.locator('.fr-screen').getByRole('button', { name: 'Log a meal' }).first().click();
  form = page.getByRole('dialog', { name: 'Log a meal' });
  await form.getByLabel(/^From a recipe/).selectOption({ label: 'Black bean tacos' });
  await form.getByRole('button', { name: 'Log a meal' }).click();
  await page.locator('.fr-stat', { hasText: 'From your recipes' }).filter({ hasText: '2 of 2' }).waitFor();
  assert.equal(await page.locator('.fr-records__card', { hasText: 'Black bean tacos' }).count(), 2);
  assert.deepEqual(await axeFinds(page, 'Meals'), []);
  assert.deepEqual(errors, []);
});

test('Budget and Taxes (December 16): a plan line, a bank file imported twice, payees sorted, an account with only its last four; tax documents, a deduction and a return', { skip, timeout: 180_000 }, async () => {
  const { page, errors } = await open('/budget', { bypassCSP: true }); // bypassed only so axe can run
  const us = await page.evaluate(() => { const x = new Date(); return `${String(x.getMonth() + 1).padStart(2, '0')}/${String(x.getDate()).padStart(2, '0')}/${x.getFullYear()}`; });
  await page.waitForSelector('.fr-empty:has-text("Budget is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-empty:has-text("No plan yet")');
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a spending line' }).click();
  let form = page.getByRole('dialog', { name: 'Add a spending line' });
  await form.getByLabel(/^Name/).fill('Groceries');
  await form.getByLabel(/^Each month/).fill('450');
  await form.getByRole('button', { name: 'Add a spending line' }).click();
  await page.locator('.fr-records__card', { hasText: 'Groceries' }).filter({ hasText: '$450.00 a month' }).waitFor();
  // A bank file: lines above its header, quoted commas, twins, spending negative.
  const csv = `Account: Everyday Checking\n"Posting Date","Description","Amount","Balance"\n${us},"POS DEBIT GREEN MARKET #1234 FORT MYERS FL","-64.20",""\n${us},"PAYROLL, ACME CO","2,000.00",""\n${us},"COFFEE CORNER",-5.00,\n${us},"COFFEE CORNER",-5.00,\n${us},"GREEN MARKET #88 FORT MYERS",-30.00,\nTotal,,,\n`;
  await page.locator('.fr-modtabs a', { hasText: 'Transactions' }).click();
  await page.getByRole('button', { name: 'Import a bank file' }).first().click();
  form = page.getByRole('dialog', { name: 'Import a bank file' });
  await form.getByLabel(/^Account/).fill('Everyday Checking');
  await form.getByLabel('Kind of account').waitFor();
  await form.getByLabel(/^CSV file/).setInputFiles({ name: 'activity.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await form.getByText(/^5 transactions,/).waitFor();
  await form.getByText('1 row isn’t a transaction and is left out.').waitFor();
  await form.getByRole('cell', { name: 'Spent $64.20' }).waitFor();
  assert.equal(await form.getByLabel('This file shows spending as positive numbers').isChecked(), false);
  assert.deepEqual(await axeFinds(page, 'Budget, Import a bank file'), []);
  await form.getByRole('button', { name: 'Import 5 transactions' }).click();
  await page.getByText('Imported 5 transactions (0 sorted by payee).').waitFor();
  const market = page.locator('.fr-records__card', { hasText: 'Pos Debit Green Market #1234 Fort Myers FL' });
  await market.filter({ hasText: 'Spent $64.20' }).filter({ hasText: 'Not sorted' }).waitFor();
  await page.locator('.fr-stat', { hasText: 'Not sorted' }).filter({ hasText: '4' }).waitFor();
  await page.locator('.fr-stat', { hasText: 'Came in' }).filter({ hasText: '$2,000' }).waitFor();
  // Sorted once, a payee sorts the rest.
  await market.getByRole('button', { name: 'Change' }).click();
  form = page.getByRole('dialog', { name: 'Change transaction' });
  assert.equal(await form.getByLabel('Amount', { exact: true }).inputValue(), '64.2');
  await form.getByLabel(/^Spending line/).fill('Groceries');
  await form.getByRole('button', { name: 'Save' }).click();
  await market.filter({ hasNotText: 'Not sorted' }).filter({ hasText: 'Groceries' }).waitFor();
  await page.getByRole('button', { name: 'Sort by payees sorted before' }).click();
  await page.getByText('Sorted 1 transaction by its payee.').waitFor();
  await page.locator('.fr-records__card', { hasText: 'Green Market #88' }).filter({ hasText: 'Groceries' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Budget, Transactions'), []);
  // The same file again adds nothing; the account and columns are remembered.
  await page.getByRole('button', { name: 'Import a bank file' }).first().click();
  form = page.getByRole('dialog', { name: 'Import a bank file' });
  await form.getByLabel(/^CSV file/).setInputFiles({ name: 'activity.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await form.getByText(/^5 transactions,/).waitFor();
  assert.equal(await form.getByLabel(/^Account/).inputValue(), 'Everyday Checking');
  await form.getByRole('button', { name: 'Import 5 transactions' }).click();
  await page.getByText('Nothing new in that file: 5 already here.').waitFor();
  assert.equal(await page.locator('.fr-records__card').count(), 5);
  // The plan's bar.
  await page.locator('.fr-modtabs a', { hasText: 'Spending' }).click();
  await page.locator('.fr-records__card', { hasText: 'Groceries' }).getByRole('img', { name: '$94.20 of $450.00 spent this month' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Budget, Spending'), []);
  // Only an account number's last four digits are kept.
  await page.locator('.fr-modtabs a', { hasText: 'Accounts' }).click();
  const acct = page.locator('.fr-records__card', { hasText: 'Everyday Checking' });
  await acct.filter({ hasText: 'Balance $1,895.80' }).waitFor();
  await acct.getByRole('button', { name: 'Change' }).click();
  form = page.getByRole('dialog', { name: 'Change account' });
  await form.getByLabel(/^Last four digits/).fill('0012 3456 789');
  await form.getByRole('button', { name: 'Save' }).click();
  await acct.filter({ hasText: 'Ending 6789' }).waitFor();
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('budget.accounts').then((/** @type {any[]} */ r) => r[0].LastFour)), '6789');
  assert.deepEqual(await axeFinds(page, 'Budget, Accounts'), []);

  // Taxes: a document expected and arrived, a deduction, and a return filed.
  await page.goto(`${served.origin}/taxes`);
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-empty:has-text("No documents yet")');
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a document' }).click();
  form = page.getByRole('dialog', { name: 'Add a document' });
  await form.getByLabel(/^From/).fill('Acme Co');
  await form.getByRole('button', { name: 'Add a document' }).click();
  const w2 = page.locator('.fr-records__card', { hasText: 'W-2 (wages) from Acme Co' });
  await w2.filter({ hasText: 'Waiting' }).waitFor();
  await w2.getByRole('button', { name: 'Got it' }).click();
  await w2.locator('.fr-records__badge--ok', { hasText: 'In' }).waitFor();
  await page.locator('.fr-stat', { hasText: /^In for/ }).filter({ hasText: '1 of 1' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Taxes'), []);
  await page.locator('.fr-modtabs a', { hasText: 'Deductions' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a deductible expense' }).click();
  form = page.getByRole('dialog', { name: 'Add a deductible expense' });
  await form.getByLabel('Paid to').fill('Red Cross');
  await form.getByLabel('Amount', { exact: true }).fill('50');
  await form.getByLabel(/^Account/).fill('Everyday Checking');
  await form.getByRole('button', { name: 'Add a deductible expense' }).click();
  await page.locator('.fr-records__card', { hasText: 'Red Cross' }).filter({ hasText: 'Spent $50.00' }).waitFor();
  await page.locator('.fr-stat', { hasText: 'Deductions' }).first().filter({ hasText: '$50.00' }).waitFor();
  await page.locator('.fr-modtabs a', { hasText: 'Returns' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a return' }).click();
  form = page.getByRole('dialog', { name: 'Add a return' });
  await form.getByLabel('Result').selectOption({ label: 'Refund' });
  await form.getByLabel(/^Amount/).fill('1204');
  await form.getByRole('button', { name: 'Add a return' }).click();
  const ret = page.locator('.fr-records__card', { hasText: /\d{4} federal return/ });
  await ret.filter({ hasText: 'Refund $1,204.00' }).filter({ hasText: '1 of 1 documents in' }).waitFor();
  await ret.getByRole('button', { name: 'Filed it' }).click();
  await page.getByText(/Marked the \d{4} federal return as filed\./).waitFor();
  await ret.filter({ hasText: 'Filed' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Taxes, Returns'), []);
  // The deduction is Budget's transaction too.
  await page.goto(`${served.origin}/budget/tx`);
  await page.locator('.fr-records__card', { hasText: 'Red Cross' }).locator('.fr-records__badge--going', { hasText: 'Tax deductible' }).waitFor();
  assert.deepEqual(errors, []);
});

test('Devices and Websites (December 16): a model said once for two devices, a device retired, an account without 2-step; sites checked from the device, a domain renewed', { skip, timeout: 180_000 }, async () => {
  const { page, errors } = await open('/devices', { bypassCSP: true }); // bypassed only so axe can run
  const inDays = (/** @type {number} */ n) => page.evaluate((k) => { const x = new Date(); x.setDate(x.getDate() + k); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }, n);
  await page.waitForSelector('.fr-empty:has-text("Devices is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-empty:has-text("No devices yet")');
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a device' }).click();
  let form = page.getByRole('dialog', { name: 'Add a device' });
  await form.getByLabel(/^Maker/).fill('Acme');
  await form.getByLabel(/^Model/).fill('Fone 5');
  await form.getByLabel(/^Kind/).selectOption({ label: 'Phone' });
  await form.getByLabel(/^Updates end/).fill('2020');
  await form.getByLabel('Warranty ends').fill(await inDays(30));
  assert.deepEqual(await axeFinds(page, 'Devices, Add a device'), []);
  await form.getByRole('button', { name: 'Add a device' }).click();
  const fone = page.locator('.fr-records__card', { hasText: 'Acme Fone 5' }).filter({ hasNotText: 'Work phone' });
  await fone.filter({ hasText: 'No more updates' }).filter({ hasText: 'Updates ended 2020' }).filter({ hasText: 'Warranty ends soon' }).waitFor();
  await page.locator('.fr-stat', { hasText: 'No more updates' }).filter({ hasText: '1' }).waitFor();
  // The same model typed again: one model, so its end of updates is said once for both.
  await page.getByRole('button', { name: 'Add a device' }).first().click();
  form = page.getByRole('dialog', { name: 'Add a device' });
  await form.getByLabel(/^Maker/).fill('acme');
  await form.getByLabel(/^Model/).fill('Fone 5');
  await form.getByLabel(/^Kind/).selectOption({ label: 'Phone' });
  await form.getByLabel(/^Your name for it/).fill('Work phone');
  await form.getByLabel(/^Updates end/).fill('2031');
  await form.getByRole('button', { name: 'Add a device' }).click();
  const work = page.locator('.fr-records__card', { hasText: 'Work phone' });
  await work.filter({ hasText: 'Updates until 2031' }).waitFor();
  await fone.filter({ hasText: 'Updates until 2031' }).filter({ hasNotText: 'No more updates' }).waitFor();
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('devices.models').then((/** @type {any[]} */ r) => r.length)), 1);
  assert.deepEqual(await axeFinds(page, 'Devices'), []);
  await work.getByRole('button', { name: 'Retire' }).click();
  await page.getByText('Work phone moved to Past.').waitFor();
  await page.locator('.fr-modtabs a', { hasText: 'Past' }).click();
  await page.locator('.fr-records__card', { hasText: 'Work phone' }).filter({ hasText: 'Retired' }).waitFor();
  // An account: no 2-step until it's said to be on, and never a password.
  await page.locator('.fr-modtabs a', { hasText: 'Accounts' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add an account' }).click();
  form = page.getByRole('dialog', { name: 'Add an account' });
  assert.equal(await form.getByLabel(/password$/i).count(), 0, 'no field for a password');
  await form.getByLabel(/^Service/).fill('Example Mail');
  await form.getByLabel('Username').fill('pat');
  await form.getByRole('button', { name: 'Add an account' }).click();
  const mail = page.locator('.fr-records__card', { hasText: 'Example Mail' });
  await mail.filter({ hasText: 'No 2-step' }).waitFor();
  await mail.getByRole('button', { name: 'Change' }).click();
  form = page.getByRole('dialog', { name: 'Change account' });
  await form.getByLabel(/^2-step sign-in is on/).check();
  await form.getByLabel('2-step by').selectOption({ label: 'Passkey' });
  await form.getByRole('button', { name: 'Save' }).click();
  await mail.filter({ hasText: '2-step by Passkey' }).filter({ hasNotText: 'No 2-step' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Devices, Accounts'), []);

  // Websites: one site answers, one doesn't; checked from this page, nowhere else.
  /** @type {string[]} */ const asked = [];
  await page.route('https://up.example/**', (/** @type {any} */ r) => { asked.push(r.request().url()); return r.fulfill({ status: 200, body: 'ok' }); });
  await page.route('https://down.example/**', (/** @type {any} */ r) => { asked.push(r.request().url()); return r.abort('connectionrefused'); });
  await page.goto(`${served.origin}/websites`);
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a site' }).click();
  form = page.getByRole('dialog', { name: 'Add a site' });
  await form.getByLabel(/^Address/).fill('up.example');
  await form.getByLabel(/^Domain/).fill('Up.Example');
  await form.getByRole('button', { name: 'Add a site' }).click();
  const up = page.locator('.fr-records__card', { hasText: 'up.example' });
  await up.filter({ hasText: /Answered in \d+ ms at/ }).waitFor();
  await page.getByRole('button', { name: 'Add a site' }).first().click();
  form = page.getByRole('dialog', { name: 'Add a site' });
  await form.getByLabel(/^Address/).fill('https://down.example');
  await form.getByLabel(/^Name/).fill('Old shop');
  await form.getByRole('button', { name: 'Add a site' }).click();
  await page.locator('.fr-records__card', { hasText: 'Old shop' }).filter({ hasText: 'Not answering' }).filter({ hasText: /Didn’t answer at/ }).waitFor();
  await page.getByRole('button', { name: 'Check now' }).click();
  await up.filter({ hasText: 'Answered 100% of 2 checks this week' }).waitFor();
  assert.ok(asked.every((u) => /^https:\/\/(up|down)\.example\/$/.test(u)), asked.join());
  assert.deepEqual(await axeFinds(page, 'Websites'), []);
  // The domain made from the site: it expires soon, then is renewed a year on.
  await page.locator('.fr-modtabs a', { hasText: 'Domains' }).click();
  const dom = page.locator('.fr-records__card', { hasText: 'up.example' });
  await dom.filter({ hasText: '1 site' }).waitFor();
  await dom.getByRole('button', { name: 'Change' }).click();
  form = page.getByRole('dialog', { name: 'Change domain' });
  const soon = await inDays(10);
  await form.getByLabel(/^Expires/).fill(soon);
  await form.getByLabel(/^Renews automatically/).uncheck();
  await form.getByRole('button', { name: 'Save' }).click();
  await dom.filter({ hasText: 'Expires soon' }).waitFor();
  await dom.getByRole('button', { name: 'Renewed a year' }).click();
  await page.getByText(/^up\.example now expires/).waitFor();
  await dom.filter({ hasNotText: 'Expires soon' }).waitFor();
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('websites.domains').then((/** @type {any[]} */ r) => r[0].ExpirationDate)), `${+soon.slice(0, 4) + 1}${soon.slice(4)}`);
  assert.deepEqual(await axeFinds(page, 'Websites, Domains'), []);
  assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
});

test('Dates ahead on Home (December 16): a late vaccine, a pet visit, a domain and a birthday from their modules, soonest first; a switched-off module stays off', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/home', { bypassCSP: true }); // bypassed only so axe can run
  const T = Date.now();
  const day = (/** @type {number} */ n) => { const x = new Date(); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  const visit = new Date(); visit.setDate(visit.getDate() + 3); visit.setHours(15, 0, 0, 0);
  // A layout saved before Dates ahead came: it joins on, near the top.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('home.layout', [{ id: 'attention', type: 'attention', on: true, size: 3 }, { id: 'continue', type: 'continue', on: true, size: 3 }, { id: 'tasks', type: 'tasks', on: true, size: 1 }]));
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('sections.on', ['pets', 'gifts', 'websites']));
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [
    { o: 'put', t: 'Pets', k: 'pet1', v: { Name: 'Biscuit', Species: 'Dog', CreatedAt: T } },
    { o: 'put', t: 'Vaccinations', k: 'vac1', v: { PetID: 'pet1', VaccineName: 'Rabies', DateGiven: day(-1100), NextDueDate: day(-4), CreatedAt: T } },
    { o: 'put', t: 'Appointments', k: 'ap1', v: { PetID: 'pet1', AppointmentType: 'Vet Visit', Status: 'Scheduled', ScheduledAt: visit.getTime(), CreatedAt: T } },
    { o: 'put', t: 'Domains', k: 'domain:example.com', v: { Name: 'example.com', ExpirationDate: day(20), IsAutoRenew: 0, CreatedAt: T } },
    { o: 'put', t: 'People', k: 'person:sam', v: { Name: 'Sam Rivera', CreatedAt: T } },
    { o: 'put', t: 'Occasions', k: 'oc1', v: { PersonID: 'person:sam', Name: 'Sam’s birthday', OccasionType: 'Birthday', MonthDay: day(10).slice(5), RemindDaysBefore: 14, CreatedAt: T } },
    { o: 'put', t: 'Medications', k: 'med:x', v: { Name: 'Allergy pills', CreatedAt: T } },
    { o: 'put', t: 'PersonMedications', k: 'pm1', v: { MedicationID: 'med:x', Status: 'Active', NextRefillDate: day(2), CreatedAt: T } },
  ]);
  const widget = page.locator('.fr-widget', { has: page.getByRole('heading', { name: 'Dates ahead' }) });
  await widget.locator('.fr-wrow').nth(3).waitFor();
  assert.deepEqual((await widget.locator('.fr-wrow .fr-wrow__title').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim()), ['Late Rabies (Biscuit)', 'Vet Visit (Biscuit)', 'Sam’s birthday (Sam Rivera)', 'example.com'],
    'Medical is switched off, so the refill stays off Home');
  await widget.locator('.fr-wrow').first().locator('.fr-badge--warn', { hasText: 'Late' }).waitFor();
  assert.deepEqual((await page.locator('.fr-wgrid .fr-widget__head h2').allInnerTexts()).slice(0, 2), ['Dates ahead', 'Continue']);
  const first = await widget.locator('.fr-wrow .fr-rows__meta').first().innerText();
  assert.match(first, /^Vaccine due · 4 days late · .+ · Pets$/);
  assert.match(await widget.locator('.fr-wrow .fr-rows__meta').nth(1).innerText(), /^Appointment · in 3 days · .+3:00.PM · Pets$/);
  assert.equal(await widget.locator('.fr-wrow a').first().getAttribute('href'), '/pets/vaccines');
  assert.deepEqual(await axeFinds(page, 'Home, Dates ahead'), []);
  await widget.locator('.fr-wrow a', { hasText: 'example.com' }).click();
  await page.waitForURL(/\/websites\/domains$/);
  assert.deepEqual(errors, []);
});

test('Follow anything (December 16): a birthday typed in Add goes to Gifts with its date filled in, turning Gifts on; a GitHub project to Updates, a ZIP code to Weather', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/home', { bypassCSP: true }); // bypassed only so axe can run
  await page.getByRole('button', { name: 'Follow anything' }).first().click();
  let sheet = page.getByRole('dialog', { name: 'Follow anything' });
  await sheet.getByLabel('What to add').fill('Mom’s birthday Jan 9');
  const keep = sheet.locator('.fr-add__keep');
  await keep.getByRole('button', { name: /Remember it in Gifts/ }).filter({ hasText: 'gift ideas. Gifts is switched off. Choosing this turns it on.' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Add, Follow anything with a module offered'), []);
  await keep.getByRole('button', { name: /Remember it in Gifts/ }).click();
  await page.waitForURL(/\/gifts\/occasions$/);
  const form = page.getByRole('dialog', { name: 'Add an occasion' });
  assert.equal(await form.getByLabel(/^Name/).inputValue(), 'Mom’s birthday');
  assert.equal(await form.getByLabel(/^Month/).inputValue(), '01');
  assert.equal(await form.getByLabel(/^Day/).inputValue(), '9');
  await form.getByRole('button', { name: 'Add an occasion' }).click();
  await page.locator('.fr-records__card', { hasText: 'Mom’s birthday' }).waitFor();
  assert.deepEqual(await page.evaluate(() => /** @type {any} */ (window).seymour.pref('sections.on')), ['gifts']);
  // A project's releases: Updates opens its form with the project typed in.
  await page.getByRole('button', { name: 'Follow anything' }).first().click();
  sheet = page.getByRole('dialog', { name: 'Follow anything' });
  await sheet.getByLabel('What to add').fill('nodejs/node');
  await sheet.locator('.fr-add__keep').getByRole('button', { name: /Watch its releases in Updates/ }).click();
  await page.waitForURL(/\/updates\/releases$/);
  const watch = page.getByRole('dialog', { name: 'Watch a service or project' });
  assert.equal(await watch.locator('input[type="text"]').first().inputValue(), 'nodejs/node');
  await page.keyboard.press('Escape');
  await watch.waitFor({ state: 'detached' });
  // A ZIP code: Weather's place search with it typed in.
  await page.getByRole('button', { name: 'Follow anything' }).first().click();
  sheet = page.getByRole('dialog', { name: 'Follow anything' });
  await sheet.getByLabel('What to add').fill('33901');
  await sheet.locator('.fr-add__keep').getByRole('button', { name: /Add it as a place in Weather/ }).click();
  await page.waitForURL(/\/weather$/);
  assert.equal(await page.locator('#wx-q').inputValue(), '33901');
  assert.deepEqual(errors, []);
});

test('Starting points (December 16): Welcome turns on a few modules at once, with Undo; private ones bring a passcode suggestion on Modules until one is set', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/home', { bypassCSP: true }); // bypassed only so axe can run
  const welcome = page.locator('.fr-welcome');
  await welcome.getByRole('heading', { name: 'What should Seymour help with?' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Home, Welcome with starting points'), []);
  await welcome.getByRole('button', { name: /Money and documents/ }).click();
  await page.getByText('5 modules are on: Bills, Budget, Taxes, Documents, Recalls.').waitFor();
  assert.deepEqual(await page.evaluate(() => /** @type {any} */ (window).seymour.pref('sections.on')), ['bills', 'budget', 'taxes', 'documents', 'recalls']);
  await welcome.waitFor({ state: 'detached' }); // a module on: Home shows its widgets
  await page.locator('.fr-wgrid').waitFor();
  await page.goto(page.url().replace('/home', '/modules'));
  const note = page.locator('.fr-modules__lock');
  await note.filter({ hasText: 'Budget, Taxes, Documents keep health, money or identity details. Set a passcode so Seymour locks when you step away' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Modules with the passcode note'), []);
  await note.getByRole('link', { name: 'Set a passcode' }).click();
  await page.waitForURL(/\/settings\/privacy$/);
  assert.deepEqual(errors, []);
});

test('Music (December 16): an artist followed from MusicBrainz, their new and coming albums checked once, one wanted, then heard', { skip, timeout: 180_000 }, async () => {
  const { page, errors } = await open('/music', { bypassCSP: true }); // bypassed only so axe can run
  const ART = '5b11f4ce-a62d-471e-81fc-a69a8278c7da';
  const day = (/** @type {number} */ n) => { const x = new Date(); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
  let browsed = 0;
  const json = (/** @type {any} */ body) => ({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(body) });
  await page.route(/^https:\/\/musicbrainz\.org\/ws\/2\//, (r) => {
    const url = new URL(r.request().url());
    assert.equal(r.request().headers().cookie, undefined, 'no cookies go to MusicBrainz');
    if (url.pathname === '/ws/2/artist') {
      assert.equal(url.searchParams.get('query'), 'Lantern Choir', 'only the typed name goes');
      return r.fulfill(json({ artists: [
        { id: ART, name: 'Lantern Choir', type: 'Group', country: 'US', 'life-span': { begin: '2011' }, disambiguation: 'indie band from Ohio' },
        { id: 'f27ec8db-af05-4f36-916e-3d57f91ecf5e', name: 'Lantern Choir', type: 'Person', country: 'GB' },
      ] }));
    }
    if (url.pathname === '/ws/2/release-group' && url.searchParams.get('artist') === ART) {
      browsed += 1;
      return r.fulfill(json({ 'release-group-count': 3, 'release-groups': [
        { id: '11111111-1111-4111-8111-111111111111', title: 'Paper Moons', 'primary-type': 'Album', 'first-release-date': day(-20), 'secondary-types': [] },
        { id: '22222222-2222-4222-8222-222222222222', title: 'Night Ferry', 'primary-type': 'EP', 'first-release-date': day(25), 'secondary-types': [] },
        { id: '33333333-3333-4333-8333-333333333333', title: 'First Light', 'primary-type': 'Album', 'first-release-date': '2013-04-02', 'secondary-types': [] },
      ] }));
    }
    return r.fulfill({ status: 404, body: '' });
  });
  await page.waitForSelector('.fr-empty:has-text("Music is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.locator('.fr-music__new').getByText('Follow artists, and their new and coming albums show here.').waitFor();
  await page.locator('.fr-empty').getByRole('button', { name: 'Follow an artist' }).click();
  const form = page.getByRole('dialog', { name: 'Follow an artist' });
  await form.getByLabel(/^Artist/).fill('Lantern Choir');
  await form.getByRole('button', { name: 'Look up on MusicBrainz' }).click();
  await form.getByRole('button', { name: /Lantern Choir.*Group · US · 2011 · indie band from Ohio/ }).click();
  assert.deepEqual(await axeFinds(page, 'Music, Follow an artist'), []);
  await form.getByRole('button', { name: 'Follow an artist' }).click();
  const fresh = page.locator('.fr-music__new');
  await fresh.locator('.fr-rows__row', { hasText: 'Night Ferry' }).filter({ hasText: 'Coming' }).waitFor();
  assert.deepEqual(await fresh.locator('.fr-rows__title').allInnerTexts().then((x) => x.map((s) => s.replace(/\s+/g, ' ').trim())), ['Coming Night Ferry', 'Paper Moons'], 'coming first; the 2013 album is too old');
  assert.match(await fresh.locator('.fr-rows__row', { hasText: 'Paper Moons' }).locator('.fr-rows__meta').innerText(), /^Lantern Choir · Album · Out since /);
  assert.equal(await fresh.getByRole('link', { name: 'Paper Moons on MusicBrainz (opens in a new tab)' }).getAttribute('rel'), 'noopener noreferrer');
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('music.artists').then((/** @type {any[]} */ r) => r[0].key)), `artist:mb-${ART}`);
  assert.equal(browsed, 1);
  // Want to hear: on Albums, and in Dates ahead as it comes up.
  await fresh.locator('.fr-rows__row', { hasText: 'Night Ferry' }).getByRole('button', { name: 'Want to hear' }).click();
  await page.getByText('Night Ferry is on your list to hear.').waitFor();
  await fresh.locator('.fr-rows__row', { hasText: 'Night Ferry' }).getByText('On your list').waitFor();
  await page.locator('.fr-modtabs a', { hasText: 'Albums' }).click();
  const card = page.locator('.fr-records__card', { hasText: 'Night Ferry' });
  await card.filter({ hasText: 'Lantern Choir' }).locator('.fr-badge', { hasText: 'To hear' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Music, Albums'), []);
  await card.getByRole('button', { name: 'Heard it' }).click();
  await page.getByText('Heard Night Ferry.').waitFor();
  await card.filter({ hasText: /Heard [A-Z][a-z]{2} \d/ }).waitFor();
  // Opened again the same day: MusicBrainz isn't asked again.
  await page.reload();
  await page.locator('.fr-music__new .fr-rows__row', { hasText: 'Paper Moons' }).waitFor();
  assert.equal(browsed, 1, 'kept for a day');
  assert.deepEqual(errors, []);
});

test('Trips and Flights (December 16): a trip with a booking and packing, a flight in its airports’ own time from a device in another zone, the next trip day by day', { skip, timeout: 240_000 }, async () => {
  // A device in Los Angeles; the flight leaves Tampa and lands in Asheville, both on Eastern time.
  const { page, errors } = await open('/trips', { bypassCSP: true, timezoneId: 'America/Los_Angeles' }); // bypassed only so axe can run
  const { zonedMs } = await import('./airports.js');
  const day = (/** @type {number} */ n) => page.evaluate((k) => { const x = new Date(); x.setDate(x.getDate() + k); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }, n);
  const [start, end, cancel] = [await day(9), await day(12), await day(3)];
  await page.waitForSelector('.fr-empty:has-text("Trips is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a trip' }).click();
  let form = page.getByRole('dialog', { name: 'Add a trip' });
  await form.getByLabel(/^Trip/).fill('Asheville, NC');
  await form.getByLabel('First day').fill(start);
  await form.getByLabel('Last day').fill(end);
  assert.deepEqual(await axeFinds(page, 'Trips, Add a trip'), []);
  await form.getByRole('button', { name: 'Add a trip' }).click();
  const tripCard = page.locator('.fr-records__card', { hasText: 'Asheville, NC' });
  await tripCard.locator('.fr-badge', { hasText: 'In 9 days' }).waitFor();
  assert.match(await tripCard.innerText(), /\(4 days\)/);
  await tripCard.getByRole('button', { name: 'Booked' }).click();
  await page.getByText('Asheville, NC is booked.').waitFor();
  const next = page.locator('.fr-trips__next');
  await next.getByRole('heading', { name: 'Next trip: Asheville, NC' }).waitFor();
  assert.equal(await next.locator('.fr-trips__day').count(), 4);
  // A booking: only the confirmation code's last four are kept; free cancellation ends in 3 days.
  await page.locator('.fr-modtabs a', { hasText: 'Bookings' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a booking' }).click();
  form = page.getByRole('dialog', { name: 'Add a booking' });
  await form.getByLabel(/^Booking(?! link)/).fill('River Arts cabin');
  assert.equal(await form.getByLabel('Kind').inputValue(), 'Lodging');
  assert.equal(await form.getByLabel('Trip').locator('option:checked').innerText(), `Asheville, NC (${await page.evaluate((d) => new Date(`${d}T12:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: d.slice(0, 4) === String(new Date().getFullYear()) ? undefined : 'numeric' }), start)})`);
  await form.getByLabel(/^Starts/).fill(`${start}T15:00`);
  await form.getByLabel('Ends', { exact: true }).fill(`${end}T11:00`);
  await form.getByLabel(/^Confirmation code/).fill('ABCDQ7R2');
  await form.getByLabel('Cost', { exact: true }).fill('294');
  await form.getByLabel(/^Free cancellation ends/).fill(`${cancel}T23:59`);
  assert.deepEqual(await axeFinds(page, 'Trips, Add a booking'), []);
  await form.getByRole('button', { name: 'Add a booking' }).click();
  const booking = page.locator('.fr-records__card', { hasText: 'River Arts cabin' });
  await booking.locator('.fr-badge', { hasText: 'Free cancellation ends in 3 days' }).waitFor();
  assert.match(await booking.innerText(), /Confirmation ends in Q7R2/);
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('travel.bookings').then((/** @type {any[]} */ r) => r[0].ConfirmationCode)), 'Q7R2', 'never the whole code');
  // Packing, with Undo.
  await page.locator('.fr-modtabs a', { hasText: 'Packing' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add something to pack' }).click();
  form = page.getByRole('dialog', { name: 'Add something to pack' });
  await form.getByLabel(/^What to pack/).fill('Warm jacket');
  await form.getByRole('button', { name: 'Add something to pack' }).click();
  const jacket = page.locator('.fr-records__card', { hasText: 'Warm jacket' });
  await jacket.getByRole('button', { name: 'Packed' }).click();
  await page.getByText('Warm jacket is packed.').waitFor();
  await jacket.locator('.fr-badge', { hasText: 'Packed' }).waitFor();
  // A flight: an airport typed wrong is marked; the times are the airports’ clocks, not this device's.
  await page.goto(`${new URL(page.url()).origin}/flights`);
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a flight' }).click();
  form = page.getByRole('dialog', { name: 'Add a flight' });
  await form.getByLabel(/^Flight/).fill('g4 1215');
  await form.getByLabel(/^From/).fill('XQZ');
  await form.getByLabel(/^Leaves/).fill(`${start}T10:05`);
  await form.getByLabel(/^To/).fill('avl');
  await form.getByLabel(/^Lands/).fill(`${start}T11:32`);
  assert.equal(await form.getByLabel('Trip').locator('option:checked').innerText().then((x) => x.startsWith('Asheville, NC')), true, 'the next trip is picked');
  await form.getByLabel(/^Confirmation code/).fill('XYZQ7R2');
  await form.getByRole('button', { name: 'Add a flight' }).click();
  await form.getByRole('alert').getByText(/From/).waitFor();
  await form.getByLabel(/^From/).fill('Tampa');
  await form.locator('datalist option[value="TPA"]').first().waitFor({ state: 'attached' });
  assert.match(String(await form.locator('datalist option[value="TPA"]').getAttribute('label')), /Tampa International Airport, Tampa, Florida/, 'typing a city lists its airport');
  await form.getByLabel(/^From/).fill('TPA');
  assert.deepEqual(await axeFinds(page, 'Flights, Add a flight'), []);
  await form.getByRole('button', { name: 'Add a flight' }).click();
  const flight = page.locator('.fr-records__card', { hasText: 'G4 1215 · TPA to AVL' });
  await flight.waitFor();
  assert.match(await flight.innerText(), /10:05 AM Tampa to 11:32 AM Asheville/);
  const stored = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('travel.flights').then((/** @type {any[]} */ r) => [r[0].DepartureAt, r[0].ArrivalAt, r[0].ConfirmationCode, r[0].TripName]));
  assert.deepEqual(stored, [zonedMs(`${start}T10:05`, 'America/New_York'), zonedMs(`${start}T11:32`, 'America/New_York'), 'Q7R2', 'Asheville, NC']);
  const big = page.locator('.fr-flights__next');
  await big.getByText('TPA', { exact: true }).waitFor();
  assert.equal(await big.getByRole('link', { name: 'Flight status on FlightAware for G4 1215 (opens in a new tab)' }).getAttribute('href'), 'https://www.flightaware.com/live/flight/G41215');
  assert.equal(await big.getByRole('link', { name: /FlightAware/ }).getAttribute('rel'), 'noopener noreferrer');
  assert.deepEqual(await axeFinds(page, 'Flights'), []);
  // Changing it shows the airport's own clock again.
  await flight.getByRole('button', { name: 'Change' }).click();
  form = page.getByRole('dialog', { name: 'Change flight' });
  assert.equal(await form.getByLabel(/^Leaves/).inputValue(), `${start}T10:05`);
  assert.equal(await form.getByLabel(/^From/).inputValue(), 'TPA');
  await form.getByRole('button', { name: 'Close' }).first().click().catch(() => page.keyboard.press('Escape'));
  // The trip, day by day: the flight at Tampa's time, check-in at this device's.
  await page.goto(`${new URL(page.url()).origin}/trips`);
  const first = page.locator('.fr-trips__day').first();
  await first.getByText('G4 1215 TPA to AVL, leaves 10:05 AM, lands 11:32 AM').waitFor();
  await first.getByText('Check in at River Arts cabin, 3:00 PM').waitFor();
  await page.locator('.fr-trips__facts').getByText('1 flight').waitFor();
  await page.locator('.fr-trips__facts').getByText('Packed 1 of 1').waitFor();
  assert.deepEqual(await axeFinds(page, 'Trips'), []);
  assert.deepEqual(errors, []);
});

test('Books and Games (December 16): a book looked up on Open Library, its page and Finished it with stars; a wishlist game not out yet, a game played with hours', { skip, timeout: 180_000 }, async () => {
  const { page, errors } = await open('/books', { bypassCSP: true }); // bypassed only so axe can run
  let lookups = 0, down = false;
  await page.route(/^https:\/\/openlibrary\.org\/search\.json/, (r) => {
    lookups += 1;
    if (down) return r.abort('connectionrefused');
    const q = new URL(r.request().url()).searchParams.get('q');
    assert.equal(q, 'Klara and the Sun', 'only the typed title goes to Open Library');
    return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ docs: [
      { key: '/works/OL20922427W', title: 'Klara and the Sun', author_name: ['Kazuo Ishiguro'], first_publish_year: 2021, number_of_pages_median: 303 },
      { key: '/works/OL1W', title: 'Klara and the Sun: Study Guide', author_name: ['A. Reader'], first_publish_year: 2022 },
      { key: 'javascript:alert(1)', title: 'Not a work' },
    ] }) });
  });
  await page.waitForSelector('.fr-empty:has-text("Books is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a book' }).click();
  let form = page.getByRole('dialog', { name: 'Add a book' });
  const find = form.getByRole('button', { name: 'Look up on Open Library' });
  assert.equal(await find.isDisabled(), true, 'nothing to look up yet');
  await form.getByLabel(/^Title/).fill('Klara and the Sun');
  await find.click();
  await form.getByText('2 matches. Pick one to fill the form in.').waitFor();
  assert.deepEqual(await axeFinds(page, 'Books, Add a book with matches'), []);
  await form.getByRole('button', { name: /^Klara and the Sun Kazuo Ishiguro · 2021 · 303 pages$/ }).click();
  await form.getByText('Filled in from “Klara and the Sun”. Check it, then save.').waitFor();
  assert.equal(await form.getByLabel(/^Author/).inputValue(), 'Kazuo Ishiguro');
  assert.equal(await form.getByLabel(/^Pages/).inputValue(), '303');
  assert.equal(await form.getByLabel(/^First published/).inputValue(), '2021');
  await form.getByLabel(/^Page you’re on/).fill('100');
  await form.getByRole('button', { name: 'Add a book' }).click();
  const klara = page.locator('.fr-records__card', { hasText: 'Klara and the Sun' });
  await klara.filter({ hasText: 'Kazuo Ishiguro · 2021 · Paperback' }).getByRole('img', { name: 'Page 100 of 303' }).waitFor();
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('books.list').then((/** @type {any[]} */ r) => r[0].WorkID)), 'book:ol-ol20922427w', 'the Open Library id makes the key');
  await klara.getByRole('button', { name: 'Finished it' }).click();
  await page.getByText('Finished Klara and the Sun.').waitFor();
  await page.locator('.fr-modtabs a', { hasText: 'Finished' }).click();
  await klara.getByRole('button', { name: 'Change' }).click();
  form = page.getByRole('dialog', { name: 'Change book' });
  await form.getByLabel(/^Your stars/).selectOption({ label: '4 stars' });
  await form.getByRole('button', { name: 'Save' }).click();
  await klara.filter({ hasText: 'Rated 4 of 5' }).filter({ hasText: /Finished [A-Z][a-z]{2} \d{1,2}, 20\d\d/ }).waitFor();
  const year = String(new Date().getFullYear());
  await page.locator('.fr-stat', { hasText: `Pages in ${year}` }).filter({ hasText: '303' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Books, Finished'), []);
  // A book typed by hand, and a lookup that can't reach Open Library.
  await page.locator('.fr-modtabs a', { hasText: 'To read' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a book' }).click();
  form = page.getByRole('dialog', { name: 'Add a book' });
  await form.getByLabel(/^Title/).fill('Deep Work');
  down = true;
  await form.getByRole('button', { name: 'Look up on Open Library' }).click();
  await form.getByText('Couldn’t reach Open Library. Type the details yourself, or try again later.').waitFor();
  await form.getByLabel(/^Author/).fill('Cal Newport');
  await form.getByRole('button', { name: 'Add a book' }).click();
  const deep = page.locator('.fr-records__card', { hasText: 'Deep Work' });
  await deep.filter({ hasText: 'Cal Newport' }).getByRole('button', { name: 'Start reading' }).click();
  await page.getByText('Started Deep Work.').waitFor();
  await deep.waitFor({ state: 'detached' });
  assert.equal(lookups, 2);

  // Games: a wishlist game not out yet, then one played.
  await page.goto(`${served.origin}/games`);
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.locator('.fr-modtabs a', { hasText: 'Wishlist' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a game' }).click();
  form = page.getByRole('dialog', { name: 'Add a game' });
  await form.getByLabel(/^Title/).fill('Mosswood');
  await form.getByLabel(/^Platform/).fill('PC');
  await form.getByLabel(/^Release date/).fill(String(Number(year) + 1));
  await form.getByRole('button', { name: 'Add a game' }).click();
  await page.locator('.fr-records__card', { hasText: 'Mosswood' }).filter({ hasText: `PC · Out ${Number(year) + 1}` }).locator('.fr-records__badge--going', { hasText: 'Not out yet' }).waitFor();
  await page.locator('.fr-modtabs a', { hasText: 'Playing' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a game' }).click();
  form = page.getByRole('dialog', { name: 'Add a game' });
  await form.getByLabel(/^Title/).fill('Stardew Valley');
  await form.getByLabel(/^Platform/).fill('Nintendo Switch');
  await form.getByLabel(/^Hours played/).fill('64');
  await form.getByRole('button', { name: 'Add a game' }).click();
  const stardew = page.locator('.fr-records__card', { hasText: 'Stardew Valley' });
  await stardew.filter({ hasText: 'Nintendo Switch · 64 hours' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Games, Playing'), []);
  await stardew.getByRole('button', { name: 'Finished it' }).click();
  await page.getByText('Finished Stardew Valley.').waitFor();
  await page.locator('.fr-modtabs a', { hasText: 'Played' }).click();
  await page.locator('.fr-stat', { hasText: 'Hours played' }).filter({ hasText: '64' }).waitFor();
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('watch.list').then((/** @type {any[]} */ r) => r.length).catch(() => 0)), 0, 'books and games never show in Watchlist');
  assert.deepEqual(errors.filter((e) => !/Failed to load resource/.test(e)), []);
});

test('Gifts and Notebook (December 16): a birthday with who turns what, an idea bought and given, a thank-you to send; a note about a person, pinned and archived', { skip, timeout: 180_000 }, async () => {
  const { page, errors } = await open('/gifts', { bypassCSP: true }); // bypassed only so axe can run
  const soon = await page.evaluate(() => { const x = new Date(); x.setDate(x.getDate() + 5); return { m: String(x.getMonth() + 1).padStart(2, '0'), d: x.getDate(), y: x.getFullYear() }; });
  await page.waitForSelector('.fr-empty:has-text("Gifts is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add an occasion' }).click();
  let form = page.getByRole('dialog', { name: 'Add an occasion' });
  await form.getByLabel(/^Name/).fill('Sam’s birthday');
  await form.getByLabel(/^Person/).fill('Sam Rivera');
  await form.getByLabel(/^Month/).selectOption(soon.m);
  await form.getByLabel(/^Day/).fill(String(soon.d));
  await form.getByLabel(/^Year/).fill(String(soon.y - 40));
  assert.deepEqual(await axeFinds(page, 'Gifts, Add an occasion'), []);
  await form.getByRole('button', { name: 'Add an occasion' }).click();
  const bday = page.locator('.fr-records__card', { hasText: 'Sam’s birthday' });
  await bday.filter({ hasText: '(in 5 days)' }).filter({ hasText: 'Turns 40' }).filter({ hasText: 'No gift ideas yet' }).locator('.fr-records__badge--warn', { hasText: 'in 5 days' }).waitFor();
  await page.getByText(/^Next: Sam’s birthday, .+ \(in 5 days\)\.$/).waitFor();
  // An idea for Sam: bought, then given.
  await page.locator('.fr-modtabs a', { hasText: 'Ideas' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Add a gift idea' }).click();
  form = page.getByRole('dialog', { name: 'Add a gift idea' });
  await form.getByLabel(/^Name/).fill('Wool scarf');
  await form.getByLabel(/^For/).fill('Sam Rivera');
  await form.getByLabel(/^About/).fill('40');
  await form.getByRole('button', { name: 'Add a gift idea' }).click();
  const scarf = page.locator('.fr-records__card', { hasText: 'Wool scarf' });
  await scarf.filter({ hasText: 'For Sam Rivera' }).filter({ hasText: '$40.00' }).waitFor();
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('contacts.people').then((/** @type {any[]} */ r) => r.length)), 1, 'Sam is one person');
  await scarf.getByRole('button', { name: 'Bought it' }).click();
  await scarf.locator('.fr-records__badge--ok', { hasText: 'Bought' }).waitFor();
  await page.locator('.fr-modtabs a', { hasText: 'Occasions' }).click();
  await bday.filter({ hasText: '1 gift bought' }).waitFor();
  await page.locator('.fr-modtabs a', { hasText: 'Ideas' }).click();
  await scarf.getByRole('button', { name: 'Gave it' }).click();
  await page.getByText('Wool scarf moved to Gifts, given today.').waitFor();
  await scarf.waitFor({ state: 'detached' });
  assert.deepEqual(await axeFinds(page, 'Gifts, Ideas'), []);
  await page.locator('.fr-modtabs a', { hasText: 'Gifts' }).click();
  await page.locator('.fr-records__card', { hasText: 'Wool scarf' }).filter({ hasText: 'To Sam Rivera' }).waitFor();
  // A gift received waits for a thank-you.
  await page.getByRole('button', { name: 'Add a gift' }).first().click();
  form = page.getByRole('dialog', { name: 'Add a gift' });
  await form.getByLabel(/^Given or received/).selectOption({ label: 'Received' });
  await form.getByLabel(/^What/).fill('Coffee mug');
  await form.getByLabel(/^Person/).fill('Sam Rivera');
  await form.getByRole('button', { name: 'Add a gift' }).click();
  const mug = page.locator('.fr-records__card', { hasText: 'Coffee mug' });
  await mug.filter({ hasText: 'From Sam Rivera' }).filter({ hasText: 'Say thank you' }).waitFor();
  await mug.getByRole('button', { name: 'Thank-you sent' }).click();
  await mug.filter({ hasNotText: 'Say thank you' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Gifts, Gifts'), []);

  // Notebook: a note about Sam, pinned, then archived and back.
  await page.goto(`${served.origin}/notebook`);
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.locator('.fr-empty').getByRole('button', { name: 'Write a note' }).click();
  form = page.getByRole('dialog', { name: 'Write a note' });
  await form.getByLabel(/^Note/).fill('Sizes\nScarf: one size. Shirt: M.');
  await form.getByLabel(/^About/).selectOption({ label: 'Sam Rivera (person)' });
  await form.getByRole('button', { name: 'Write a note' }).click();
  const note = page.locator('.fr-records__card', { hasText: 'Sizes' });
  await note.filter({ hasText: 'About Sam Rivera' }).filter({ hasText: 'Shirt: M.' }).waitFor();
  await page.getByRole('button', { name: 'Write a note' }).first().click();
  form = page.getByRole('dialog', { name: 'Write a note' });
  await form.getByLabel(/^Title/).fill('Wi-Fi');
  await form.getByLabel(/^Note/).fill('Router in the hall closet.');
  await form.getByRole('button', { name: 'Write a note' }).click();
  await page.locator('.fr-records__card').first().filter({ hasText: 'Wi-Fi' }).waitFor();
  await note.getByRole('button', { name: 'Pin' }).click();
  await page.locator('.fr-records__card').first().filter({ hasText: 'Sizes' }).locator('.fr-records__badge--going', { hasText: 'Pinned' }).waitFor();
  assert.deepEqual(await axeFinds(page, 'Notebook'), []);
  await note.getByRole('button', { name: 'Archive' }).click();
  await page.getByText('Sizes moved to Archive.').waitFor();
  await page.locator('.fr-modtabs a', { hasText: 'Archive' }).click();
  await note.getByRole('button', { name: 'Back to notes' }).click();
  await note.waitFor({ state: 'detached' });
  assert.deepEqual(errors, []);
});

test('Watches (December 11): words watched in Articles find a new title once and list it; paused, resumed, removed; a US place\'s warnings watched from Weather', { skip, timeout: 120_000 }, async () => {
  const { page, errors } = await open('/watches');
  await page.waitForSelector('.fr-empty:has-text("Nothing watched yet")');
  await page.locator('.fr-empty button', { hasText: 'Add a watch' }).click();
  await page.fill('#watch-words', 'ring nebula');
  await page.locator('.fr-wx__units label', { hasText: 'Articles' }).click();
  await page.getByRole('button', { name: 'Watch for these words' }).click();
  await page.waitForSelector('.fr-watches li:has-text("New titles with “ring nebula” in Articles")');
  // Something arrives with the words; the watch finds it once.
  const [w] = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('watches.list'));
  await page.evaluate((k) => /** @type {any} */ (window).seymour.library.change([{ o: 'set', t: 'Watches', k, v: { LastCheckedAt: 0 } }]), w.key);
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkWatches());
  await page.waitForSelector('.fr-watches__hits a:has-text("Seeing the Ring Nebula")');
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkWatches());
  assert.equal(await page.locator('.fr-watches__hits li').count(), 1, 'told once');
  // Pause and resume, then remove.
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.waitForSelector('.fr-watches .fr-chip:has-text("Paused")');
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.locator('.fr-watches .fr-chip:has-text("Paused")').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('button', { name: 'Remove “ring nebula”' }).click();
  await page.waitForSelector('.fr-empty:has-text("Nothing watched yet")');
  // From Weather: a US place's warnings.
  await page.evaluate(() => {
    const s = /** @type {any} */ (window).seymour;
    s.setPref('sections.on', ['weather']);
    s.library.change([{ o: 'put', t: 'SavedPlaces', k: 'fm', v: { Name: 'Fort Myers', Label: 'Fort Myers, Florida, US', Latitude: 26.64, Longitude: -81.87, Country: 'US', SortOrder: 1, CreatedAt: Date.now() } }]);
    history.pushState(null, '', '/weather/fm'); dispatchEvent(new PopStateEvent('popstate'));
  });
  await page.getByRole('button', { name: 'Tell me about new warnings here' }).click();
  await page.waitForSelector('button:has-text("Stop telling me about warnings here")');
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkWatches());
  await page.evaluate(() => { history.pushState(null, '', '/watches'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('.fr-watches li:has-text("Weather warnings for Fort Myers")');
  await page.waitForSelector('.fr-watches__hits a:has-text("Coastal Flood Advisory")');
  assert.deepEqual(errors, []);
});

test('Sections you use (the module manager): a section switched off from its menu is hidden and quiet everywhere, its screen says so and switches it back on; Settings, Sections switches one off and Undo brings it back; on a phone the bottom bar leaves it out', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  const off = () => page.evaluate(() => /** @type {any} */ (window).seymour.pref('sections.off'));
  const menu = page.locator('.fr-rowmenu[role="menu"]');
  // From Articles' menu: gone from the panel, with what else changes named on the Undo line.
  await page.waitForSelector('.fr-panel a[data-section="articles"]');
  await page.locator('.fr-panel a[data-section="articles"]').click({ button: 'right' });
  await menu.locator('[role="menuitem"]', { hasText: 'Switch off this section' }).click();
  await page.waitForSelector('[role="status"]:has-text("Articles is off. What’s in it is kept")');
  await page.locator('.fr-panel a[data-section="articles"]').waitFor({ state: 'detached' });
  assert.deepEqual(await off(), ['articles']);
  // Its screen says it's off, and Switch it on brings it back with what was in it.
  await page.evaluate(() => { history.pushState(null, '', '/articles'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('.fr-empty:has-text("Articles is switched off")');
  await page.locator('.fr-empty button', { hasText: 'Switch it on' }).click();
  await page.waitForSelector('.fr-art-table tbody tr');
  await page.waitForSelector('.fr-panel a[data-section="articles"]');
  assert.deepEqual(await off(), []);
  // Settings, Sections: Events off, then Undo.
  await page.evaluate(() => { history.pushState(null, '', '/settings/sections'); dispatchEvent(new PopStateEvent('popstate')); });
  const events = page.locator('.fr-sections-on label', { hasText: 'Calendar' }).locator('input');
  await events.waitFor();
  assert.equal(await events.isChecked(), true);
  await events.uncheck();
  await page.locator('.fr-panel a[data-section="events"]').waitFor({ state: 'detached' });
  assert.deepEqual(await off(), ['events']);
  await page.locator('[role="status"] button', { hasText: 'Undo' }).click();
  await page.waitForSelector('.fr-panel a[data-section="events"]');
  assert.equal(await events.isChecked(), true);
  // Tasks off: the phone's bottom bar leaves it out.
  await events.page().locator('.fr-sections-on label', { hasText: 'Tasks' }).locator('input').uncheck();
  await page.setViewportSize({ width: 400, height: 800 });
  await page.waitForSelector('.fr-tabbar');
  assert.deepEqual(await page.locator('.fr-tabbar a span:not(.fr-count)').allInnerTexts(), ['Today', 'Search', 'What changed', 'Modules', 'More']);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Podcasts\' settings (10.11, 12.5): played at 90 percent; a sleep timer as you press play, off by hand staying off; downloads waiting for Wi-Fi; new episodes into Up next and told about, unless a show says otherwise', { skip: notIn('firefox', 'audio doesn\'t play in headless Firefox'), timeout: 180_000 }, async (t) => {
  const { page, context, errors } = await open('/podcasts');
  // The browser says mobile data, as Chrome on Android does.
  await context.addInitScript(() => { Object.defineProperty(navigator, 'connection', { configurable: true, value: Object.assign(new EventTarget(), { type: 'cellular', saveData: false }) }); });
  await page.reload({ waitUntil: 'networkidle' });
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const setPref = (/** @type {string} */ k, /** @type {any} */ v) => page.evaluate(([key, value]) => /** @type {any} */ (window).seymour.setPref(key, value), [k, v]);
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'The Quiet Hour', address: served.origin + '/__pod.xml', format: 'RSS', now: NOW });
  const ep = (/** @type {string} */ id, /** @type {string} */ title) => store.storeFetched({ key: show.key, section: 'Podcasts' },
    { externalId: id, title, publishedAt: NOW, details: { AudioURL: `${served.origin}/__audio/30`, AudioType: 'audio/wav', DurationSeconds: 30 } }, NOW);
  const [one, two] = await Promise.all([ep('q1', 'Owls at dusk'), ep('q2', 'Comets')]);
  await lib('change', [...show.changes, one.change, two.change]);
  await page.locator(`button[aria-label="Play Owls at dusk"]`).click();
  await page.waitForSelector('.fr-pbar .fr-pbar__title:has-text("Owls at dusk")');
  const media = (/** @type {number | null} */ at) => page.evaluate((x) => { const a = /** @type {any} */ (window).seymour.media(); a.pause(); if (x != null) a.currentTime = x; }, at);
  const readAt = async (/** @type {string} */ k) => (await lib('query', 'player.item', { key: k }))?.readAt;
  // Played: at 92 percent it isn't, by default; Settings' 90 percent makes it so.
  await media(27.6);
  await page.waitForTimeout(600);
  assert.equal(await readAt(one.key), null, '95 percent by default');
  await setPref('podcasts.playedAt', 90);
  await media(27.7);
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }).then((/** @type {any} */ r) => r?.readAt), one.key);
  // A sleep timer as you press play.
  await setPref('playback.sleepDefault', 15);
  await media(5);
  await page.locator('.fr-pbar__text').click();
  await page.waitForSelector('h1#fr-title:has-text("Owls at dusk")');
  await page.locator('.fr-player__big').click();
  const sleepPick = page.locator('select:has(option:has-text("Sleep timer off"))');
  await page.waitForFunction(() => [...document.querySelectorAll('select option')].some((o) => /** @type {HTMLOptionElement} */ (o).selected && /Pausing in 1[45] minutes/.test(o.textContent ?? '')));
  // Off by hand: pausing and playing again straight away doesn't start another.
  await sleepPick.selectOption('');
  await media(null);
  await page.locator('.fr-player__big').click();
  await page.waitForTimeout(500);
  assert.equal(await sleepPick.inputValue(), '', 'stays off');
  await media(null);
  // Downloads on Wi-Fi only: a favorite episode waits on mobile data, and comes once on Wi-Fi.
  await setPref('playback.wifiDownloads', true);
  await lib('change', store.favorite(two.key, NOW));
  await page.waitForTimeout(6000);
  assert.ok(!((await lib('query', 'offline.summary')) ?? []).some((/** @type {any} */ r) => r.section === 'podcasts'), 'nothing downloaded on mobile data');
  await page.evaluate(() => { const c = /** @type {any} */ (navigator).connection; c.type = 'wifi'; c.dispatchEvent(new Event('change')); });
  await until(page, async () => ((await /** @type {any} */ (window).seymour.library.query('offline.summary')) ?? []).some((/** @type {any} */ r) => r.section === 'podcasts' && r.n === 1), null, { timeout: 40_000 });
  // New episodes into Up next: not a show's first episodes, then each new one at the end.
  site.showMore = 0;
  t.after(() => { site.showMore = 0; });
  const night = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Night Sky Radio', address: `${served.origin}/__show.xml`, format: 'RSS', now: NOW });
  await lib('change', night.changes);
  await setPref('podcasts.autoQueue', true);
  const known = (/** @type {string} */ id) => until(page, ([k, x]) => /** @type {any} */ (window).seymour.library.query('checker.known', { key: k }).then((/** @type {any[]} */ r) => r.some((y) => y.id === x)), [night.key, id]);
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
  await known('nsr-3');
  const queued = async () => (/** @type {any[]} */ (await lib('query', 'upnext.list'))).map((r) => r.title);
  assert.deepEqual(await queued(), [], 'its first episodes stay out');
  site.showMore = 1;
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
  await until(page, () => /** @type {any} */ (window).seymour.library.query('upnext.list').then((/** @type {any[]} */ r) => r.some((x) => x.title === 'Night sky new 1')));
  // Its page: on, from Settings; turned off there, the next one stays out.
  await page.evaluate((k) => { history.pushState(null, '', `/podcasts/source/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, night.key);
  const queueSwitch = page.locator('.fr-setrow:has-text("New episodes into Up next") input[role="switch"]');
  await queueSwitch.waitFor();
  assert.equal(await queueSwitch.isChecked(), true);
  await queueSwitch.uncheck();
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('source.page', { key: k }).then((/** @type {any} */ r) => JSON.parse(r?.rules ?? '{}').queue === false), night.key);
  site.showMore = 2;
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
  await known('nsr-new-2');
  await page.waitForTimeout(500);
  assert.deepEqual(await queued(), ['Night sky new 1']);
  // Told about new episodes: every show, from Settings, unless its page says otherwise.
  const notifySwitch = page.locator('.fr-setrow:has-text("Notify me of new episodes") input[role="switch"]');
  assert.equal(await notifySwitch.isChecked(), false);
  await setPref('podcasts.notify', true);
  await page.waitForFunction(() => /** @type {HTMLInputElement | null} */ ([...document.querySelectorAll('.fr-setrow')].find((r) => r.textContent?.includes('Notify me of new episodes'))?.querySelector('input[role="switch"]'))?.checked === true);
  await page.evaluate(() => { history.pushState(null, '', '/settings/notifications'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('.fr-notify-list a:has-text("Night Sky Radio")');
  assert.deepEqual(await entries(page, '.fr-notify-list .fr-rows__title'), ['Night Sky Radio', 'The Quiet Hour']);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Podcasts and the player: play from a row, the bar on every screen, where you are kept, played at 95%, and Up next playing on', { skip: notIn('firefox', 'audio doesn\'t play in headless Firefox'), timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/podcasts');
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'The Quiet Hour', address: served.origin + '/__pod.xml', format: 'RSS', now: NOW });
  const ep = (/** @type {string} */ id, /** @type {string} */ title, /** @type {number} */ secs, /** @type {number} */ ago) => store.storeFetched({ key: show.key, section: 'Podcasts' },
    { externalId: id, title, publishedAt: NOW - ago, summary: `<p>Notes for ${title}.</p>`, details: { AudioURL: `${served.origin}/__audio/${secs}`, AudioType: 'audio/wav', DurationSeconds: secs } }, NOW);
  const eps = await Promise.all([ep('p1', 'Episode one', 20, 60_000), ep('p2', 'Episode two', 3, 120_000), ep('p3', 'Episode three', 30, 180_000)]);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...show.changes, ...eps.map((e) => e.change)]);
  await page.waitForSelector('.fr-ep-table tbody tr');
  assert.deepEqual(await entries(page, '.fr-ep-table tbody th a'), ['Episode one', 'Episode two', 'Episode three']);
  const item = (/** @type {string} */ k) => page.evaluate((key) => /** @type {any} */ (window).seymour.library.query('player.item', { key }), k);
  // Episode two goes in Up next; Episode one plays from its row.
  await page.locator('button[aria-label="Add Episode two to Up next"]').click();
  await page.waitForSelector('button[aria-label="Take Episode two off Up next"]');
  await page.locator('button[aria-label="Play Episode one"]').click();
  await page.waitForSelector('.fr-pbar .fr-pbar__title:has-text("Episode one")');
  await page.waitForFunction(() => /\b0:0[2-9]\b/.test(document.querySelector('.fr-pbar__meta')?.textContent ?? ''));
  // The bar stays on another screen; where you are is kept.
  await page.locator('.fr-panel a', { hasText: 'Settings' }).click();
  await page.waitForSelector('.fr-pbar .fr-pbar__title:has-text("Episode one")');
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }).then((r) => r.progress >= 1), eps[0].key, { timeout: 20_000 });
  // The full player: seek near the end; at 95% it's played, and at the end Up next plays on.
  await page.locator('.fr-pbar__text').click();
  await page.waitForSelector('h1#fr-title:has-text("Episode one")');
  await page.waitForSelector('.fr-upnext .fr-rows__title');
  assert.deepEqual(await entries(page, '.fr-upnext .fr-rows__title'), ['Episode two']);
  await page.locator('.fr-player__scrub input').fill('19');
  await page.waitForFunction(() => document.querySelector('h1#fr-title')?.textContent === 'Episode two', null, { timeout: 20_000 });
  assert.ok((await item(eps[0].key)).readAt, 'played at 95%');
  assert.equal((await item(eps[1].key)).queued, 0, 'playing it took it off Up next');
  await page.waitForSelector('.fr-upnext:has-text("Up next is empty"), .fr-empty:has-text("Up next is empty")');
  // Pause from the bar.
  await page.locator('.fr-pbar button[aria-label="Pause"], .fr-pbar button[aria-label="Play"]').first().waitFor();
  // The episode's page: its notes, and Resume where you were.
  await page.goto(served.origin + `/podcasts/item/${encodeURIComponent(eps[2].key)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-episode__notes :text("Notes for Episode three.")');
  await page.evaluate((k) => /** @type {any} */ (window).seymour.library.change([{ o: 'set', t: 'Posts', k, v: { Progress: 12, ProgressAt: Date.now() } }]), eps[2].key);
  await page.waitForSelector('button:has-text("Resume at 0:12")');
  await page.locator('button', { hasText: 'Resume at 0:12' }).click();
  await page.waitForFunction(() => { const m = document.querySelector('.fr-pbar__meta')?.textContent ?? ''; const s = Number(m.match(/(\d+):(\d\d) \//)?.[2]); return s >= 9 && s <= 14; });
  assert.deepEqual(errors, []);
  await context.close();
});

test('Keys in the players and the reader: space or k, j and l, ← and →, < and >, t to the transcript; the reader\'s v, t and f; each listed in the ? sheet', { skip: notIn('firefox', 'audio doesn’t play in headless Firefox'), timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/podcasts');
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'The Quiet Hour', address: served.origin + '/__pod.xml', format: 'RSS', now: NOW });
  const one = await store.storeFetched({ key: show.key, section: 'Podcasts' }, { externalId: 'k1', title: 'Owls and questions', publishedAt: NOW - 60_000,
    details: { AudioURL: `${served.origin}/__audio/30`, DurationSeconds: 30, TranscriptURL: `${served.origin}/__transcript.vtt` } }, NOW);
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, ...show.changes, one.change]);
  await page.locator('button[aria-label="Play Owls and questions"]').click();
  await page.locator('.fr-pbar__text').click();
  await page.waitForSelector('.fr-transcript__list li');
  const media = () => page.evaluate(() => { const a = /** @type {HTMLAudioElement} */ (/** @type {any} */ (window).seymour.media()); return { at: a.currentTime, paused: a.paused, rate: a.playbackRate }; });
  await page.locator('h1#fr-title').click();
  // k pauses; space plays again; k pauses for the rest.
  await page.keyboard.press('k');
  await page.waitForFunction(() => /** @type {HTMLAudioElement} */ (/** @type {any} */ (window).seymour.media()).paused);
  await page.keyboard.press(' ');
  await page.waitForFunction(() => !(/** @type {HTMLAudioElement} */ (/** @type {any} */ (window).seymour.media()).paused));
  await page.keyboard.press('k');
  await page.waitForFunction(() => /** @type {HTMLAudioElement} */ (/** @type {any} */ (window).seymour.media()).paused);
  await page.evaluate(() => { /** @type {HTMLAudioElement} */ (/** @type {any} */ (window).seymour.media()).currentTime = 10; });
  await page.keyboard.press('ArrowRight');
  assert.equal(Math.round((await media()).at), 15, '→ is 5 seconds on');
  await page.keyboard.press('j');
  assert.equal(Math.round((await media()).at), 0, 'j goes back by the skip interval (15)');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  assert.equal(Math.round((await media()).at), 0);
  await page.keyboard.press('>');
  await page.waitForFunction(() => /** @type {HTMLAudioElement} */ (/** @type {any} */ (window).seymour.media()).playbackRate === 1.2);
  await page.keyboard.press('<');
  await page.keyboard.press('<');
  await page.waitForFunction(() => /** @type {HTMLAudioElement} */ (/** @type {any} */ (window).seymour.media()).playbackRate === 0.8);
  await page.keyboard.press('t');
  await page.waitForFunction(() => document.activeElement?.closest('.fr-transcript') != null);
  // Typing in the transcript's find box isn't a key for the player.
  await page.keyboard.type('owl k');
  assert.equal((await media()).paused, true);
  await page.locator('h1#fr-title').click();
  await page.keyboard.press('?');
  const sheet = page.locator('dialog[open]');
  await sheet.locator('text=Play or pause').waitFor();
  assert.match(await sheet.innerText(), /Slower or faster/);
  await page.keyboard.press('Escape');
  // Transcripts first (12.14): before the episode's bookmarks, when Settings, Accessibility says so.
  const mark = store.addMoment({ kind: 'Bookmark', itemKey: one.key, atSeconds: 5, note: 'The owl', now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), mark.changes);
  await page.waitForSelector('#fr-bookmarks-title');
  const transcriptFirst = () => page.evaluate(() => {
    const bm = document.getElementById('fr-bookmarks-title');
    return Boolean(bm && ((document.querySelector('.fr-transcript')?.compareDocumentPosition(bm) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING));
  });
  assert.equal(await transcriptFirst(), false, 'after the bookmarks, as usual');
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('access.transcriptFirst', true));
  for (let i = 0; i < 25 && !(await transcriptFirst()); i += 1) await page.waitForTimeout(100);
  assert.equal(await transcriptFirst(), true, 'first, when asked');
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('access.transcriptFirst', false));
  // The reader: v opens and closes Aa; t makes a task; f switches to the feed's version and back.
  await page.evaluate((k) => /** @type {any} */ (window).seymour.library.change([{ o: 'set', t: 'Posts', k, v: { 'PostBodies.FullContent': '<p>The whole article, fetched from the site, with more words.</p>' } }]), seed.keys.a1);
  await page.goto(served.origin + `/articles/item/${encodeURIComponent(seed.keys.a1)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-reader__text');
  await page.locator('h1#fr-title').click();
  await page.keyboard.press('v');
  await page.waitForSelector('#fr-aa');
  await page.keyboard.press('v');
  await page.waitForSelector('#fr-aa', { state: 'detached' });
  await page.keyboard.press('t');
  await page.waitForSelector('.fr-toast:has-text("Added the task")');
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('tasks.fromItem', { key: k }).then((/** @type {any[]} */ r) => r.length === 1), seed.keys.a1);
  const whole = (/** @type {boolean} */ shown) => page.waitForFunction((w) => (document.querySelector('.fr-reader__text')?.textContent ?? '').includes('fetched from the site') === w, shown);
  await whole(true);
  await page.keyboard.press('f');
  await whole(false);
  await page.keyboard.press('f');
  await whole(true);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Clip a moment in the full player: from 30 seconds back to where you are, changeable, as a link to that stretch of the audio; a backward clip is refused', { skip: notIn('firefox', 'audio doesn’t play in headless Firefox'), timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/podcasts');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'The Quiet Hour', address: served.origin + '/__pod.xml', format: 'RSS', now: NOW });
  const one = await store.storeFetched({ key: show.key, section: 'Podcasts' }, { externalId: 'clip1', title: 'Owls and questions', publishedAt: NOW - 60_000,
    details: { AudioURL: `${served.origin}/__audio/30`, DurationSeconds: 30 } }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...show.changes, one.change]);
  await page.locator('button[aria-label="Play Owls and questions"]').click();
  await page.locator('.fr-pbar__text').click();
  await page.waitForSelector('.fr-player__controls');
  await page.evaluate(() => { const a = /** @type {HTMLAudioElement} */ (/** @type {any} */ (window).seymour.media()); a.pause(); a.currentTime = 20; });
  await page.waitForFunction(() => document.querySelector('.fr-player__times span')?.textContent === '0:20');
  await page.locator('button', { hasText: 'Clip' }).click();
  const clip = page.locator('.fr-clip');
  assert.equal(await clip.locator('input').nth(0).inputValue(), '0:00');
  assert.equal(await clip.locator('input').nth(1).inputValue(), '0:20');
  await clip.locator('input').nth(0).fill('0:05');
  await clip.locator('button', { hasText: /Copy the link|Share…/ }).click();
  if (await page.evaluate(() => typeof navigator.share !== 'function')) {
    await page.waitForSelector('.fr-toast:has-text("Copied the clip’s link")');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.equal(copied, `“Owls and questions” from The Quiet Hour, 0:05 to 0:20: ${new URL('/__audio/30', page.url()).href}#t=5,20`);
  }
  // Backward: refused.
  await clip.locator('input').nth(0).fill('0:25');
  await clip.locator('[role="alert"]').waitFor();
  assert.equal(await clip.locator('button', { hasText: 'Play the clip' }).isDisabled(), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test('The full player: chapters to jump between, a transcript that follows along and is kept for search, bookmarks, the sleep timer, and a show that skips its intro', { skip: notIn('firefox', 'audio doesn’t play in headless Firefox'), timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/podcasts');
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'The Quiet Hour', address: served.origin + '/__pod.xml', format: 'RSS', now: NOW });
  const one = await store.storeFetched({ key: show.key, section: 'Podcasts' }, { externalId: 'c1', title: 'Owls and questions', publishedAt: NOW - 60_000,
    details: { AudioURL: `${served.origin}/__audio/30`, DurationSeconds: 30, ChaptersURL: `${served.origin}/__chapters.json`, TranscriptURL: `${served.origin}/__transcript.vtt` } }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...show.changes, one.change]);
  await page.locator('button[aria-label="Play Owls and questions"]').click();
  await page.locator('.fr-pbar__text').click();
  await page.waitForSelector('.fr-chapter:has-text("Your questions")');
  assert.deepEqual(await entries(page, '.fr-chapter__title'), ['Welcome', 'Owls at dusk', 'Your questions']);
  assert.equal(await page.locator('.fr-player__marks i').count(), 2, 'marks on the scrubber');
  // A chapter jumps; the transcript follows.
  await page.locator('.fr-chapter', { hasText: 'Owls at dusk' }).click();
  await page.waitForSelector('.fr-chapter.is-now:has-text("Owls at dusk")');
  await page.waitForSelector('.fr-transcript__list li.is-now:has-text("The barn owl hunts at dusk.")');
  // The lock screen, headphones and the car show the chapter over the episode.
  await page.waitForFunction(() => navigator.mediaSession?.metadata?.title === 'Owls at dusk');
  assert.equal(await page.evaluate(() => navigator.mediaSession.metadata?.artist), 'Owls and questions');
  // Find a line, then tap it to go there.
  await page.fill('input[aria-label="Find in the transcript"]', 'nesting');
  assert.deepEqual(await entries(page, '.fr-transcript__list li'), ['0:21 Ana: Now, your questions about nesting.']);
  await page.locator('.fr-cue', { hasText: 'nesting' }).click();
  await page.waitForSelector('.fr-chapter.is-now:has-text("Your questions")');
  // The transcript is kept with the episode, so Podcasts' search finds a word in it.
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }).then((r) => r.transcript?.includes('barn owl')), one.key);
  // A bookmark with a note.
  await page.locator('button', { hasText: 'Bookmark this moment' }).click();
  await page.waitForSelector('.fr-toast:has-text("Bookmarked at 0:2")');
  await page.locator('.fr-bookmark__note').fill('Ask about owl boxes');
  await page.locator('h1#fr-title').click();
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('player.bookmarks', { key: k }).then((r) => r[0]?.note === 'Ask about owl boxes'), one.key);
  // The sleep timer at the end of the episode: it fades out over the last 30 seconds (this
  // one is 30 seconds long), and turned off mid-fade it's back to full volume; then it stops
  // there, nothing plays on, and the next play is at full volume.
  const volume = () => page.evaluate(() => /** @type {any} */ (window).seymour.media()?.volume ?? null);
  const sleepPick = page.locator('select:has(option:has-text("Sleep timer off"))');
  await sleepPick.selectOption('end');
  await page.waitForFunction(() => (/** @type {any} */ (window).seymour.media()?.volume ?? 1) < 0.95, null, { timeout: 10_000 });
  await sleepPick.selectOption('');
  assert.equal(await volume(), 1, 'off mid-fade: full volume again');
  await sleepPick.selectOption('end');
  await page.waitForFunction(() => (/** @type {any} */ (window).seymour.media()?.volume ?? 1) < 0.95, null, { timeout: 10_000 });
  await page.waitForFunction(() => document.querySelector('.fr-player__big')?.getAttribute('aria-label') === 'Play', null, { timeout: 30_000 });
  assert.equal(await volume(), 1, 'stopped: back to full volume');
  // Search finds the transcript's word.
  await page.goto(served.origin + '/podcasts', { waitUntil: 'networkidle' });
  await page.locator('button', { hasText: 'Unplayed' }).click();
  await page.fill('input[aria-label="Search episodes"]', 'barn');
  await page.waitForSelector('.fr-ep-table tbody tr:has-text("Owls and questions")');
  // The show skips its first 8 seconds: a fresh episode starts there.
  await page.goto(served.origin + `/podcasts/source/${encodeURIComponent(show.key)}`, { waitUntil: 'networkidle' });
  await page.locator('label:has-text("Skip its intro") select').selectOption('10');
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('source.page', { key: k }).then((r) => JSON.parse(r.options).skipIntro === 10), show.key);
  const two = await store.storeFetched({ key: show.key, section: 'Podcasts' }, { externalId: 'c2', title: 'Second hour', publishedAt: NOW, details: { AudioURL: `${served.origin}/__audio/30`, DurationSeconds: 30 } }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [two.change]);
  await page.goto(served.origin + `/podcasts/item/${encodeURIComponent(two.key)}`, { waitUntil: 'networkidle' });
  await page.locator('.fr-episode button', { hasText: 'Play' }).first().click();
  await page.waitForFunction(() => { const m = (document.querySelector('.fr-pbar__meta')?.textContent ?? '').match(/0:(\d\d) \//); return m && Number(m[1]) >= 10; });
  assert.deepEqual(errors, []);
  await context.close();
});

test('Add for Podcasts: a show found by name with its past episodes played, and one episode from its page, queued, its show not offered again', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/podcasts');
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a show' }).click();
  await page.fill('input[aria-label="Show name or link"]', 'nothing like it');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-error:has-text("No shows by that name")');
  await page.fill('input[aria-label="Show name or link"]', 'night sky');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-rows__title:has-text("Night Sky Radio")');
  assert.equal(await page.locator('dialog[open] .fr-rows__meta').innerText(), 'Ana Ruiz · 3 episodes');
  await page.locator('dialog[open] select').selectOption('played');
  await page.locator('dialog[open] .fr-rows button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] :text("3 episodes came in, marked played.")');
  await page.locator('dialog[open] button', { hasText: 'Done' }).click();
  await page.waitForSelector('.fr-empty:has-text("All caught up")');
  // One episode from its page: queued; its show is already followed, so not offered.
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Add one episode' }).click();
  await page.fill('input[aria-label="The episode’s address"]', served.origin + '/__episode');
  await page.locator('dialog[open] button', { hasText: 'Fetch' }).click();
  await page.waitForSelector('dialog[open] label:has-text("Title") input');
  assert.equal(await page.inputValue('dialog[open] label:has-text("Title") input'), 'Comets, up close');
  assert.equal(await page.isChecked('dialog[open] label:has-text("Add it to Up next") input'), true);
  assert.equal(await page.locator('dialog[open] label:has-text("Also follow")').count(), 0);
  await page.locator('dialog[open] button', { hasText: 'Add the episode' }).click();
  await page.waitForSelector('dialog[open] :text("Added “Comets, up close” to Podcasts.")');
  await page.locator('dialog[open] button', { hasText: 'Open it' }).click();
  await page.waitForSelector('.fr-episode__notes :text("Where comets come from.")');
  assert.equal(await page.locator('.fr-episode button[aria-pressed="true"]', { hasText: 'In Up next' }).count(), 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test('An episode\'s page on a 390px phone: Play, Up next, Favorite and More fit one row, queued or not; Up next is still named Add to Up next; a computer shows the full label', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/podcasts', { width: 390, height: 844 });
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'The Quiet Hour', address: served.origin + '/__pod.xml', format: 'RSS', now: NOW });
  // A long one with Resume showing, the widest the first button gets.
  const ep = await store.storeFetched({ key: show.key, section: 'Podcasts' }, { externalId: 'row1', title: 'The row on a phone', publishedAt: NOW - 60_000,
    details: { AudioURL: `${served.origin}/__audio/30`, DurationSeconds: 7_200 } }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...show.changes, ep.change]);
  await page.goto(served.origin + `/podcasts/item/${encodeURIComponent(ep.key)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-episode .fr-headmore summary');
  /** Each control's top in the row, and whether the page scrolls sideways. */
  const row = () => page.evaluate(() => ({
    tops: [...document.querySelectorAll('.fr-episode .fr-toolbar > button, .fr-episode .fr-toolbar > .fr-headmore')].map((b) => Math.round(b.getBoundingClientRect().top)),
    wide: document.documentElement.scrollWidth,
  }));
  const queue = page.locator('.fr-episode .fr-toolbar > button[aria-pressed]').first();
  assert.equal(await queue.innerText(), 'Up next');
  assert.equal(await queue.getAttribute('aria-label'), 'Add to Up next', 'its name still says what it does');
  await page.getByRole('button', { name: 'Add to Up next', exact: true }).waitFor();
  let r = await row();
  assert.equal(r.tops.length, 4, 'Play, Up next, Favorite and More');
  assert.equal(new Set(r.tops).size, 1, `one row: ${r.tops.join(', ')}`);
  assert.equal(r.wide, 390, 'nothing scrolls sideways');
  await page.getByRole('button', { name: 'Favorite', exact: true }).waitFor();
  // Queued, it reads In Up next, and still fits.
  await queue.click();
  await page.waitForSelector('.fr-episode button[aria-pressed="true"]:has-text("In Up next")');
  r = await row();
  assert.equal(new Set(r.tops).size, 1, `one row when queued: ${r.tops.join(', ')}`);
  // A computer keeps the full label, with no separate name.
  await queue.click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForSelector('.fr-episode .fr-toolbar > button[aria-pressed="false"]:text-is("Add to Up next")');
  assert.equal(await page.locator('.fr-episode .fr-toolbar > button[aria-pressed="false"]:text-is("Add to Up next")').getAttribute('aria-label'), null);
  assert.equal(await page.locator('.fr-episode .fr-toolbar > button[aria-pressed="false"]:has-text("Favorite")').isVisible(), true, 'Favorite keeps its word on a computer');
  assert.deepEqual(errors, []);
  await context.close();
});

// YouTube's embed, played by a stand-in that talks the same messages: it says where it is,
// fast, from where it was asked to start, and that it ended.
const FAKE_EMBED = `<!doctype html><html><body style="background:#000;color:#fff">Video<script>
  const start = Number(new URLSearchParams(location.search).get('start') || 0);
  let time = start, duration = 100, state = 1, timer = 0;
  addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.event === 'command') window.commands = (window.commands || []).concat(m.func);
    if (m.event === 'command' && m.func === 'seekTo') { time = m.args[0]; window.seekedTo = (window.seekedTo || []).concat(time); return; }
    if (m.event !== 'listening' || timer) return;
    window.parent.postMessage(JSON.stringify({ event: 'infoDelivery', info: { currentTime: time, duration, playerState: state } }), '*');
    timer = setInterval(() => {
      time = Math.min(duration, time + 4);
      if (time >= duration) { state = 0; clearInterval(timer); }
      window.parent.postMessage(JSON.stringify({ event: 'infoDelivery', info: { currentTime: time, duration, playerState: state } }), '*');
    }, 150);
  });
</script></body></html>`;

// The same, at a steadier pace (a second of video every 250 ms), so saves happen mid-video.
const SLOW_EMBED = FAKE_EMBED.replace('time + 4', 'time + 1').replace('}, 150);', '}, 250);');

test('Videos: a channel followed with its lengths and a Short left out, a video played in its embed with where you are kept, watched at 90%, and Up next going on', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/videos');
  /** @type {string[]} */ const embeds = [];
  await page.route('https://www.youtube-nocookie.com/**', (/** @type {any} */ route) => { embeds.push(route.request().url()); route.fulfill({ status: 200, contentType: 'text/html', body: FAKE_EMBED }); });
  await page.route('https://i.ytimg.com/**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64') }));
  // Follow the channel from Videos' Add.
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a channel or playlist' }).click();
  await page.fill('dialog[open] input.fr-input', served.origin + '/__channel.xml');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-rows__title:has-text("Backyard Astronomy")');
  assert.equal(await page.locator('dialog[open] select').inputValue(), 'videos');
  await page.locator('dialog[open] button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] :text("Following Backyard Astronomy in Videos.")');
  await page.locator('dialog[open] button', { hasText: 'Done' }).click();
  // Two videos, with their lengths; the Short is left out until asked for.
  await page.waitForSelector('.fr-vcard');
  assert.deepEqual(await entries(page, '.fr-vcard__title a'), ['Finding Andromeda', 'Cleaning a mirror']);
  assert.deepEqual(await entries(page, '.fr-vthumb__len'), ['1:40', '10:00']);
  assert.match(await page.locator('.fr-head__sub').innerText(), /1 Short hidden/);
  await page.locator('button', { hasText: 'Shorts' }).click();
  await page.waitForSelector('.fr-vcard:has-text("Quick tip") .fr-badge:has-text("Short")');
  await page.locator('button', { hasText: 'Shorts' }).click();
  // Cleaning a mirror goes in Up next; Finding Andromeda plays, from where it was.
  await page.locator('button[aria-label="Add Cleaning a mirror to Up next"]').click();
  await page.waitForSelector('button[aria-label="Take Cleaning a mirror off Up next"]');
  const rows = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('videos.list', { unwatched: false, shorts: true }));
  const andromeda = rows.find((/** @type {any} */ r) => r.title === 'Finding Andromeda').key;
  await page.evaluate((k) => /** @type {any} */ (window).seymour.library.change([{ o: 'set', t: 'Posts', k, v: { Progress: 20, ProgressAt: Date.now() } }]), andromeda);
  await page.locator('.fr-vcard__title a', { hasText: 'Finding Andromeda' }).click();
  await page.waitForSelector('.fr-video iframe');
  assert.match(embeds[0], /\/embed\/vid00000001\?.*start=17/, 'it starts a little before where you were');
  const item = (/** @type {string} */ k) => page.evaluate((key) => /** @type {any} */ (window).seymour.library.query('player.item', { key }), k);
  // At the end, watched, and Up next's video plays on, off Up next.
  await page.waitForFunction(() => document.getElementById('fr-title')?.textContent === 'Cleaning a mirror', null, { timeout: 20_000 });
  const done = await item(andromeda);
  assert.ok(done.readAt, 'watched');
  assert.ok(done.progress >= 90, 'where it was is kept');
  assert.equal((await item(rows.find((/** @type {any} */ r) => r.title === 'Cleaning a mirror').key)).queued, 0);
  assert.match(embeds.at(-1) ?? '', /\/embed\/vid00000002\?/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Videos\' settings (11.12, 11.3.3): Shorts shown; frames as you point, not with the data saver on mobile data; the speed and captions asked of the embed; the next video by Settings; streams and premieres told about', { skip: skip || ENGINE !== 'chromium', timeout: 150_000 }, async () => {
  const { page, context, errors } = await open('/videos');
  await context.addInitScript(() => { Object.defineProperty(navigator, 'connection', { configurable: true, value: Object.assign(new EventTarget(), { type: 'wifi', saveData: false }) }); });
  await page.reload({ waitUntil: 'networkidle' });
  /** @type {string[]} */ const embeds = [];
  /** @type {string[]} */ const pictures = [];
  await page.route('https://www.youtube-nocookie.com/**', (/** @type {any} */ route) => { embeds.push(route.request().url()); route.fulfill({ status: 200, contentType: 'text/html', body: FAKE_EMBED }); });
  await page.route('https://i.ytimg.com/**', (/** @type {any} */ route) => { pictures.push(route.request().url()); route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64') }); });
  const setPref = (/** @type {string} */ k, /** @type {any} */ v) => page.evaluate(([key, value]) => /** @type {any} */ (window).seymour.setPref(key, value), [k, v]);
  const channel = await store.followSource({ section: 'Videos', kind: 'Channel', name: 'Backyard Astronomy', address: served.origin + '/__channel.xml', format: 'Atom', platform: 'YouTube', now: NOW });
  const video = (/** @type {string} */ id, /** @type {string} */ title, /** @type {string} */ kind, /** @type {number} */ ago) => store.storeFetched({ key: channel.key, section: 'Videos' },
    { externalId: `yt:video:${id}`, title, kind, url: `https://www.youtube.com/watch?v=${id}`, publishedAt: NOW - ago, details: { Platform: 'YouTube', VideoID: id, DurationSeconds: 100 } }, NOW);
  const [a, b, short, live] = await Promise.all([video('vid00000001', 'Finding Andromeda', 'Video', 60_000), video('vid00000002', 'Cleaning a mirror', 'Video', 120_000),
    video('vid00000003', 'Quick tip', 'Short', 180_000), video('vid00000004', 'Live from the dome', 'Live', 240_000)]);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...channel.changes, a.change, b.change, short.change, live.change]);
  await page.waitForSelector('.fr-vcard');
  // Shorts: hidden by default, shown when Settings says so.
  assert.ok(!(await entries(page, '.fr-vcard__title a')).includes('Quick tip'));
  await setPref('videos.shorts', 'show');
  await page.waitForSelector('.fr-vcard__title a:has-text("Quick tip")');
  assert.equal(await page.locator('.fr-toolbar button', { hasText: 'Shorts' }).getAttribute('aria-pressed'), 'true');
  // Frames as you point: three moments in turn; none on mobile data with the data saver.
  const thumb = page.locator('.fr-vcard', { hasText: 'Finding Andromeda' }).locator('.fr-vthumb');
  await thumb.hover();
  await page.waitForFunction(() => /\/vid00000001\/mq[123]\.jpg$/.test(document.querySelector('.fr-vthumb.is-previewing img')?.getAttribute('src') ?? ''));
  await page.mouse.move(0, 0);
  await page.waitForFunction(() => !document.querySelector('.fr-vthumb.is-previewing'));
  await page.evaluate(() => { /** @type {any} */ (navigator).connection.type = 'cellular'; });
  await thumb.hover();
  await page.waitForTimeout(1000);
  assert.equal(await page.locator('.fr-vthumb.is-previewing').count(), 0, 'the data saver, on mobile data');
  await page.mouse.move(0, 0);
  // The player: its speed and captions asked of the embed; at the end, the next in Up next only as Settings says.
  await setPref('videos.speed', 1.5);
  await setPref('videos.captions', true);
  await setPref('videos.captionsLang', 'fr');
  await setPref('videos.autoplay', 'on');
  await page.locator('button[aria-label="Add Cleaning a mirror to Up next"]').click();
  await page.waitForSelector('button[aria-label="Take Cleaning a mirror off Up next"]');
  await page.locator('.fr-vcard__title a', { hasText: 'Finding Andromeda' }).click();
  await page.waitForSelector('.fr-video iframe');
  assert.match(embeds.at(-1) ?? '', /\/embed\/vid00000001\?.*&cc_load_policy=1&cc_lang_pref=fr&hl=fr/);
  const commands = () => page.frames().find((/** @type {any} */ f) => f.url().includes('youtube-nocookie'))?.evaluate(() => /** @type {any} */ (window).commands ?? []);
  for (let i = 0; i < 40 && !(await commands())?.includes('setPlaybackRate'); i += 1) await page.waitForTimeout(150);
  assert.ok((await commands())?.includes('setPlaybackRate'), 'its speed asked for');
  // On mobile data with the data saver, the end doesn't play on, though Settings says Always.
  const item = (/** @type {string} */ k) => page.evaluate((key) => /** @type {any} */ (window).seymour.library.query('player.item', { key }), k);
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }).then((/** @type {any} */ r) => r?.readAt), a.key, { timeout: 20_000 });
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('#fr-title').innerText(), 'Finding Andromeda');
  assert.equal((await item(b.key)).queued, 1, 'still in Up next');
  // On Wi-Fi it plays on.
  await page.evaluate(() => { /** @type {any} */ (navigator).connection.type = 'wifi'; });
  await page.evaluate((k) => { history.pushState(null, '', `/videos/item/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, short.key);
  await page.waitForFunction(() => document.getElementById('fr-title')?.textContent?.endsWith('Quick tip'));
  await page.waitForFunction(() => document.getElementById('fr-title')?.textContent === 'Cleaning a mirror', null, { timeout: 20_000 });
  // Told about streams and premieres from every channel, not each new video.
  const told = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('notify.new', { since: 0, videos: true }));
  assert.deepEqual(told.map((/** @type {any} */ r) => r.title), ['Live from the dome']);
  assert.deepEqual(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('notify.new', { since: 0, videos: false })), []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('YouTube’s details are fetched again within 30 days: a length brought up to date, a video YouTube no longer has keeps only its title, once a day', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/videos');
  await page.route('https://i.ytimg.com/**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64') }));
  const channel = await store.followSource({ section: 'Videos', kind: 'Channel', name: 'Backyard Astronomy', address: served.origin + '/__channel.xml', format: 'Atom', platform: 'YouTube', now: NOW });
  const video = (/** @type {string} */ id, /** @type {number} */ seconds) => store.storeFetched({ key: channel.key, section: 'Videos' },
    { externalId: `yt:video:${id}`, title: `Video ${id}`, url: `https://www.youtube.com/watch?v=${id}`, summary: '<p>Words</p>', imageUrl: 'https://i.ytimg.com/x.jpg', publishedAt: NOW - 40 * DAY, details: { Platform: 'YouTube', VideoID: id, DurationSeconds: seconds } }, NOW - 40 * DAY);
  const kept = await video('vid00000001', 99);
  const gone = await video('vidgone0001', 50);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...channel.changes, kept.change, gone.change]);
  // As on a device that hasn't refreshed yet (the first check, at start, found nothing).
  await page.evaluate(() => localStorage.removeItem('seymour-refreshed-day'));
  // A check still going from the start says 0 at once; asked again until one runs.
  await until(page, async () => { if (!localStorage.getItem('seymour-refreshed-day')) await /** @type {any} */ (window).seymour.checkDue(); return localStorage.getItem('seymour-refreshed-day'); });
  const all = Array.from({ length: 30 }, (_, i) => i);
  const rows = async () => Object.fromEntries((/** @type {any[]} */ (await page.evaluate((groups) => /** @type {any} */ (window).seymour.library.query('checker.refreshDue', { groups }), all))).map((r) => [r.id, r]));
  const after = await rows();
  assert.equal(after.vid00000001.duration, 100, 'its length, as YouTube has it now');
  assert.equal(after.vid00000001.summary, '<p>Words</p>', 'what the answer left out is left as it was');
  assert.deepEqual({ ...after.vidgone0001, key: undefined }, { key: undefined, id: 'vidgone0001', title: 'Video vidgone0001', summary: null, image: null, duration: null });
  // The same day again asks nothing.
  const asked = [];
  page.on('request', (/** @type {any} */ r) => { if (r.url().includes('full=1')) asked.push(r.url()); });
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue());
  assert.deepEqual(asked, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('A series in a channel: a video naming its part lists the parts in order, and Watch in order puts the rest in Up next one after another', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/videos');
  await page.route('https://www.youtube-nocookie.com/**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'text/html', body: FAKE_EMBED }));
  await page.route('https://i.ytimg.com/**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64') }));
  const ch = await store.followSource({ section: 'Videos', kind: 'Channel', name: 'Backyard Builds', address: served.origin + '/__channel.xml', format: 'Atom', platform: 'YouTube', now: NOW });
  const put = (/** @type {string} */ id, /** @type {string} */ title, /** @type {number} */ ago) => store.storeFetched({ key: ch.key, section: 'Videos' },
    { externalId: `yt:video:${id}`, title, publishedAt: NOW - ago, kind: 'Video', details: { Platform: 'YouTube', VideoID: id, DurationSeconds: 100 } }, NOW);
  const vids = await Promise.all([put('shedpart001', 'Building a shed, part 1', 3 * 86_400_000), put('shedpart002', 'Building a Shed (Part 2)', 2 * 86_400_000),
    put('shedpart003', 'Building a shed, part 3: the roof', 86_400_000), put('telescope01', 'A telescope review', 3600_000)]);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...ch.changes, ...vids.map((v) => v.change)]);
  await page.goto(served.origin + `/videos/item/${encodeURIComponent(vids[0].key)}`, { waitUntil: 'networkidle' });
  const series = page.locator('.fr-series');
  await series.locator('h2', { hasText: 'Part 1 of a series of 3' }).waitFor();
  assert.deepEqual((await series.locator('li').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')), ['Part 1 Building a shed, part 1', 'Part 2 Building a Shed (Part 2)', 'Part 3 Building a shed, part 3: the roof']);
  await series.locator('button', { hasText: 'Watch the next 2 in order' }).click();
  await page.waitForSelector('.fr-toast:has-text("The next 2 parts are in Up next, in order")');
  const queue = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('upnext.list'));
  assert.deepEqual(queue.map((/** @type {any} */ q) => q.key), [vids[1].key, vids[2].key]);
  // A video with no part has no series.
  await page.goto(served.origin + `/videos/item/${encodeURIComponent(vids[3].key)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('h1#fr-title:has-text("A telescope review")');
  assert.equal(await page.locator('.fr-series').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Videos’ depth: chapters from a description, a sponsor read skipped when asked, a premiere into Events, a live stream first, and Shorts left out of the count', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/videos');
  await page.route('https://www.youtube-nocookie.com/**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'text/html', body: FAKE_EMBED }));
  await page.route('https://i.ytimg.com/**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64') }));
  const ch = await store.followSource({ section: 'Videos', kind: 'Channel', name: 'Backyard Astronomy', address: served.origin + '/__channel.xml', format: 'Atom', platform: 'YouTube', now: NOW });
  const put = (/** @type {string} */ id, /** @type {string} */ title, /** @type {any} */ more = {}) => store.storeFetched({ key: ch.key, section: 'Videos' },
    { externalId: `yt:video:${id}`, title, publishedAt: NOW - (more.ago ?? 0), kind: more.kind ?? 'Video', summary: more.summary ?? null, details: { Platform: 'YouTube', VideoID: id, DurationSeconds: 100, StartsAt: more.startsAt ?? null } }, NOW);
  const vids = await Promise.all([
    put('vidsponsor1', 'Mirrors, with chapters', { summary: '<p>All about mirrors.</p><p>0:00 Intro<br>0:20 Taking it out<br>1:10 The wash</p>', ago: 60_000 }),
    put('vidlive0001', 'Saturn, live now', { kind: 'Live', ago: 5 * 3600_000 }),
    put('vidpremier1', 'Comet watch', { kind: 'Premiere', startsAt: NOW + 2 * 86_400_000, ago: 120_000 }),
    put('vidshort001', 'Quick tip', { kind: 'Short', ago: 1000 }),
  ]);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...ch.changes, ...vids.map((v) => v.change)]);
  await page.waitForSelector('.fr-vcard');
  assert.equal((await entries(page, '.fr-vcard__title a'))[0], 'Saturn, live now', 'a live stream comes first');
  assert.match(await page.locator('[data-section="videos"] .fr-count').innerText(), /^3\b/, 'the Short isn’t counted');
  // Skip sponsor reads: on in Settings, then the read is skipped.
  await page.evaluate(() => /** @type {any} */ (window).seymour.library.change([{ o: 'put', t: 'Settings', k: 'videos.sponsorBlock', v: { SettingValue: 'true', CreatedAt: Date.now() } }]));
  await page.waitForTimeout(300);
  await page.locator('.fr-vcard__title a', { hasText: 'Mirrors, with chapters' }).click();
  await page.waitForSelector('.fr-chapter:has-text("The wash")');
  assert.deepEqual(await entries(page, '.fr-chapter__title'), ['Intro', 'Taking it out', 'The wash']);
  await page.waitForSelector('.fr-toast:has-text("Skipped a sponsor read")', { timeout: 20_000 });
  const frame = page.frames().find((/** @type {any} */ f) => f.url().includes('youtube-nocookie'));
  assert.ok((await frame.evaluate(() => /** @type {any} */ (window).seekedTo)).includes(50), 'to the end of the read');
  // A chapter goes there.
  await page.locator('.fr-chapter', { hasText: 'Taking it out' }).click();
  await page.waitForFunction(() => document.querySelector('.fr-chapter.is-now')?.textContent?.includes('Taking it out'));
  // The player's keys go to the embed: k pauses, l goes on, > is faster, c turns captions on.
  await page.locator('h1#fr-title').click();
  for (const key of ['k', 'l', '>', 'c']) await page.keyboard.press(key);
  await page.waitForFunction(() => document.querySelector('.fr-toast')?.textContent?.includes('Speed 1.2×'));
  const sent = await frame.evaluate(() => /** @type {any} */ (window).commands);
  for (const func of ['pauseVideo', 'seekTo', 'setPlaybackRate', 'loadModule']) assert.ok(sent.includes(func), func);
  // A premiere: Add to Events makes an occasion there.
  await page.goto(served.origin + `/videos/item/${encodeURIComponent(vids[2].key)}`, { waitUntil: 'networkidle' });
  await page.locator('button', { hasText: 'Add to Calendar' }).click();
  await page.waitForSelector('.fr-toast:has-text("Added to Calendar")');
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('panel.sectionCounts', { now: Date.now(), todayEnd: Date.now() + 86_400_000 }).then((r) => r.find((x) => x.section === 'events')?.count)), 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Add by name: a blog found by its name then its feed, a show by its name followed straight away, and a name with nothing', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/home');
  // The forum searches the main Add asks too, answering that they have nothing.
  for (const host of ['https://api.stackexchange.com/**', 'https://hn.algolia.com/**', 'https://lemmy.world/**']) {
    await context.route(host, (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"items":[],"communities":[],"nbHits":0}' }));
  }
  await page.locator('.fr-panel button:is([aria-label="Add"], [aria-label="Follow anything"])').click();
  await page.fill('dialog[open] input.fr-input', 'nothing like it');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-error:has-text("Nothing by that name")');
  // A blog by name: Marginalia finds the site, then its feed is found there.
  await page.fill('dialog[open] input.fr-input', 'field notes');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] #fr-named-sites');
  assert.match(await page.locator('dialog[open] .fr-named').innerText(), /Results from Marginalia Search/);
  await page.locator('dialog[open] button', { hasText: 'Find its feeds' }).click();
  await page.waitForSelector('dialog[open] .fr-rows__title:has-text("Field Notes")');
  await page.locator('dialog[open] button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] :text("Following Field Notes in Articles.")');
  // A show by name, followed from the results.
  await page.locator('dialog[open] button', { hasText: 'Add another' }).click();
  await page.fill('dialog[open] input.fr-input', 'night sky');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] #fr-named-shows');
  await page.locator('dialog[open] #fr-named-shows ~ ul button, dialog[open] .fr-named section:has(#fr-named-shows) button', { hasText: 'Follow' }).first().click();
  await page.waitForSelector('dialog[open] :text("Following Night Sky Radio in Podcasts.")');
  assert.deepEqual(errors.filter((e) => !/404/.test(e)), [], 'a handle YouTube doesn’t know is a plain 404');
  await context.close();
});

test('A playing video keeps its embed: saving where you are never reloads it (it looped its first seconds)', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/videos');
  /** @type {string[]} */ const embeds = [];
  await page.route('https://www.youtube-nocookie.com/**', (/** @type {any} */ route) => { embeds.push(route.request().url()); route.fulfill({ status: 200, contentType: 'text/html', body: SLOW_EMBED }); });
  await page.route('https://i.ytimg.com/**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64') }));
  const ch = await store.followSource({ section: 'Videos', kind: 'Channel', name: 'Backyard Astronomy', address: served.origin + '/__channel.xml', format: 'Atom', platform: 'YouTube', now: NOW });
  const v = await store.storeFetched({ key: ch.key, section: 'Videos' }, { externalId: 'yt:video:vidloop00001', title: 'A long one', publishedAt: NOW, details: { Platform: 'YouTube', VideoID: 'vidloop00001', DurationSeconds: 600 } }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...ch.changes, v.change]);
  await page.goto(served.origin + `/videos/item/${encodeURIComponent(v.key)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-video iframe');
  // Past two saves of where you are, the same embed is still playing.
  const progress = () => page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }).then((r) => r.progress ?? 0), v.key);
  for (let i = 0; i < 60 && (await progress()) < 12; i++) await page.waitForTimeout(500);
  assert.ok(await progress() >= 12, 'it kept playing past two saves');
  assert.equal(embeds.length, 1, `the embed loaded ${embeds.length} times`);
  assert.deepEqual(errors, []);
  await context.close();
});

test('YouTube in Add: a channel by its name from Videos starts with its newest 50, its page loads older ones, a name that isn’t a handle says so, and a video’s link finds its channel', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/videos');
  // YouTube's own channel feed, answered as YouTube would (with CORS, so the fetch worker reads it directly).
  const channelFeed = await (await fetch(served.origin + '/__channel.xml')).text();
  await page.route('https://i.ytimg.com/**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64') }));
  await context.route('https://www.youtube.com/feeds/**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'application/atom+xml', headers: { 'access-control-allow-origin': '*' }, body: channelFeed }));
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a channel or playlist' }).click();
  await page.fill('dialog[open] input.fr-input', 'Nobody Here');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-error:has-text("No YouTube channel goes by that name")');
  await page.fill('dialog[open] input.fr-input', 'Backyard Astronomy');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] #fr-named-channels');
  assert.match(await page.locator('dialog[open] .fr-named').innerText(), /YouTube · @BackyardAstronomy/);
  // Its playlists too, each to follow on its own.
  await page.waitForSelector('dialog[open] .fr-named__playlist:has-text("Star parties"):has-text("Playlist from Backyard Astronomy · 3 videos")');
  await page.locator('dialog[open] .fr-named .fr-rows__row', { hasText: '@BackyardAstronomy' }).locator('button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] :text("Following Backyard Astronomy in Videos.")');
  // It starts with the channel's newest 50 (here 5), not only the feed's 3.
  await page.locator('dialog[open] button', { hasText: 'Done' }).click();
  await page.waitForSelector('.fr-vcard__title a:has-text("Comet season")');
  assert.deepEqual(await entries(page, '.fr-vcard__title a'), ['Finding Andromeda', 'Cleaning a mirror', 'Saturn tonight', 'Comet season']);
  // Its page loads older videos, then says every video is here.
  await page.locator('.fr-vcard__title a', { hasText: 'Finding Andromeda' }).click();
  await page.locator('a[href^="/videos/source/"]').first().click();
  await page.locator('button', { hasText: 'Load older videos' }).click();
  await page.waitForSelector('[role="status"]:has-text("Added 1 older video. Every video is here now.")');
  assert.equal(await page.locator('button', { hasText: 'Load older videos' }).count(), 0);
  await page.goto(served.origin + '/videos', { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-vcard__title a:has-text("My first telescope")');
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a channel or playlist' }).click();
  // A video's link: its channel is found, and it's already followed.
  await page.fill('dialog[open] input.fr-input', 'https://www.youtube.com/watch?v=vid00000001');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-rows__row:has-text("Backyard Astronomy") :text("Already following")');
  // A YouTube address YouTube doesn't know says so.
  await page.fill('dialog[open] input.fr-input', 'https://www.youtube.com/@nobodyhere');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-error:has-text("YouTube doesn’t know that address")');
  assert.deepEqual(errors.filter((e) => !/404/.test(e)), []);
  await context.close();
});

test('Events: a calendar\'s dates soonest first, a weekly series on each of its dates, the filters, Past, and the agenda by day', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/events');
  await page.waitForSelector('.fr-empty__title:has-text("No events yet")');
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a calendar' }).click();
  await page.fill('dialog[open] input.fr-input', served.origin + '/__calendar.ics');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-rows__title:has-text("Harbor Astronomy Club")');
  assert.equal(await page.locator('dialog[open] select').inputValue(), 'events');
  await page.locator('dialog[open] button', { hasText: 'Follow' }).click();
  await page.locator('dialog[open] button', { hasText: 'Done' }).click();
  await page.waitForSelector('.fr-events-table tbody tr:nth-child(5)');
  assert.deepEqual(await entries(page, '.fr-events-table tbody th a'), ['Story time', 'Star party', 'Live from Tokyo', 'Story time', 'Story time']);
  assert.match(await page.locator('.fr-head__sub').innerText(), /5 coming up/);
  assert.match(await page.locator('.fr-events-table tbody tr').nth(1).innerText(), /Harbor Point/);
  assert.match(await page.locator('.fr-events-table tbody tr').first().innerText(), /Tomorrow/);
  assert.equal(await page.locator('.fr-events-table tbody tr').first().locator('[aria-label="Repeats"]').count(), 1);
  // Free only; search; then everything again.
  await page.locator('button', { hasText: 'Free only' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-events-table tbody tr').length === 1);
  assert.deepEqual(await entries(page, '.fr-events-table tbody th a'), ['Star party']);
  await page.locator('button', { hasText: 'Free only' }).click();
  await page.fill('input[aria-label="Search events, places, organizers"]', 'tokyo');
  await page.waitForFunction(() => document.querySelectorAll('.fr-events-table tbody tr').length === 1);
  await page.fill('input[aria-label="Search events, places, organizers"]', '');
  await page.waitForFunction(() => document.querySelectorAll('.fr-events-table tbody tr').length === 5);
  // Past: what's already happened, latest first.
  await page.locator('button', { hasText: 'Past' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-events-table tbody tr').length === 1);
  assert.deepEqual(await entries(page, '.fr-events-table tbody th a'), ['Old book sale']);
  await page.locator('button', { hasText: 'Upcoming only' }).click();
  // The agenda: a heading for each day.
  await page.locator('button[aria-label="Agenda"]').click();
  await page.waitForSelector('.fr-agenda__day');
  assert.equal(await page.locator('.fr-agenda__day').count(), 5);
  assert.match(await page.locator('.fr-agenda__day').first().innerText(), /Story time/);
  // The panel counts the next seven days' events.
  assert.deepEqual(errors, []);
  await context.close();
});

test('An event\'s page: where and when, Going with a note and a ticket, a reminder, a calendar file; then its calendar moves it and Needs attention says so', { skip, timeout: 120_000 }, async () => {
  site.calendarMoved = false;
  const { page, context, errors } = await open('/events', { bypassCSP: true }); // for the accessibility checks
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a calendar' }).click();
  await page.fill('dialog[open] input.fr-input', served.origin + '/__calendar.ics');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.locator('dialog[open] button', { hasText: 'Follow' }).click();
  await page.locator('dialog[open] button', { hasText: 'Done' }).click();
  await page.locator('.fr-events-table tbody th a', { hasText: 'Star party' }).click();
  await page.waitForSelector('h1#fr-title:has-text("Star party")');
  assert.match(await page.locator('.fr-event-facts').innerText(), /Harbor Point[\s\S]*Harbor Astronomy Club/);
  assert.match(await page.locator('a', { hasText: 'Directions' }).getAttribute('href') ?? '', /maps.*Harbor%20Point/);
  // Going, a note and a ticket; a reminder.
  assert.deepEqual(await axeFinds(page, 'Event page'), []);
  await page.getByRole('radio', { name: 'Going', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('[role="radio"][aria-checked="true"]')?.textContent === 'Going');
  await page.fill('input[placeholder="Who with, what to bring…"]', 'Bring the red flashlight');
  await page.locator('label:has-text("Tickets") select').selectOption('Registered');
  await page.locator('label:has-text("Remind me") select').selectOption('1440');
  const key = decodeURIComponent(new URL(page.url()).pathname.split('/').pop() ?? '');
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('events.item', { key: k }).then((r) => r.goingNote === 'Bring the red flashlight' && r.ticket === 'Registered' && r.reminders === '[1440]'), key);
  // The calendar file carries the event and the reminder as its alarm.
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('button', { hasText: 'Calendar file' }).click()]);
  const ics = await (await import('node:fs/promises')).readFile(/** @type {string} */ (await file.path()), 'utf8');
  assert.match(ics, /SUMMARY:Star party/);
  assert.match(ics, /LOCATION:Harbor Point/);
  assert.match(ics, /TRIGGER:-PT1440M/);
  assert.match(await page.locator('a', { hasText: 'Google Calendar' }).getAttribute('href') ?? '', /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE&text=Star\+party/);
  await page.waitForSelector(':text("It\'s in your calendar.")');
  // The calendar moves it a day and cancels another: Check now on its page.
  site.calendarMoved = true;
  await page.locator('a', { hasText: 'From Harbor Astronomy Club' }).click();
  await page.locator('button', { hasText: 'Check now' }).click();
  await page.waitForSelector('.fr-attention');
  await page.locator('.fr-attention').first().click();
  await page.waitForSelector('.fr-rows__title:has-text("Star party moved to")');
  await page.locator('.fr-rows__row:has-text("Star party") a', { hasText: 'Open' }).click();
  await page.waitForSelector('.fr-reader__note:has-text("Rescheduled. It was")');
  // Opening it was seeing it; the Tokyo event shows canceled in the list.
  await page.goto(served.origin + '/needs-attention', { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-empty__title');
  await page.goto(served.origin + '/events', { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-events-table tr.fr-event--off:has-text("Live from Tokyo")');
  assert.deepEqual(errors, []);
  site.calendarMoved = false;
  await context.close();
});

test('Events\' calendar views: Week and Month move by period and find tomorrow\'s date, Cards, Year with On this day, and Free this weekend', { skip, timeout: 120_000 }, async () => {
  site.calendarMoved = false;
  const { page, context, errors } = await open('/events', { bypassCSP: true }); // for the accessibility checks
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a calendar' }).click();
  await page.fill('dialog[open] input.fr-input', served.origin + '/__calendar.ics');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.locator('dialog[open] button', { hasText: 'Follow' }).click();
  await page.locator('dialog[open] button', { hasText: 'Done' }).click();
  await page.waitForSelector('.fr-events-table tbody tr');
  /** Whether tomorrow's Story time shows in this period or the next. */
  const findsStory = async () => {
    const seen = () => page.waitForSelector('.fr-calev:has-text("Story time")', { timeout: 4000 }).then(() => true, () => false);
    if (await seen()) return true;
    await page.locator('.fr-period button', { hasText: 'Next' }).click();
    const next = await seen();
    await page.locator('.fr-period button', { hasText: 'Today' }).click();
    return next;
  };
  await page.locator('button[aria-label="Week"]').click();
  await page.waitForSelector('.fr-week__day');
  assert.equal(await page.locator('.fr-week__day').count(), 7);
  assert.ok(await findsStory(), 'Week');
  assert.deepEqual(await axeFinds(page, 'Week'), []);
  await page.locator('button[aria-label="Month"]').click();
  await page.waitForSelector('.fr-month__day');
  assert.ok(await findsStory(), 'Month');
  assert.deepEqual(await axeFinds(page, 'Month'), []);
  await page.locator('button[aria-label="Cards"]').click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-evcard').length === 5);
  assert.deepEqual(await axeFinds(page, 'Cards'), []);
  assert.match(await page.locator('.fr-evcard').first().innerText(), /TOMORROW[\s\S]*Story time/i);
  await page.locator('button[aria-label="Year"]').click();
  await page.waitForSelector('.fr-year__month');
  assert.equal(await page.locator('.fr-year__month').count(), 12);
  await page.waitForSelector('.fr-year__dot.has');
  await page.waitForSelector('#ev-onthisday');
  assert.deepEqual(await axeFinds(page, 'Year'), []);
  // A month's name opens it in Month.
  await page.locator('.fr-year__name').first().click();
  await page.waitForSelector('.fr-month__day');
  // Free this weekend: the weekend's dates, or that there's nothing.
  await page.locator('.fr-head button', { hasText: 'Free this weekend?' }).click();
  await page.waitForSelector('#ev-free');
  assert.match(await page.locator('.fr-free').innerText(), /Free this weekend/);
  assert.deepEqual(await axeFinds(page, 'Free'), []);
  await page.locator('.fr-free button', { hasText: 'Close' }).click();
  await page.locator('button[aria-label="Table"]').click();
  assert.deepEqual(errors, []);
  await context.close();
});

test('An event you type in yourself: in Add for Events, all day or with times, where, notes and a yearly repeat; its page shows your notes as you wrote them; Edit changes it; a time that ends before it starts is caught', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/events');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  await lib('change', seed.changes);
  const inFive = await page.evaluate(() => { const d = new Date(); const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 5); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; });
  const field = (/** @type {string} */ name, what = 'input') => page.locator(`dialog[open] .fr-eventform label:has(> .fr-label:text-is("${name}")) ${what}`);
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Add one event' }).click();
  await page.locator('dialog[open] button', { hasText: 'Type it in yourself' }).click();
  // Caught: no name; then a time that ends before it starts.
  await page.locator('dialog[open] .fr-eventform button[type="submit"]').click();
  await page.waitForSelector('dialog[open] .fr-error:has-text("Give it a name.")');
  await field('What it is').fill('Dentist');
  await field('Starts').fill('10:00');
  await field('Ends').fill('09:00');
  await page.locator('dialog[open] .fr-eventform button[type="submit"]').click();
  await page.waitForSelector('dialog[open] .fr-error:has-text("It ends before it starts.")');
  // A birthday: all day, every year, with notes.
  await field('What it is').fill('Mom’s birthday');
  await field('Day').fill(inFive);
  await page.locator('dialog[open] .fr-eventform label.fr-formfield--check input').check();
  assert.equal(await field('Starts').count(), 0, 'all day: no times');
  await field('Where').fill('Her place');
  await field('Repeats', 'select').selectOption('YEARLY');
  await field('Notes', 'textarea').fill('Call her in the morning\nBring the cake');
  await page.locator('dialog[open] .fr-eventform button[type="submit"]').click();
  await page.waitForSelector('dialog[open] [role="status"]:has-text("Mom’s birthday")');
  await page.locator('dialog[open] button', { hasText: 'Open' }).click();
  await page.waitForSelector('h1#fr-title:has-text("Mom’s birthday")');
  assert.match(await page.locator('.fr-event-facts').innerText(), /In 5 days|All day/);
  assert.match(await page.locator('.fr-event-facts').innerText(), /Her place/);
  assert.equal(await page.locator('.fr-event-page__notes').innerText(), 'Call her in the morning\nBring the cake');
  // On a phone the date tile sits beside the title, never over it.
  const wide = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  const [tile, title] = await Promise.all(['.fr-datebox', 'h1#fr-title'].map((sel) => page.locator(sel).boundingBox()));
  assert.ok(tile && title && tile.x + tile.width <= title.x, 'the title starts after the date tile');
  if (wide) await page.setViewportSize(wide);
  // It comes back next year too.
  const key = await page.evaluate(() => decodeURIComponent(location.pathname.split('/').pop() ?? ''));
  const dates = await lib('query', 'events.dates', { key, from: Date.now() - 86_400_000, limit: 3 });
  assert.ok(dates.length >= 2, 'a yearly repeat has more than one date');
  assert.ok(Math.abs(dates[1].startsAt - dates[0].startsAt - 365.25 * 86_400_000) < 2 * 86_400_000, 'a year apart');
  // Edit: a new name, a time instead of all day.
  await page.locator('.fr-toolbar button', { hasText: 'Edit' }).click();
  const edit = (/** @type {string} */ name, what = 'input') => page.locator(`.fr-event-page .fr-eventform label:has(> .fr-label:text-is("${name}")) ${what}`);
  assert.equal(await edit('What it is').inputValue(), 'Mom’s birthday');
  assert.equal(await edit('Day').inputValue(), inFive);
  await edit('What it is').fill('Mom’s 60th birthday');
  await page.locator('.fr-event-page .fr-eventform label.fr-formfield--check input').uncheck();
  await edit('Starts').fill('18:00');
  await page.locator('.fr-event-page .fr-eventform button', { hasText: 'Save changes' }).click();
  await page.waitForSelector('.fr-toast:has-text("Saved")');
  await page.waitForSelector('h1#fr-title:has-text("Mom’s 60th birthday")');
  assert.match(await page.locator('.fr-event-facts').innerText(), /6:00/);
  const row = await lib('query', 'events.item', { key });
  assert.deepEqual([row.allDay, row.recurrence, row.place, row.addedBy, row.url], [0, 'RRULE:FREQ=YEARLY', 'Her place', 'You', null]);
  // In the Events list.
  await page.evaluate(() => { history.pushState(null, '', '/events'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('text=Mom’s 60th birthday');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Describe an event in plain words: one line fills what it is, the day, its times and where, to check and add; with no day in it, it says so', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/events');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  const field = (/** @type {string} */ name, what = 'input') => page.locator(`dialog[open] .fr-eventform label:has(> .fr-label:text-is("${name}")) ${what}`);
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Add one event' }).click();
  await page.locator('dialog[open] button', { hasText: 'Type it in yourself' }).click();
  const words = page.locator('dialog[open] input[aria-label="Describe it"]');
  await words.fill('Coffee with Ana');
  await words.press('Enter');
  await page.waitForSelector('dialog[open] [role="status"]:has-text("No day in that. Choose one below.")');
  assert.equal(await field('What it is').inputValue(), 'Coffee with Ana');
  await words.fill('Dinner with Sam Friday 7-9pm at Luigi’s');
  await page.locator('dialog[open] button', { hasText: 'Fill in' }).click();
  await page.waitForSelector('dialog[open] [role="status"]:has-text("Filled in below.")');
  assert.deepEqual([await field('What it is').inputValue(), await field('Starts').inputValue(), await field('Ends').inputValue(), await field('Where').inputValue()],
    ['Dinner with Sam', '19:00', '21:00', 'Luigi’s']);
  const friday = await page.evaluate(() => { const d = new Date(); const n = ((5 - d.getDay() + 7) % 7) || 7; const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (d.getDay() === 5 ? 0 : n)); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; });
  assert.equal(await field('Day').inputValue(), friday);
  await page.locator('dialog[open] .fr-eventform button[type="submit"]').click();
  await page.waitForSelector('dialog[open] [role="status"]:has-text("Dinner with Sam")');
  await page.locator('dialog[open] button', { hasText: 'Open' }).click();
  await page.waitForSelector('h1#fr-title:has-text("Dinner with Sam")');
  assert.match(await page.locator('.fr-event-facts').innerText(), /7:00\s*PM.*9:00\s*PM[\s\S]*Luigi’s/);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Add for Events: a public Google Calendar by its ID, the same events from two calendars shown once, Facebook says why not, one event from its page with its calendar, a calendar file, and a calendar\'s page', { skip, timeout: 150_000 }, async () => {
  site.calendarMoved = false;
  const { page, context, errors } = await open('/events', { bypassCSP: true }); // for the accessibility checks
  const calendar = await (await fetch(served.origin + '/__calendar.ics')).text();
  await context.route('https://calendar.google.com/calendar/ical/**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'text/calendar', headers: { 'access-control-allow-origin': '*' }, body: calendar }));
  const add = async () => { await page.locator('.fr-head button', { hasText: 'Add' }).click(); await page.waitForSelector('dialog[open] .fr-option'); };
  // Follow the club's own calendar, then the same events through a Google Calendar's ID.
  await add();
  assert.deepEqual(await entries(page, 'dialog[open] .fr-option__title'), ['Follow a calendar', 'Add one event']);
  assert.deepEqual(await axeFinds(page, 'Add for Events'), []);
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a calendar' }).click();
  await page.fill('dialog[open] input.fr-input', served.origin + '/__calendar.ics');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.locator('dialog[open] button', { hasText: 'Follow' }).click();
  await page.locator('dialog[open] button', { hasText: 'Add another' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a calendar' }).click();
  await page.fill('dialog[open] input.fr-input', 'https://www.facebook.com/events/1234567890/');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-error:has-text("Facebook doesn’t share events"), dialog[open] .fr-error:has-text("Facebook doesn\'t share events")');
  await page.fill('dialog[open] input.fr-input', 'harbor-club@group.calendar.google.com');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-rows__meta:has-text("calendar.google.com/calendar/ical/harbor-club%40group.calendar.google.com/public/basic.ics")');
  assert.equal(await page.locator('dialog[open] select').inputValue(), 'events');
  await page.locator('dialog[open] button', { hasText: 'Follow' }).click();
  await page.locator('dialog[open] button', { hasText: 'Done' }).click();
  // Five dates, not ten: each once, also in the other calendar.
  await page.waitForSelector('.fr-events-table tbody tr:nth-child(5)');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.fr-events-table tbody tr').count(), 5);
  assert.match(await page.locator('.fr-events-table tbody tr').first().innerText(), /also in /);
  // One event from its page, and the calendar it links to.
  await add();
  await page.locator('dialog[open] .fr-option', { hasText: 'Add one event' }).click();
  await page.fill('dialog[open] input.fr-input', served.origin + '/__event-page');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-rows__title:has-text("Harbor Jazz Night")');
  assert.match(await page.locator('dialog[open] .fr-rows__meta').innerText(), /The Pier Hall · \$15/);
  assert.match(await page.locator('dialog[open] .fr-setrow').innerText(), /Also follow Harbor Astronomy Club/);
  await page.locator('dialog[open] button', { hasText: 'Add to Calendar' }).click();
  await page.waitForSelector('dialog[open] :text("Added Harbor Jazz Night to Events.")');
  await page.locator('dialog[open] button', { hasText: 'Open it' }).click();
  await page.waitForSelector('h1#fr-title:has-text("Harbor Jazz Night")');
  assert.match(await page.locator('.fr-event-facts').innerText(), /The Pier Hall[\s\S]*1 Pier Rd[\s\S]*\$15[\s\S]*Harbor Arts/);
  // A calendar file you saved: its two events.
  await page.goto(served.origin + '/events', { waitUntil: 'networkidle' });
  await add();
  await page.locator('dialog[open] .fr-option', { hasText: 'Add one event' }).click();
  const day = (/** @type {number} */ n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10).replace(/-/g, '');
  const ics = `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:fb-1\r\nSUMMARY:Pottery night\r\nDTSTART:${day(6)}T230000Z\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:fb-2\r\nSUMMARY:Garden swap\r\nDTSTART;VALUE=DATE:${day(9)}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;
  await page.locator('dialog[open] input[type="file"]').setInputFiles({ name: 'event.ics', mimeType: 'text/calendar', buffer: Buffer.from(ics) });
  await page.locator('dialog[open] button', { hasText: 'Add 2 events' }).click();
  await page.waitForSelector('dialog[open] :text("Added 2 events to Events.")');
  await page.locator('dialog[open] button', { hasText: 'Done' }).click();
  await page.waitForSelector('.fr-events-table tbody th a:has-text("Garden swap")');
  // A calendar's page: what it publishes and its coming dates.
  await page.locator('.fr-events-table tbody tr', { hasText: 'Star party' }).locator('td a').first().click();
  await page.waitForSelector('#src-calendar');
  assert.match(await page.locator('#src-calendar').locator('..').innerText(), /dates coming up · publishes through/);
  await page.waitForSelector('#src-coming ~ ul .fr-rows__title:has-text("Star party")');
  assert.deepEqual(await axeFinds(page, 'Calendar page'), []);
  assert.deepEqual(errors.filter((e) => !/404/.test(e)), []);
  await context.close();
});

test('Events\' depth: Settings, Sections has Events\' settings; the occasion switches bring premieres and anniversaries in and take them out again', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/events');
  const ch = await store.followSource({ section: 'Videos', kind: 'Channel', name: 'Backyard Astronomy', address: served.origin + '/__channel.xml', format: 'Atom', platform: 'YouTube', now: NOW });
  const premiere = await store.storeFetched({ key: ch.key, section: 'Videos' }, { externalId: 'yt:video:vidpremiere9', title: 'Comet watch live', kind: 'Premiere', publishedAt: NOW,
    details: { Platform: 'YouTube', VideoID: 'vidpremiere9', StartsAt: NOW + 2 * 86_400_000 } }, NOW);
  const blog = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Deep Sky Notes', address: 'https://deepsky.example/feed', format: 'RSS', now: NOW });
  const saved = new Date(NOW + 2 * 86_400_000);
  saved.setFullYear(saved.getFullYear() - 2);
  const old = await store.storeFetched({ key: blog.key, section: 'Articles' }, { externalId: 'old1', title: 'My first telescope', publishedAt: saved.getTime() }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...ch.changes, premiere.change, ...blog.changes, old.change, ...store.favorite(old.key, saved.getTime())]);
  await page.goto(served.origin + '/settings/sections', { waitUntil: 'networkidle' });
  for (const name of ['Events: Add to calendar uses', 'Events: remind me']) await page.waitForSelector(`label:has-text("${name}")`);
  assert.equal(await page.locator('label:has-text("Quiet hours")').count(), 0, 'quiet hours are under Notifications now, for every notice and reminder');
  const premieres = page.getByRole('switch', { name: 'Events: premieres and streams' });
  const anniversaries = page.getByRole('switch', { name: 'Events: anniversaries of favorites' });
  assert.equal(await premieres.isChecked(), true);
  assert.equal(await anniversaries.isChecked(), false);
  // Anniversaries on: both kinds come in.
  await anniversaries.check();
  await page.goto(served.origin + '/events', { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-events-table tbody th a:has-text("Comet watch live")');
  await page.waitForSelector('.fr-events-table tbody th a:has-text("2 years since you saved “My first telescope”")');
  // Both off: both go again.
  await page.goto(served.origin + '/settings/sections', { waitUntil: 'networkidle' });
  await page.getByRole('switch', { name: 'Events: premieres and streams' }).uncheck();
  await page.getByRole('switch', { name: 'Events: anniversaries of favorites' }).uncheck();
  await page.goto(served.origin + '/events', { waitUntil: 'networkidle' });
  await page.waitForSelector('.fr-empty__title:has-text("No events yet"), .fr-empty__title:has-text("Nothing coming up")');
  assert.equal(await page.locator('.fr-events-table').count(), 0);
  assert.deepEqual(errors.filter((e) => !/404/.test(e)), []);
  await context.close();
});

test('Public holidays (7.8): the United States\' federal holidays of the coming three months as whole days in Events, worked out on the device; None takes them out', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors, outside } = await open('/events');
  const day = (/** @type {number} */ ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const coming = holidaysBetween('US', day(Date.now()), day(Date.now() + 90 * 86_400_000));
  assert.ok(coming.length >= 2, 'there are always some in three months');
  await page.goto(served.origin + '/settings/sections', { waitUntil: 'networkidle' });
  const before = outside.length;
  await page.selectOption('#setting-events-holidays', 'US');
  await page.goto(served.origin + '/events', { waitUntil: 'networkidle' });
  for (const h of coming) await page.waitForSelector(`.fr-events-table tbody th a:has-text("${h.name.replace(/"/g, '\\"')}")`);
  assert.equal(outside.length, before, 'nothing asked of anyone');
  // Each is a whole day, kept as one on every device.
  const made = /** @type {any[]} */ (await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('occasions.made')));
  assert.equal(made.filter((m) => String(m.externalId).startsWith('holiday:US:')).length, coming.length);
  // None: they go.
  await page.goto(served.origin + '/settings/sections', { waitUntil: 'networkidle' });
  await page.selectOption('#setting-events-holidays', 'off');
  await until(page, () => /** @type {any} */ (window).seymour.library.query('occasions.made').then((/** @type {any[]} */ r) => r.length === 0));
  assert.deepEqual(errors.filter((e) => !/404/.test(e)), []);
  await context.close();
});

test('Events by name finds a site and the calendar it links to; an RSS calendar\'s dates are read from its words', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/events');
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a calendar' }).click();
  // A name with nothing to find says how to find a calendar by hand.
  await page.fill('dialog[open] input.fr-input', 'nothing here');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-error:has-text("No calendar found")');
  // A place from the map, its calendar found on its events page (a site by the same name on the same host is the same site).
  await page.fill('dialog[open] input.fr-input', 'parkside library');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-rows__meta:has-text("from Parkside Branch · Harbor City")');
  assert.match(await page.locator('dialog[open] .fr-named-cal').innerText(), /OpenStreetMap/);
  await page.locator('dialog[open] .fr-rows__row', { hasText: 'from Parkside Branch' }).filter({ hasText: 'Harbor Astronomy Club' }).locator('button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] :text("Following Harbor Astronomy Club in Events.")');
  // "Harbor City events": the city on the map, its event calendar page, the Trumba calendar it embeds.
  const calendar = await (await fetch(served.origin + '/__calendar.ics')).text();
  await context.route('https://www.trumba.com/calendars/**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'text/calendar', headers: { 'access-control-allow-origin': '*' }, body: calendar.replace('Harbor Astronomy Club', 'Harbor City-Wide') }));
  await page.locator('dialog[open] button', { hasText: 'Add another' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a calendar' }).click();
  await page.fill('dialog[open] input.fr-input', 'Harbor City events');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-rows__row:has-text("Harbor City-Wide"):has-text("from Harbor City")');
  await page.locator('dialog[open] .fr-rows__row', { hasText: 'Harbor City-Wide' }).locator('button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] :text("Following Harbor City-Wide in Events.")');
  // A CivicPlus city: no calendar link on its first page, but its calendar RSS where CivicPlus keeps it.
  await page.locator('dialog[open] button', { hasText: 'Add another' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a calendar' }).click();
  await page.fill('dialog[open] input.fr-input', 'Redmond');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-rows__row:has-text("Redmond, WA - Calendar"):has-text("from Redmond")');
  await page.locator('dialog[open] .fr-rows__row', { hasText: 'Redmond, WA - Calendar' }).locator('button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] :text("Following Redmond, WA - Calendar in Events.")');
  // Venues: a stadium's events feed, its days written without a year; an arena's iCal in place of its dateless RSS.
  await page.locator('dialog[open] button', { hasText: 'Add another' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a calendar' }).click();
  await page.fill('dialog[open] input.fr-input', 'Harbor Coliseum');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-rows__row:has-text("Harbor Coliseum Events"):has-text("from Harbor Coliseum")');
  await page.locator('dialog[open] .fr-rows__row', { hasText: 'Harbor Coliseum Events' }).locator('button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] :text("Following Harbor Coliseum Events in Events.")');
  await page.locator('dialog[open] button', { hasText: 'Add another' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a calendar' }).click();
  await page.fill('dialog[open] input.fr-input', 'Harbor Arena');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-rows__row:has-text("Harbor Arena"):has-text("from Harbor Arena")');
  await page.locator('dialog[open] .fr-rows__row', { hasText: 'from Harbor Arena' }).locator('button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] :text("Following Harbor Arena in Events.")');
  await page.locator('dialog[open] button', { hasText: 'Add another' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a calendar' }).click();
  await page.fill('dialog[open] input.fr-input', 'Harbor Hall');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-rows__row:has-text("Harbor Hall Events"):has-text("from Harbor Hall")');
  await page.locator('dialog[open] .fr-rows__row', { hasText: 'Harbor Hall Events' }).locator('button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] :text("Following Harbor Hall Events in Events.")');
  await page.locator('dialog[open] button', { hasText: 'Add another' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a calendar' }).click();
  await page.fill('dialog[open] input.fr-input', served.origin + '/__events.rss');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-rows__title:has-text("City-Wide")');
  await page.locator('dialog[open] button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] :text("1 item came in.")');
  await page.locator('dialog[open] button', { hasText: 'Done' }).click();
  await page.waitForSelector('.fr-events-table tbody tr:has-text("Green Lake Litter Patrol")');
  assert.match(await page.locator('.fr-events-table tbody tr', { hasText: 'Green Lake Litter Patrol' }).innerText(), /8:45\sAM to 11:00\sAM/);
  await page.waitForSelector('.fr-events-table tbody tr:has-text("Harbor Gulls vs. Bay Herons")');
  assert.match(await page.locator('.fr-events-table tbody tr', { hasText: 'Harbor Gulls vs. Bay Herons' }).innerText(), /3:15\sPM/);
  await page.waitForSelector('.fr-events-table tbody tr:has-text("Harbor Lights Tour")');
  await page.waitForSelector('.fr-events-table tbody tr:has-text("Harbor Hall Quartet")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('The main Add by name says so when blogs, shows and channels aren\'t answering, and still shows the calendars it found', { skip, timeout: 90_000 }, async () => {
  const { page, context } = await open('/home');
  // Seymour's server refusing the searches that use its keys (a pause, a limit, a missing key).
  await context.route(/\/api\/svc\/(marginalia|podcastIndex|youtube)\//, (/** @type {any} */ route) => route.fulfill({ status: 429, contentType: 'application/json', body: '{"error":"slow_down"}' }));
  await page.locator('button:is([aria-label="Add"], [aria-label="Follow anything"]):visible').first().click();
  await page.fill('dialog[open] input.fr-input', 'parkside library');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] [role="alert"]:has-text("Blogs, shows and channels by name aren’t answering right now")');
  await page.waitForSelector('dialog[open] .fr-rows__meta:has-text("from Parkside Branch")');
  await context.close();
});

test('The main Add by name finds calendars too, with everything else, and a site with no feed is looked on for one', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/home');
  await page.locator('button:is([aria-label="Add"], [aria-label="Follow anything"]):visible').first().click();
  await page.fill('dialog[open] input.fr-input', 'parkside library');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  // Sites, and the calendars found by that name, together.
  await page.waitForSelector('dialog[open] .fr-named :text("Parkside Library")');
  await page.waitForSelector('dialog[open] .fr-rows__meta:has-text("from Parkside Branch")');
  // Find its feeds on a site with no feed: its calendar is found and goes to Events.
  await page.locator('dialog[open] .fr-named button', { hasText: 'Find its feeds' }).first().click();
  await page.waitForSelector('dialog[open] .fr-rows__title:has-text("Harbor Astronomy Club")');
  assert.equal(await page.locator('dialog[open] select').first().inputValue(), 'events');
  // A venue's events feed pasted: the stadium's goes to Events; the arena's dateless one becomes its iCal.
  await page.fill('dialog[open] input.fr-input', served.origin + '/__venue/events/feed/');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-rows__title:has-text("Harbor Coliseum Events")');
  assert.equal(await page.locator('dialog[open] select').first().inputValue(), 'events');
  await page.fill('dialog[open] input.fr-input', served.origin + '/__arena/events/feed/');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] .fr-rows__title:text-is("Harbor Arena")');
  assert.equal(await page.locator('dialog[open] select').first().inputValue(), 'events');
  assert.deepEqual(errors.filter((e) => !/404/.test(e)), [], 'the usual feed addresses a site doesn\'t have are plain 404s');
  await context.close();
});

test('Forums: a forum\'s threads as rows, unread by last activity; follow one and it floats up; the filters, By forum and Mark all read; new replies make a thread unread again', { skip, timeout: 90_000 }, async () => {
  site.forumMore = 0;
  const { page, context, errors } = await open('/forums');
  await page.waitForSelector('.fr-empty__title:has-text("No forums yet")');
  await followForumFromAdd(page, served.origin + '/__forum/latest.rss');
  await page.waitForSelector('.fr-forums-table tbody tr:nth-child(3)');
  assert.deepEqual(await entries(page, '.fr-forums-table tbody th a'), ['What are you backing up to?', 'Is a UPS worth it?', 'Reverse proxy showdown']);
  assert.match(await page.locator('.fr-forums-table tbody tr').first().innerText(), /Self-Hosted Forum[\s\S]*Backups[\s\S]*40 · 40 new/);
  assert.match(await page.locator('.fr-head__sub').innerText(), /3 threads with new replies/);
  // Following one floats it to the top.
  await page.locator('.fr-seg button[aria-label="List"]').click();
  await page.locator('.fr-thread-list .fr-rows__row', { hasText: 'Reverse proxy showdown' }).locator('button[aria-label^="Follow"]').click();
  await page.waitForSelector('.fr-thread-list .fr-rows__row:first-child:has-text("Reverse proxy showdown"):has-text("Following")');
  await page.locator('.fr-chips button', { hasText: 'Following' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-thread-list .fr-rows__row').length === 1);
  await page.locator('.fr-chips button', { hasText: 'Following' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-thread-list .fr-rows__row').length === 3);
  // A board.
  await page.selectOption('.fr-chips select[aria-label="Board"]', 'Hardware');
  await page.waitForFunction(() => document.querySelectorAll('.fr-thread-list .fr-rows__row').length === 1);
  assert.match(await page.locator('.fr-thread-list .fr-rows__row').innerText(), /Is a UPS worth it\?/);
  await page.selectOption('.fr-chips select[aria-label="Board"]', '');
  await page.waitForFunction(() => document.querySelectorAll('.fr-thread-list .fr-rows__row').length === 3);
  // A muted word folds a thread to one line, with Show anyway.
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), store.addMutedWord({ phrase: 'proxy', now: Date.now() }).changes);
  await page.waitForSelector('.fr-art-folded:has-text("Hidden: mentions “proxy” · Self-Hosted Forum")');
  await page.locator('.fr-art-folded button', { hasText: 'Show anyway' }).click();
  await page.waitForSelector('.fr-thread-list .fr-rows__row:has-text("Reverse proxy showdown")');
  // By forum: its unread threads, and Mark all read.
  await page.locator('.fr-seg button[aria-label="By forum"]').click();
  await page.waitForSelector('.fr-ep-show__head:has-text("3 unread")');
  await page.locator('.fr-ep-show__head button', { hasText: 'Mark all read' }).click();
  await page.waitForSelector('.fr-empty__title:has-text("You’re caught up")');
  await page.waitForSelector('[role="status"]:has-text("Marked 3 threads read")');
  // New replies: the thread is unread again, with how many are new.
  site.forumMore = 5;
  await page.locator('.fr-empty button', { hasText: 'Show every thread' }).click();
  await page.locator('.fr-ep-show__name a').click();
  await page.locator('button', { hasText: 'Check now' }).click();
  await page.locator('a[href="/forums"]').first().click();
  await page.locator('.fr-forums .fr-chips button', { hasText: 'Unread' }).click();
  await page.waitForSelector('.fr-thread-list .fr-rows__row:has-text("What are you backing up to?"):has-text("45 replies"):has-text("5 new")');
  // Only the thread with new replies is unread.
  await page.waitForFunction(() => document.querySelectorAll('.fr-thread-list .fr-rows__row').length === 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test('A thread\'s page: the whole conversation from Discourse, OP marked, an accepted answer at the top, a long quote folded, read at the end; new replies start where you left off; Hacker News as a tree that folds', { skip, timeout: 90_000 }, async () => {
  site.forumMore = 0;
  site.upsMore = 0;
  const { page, context, errors } = await open('/forums');
  const now = Math.floor(Date.now() / 1000);
  await context.route('https://hn.algolia.com/api/v1/items/101', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({
    id: 101, type: 'story', author: 'ada', title: 'A tiny web server in C', url: 'https://tinyserver.example/', text: null, points: 50, created_at_i: now - 3600,
    children: [
      { id: 102, type: 'comment', author: 'kit', text: '<p>Lovely and small.</p>', created_at_i: now - 3000, children: [
        { id: 103, type: 'comment', author: 'ada', text: '<p>Thanks, it was fun.</p>', created_at_i: now - 2900, children: [] }] },
      { id: 104, type: 'comment', author: 'sam', text: '<p>Does it do keep-alive?</p>', created_at_i: now - 2000, children: [] },
    ] }) }));
  await followForumFromAdd(page, served.origin + '/__forum/latest.rss');
  // A stand-in for the browser's own summarizer, as Chrome has it (8.2.2).
  await page.evaluate(() => {
    /** @type {any} */ (window).Summarizer = {
      availability: async () => 'available',
      create: async (/** @type {any} */ o) => ({ summarize: async (/** @type {string} */ text) => { /** @type {any} */ (window).summarized = { text, o }; return '* Most say a UPS is worth it\n* Runtime matters more than brand'; }, destroy() {} }),
    };
  });
  await page.locator('.fr-forums-table a', { hasText: 'Is a UPS worth it?' }).click();
  // Read whole from the forum: the first post and its 12 replies, every one new.
  await page.waitForFunction(() => document.querySelectorAll('.fr-thread .fr-post').length === 13);
  assert.match(await page.locator('.fr-post').first().innerText(), /member2[\s\S]*OP[\s\S]*Is a UPS worth it for a small home server\?/);
  await page.waitForSelector('.fr-thread__newline:has-text("New replies start here")');
  // Summarize the new replies, on the device: a few points, the replies all still below.
  await page.locator('.fr-thread__summarize button', { hasText: 'Summarize the 12 new replies' }).click();
  await page.waitForSelector('.fr-thread__summary h2:has-text("The 12 new replies, in short")');
  assert.deepEqual(await page.locator('.fr-thread__summary li').allInnerTexts(), ['Most say a UPS is worth it', 'Runtime matters more than brand']);
  const asked = await page.evaluate(() => /** @type {any} */ (window).summarized);
  assert.equal(asked.o.type, 'key-points');
  assert.match(asked.text, /^replier1: /m, 'each reply with who wrote it');
  assert.doesNotMatch(asked.text, /<p>/, 'words, not markup');
  await page.waitForSelector('.fr-thread__solution:has-text("Accepted answer · replier6") a:has-text("Jump to solution")');
  await page.waitForSelector('#post-2003 .fr-post__inreply:has-text("In reply to replier2")');
  await page.waitForSelector('#post-2005 details summary:has-text("Quote")');
  assert.match(await page.locator('#post-2002').innerText(), /4 likes[\s\S]*Replied to by 1/);
  assert.equal(await page.locator('.fr-thread .fr-toolbar button', { hasText: 'Add Task' }).isDisabled(), false, 'Add Task works since Tasks (R8)');
  // Reaching the end marks it read.
  await page.locator('.fr-thread__end').scrollIntoViewIfNeeded();
  await page.waitForSelector('.fr-thread .fr-toolbar button:has-text("Mark unread")');
  await page.locator('a[href="/forums"]').first().click();
  // Opened from the list, it stays in it this time, read; its replies by day under Activity.
  await page.waitForSelector('.fr-forums-table tbody tr.is-read:has-text("Is a UPS worth it?")');
  await page.locator('.fr-menu summary', { hasText: 'Columns' }).click();
  await page.getByRole('checkbox', { name: 'Activity', exact: true }).check();
  await page.waitForSelector('.fr-forums-table tbody tr:has-text("Is a UPS worth it?") .fr-spark[aria-label^="Replies in the last seven days: 0, 0, 0, 0, 0, 0, 12"]');
  await page.keyboard.press('Escape');
  assert.doesNotMatch(await page.locator('.fr-forums-table tbody tr', { hasText: 'Is a UPS worth it?' }).innerText(), /new/);
  // Two new replies: the twelve read fold into a bar, and new replies start after them.
  site.upsMore = 2;
  await page.locator('.fr-forums-table a', { hasText: 'Is a UPS worth it?' }).click();
  await page.waitForSelector('.fr-thread__readbar:has-text("12 replies you’ve read")');
  await page.waitForSelector('.fr-thread__newline:has-text("New replies start here")');
  await page.waitForFunction(() => document.querySelectorAll('.fr-thread .fr-post.is-new').length === 2);
  assert.equal(await page.locator('.fr-thread__summarize').count(), 0, 'two new replies are quick to read');
  // A summarizer still to download: asked first, then its progress, then the points.
  await page.evaluate(() => {
    const S = /** @type {any} */ (window).Summarizer;
    S.availability = async () => 'downloadable';
    const make = S.create;
    S.create = async (/** @type {any} */ o) => { const t = new EventTarget(); o.monitor?.(t); const e = new Event('downloadprogress'); /** @type {any} */ (e).loaded = 0.5; t.dispatchEvent(e); return make(o); };
  });
  await page.waitForSelector('.fr-reader__byline:has-text("14 replies · 2 new")');
  await page.locator('.fr-thread__readbar').click();
  await page.waitForSelector('#post-2001');
  await page.evaluate(() => { /** @type {any} */ (window).summarized = null; });
  // Hacker News: replies that answer one another nest, and a branch folds.
  await page.locator('a[href="/forums"]').first().click();
  await followForumFromAdd(page, served.origin + '/__hn.rss');
  await page.locator('.fr-forums-table a', { hasText: 'A tiny web server in C' }).click();
  await page.waitForSelector('#post-103');
  await page.locator('.fr-thread__summarize button', { hasText: 'Summarize the 3 new replies' }).click();
  await page.waitForSelector('.fr-thread__summarize:has-text("first it has to download its summarizer")');
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).summarized), null, 'nothing downloaded until you say so');
  await page.locator('.fr-thread__summarize button', { hasText: 'Download it and summarize' }).click();
  await page.waitForSelector('.fr-thread__summary li:has-text("Runtime matters more than brand")');
  assert.match(await page.locator('#post-103').getAttribute('style') ?? '', /margin-inline-start: 18px/);
  assert.match(await page.locator('#post-103').innerText(), /ada[\s\S]*OP/);
  await page.locator('#post-102 button', { hasText: 'Fold this branch' }).click();
  await page.waitForSelector('#post-103', { state: 'detached' });
  await page.locator('#post-102 button', { hasText: 'Show 1 reply' }).click();
  await page.waitForSelector('#post-103');
  assert.equal(await page.locator('#post-104 a', { hasText: 'Reply on the forum' }).getAttribute('href'), 'https://news.ycombinator.com/item?id=104');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Add for Forums: a forum from its home page, named and its platform found, with its boards to pick and a preview; its page turns a board on, and searches the forum; one thread from its link; Reddit and a site with no feed say why; forums by name', { skip, timeout: 120_000 }, async () => {
  site.forumMore = 0;
  site.upsMore = 0;
  const { page, context, errors } = await open('/forums');
  const now = Math.floor(Date.now() / 1000);
  await context.route('https://hn.algolia.com/api/v1/items/101', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({
    id: 101, type: 'story', author: 'ada', title: 'A tiny web server in C', url: 'https://tinyserver.example/', created_at_i: now - 3600, children: [
      { id: 102, type: 'comment', author: 'kit', text: '<p>Lovely.</p>', created_at_i: now - 3000, children: [] },
      { id: 104, type: 'comment', author: 'sam', text: '<p>Keep-alive?</p>', created_at_i: now - 2000, children: [] }] }) }));
  await context.route('https://api.stackexchange.com/2.3/sites**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({
    items: [{ name: 'Server Fault', site_url: 'https://serverfault.com', audience: 'system and network administrators', site_type: 'main_site' }, { name: 'Meta Server Fault', site_url: 'https://meta.serverfault.com', site_type: 'meta_site' }] }) }));
  await context.route('https://lemmy.world/api/v3/search**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({
    communities: [
      { community: { name: 'selfhosted', title: 'Selfhosted', actor_id: 'https://lemmy.world/c/selfhosted' }, counts: { subscribers: 50000 } },
      { community: { name: 'selfhosted', title: 'Selfhosted', actor_id: 'https://lemmy.ml/c/selfhosted' }, counts: { subscribers: 900 } },
      { community: { name: 'servers', title: 'Servers', actor_id: 'https://lemmy.world/c/servers' }, counts: { subscribers: 400 } },
      { community: { name: 'serverhumor', title: 'Server humor', actor_id: 'https://lemmy.world/c/serverhumor' }, counts: { subscribers: 300 } },
      { community: { name: 'serverless', title: 'Serverless', actor_id: 'https://lemmy.world/c/serverless' }, counts: { subscribers: 200 } },
      { community: { name: 'tinyserver', title: 'Tiny server', actor_id: 'https://lemmy.world/c/tinyserver' }, counts: { subscribers: 3 } },
    ] }) }));
  await context.route('https://api.stackexchange.com/2.3/tags**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({
    items: [{ name: 'sql-server', count: 330000 }, { name: 'server-rarely', count: 12 }] }) }));
  await context.route('https://serverfault.com/feeds', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'application/atom+xml', headers: { 'access-control-allow-origin': '*' },
    body: `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Recent Questions - Server Fault</title><id>https://serverfault.com/feeds</id><entry><id>https://serverfault.com/q/1</id><title>Why isn't cron running?</title><link href="https://serverfault.com/questions/1/why"/><updated>${new Date().toISOString()}</updated></entry></feed>` }));
  await context.route('https://techcommunity.microsoft.com/t5/s/gxcuf89792/rss/Community', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'application/rss+xml', headers: { 'access-control-allow-origin': '*' },
    body: `<?xml version="1.0"?><rss version="2.0"><channel><title>rss.livelink.threads-in-node</title><link>https://techcommunity.microsoft.com/</link><item><title>Something went wrong on Windows 11 update</title>`
      + `<link>https://techcommunity.microsoft.com/t5/windows-11/something-went-wrong-on-windows-11-update/m-p/4567443#M52361</link><guid>https://techcommunity.microsoft.com/t5/windows-11/something-went-wrong-on-windows-11-update/m-p/4567443#M52361</guid><pubDate>${new Date().toUTCString()}</pubDate><description>It fails.</description></item></channel></rss>` }));
  await context.route('https://forums.servethehome.com/', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'text/html', headers: { 'access-control-allow-origin': '*' },
    body: '<!doctype html><html><head><title>ServeTheHome Forums</title><link rel="alternate" type="application/rss+xml" title="RSS" href="/forums/-/index.rss"></head><body></body></html>' }));
  await context.route('https://forums.servethehome.com/forums/-/index.rss', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'application/rss+xml', headers: { 'access-control-allow-origin': '*' },
    body: `<?xml version="1.0"?><rss version="2.0"><channel><title>ServeTheHome Forums</title><link>https://forums.servethehome.com/</link><generator>XenForo</generator><item><title>Quiet 1U servers?</title><link>https://forums.servethehome.com/threads/quiet-1u-servers.123/</link><guid>https://forums.servethehome.com/threads/quiet-1u-servers.123/</guid><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>` }));
  await context.route('https://hn.algolia.com/api/v1/search_by_date**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ nbHits: 1200, hits: [] }) }));
  // From its home page: the feed it names, the platform, its boards (not the staff-only one) and its latest threads.
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a forum' }).click();
  await page.fill('dialog[open] input.fr-input', served.origin + '/__forum');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('dialog[open] .fr-forumfound :text("Self-Hosted Forum (Discourse) · 3 boards")');
  assert.match(await page.locator('dialog[open] .fr-forumfound').innerText(), /reads each thread whole · solutions marked · searchable here/);
  assert.equal(await page.locator('dialog[open] .fr-forumfound .fr-rows__row').count(), 3, 'the latest threads, up to five');
  await page.locator('dialog[open] [role="radio"]', { hasText: 'Pick boards' }).click();
  await page.locator('dialog[open] .fr-forumfound__boards label', { hasText: 'Networking' }).locator('input').uncheck();
  await page.locator('dialog[open] .fr-forumfound button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] :text("2 threads came in.")');
  await page.locator('dialog[open] button', { hasText: 'Done' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-forums-table tbody tr').length === 2);
  // Its page: Networking turned on brings its thread at the next check.
  await page.locator('.fr-forums-table a', { hasText: 'Self-Hosted Forum' }).first().click();
  await page.waitForSelector('.fr-setcard:has-text("It runs Discourse.")');
  const networking = page.locator('.fr-forumpage__boards label', { hasText: 'Networking' }).locator('input');
  assert.equal(await networking.isChecked(), false);
  await networking.check();
  await page.locator('button', { hasText: 'Check now' }).click();
  await page.waitForSelector('.fr-rows__title a:has-text("Reverse proxy showdown")');
  // Search this forum: a thread already here is followed; one that isn't is read and added.
  await page.fill('input[aria-label="Search Self-Hosted Forum"]', 'ups');
  await page.locator('button', { hasText: 'Search' }).click();
  await page.waitForSelector('[aria-label="Threads found"] .fr-rows__row:has-text("UPS batteries, a year on")');
  for (const title of ['Is a UPS worth it?', 'UPS batteries, a year on']) {
    await page.locator('[aria-label="Threads found"] .fr-rows__row', { hasText: title }).locator('button', { hasText: 'Follow' }).click();
    await page.waitForSelector(`[aria-label="Threads found"] .fr-rows__row:has-text("${title}") .fr-badge:has-text("Following")`);
  }
  await page.locator('a[href="/forums"]').first().click();
  await page.locator('.fr-forums .fr-chips button', { hasText: 'Following' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-forums-table tbody tr').length === 2);
  assert.deepEqual((await entries(page, '.fr-forums-table tbody th a')).sort(), ['Is a UPS worth it?', 'UPS batteries, a year on']);
  await page.locator('.fr-forums .fr-chips button', { hasText: 'Following' }).click();
  // One thread from its link, tracked without following its forum.
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Add one thread' }).click();
  await page.fill('dialog[open] input.fr-input', 'https://news.ycombinator.com/item?id=101');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('dialog[open] .fr-rows__row:has-text("A tiny web server in C"):has-text("Hacker News · 2 replies")');
  await page.locator('dialog[open] button', { hasText: 'Add thread' }).click();
  await page.waitForSelector('dialog[open] :text("Tracking A tiny web server in C in Forums.")');
  await page.locator('dialog[open] a', { hasText: 'Open the thread' }).click();
  await page.waitForSelector('#post-104');
  await page.waitForSelector('.fr-reader__byline:has-text("Following")');
  // Reddit, and a site with no feed, say why not.
  await page.locator('a[href="/forums"]').first().click();
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a forum' }).click();
  await page.fill('dialog[open] input.fr-input', 'https://www.reddit.com/r/selfhosted/');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('dialog[open] .fr-error:has-text("Seymour can’t follow Reddit")');
  await page.fill('dialog[open] input.fr-input', served.origin + '/__nofeed');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('dialog[open] .fr-error:has-text("the site publishes no feed Seymour can read")');
  // By name: Stack Exchange's sites and Lemmy's communities.
  await page.fill('dialog[open] input.fr-input', 'server');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('dialog[open] .fr-rows__row:has-text("Server Fault"):has-text("Stack Exchange · system and network administrators")');
  await page.waitForSelector('dialog[open] .fr-rows__row:has-text("Selfhosted"):has-text("Lemmy · !selfhosted@lemmy.world · 50,000 members")');
  assert.equal(await page.locator('dialog[open] .fr-rows__row', { hasText: 'Meta Server Fault' }).count(), 0, 'not a site’s meta site');
  // A few from each place, in order; Lemmy's same community on another server once, three at most, none nearly empty.
  assert.deepEqual(await entries(page, 'dialog[open] [aria-labelledby="fr-named-forums"] .fr-rows__title'),
    ['ServeTheHome Forums', 'Server Fault', 'Stack Overflow questions tagged sql-server', 'Hacker News stories about server', 'Selfhosted', 'Servers', 'Server humor']);
  // A community from the list, looked on when chosen: the feed its page names, its software found.
  await page.locator('dialog[open] .fr-rows__row', { hasText: 'ServeTheHome Forums' }).locator('button', { hasText: 'Find its forum' }).click();
  await page.waitForSelector('dialog[open] .fr-forumfound :text("ServeTheHome Forums (XenForo)")');
  await page.fill('dialog[open] input.fr-input', 'server');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('dialog[open] .fr-rows__row:has-text("Server Fault")');
  // A company's own community: a name like Microsoft finds Microsoft Tech Community first.
  await page.fill('dialog[open] input.fr-input', 'Microsoft');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('dialog[open] [aria-labelledby="fr-named-forums"] .fr-rows__row:first-child:has-text("Microsoft Tech Community"):has-text("techcommunity.microsoft.com")');
  await page.locator('dialog[open] .fr-rows__row', { hasText: 'Microsoft Tech Community' }).locator('button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] :text("Following Microsoft Tech Community in Forums.")');
  await page.locator('dialog[open] button', { hasText: 'Done' }).click();
  await page.waitForSelector('.fr-forums-table tbody tr:has-text("Something went wrong on Windows 11 update"):has-text("Windows 11")');
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a forum' }).click();
  // The main Add finds forums by name too.
  await page.locator('dialog[open] button[aria-label="Close"]').click();
  await page.locator('button:is([aria-label="Add"], [aria-label="Follow anything"]):visible').first().click();
  await page.fill('dialog[open] input.fr-input', 'server');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('dialog[open] #fr-named-forums-main');
  await page.locator('dialog[open] [aria-labelledby="fr-named-forums-main"] .fr-rows__row', { hasText: 'Server Fault' }).locator('button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] :text("Following Server Fault in Forums.")');
  assert.deepEqual(errors.filter((e) => !/404/.test(e)), []);
  await context.close();
});

test('Keeping threads current: a board\'s feed of posts grouped back into its threads, "earlier replies are on the forum", new posts counted; a forum\'s older threads; quiet ones hidden; read on opening when Settings says so', { skip, timeout: 120_000 }, async () => {
  site.boardMore = 0;
  site.forumMore = 0;
  site.upsMore = 0;
  const { page, context, errors } = await open('/forums');
  await followForumFromAdd(page, served.origin + '/__board/app.php/feed');
  await page.waitForSelector('.fr-forums-table tbody tr:has-text("Finish for a kitchen table?"):has-text("2 · 2 new")');
  assert.deepEqual(await entries(page, '.fr-forums-table tbody th a'), ['Finish for a kitchen table?', 'Shop lighting'], 'one row a thread, not a post');
  await page.locator('.fr-forums-table a', { hasText: 'Shop lighting' }).click();
  await page.waitForSelector('.fr-reader__note:has-text("Earlier replies are on the forum")');
  await page.waitForSelector('.fr-post:has-text("Post 4 of Re: Shop lighting")');
  await page.locator('a[href="/forums"]').first().click();
  await page.locator('.fr-forums-table a', { hasText: 'Finish for a kitchen table?' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-thread .fr-post').length === 3);
  assert.match(await page.locator('.fr-post').first().innerText(), /member1[\s\S]*OP[\s\S]*Post 1 of Finish/);
  assert.equal(await page.locator('.fr-reader__note', { hasText: 'Earlier replies' }).count(), 0, 'its first post is here');
  await page.waitForSelector('.fr-thread .fr-toolbar button:has-text("Mark unread")');
  // A new post: counted on the thread at the next check, unread again with one new.
  site.boardMore = 1;
  await page.locator('.fr-reader__byline a', { hasText: 'Woodworkers’ Board' }).click();
  await page.locator('button', { hasText: 'Check now' }).click();
  await page.locator('a[href="/forums"]').first().click();
  await page.waitForSelector('.fr-forums-table tbody tr.is-unread:has-text("Finish for a kitchen table?"):has-text("3 · 1 new")');
  // A Discourse forum's older threads, a page at a time; an old one is quiet, so hidden until asked for.
  await followForumFromAdd(page, served.origin + '/__forum/latest.rss');
  await page.locator('.fr-forums-table a', { hasText: 'Self-Hosted Forum' }).first().click();
  await page.locator('button', { hasText: 'Load older threads' }).click();
  await page.waitForSelector('[role="status"]:has-text("Added 1 older thread. Every thread is here now.")');
  await page.locator('a[href="/forums"]').first().click();
  await page.waitForSelector('.fr-forums-table tbody tr:nth-child(5)');
  assert.equal(await page.locator('.fr-forums-table tbody tr', { hasText: 'An old backup story' }).count(), 0, 'quiet for 300 days');
  await page.locator('.fr-forums .fr-chips button', { hasText: 'Hide quiet (30+ days)' }).click();
  await page.waitForSelector('.fr-forums-table tbody tr:has-text("An old backup story")');
  // Read on opening.
  await page.goto(served.origin + '/settings/sections', { waitUntil: 'networkidle' });
  await page.selectOption('#setting-forums-markRead', 'open');
  await page.locator('a[href="/forums"]').first().click();
  await page.locator('.fr-forums-table a', { hasText: 'Reverse proxy showdown' }).click();
  await page.waitForSelector('.fr-thread .fr-toolbar button:has-text("Mark unread")');
  assert.deepEqual(errors.filter((e) => !/404/.test(e)), []);
  await context.close();
});

test('Social: an account\'s posts as rows, a timeline of cards with their pictures and descriptions, hashtags to filter by, the media grid, a muted hashtag folded, Mark all read', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/social');
  await page.waitForSelector('.fr-empty__title:has-text("No accounts yet")');
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'An account, hashtag or feed' }).click();
  await page.fill('dialog[open] input.fr-input', served.origin + '/@ada.rss');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('dialog[open] .fr-rows__title:has-text("Ada")');
  await page.locator('dialog[open] .fr-social-found button', { hasText: 'Follow' }).click();
  await page.locator('dialog[open] button', { hasText: 'Done' }).click();
  await page.waitForSelector('.fr-social-table tbody tr:nth-child(3)');
  assert.deepEqual(await entries(page, '.fr-social-table tbody th a'), ['Tiles at dawn on the stairway #Lisbon', 'Story time is back on Saturdays at 10.', 'Sunlight through the tram window this morning.']);
  assert.match(await page.locator('.fr-social-table tbody tr').first().innerText(), /Masto[\s\S]*Mastodon/);
  assert.match(await page.locator('.fr-head__sub').innerText(), /3 unread · 1 account on 1 networks/);
  // The timeline: each picture with its description, or a marker when it has none.
  await page.locator('.fr-seg button[aria-label="Timeline"]').click();
  await page.waitForSelector('.fr-post-cardrow:first-child img[alt="Blue and white tiles on a stairway"]');
  assert.equal(await page.locator('.fr-post-cardrow').first().locator('.fr-post-media__alt.is-missing').count(), 1);
  await page.locator('.fr-post-cardrow').first().locator('.fr-post-tags button', { hasText: '#lisbon' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-post-cardrow').length === 1);
  await page.selectOption('.fr-chips select[aria-label="Hashtags"]', '');
  await page.waitForFunction(() => document.querySelectorAll('.fr-post-cardrow').length === 3);
  // Media: the posts with pictures.
  await page.locator('.fr-seg button[aria-label="Media"]').click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-media-grid li').length === 2);
  // A muted hashtag folds its posts to one line.
  await page.locator('.fr-seg button[aria-label="Timeline"]').click();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), store.addMutedWord({ phrase: '#lisbon', now: Date.now() }).changes);
  await page.waitForSelector('.fr-art-folded:has-text("Hidden: mentions “#lisbon” · Ada")');
  await page.locator('.fr-head button', { hasText: 'Mark all read' }).click();
  await page.waitForSelector('.fr-empty__title:has-text("You’re caught up")');
  await page.waitForSelector('[role="status"]:has-text("Marked 3 posts read")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Social: a Mastodon account read from its server, a Bluesky feed from its public reader, a Nostr key from a relay, counts kept current', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/social');
  const json = (/** @type {any} */ body) => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  const ago = (/** @type {number} */ h) => new Date(Date.now() - h * 3600_000).toISOString();
  let likes = 4;
  const status = () => ({ id: '9', url: 'https://masto.example/@cy/9', uri: 'https://masto.example/users/cy/statuses/9', created_at: ago(1), visibility: 'public', language: 'pt',
    content: '<p>Bom dia from the river</p>', spoiler_text: '', sensitive: false, account: { id: '5', username: 'cy', acct: 'cy', display_name: 'Cy', url: 'https://masto.example/@cy' },
    media_attachments: [], tags: [], mentions: [], reblogs_count: 1, favourites_count: likes, replies_count: 2, poll: null, card: null, in_reply_to_id: null, reblog: null });
  await context.route('https://masto.example/api/v1/accounts/lookup**', (/** @type {any} */ route) => route.fulfill(json({ id: '5', username: 'cy', display_name: 'Cy', url: 'https://masto.example/@cy' })));
  await context.route('https://masto.example/api/v1/accounts/5/statuses**', (/** @type {any} */ route) => route.fulfill(json([status()])));
  await context.route('https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle**', (/** @type {any} */ route) => route.fulfill(json({ did: 'did:plc:feeds' })));
  await context.route('https://public.api.bsky.app/xrpc/app.bsky.feed.getFeed**', (/** @type {any} */ route) => {
    assert.match(route.request().url(), /feed=at%3A%2F%2Fdid%3Aplc%3Afeeds%2Fapp\.bsky\.feed\.generator%2Fbirds/);
    return route.fulfill(json({ feed: [{ post: { uri: 'at://did:plc:dee/app.bsky.feed.post/3x', author: { did: 'did:plc:dee', handle: 'dee.bsky.social', displayName: 'Dee' },
      record: { text: 'A heron on the pier', createdAt: ago(2), langs: ['en'] }, repostCount: 0, likeCount: 7, replyCount: 0, indexedAt: ago(2) } }] }));
  });
  // A Nostr account's notes from a public relay; the other relay asked has none.
  const NPUB = 'npub1sg6plzptd64u62a878hep2kev88swjh3tw00gjsfl8f237lmu63q0uf63m';
  const HEX = '82341f882b6eabcd2ba7f1ef90aad961cf074af15b9ef44a09f9d2a8fbfbe6a2';
  await context.routeWebSocket(/^wss:\/\/relay\.damus\.io/, (/** @type {any} */ ws) => ws.onMessage((/** @type {string} */ m) => {
    const [verb, sub, filter] = JSON.parse(m);
    if (verb !== 'REQ') return;
    assert.deepEqual(filter.authors, [HEX]);
    if (sub === 'notes') ws.send(JSON.stringify(['EVENT', sub, { id: 'c'.repeat(64), pubkey: HEX, kind: 1, created_at: Math.floor(Date.now() / 1000) - 3 * 3600, content: 'Notes from the relay #nostr', tags: [['t', 'nostr']] }]));
    else ws.send(JSON.stringify(['EVENT', sub, { id: 'd'.repeat(64), pubkey: HEX, kind: 0, created_at: 1, content: JSON.stringify({ name: 'jack' }), tags: [] }]));
    ws.send(JSON.stringify(['EOSE', sub]));
  }));
  await context.routeWebSocket(/^wss:\/\/nos\.lol/, (/** @type {any} */ ws) => ws.close());
  // Playwright answers a page's WebSockets only in pages loaded after it was asked to.
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => /** @type {any} */ (window).seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
  const jack = await store.followSource({ section: 'Social', kind: 'Account', name: 'jack', address: `nostr:${NPUB}`, format: 'API', platform: 'Nostr', now: NOW });
  const cy = await store.followSource({ section: 'Social', kind: 'Account', name: 'Cy', address: 'https://masto.example/@cy.rss', format: 'RSS', platform: 'Mastodon', now: NOW });
  const birds = await store.followSource({ section: 'Social', kind: 'Custom feed', name: 'Birds', address: 'https://bsky.app/profile/feeds.example/feed/birds', format: 'API', platform: 'Bluesky', now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...jack.changes, ...cy.changes, ...birds.changes]);
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
  await page.waitForSelector('.fr-social-table tbody tr:nth-child(3)');
  assert.deepEqual(await entries(page, '.fr-social-table tbody th a'), ['Bom dia from the river', 'A heron on the pier', 'Notes from the relay #nostr']);
  await page.locator('.fr-seg button[aria-label="Timeline"]').click();
  await page.waitForSelector('.fr-post-cardrow .fr-post-counts:has-text("♥ 4")');
  // Checked again: the network's new count replaces the old, and the post isn't brought twice.
  likes = 9;
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
  await page.waitForSelector('.fr-post-cardrow .fr-post-counts:has-text("♥ 9")');
  assert.equal(await page.locator('.fr-post-cardrow').count(), 3);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Social: a post\'s page with its conversation, earlier versions, link card and date; an account\'s page with its profile and switches', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/social');
  const json = (/** @type {any} */ body) => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  const ago = (/** @type {number} */ h) => new Date(Date.now() - h * 3600_000).toISOString();
  const acct = (/** @type {string} */ name, id = '5') => ({ id, username: name, acct: name, display_name: name === 'cy' ? 'Cy' : 'Bo', url: `https://masto.example/@${name}` });
  const st = (/** @type {string} */ id, /** @type {string} */ text, /** @type {any} */ over = {}) => ({ id, url: `https://masto.example/@cy/${id}`, uri: `https://masto.example/users/cy/statuses/${id}`, created_at: ago(Number(id) / 10),
    visibility: 'public', language: 'en', content: `<p>${text}</p>`, spoiler_text: '', sensitive: false, account: acct('cy'), media_attachments: [], tags: [], mentions: [],
    reblogs_count: 0, favourites_count: 0, replies_count: 1, poll: null, card: null, in_reply_to_id: null, in_reply_to_account_id: null, reblog: null, ...over });
  const main = st('20', 'Picnic on Saturday, November 21, 2026 at 3pm by the river', { edited_at: ago(1), in_reply_to_id: '10', in_reply_to_account_id: '5',
    card: { url: 'https://news.example/story', title: 'River park reopens', description: 'After two years', image: null } });
  await context.route('https://masto.example/api/v1/accounts/lookup**', (/** @type {any} */ route) => route.fulfill(json({ ...acct('cy'), note: '<p>Paddling and pictures</p>', followers_count: 1200, avatar_static: `${served.origin}/__tile.png?cy` })));
  await context.route('https://masto.example/api/v1/accounts/5/statuses**', (/** @type {any} */ route) => route.fulfill(json([main])));
  await context.route('https://masto.example/api/v1/statuses/20', (/** @type {any} */ route) => route.fulfill(json(main)));
  await context.route('https://masto.example/api/v1/statuses/20/context', (/** @type {any} */ route) => route.fulfill(json({
    ancestors: [st('10', 'Anyone up for a picnic?')],
    descendants: [st('30', 'I’ll bring bread', { account: acct('bo', '6'), in_reply_to_id: '20' }), st('40', 'And cheese', { in_reply_to_id: '30' })] })));
  await context.route('https://masto.example/api/v1/statuses/20/history', (/** @type {any} */ route) => route.fulfill(json([{ created_at: ago(3), content: '<p>Picnic on Saturday</p>' }, { created_at: ago(1), content: main.content }])));
  await context.route('https://news.example/story', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'text/html', headers: { 'access-control-allow-origin': '*' },
    body: `<html><head><title>River park reopens</title></head><body><article><h1>River park reopens</h1>${'<p>The river park opened again this week after two years of work on its paths and docks.</p>'.repeat(8)}</article></body></html>` }));
  const cy = await store.followSource({ section: 'Social', kind: 'Account', name: 'Cy', address: 'https://masto.example/@cy.rss', format: 'RSS', platform: 'Mastodon', now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), cy.changes);
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
  await page.waitForSelector('.fr-social-table tbody tr:nth-child(1)');
  await page.locator('.fr-social-table tbody th a').first().click();
  // The post: its conversation as a tree, this post marked, a reply to a reply nested deeper.
  await page.waitForSelector('.fr-post-page h1:has-text("Cy")');
  await page.waitForSelector('.fr-post--said.is-here');
  assert.deepEqual(await entries(page, '.fr-post--said .fr-post__text'), ['Anyone up for a picnic?', 'Picnic on Saturday, November 21, 2026 at 3pm by the river', 'I’ll bring bread', 'And cheese']);
  const indent = await page.locator('.fr-post--said').evaluateAll((els) => els.map((e) => /** @type {HTMLElement} */ (e).style.marginInlineStart || '0'));
  assert.deepEqual(indent, ['0', '18px', '36px', '54px']);
  // Edited: its earlier versions.
  await page.locator('button', { hasText: 'Show earlier versions' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-post-page__versions li').length === 2);
  // A date in it, to Events.
  await page.locator('.fr-reader__note button', { hasText: 'Add to Calendar' }).click();
  await page.waitForSelector('[role="status"]:has-text("Added to Calendar")');
  // Its link, to Articles.
  await page.locator('button', { hasText: 'Also add to Articles' }).click();
  await page.waitForSelector('[role="status"]:has-text("Added to Articles")');
  assert.equal(await page.evaluate((u) => /** @type {any} */ (window).seymour.library.query('articles.byUrl', { url: u }).then((/** @type {any} */ r) => r?.title), urlKey('https://news.example/story')), 'River park reopens');
  // The account's page: who it is, and its switches.
  await page.locator('.fr-post-page a', { hasText: 'More from Cy' }).click();
  await page.waitForSelector('.fr-account__bio:has-text("Paddling and pictures")');
  assert.match(await page.locator('.fr-account__who').innerText(), /Cy[\s\S]*@cy@masto\.example[\s\S]*Mastodon · masto\.example · 1,200 followers/);
  await page.locator('.fr-setrow', { hasText: 'Show its boosts' }).locator('input').click();
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('source.page', { key: k }).then((/** @type {any} */ s) => JSON.parse(s?.options ?? '{}').boosts === false), cy.key);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Social Add: a handle shown before following, a starter pack to tick, accounts by name, a refusal, one post, and a Mastodon export', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/social', { bypassCSP: true }); // for the accessibility checker's script
  const json = (/** @type {any} */ body) => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  const ago = (/** @type {number} */ h) => new Date(Date.now() - h * 3600_000).toISOString();
  const cyAcct = { id: '5', username: 'cy', acct: 'cy', display_name: 'Cy', url: 'https://masto.example/@cy', note: '<p>Paddling and pictures</p>', followers_count: 40 };
  const st = (/** @type {string} */ id, /** @type {number} */ h, over = {}) => ({ id, url: `https://masto.example/@cy/${id}`, uri: `https://masto.example/users/cy/statuses/${id}`, created_at: ago(h), visibility: 'public',
    content: `<p>Post ${id}</p>`, spoiler_text: '', sensitive: false, account: cyAcct, media_attachments: [], tags: [], mentions: [], reblogs_count: 0, favourites_count: 0, replies_count: 0,
    poll: null, card: null, in_reply_to_id: null, reblog: null, ...over });
  await context.route('https://masto.example/api/v1/accounts/lookup**', (/** @type {any} */ route) => route.fulfill(json(cyAcct)));
  await context.route('https://masto.example/api/v1/accounts/5/statuses**', (/** @type {any} */ route) => route.fulfill(json([st('3', 1), st('2', 48), st('1', 24 * 7 - 1)])));
  await context.route('https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle**', (/** @type {any} */ route) => route.fulfill(json({ did: 'did:plc:packer' })));
  await context.route('https://public.api.bsky.app/xrpc/app.bsky.graph.getStarterPack**', (/** @type {any} */ route) => route.fulfill(json({ starterPack: { record: { name: 'River folk' }, list: { uri: 'at://did:plc:packer/app.bsky.graph.list/l1' } } })));
  await context.route('https://public.api.bsky.app/xrpc/app.bsky.graph.getList**', (/** @type {any} */ route) => route.fulfill(json({ items: [
    { subject: { did: 'did:plc:a', handle: 'ann.bsky.social', displayName: 'Ann' } }, { subject: { did: 'did:plc:b', handle: 'ben.bsky.social', displayName: 'Ben' } }, { subject: { did: 'did:plc:c', handle: 'cat.bsky.social', displayName: 'Cat' } }] })));
  await context.route('https://public.api.bsky.app/xrpc/app.bsky.actor.searchActors**', (/** @type {any} */ route) => route.fulfill(json({ actors: [{ did: 'did:plc:r', handle: 'riverkeeper.bsky.social', displayName: 'River Keeper' }] })));
  await context.route('https://mastodon.social/api/v2/search**', (/** @type {any} */ route) => route.fulfill(json({ accounts: [{ acct: 'rivers@hachyderm.io', display_name: 'Rivers', note: '<p>Water</p>' }] })));
  await context.route('https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts**', (/** @type {any} */ route) => route.fulfill(json({ posts: [{ uri: 'at://did:plc:packer/app.bsky.feed.post/p1',
    author: { did: 'did:plc:packer', handle: 'packer.bsky.social', displayName: 'Packer' }, record: { text: 'Kept on its own', createdAt: ago(5) }, likeCount: 3, repostCount: 0, replyCount: 0, indexedAt: ago(5) }] })));
  const add = async (/** @type {string} */ way) => {
    await page.locator('.fr-head button', { hasText: 'Add' }).click();
    await page.locator('dialog[open] .fr-option', { hasText: way }).click();
  };
  // A handle: who it is and how often it posts, its boosts switched off, then followed.
  await add('An account, hashtag or feed');
  await page.fill('dialog[open] input.fr-input', '@cy@masto.example');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('dialog[open] .fr-social-found .fr-account__bio:has-text("Paddling and pictures")');
  assert.match(await page.locator('dialog[open] .fr-social-found .fr-hint').first().innerText(), /@cy@masto\.example · Mastodon · Account · 40 followers · about 3 posts a week/);
  await page.addScriptTag({ content: AXE });
  const axe = await page.evaluate(() => /** @type {any} */ (window).axe.run(document.querySelector('dialog[open]'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }));
  assert.deepEqual(axe.violations.map((/** @type {any} */ x) => `Social Add: ${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
  await page.locator('dialog[open] .fr-setrow', { hasText: 'Show its boosts' }).locator('input').click();
  await page.locator('dialog[open] .fr-social-found button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] [role="status"]:has-text("Following Cy in Social.")');
  const cyKey = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('frame.sourceByAddress', { address: 'https://masto.example/@cy.rss' }).then((/** @type {any} */ r) => r?.key));
  assert.equal(await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('source.page', { key: k }).then((/** @type {any} */ r) => JSON.parse(r.options).boosts), cyKey), false);
  await page.locator('dialog[open] button', { hasText: 'Done' }).click();
  await page.waitForSelector('.fr-social-table tbody tr:nth-child(3)');
  // From the main Add, a handle opens Social's own.
  await page.locator('dialog[open] button[aria-label="Close"]').click().catch(() => 0);
  await page.evaluate(() => { history.pushState(null, '', '/home'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  await page.locator('button.fr-iconbtn:is([aria-label="Add"], [aria-label="Follow anything"])').first().click();
  await page.waitForSelector('dialog[open] input.fr-input');
  await page.fill('dialog[open] input.fr-input', '@cy@masto.example');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('dialog[open] .fr-sheet__title:has-text("Follow in Social")');
  await page.waitForSelector('dialog[open] .fr-card:has-text("You already follow this.")');
  await page.locator('dialog[open] button[aria-label="Close"]').click();
  // From the main Add, a name finds social accounts too, each opened in Social's own Add.
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  await page.locator('button.fr-iconbtn:is([aria-label="Add"], [aria-label="Follow anything"])').first().click();
  await page.waitForSelector('dialog[open] input.fr-input');
  await page.fill('dialog[open] input.fr-input', 'river');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('dialog[open] section:has(h3:has-text("Social accounts")) li:nth-child(2)');
  assert.deepEqual(await entries(page, 'dialog[open] section:has(h3:has-text("Social accounts")) .fr-rows__title'), ['Rivers', 'River Keeper']);
  await page.locator('dialog[open] section:has(h3:has-text("Social accounts")) li', { hasText: 'River Keeper' }).locator('button', { hasText: 'See' }).click();
  await page.waitForSelector('dialog[open] .fr-sheet__title:has-text("Follow in Social")');
  assert.equal(await page.inputValue('dialog[open] input.fr-input'), 'https://bsky.app/profile/riverkeeper.bsky.social/rss');
  await page.locator('dialog[open] button[aria-label="Close"]').click();
  await page.evaluate(() => { history.pushState(null, '', '/social'); dispatchEvent(new PopStateEvent('popstate')); });
  // A starter pack: its accounts to tick.
  await add('An account, hashtag or feed');
  await page.fill('dialog[open] input.fr-input', 'https://bsky.app/starter-pack/packer.bsky.social/sp1');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('dialog[open] .fr-rows__title:has-text("Starter pack River folk: 3 accounts")');
  await page.locator('dialog[open] .fr-social-tick', { hasText: 'Ben' }).locator('input').click();
  await page.locator('dialog[open] button', { hasText: 'Follow 2 accounts' }).click();
  await page.waitForSelector('dialog[open] [role="status"]:has-text("Following 2 accounts in Social.")');
  await page.locator('dialog[open] button', { hasText: 'Done' }).click();
  // Accounts by name, from both networks; and what can't be followed says why.
  await add('An account, hashtag or feed');
  await page.fill('dialog[open] input.fr-input', 'river');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('dialog[open] [aria-label="Accounts by that name"] li:nth-child(2)');
  assert.deepEqual(await entries(page, 'dialog[open] [aria-label="Accounts by that name"] .fr-rows__title'), ['Rivers', 'River Keeper']);
  await page.fill('dialog[open] input.fr-input', 'https://www.instagram.com/someone/');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('dialog[open] [role="alert"]:has-text("Instagram: only your own account")');
  await page.locator('dialog[open] button[aria-label="Close"]').click();
  // One post from its link.
  await add('One post');
  await page.fill('dialog[open] input.fr-input', 'https://bsky.app/profile/packer.bsky.social/post/p1');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('dialog[open] .fr-card:has-text("Kept on its own")');
  await page.locator('dialog[open] button', { hasText: 'Keep this post' }).click();
  await page.locator('dialog[open] button', { hasText: 'Open it' }).click();
  await page.waitForSelector('.fr-post-page h1:has-text("Packer")');
  // Who you follow on Mastodon, from its export: those already followed are left out.
  await page.goto(served.origin + '/social', { waitUntil: 'networkidle' });
  await add('Who you follow elsewhere');
  await page.setInputFiles('dialog[open] input[type="file"]', { name: 'following_accounts.csv', mimeType: 'text/csv',
    buffer: Buffer.from('Account address,Show boosts,Notify on new posts,Languages\ncy@masto.example,true,false,\ndee@other.example,false,false,\neli@other.example,true,false,\n') });
  await page.waitForSelector('dialog[open] [aria-label="Accounts to follow"] li:nth-child(2)');
  assert.deepEqual(await entries(page, 'dialog[open] [aria-label="Accounts to follow"] .fr-rows__title'), ['@dee@other.example', '@eli@other.example']);
  await page.locator('dialog[open] button', { hasText: 'Follow 2 accounts' }).click();
  await page.waitForSelector('dialog[open] [role="status"]:has-text("Following 2 accounts")');
  const dee = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('frame.sourceByAddress', { address: 'https://other.example/@dee.rss' }).then((/** @type {any} */ r) => r?.key));
  assert.equal(await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('source.page', { key: k }).then((/** @type {any} */ r) => JSON.parse(r.options).boosts), dee), false, 'its boosts off, as on Mastodon');
  // The name search asks YouTube for a channel by that handle too; its "no such channel" is a 404 the browser logs.
  assert.deepEqual(errors.filter((e) => !/status of 404/.test(e)), []);
  await context.close();
});

test('Social accounts: Mastodon signed in on its server, Bluesky with an app password; like, boost, reply and follow from Seymour; Disconnect; Social\'s settings', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/settings/connections', { bypassCSP: true }); // for the accessibility checker's script
  const json = (/** @type {any} */ body, status = 200) => ({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'link' }, body: JSON.stringify(body) });
  /** @type {string[]} */ const did = [];
  // A Mastodon server: Seymour registers, you sign in on its page, it sends you back with a code.
  await context.route('https://home.example/**', async (/** @type {any} */ route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST' } });
    if (u.pathname === '/api/v1/apps') { assert.equal(JSON.parse(req.postData()).redirect_uris, `${served.origin}/connect/social`); return route.fulfill(json({ client_id: 'cid', client_secret: 'csecret' })); }
    if (u.pathname === '/oauth/authorize') {
      assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
      return route.fulfill({ status: 302, headers: { location: `${u.searchParams.get('redirect_uri')}?code=thecode&state=${u.searchParams.get('state')}` } });
    }
    if (u.pathname === '/oauth/token') { const b = JSON.parse(req.postData()); assert.equal(b.code, 'thecode'); assert.ok(b.code_verifier); return route.fulfill(json({ access_token: 'mtoken' })); }
    assert.equal(req.headers().authorization, 'Bearer mtoken', u.pathname);
    if (u.pathname === '/api/v1/accounts/verify_credentials') return route.fulfill(json({ id: '77', acct: 'me', display_name: 'Me' }));
    if (u.pathname === '/api/v2/search' && u.searchParams.get('type') === 'statuses') return route.fulfill(json({ statuses: [{ id: '900' }] }));
    if (u.pathname === '/api/v2/search' && u.searchParams.get('type') === 'accounts') return route.fulfill(json({ accounts: [{ id: '55' }] }));
    if (u.pathname === '/api/v1/accounts/77/following') return route.fulfill(json([{ acct: 'fern@other.example', display_name: 'Fern' }]));
    if (u.pathname === '/oauth/revoke') return route.fulfill(json({}));
    did.push(`${req.method()} ${u.pathname}${req.postData() ? ` ${req.postData()}` : ''}`);
    return route.fulfill(json({ id: '1' }));
  });
  // Bluesky: the handle's account, where it's kept, a session for the app password.
  await context.route('https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle**', (/** @type {any} */ route) => route.fulfill(json({ did: 'did:plc:me' })));
  await context.route('https://plc.directory/did:plc:me', (/** @type {any} */ route) => route.fulfill(json({ service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: 'https://pds.example' }] })));
  await context.route('https://pds.example/xrpc/**', (/** @type {any} */ route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST' } });
    const m = new URL(req.url()).pathname.replace('/xrpc/', '');
    if (m === 'com.atproto.server.createSession') { assert.equal(JSON.parse(req.postData()).password, 'abcd-efgh-ijkl-mnop'); return route.fulfill(json({ did: 'did:plc:me', handle: 'me.bsky.social', accessJwt: 'a1', refreshJwt: 'r1' })); }
    did.push(`${m} ${JSON.parse(req.postData() ?? '{}').record?.$type ?? ''}`);
    return route.fulfill(json({ uri: 'at://did:plc:me/x/1', cid: 'c' }));
  });
  await context.route('https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts**', (/** @type {any} */ route) => route.fulfill(json({ posts: [{ uri: 'at://did:plc:dee/app.bsky.feed.post/3x', cid: 'cid3x', record: { text: 'A heron' } }] })));
  // Connect both.
  await page.waitForSelector('h2:has-text("Your social accounts")');
  await page.addScriptTag({ content: AXE });
  const axe = await page.evaluate(() => /** @type {any} */ (window).axe.run(document.querySelector('.fr-settings__content'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }));
  assert.deepEqual(axe.violations.map((/** @type {any} */ x) => `Connections: ${x.id}`), []);
  await page.fill('input[aria-label="Your Mastodon server"]', '@me@home.example');
  await page.locator('form.fr-connect button', { hasText: 'Sign in there' }).click();
  await page.waitForURL(/\/settings\/connections$/);
  await page.waitForSelector('[aria-label="Connected accounts"] .fr-rows__title:has-text("@me@home.example")');
  await page.fill('input[aria-label="Your Bluesky handle"]', 'me.bsky.social');
  await page.fill('input[aria-label="An app password"]', 'my-real-password');
  await page.locator('form.fr-connect button', { hasText: 'Connect' }).click();
  await page.waitForSelector('[role="alert"]:has-text("Use an app password")');
  await page.fill('input[aria-label="An app password"]', 'abcd-efgh-ijkl-mnop');
  await page.locator('form.fr-connect button', { hasText: 'Connect' }).click();
  await page.waitForSelector('[aria-label="Connected accounts"] .fr-rows__title:has-text("@me.bsky.social")');
  // Nothing of either sign-in is in the library.
  const dump = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('settings.all').then((/** @type {any} */ r) => JSON.stringify(r)));
  assert.ok(!/mtoken|a1|r1|abcd-efgh/.test(dump));
  // Import who you follow on Mastodon.
  await page.locator('[aria-label="Connected accounts"] li', { hasText: '@me@home.example' }).locator('button', { hasText: 'Import who you follow' }).click();
  await page.waitForSelector('[role="status"]:has-text("Following 1 account in Social.")');
  // A post from each network: like, boost, bookmark and reply from Seymour.
  const masto = await store.followSource({ section: 'Social', kind: 'Account', name: 'Cy', address: 'https://masto.example/@cy.rss', format: 'RSS', platform: 'Mastodon', now: NOW });
  const sky = await store.followSource({ section: 'Social', kind: 'Account', name: 'Dee', address: 'https://bsky.app/profile/dee.bsky.social/rss', format: 'RSS', platform: 'Bluesky', now: NOW });
  const m1 = await store.storeFetched({ key: masto.key, section: 'Social' }, { externalId: 'https://masto.example/@cy/9', url: 'https://masto.example/@cy/9', title: 'Bom dia', content: '<p>Bom dia</p>', publishedAt: NOW, details: { Network: 'Mastodon', Account: '@cy@masto.example' } }, NOW);
  const b1 = await store.storeFetched({ key: sky.key, section: 'Social' }, { externalId: 'at://did:plc:dee/app.bsky.feed.post/3x', url: 'https://bsky.app/profile/dee.bsky.social/post/3x', title: 'A heron', content: '<p>A heron</p>', publishedAt: NOW, details: { Network: 'Bluesky', Account: '@dee.bsky.social' } }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...masto.changes, ...sky.changes, m1.change, b1.change]);
  // Keep the network readers out of it: nothing's due.
  await page.evaluate((ks) => /** @type {any} */ (window).seymour.library.deviceWrite(ks.map((k) => ({ table: 'Feeds', key: k, values: { NextFetchAt: Date.now() + 86_400_000 } }))), [masto.key, sky.key]);
  await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, `/social/item/${encodeURIComponent(m1.key)}`);
  await page.waitForSelector('.fr-post-page button:has-text("Bookmark")');
  for (const a of ['Like', 'Boost', 'Bookmark']) {
    await page.locator('.fr-post-page .fr-toolbar button', { hasText: a }).first().click();
    await page.waitForSelector(`.fr-post-page .fr-toolbar button[aria-pressed="true"]:has-text("${a}")`);
  }
  await page.locator('.fr-post-page .fr-toolbar button', { hasText: 'Reply' }).click();
  await page.fill('.fr-post-reply textarea', 'Bom dia!');
  await page.locator('.fr-post-reply button', { hasText: 'Post reply' }).click();
  await page.waitForSelector('[role="status"]:has-text("Replied on Mastodon")');
  await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, `/social/item/${encodeURIComponent(b1.key)}`);
  await page.waitForSelector('.fr-post-page h1:has-text("dee")');
  assert.equal(await page.locator('.fr-post-page .fr-toolbar button', { hasText: 'Bookmark' }).count(), 0, 'Bluesky has no bookmarks for Seymour to use');
  await page.locator('.fr-post-page .fr-toolbar button', { hasText: 'Like' }).click();
  await page.waitForSelector('.fr-post-page .fr-toolbar button[aria-pressed="true"]:has-text("Like")');
  // Follow an account there too, from its page.
  await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, `/social/source/${encodeURIComponent(masto.key)}`);
  await page.locator('button', { hasText: 'Follow on Mastodon too' }).click();
  await page.waitForSelector('button:has-text("Following on Mastodon")');
  assert.deepEqual(did, ['POST /api/v1/statuses/900/favourite', 'POST /api/v1/statuses/900/reblog', 'POST /api/v1/statuses/900/bookmark', // Mastodon's paths (its API's spelling)
    'POST /api/v1/statuses {"status":"Bom dia!","in_reply_to_id":"900"}', 'com.atproto.repo.createRecord app.bsky.feed.like', 'POST /api/v1/accounts/55/follow']);
  // Disconnect: gone from here.
  await page.evaluate(() => { history.pushState(null, '', '/settings/connections'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('[aria-label="Connected accounts"] li', { hasText: '@me.bsky.social' }).locator('button', { hasText: 'Disconnect' }).click();
  await page.waitForFunction(() => document.querySelectorAll('[aria-label="Connected accounts"] li').length === 1);
  // Social's settings: the count beside it counts posts only, and the missing-alt marker goes.
  await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, '/settings/sections');
  await page.waitForSelector('.fr-setrow:has-text("Social: the count beside it")');
  assert.equal(await page.locator('.fr-setrow', { hasText: 'Social:' }).count(), 7);
  assert.deepEqual(errors, []);
  await context.close();
});

test('The task timer and Tasks\' stats: Start timer on a task, shown in the panel, Stop logs the minutes in its history; the stats sheet counts what was completed, by its due date, from posts, by project, and where the time went', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/tasks');
  const shed = store.addProject({ name: 'Shed', now: NOW });
  const task = store.addTask({ title: 'Fix the shed door', projectKey: shed.key, dueAt: new Date().setHours(0, 0, 0, 0), now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...shed.changes, ...task.changes]);
  await page.goto(served.origin + `/tasks/${encodeURIComponent(task.key)}`, { waitUntil: 'networkidle' });
  await page.locator('button', { hasText: 'Start timer' }).click();
  const pill = page.locator('.fr-panel .fr-timer');
  await pill.waitFor();
  assert.match(await pill.innerText(), /Fix the shed door\s*0:0\d/);
  // 25 minutes in: Stop logs them.
  await page.evaluate((k) => /** @type {any} */ (window).seymour.setPref('tasks.timer', { key: k, title: 'Fix the shed door', startedAt: Date.now() - 25 * 60_000 }), task.key);
  await page.locator('.fr-toolbar button', { hasText: 'Stop timer' }).click();
  await page.waitForSelector('.fr-toast:has-text("Logged 25 minutes on Fix the shed door")');
  await pill.waitFor({ state: 'detached' });
  await page.locator('.fr-task-history summary').click();
  await page.waitForSelector('.fr-task-history li:has-text("Time logged: 25 min")');
  // Completed today, by its due date; the stats sheet adds it up.
  await page.locator('button', { hasText: 'Complete' }).first().click();
  await page.goto(served.origin + '/tasks', { waitUntil: 'networkidle' });
  await page.locator('button[aria-label="Tasks’ stats"]').click();
  const sheet = page.locator('dialog[open]', { has: page.locator('#fr-taskstats-title') });
  await sheet.locator('.fr-stat', { hasText: 'Completed' }).locator('dd', { hasText: '1' }).waitFor();
  assert.match(await sheet.locator('.fr-stat', { hasText: 'By their due date' }).innerText(), /100%/);
  assert.match(await sheet.locator('.fr-stat', { hasText: 'Time logged' }).innerText(), /25 min/);
  assert.match(await sheet.locator('.fr-stat', { hasText: 'From posts' }).innerText(), /0 of 1/);
  assert.match(await sheet.locator('section', { hasText: 'Busiest projects' }).innerText(), /Shed\s*1 completed/);
  assert.match(await sheet.locator('section', { hasText: 'Where did my time go' }).innerText(), /Shed\s*25 min/);
  await sheet.locator('[role="radio"]', { hasText: 'The last 30 days' }).click();
  await sheet.locator('[role="radio"][aria-checked="true"]', { hasText: 'The last 30 days' }).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('Tasks: typed in, smart lists with counts, the table and the list, completed with Undo; a task\'s page with its fields, checklist, Blocked by, tags and history', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/tasks');
  await page.waitForSelector('.fr-empty__title:has-text("No tasks yet")');
  const add = async (/** @type {string} */ title) => {
    await page.fill('.fr-task-new input', title);
    await page.locator('.fr-task-new button', { hasText: 'Add' }).click();
    await page.waitForSelector(`.fr-tasks-table a:has-text("${title}")`);
  };
  await add('Order sharpening stones');
  await add('Return the library books');
  await add('Plan the trip');
  // Today's chip makes what's typed due today.
  await page.locator('.fr-chips button', { hasText: 'Today' }).click();
  await page.fill('.fr-task-new input', 'Call the plumber');
  await page.locator('.fr-task-new button', { hasText: 'Add' }).click();
  await page.waitForSelector('.fr-tasks-table a:has-text("Call the plumber")');
  await page.waitForFunction(() => /Today\s*1/.test(document.querySelector('.fr-chips button[aria-pressed="true"]')?.textContent ?? ''));
  assert.match(await page.locator('.fr-head__sub').innerText(), /4 open · 1 due today/);
  // Its page: a date, a time, priority, an estimate, a tag, a checklist, a blocker.
  await page.locator('.fr-chips button', { hasText: 'All open' }).click();
  await page.locator('.fr-tasks-table a', { hasText: 'Order sharpening stones' }).click();
  await page.waitForSelector('.fr-task-page__title');
  const tomorrow = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  await page.fill('input[type="date"][aria-labelledby="fr-task-due"]', tomorrow);
  await page.waitForSelector('.fr-reader__byline:has-text("Tomorrow")');
  await page.fill('input[aria-label="Due time"]', '17:00');
  await page.waitForFunction(() => /Tomorrow \d/.test(document.querySelector('.fr-reader__byline')?.textContent ?? ''));
  await page.locator('[aria-labelledby="fr-task-priority"] button', { hasText: 'High' }).click();
  await page.locator('[aria-labelledby="fr-task-estimate"] button', { hasText: '30 min' }).click();
  await page.fill('input[aria-labelledby="fr-task-tags"]', 'shop, workshop');
  await page.keyboard.press('Enter');
  await page.fill('input[aria-label="A new item on the checklist"]', 'Measure the bench');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.fr-task-subs li:has-text("Measure the bench")');
  await page.fill('input[aria-label="A new item on the checklist"]', 'Pick a grit');
  await page.keyboard.press('Enter');
  // Both in the list before one is ticked (a busy machine redraws it as the second arrives).
  await page.waitForSelector('.fr-task-subs li:has-text("Pick a grit")');
  await page.locator('.fr-task-subs li', { hasText: 'Measure the bench' }).locator('input').check({ timeout: 30_000 });
  await page.selectOption('select[aria-labelledby="fr-task-blocked"]', { label: 'Plan the trip' });
  await page.waitForSelector('.fr-reader__byline .fr-badge:has-text("Blocked")');
  await page.fill('.fr-task-notes', 'The 1000 and 6000 grit');
  await page.locator('.fr-task-page__title').click();
  await page.fill('.fr-task-page__title', 'Order whetstones');
  await page.keyboard.press('Enter');
  await page.waitForSelector('h1:has-text("Order whetstones")');
  // Its note saved while its title is being typed leaves the typing alone (on CI, November 30,
  // the note's save landed after the title was typed and put the old title back).
  const whetstones = decodeURIComponent(new URL(page.url()).pathname.split('/').pop() ?? '');
  await page.fill('.fr-task-page__title', 'Order the whetstones');
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), store.editTask(whetstones, { notes: 'The 1000 and 6000 grit, soon' }, Date.now()));
  await page.waitForFunction(() => /** @type {HTMLTextAreaElement} */ (document.querySelector('.fr-task-notes'))?.value.endsWith('soon'));
  assert.equal(await page.inputValue('.fr-task-page__title'), 'Order the whetstones');
  await page.fill('.fr-task-page__title', 'Order whetstones');
  await page.fill('.fr-task-notes', 'The 1000 and 6000 grit');
  await page.locator('.fr-task-page__title').click();
  await page.locator('.fr-task-history summary').click();
  assert.match(await page.locator('.fr-task-history').innerText(), /Due date set[\s\S]*Made/);
  // Back in the list: its marks; the blocker done wakes it.
  await page.evaluate(() => { history.pushState(null, '', '/tasks'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('.fr-tasks-table tr:has-text("Order whetstones") .fr-badge:has-text("Blocked")');
  assert.match(await page.locator('.fr-tasks-table tr', { hasText: 'Order whetstones' }).innerText(), /!!![\s\S]*Order whetstones 1\/2[\s\S]*Tomorrow \d+:00 [AP]M[\s\S]*High/);
  await page.locator('.fr-tasks-table tr', { hasText: 'Plan the trip' }).locator('input[type="checkbox"]').check();
  await page.waitForSelector('[role="status"]:has-text("Completed Plan the trip")');
  await page.waitForFunction(() => !document.querySelector('.fr-tasks-table tr .fr-badge'));
  await page.waitForFunction(() => document.querySelectorAll('.fr-tasks-table tbody tr').length === 3, null, { timeout: 5000 });
  await page.locator('[role="status"] button', { hasText: 'Undo' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-tasks-table tbody tr').length === 4);
  // The list, grouped by when they're due; a tag to filter by.
  await page.locator('.fr-seg button[aria-label="List"]').click();
  await page.waitForSelector('.fr-task-list h2:has-text("Today")');
  assert.deepEqual((await entries(page, '.fr-task-list h2')).map((s) => s.toLowerCase()), ['today 1', 'tomorrow 1', 'no date 2']);
  await page.selectOption('select[aria-label="Tags"]', { label: '#shop' });
  await page.waitForFunction(() => document.querySelectorAll('.fr-task-list .fr-rows__row').length === 1);
  // Delete, with Undo.
  await page.locator('.fr-task-list a', { hasText: 'Order whetstones' }).click();
  await page.locator('button', { hasText: 'Delete' }).click();
  await page.waitForSelector('[role="status"]:has-text("Moved Order whetstones to the Trash")');
  await page.locator('[role="status"] button', { hasText: 'Undo' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-task-list .fr-rows__row').length === 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Bills: an amount typed in quick add is a chip and goes on the task, beside its title; its page reads it back a month and a year, takes a new one and says when it isn\'t one; Home\'s Bills due lists it with the total', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/tasks');
  await page.waitForSelector('.fr-empty__title:has-text("No tasks yet")');
  await page.fill('.fr-task-new input', 'Netflix $15.49 every month');
  await page.waitForSelector('.fr-task-new__found .fr-chip--amount:text-is("$15.49")');
  await page.keyboard.press('Enter');
  const title = page.locator('.fr-table__title, .fr-rows__title').filter({ hasText: 'Netflix' });
  await title.locator('.fr-task__amount:text-is("$15.49")').waitFor();
  // Its page: the amount, and what it comes to.
  await title.locator('a', { hasText: 'Netflix' }).click();
  const box = page.locator('input[aria-labelledby="fr-task-amount"]');
  await page.waitForFunction(() => /** @type {HTMLInputElement | null} */ (document.querySelector('input[aria-labelledby="fr-task-amount"]'))?.value === '15.49');
  assert.equal(await page.locator('select[aria-label="Currency"]').inputValue(), 'USD');
  await page.locator('.fr-amount .fr-hint:text-is("About $15.49 a month, $185.88 a year")').waitFor();
  // Not an amount: said, and nothing saved.
  await box.fill('a lot');
  await box.press('Enter');
  await page.locator('#fr-task-amount-wrong').waitFor();
  await box.fill('17.99');
  await box.press('Enter');
  await page.locator('.fr-amount .fr-hint:text-is("About $17.99 a month, $215.88 a year")').waitFor();
  assert.equal(await page.locator('#fr-task-amount-wrong').count(), 0);
  // Tasks' Bills list: its totals; paid, the next one made with the same amount, and what was paid this month.
  await page.evaluate(() => { history.pushState(null, '', '/tasks'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('.fr-chips button', { hasText: 'Bills' }).click();
  await page.waitForSelector('.fr-bills__totals:text-is("Repeating bills: about $17.99 a month, $215.88 a year")');
  await page.locator('input[aria-label="Complete Netflix"]').first().click();
  await page.waitForSelector('.fr-bills__totals:text-is("Repeating bills: about $17.99 a month, $215.88 a year · Paid this month: $17.99")');
  // Home's Bills due.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('home.layout', [{ id: 'bills', type: 'bills', on: true, size: 1 }]));
  await page.evaluate(() => { history.pushState(null, '', '/home'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('.fr-wrow:has-text("Netflix") .fr-rows__meta:has-text("$17.99")');
  await page.waitForSelector('.fr-bills__sum:text-is("Next 30 days: $17.99 · repeating, about $17.99 a month")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Gentle habits: a task made a habit on its page; checked off in a list, today is done and it stays open; the Habits list marks days, a skip or a rest lowers the week\'s target; a break and back', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/tasks');
  await page.waitForSelector('.fr-empty__title:has-text("No tasks yet")');
  await page.fill('.fr-task-new input', 'Walk');
  await page.keyboard.press('Enter');
  const title = page.locator('.fr-table__title, .fr-rows__title').filter({ hasText: 'Walk' });
  await title.locator('a', { hasText: 'Walk' }).click();
  await page.locator('select[aria-labelledby="fr-task-habit"]').selectOption('3');
  await page.locator('.fr-task-field a', { hasText: 'See your habits' }).click();
  // The Habits list, opened by the link.
  const card = page.locator('.fr-habit').filter({ hasText: 'Walk' });
  await card.locator('.fr-habit__now:text-is("0 of 3 this week")').waitFor();
  assert.equal(await page.locator('.fr-chips button[aria-pressed="true"]', { hasText: 'Habits' }).count(), 1);
  // Checked off in the Open list: today done, and it's still open.
  await page.locator('.fr-chips button', { hasText: 'Open' }).first().click();
  await title.locator('.fr-chip:text-is("3× a week")').waitFor();
  await page.locator('input[aria-label="Complete Walk"]').first().click();
  await page.waitForSelector('.fr-toast:has-text("Walk: done today")');
  await page.locator('.fr-chips button', { hasText: 'Habits' }).click();
  await card.locator('.fr-habit__now:text-is("1 of 3 this week")').waitFor();
  assert.equal(await card.locator('.fr-habit__day.is-today.is-done').count(), 1);
  // Today a rest day instead: the week's target is one less.
  await card.locator('button', { hasText: 'Rest day' }).click();
  await card.locator('.fr-habit__now:text-is("0 of 2 this week")').waitFor();
  assert.match(String(await card.locator('.fr-habit__day.is-today').getAttribute('aria-label')), /: rest day$/);
  await card.locator('button', { hasText: 'Done today' }).click();
  await card.locator('.fr-habit__now:text-is("1 of 3 this week")').waitFor();
  await card.locator('.fr-hint:text-is("Your first week. How it’s going shows once it’s over.")').waitFor();
  // A break, and back.
  await card.locator('button', { hasText: 'Take a break' }).click();
  await card.locator('.fr-hint:text-is("On a break. Weeks on a break don’t count.")').waitFor();
  assert.equal(await card.locator('.fr-habit__week').count(), 0);
  await card.locator('button', { hasText: 'Back from the break' }).click();
  await card.locator('.fr-habit__now:text-is("1 of 3 this week")').waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('Today\'s briefing: what\'s new by category, today\'s tasks and events, an end; Done marks them read, says so for the day with Undo, and what\'s new since is still there', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('home.layout', [{ id: 'briefing', type: 'briefing', on: true, size: 2 }]));
  const w = page.locator('.fr-brief');
  await w.locator('.fr-brief__end:text-is("That’s today’s briefing.")').waitFor();
  assert.deepEqual(await w.locator('.fr-brief__head').allInnerTexts(), ['ASTRONOMY', 'ARTICLES']);
  assert.deepEqual(await w.locator('.fr-wrow__title').allInnerTexts(), ['Seeing the Ring Nebula', 'Choosing an eyepiece', 'On short sentences']);
  await w.locator('.fr-brief__today:text-is("No tasks for today · Nothing on today")').waitFor();
  await w.locator('button', { hasText: 'Done: mark these read' }).click();
  await w.locator('.fr-brief__end:text-is("You’ve read today’s briefing. There’s a new one tomorrow.")').waitFor();
  const unread = () => page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('home.briefing', { since: 0, each: 9, limit: 20 }).then((/** @type {any[]} */ r) => r.length), null);
  assert.equal(await unread(), 0, 'the three are read');
  // Undo: unread again, and the briefing is back.
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await w.locator('.fr-wrow__title', { hasText: 'On short sentences' }).waitFor();
  assert.equal(await unread(), 3);
  await w.locator('button', { hasText: 'Done: mark these read' }).click();
  await w.locator('button', { hasText: 'What’s new since' }).click();
  await w.locator('.fr-wempty:text-is("Nothing new to read since the last one.")').waitFor();
  assert.deepEqual(errors, []);
  await context.close();
});

test('Something that expires: a passport makes a task due nine months before, said in its notes, and an all-day event on the day; a warranty needs a name and a month ahead', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/tasks');
  await page.waitForSelector('.fr-empty__title:has-text("No tasks yet")');
  const form = page.locator('dialog[aria-labelledby="fr-expireform-title"]');
  const field = (/** @type {string} */ label) => form.locator(`label:has(> .fr-label:text-is("${label}"))`);
  const inMonths = (/** @type {number} */ n) => page.evaluate((k) => { const d = new Date(); d.setMonth(d.getMonth() + k, 15); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-15`; }, n);
  const startOf = (/** @type {string} */ v) => page.evaluate((x) => { const [y, m, d] = x.split('-').map(Number); return new Date(y, m - 1, d).getTime(); }, v);
  await page.locator('.fr-head button', { hasText: 'Something that expires' }).click();
  assert.equal(await field('Start on it').locator('select').inputValue(), '9m', 'a passport: nine months ahead');
  const ends = await inMonths(12);
  await field('It expires on').locator('input').fill(ends);
  await form.locator('button[type="submit"]').click();
  await page.waitForSelector('.fr-toast:has-text("Added. The task is due")');
  const title = page.locator('.fr-table__title, .fr-rows__title').filter({ hasText: 'Renew your passport' });
  await title.locator('a').click();
  await page.waitForFunction(() => /^\/tasks\/./.test(location.pathname));
  const key = decodeURIComponent(await page.evaluate(() => location.pathname.split('/').pop() ?? ''));
  const x = await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('tasks.item', { key: k }), key);
  assert.equal(x.dueAt, await startOf(await inMonths(3)), 'nine months before');
  assert.match(x.notes, /^It expires \w+day, \w+ 15, \d{4}\.$/);
  const ev = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('events.list', { lo: 0, hi: Date.now() + 800 * 86_400_000, limit: 10 }));
  const day = ends.split('-').map(Number);
  assert.deepEqual(ev.filter((/** @type {any} */ e) => e.title === 'Your passport expires').map((/** @type {any} */ e) => [e.allDay, e.startsAt]), [[1, Date.UTC(day[0], day[1] - 1, day[2])]]);
  // A warranty: a name is needed, and it's a month ahead.
  await page.evaluate(() => { history.pushState(null, '', '/tasks'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('.fr-head button', { hasText: 'Something that expires' }).click();
  await field('What it is').locator('select').selectOption('warranty');
  assert.equal(await field('Start on it').locator('select').inputValue(), '1m');
  await field('The warranty ends on').locator('input').fill(await inMonths(6));
  assert.equal(await form.locator('button[type="submit"]').isDisabled(), true, 'no name yet');
  await field('Name').locator('input').fill('The laptop');
  await form.locator('input[type="checkbox"]').uncheck();
  await form.locator('button[type="submit"]').click();
  await page.locator('.fr-table__title, .fr-rows__title').filter({ hasText: 'Check The laptop before its warranty ends' }).waitFor();
  const after = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('events.list', { lo: 0, hi: Date.now() + 800 * 86_400_000, limit: 10 }));
  assert.equal(after.filter((/** @type {any} */ e) => /warranty/.test(e.title)).length, 0, 'not in Events when unticked');
  assert.deepEqual(errors, []);
  await context.close();
});

test('A free trial: from Tasks, what it is, when it ends, what it costs after and how to cancel make a task to keep or cancel it two days before, with the amount and the link; one ending tomorrow is due today', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/tasks');
  await page.waitForSelector('.fr-empty__title:has-text("No tasks yet")');
  const dayIn = (/** @type {number} */ n) => page.evaluate((k) => { const d = new Date(); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, n);
  const startOf = (/** @type {string} */ v) => page.evaluate((x) => { const [y, m, d] = x.split('-').map(Number); return new Date(y, m - 1, d).getTime(); }, v);
  const fill = async (/** @type {string} */ name, /** @type {string} */ ends, /** @type {string} */ cost, /** @type {string} */ cancel) => {
    await page.locator('.fr-head button', { hasText: 'Add a free trial' }).click();
    const form = page.locator('dialog[aria-labelledby="fr-trialform-title"]');
    await form.locator('label:has(> .fr-label:text-is("What it is")) input').fill(name);
    await form.locator('label:has(> .fr-label:text-is("The free trial ends")) input').fill(ends);
    if (cost) await form.locator('label:has(> .fr-label:text-is("Then it costs")) input').fill(cost);
    if (cancel) await form.locator('label:has(> .fr-label:text-is("How to cancel")) input').fill(cancel);
    await form.locator('button[type="submit"]').click();
  };
  const ends = await dayIn(10);
  await fill('Paramount+', ends, '7.99', 'https://example.org/cancel');
  await page.waitForSelector('.fr-toast:has-text("A task to keep or cancel it is due")');
  const title = page.locator('.fr-table__title, .fr-rows__title').filter({ hasText: 'Keep or cancel Paramount+' });
  await title.locator('.fr-task__amount:text-is("$7.99")').waitFor();
  await title.locator('a').click();
  await page.waitForFunction(() => /^\/tasks\/./.test(location.pathname));
  const key = decodeURIComponent(await page.evaluate(() => location.pathname.split('/').pop() ?? ''));
  const x = await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('tasks.item', { key: k }), key);
  assert.equal(x.dueAt, (await startOf(ends)) - 2 * 86_400_000, 'two days before it ends');
  assert.deepEqual([x.amount, x.currency, x.repeat], [799, 'USD', null]);
  assert.match(x.notes, /^The free trial ends \w+day, \w+ \d+\. After that it’s \$7\.99 a month\.$/);
  await page.locator('.fr-task-links a', { hasText: 'Cancel Paramount+' }).waitFor();
  assert.equal(await page.locator('.fr-task-links a', { hasText: 'Cancel Paramount+' }).getAttribute('href'), 'https://example.org/cancel');
  // Ending tomorrow: due today, not before it.
  await page.evaluate(() => { history.pushState(null, '', '/tasks'); dispatchEvent(new PopStateEvent('popstate')); });
  await fill('A news site', await dayIn(1), '', '');
  await page.waitForSelector('.fr-toast:has-text("A task to keep or cancel it is due Today")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Tasks quick add, repeats and reminders: plain words to chips, a custom repeat read back, the next made when one is done, a reminder with Snooze', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/tasks');
  await page.waitForSelector('.fr-empty__title:has-text("No tasks yet")');
  // The New direction tab's example, each part a chip before Enter.
  await page.fill('.fr-task-new input', 'Order sharpening stones Friday 5pm !high #shop ~20m @Workshop every month');
  await page.waitForSelector('.fr-task-new__found .fr-chip--project');
  assert.deepEqual(await entries(page, '.fr-task-new__found .fr-chip'), [`${await page.evaluate(() => { const d = new Date(); const ahead = (5 - d.getDay() + 7) % 7; d.setDate(d.getDate() + ahead); return ahead === 0 ? 'Today' : ahead === 1 ? 'Tomorrow' : new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).format(d); })} 5:00 PM`,
    'Every month', 'High', '#shop', '20 min', '@Workshop']);
  await page.keyboard.press('Enter');
  await page.waitForSelector('.fr-tasks-table a:has-text("Order sharpening stones")');
  const row = await page.locator('.fr-tasks-table tr', { hasText: 'Order sharpening stones' }).innerText();
  assert.match(row, /Workshop/);
  assert.match(row, /High/);
  // Its page: the repeat read back with its next dates; made custom (every 2 weeks on Monday and Friday), then from completion.
  await page.locator('.fr-tasks-table a', { hasText: 'Order sharpening stones' }).click();
  await page.waitForSelector('.fr-task-repeat .fr-setrow__help:has-text("Every month")');
  assert.match(await page.locator('.fr-task-repeat .fr-setrow__help').innerText(), /Every month\. Next: \w{3}, \w{3} \d+, /);
  await page.waitForFunction(() => /** @type {HTMLInputElement | null} */ (document.querySelector('input[aria-labelledby="fr-task-tags"]'))?.value === 'shop');
  await page.selectOption('select[aria-labelledby="fr-task-repeat"]', 'custom');
  // Each change read back before the next, as a person would see it (CI's slower runners).
  await page.selectOption('select[aria-label="How often"]', 'WEEKLY');
  await page.waitForSelector('.fr-task-repeat .fr-setrow__help:has-text("Every week on Friday")');
  await page.fill('.fr-task-custom input[type="number"]', '2');
  await page.locator('.fr-task-custom input[type="number"]').blur();
  await page.waitForSelector('.fr-task-repeat .fr-setrow__help:has-text("Every 2 weeks on Friday")');
  await page.locator('[aria-label="On these days"] button', { hasText: 'Mon' }).click();
  await page.waitForSelector('.fr-task-repeat .fr-setrow__help:has-text("Every 2 weeks on Monday and Friday")');
  await page.locator('.fr-task-repeat label', { hasText: 'From when it’s done' }).locator('input').check();
  await page.waitForSelector('.fr-task-repeat .fr-setrow__help:has-text("counted from when it’s done")');
  await page.selectOption('select[aria-labelledby="fr-task-repeat"]', 'weekly');
  await page.waitForSelector('.fr-task-repeat .fr-setrow__help:has-text("Every week, counted from when it’s done")');
  // A checklist item, so the next one has it open again.
  await page.fill('input[aria-label="A new item on the checklist"]', 'Check the grit');
  await page.keyboard.press('Enter');
  await page.locator('.fr-task-subs li', { hasText: 'Check the grit' }).locator('input').check();
  // Done: the next is made a week on, with its tag and its checklist open.
  await page.locator('.fr-task-page button', { hasText: 'Complete' }).first().click();
  await page.waitForSelector('[role="status"]:has-text("Completed Order sharpening stones; the next is due")');
  await page.evaluate(() => { history.pushState(null, '', '/tasks'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('.fr-tasks-table a:has-text("Order sharpening stones")');
  assert.match(await page.locator('.fr-tasks-table tr', { hasText: 'Order sharpening stones' }).innerText(), /0\/1/);
  await page.locator('.fr-chips button', { hasText: 'Completed' }).click();
  await page.waitForSelector('.fr-tasks-table tr:has-text("Order sharpening stones")');
  await page.locator('.fr-chips button', { hasText: 'All open' }).click();
  // A reminder: due in five minutes, reminded ten minutes before; Snooze moves it an hour and keeps the first due time.
  await page.fill('.fr-task-new input', `Call the plumber at ${await page.evaluate(() => { const d = new Date(Date.now() + 5 * 60_000); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; })}`);
  await page.keyboard.press('Enter');
  await page.locator('.fr-tasks-table a', { hasText: 'Call the plumber' }).click();
  await page.selectOption('select[aria-labelledby="fr-task-remind"]', '10');
  await page.waitForSelector('.fr-chip:has-text("10 minutes before")');
  await page.waitForSelector('[role="status"]:has-text("Due at")', { timeout: 45_000 });
  await page.locator('[role="status"] button', { hasText: 'An hour later' }).click();
  await page.waitForSelector('.fr-hint:has-text("First due")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Projects: added, its page with sections, defaults, a parent, progress rolled up; the Board and Calendar; a template with its question; Convert to project; Delete with Undo', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/projects');
  await page.waitForSelector('.fr-empty__title:has-text("No projects yet")');
  await page.locator('.fr-head button', { hasText: 'New project' }).click();
  await page.fill('dialog[open] label:has-text("The project’s name") input', 'Home lab');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('.fr-project-page .fr-task-page__title');
  // Sections, a default tag and priority, then tasks into them.
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), store.addTag({ name: 'nas', now: NOW }).changes);
  for (const name of ['Backups', 'Network']) {
    await page.fill('input[aria-label="A new section"]', name);
    await page.keyboard.press('Enter');
    await page.waitForSelector(`.fr-chip:has-text("${name}")`);
  }
  await page.selectOption('select[aria-label="Their priority"]', { label: 'Medium' });
  await page.selectOption('select[aria-label="Their tag"]', { label: '#nas' });
  await page.locator('.fr-colors button').nth(5).click();
  for (const [title, section] of [['Test a restore', 'Backups'], ['Label the cables', 'Network'], ['Buy a UPS', '']]) {
    await page.fill('input[aria-label="A new task in this project"]', title);
    await page.selectOption('select[aria-label="In the section"]', section ? { label: section } : { value: '' });
    await page.locator('form:has(input[aria-label="A new task in this project"]) button', { hasText: 'Add' }).click();
    await page.waitForSelector(`.fr-project-page .fr-rows a:has-text("${title}")`);
  }
  assert.deepEqual((await entries(page, '.fr-project-page h3')).map((s) => s.toLowerCase()), ['backups 1', 'network 1', 'no section 1']);
  await page.locator('.fr-project-page .fr-rows li', { hasText: 'Test a restore' }).locator('input[type="checkbox"]').check();
  await page.waitForSelector('.fr-reader__byline:has-text("1 of 3 done")');
  // Its Board, by section: moved with the card's own control.
  await page.locator('.fr-project-page button', { hasText: 'Board' }).click();
  await page.selectOption('select[aria-label="Move Buy a UPS to"]', { label: 'Network' });
  await page.waitForFunction(() => /Network\s*2/i.test(document.querySelector('#fr-board-Network')?.textContent ?? ''));
  // A project inside it: its progress rolls up.
  const homeLab = await page.evaluate(() => decodeURIComponent(location.pathname.split('/').pop() ?? ''));
  await page.evaluate(() => { history.pushState(null, '', '/projects'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('.fr-head button', { hasText: 'New project' }).click();
  await page.fill('dialog[open] label:has-text("The project’s name") input', 'NAS rebuild');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('.fr-project-page input[value="NAS rebuild"], .fr-project-page .fr-task-page__title');
  await page.selectOption('select[aria-labelledby="fr-project-parent"]', { label: 'Home lab' });
  await page.waitForSelector('a:has-text("Part of Home lab")');
  await page.fill('input[aria-label="A new task in this project"]', 'Order drives');
  await page.locator('form:has(input[aria-label="A new task in this project"]) button', { hasText: 'Add' }).click();
  await page.waitForSelector('.fr-project-page .fr-rows a:has-text("Order drives")');
  await page.evaluate(() => { history.pushState(null, '', '/projects'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('.fr-projects-table tr.is-inner:has-text("NAS rebuild")');
  assert.match(await page.locator('.fr-projects-table tr', { hasText: 'Home lab' }).innerText(), /Home lab[\s\S]*2[\s\S]*25%[\s\S]*Active/);
  // Save Home lab as a template, then make a project from it, its question asked.
  await page.locator('.fr-projects-table a', { hasText: 'Home lab' }).click();
  await page.waitForSelector('.fr-project-page');
  assert.match(await page.locator('.fr-project-page .fr-rows li', { hasText: 'Label the cables' }).innerText(), /Label the cables/);
  const label = await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('projects.tasks', { key: k }).then((/** @type {any[]} */ r) => r.find((x) => x.title === 'Label the cables')), homeLab);
  assert.deepEqual([label.priority, label.tags], [2, 'nas'], 'its defaults: Medium, #nas');
  await page.fill('.fr-task-page__title', 'Lab at {place}');
  await page.keyboard.press('Enter');
  // The new name in the library before the template is made from it (a busy machine is slow to save).
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('projects.item', { key: k }).then((/** @type {any} */ x) => x?.name === 'Lab at {place}'), homeLab);
  await page.locator('button', { hasText: 'Save as a template' }).click();
  await page.waitForSelector('[role="status"]:has-text("as a template")');
  await page.evaluate(() => { history.pushState(null, '', '/projects'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('.fr-head button', { hasText: 'New project' }).click();
  await page.locator('dialog[open] label:has-text("From a template") select').selectOption({ label: 'From the template Lab at {place}' });
  await page.fill('dialog[open] label:has-text("place") input', 'the cabin');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForSelector('.fr-project-page .fr-rows a:has-text("Label the cables")');
  assert.equal(await page.inputValue('.fr-task-page__title'), 'Lab at the cabin');
  assert.deepEqual(await entries(page, '.fr-project-page .fr-chip'), ['Backups', 'Network']);
  // Tasks' Board and Calendar.
  await page.evaluate(() => { history.pushState(null, '', '/tasks'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('.fr-seg button[aria-label="Board"]').click();
  await page.waitForSelector('#fr-board-Done');
  await page.locator('.fr-board__card', { hasText: 'Order drives' }).locator('select').selectOption('Doing');
  await page.waitForFunction(() => /Doing\s*1/.test(document.querySelector('#fr-board-Doing')?.textContent ?? ''));
  assert.match(await page.locator('#fr-board-Done').innerText(), /Done\s*1/i);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), store.addTask({ title: 'Renew the domain', dueAt: Date.now(), now: NOW }).changes);
  await page.locator('.fr-seg button[aria-label="Calendar"]').click();
  await page.waitForSelector('.fr-cal__day.is-today .fr-cal__task:has-text("Renew the domain")');
  // Convert to project: a task with a checklist becomes a project of its name.
  await page.locator('.fr-cal__task', { hasText: 'Renew the domain' }).click();
  await page.fill('input[aria-label="A new item on the checklist"]', 'Check the registrar');
  await page.keyboard.press('Enter');
  await page.locator('button', { hasText: 'Convert to project' }).click();
  await page.waitForSelector('.fr-project-page .fr-rows a:has-text("Check the registrar")');
  assert.equal(await page.inputValue('.fr-task-page__title'), 'Renew the domain');
  // Delete, with Undo: its tasks go and come back with it.
  await page.locator('.fr-project-page button', { hasText: 'Delete' }).click();
  await page.waitForSelector('[role="status"]:has-text("Moved Renew the domain and its tasks to the Trash")');
  await page.locator('[role="status"] button', { hasText: 'Undo' }).click();
  await page.waitForSelector('.fr-projects-table a:has-text("Renew the domain")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Tasks from everything: Add Task on an article, an event and a highlight; a source\'s rule; pasted lines; Focus, Timeline and Today planning; export and import; Weekly review', { skip: notIn('firefox', 'a made-up paste event carries no text in Firefox'), timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  const club = await store.followSource({ section: 'Events', kind: 'Calendar', name: 'Astronomy club', address: 'https://club.example/cal.ics', format: 'iCal', now: NOW });
  const night = await store.storeFetched({ key: club.key, section: 'Events' }, { externalId: 'e9', title: 'Star party', publishedAt: NOW, details: { StartsAt: NOW + 3 * 86_400_000 } }, NOW);
  const mark = store.addMoment({ kind: 'Highlight', itemKey: seed.keys.a1, quote: 'Bring a red flashlight', now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...club.changes, night.change, ...mark.changes]);
  // An article: Add Task, then its status with Add another.
  await page.evaluate((k) => { history.pushState(null, '', `/articles/item/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, seed.keys.a1);
  await page.locator('.fr-reader button', { hasText: 'Add Task' }).first().click();
  await page.waitForSelector('[role="status"]:has-text("Added the task Read: Seeing the Ring Nebula")');
  await page.waitForSelector('.fr-reader a:has-text("Task: To do")');
  // A highlight: a task keeping its words.
  await page.locator('button[aria-label="Make a task of this highlight"]').click();
  await page.waitForSelector('[role="status"]:has-text("Added the task Bring a red flashlight")');
  // An event: Prepare for, due the day before.
  await page.evaluate((k) => { history.pushState(null, '', `/events/item/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, night.key);
  await page.locator('button', { hasText: 'Add Task' }).click();
  await page.waitForSelector('[role="status"]:has-text("Added the task Prepare for Star party")');
  // Tasks: what they were made from; Read done offers to mark the article read.
  await page.evaluate(() => { history.pushState(null, '', '/tasks'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('.fr-chips button', { hasText: 'From posts' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-tasks-table tbody tr').length === 3);
  const prepare = await page.locator('.fr-tasks-table tr', { hasText: 'Prepare for Star party' }).innerText();
  // Due the day before the event (which starts three days after NOW), said as Today or Tomorrow when it's that close: a run
  // that crosses midnight after NOW is read has that day one nearer than when the test began.
  const due = await page.evaluate((now) => {
    const d = new Date(now + 2 * 86_400_000); d.setHours(0, 0, 0, 0);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const days = Math.round((d.getTime() - today.getTime()) / 86_400_000);
    return days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : String(d.getDate());
  }, NOW);
  assert.match(prepare, new RegExp(due));
  await page.locator('.fr-tasks-table a', { hasText: 'Bring a red flashlight' }).click();
  await page.waitForSelector('.fr-moment__quote:has-text("Bring a red flashlight")');
  await page.evaluate(() => { history.pushState(null, '', '/tasks'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('.fr-tasks-table tr', { hasText: 'Read: Seeing the Ring Nebula' }).locator('input[type="checkbox"]').check();
  await page.locator('[role="status"] button', { hasText: 'Mark the article read' }).click();
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('articles.item', { key: k }).then((/** @type {any} */ a) => Boolean(a?.readAt)), seed.keys.a1);
  // Lines pasted in at once: a task each.
  await page.locator('.fr-chips button', { hasText: 'All open' }).click();
  await page.focus('.fr-task-new input');
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', '- Sweep the shop\n- Oil the saw tomorrow\n- Sharpen chisels ~30m');
    document.querySelector('.fr-task-new input')?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await page.waitForSelector('[role="status"]:has-text("Added 3 tasks, one for each line")');
  await page.waitForSelector('.fr-tasks-table a:has-text("Oil the saw")');
  // Today planning: pull one in; the time it adds up to.
  await page.locator('.fr-chips button', { hasText: 'Today' }).click();
  await page.locator('.fr-today-plan button', { hasText: 'Plan today' }).click();
  await page.locator('[aria-label="Tasks to do today too"] li', { hasText: 'Sharpen chisels' }).locator('button').click();
  await page.waitForSelector('.fr-today-plan:has-text("30 min planned")');
  // Focus and Timeline.
  await page.locator('.fr-seg button[aria-label="Focus"]').click();
  await page.waitForSelector('.fr-focus__title');
  const first = await page.locator('.fr-focus__title').innerText();
  await page.locator('.fr-focus button', { hasText: 'Skip for now' }).click();
  await page.waitForFunction((f) => document.querySelector('.fr-focus__title')?.textContent !== f, first);
  await page.locator('.fr-seg button[aria-label="Timeline"]').click();
  await page.waitForSelector('.fr-timeline__row:has-text("Oil the saw")');
  // Export as Markdown; import a Todoist file.
  await page.locator('.fr-seg button[aria-label="Table"]').click();
  await page.locator('.fr-menu summary', { hasText: 'More' }).click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('.fr-menu__item', { hasText: 'As Markdown' }).click()]);
  const md = await (await file.createReadStream()).toArray().then((b) => Buffer.concat(b).toString('utf8'));
  assert.match(md, /^# Tasks\n\n## No project\n\n- \[ \] /);
  assert.match(md, /- \[x\] Read: Seeing the Ring Nebula/);
  await page.locator('.fr-menu summary', { hasText: 'More' }).click();
  await page.setInputFiles('.fr-menu input[type="file"]', { name: 'Weekend_project.csv', mimeType: 'text/csv',
    buffer: Buffer.from('TYPE,CONTENT,DESCRIPTION,PRIORITY,INDENT,AUTHOR,RESPONSIBLE,DATE,DATE_LANG,TIMEZONE\ntask,Buy lumber @shop,,4,1,Me,,,en,\ntask,Cut to size,,1,2,Me,,,en,\n') });
  // Import opens the same preview as Settings → Import and export.
  await page.waitForSelector('dialog[open] h2:has-text("Bring in from Todoist")');
  await page.locator('dialog[open] button', { hasText: 'Bring it in' }).click();
  await page.waitForSelector('dialog[open] :text("Brought in 2 tasks.")');
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();
  await page.locator('.fr-chips button', { hasText: 'All open' }).click();
  await page.waitForSelector('.fr-tasks-table tr:has-text("Buy lumber"):has-text("Weekend project")');
  assert.match(await page.locator('.fr-tasks-table tr', { hasText: 'Buy lumber' }).innerText(), /0\/1/);
  // Weekly review.
  await page.locator('.fr-menu summary', { hasText: 'More' }).click();
  await page.locator('.fr-menu__item', { hasText: 'Weekly review' }).click();
  await page.waitForSelector('#fr-review-idle:has-text("1 project with nothing scheduled next")');
  // A source's rule: a task of each new post.
  await page.evaluate((k) => { history.pushState(null, '', `/articles/source/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, seed.keys.blog);
  await page.locator('.fr-setrow', { hasText: 'Make a task of each new post' }).locator('input').check();
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('source.page', { key: k }).then((/** @type {any} */ s) => JSON.parse(s?.rules ?? '{}').taskEach === true), seed.keys.blog);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Tasks settings: the count beside it, the week\'s first day, a default reminder, overdue moved to today, the weekly review', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/tasks');
  const set = (/** @type {string} */ k, /** @type {any} */ v) => page.evaluate(([key, value]) => /** @type {any} */ (window).seymour.library.change([
    { o: 'put', t: 'Settings', k: key, v: { SettingValue: JSON.stringify(value), CreatedAt: Date.now() } }, { o: 'set', t: 'Settings', k: key, v: { SettingValue: JSON.stringify(value) } }]), [k, v]);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const late = store.addTask({ title: 'Return the library books', dueAt: today.getTime() - 2 * 86_400_000 + 15 * 3600_000, dueHasTime: true, now: NOW });
  const due = store.addTask({ title: 'Call the plumber', dueAt: today.getTime() + 3600_000, now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...late.changes, ...due.changes]);
  const count = () => page.evaluate(() => /** @type {any} */ (window).seymour.library.query('panel.sectionCounts', { now: Date.now(), todayEnd: new Date().setHours(24, 0, 0, 0) }).then((/** @type {any[]} */ r) => r.find((x) => x.section === 'tasks')?.count ?? 0));
  assert.equal(await count(), 2);
  await set('tasks.badge', 'overdue');
  assert.equal(await count(), 1);
  await set('tasks.badge', 'none');
  assert.equal(await count(), 0);
  // The week starts on Monday: the Calendar's first column.
  await set('tasks.weekStart', 1);
  await page.locator('.fr-seg button[aria-label="Calendar"]').click();
  await page.waitForFunction(() => /^Mon/.test(document.querySelector('.fr-cal__dow')?.textContent ?? ''));
  await page.locator('.fr-seg button[aria-label="Table"]').click();
  // A default reminder on each new task with a due date.
  await set('tasks.defaultReminder', 60);
  await page.fill('.fr-task-new input', 'Pay rent tomorrow 9am');
  await page.waitForSelector('.fr-task-new__found .fr-chip');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.fr-tasks-table a:has-text("Pay rent")', { timeout: 30_000 });
  await page.locator('.fr-tasks-table a', { hasText: 'Pay rent' }).click();
  await page.waitForSelector('.fr-chip:has-text("An hour before")');
  // Overdue moves to today, its first due date kept.
  await set('tasks.overdue', 'today');
  await page.evaluate(() => { history.pushState(null, '', '/tasks'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForFunction(() => /Today 3:00 PM/.test(document.querySelector('.fr-tasks-table tr:has(a[href*="tasks/"])')?.textContent ?? '') || [...document.querySelectorAll('.fr-tasks-table tr')].some((r) => /Return the library books[\s\S]*Today 3:00 PM/.test(r.textContent ?? '')));
  await page.locator('.fr-tasks-table a', { hasText: 'Return the library books' }).click();
  await page.waitForSelector('.fr-hint:has-text("First due")');
  // The weekly review opens Tasks on the week's first day.
  await set('tasks.weekStart', new Date().getDay());
  await set('tasks.weeklyReview', true);
  await page.evaluate(() => { history.pushState(null, '', '/settings'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.evaluate(() => { history.pushState(null, '', '/tasks'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('#fr-review');
  assert.deepEqual(errors, []);
  await context.close();
});

test('An event: Share as text copies what, when and where with its page; a canceled one offers to drop the tasks made from it, with Undo', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/events');
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const go = (/** @type {string} */ path) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (/** @type {string} */ x) => { /** @type {any} */ (window).__copied = x; } }, configurable: true });
  });
  const at = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 3); d.setHours(19, 0, 0, 0); return d.getTime(); });
  const talk = await store.addEvent({ title: 'Book talk', startsAt: at, endsAt: null, allDay: false, zone: null, place: 'Main Library', summary: null, recurrence: null, url: null, uid: null, now: NOW });
  const cal = await store.followSource({ section: 'Events', kind: 'Calendar', name: 'Parkside Library', address: 'https://library.example/events.ics', format: 'iCal', now: NOW });
  const off = await store.storeFetched({ key: cal.key, section: 'Events' }, { externalId: 'gone1', title: 'Poetry night', publishedAt: NOW, details: { StartsAt: at, Status: 'Canceled' } }, NOW);
  const prep = store.addTask({ title: 'Print the poems', fromItemKey: off.key, now: NOW });
  await lib('change', [...talk.changes, ...cal.changes, off.change, ...prep.changes]);
  await lib('eventDates', [{ item: talk.key, dates: [[at, null]] }, { item: off.key, dates: [[at, null]] }]);
  await go(`/events/item/${encodeURIComponent(talk.key)}?at=${at}`);
  await page.locator('button', { hasText: 'Share as text' }).click();
  await page.waitForSelector('.fr-toast:has-text("Copied: what it is, when and where")');
  const copied = await page.evaluate(() => /** @type {any} */ (window).__copied);
  assert.match(copied, /^Book talk\n\w{3}, \w{3} \d+ · 7:00 PM · Main Library$/);
  // Canceled: its open task, dropped with Undo.
  await go(`/events/item/${encodeURIComponent(off.key)}?at=${at}`);
  await page.waitForSelector('.fr-event-tasks:has-text("Its task is still open: Print the poems.")');
  await page.locator('.fr-event-tasks button', { hasText: 'Drop it' }).click();
  await page.waitForSelector('.fr-toast:has-text("Dropped 1 task")');
  await page.waitForFunction(() => !document.querySelector('.fr-event-tasks'));
  assert.equal((await lib('query', 'tasks.item', { key: prep.key })).status, 'Dropped');
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await page.waitForSelector('.fr-event-tasks');
  assert.equal((await lib('query', 'tasks.item', { key: prep.key })).status, 'Open');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Quick wins: tasks over two weeks old go to Someday with Undo, repeating ones stay; a person\'s page says how often you\'ve written about them, linking the latest', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/tasks');
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const go = (/** @type {string} */ path) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  const today = await page.evaluate(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); });
  const old = store.addTask({ title: 'Sort the garage', dueAt: today - 20 * 86_400_000, now: NOW });
  const weekly = store.addTask({ title: 'Water the ferns', dueAt: today - 21 * 86_400_000, now: NOW });
  const recent = store.addTask({ title: 'Return the books', dueAt: today - 3 * 86_400_000, now: NOW });
  await lib('change', [...old.changes, ...weekly.changes, ...store.editTask(weekly.key, { repeatRule: 'FREQ=WEEKLY' }, NOW).filter((c) => c.t === 'Tasks'), ...recent.changes]);
  await page.waitForSelector('.fr-earlier:has-text("3 tasks are from earlier days.")');
  await page.locator('.fr-earlier button', { hasText: 'Over two weeks old to Someday' }).click();
  await page.waitForSelector('.fr-toast:has-text("Moved 1 task from over two weeks ago to Someday")');
  const gone = await lib('query', 'tasks.item', { key: old.key });
  assert.deepEqual([gone.someday, gone.dueAt, gone.snoozedFrom], [1, null, today - 20 * 86_400_000]);
  await page.waitForSelector('.fr-earlier:has-text("2 tasks are from earlier days.")');
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await page.waitForSelector('.fr-earlier:has-text("3 tasks are from earlier days.")');
  // A person written about twice: how often, and the latest.
  const sam = store.addPerson({ name: 'Sam Rivera', now: NOW });
  const first = store.addJournalEntry({ date: '2026-11-02', body: 'Lunch with Sam.', status: 'Final', now: NOW });
  const second = store.addJournalEntry({ date: '2026-11-20', body: 'Sam called about the trip.', status: 'Final', now: NOW });
  await lib('change', [...sam.changes, ...first.changes, ...second.changes, ...store.linkJournal(first.key, 'People', sam.key, true, NOW), ...store.linkJournal(second.key, 'People', sam.key, true, NOW)]);
  await go(`/people/${encodeURIComponent(sam.key)}`);
  await page.waitForSelector('.fr-pdates__written:has-text("You’ve written about them 2 times")');
  await page.locator('.fr-pdates__written a', { hasText: 'last on' }).click();
  await page.waitForFunction((k) => location.pathname === `/journal/${encodeURIComponent(k)}`, second.key);
  assert.deepEqual(errors, []);
  await context.close();
});

test('From earlier: tasks whose day has passed are never red; Move to today takes them all, at their own time, first due kept, with Undo (5.3.3)', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/tasks');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const at3 = today.getTime() - 2 * 86_400_000 + 15 * 3600_000;
  const day3 = today.getTime() - 3 * 86_400_000;
  const timed = store.addTask({ title: 'Return the library books', dueAt: at3, dueHasTime: true, now: NOW });
  const plain = store.addTask({ title: 'Water the ferns', dueAt: day3, now: NOW });
  const due = store.addTask({ title: 'Call the plumber', dueAt: today.getTime() + 3600_000, now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...timed.changes, ...plain.changes, ...due.changes]);
  await page.waitForSelector('.fr-earlier:has-text("2 tasks are from earlier days.")');
  assert.match(await page.locator('.fr-chips .fr-chip', { hasText: 'From earlier' }).innerText(), /From earlier\s*2/);
  const one = (/** @type {string} */ key) => page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('tasks.item', { key: k }), key);
  await page.locator('.fr-earlier button', { hasText: 'Move to today' }).click();
  await page.waitForSelector('.fr-toast:has-text("Moved 2 tasks to today")');
  await page.waitForFunction(() => !document.querySelector('.fr-earlier'));
  const moved = await one(timed.key);
  assert.equal(moved.dueAt, today.getTime() + 15 * 3600_000, 'today, at its own 3:00 PM');
  assert.equal(moved.snoozedFrom, at3, 'its first due date kept');
  assert.equal((await one(plain.key)).dueAt, today.getTime());
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await page.waitForSelector('.fr-earlier:has-text("2 tasks are from earlier days.")');
  assert.equal((await one(timed.key)).dueAt, at3, 'Undo puts it back on its day');
  assert.equal((await one(plain.key)).snoozedFrom, null);
  // Never red: the late date is the quiet late color, on Tasks and on Home.
  const red = await page.evaluate(() => [...document.querySelectorAll('.fr-overdue')].length);
  assert.equal(red, 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Favorites and Done: a section opened from Saved at its Favorites, Show done, Done on an item\'s page with its tags and Why I saved it, Done offered at the end', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  await lib('change', [...seed.changes, ...store.favorite([seed.keys.a1, seed.keys.a2, seed.keys.a3], NOW - DAY), ...store.done(seed.keys.a3, NOW)]);
  // From Saved: Favorites on, read ones too; the Done one waits for Show done.
  const go = (/** @type {string} */ path) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  await go('/articles?favorites=1');
  await page.waitForSelector('.fr-chip[aria-pressed="true"]:has-text("Favorites")');
  await page.waitForFunction(() => document.querySelectorAll('.fr-art-table tbody tr').length === 2);
  assert.deepEqual(await entries(page, '.fr-art-table tbody th a'), ['Seeing the Ring Nebula', 'Choosing an eyepiece']);
  await page.locator('.fr-chip', { hasText: 'Show done' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-art-table tbody tr').length === 3);
  assert.match(await page.locator('.fr-art-table tr', { hasText: 'On short sentences' }).innerText(), /Done/);
  // Its Done on column.
  await page.locator('summary', { hasText: 'Columns' }).click();
  await page.locator('label', { hasText: 'Done on' }).locator('input').check();
  await page.waitForSelector('.fr-art-table th:has-text("Done on")');
  await page.keyboard.press('Escape');
  // An article's page: Done, then its tags and Why I saved it.
  await go(`/articles/item/${encodeURIComponent(seed.keys.a1)}`);
  await page.locator('.fr-reader button[aria-pressed="false"]', { hasText: 'Done' }).click();
  await page.waitForSelector('.fr-reader button[aria-pressed="true"]:has-text("Done")');
  await page.locator('.fr-reader button', { hasText: 'Tags and note' }).click();
  await page.fill(`input[aria-labelledby="fr-tags-${seed.keys.a1}"]`, 'weekend, trip');
  await page.keyboard.press('Enter');
  await page.fill(`input[aria-labelledby="fr-why-${seed.keys.a1}"]`, 'For the March trip');
  await page.keyboard.press('Enter');
  await until(page, async (k) => (await /** @type {any} */ (window).seymour.library.query('items.tagsOf', { key: k })).length === 2, seed.keys.a1);
  assert.deepEqual((await lib('query', 'panel.tags')).map((/** @type {any} */ g) => g.name).sort(), ['trip', 'weekend'], 'weekend is the one tag, not made again');
  await until(page, async (k) => (await /** @type {any} */ (window).seymour.library.query('items.why', { key: k }))?.note === 'For the March trip', seed.keys.a1);
  await page.waitForTimeout(300);
  assert.equal((await lib('query', 'notes.list', { kind: 'Why I saved it' })).length, 1, 'Enter, then leaving the field, saves it once');
  // Unfavorited, Done goes with it; favorited again, it starts open.
  await page.locator('.fr-reader button[aria-pressed="true"]', { hasText: 'Favorite' }).click();
  await page.waitForSelector('.fr-reader button[aria-pressed="false"]:has-text("Favorite")');
  assert.equal(await page.locator('.fr-reader button', { hasText: 'Tags and note' }).count(), 0);
  assert.equal((await lib('query', 'items.favoriteState', { key: seed.keys.a1 })).doneAt, null);
  // A favorite read to the end: Done is offered, once.
  await go(`/articles/item/${encodeURIComponent(seed.keys.a2)}`);
  await page.waitForSelector('[role="status"]:has-text("Done with “Choosing an eyepiece”? It stays a favorite.")');
  await page.locator('[role="status"] button', { hasText: 'Done' }).click();
  await until(page, async (k) => Boolean((await /** @type {any} */ (window).seymour.library.query('items.favoriteState', { key: k }))?.doneAt), seed.keys.a2);
  // The other sections open at their Favorites from Saved too.
  // A section with nothing in it yet shows its start instead of filters for nothing.
  for (const [path, label] of [['/podcasts', 'Favorites'], ['/videos', 'Favorites'], ['/events', 'Favorites'], ['/forums', 'Favorites'], ['/social', 'Favorites']]) {
    await go(`${path}?favorites=1`);
    const blank = await page.evaluate((p) => /** @type {any} */ (window).seymour.library.query(`${p.slice(1)}.totals`, { now: Date.now() }).then((/** @type {any} */ r) => r?.items === 0), path);
    if (blank) { await page.waitForSelector('.fr-screen.is-blank .fr-empty'); continue; }
    await page.waitForSelector(`.fr-chip[aria-pressed="true"]:has-text("${label}")`);
    await page.waitForSelector('.fr-chip:has-text("Show done")');
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test('Saved: a tile per section opening its Favorites, Recent favorites with Done and Unfavorite, By tag and By category, the latest notes, Dusty, and the count', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/saved');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const set = (/** @type {string} */ k, /** @type {any} */ v) => lib('change', [
    { o: 'put', t: 'Settings', k, v: { SettingValue: JSON.stringify(v), CreatedAt: Date.now() } }, { o: 'set', t: 'Settings', k, v: { SettingValue: JSON.stringify(v) } }]);
  const go = (/** @type {string} */ path) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  await page.waitForSelector('.fr-empty:has-text("Nothing saved yet")');
  const task = store.addTask({ title: 'Clean the telescope', now: NOW });
  const mark = store.addMoment({ kind: 'Highlight', itemKey: seed.keys.a1, quote: 'The ring is a shell of gas', now: NOW });
  await lib('change', [...seed.changes, ...task.changes, ...store.favoriteTask(task.key, true, NOW), ...mark.changes,
    ...store.favorite(seed.keys.a1, NOW - 3600_000), ...store.favorite(seed.keys.a3, NOW - 7200_000), ...store.favorite(seed.keys.e1, NOW - 60_000),
    ...store.favorite(seed.keys.a2, NOW - 100 * DAY)]);
  await page.waitForSelector('.fr-saved .fr-tile');
  // Each part reads on its own: wait for all of them to have the seeded rows.
  await page.waitForSelector('.fr-head__sub:has-text("4 favorites across 2 sections")');
  await page.waitForSelector('.fr-tile:has-text("Star party")');
  await page.waitForSelector('.fr-tile:has-text("Clean the telescope")');
  await page.waitForSelector('[data-tag-tile]');
  await page.waitForSelector('.fr-note');
  await page.waitForFunction(() => document.querySelectorAll('#fr-saved-recent + .fr-rows li').length === 4);
  const tile = (/** @type {string} */ name) => page.locator('.fr-tile', { hasText: name }).first().innerText();
  assert.match(await tile('Articles'), /3/);
  assert.match(await tile('Calendar'), /1\s*Star party/);
  assert.match(await tile('Tasks'), /1\s*Clean the telescope/);
  assert.match(await page.locator('.fr-head__sub').innerText(), /^4 favorites across 2 sections · 0 done/);
  // Recent favorites, newest first.
  assert.deepEqual(await entries(page, '#fr-saved-recent + .fr-rows .fr-saved-row__title'), ['Star party', 'Seeing the Ring Nebula', 'On short sentences', 'Choosing an eyepiece']);
  assert.match(await page.locator('.fr-saved-row', { hasText: 'Seeing the Ring Nebula' }).innerText(), /Articles\s+Deep Sky Notes · favorited .* · #weekend/);
  // By tag, with its mix of sections; By category, rolled up to the top.
  assert.match(await page.locator('[data-tag-tile]').innerText(), /#weekend\s*1\s*Articles/);
  assert.match(await page.locator('#fr-saved-cats + .fr-tiles').innerText(), /Hobbies\s*2\s*Articles/);
  assert.match(await page.locator('#fr-saved-cats + .fr-tiles').innerText(), /Local\s*1\s*Events/);
  // The latest notes.
  assert.match(await page.locator('.fr-note').innerText(), /The ring is a shell of gas\s*Highlight on Seeing the Ring Nebula · Articles/);
  // Done in one tap: out of the list until Show done.
  await page.locator('.fr-saved-row button[aria-label="Done: On short sentences"]').click();
  await page.waitForFunction(() => document.querySelectorAll('#fr-saved-recent + .fr-rows li').length === 3);
  await page.locator('.fr-head button', { hasText: 'Show done' }).click();
  await page.waitForSelector('.fr-saved-row.is-done:has-text("On short sentences")');
  await page.waitForSelector('.fr-head__sub:has-text("3 favorites across 2 sections · 1 done")');
  // The count beside Saved: favorites not done, then all.
  const count = () => page.evaluate(() => /** @type {any} */ (window).seymour.library.query('panel.sectionCounts', { now: Date.now(), todayEnd: new Date().setHours(24, 0, 0, 0) }).then((/** @type {any[]} */ r) => r.find((x) => x.section === 'saved')?.count ?? 0));
  assert.equal(await count(), 3);
  await set('saved.badge', 'all');
  assert.equal(await count(), 4);
  // Unfavorite from the menu, and Undo.
  await page.locator('summary[aria-label="More for Star party"]').click();
  await page.locator('details[open] .fr-menu__item', { hasText: 'Unfavorite' }).click();
  await page.waitForSelector('[role="status"]:has-text("Unfavorited “Star party”")');
  await page.waitForFunction(() => !document.querySelector('.fr-saved-row[data-item] .fr-saved-row__title')?.textContent?.includes('Star party'));
  await page.locator('[role="status"] button', { hasText: 'Undo' }).click();
  await page.waitForSelector('.fr-saved-row:has-text("Star party")');
  // Dusty, when it's on: favorited 100 days ago and not touched since.
  assert.equal(await page.locator('#fr-saved-dusty').count(), 0);
  await set('saved.dusty', true);
  await page.waitForSelector('#fr-saved-dusty ~ .fr-rows .fr-saved-row__title');
  assert.deepEqual(await entries(page, '#fr-saved-dusty ~ .fr-rows .fr-saved-row__title'), ['Choosing an eyepiece']);
  // A tile opens its section at Favorites; Tasks at its Favorites list.
  await page.locator('.fr-tile', { hasText: 'Articles' }).first().click();
  await page.waitForSelector('.fr-chip[aria-pressed="true"]:has-text("Favorites")');
  await go('/saved');
  await page.locator('.fr-tile', { hasText: 'Tasks' }).first().click();
  await page.waitForSelector('.fr-tasks-table a:has-text("Clean the telescope")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('A tag\'s favorites: by section and Mixed in your order, its note, date, open tasks and clear rule, Export; a category\'s; rows dropped on a tag tile and on Saved', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/saved');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const go = (/** @type {string} */ path) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  const task = store.addTask({ title: 'Pack the red flashlight', now: NOW });
  await lib('change', [...seed.changes, ...task.changes, ...store.tagTask(task.key, seed.keys.weekend, true, NOW), ...store.tagItem(seed.keys.e1, seed.keys.weekend, true, NOW),
    ...store.tagItem(seed.keys.a3, seed.keys.weekend, true, NOW), ...store.favorite(seed.keys.a1, NOW - 3000), ...store.favorite(seed.keys.a3, NOW - 2000), ...store.favorite(seed.keys.e1, NOW - 1000)]);
  await go(`/saved/tag/${encodeURIComponent(seed.keys.weekend)}`);
  await page.waitForSelector('h1:has-text("#weekend")');
  await page.waitForSelector('.fr-head__sub:has-text("3 favorites across 2 sections · 1 open task with this tag")');
  await page.waitForSelector('#fr-tag-tasks');
  // By section: Articles, then Events.
  assert.deepEqual(await entries(page, '.fr-saved-group h2.fr-label'), ['ARTICLES 2', 'EVENTS 1', 'TASKS TAGGED #WEEKEND']);
  assert.match(await page.locator('#fr-tag-tasks + .fr-rows').innerText(), /Pack the red flashlight/);
  // Its note and date, kept.
  await page.fill('.fr-tagcard textarea', 'Camping, first week of March');
  await page.locator('.fr-tagcard input[type="date"]').focus();
  await page.fill('.fr-tagcard input[type="date"]', '2027-03-05');
  await until(page, async (k) => { const g = await /** @type {any} */ (window).seymour.library.query('saved.tag', { key: k }); return g?.note === 'Camping, first week of March' && g?.date; }, seed.keys.weekend);
  await page.waitForSelector('.fr-head__sub:has-text("by Mar 5, 2027")');
  // Mixed, newest first, then your order with Move up.
  await page.locator('[role="radio"]', { hasText: 'Mixed, your order' }).click();
  const order = () => entries(page, '.fr-saved-mixed .fr-saved-row__title');
  assert.deepEqual(await order(), ['Star party', 'On short sentences', 'Seeing the Ring Nebula']);
  await page.locator('button[aria-label="Move up: Seeing the Ring Nebula"]').click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-saved-mixed .fr-saved-row__title')[1]?.textContent === 'Seeing the Ring Nebula');
  await page.locator('button[aria-label="Move up: Seeing the Ring Nebula"]').click();
  await page.waitForFunction(() => document.querySelector('.fr-saved-mixed .fr-saved-row__title')?.textContent === 'Seeing the Ring Nebula');
  assert.deepEqual(await order(), ['Seeing the Ring Nebula', 'Star party', 'On short sentences']);
  // Export as Markdown: a heading per section, its links.
  const [file] = await Promise.all([page.waitForEvent('download'), (async () => { await page.locator('summary', { hasText: 'Export' }).click(); await page.locator('details[open] .fr-menu__item', { hasText: 'As Markdown' }).click(); })()]);
  const md = await new Promise((resolve) => { file.createReadStream().then((/** @type {any} */ st) => { let out = ''; st.on('data', (/** @type {any} */ c) => { out += c; }); st.on('end', () => resolve(out)); }); });
  assert.match(String(md), /^# #weekend\n\n## Articles\n\n- Seeing the Ring Nebula — Deep Sky Notes · favorited \d{4}-\d\d-\d\d · #weekend/m);
  assert.match(String(md), /## Events\n\n- Star party/);
  // Clear Done items after 30 days: a favorite Done long ago loses the tag, stays a favorite.
  await page.locator('.fr-tagcard label', { hasText: 'Clear Done items after 30 days' }).locator('input').check();
  await lib('change', store.done(seed.keys.a3, NOW - 40 * DAY));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('.fr-saved-row').length === 2);
  assert.ok((await lib('query', 'items.favoriteState', { key: seed.keys.a3 })).favoritedAt);
  assert.deepEqual(await lib('query', 'items.tagsOf', { key: seed.keys.a3 }), []);
  // A category's favorites: filed under Hobbies or below it.
  await go(`/saved/cat/${encodeURIComponent(seed.keys.hobbies)}`);
  await page.waitForSelector('h1:has-text("Hobbies")');
  await page.waitForSelector('.fr-head__sub:has-text("1 favorite filed here")');
  // On Saved: a row dropped on a tag's tile is tagged; dropped on Saved in the panel, favorited.
  await go('/saved');
  await page.waitForSelector('[data-tag-tile]');
  const drop = (/** @type {string} */ target, /** @type {string} */ key) => page.evaluate(([sel, k]) => {
    const dt = new DataTransfer();
    dt.setData('text/uri-list', `${location.origin}/articles/item/${encodeURIComponent(k)}`);
    const el = /** @type {Element} */ (document.querySelector(sel));
    el.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
    el.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, [target, key]);
  await drop('[data-tag-tile]', seed.keys.a3);
  await page.waitForSelector('[role="status"]:has-text("Tagged #weekend")');
  await until(page, async (k) => (await /** @type {any} */ (window).seymour.library.query('items.tagsOf', { key: k })).length === 1, seed.keys.a3);
  await drop('.fr-panel a[data-section="saved"]', seed.keys.a2);
  await page.waitForSelector('[role="status"]:has-text("Added to your favorites")');
  await until(page, async (k) => Boolean((await /** @type {any} */ (window).seymour.library.query('items.favoriteState', { key: k }))?.favoritedAt), seed.keys.a2);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Notes: every moment in one list, searched and narrowed by section and kind; a tap goes back to it (a highlight, a time in an episode); Export as Markdown, all or ticked', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/saved/notes');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  await page.waitForSelector('.fr-empty:has-text("No notes yet")');
  // With nothing yet, no count, Export or filters: just the way to the places notes come from.
  assert.equal(await page.locator('.fr-notes__filters, .fr-head button:has-text("Export as Markdown"), .fr-head__sub').count(), 0);
  assert.deepEqual(await page.locator('.fr-empty__actions a').allInnerTexts(), ['Articles', 'Podcasts', 'Videos']);
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Night Sky', address: `${served.origin}/__night.rss`, format: 'RSS', now: NOW });
  const ep = await store.storeFetched({ key: show.key, section: 'Podcasts' }, { externalId: 'n1', title: 'Owls at dusk', publishedAt: NOW, details: { AudioURL: `${served.origin}/__audio/30`, DurationSeconds: 30 } }, NOW);
  const marks = [
    store.addMoment({ kind: 'Highlight', itemKey: seed.keys.a1, quote: 'The ring is a shell of gas', note: 'Look for it in June', now: NOW - 3000 }),
    store.addMoment({ kind: 'Bookmark', itemKey: ep.key, atSeconds: 12, now: NOW - 2000 }),
    store.addMoment({ kind: 'Why I saved it', itemKey: seed.keys.a3, note: 'Short sentences for the newsletter', now: NOW - 1000 }),
  ];
  await lib('change', [...seed.changes, ...show.changes, ep.change, ...marks.flatMap((m) => m.changes)]);
  await page.waitForFunction(() => document.querySelectorAll('.fr-note').length === 3);
  assert.match(await page.locator('.fr-head__sub').innerText(), /^3 moments/);
  assert.deepEqual(await entries(page, '.fr-note__text'), ['Short sentences for the newsletter', 'Bookmark at 0:12', 'The ring is a shell of gas']);
  assert.match(await page.locator('.fr-note', { hasText: 'shell of gas' }).innerText(), /Highlight on Seeing the Ring Nebula · Articles · .* · Look for it in June/);
  // Search covers the quote, the note and what it's on.
  await page.fill('input[aria-label="Search your notes and quotes"]', 'june');
  await page.waitForFunction(() => document.querySelectorAll('.fr-note').length === 1);
  await page.fill('input[aria-label="Search your notes and quotes"]', 'owls');
  await page.waitForFunction(() => document.querySelectorAll('.fr-note').length === 1 && document.querySelector('.fr-note__text')?.textContent === 'Bookmark at 0:12');
  await page.fill('input[aria-label="Search your notes and quotes"]', '');
  await page.waitForFunction(() => document.querySelectorAll('.fr-note').length === 3);
  // By section, then by kind.
  await page.selectOption('select[aria-label="Section"]', 'articles');
  await page.waitForFunction(() => document.querySelectorAll('.fr-note').length === 2);
  await page.selectOption('select[aria-label="Kind"]', 'Why I saved it');
  await page.waitForFunction(() => document.querySelectorAll('.fr-note').length === 1);
  await page.selectOption('select[aria-label="Kind"]', '');
  await page.selectOption('select[aria-label="Section"]', '');
  await page.waitForFunction(() => document.querySelectorAll('.fr-note').length === 3);
  // Export: the two ticked, as Markdown with links back.
  await page.locator('.fr-note', { hasText: 'shell of gas' }).locator('input[type="checkbox"]').check();
  await page.locator('.fr-note', { hasText: 'Bookmark at 0:12' }).locator('input[type="checkbox"]').check();
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('button', { hasText: 'Export 2 ticked as Markdown' }).click()]);
  const md = await new Promise((resolve) => { file.createReadStream().then((/** @type {any} */ st) => { let out = ''; st.on('data', (/** @type {any} */ c) => { out += c; }); st.on('end', () => resolve(out)); }); });
  assert.match(String(md), /## Seeing the Ring Nebula\nArticles · Deep Sky Notes · \[In Seymour\]\(http:\/\/127\.0\.0\.1:\d+\/articles\/item\/[^)]+\)\n\n> The ring is a shell of gas\nLook for it in June/);
  assert.match(String(md), /— Bookmark at \[0:12\]\(http:\/\/127\.0\.0\.1:\d+\/podcasts\/item\/[^?]+\?t=12\)/);
  assert.doesNotMatch(String(md), /newsletter/);
  // A bookmark goes back to its time: Play from 0:12.
  await page.locator('.fr-note a', { hasText: 'Bookmark at 0:12' }).click();
  await page.waitForSelector('button:has-text("Play from 0:12")');
  await page.locator('button', { hasText: 'Play from 0:12' }).click();
  await page.waitForSelector('.fr-pbar .fr-pbar__title:has-text("Owls at dusk")');
  await page.waitForFunction(() => /\b0:1[2-9]\b/.test(document.querySelector('.fr-pbar__meta')?.textContent ?? ''));
  // A highlight goes back to its paragraph in the article.
  await page.evaluate(() => { history.pushState(null, '', '/saved/notes'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('.fr-note a', { hasText: 'The ring is a shell of gas' }).click();
  await page.waitForFunction(() => /^#moment-/.test(location.hash) && location.pathname.startsWith('/articles/item/'));
  await page.waitForSelector('.fr-reader');
  // Write about this from a note: a draft for today, linked to the article, quoting it.
  await page.evaluate(() => { history.pushState(null, '', '/saved/notes'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('.fr-note', { hasText: 'shell of gas' }).locator('button[aria-label="Write about “The ring is a shell of gas”"]').click();
  await page.waitForSelector('.fr-toast:has-text("Draft started, linked to “Seeing the Ring Nebula”")');
  await page.waitForSelector('.fr-jpage .fr-jlink:has-text("Seeing the Ring Nebula")');
  assert.equal(await page.locator('.fr-jpage textarea').inputValue(), '> The ring is a shell of gas\n\n');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Remember this: a note remembered from Look again comes back on its day as a question; Show it, then an answer that says when it\'s back; Stop remembering with Undo', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/saved/notes');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const marks = ['Bring a red flashlight', 'Dark skies start an hour after sunset', 'Binoculars first, then a telescope']
    .map((quote, n) => store.addMoment({ kind: 'Highlight', itemKey: seed.keys.a1, quote, note: n === 0 ? 'For the star party' : null, now: NOW - (n + 3) * DAY }));
  await lib('change', [...seed.changes, ...marks.flatMap((m) => m.changes)]);
  await page.waitForFunction(() => document.querySelectorAll('.fr-note').length === 3);
  const today = await page.evaluate(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); });
  // From Look again: Remember this.
  await page.locator('.fr-head button', { hasText: 'Look again' }).click();
  const sheet = page.locator('dialog.fr-look[open]');
  await sheet.locator('.fr-pile__count:has-text("1 of 3")').waitFor();
  await sheet.locator('button', { hasText: 'Remember this' }).click();
  await page.waitForSelector('.fr-toast:has-text("It’ll come back tomorrow")');
  await sheet.locator('.fr-hint:text-is("Remembering: back tomorrow")').waitFor();
  await sheet.locator('button[aria-label="Close"]').click();
  // Two due today (as if it were tomorrow): back first, as a question.
  await lib('change', [...store.rememberMoment(marks[0].key, today, NOW), ...store.rememberMoment(marks[1].key, today, NOW)]);
  await page.locator('.fr-head button', { hasText: 'Look again' }).click();
  await sheet.locator('.fr-look__card-badge').first().waitFor();
  await sheet.locator('.fr-sheet__lead:text-is("Do you remember it?")').waitFor();
  await sheet.locator('.fr-look__note:text-is("For the star party")').waitFor();
  assert.equal(await sheet.locator('.fr-note__text').count(), 0, 'the words wait');
  await page.keyboard.press(' ');
  await sheet.locator('.fr-note__text:has-text("Bring a red flashlight")').waitFor();
  await sheet.locator('button[aria-label="Got it: back in 3 days"]').waitFor();
  await sheet.locator('button[aria-label="Forgot: back tomorrow"]').waitFor();
  await page.keyboard.press('3');
  await sheet.locator('.fr-sheet__lead:text-is("Do you remember it?")').waitFor();
  const r = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('cards.due', { before: Date.now() + 30 * 86_400_000, limit: 10 }));
  assert.deepEqual(r.find((/** @type {any} */ x) => x.quote === 'Bring a red flashlight')?.gapDays, 3);
  // The second: stopped, with Undo.
  await sheet.locator('button', { hasText: 'Stop remembering this' }).click();
  await page.waitForSelector('.fr-toast:has-text("It won’t come back on its own now.")');
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await until(page, async (t0) => (await /** @type {any} */ (window).seymour.library.query('cards.due', { before: t0 + 86_400_000, limit: 10 })).map((/** @type {any} */ x) => x.quote).join() === 'Dark skies start an hour after sunset', today);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Look again: older notes one at a time, the same few all day, today\'s from tomorrow; Next, Back, keys, That\'s all for today; Go to it; From your notes on Home', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/saved/notes');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  await page.waitForSelector('.fr-empty:has-text("No notes yet")');
  const older = ['Planets drift against the stars', 'The ring is a shell of gas', 'Bring a red flashlight', 'Dark skies start an hour after sunset', 'Binoculars first, then a telescope', 'Jupiter rises late in spring'];
  const marks = [
    ...older.map((quote, n) => store.addMoment({ kind: 'Highlight', itemKey: seed.keys.a1, quote, now: NOW - (n + 2) * DAY })),
    // Made today, so Home's latest four are these and From your notes is always one of the older.
    // Stamped by the clock now, not the suite's start: a run that crosses midnight would make them yesterday's.
    ...['Made just now', 'A second thought', 'A third', 'And a fourth'].map((note, n) => store.addMoment({ kind: 'Note', itemKey: seed.keys.a3, note, now: Date.now() - (n + 1) * 1000 })),
  ];
  await lib('change', [...seed.changes, ...marks.flatMap((m) => m.changes)]);
  await page.waitForFunction(() => document.querySelectorAll('.fr-note').length === 10);
  // Today's few, as the page's own day has them.
  const day = await page.evaluate(() => { const d = new Date(); return { seed: Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000), before: new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() }; });
  const few = /** @type {string[]} */ ((await lib('query', 'notes.lookAgain', { ...day, limit: 5 })).map((/** @type {any} */ r) => r.quote));
  assert.equal(few.length, 5);
  await page.locator('.fr-head button', { hasText: 'Look again' }).click();
  await page.waitForSelector('dialog.fr-look[open] .fr-pile__count:has-text("1 of 5")');
  const seen = [];
  for (let n = 0; n < 5; n++) {
    await page.waitForSelector(`dialog.fr-look .fr-pile__count:has-text("${n + 1} of 5")`);
    seen.push(await page.locator('dialog.fr-look .fr-look__text').innerText());
    assert.match(await page.locator('dialog.fr-look #fr-look-on').innerText(), /Highlight on Seeing the Ring Nebula · Articles · /);
    if (n === 1) await page.keyboard.press('ArrowRight');
    else await page.locator('dialog.fr-look button', { hasText: 'Next' }).click();
  }
  assert.deepEqual(seen, few, 'the same few, in the same order');
  assert.ok(seen.every((x) => older.includes(x)), 'what you made today waits until tomorrow');
  await page.waitForSelector('dialog.fr-look [role="status"]:has-text("That’s all for today.")');
  assert.equal(await page.locator('dialog.fr-look .fr-pile__count').count(), 0, 'the end counts nothing');
  // Back steps to the last one; ← goes back one more.
  await page.locator('dialog.fr-look button', { hasText: 'Back' }).click();
  await page.waitForSelector('dialog.fr-look .fr-pile__count:has-text("5 of 5")');
  await page.keyboard.press('ArrowLeft');
  await page.waitForSelector('dialog.fr-look .fr-pile__count:has-text("4 of 5")');
  assert.equal(await page.locator('dialog.fr-look .fr-look__text').innerText(), few[3]);
  // Go to it: the paragraph in the article.
  await page.locator('dialog.fr-look button', { hasText: 'Go to it' }).click();
  await page.waitForFunction(() => /^#moment-/.test(location.hash) && location.pathname.startsWith('/articles/item/') && !document.querySelector('dialog.fr-look'));
  // Home's Notes: the latest four (today's), then From your notes, the first of today's few.
  await page.evaluate(() => { history.pushState(null, '', '/home'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('.fr-wfrom .fr-label:has-text("From your notes")');
  assert.deepEqual(await entries(page, '.fr-wlist .fr-note__text'), ['Made just now', 'A second thought', 'A third', 'And a fourth']);
  assert.equal(await page.locator('.fr-wfrom .fr-note__text').innerText(), few[0]);
  await page.locator('.fr-wfrom button', { hasText: 'Look again' }).click();
  await page.waitForSelector('dialog.fr-look[open] .fr-pile__count:has-text("1 of 5")');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.fr-look'));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Bring and take: a bookmarks file and a Pocket export become favorites in their sections, with tags and notes, once each; Export; the share sheet; an episode kept on the device', { skip, timeout: 150_000 }, async () => {
  const { page, context, errors } = await open('/saved');
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const set = (/** @type {string} */ k, /** @type {any} */ v) => lib('change', [
    { o: 'put', t: 'Settings', k, v: { SettingValue: JSON.stringify(v), CreatedAt: Date.now() } }, { o: 'set', t: 'Settings', k, v: { SettingValue: JSON.stringify(v) } }]);
  const go = (/** @type {string} */ path) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  await page.waitForSelector('.fr-empty:has-text("Nothing saved yet")');
  // A browser's bookmarks file: an article, a video, a thread and a post, in a folder that becomes a tag.
  const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<DL><p>\n<DT><H3>Bookmarks bar</H3>\n<DL><p>\n<DT><H3>Astronomy</H3>\n<DL><p>
<DT><A HREF="https://deepsky.example/ring" ADD_DATE="1763294400">Seeing the Ring Nebula</A>\n<DD>For March
<DT><A HREF="https://www.youtube.com/watch?v=abcdefghijk" ADD_DATE="1763294400">Night sky in 4K</A>
<DT><A HREF="https://news.ycombinator.com/item?id=4242" ADD_DATE="1763294400">Ask HN: Telescopes?</A>
<DT><A HREF="https://bsky.app/profile/ada.bsky.social/post/3kabc" ADD_DATE="1763294400">Ada on Bluesky</A>
</DL><p>\n</DL><p>\n</DL><p>`;
  await page.setInputFiles('.fr-saved-more input[type="file"]', { name: 'bookmarks.html', mimeType: 'text/html', buffer: Buffer.from(html) });
  await page.waitForSelector('[role="status"]:has-text("Added 4 favorites from a bookmarks file.")');
  await page.waitForSelector('.fr-saved .fr-tile:has-text("Videos")');
  for (const [name, n] of [['Articles', 1], ['Videos', 1], ['Forums', 1], ['Social', 1]]) {
    await page.waitForFunction(([nm, k]) => [...document.querySelectorAll('.fr-tile')].some((el) => el.textContent?.startsWith(String(nm)) && el.querySelector('.fr-tile__big')?.textContent === String(k)), [name, n]);
  }
  await page.waitForSelector('[data-tag-tile]:has-text("#Astronomy")');
  assert.match(await page.locator('.fr-saved-row', { hasText: 'Seeing the Ring Nebula' }).innerText(), /#Astronomy · For March/);
  // Pocket's export: the same article once, a new one added.
  await page.locator('.fr-head button', { hasText: 'Bring and take' }).click();
  const csv = 'title,url,time_added,tags,status\nRing,https://deepsky.example/ring,1763294400,space,unread\nComets,https://deepsky.example/comets,1763294400,space|weekend,unread\n';
  await page.setInputFiles('.fr-saved-more input[type="file"]', { name: 'pocket.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.waitForSelector('[role="status"]:has-text("Added 1 favorite from Pocket. 1 was here already and is a favorite now.")');
  await page.waitForFunction(() => [...document.querySelectorAll('.fr-tile')].some((el) => el.textContent?.startsWith('Articles') && el.querySelector('.fr-tile__big')?.textContent === '2'));
  // Export them all as JSON.
  const [file] = await Promise.all([page.waitForEvent('download'), (async () => { await page.locator('.fr-saved-more summary', { hasText: 'Export' }).click(); await page.locator('details[open] .fr-menu__item', { hasText: 'As JSON' }).click(); })()]);
  const json = await new Promise((resolve) => { file.createReadStream().then((/** @type {any} */ st) => { let out = ''; st.on('data', (/** @type {any} */ c) => { out += c; }); st.on('end', () => resolve(out)); }); });
  const got = JSON.parse(String(json));
  assert.equal(got.favorites.length, 5);
  assert.deepEqual(got.favorites.find((/** @type {any} */ f) => f.title === 'Comets').tags.sort(), ['space', 'weekend']);
  // The share sheet: a link in the text, favorited and guessed.
  await go('/share?title=Ring%20again&text=look%20at%20this%20https%3A%2F%2Fdeepsky.example%2Fcarina');
  await page.waitForSelector('.fr-share :text("Kept as a favorite in Articles.")');
  // Ask each time: a video's link, where it goes.
  await set('saved.share', 'ask');
  await go('/share?url=https%3A%2F%2Fyoutu.be%2Fzyxwvutsrqp&title=Comet%20timelapse');
  await page.locator('.fr-share button', { hasText: 'Favorite in Videos' }).click();
  await page.waitForSelector('.fr-share :text("Kept as a favorite in Videos.")');
  await page.locator('.fr-share button', { hasText: 'Open it' }).click();
  await page.waitForSelector('.fr-videopage h1:has-text("Comet timelapse")');
  // An episode favorited is kept on this device, and let go when unfavorited.
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Night Sky', address: `${served.origin}/__night.rss`, format: 'RSS', now: NOW });
  const ep = await store.storeFetched({ key: show.key, section: 'Podcasts' }, { externalId: 'k1', title: 'Owls at dusk', publishedAt: NOW, details: { AudioURL: `${served.origin}/__audio/30`, DurationSeconds: 30 } }, NOW);
  await lib('change', [...show.changes, ep.change, ...store.favorite(ep.key, NOW)]);

  await until(page, async () => ((await /** @type {any} */ (window).seymour.library.query('offline.summary')) ?? []).some((/** @type {any} */ r) => r.section === 'podcasts' && r.n === 1 && r.bytes > 1000), null, { timeout: 30_000 });
  assert.ok((await lib('query', 'offline.audio', { key: ep.key }))?.path);
  assert.ok((await lib('query', 'offline.audio', { key: ep.key }))?.path);
  await go('/saved');
  await page.locator('.fr-head button', { hasText: 'Bring and take' }).click();
  await page.waitForSelector('.fr-saved-more li:has-text("Podcasts"):has-text("1 kept")');
  await lib('change', store.favorite(ep.key, null));
  await until(page, async () => !((await /** @type {any} */ (window).seymour.library.query('offline.summary')) ?? []).some((/** @type {any} */ r) => r.section === 'podcasts'), null, { timeout: 30_000 });
  assert.deepEqual(errors, []);
  await context.close();
});

test('Search: as you type, grouped by section with words marked, your things as chips, operators and dates in words, a transcript hit at its moment, recent searches on this device', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Night Sky', address: `${served.origin}/__night.rss`, format: 'RSS', now: NOW });
  const ep = await store.storeFetched({ key: show.key, section: 'Podcasts' }, { externalId: 's1', title: 'Owls at dusk', publishedAt: NOW - 2 * DAY, details: { AudioURL: `${served.origin}/__audio/30`, DurationSeconds: 30 } }, NOW);
  const old = await store.storeFetched({ key: seed.keys.blog, section: 'Articles' }, { externalId: 'old', title: 'Nebula notes from last year', publishedAt: NOW - 400 * DAY }, NOW);
  const task = store.addTask({ title: 'Buy a nebula filter', now: NOW });
  await lib('change', [...seed.changes, ...show.changes, ep.change, old.change, ...task.changes, ...store.favorite(seed.keys.a1, NOW)]);
  await lib('change', [{ o: 'set', t: 'Posts', k: ep.key, v: { 'PostBodies.Transcript': '0|Ana|Welcome back\n12.4|Ana|tonight the ring nebula is high in the south' } }]);
  // The / key goes to Search, its box ready.
  await page.keyboard.press('/');
  await page.waitForSelector('.fr-bigsearch input:focus');
  await page.keyboard.type('nebula');
  await page.waitForSelector('.fr-sres__row');
  await page.waitForFunction(() => document.querySelectorAll('.fr-sres__row').length === 3);
  assert.deepEqual(await entries(page, '.fr-sres__title'), ['Seeing the Ring Nebula', 'Owls at dusk', 'Nebula notes from last year', 'Buy a nebula filter']);
  assert.equal(await page.locator('.fr-sres__row').first().locator('mark').first().innerText(), 'Nebula');
  assert.match(await page.locator('.fr-sres__row', { hasText: 'Owls at dusk' }).innerText(), /said at 0:12\s+tonight the ring nebula is high/);
  assert.match(await page.locator('.fr-chips[role="group"]').innerText(), /In your library\s+3\s+Articles\s+2\s+Podcasts\s+1/);
  // A section chip; then an operator, and dates in words.
  await page.locator('.fr-chips[role="group"] button', { hasText: 'Podcasts' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-sres .fr-sres__row').length === 1);
  await page.locator('.fr-chips[role="group"] button', { hasText: 'In your library' }).click();
  await page.fill('.fr-bigsearch input', 'nebula is:saved');
  await page.waitForFunction(() => document.querySelectorAll('.fr-sres .fr-sres__row').length === 1 && document.querySelector('.fr-sres__title')?.textContent === 'Seeing the Ring Nebula');
  await page.fill('.fr-bigsearch input', 'nebula last year');
  await page.waitForFunction(() => [...document.querySelectorAll('.fr-sres .fr-sres__title')].map((x) => x.textContent).join() === 'Nebula notes from last year');
  // in:notes: your notes alone, not the articles or the task; is:bookmark on its own, every bookmark, a bare one by its time.
  const marks = [store.addMoment({ kind: 'Highlight', itemKey: seed.keys.a1, quote: 'The nebula is a shell of gas', now: NOW }), store.addMoment({ kind: 'Bookmark', itemKey: ep.key, atSeconds: 12, now: NOW })];
  await lib('change', marks.flatMap((m) => m.changes));
  await page.fill('.fr-bigsearch input', 'in:notes nebula');
  await page.waitForFunction(() => document.querySelector('#fr-search-notes') && !document.querySelector('#fr-search-tasks') && !document.querySelector('.fr-sres .fr-sres__row'));
  assert.deepEqual(await entries(page, '[aria-labelledby="fr-search-notes"] .fr-sres__title'), ['The nebula is a shell of gas']);
  await page.fill('.fr-bigsearch input', 'is:bookmark');
  await page.waitForFunction(() => [...document.querySelectorAll('[aria-labelledby="fr-search-notes"] .fr-sres__title')].map((x) => x.textContent).join() === 'Bookmark at 0:12');
  // Your things as chips: a source by its name.
  await page.fill('.fr-bigsearch input', 'deep sky');
  await page.waitForSelector('.fr-chips a.fr-chip:has-text("Deep Sky Notes")');
  // A transcript hit opens the episode at its moment.
  await page.fill('.fr-bigsearch input', 'south');
  await page.waitForSelector('.fr-sres__row:has-text("Owls at dusk")');
  await page.keyboard.press('Enter');
  await page.waitForSelector('button:has-text("Play from 0:12")');
  // Back to the same results; the search is remembered on this device.
  await page.goBack();
  await page.waitForSelector('.fr-sres__row:has-text("Owls at dusk")');
  await page.fill('.fr-bigsearch input', '');
  await page.waitForSelector('.fr-search__recent:has-text("south")');
  await page.locator('button[aria-label="Forget “south”"]').click();
  await page.waitForSelector('.fr-muted:has-text("Your searches show here")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Search, more: Did you mean, a search saved as a view and opened as a table, Shift+Enter makes a task, things you could add with Follow, a section\'s Search everything', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/search');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const site = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Field Notes', address: `${served.origin}/__site/feed`, format: 'RSS', now: NOW });
  await lib('change', [...seed.changes, ...site.changes, { o: 'set', t: 'Feeds', k: site.key, v: { WebsiteURL: `${served.origin}/__site` } }]);
  // A word mistyped: the nearest one the library holds.
  await page.fill('.fr-bigsearch input', 'nebual');
  await page.locator('button', { hasText: 'Did you mean “nebula”?' }).click();
  await page.waitForSelector('.fr-sres__row:has-text("Seeing the Ring Nebula")');
  // Saved as a view, with its count; opened as a table.
  await page.locator('summary', { hasText: 'Views' }).click();
  await page.locator('details[open] .fr-menu__item', { hasText: 'Save this search' }).click();
  await page.waitForSelector('[role="status"]:has-text("Saved the search “nebula” in Views")');
  await page.fill('.fr-bigsearch input', '');
  await page.locator('summary', { hasText: 'Views' }).click();
  await page.waitForSelector('details[open] .fr-menu__item:has-text("nebula 1")');
  await page.locator('details[open] .fr-menu__item', { hasText: 'nebula' }).click();
  await page.waitForSelector('.fr-sres__row');
  await page.locator('button', { hasText: 'Open as a table' }).click();
  await page.waitForSelector('.fr-sres-table th a:has-text("Seeing the Ring Nebula")');
  // Shift+Enter: the words as a task, read as quick add reads them.
  await page.fill('.fr-bigsearch input', 'Buy a nebula filter #astro');
  await page.waitForSelector('.fr-task-words:has-text("Buy a nebula filter")');
  await page.keyboard.press('Shift+Enter');
  await page.waitForSelector('[role="status"]:has-text("Added the task Buy a nebula filter")');
  await until(page, async () => (await /** @type {any} */ (window).seymour.library.query('tasks.list', { list: 'open', sort: 'due', limit: 10 })).some((/** @type {any} */ x) => x.title === 'Buy a nebula filter' && /astro/.test(x.tags ?? '')));
  // Things you could add, found by name: one followed already says so; Follow opens Add on it.
  await page.fill('.fr-bigsearch input', 'field notes');
  await page.waitForSelector('.fr-could .fr-rows__row:has-text("Field Notes")', { timeout: 20_000 });
  await page.waitForSelector('.fr-could .fr-chip:has-text("Following")');
  await page.fill('.fr-bigsearch input', 'parkside library');
  await page.waitForSelector('.fr-could .fr-rows__row:has-text("Parkside Library")', { timeout: 20_000 });
  await page.locator('.fr-could .fr-rows__row', { hasText: 'Parkside Library' }).locator('button', { hasText: 'Follow…' }).click();
  await page.waitForSelector('dialog[open]');
  await page.waitForFunction((u) => /** @type {HTMLInputElement | null} */ (document.querySelector('dialog[open] input.fr-input'))?.value === u, `${served.origin}/__library`);
  await page.keyboard.press('Escape');
  // A section's own search: Search everything for the same words.
  await page.evaluate(() => { history.pushState(null, '', '/articles'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.fill('input[aria-label="Search articles"]', 'eyepiece');
  await page.locator('a', { hasText: 'Search everything for “eyepiece”' }).click();
  await page.waitForSelector('.fr-sres__row:has-text("Choosing an eyepiece")');
  assert.deepEqual(errors.filter((e) => !/404/.test(e)), []);
  await context.close();
});

test('Search and Settings on a phone: no table, the section chips on one line, the count only on its chip, how to narrow below the results; Settings brings the open group\'s chip into view; Saved hides zero tiles with no favorites', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/search', { width: 390, height: 844, touch: true });
  const seed = await seedChanges();
  const ep = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Ring Radio', address: 'https://ring.example/feed', format: 'RSS', now: NOW });
  const item = await store.storeFetched({ key: ep.key, section: 'Podcasts' }, { externalId: 'r1', title: 'The Ring Nebula, heard', publishedAt: NOW - DAY, details: { AudioURL: 'https://ring.example/1.mp3' } }, NOW);
  const note = store.addMoment({ kind: 'Note', itemKey: seed.keys.a1, note: 'Look again in March', now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, ...ep.changes, item.change, ...note.changes]);
  // Before typing: how to narrow a search is under the box.
  await page.waitForSelector('.fr-bigsearch + .fr-hint + .fr-search__ops');
  assert.equal(await page.locator('button', { hasText: 'Open as a table' }).count(), 0);
  await page.fill('.fr-bigsearch input', 'ring');
  await page.waitForSelector('.fr-sres__row');
  assert.equal(await page.locator('#fr-search-count').evaluate((e) => e.classList.contains('sy-visually-hidden')), true);
  const chips = page.locator('[aria-label="By section"]');
  assert.equal(await chips.evaluate((e) => getComputedStyle(e).flexWrap), 'nowrap');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways scroll on the page');
  // After the results, not between the box and them.
  assert.equal(await page.locator('.fr-search__ops').evaluate((d) => Boolean(d.previousElementSibling?.matches('div[aria-busy]'))), true);
  // Settings: Privacy, near the end of the row, is in view.
  await page.evaluate(() => { history.pushState(null, '', '/settings/privacy'); dispatchEvent(new PopStateEvent('popstate')); });
  const chip = page.locator('.fr-snav__item[aria-current="page"]');
  await chip.waitFor();
  await page.waitForFunction(() => { const c = document.querySelector('.fr-snav__item[aria-current="page"]'); const r = c?.getBoundingClientRect(); return Boolean(r && r.left >= 0 && r.right <= innerWidth); });
  assert.equal(await page.evaluate(() => scrollY), 0);
  // Saved with a note but no favorites: no grid of zeros.
  await page.evaluate(() => { history.pushState(null, '', '/saved'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('.fr-saved .fr-hint');
  assert.equal(await page.locator('.fr-saved .fr-tiles .fr-tile:has-text("Podcasts")').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Ad-skip memory: the same stretch skipped by hand in two episodes of a show is offered; Always skip skips it, with Undo; the show\'s page lists it, with Remove (10.2.3)', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/podcasts', { bypassCSP: true });
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Night Sky', address: `${served.origin}/__night.rss`, format: 'RSS', now: NOW });
  const eps = await Promise.all(['One', 'Two'].map((title, i) => store.storeFetched({ key: show.key, section: 'Podcasts' },
    { externalId: title, title: `Hour ${title}`, publishedAt: NOW - i * DAY, details: { AudioURL: `${served.origin}/__audio/300?${title}`, DurationSeconds: 300 } }, NOW)));
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...show.changes, ...eps.map((e) => e.change)]);
  const media = () => page.evaluate(() => { const a = /** @type {HTMLAudioElement} */ (/** @type {any} */ (window).seymour.media()); return { at: a.currentTime, paused: a.paused }; });
  /** Plays an episode from a time, then skips forward three times in a row. @param {string} key @param {string} title @param {number} from */
  const skipThrice = async (key, title, from) => {
    await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, `/podcasts/item/${encodeURIComponent(key)}`);
    await page.locator('.fr-episode button', { hasText: 'Play' }).first().click();
    await page.waitForFunction((x) => { const a = /** @type {HTMLAudioElement | null} */ (/** @type {any} */ (window).seymour.media()); return a != null && a.currentSrc.endsWith(`?${x}`) && !a.paused && a.currentTime > 0; }, title);
    await page.evaluate((f) => { /** @type {HTMLAudioElement} */ (/** @type {any} */ (window).seymour.media()).currentTime = f; }, from);
    await page.waitForFunction((f) => /** @type {HTMLAudioElement} */ (/** @type {any} */ (window).seymour.media()).currentTime >= f, from);
    for (let i = 0; i < 3; i += 1) await page.locator('.fr-pbar button[aria-label^="Forward"]').click();
  };
  // Once in the first episode: nothing offered yet. Starting the next episode ends that stretch.
  await skipThrice(eps[0].key, 'One', 60);
  await skipThrice(eps[1].key, 'Two', 58);
  await page.waitForFunction((k) => (/** @type {any} */ (window).seymour.pref('podcasts.skipped')?.[k] ?? []).length === 1, show.key);
  assert.equal(await page.locator('.fr-toast', { hasText: 'Skip it every time' }).count(), 0);
  // Twice: offered when that stretch is done (going back to the first episode ends it), as the part both skipped.
  await page.locator('.fr-pbar button[aria-label="Pause"]').click();
  await page.evaluate(() => { history.pushState(null, '', '/podcasts'); dispatchEvent(new PopStateEvent('popstate')); });
  const offer = page.locator('.fr-toast', { hasText: 'in two episodes of Night Sky. Skip it every time?' });
  await offer.waitFor({ timeout: 15_000 });
  assert.match(await offer.innerText(), /You skipped 1:0\d to 2:(2|3)\d in two episodes/);
  await offer.locator('button', { hasText: 'Always skip' }).click();
  await page.waitForSelector('.fr-toast:has-text("Night Sky skips that stretch from now on")');
  const skips = await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('source.options', { key: k }).then((r) => JSON.parse(r.options).skips), show.key);
  assert.equal(skips.length, 1);
  assert.ok(skips[0].from >= 60 && skips[0].from <= 62 && skips[0].to >= 140 && skips[0].to <= 152, JSON.stringify(skips));
  // Playing into it skips it, with Undo; Undo goes back, and it plays on through.
  await page.locator('.fr-pbar button[aria-label="Play"]').click();
  await page.evaluate((f) => { /** @type {HTMLAudioElement} */ (/** @type {any} */ (window).seymour.media()).currentTime = f; }, skips[0].from - 1.5);
  await page.waitForSelector(`.fr-toast:has-text("Skipped 1:0")`);
  assert.ok((await media()).at >= skips[0].to - 0.5, 'past it');
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await page.waitForTimeout(1500);
  const back = await media();
  assert.ok(back.at >= skips[0].from && back.at < skips[0].from + 10, `back in it and playing on: ${back.at}`);
  await page.locator('.fr-pbar button[aria-label="Pause"]').click();
  // The show's page lists it; Remove stops it.
  await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, `/podcasts/source/${encodeURIComponent(show.key)}`);
  const row = page.locator('.fr-setrow', { hasText: 'Skipped in every episode' });
  await row.locator('.fr-skips li').waitFor();
  assert.match(await row.locator('.fr-skips li').innerText(), /^1:0\d to 2:\d\d/);
  assert.deepEqual(await axeFinds(page, 'a show\'s page with a stretch it skips'), []);
  await row.locator('button[aria-label^="Remove 1:0"]').click();
  await row.locator('text=Nothing yet').waitFor();
  assert.equal(await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('source.options', { key: k }).then((r) => JSON.parse(r.options ?? '{}').skips ?? null), show.key), null);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Listening stats: this week and month from how far into each episode you got, time saved at each show\'s speed, days listened this month, shows listened to most and Recently played (10.8)', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/podcasts', { bypassCSP: true });
  const lib = (/** @type {any[]} */ c) => page.evaluate((x) => /** @type {any} */ (window).seymour.library.change(x), c);
  const fast = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Night Sky', address: `${served.origin}/__night.rss`, format: 'RSS', now: NOW });
  const plain = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Plain Talk', address: `${served.origin}/__plain.rss`, format: 'RSS', now: NOW });
  const ep = (/** @type {any} */ show, /** @type {string} */ id, /** @type {string} */ title, /** @type {number} */ secs) => store.storeFetched({ key: show.key, section: 'Podcasts' },
    { externalId: id, title, publishedAt: NOW - DAY, details: { AudioURL: `${served.origin}/__audio/30`, DurationSeconds: secs } }, NOW);
  const [whole, skipped, half, old] = await Promise.all([ep(fast, 'n1', 'Owls at dusk', 3600), ep(fast, 'n2', 'Comets', 1800), ep(plain, 'p1', 'On short sentences', 2400), ep(plain, 'p2', 'Old news', 900)]);
  // All today's a second apart, so they're one day in the page's time zone (not this machine's).
  await lib([...fast.changes, ...plain.changes, ...[whole, skipped, half, old].map((e) => e.change),
    ...store.editSource(fast.key, { options: { speed: 2 } }),
    // Heard to the end at 2×; marked played without listening; halfway at the Playback setting's 1.5×; last month's.
    ...store.progress(whole.key, 3600, NOW - 1000), ...store.markRead(whole.key, NOW - 1000),
    ...store.markRead(skipped.key, NOW),
    ...store.progress(half.key, 1200, NOW),
    ...store.progress(old.key, 900, NOW - 40 * DAY), ...store.markRead(old.key, NOW - 40 * DAY)]);
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('playback.speed', 1.5));
  await page.locator('button[aria-label="Listening stats"]').click();
  await page.waitForSelector('dialog[open] .fr-stat');
  const tile = (/** @type {string} */ label) => page.locator('dialog[open] .fr-stat', { has: page.locator('dt', { hasText: new RegExp(`^${label}$`) }) }).locator('dd').innerText();
  // An hour and twenty minutes heard; the marked-played one counts nothing, last month's isn't this week's.
  await page.waitForFunction(() => document.querySelector('dialog[open] .fr-stat dd')?.textContent === '1 hr 20 min');
  assert.equal(await tile('Listened this week'), '1 hr 20 min');
  assert.equal(await tile('This month'), '1 hr 20 min', 'forty days ago is never this month');
  // At 2× the hour took 30 minutes; at 1.5× the 20 minutes took 13⅓.
  assert.equal(await tile('Saved by speed this month'), '37 min');
  assert.equal(await tile('Days you listened this month'), '1 day', 'today counts once; forty days ago is never this month');
  assert.deepEqual(await entries(page, '#fr-listen-most ~ .fr-rows li'), ['Night Sky 1 hr', 'Plain Talk 20 min']);
  const recent = await entries(page, '#fr-listen-recent ~ .fr-rows li');
  assert.deepEqual(recent.map((x) => x.split(' · ')[0]), ['On short sentences Plain Talk', 'Owls at dusk Night Sky', 'Old news Plain Talk']);
  assert.match(recent[0], /20 min left$/);
  assert.match(recent[1], /Played$/);
  // It passes the accessibility checks, then a recent one opens its episode.
  await page.addScriptTag({ content: AXE });
  const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document.querySelector('dialog[open]'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
  assert.deepEqual(r.violations.map((/** @type {any} */ v) => `Listening stats: ${v.id}`), []);
  await page.locator('dialog[open] a', { hasText: 'Owls at dusk' }).click();
  await page.waitForFunction(() => location.pathname.startsWith('/podcasts/item/') && !document.querySelector('dialog[open]'));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Glitch hunt 3: a show\'s page speaks of episodes, and Show all its episodes lists only its own, played or not; the list says what\'s left after a dot; Week and Month look different', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/podcasts', { width: 390, height: 844 });
  const lib = (/** @type {any[]} */ c) => page.evaluate((x) => /** @type {any} */ (window).seymour.library.change(x), c);
  const sky = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Night Sky', address: `${served.origin}/__night.rss`, format: 'RSS', now: NOW });
  const talk = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Plain Talk', address: `${served.origin}/__plain.rss`, format: 'RSS', now: NOW });
  const ep = (/** @type {any} */ show, /** @type {string} */ title, /** @type {number} */ i) => store.storeFetched({ key: show.key, section: 'Podcasts' },
    { externalId: title, title, publishedAt: NOW - i * DAY, details: { AudioURL: `${served.origin}/__audio/30`, DurationSeconds: 3000 } }, NOW);
  const [owls, comets, words] = await Promise.all([ep(sky, 'Owls at dusk', 1), ep(sky, 'Comets', 2), ep(talk, 'On short sentences', 1)]);
  await lib([...sky.changes, ...talk.changes, owls.change, comets.change, words.change, ...store.progress(owls.key, 600, NOW), ...store.markRead(comets.key, NOW)]);
  // The list: the length, then what's left, each after a dot.
  await page.waitForSelector('.fr-ep-list .fr-rows__meta');
  assert.match(await page.locator('.fr-ep-list li', { hasText: 'Owls at dusk' }).locator('.fr-rows__meta').innerText(), /· 50 min · 40 min left$/);
  // The show's page: episodes, unplayed, and Mark all played.
  await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, `/podcasts/source/${encodeURIComponent(sky.key)}`);
  await page.waitForSelector('.fr-source .fr-head__sub');
  const sub = await page.locator('.fr-source .fr-head__sub').innerText();
  assert.match(sub, /about 1 episode a month/, 'under one a week reads by the month');
  assert.match(sub, /1 unplayed of 2/);
  assert.equal(await page.locator('.fr-source .fr-head .fr-btn', { hasText: 'Mark all played' }).count(), 1);
  // Show all its episodes: only Night Sky's, the played one too.
  await page.locator('button', { hasText: 'Show all its episodes' }).click();
  await page.waitForFunction(() => location.pathname === '/podcasts' && !location.search);
  await page.waitForFunction(() => [...document.querySelectorAll('.fr-ep-list .fr-rows__title a')].map((a) => a.textContent).sort().join('|') === 'Comets|Owls at dusk');
  // On a phone, the full player has no bar under it repeating it; every other screen has the bar.
  await page.locator('button[aria-label="Play Owls at dusk"]').click();
  await page.waitForSelector('.fr-pbar');
  await page.locator('.fr-pbar__text').click();
  await page.waitForSelector('.fr-player__scrub');
  assert.equal(await page.locator('.fr-pbar').isVisible(), false);
  await page.locator('.fr-player button[aria-label="Pause"], .fr-player__big').first().click();
  await page.goBack();
  await page.waitForSelector('.fr-pbar', { state: 'visible' });
  // Add's hint fits a phone.
  await page.evaluate(() => { history.pushState(null, '', '/home'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('.fr-header button:is([aria-label="Add"], [aria-label="Follow anything"])').click();
  const hint = page.locator('dialog[open] input[aria-label]').first();
  assert.ok(await hint.evaluate((el) => {
    const i = /** @type {HTMLInputElement} */ (el);
    const s = getComputedStyle(i);
    const c = document.createElement('canvas').getContext('2d');
    if (!c) return false;
    c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    return c.measureText(i.placeholder).width <= i.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
  }), 'the placeholder isn\'t cut off');
  await page.keyboard.press('Escape');
  // Saved's long Import button stays inside its card.
  await page.evaluate(() => { history.pushState(null, '', '/saved'); dispatchEvent(new PopStateEvent('popstate')); });
  const inside = await page.locator('.fr-saved-more .fr-btn', { hasText: 'Import bookmarks' }).evaluate((b) => b.getBoundingClientRect().right <= /** @type {HTMLElement} */ (b.closest('.fr-setcard')).getBoundingClientRect().right);
  assert.ok(inside, 'the Import button fits its card');
  // An address that leads nowhere has a way Home.
  await page.evaluate(() => { history.pushState(null, '', '/no-such-place'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('a', { hasText: 'Go to Today' }).click();
  await page.waitForFunction(() => location.pathname === '/home');
  // Events' Week and Month: two different pictures. (Events here has nothing yet, so its views
  // are put away once it knows that: the pictures are read whether they show or not.)
  await page.evaluate(() => { history.pushState(null, '', '/events'); dispatchEvent(new PopStateEvent('popstate')); });
  const icon = (/** @type {string} */ name) => page.locator(`[role="radio"][aria-label="${name}"] svg`).innerHTML();
  await page.waitForSelector('[role="radio"][aria-label="Week"]', { state: 'attached' });
  assert.notEqual(await icon('Week'), await icon('Month'));
  // Search says what the keys do with a keyboard, not on a touch screen.
  await page.evaluate(() => { history.pushState(null, '', '/search'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('.fr-keys-hint', { state: 'attached' });
  assert.equal(await page.locator('.fr-keys-hint').isVisible(), true, 'a mouse and keyboard');
  assert.deepEqual(errors, []);
  await context.close();
  // (Chromium's touch emulation says it has no mouse; Playwright's Firefox doesn't.)
  if (ENGINE !== 'chromium') return;
  const touch = await open('/search', { width: 390, height: 844, touch: true });
  await touch.page.waitForSelector('.fr-keys-hint', { state: 'attached' });
  assert.equal(await touch.page.locator('.fr-keys-hint').isVisible(), false, 'a touch screen');
  assert.deepEqual(touch.errors, []);
  await touch.context.close();
});

test('A note sits above the player bar while something plays, on a phone and a computer, not over its buttons', { skip, timeout: 90_000 }, async () => {
  for (const width of [360, 1280]) {
    const { page, context, errors } = await open('/podcasts', { width, height: 780, touch: width === 360 });
    const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Night Sky', address: `${served.origin}/__night.rss`, format: 'RSS', now: NOW });
    const ep = await store.storeFetched({ key: show.key, section: 'Podcasts' }, { externalId: 'x1', title: 'Owls', publishedAt: NOW, details: { AudioURL: `${served.origin}/__audio/300`, DurationSeconds: 300 } }, NOW);
    await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...show.changes, ep.change]);
    await page.locator('button[aria-label="Play Owls"]').click();
    await page.waitForSelector('.fr-pbar');
    // On a phone, Mark all played is behind the header's More (app/HeadMore.jsx).
    if (width < 600) await page.locator('.fr-headmore summary').click();
    await page.locator('button', { hasText: 'Mark all played' }).click();
    await page.waitForSelector('.fr-toast');
    const g = await page.evaluate(() => ({ toast: document.querySelector('.fr-toast')?.getBoundingClientRect().bottom ?? 0, bar: document.querySelector('.fr-pbar')?.getBoundingClientRect().top ?? 0 }));
    assert.ok(g.toast <= g.bar, `${width}: the note ends (${g.toast}) above the bar (${g.bar})`);
    // The bar's own buttons still answer while the note shows.
    await page.locator('.fr-pbar button[aria-label="Pause"]').click();
    await page.waitForSelector('.fr-pbar button[aria-label="Play"]');
    assert.deepEqual(errors, []);
    await context.close();
  }
});

test('On a phone, a screen\'s less-used header actions sit behind More, which closes after a plain action and stays open while a sheet it opened is open; on a computer they show in place', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/tasks', { width: 400, height: 800 });
  const more = page.locator('.fr-headmore');
  await more.locator('summary').click();
  await more.locator('button', { hasText: 'Add a free trial' }).click();
  await page.waitForSelector('dialog[open]');
  assert.equal(await more.evaluate((d) => /** @type {HTMLDetailsElement} */ (d).open), true, 'open while its sheet is');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open]', { state: 'detached' });
  await page.waitForFunction(() => !(/** @type {HTMLDetailsElement | null} */ (document.querySelector('.fr-headmore')))?.open);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator('.fr-head button', { hasText: 'Add a free trial' }).waitFor();
  assert.equal(await page.locator('.fr-headmore').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Links among words look like links: About\'s Send feedback, What\'s new, Help, Privacy and Terms', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/settings/about');
  const link = page.locator('.fr-setcard a', { hasText: 'Send feedback' });
  await link.waitFor();
  const looks = await link.evaluate((a) => { const s = getComputedStyle(a); const p = getComputedStyle(/** @type {Element} */ (a.parentElement)); return { underlined: s.textDecorationLine.includes('underline'), color: s.color !== p.color }; });
  assert.deepEqual(looks, { underlined: true, color: true });
  assert.deepEqual(errors, []);
  await context.close();
});

test('The weather on an event\'s page (7.2.8): off until turned on; then the forecast at its start, found from its address once and kept; none for an online event', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/events', { bypassCSP: true });
  const lib = (/** @type {any[]} */ c) => page.evaluate((x) => /** @type {any} */ (window).seymour.library.change(x), c);
  const cal = await store.followSource({ section: 'Events', kind: 'Calendar', name: 'Downtown', address: 'https://downtown.example/events.ics', format: 'iCal', now: NOW });
  const at = NOW + DAY;
  const park = await store.storeFetched({ key: cal.key, section: 'Events' }, { externalId: 'w1', title: 'Concert in the park', publishedAt: NOW, details: { StartsAt: at, Place: 'Curtis Hixon Park', Address: 'Tampa, FL' } }, NOW);
  const talk = await store.storeFetched({ key: cal.key, section: 'Events' }, { externalId: 'w2', title: 'Online talk', publishedAt: NOW, details: { StartsAt: at, OnlineURL: 'https://meet.example/talk' } }, NOW);
  await lib([...cal.changes, park.change, talk.change]);
  await page.evaluate(([a, b, s]) => /** @type {any} */ (window).seymour.library.eventDates([{ item: a, dates: [[s, s + 3600_000]] }, { item: b, dates: [[s, s + 3600_000]] }]), [park.key, talk.key, at]);
  const go = (/** @type {string} */ k) => page.evaluate(([key, s]) => { history.pushState(null, '', `/events/item/${encodeURIComponent(key)}?at=${s}`); dispatchEvent(new PopStateEvent('popstate')); }, [k, at]);
  site.located = 0;
  await go(park.key);
  await page.waitForSelector('h1#fr-title:has-text("Concert in the park")');
  await page.waitForTimeout(500);
  assert.equal(await page.locator('.fr-event-weather').count(), 0, 'off by default');
  assert.equal(site.located, 0, 'nothing asked while it\'s off');
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('events.weather', true));
  await page.waitForSelector('.fr-event-weather');
  assert.equal(await page.locator('.fr-event-weather dd').innerText(), '64°F, partly cloudy\nForecast from MET Norway');
  // Found once and kept with the event, for the map and other devices.
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('events.item', { key: k }).then((r) => r?.lat === 27.95 && r?.lon === -82.46), park.key);
  assert.equal(site.located, 1);
  assert.deepEqual(await axeFinds(page, 'an event with its weather'), []);
  await go(talk.key);
  await page.waitForSelector('h1#fr-title:has-text("Online talk")');
  await page.waitForTimeout(500);
  assert.equal(await page.locator('.fr-event-weather').count(), 0, 'online: no weather');
  assert.equal(site.located, 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Events\' Map view (7.1.1): pins where events happen, an address found once and kept, online ones listed under the map; MapLibre under Seymour\'s own policy', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/events', { bypassCSP: false });
  // OpenFreeMap's style, as a plain gray map (the tests reach no outside site).
  await context.route('https://tiles.openfreemap.org/**', (/** @type {any} */ r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ version: 8, sources: {}, layers: [{ id: 'land', type: 'background', paint: { 'background-color': '#e8e4da' } }] }) }));
  const lib = (/** @type {any[]} */ c) => page.evaluate((x) => /** @type {any} */ (window).seymour.library.change(x), c);
  const cal = await store.followSource({ section: 'Events', kind: 'Calendar', name: 'Downtown', address: 'https://downtown.example/events.ics', format: 'iCal', now: NOW });
  const at = NOW + DAY;
  const ev = (/** @type {string} */ id, /** @type {string} */ title, /** @type {any} */ details) => store.storeFetched({ key: cal.key, section: 'Events' }, { externalId: id, title, publishedAt: NOW, details: { StartsAt: at, ...details } }, NOW);
  const [pinned, found, online] = await Promise.all([
    ev('m1', 'Star party', { Place: 'Ybor City', Latitude: 27.96, Longitude: -82.44 }),
    ev('m2', 'Concert in the park', { Place: 'Curtis Hixon Park', Address: 'Tampa, FL' }),
    ev('m3', 'Online talk', { OnlineURL: 'https://meet.example/talk' }),
  ]);
  await lib([...cal.changes, pinned.change, found.change, online.change]);
  await page.evaluate(([keys, s]) => /** @type {any} */ (window).seymour.library.eventDates(keys.map((k) => ({ item: k, dates: [[s, s + 3600_000]] }))), [[pinned.key, found.key, online.key], at]);
  site.located = 0;
  await page.locator('[role="radio"][aria-label="Map"]').click();
  await page.waitForSelector('.fr-event-map');
  await page.waitForSelector('.fr-event-map .fr-hint:has-text("2 on the map")', { timeout: 20_000 }).catch(async (e) => { throw new Error(`${e.message}\n${JSON.stringify(await page.evaluate(() => ({ hint: document.querySelector('.fr-event-map')?.textContent?.slice(0, 300), html: document.querySelector('.fr-event-map')?.outerHTML.slice(0, 400) })))}\nerrors: ${errors.join(' | ').slice(0, 1500)}`); });
  assert.match(await page.locator('.fr-event-map > .fr-hint').innerText(), /^2 on the map · 1 without a place$/);
  assert.equal(site.located, 1, 'the address found once');
  await page.waitForFunction((k) => /** @type {any} */ (window).seymour.library.query('events.item', { key: k }).then((r) => r?.lat === 27.95), found.key);
  // The map drew (WebGL in this browser), with a pin for each placed event; a pin opens its card.
  await page.waitForSelector('.fr-event-map__map canvas, .fr-event-map__none', { timeout: 20_000 }).catch(async (e) => { throw new Error(`${e.message}\n${JSON.stringify(await page.evaluate(() => document.querySelector('.fr-event-map')?.outerHTML.slice(0, 600)))}\nerrors: ${errors.join(' | ').slice(0, 2000)}`); });
  const drew = await page.locator('.fr-event-map__map canvas').count();
  if (drew) {
    await page.waitForFunction(() => document.querySelectorAll('.fr-map-pin').length === 2);
    await page.locator('.fr-map-pin[aria-label="Star party"]').click();
    await page.waitForSelector('.maplibregl-popup a:has-text("Star party")');
  } else {
    await page.waitForSelector('.fr-event-map__none');
  }
  // Under the map, every event, placed ones first.
  assert.deepEqual(await entries(page, '.fr-event-map .fr-rows__title'), ['Star party', 'Concert in the park', 'Online talk']);
  assert.match(await page.locator('.fr-event-map .fr-rows__row', { hasText: 'Online talk' }).innerText(), /Online/);
  assert.deepEqual(errors.filter((e) => !/WebGL|webgl/.test(e)), []);
  await context.close();
});

test('The map on an event\'s page (7.2): Show the map draws it with the event\'s pin, nothing sent until then; Always shows it; none for an online event', { skip, timeout: 120_000 }, async () => {
  // Seymour's own policy is checked with the Map view below (the same MapLibre); here axe needs it off.
  const { page, context, errors } = await open('/events', { bypassCSP: true });
  let tiles = 0;
  await context.route('https://tiles.openfreemap.org/**', (/** @type {any} */ r) => { tiles += 1; return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ version: 8, sources: {}, layers: [{ id: 'land', type: 'background', paint: { 'background-color': '#e8e4da' } }] }) }); });
  const lib = (/** @type {any[]} */ c) => page.evaluate((x) => /** @type {any} */ (window).seymour.library.change(x), c);
  const cal = await store.followSource({ section: 'Events', kind: 'Calendar', name: 'Downtown', address: 'https://downtown.example/events.ics', format: 'iCal', now: NOW });
  const at = NOW + DAY;
  const park = await store.storeFetched({ key: cal.key, section: 'Events' }, { externalId: 's1', title: 'Concert in the park', publishedAt: NOW, details: { StartsAt: at, Place: 'Curtis Hixon Park', Address: 'Tampa, FL' } }, NOW);
  const talk = await store.storeFetched({ key: cal.key, section: 'Events' }, { externalId: 's2', title: 'Online talk', publishedAt: NOW, details: { StartsAt: at, OnlineURL: 'https://meet.example/talk' } }, NOW);
  await lib([...cal.changes, park.change, talk.change]);
  await page.evaluate(([a, b, s]) => /** @type {any} */ (window).seymour.library.eventDates([{ item: a, dates: [[s, s + 3600_000]] }, { item: b, dates: [[s, s + 3600_000]] }]), [park.key, talk.key, at]);
  const go = (/** @type {string} */ k) => page.evaluate(([key, s]) => { history.pushState(null, '', `/events/item/${encodeURIComponent(key)}?at=${s}`); dispatchEvent(new PopStateEvent('popstate')); }, [k, at]);
  site.located = 0;
  await go(park.key);
  await page.waitForSelector('h1#fr-title:has-text("Concert in the park")');
  const show = page.locator('.fr-toolbar button', { hasText: 'Show the map' });
  await show.waitFor();
  await page.waitForTimeout(500);
  assert.equal(await page.locator('.fr-event-snippet').count(), 0, 'no map until asked');
  assert.equal(tiles + site.located, 0, 'nothing sent until asked');
  assert.equal(await show.getAttribute('aria-expanded'), 'false');
  await show.click();
  await page.waitForSelector('.fr-event-snippet__map canvas, p.fr-event-snippet', { timeout: 20_000 }).catch(async (e) => { throw new Error(`${e.message}\n${JSON.stringify(await page.evaluate(() => document.querySelector('.fr-event-snippet')?.outerHTML.slice(0, 500)))}\nerrors: ${errors.join(' | ').slice(0, 1500)}`); });
  assert.equal(site.located, 1, 'its address found once');
  if (await page.locator('.fr-event-snippet__map canvas').count()) {
    await page.waitForSelector('.fr-event-snippet__map .fr-map-pin');
    assert.equal(await page.locator('.fr-event-snippet__map').getAttribute('aria-label'), 'Map of Curtis Hixon Park');
    assert.ok(tiles > 0, 'the map pictures asked for');
  } else {
    assert.match(await page.locator('p.fr-event-snippet').innerText(), /WebGL/);
  }
  const hide = page.locator('.fr-toolbar button', { hasText: 'Hide the map' });
  assert.equal(await hide.getAttribute('aria-expanded'), 'true');
  assert.deepEqual(await axeFinds(page, 'an event with its map'), []);
  await hide.click();
  await page.waitForFunction(() => !document.querySelector('.fr-event-snippet'));
  // Online: no map and nothing to show.
  await go(talk.key);
  await page.waitForSelector('h1#fr-title:has-text("Online talk")');
  assert.equal(await page.locator('.fr-toolbar button', { hasText: 'Show the map' }).count(), 0);
  // Always: shown as the page opens, from the place already kept (not asked again).
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('events.map', 'always'));
  await go(park.key);
  await page.waitForSelector('h1#fr-title:has-text("Concert in the park")');
  await page.waitForSelector('.fr-event-snippet');
  await page.waitForSelector('.fr-toolbar button:has-text("Hide the map")');
  assert.equal(site.located, 1);
  assert.deepEqual(errors.filter((e) => !/WebGL|webgl/.test(e)), []);
  await context.close();
});

test('Home: its widgets from every section, each opening its table; Needs attention only when something\'s wrong; Continue and Up next with time left; Tasks; Coming up; I have N minutes; Car mode', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Night Sky', address: `${served.origin}/__night.rss`, format: 'RSS', now: NOW });
  const eps = await Promise.all([['h1', 'Owls at dusk', 1800], ['h2', 'Comets', 600]].map(([id, title, secs], i) => store.storeFetched({ key: show.key, section: 'Podcasts' },
    { externalId: String(id), title: String(title), publishedAt: NOW - i * 3600_000, details: { AudioURL: `${served.origin}/__audio/30`, DurationSeconds: Number(secs) } }, NOW)));
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const late = store.addTask({ title: 'Return the library books', dueAt: today.getTime() - DAY, now: NOW });
  const soon = store.addTask({ title: 'Clean the telescope', dueAt: today.getTime() + DAY, now: NOW });
  const words = await store.storeFetched({ key: seed.keys.plain, section: 'Articles' }, { externalId: 'w5', title: 'A five-minute read', publishedAt: NOW - 600_000, details: { WordCount: 1100 } }, NOW);
  await lib('change', [...seed.changes, ...show.changes, ...eps.map((e) => e.change), ...late.changes, ...soon.changes, words.change,
    ...store.progress(eps[0].key, 600, NOW), ...store.queue(eps[1].key, 'a0', NOW)]);
  // Its dates, as the checker writes them for a calendar's events.
  await lib('eventDates', [{ item: seed.keys.e1, dates: [[NOW + 2 * DAY, NOW + 2 * DAY + 3600_000]] }]);
  await page.waitForSelector('.fr-widget');
  const widgets = () => entries(page, '.fr-widget__head h2');
  // Needs attention isn't there: nothing's wrong.
  await page.waitForSelector('.fr-widget h2:has-text("Continue")');
  assert.ok(!(await widgets()).includes('Needs attention'));
  // Continue: partway through, with the time left; Up next with its total.
  await page.waitForSelector('.fr-widget:has(h2:has-text("Continue")) .fr-wsub:has-text("20 min left in all")');
  await page.waitForSelector('.fr-widget:has(h2:has-text("Up next")) .fr-wsub:has-text("1 queued · about 10 min")');
  // An article opened (so counted as read) and left at 40% of its ten minutes waits there too (0.8.4); one read to 97% is finished.
  const [long, done] = await Promise.all([['c1', 'A ten-minute read'], ['c2', 'Read to the end']].map(([id, title]) => store.storeFetched({ key: seed.keys.plain, section: 'Articles' }, { externalId: id, title, publishedAt: NOW - 900_000, details: { WordCount: 2300 } }, NOW)));
  await lib('change', [long.change, done.change, ...store.markRead(long.key, NOW), ...store.progress(long.key, 400, NOW), ...store.markRead(done.key, NOW), ...store.progress(done.key, 970, NOW)]);
  await page.waitForSelector('.fr-widget:has(h2:has-text("Continue")) .fr-wsub:has-text("26 min left in all")');
  assert.match(await page.locator('.fr-widget:has(h2:has-text("Continue")) .fr-wcard', { hasText: 'A ten-minute read' }).innerText(), /6 min left/);
  assert.equal(await page.locator('.fr-widget:has(h2:has-text("Continue")) .fr-wcard', { hasText: 'Read to the end' }).count(), 0);
  // At 2× (Settings, Playback), the episodes' time left is halved and says so; reading isn't; off, it's at 1× again.
  const setPref = (/** @type {string} */ k, /** @type {any} */ v) => page.evaluate(([key, value]) => /** @type {any} */ (window).seymour.setPref(key, value), [k, v]);
  await setPref('playback.speed', 2);
  await page.waitForSelector('.fr-widget:has(h2:has-text("Continue")) .fr-wsub:has-text("16 min left in all")');
  assert.ok((await entries(page, '.fr-widget:has(h2:has-text("Continue")) .fr-wcard .fr-rows__meta')).some((x) => /10 min left at 2×$/.test(x)));
  assert.match(await page.locator('.fr-widget:has(h2:has-text("Continue")) .fr-wcard', { hasText: 'A ten-minute read' }).innerText(), /6 min left$/m);
  await page.waitForSelector('.fr-widget:has(h2:has-text("Up next")) .fr-wsub:has-text("1 queued · about 5 min")');
  assert.match(await page.locator('.fr-widget:has(h2:has-text("Up next")) .fr-wlist').innerText(), /5 min at 2×/);
  await setPref('playback.timeAtSpeed', false);
  await page.waitForSelector('.fr-widget:has(h2:has-text("Continue")) .fr-wsub:has-text("26 min left in all")');
  await setPref('playback.timeAtSpeed', true);
  await setPref('playback.speed', 1);
  // Tasks: overdue first, then the next few days; ticking one completes it.
  await page.waitForFunction(() => [...document.querySelectorAll('.fr-widget:has(h2 a[href$="/tasks"]) .fr-wrow__title')].map((x) => x.textContent).join('|') === 'Return the library books|Clean the telescope');
  await page.locator('input[aria-label="Complete Return the library books"]').check();
  await page.waitForFunction(() => ![...document.querySelectorAll('.fr-wrow__title')].some((x) => x.textContent === 'Return the library books'));
  // Coming up: the star party, in two days.
  await page.waitForSelector('.fr-widget:has(h2:has-text("Coming up")) .fr-wrow__title:has-text("Star party")');
  // I have N minutes: what fits in 10, then in 30.
  const fits = () => entries(page, '.fr-widget:has(h2:has-text("I have")) .fr-wrow__title');
  await page.locator('.fr-widget:has(h2:has-text("I have")) [role="radio"]', { hasText: '10 min' }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('.fr-widget:has(h2) .fr-wrow__title')].some((x) => x.textContent === 'A five-minute read'));
  assert.ok(!(await fits()).includes('Comets'), 'ten minutes: the five-minute read, and no room left for a ten-minute episode');
  await page.locator('.fr-widget:has(h2:has-text("I have")) [role="radio"]', { hasText: '30 min' }).click();
  await page.waitForSelector('.fr-widget:has(h2:has-text("I have")) .fr-wrow__title:text-is("Comets")');
  // Section counts, and a widget's header opens its table.
  await page.waitForSelector('.fr-widget:has(h2:has-text("Section counts")) .fr-tile:has-text("Articles")');
  await page.locator('.fr-widget__head a', { hasText: 'Up next' }).click();
  await page.waitForSelector('.fr-upnext');
  // Car mode: the player large.
  await page.evaluate(() => { history.pushState(null, '', '/car'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('.fr-car__big', { hasText: 'Play Comets' }).click();
  await page.waitForSelector('.fr-car__title:has-text("Comets")');
  await page.waitForSelector('.fr-car__btn--main[aria-label="Pause"]');
  // Something wrong: Needs attention comes first.
  await page.evaluate((k) => /** @type {any} */ (window).seymour.library.deviceWrite([{ table: 'Feeds', key: k, values: { Health: 'Broken' } }]), seed.keys.plain);
  await page.evaluate(() => { history.pushState(null, '', '/home'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('.fr-widget h2:has-text("Needs attention")');
  assert.equal((await widgets())[0], 'Needs attention');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Customizing Home: widgets off, sized, moved and filtered, a duplicate, Catch up with Undo, j and k, a layout offered to another device; folded on a phone', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  await lib('change', seed.changes);
  await page.waitForSelector('.fr-widget h2:has-text("Newest")');
  const names = () => entries(page, '.fr-widget__head h2');
  // The Today line, and Catch up with Undo.
  await page.waitForSelector('.fr-head__sub:has-text("3 new items")');
  await page.locator('.fr-head button', { hasText: 'Catch up' }).click();
  await page.waitForSelector('[role="status"]:has-text("Marked 3 new things read")');
  await page.waitForSelector('.fr-head__sub:has-text("0 new items")');
  await page.locator('[role="status"] button', { hasText: 'Undo' }).click();
  await page.waitForSelector('.fr-head__sub:has-text("3 new items")');
  // Customize: one off, one wider, one moved up, Newest kept to a tag.
  await page.locator('.fr-head button', { hasText: 'Customize' }).click();
  await page.locator('dialog[open] .fr-custom__row', { hasText: 'Recent favorites' }).locator('input[type="checkbox"]').uncheck();
  await page.locator('dialog[open] [aria-label="How wide Up next is"] [role="radio"]', { hasText: '2' }).click();
  await page.locator('dialog[open] button[aria-label="Move up: Tasks"]').click();
  await page.selectOption('dialog[open] select[aria-label="What Newest shows"]', `tag:${seed.keys.weekend}`);
  await page.locator('dialog[open] button[aria-label="Close"]').click();
  await page.waitForSelector('.fr-widget h2:has-text("Newest: #weekend")');
  assert.ok(!(await names()).includes('Recent favorites'));
  // Its size is the slot's --w-size; on a computer the packed grid adds the rows it spans.
  assert.match(String(await page.locator('.fr-wslot', { has: page.locator('h2:has-text("Up next")') }).getAttribute('style')), /^--w-size: 2;/);
  const order = await names();
  assert.ok(order.indexOf('Tasks') < order.indexOf('Up next'), 'Tasks moved up');
  assert.deepEqual(await entries(page, '.fr-widget:has(h2:has-text("Newest")) .fr-wrow__title'), ['Seeing the Ring Nebula']);
  // A duplicate from a widget's menu, with its own filter.
  await page.locator('summary[aria-label="More for Newest: #weekend"]').click();
  await page.locator('details[open] .fr-menu__item', { hasText: 'Duplicate' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-widget h2').length > 0 && [...document.querySelectorAll('.fr-widget h2')].filter((h) => h.textContent?.startsWith('Newest')).length === 2);
  // Hide, with Undo.
  await page.locator('summary[aria-label="More for Coming up"]').click();
  await page.locator('details[open] .fr-menu__item', { hasText: 'Hide' }).click();
  await page.waitForFunction(() => ![...document.querySelectorAll('.fr-widget h2')].some((h) => h.textContent === 'Coming up'));
  await page.locator('[role="status"] button', { hasText: 'Undo' }).click();
  await page.waitForSelector('.fr-widget h2:has-text("Coming up")');
  // j moves to the first widget.
  await page.locator('body').click({ position: { x: 5, y: 790 } });
  await page.keyboard.press('j');
  await page.waitForFunction(() => document.activeElement?.classList.contains('fr-widget'));
  // Copy to my other devices: another device is asked first.
  await page.locator('.fr-head button', { hasText: 'Customize' }).click();
  await page.locator('dialog[open] button', { hasText: 'Copy this layout to my other devices' }).click();
  await page.waitForSelector('[role="status"]:has-text("Offered to your other devices")');
  await page.keyboard.press('Escape');
  // As another device would see it: its own layout, and the offer.
  await lib('deviceWrite', [{ table: 'DeviceSettings', key: 'home.layout', values: { value: null } }, { table: 'DeviceSettings', key: 'home.sharedSeen', values: { value: 0 } }]);
  await page.waitForSelector('.fr-home__offer:has-text("has a Home layout to share")');
  await page.locator('.fr-home__offer button', { hasText: 'Use it here' }).click();
  await page.waitForSelector('.fr-widget h2:has-text("Newest: #weekend")');
  await page.waitForFunction(() => !document.querySelector('.fr-home__offer'));
  // On a phone: one column, each widget folds to its header.
  await page.setViewportSize({ width: 390, height: 800 });
  await page.locator('button[aria-label="Fold Tasks"]').click();
  await page.waitForFunction(() => !document.querySelector('.fr-widget:has(h2 a[href$="/tasks"]) .fr-widget__body'));
  await page.locator('button[aria-label="Open Tasks"]').click();
  await page.waitForSelector('.fr-widget:has(h2 a[href$="/tasks"]) .fr-widget__body');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Add a person yourself: a name and a note, their page opens; in People\'s list; when their name turns up as a byline, Seymour asks if it\'s them', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/people');
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const go = (/** @type {string} */ path) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  await page.waitForSelector('.fr-empty:has-text("No people yet")');
  await page.locator('.fr-head button', { hasText: 'Add a person' }).click();
  const add = page.locator('.fr-people__add button[type="submit"]');
  assert.equal(await add.isDisabled(), true, 'a name first');
  await page.fill('.fr-people__add input[aria-label="Name"]', '  Sam   Rivera ');
  await page.fill('.fr-people__add input[aria-label="A note (optional)"]', 'Neighbor; has the long ladder');
  await add.click();
  await page.waitForSelector('.fr-toast:has-text("Added Sam Rivera")');
  await page.waitForFunction(() => location.pathname.startsWith('/people/') && document.querySelector('h1')?.textContent?.includes('Sam Rivera'));
  assert.equal(await page.locator('.fr-person textarea').inputValue(), 'Neighbor; has the long ladder');
  await go('/people');
  await page.waitForSelector('.fr-person-card:has-text("Sam Rivera")');
  // Their name as a byline: asked about, not linked until you say so.
  const site = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Town Crier', address: 'https://crier.example/feed', format: 'RSS', now: NOW });
  const post = await store.storeFetched({ key: site.key, section: 'Articles' }, { externalId: 'r1', title: 'Ladders, safely', author: 'Sam Rivera', publishedAt: NOW - DAY }, NOW);
  await lib('change', [...site.changes, post.change]);
  await page.waitForSelector('.fr-people__ask:has-text("Sam Rivera")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('A person\'s dates and keeping in touch: a birthday given with the year they were born comes around every year, links back to them, and can be removed with Undo; reach out every month is a task that links to them; Not set stops it', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/people');
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const go = (/** @type {string} */ path) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  const sam = store.addPerson({ name: 'Sam Rivera', now: NOW });
  await lib('change', sam.changes);
  await go(`/people/${encodeURIComponent(sam.key)}`);
  await page.waitForSelector('h2:has-text("Dates and keeping in touch")');
  // Three days from now, in 1990.
  const born = await page.evaluate(() => { const d = new Date(); const x = new Date(1990, d.getMonth(), d.getDate() + 3); return `1990-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; });
  await page.locator('.fr-pdates button', { hasText: 'Add a date' }).click();
  await page.locator('.fr-pdates__add input[aria-label="The day"]').fill(born);
  await page.locator('.fr-pdates__add button[type="submit"]').click();
  await page.waitForSelector('.fr-toast:has-text("Added Sam Rivera’s birthday")');
  await page.waitForSelector('.fr-pdates .fr-rows__row:has-text("Sam Rivera’s birthday")');
  await page.waitForFunction(() => /In 3 days/.test(document.querySelector('.fr-pdates .fr-rows__row')?.textContent ?? ''));
  // Its page says whose it is.
  await page.locator('.fr-pdates .fr-rows__row a', { hasText: 'Sam Rivera’s birthday' }).click();
  await page.waitForSelector('h1#fr-title:has-text("Sam Rivera’s birthday")');
  await page.locator('.fr-head__sub a', { hasText: 'Sam Rivera' }).click();
  await page.waitForSelector('h2:has-text("Dates and keeping in touch")');
  // Reach out every month: a task due in a month, linking to them.
  await page.locator('.fr-pdates__touch select').selectOption({ label: 'Every month' });
  await page.waitForSelector('.fr-toast:has-text("A task to reach out to Sam Rivera is in Tasks")');
  await page.waitForSelector('.fr-pdates__touch a:has-text("Next:")');
  const task = (await lib('query', 'people.touch', { key: sam.key }));
  assert.equal(task.title, 'Reach out to Sam Rivera');
  assert.equal(task.rule, 'FREQ=MONTHLY;X-FROM=COMPLETION');
  const due = new Date(task.dueAt); const want = await page.evaluate(() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() + 1); return [d.getFullYear(), d.getMonth()]; });
  assert.deepEqual([due.getFullYear(), due.getMonth()], want, 'about a month from today');
  await page.locator('.fr-pdates__touch a', { hasText: 'Next:' }).click();
  await page.waitForFunction(() => location.pathname.startsWith('/tasks/'));
  const toThem = page.locator('.fr-task-links a', { hasText: 'Sam Rivera' });
  assert.equal(await toThem.getAttribute('target'), null, 'their page opens here');
  await toThem.click();
  await page.waitForSelector('h2:has-text("Dates and keeping in touch")');
  // Every three months instead, then Not set.
  await page.locator('.fr-pdates__touch select').selectOption({ label: 'Every three months' });
  await until(page, async (k) => (await /** @type {any} */ (window).seymour.library.query('people.touch', { key: k })).rule === 'FREQ=MONTHLY;INTERVAL=3;X-FROM=COMPLETION', sam.key);
  await page.locator('.fr-pdates__touch select').selectOption({ label: 'Not set' });
  await page.waitForSelector('.fr-toast:has-text("No more reminders to reach out to Sam Rivera")');
  await until(page, async (k) => (await /** @type {any} */ (window).seymour.library.query('people.touch', { key: k })).key === null, sam.key);
  // Removed, with Undo.
  await page.locator('.fr-pdates button[aria-label="Remove Sam Rivera’s birthday"]').click();
  await page.waitForFunction(() => !document.querySelector('.fr-pdates .fr-rows__row'));
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await page.waitForSelector('.fr-pdates .fr-rows__row:has-text("Sam Rivera’s birthday")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('A trip: a project given its days and where shows them day by day, with your events, its tasks and what you wrote on each; how long until; turned off, gone', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/projects');
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const go = (/** @type {string} */ path) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  const day = (/** @type {number} */ n, h = 0) => page.evaluate(([k, hr]) => { const d = new Date(); d.setHours(hr, 0, 0, 0); d.setDate(d.getDate() + k); return [`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, d.getTime()]; }, [n, h]);
  const [first, firstAt] = await day(2, 9);
  const [, secondAt] = await day(3, 0);
  const [last, dinnerAt] = await day(4, 19);
  const trip = store.addProject({ name: 'Denver', now: NOW });
  const pack = store.addTask({ title: 'Pack the boots', projectKey: trip.key, dueAt: secondAt, now: NOW });
  const dinner = await store.addEvent({ title: 'Dinner at Bistro', startsAt: dinnerAt, endsAt: null, allDay: false, zone: null, place: 'Larimer Square', summary: null, recurrence: null, url: null, uid: null, now: NOW });
  const flight = await store.addEvent({ title: 'Flight out', startsAt: firstAt, endsAt: null, allDay: false, zone: null, place: null, summary: null, recurrence: null, url: null, uid: null, now: NOW });
  const entry = store.addJournalEntry({ date: first, body: 'Mountains out the window.', status: 'Final', now: NOW });
  await lib('change', [...trip.changes, ...pack.changes, ...dinner.changes, ...flight.changes, ...entry.changes]);
  await lib('eventDates', [{ item: dinner.key, dates: [[dinnerAt, null]] }, { item: flight.key, dates: [[firstAt, null]] }]);
  await go(`/projects/${encodeURIComponent(trip.key)}`);
  await page.locator('#fr-project-trip').waitFor();
  await page.locator('label:has-text("A trip") input[type="checkbox"]').check();
  // Where, being typed in as the first day's save lands (its field still focused): what's
  // typed stays (it used to be wiped, which made this test fail now and then).
  await page.locator('input[aria-label="Where"]').fill('Denver, Colorado');
  await page.locator('input[aria-label="First day"]').evaluate((el, v) => { /** @type {HTMLInputElement} */ (el).value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, first);
  await until(page, async (k) => (await /** @type {any} */ (window).seymour.library.query('projects.item', { key: k })).tripStart != null, trip.key);
  await page.waitForFunction((d) => /** @type {HTMLInputElement} */ (document.querySelector('input[aria-label="First day"]')).value === d && document.querySelector('.fr-trip'), first);
  assert.equal(await page.locator('input[aria-label="Where"]').inputValue(), 'Denver, Colorado');
  await page.locator('input[aria-label="Last day"]').fill(last);
  await page.locator('input[aria-label="Where"]').blur();
  const days = page.locator('.fr-trip__day');
  await page.waitForFunction(() => document.querySelectorAll('.fr-trip__day').length === 3);
  await page.locator('.fr-trip .fr-hint:text-is("Denver, Colorado · In 2 days")').waitFor();
  await days.nth(0).locator('a', { hasText: 'Flight out' }).waitFor();
  await days.nth(0).locator('a', { hasText: 'Mountains out the window.' }).waitFor();
  await days.nth(1).locator('a', { hasText: 'Pack the boots' }).waitFor();
  await days.nth(2).locator('li:has-text("Dinner at Bistro") .fr-hint:has-text("Larimer Square")').waitFor();
  // Not a trip any more: its days gone, and the day by day with them.
  await page.locator('label:has-text("A trip") input[type="checkbox"]').uncheck();
  await page.waitForFunction(() => !document.querySelector('.fr-trip'));
  const p = await lib('query', 'projects.item', { key: trip.key });
  assert.deepEqual([p.hasTrip, p.tripStart], [1, null]);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Goals: added at the top of Projects with why and by when; projects put under it from the goal and from a project\'s page; progress from their tasks; one taken out with Undo; Mark done hides it until done ones are shown; Delete with Undo', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/projects');
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const go = (/** @type {string} */ path) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  const plan = store.addProject({ name: 'Training plan', now: NOW });
  const gear = store.addProject({ name: 'Gear', now: NOW });
  const tasks = [store.addTask({ title: 'Run 5K', projectKey: plan.key, now: NOW }), store.addTask({ title: 'Run 10K', projectKey: plan.key, now: NOW }), store.addTask({ title: 'Buy shoes', projectKey: gear.key, now: NOW })];
  await lib('change', [...plan.changes, ...gear.changes, ...tasks.flatMap((x) => x.changes), ...store.taskStatus(tasks[0].key, 'Done', NOW)]);
  await page.waitForSelector('h2:has-text("Goals")');
  await page.waitForSelector('.fr-goals .fr-hint:has-text("What are your projects for?")');
  await page.locator('.fr-goals button', { hasText: 'Add a goal' }).click();
  const form = page.locator('form.fr-goal-form');
  await form.locator('label:has(> .fr-label:text-is("Goal")) input').fill('Run a half marathon');
  await form.locator('label:has(> .fr-label:text-is("Why it matters")) input').fill('Feel strong at 40');
  const by = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 90); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  await form.locator('label:has(> .fr-label:text-is("By when")) input').fill(by);
  await form.locator('button[type="submit"]').click();
  await page.waitForSelector('.fr-toast:has-text("Added the goal Run a half marathon")');
  const card = page.locator('.fr-goal-card', { hasText: 'Run a half marathon' });
  await card.locator('.fr-goal-card__why:text-is("Feel strong at 40")').waitFor();
  await card.locator('.fr-hint', { hasText: 'No projects under it yet.' }).waitFor();
  // From the goal: Training plan under it. Its progress: 1 of 2.
  await card.locator('select[aria-label="Put a project under Run a half marathon"]').selectOption({ label: 'Training plan' });
  await page.waitForSelector('.fr-toast:has-text("Training plan is under Run a half marathon now")');
  await card.locator('.fr-goal-card__projects a', { hasText: 'Training plan' }).waitFor();
  await card.locator('.fr-progress[aria-label="1 of 2 done"]').waitFor();
  await card.locator('.fr-hint', { hasText: /by .*1 project/ }).waitFor();
  // From Gear's page: its goal. Back on Projects, 1 of 3.
  await go(`/projects/${encodeURIComponent(gear.key)}`);
  await page.locator('#fr-project-goal').waitFor();
  await page.locator('select[aria-labelledby="fr-project-goal"]').selectOption({ label: 'Run a half marathon' });
  await until(page, async (k) => (await /** @type {any} */ (window).seymour.library.query('projects.item', { key: k })).goalName === 'Run a half marathon', gear.key);
  await go('/projects');
  await card.locator('.fr-progress[aria-label="1 of 3 done"]').waitFor();
  // Gear taken out, with Undo.
  await card.locator('button[aria-label="Take Gear out of this goal"]').click();
  await page.waitForSelector('.fr-toast:has-text("Took Gear out of Run a half marathon")');
  await card.locator('.fr-progress[aria-label="1 of 2 done"]').waitFor();
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await card.locator('.fr-goal-card__projects a', { hasText: 'Gear' }).waitFor();
  // Changed: Paused.
  await card.locator('button[aria-label="Change Run a half marathon"]').click();
  await page.locator('form.fr-goal-form label:has(> .fr-label:text-is("Status")) select').selectOption({ label: 'Paused' });
  await page.locator('form.fr-goal-form button[type="submit"]').click();
  await card.locator('.fr-badge:text-is("Paused")').waitFor();
  // Mark done: gone, until archived ones are shown.
  await card.locator('button', { hasText: 'Mark done' }).click();
  await page.waitForSelector('.fr-toast:has-text("Done: Run a half marathon. Well done.")');
  await page.waitForFunction(() => !document.querySelector('.fr-goal-card'));
  await page.locator('.fr-goals__head button', { hasText: '1 done' }).click();
  await card.locator('.fr-badge:text-is("Done")').waitFor();
  // Deleted, with Undo; its projects stay.
  await card.locator('button[aria-label="Delete Run a half marathon"]').click();
  await page.waitForSelector('.fr-toast:has-text("Moved the goal Run a half marathon to the Trash. Its projects stay.")');
  await page.waitForFunction(() => !document.querySelector('.fr-goal-card'));
  assert.equal((await lib('query', 'projects.item', { key: plan.key })).goalKey, null);
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await card.waitFor();
  assert.equal((await lib('query', 'projects.item', { key: plan.key })).goalName, 'Run a half marathon');
  assert.deepEqual(errors, []);
  await context.close();
});

test('People and Context: Same person? for a name in two places, a person\'s page with a note and where they appear, Follow to Home, the Context panel beside an item and behind a button on a phone', { skip, timeout: 150_000 }, async () => {
  const { page, context, errors } = await open('/people');
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const go = (/** @type {string} */ path) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  const site = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Field Notes', address: 'https://field.example/feed', format: 'RSS', now: NOW });
  const other = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Sky Weekly', address: 'https://weekly.example/feed', format: 'RSS', now: NOW });
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Night Sky', address: 'https://night.example/rss', format: 'RSS', now: NOW });
  const essay = await store.storeFetched({ key: site.key, section: 'Articles' }, { externalId: 'f1', title: 'Owls of the marsh', author: 'Priya Nair', publishedAt: NOW - 3 * DAY }, NOW);
  const staff = await store.storeFetched({ key: site.key, section: 'Articles' }, { externalId: 'f2', title: 'From the desk', author: 'Staff', publishedAt: NOW - 2 * DAY }, NOW);
  const staff2 = await store.storeFetched({ key: other.key, section: 'Articles' }, { externalId: 'w0', title: 'This week', author: 'Staff', publishedAt: NOW - 2 * DAY }, NOW);
  const ep = await store.storeFetched({ key: show.key, section: 'Podcasts' }, { externalId: 'n1', title: 'Listening for owls', publishedAt: NOW - DAY,
    details: { AudioURL: 'https://night.example/1.mp3', People: [{ name: 'Priya Nair', role: 'guest' }] } }, NOW);
  const task = store.addTask({ title: 'Find the marsh trail', fromItemKey: essay.key, now: NOW });
  await lib('change', [...site.changes, ...other.changes, ...show.changes, essay.change, staff.change, staff2.change, ep.change, ...task.changes]);

  // A name in two places, a byline and a podcast guest: asked once; Staff never is.
  await page.waitForSelector('.fr-people__ask:has-text("Is Priya Nair one person in these places?")');
  assert.match(await page.locator('.fr-people__ask .fr-rows__meta').first().innerText(), /byline at Field Notes/);
  assert.match(await page.locator('.fr-people__ask .fr-rows__meta').first().innerText(), /guest on Night Sky/);
  assert.equal(await page.locator('.fr-people__ask').count(), 1, 'a generic byline is never asked about');
  await page.locator('.fr-people__ask button', { hasText: 'Yes, the same person' }).click();
  await page.waitForSelector('.fr-toast:has-text("Linked Priya Nair")');
  await page.waitForSelector('.fr-person-card:has-text("2 things in your library")');
  assert.equal(await page.locator('.fr-people__ask').count(), 0);

  // Follow: their work comes to Home.
  await page.locator('.fr-person-card button', { hasText: 'Follow' }).click();
  await page.waitForSelector('.fr-person-card button[aria-pressed="true"]:has-text("Following")');
  await go('/home');
  await page.waitForSelector('.fr-widget:has(h2:has-text("From people you follow")) .fr-wrow__title:has-text("Listening for owls")');

  // A person's page: where they appear, their things, a note kept.
  await go('/people');
  await page.locator('.fr-person-card__head', { hasText: 'Priya Nair' }).click();
  await page.waitForSelector('h1:has-text("Priya Nair")');
  await page.waitForSelector('.fr-person .fr-rows__row:has-text("byline at Field Notes")');
  await page.waitForSelector('.fr-person .fr-rows__row:has-text("Podcast guest")');
  await page.waitForSelector('.fr-person .fr-sres__title:has-text("Owls of the marsh")');
  await page.locator('.fr-person__note textarea').fill('Writes about marsh birds');
  await page.locator('.fr-person__note textarea').blur();
  await until(page, async () => (await /** @type {any} */ (window).seymour.library.query('people.list', {}))?.length === 1 && (await /** @type {any} */ (window).seymour.library.query('people.item', { key: (await /** @type {any} */ (window).seymour.library.query('people.list', {}))[0].key }))?.note === 'Writes about marsh birds');

  // Her byline turns up at another site: Maybe by, on the item's Context panel.
  const later = await store.storeFetched({ key: other.key, section: 'Articles' }, { externalId: 'w1', title: 'Herons at first light', author: 'Priya Nair', publishedAt: NOW - 3600_000 }, NOW);
  await lib('change', [later.change]);
  await go(`/articles/item/${encodeURIComponent(later.key)}`);
  await page.waitForSelector('aside.fr-ctx:has-text("Maybe by")');
  await page.locator('aside.fr-ctx .fr-ctx__person:has-text("Is this Priya Nair?") button', { hasText: 'Yes' }).click();
  await page.waitForSelector('aside.fr-ctx #fr-ctx-people');
  await page.waitForSelector('aside.fr-ctx .fr-ctx__title:has-text("Listening for owls")');
  assert.equal(await page.locator('aside.fr-ctx:has-text("Maybe by")').count(), 0);

  // The first essay's panel: Also by them, and Yours (the task made from it); a person's name opens their page.
  await go(`/articles/item/${encodeURIComponent(essay.key)}`);
  await page.waitForSelector('aside.fr-ctx #fr-ctx-yours');
  await page.waitForSelector('aside.fr-ctx .fr-ctx__title:has-text("Find the marsh trail")');
  await page.waitForSelector('aside.fr-ctx .fr-ctx__title:has-text("Herons at first light")');
  await page.locator('aside.fr-ctx a.fr-link', { hasText: 'Priya Nair' }).click();
  await page.waitForSelector('h1:has-text("Priya Nair")');

  // On a phone: a Context button with its count, opening a sheet.
  await page.setViewportSize({ width: 390, height: 800 });
  await go(`/articles/item/${encodeURIComponent(essay.key)}`);
  await page.locator('button.fr-ctx__open').click();
  await page.waitForSelector('dialog.fr-sheet[open] .fr-ctx__title:has-text("Find the marsh trail")');
  assert.equal(await page.locator('aside.fr-ctx').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Journal: a first entry written, linked and tagged, in the timeline with On this day, searched, Drafts, the Calendar to a day, the Table; an entry closed unsaved keeps its words until Clear; Trash and Undo', { skip, timeout: 150_000 }, async () => {
  const { page, context, errors } = await open('/journal');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const go = (/** @type {string} */ path) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  await lib('change', seed.changes);
  // Empty: the first entry.
  await page.waitForSelector('.fr-empty:has-text("Nothing written yet")');
  // The new entry form: a title, its text and Draft, saved; then opened from the toast.
  await page.locator('.fr-empty button', { hasText: 'Write your first entry' }).click();
  await page.fill('dialog[open] label:has-text("Title (optional)") input', 'Seed swap');
  await page.fill('dialog[open] label:has-text("Text") textarea', 'The kids loved the **puppets**.\n\n- seeds\n- soup');
  await page.locator('dialog[open] label:has-text("Status") select').selectOption('Draft');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.locator('.fr-toast button', { hasText: 'Open' }).click();
  await page.waitForSelector('.fr-jpage');
  await page.locator('.fr-jpage [role="radio"]', { hasText: 'Preview' }).click();
  await page.waitForSelector('.fr-jbody__preview strong:has-text("puppets")');
  await page.locator('.fr-jpage [role="radio"]', { hasText: 'Write' }).click();
  // Link to…: the star party.
  await page.locator('.fr-jpage button', { hasText: 'Link' }).click();
  await page.locator('dialog.fr-sheet[open] input[type="search"]').fill('star');
  await page.locator('dialog.fr-sheet[open] .fr-jpick__row', { hasText: 'Star party' }).click();
  await page.waitForSelector('.fr-toast:has-text("Linked Star party")');
  await page.waitForSelector('.fr-jpage .fr-jlink:has-text("Star party")');
  await page.fill('input[aria-labelledby="fr-jentry-tags"]', 'family');
  await page.keyboard.press('Enter');
  await until(page, async () => (await /** @type {any} */ (window).seymour.library.query('journal.tags', {})).length === 1);
  // A year ago today, for On this day.
  const d = new Date(); const ago = `${d.getFullYear() - 1}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const old = store.addJournalEntry({ date: ago, title: 'Star party at the point', body: 'Cold, worth it.', now: NOW });
  await lib('change', old.changes);
  // The timeline: today's heading, the entry with Draft, its link and tag; On this day above.
  await go('/journal');
  await page.waitForSelector('.fr-jday__head:has-text("Today")');
  const card = page.locator('.fr-jday .fr-jentry', { hasText: 'Seed swap' });
  await card.locator('.fr-badge:has-text("Draft")').waitFor();
  await card.locator('.fr-jlink:has-text("Star party")').waitFor();
  await card.locator('.fr-chip:has-text("#family")').waitFor();
  await page.waitForSelector('.fr-jotd .fr-chip:has-text("1 year ago")');
  await page.waitForSelector('.fr-jotd .fr-jentry__title:has-text("Star party at the point")');
  assert.match(await page.locator('.fr-head__sub, .fr-screen__sub').first().innerText(), /2 entries · 1 draft/);
  // Searched, and Drafts.
  await page.locator('input[aria-label="Search the journal"]').fill('puppets');
  await page.waitForFunction(() => document.querySelectorAll('.fr-jday .fr-jentry').length === 1 && !document.querySelector('.fr-jotd'));
  await page.locator('input[aria-label="Search the journal"]').fill('');
  await page.locator('[role="radio"]', { hasText: 'Drafts' }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('.fr-jday .fr-jentry__title')].map((x) => x.textContent).join('|') === 'Seed swap');
  await page.locator('[role="radio"]', { hasText: 'All' }).click();
  // The Calendar: today has a dot and opens the day.
  await page.locator('[role="radio"]', { hasText: 'Calendar' }).click();
  await page.locator('a.fr-jcal__day.has.is-today').click();
  await page.waitForSelector('.fr-jday .fr-jentry__title:has-text("Seed swap")');
  await page.waitForSelector('h1:has-text("' + new Date().toLocaleDateString(undefined, { weekday: 'long' }) + '")');
  // The Table, by Words.
  await go('/journal');
  await page.locator('[role="radio"]', { hasText: 'Table' }).click();
  await page.waitForSelector('.fr-jtable tbody tr');
  await page.locator('.fr-jtable th button', { hasText: 'Words' }).click();
  await page.waitForFunction(() => document.querySelector('.fr-jtable tbody tr th')?.textContent === 'Seed swap');
  await page.locator('[role="radio"]', { hasText: 'Timeline' }).click();
  // A new entry closed by a click outside keeps what was typed, and makes nothing; Clear empties it.
  await page.locator('.fr-head button', { hasText: 'New entry' }).click();
  await page.fill('dialog[open] label:has-text("Title (optional)") input', 'Half a thought');
  await page.mouse.click(5, 5);
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  await page.locator('.fr-head button', { hasText: 'New entry' }).click();
  assert.equal(await page.inputValue('dialog[open] label:has-text("Title (optional)") input'), 'Half a thought');
  await page.locator('dialog[open] button', { hasText: 'Clear' }).click();
  assert.equal(await page.inputValue('dialog[open] label:has-text("Title (optional)") input'), '');
  await page.keyboard.press('Escape');
  await until(page, async () => (await /** @type {any} */ (window).seymour.library.query('journal.counts', {})).total === 2);
  // Move to Trash, and Undo.
  await page.locator('.fr-jentry__open', { hasText: 'Seed swap' }).click();
  await page.locator('.fr-jpage button', { hasText: 'Move to Trash' }).click();
  await page.waitForSelector('.fr-toast:has-text("Entry moved to the Trash")');
  await page.waitForFunction(() => ![...document.querySelectorAll('.fr-jentry__title')].some((x) => x.textContent === 'Seed swap'));
  await page.locator('.fr-toast button', { hasText: 'Undo' }).click();
  await page.waitForSelector('.fr-jentry__title:has-text("Seed swap")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('From your day: what you read, heard, kept, noted, went to and finished on an entry\'s day, linked one at a time or all; marking a list read isn\'t reading it (14.1.3)', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/journal');
  const seed = await seedChanges();
  const lib = (/** @type {any[]} */ c) => page.evaluate((x) => /** @type {any} */ (window).seymour.library.change(x), c);
  const go = (/** @type {string} */ path) => page.evaluate((x) => { history.pushState(null, '', x); dispatchEvent(new PopStateEvent('popstate')); }, path);
  // Noon today in the page's time zone, so every time below falls on the page's today.
  const [day, now, utcDay] = await page.evaluate(() => { const d = new Date(); return [`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime(), Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())]; });
  const art = (/** @type {string} */ id, /** @type {string} */ title) => store.storeFetched({ key: seed.keys.blog, section: 'Articles' }, { externalId: id, title, publishedAt: now - 3600_000, content: `<p>${title}.</p>` }, now);
  const [read, kept, noted, skimmed, old] = await Promise.all([art('fd1', 'Owls in winter'), art('fd2', 'A field guide to moss'), art('fd3', 'Comets explained'), art('fd4', 'Marked read in a batch'), art('fd5', 'Read last week')]);
  const cal = await store.followSource({ section: 'Events', kind: 'Calendar', name: 'Parkside Library', address: 'https://library.example/fromday.ics', format: 'iCal', now: NOW });
  const party = await store.storeFetched({ key: cal.key, section: 'Events' }, { externalId: 'fd-e1', title: 'Star party', publishedAt: now - 86_400_000, details: { StartsAt: now + 3600_000 } }, now);
  // An all-day event is kept at midnight UTC of its day, which isn't this day's midnight everywhere.
  const sale = await store.storeFetched({ key: cal.key, section: 'Events' }, { externalId: 'fd-e2', title: 'Library book sale', publishedAt: now - 86_400_000, details: { StartsAt: utcDay, IsAllDay: 1 } }, now);
  const task = store.addTask({ title: 'Clean the telescope', now: NOW });
  const moment = store.addMoment({ kind: 'Highlight', itemKey: noted.key, quote: 'Comets explained', now });
  const entry = store.addJournalEntry({ date: day, title: 'A good day', body: 'Clear skies.', now });
  await lib([...seed.changes, ...[read, kept, noted, skimmed, old, party, sale].map((x) => x.change), ...cal.changes, ...task.changes, ...moment.changes, ...entry.changes,
    ...store.progress(read.key, 1000, now - 60_000), ...store.markRead(read.key, now - 60_000),
    ...store.favorite(kept.key, now - 120_000),
    ...store.markRead(skimmed.key, now - 30_000),
    ...store.progress(old.key, 1000, now - 8 * 86_400_000), ...store.markRead(old.key, now - 8 * 86_400_000),
    ...store.going(party.key, 'Going'), ...store.going(sale.key, 'Going'),
    ...store.taskStatus(task.key, 'Done', now - 10_000)]);
  await go(`/journal/${encodeURIComponent(entry.key)}`);
  await page.waitForSelector('#fr-jentry-fromday');
  const offered = async () => (await page.locator('.fr-jfromday .fr-rows__row').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
  await page.waitForFunction(() => document.querySelectorAll('.fr-jfromday .fr-rows__row').length === 6);
  const list = await offered();
  assert.ok(list.some((x) => /Owls in winter\s*Read/.test(x)), 'read to the end today');
  assert.ok(list.some((x) => /A field guide to moss\s*Made a favorite/.test(x)));
  assert.ok(list.some((x) => /Comets explained\s*You noted something in it/.test(x)));
  assert.ok(list.some((x) => /Star party\s*Going/.test(x)));
  assert.ok(list.some((x) => /Library book sale\s*Going/.test(x)), 'an all-day event on its own day');
  assert.ok(list.some((x) => /Clean the telescope\s*Done/.test(x)));
  assert.ok(!list.some((x) => /Marked read in a batch|Read last week/.test(x)), 'a batch marked read, or last week, isn\'t offered');
  // One linked: it leaves the offer and joins Linked to.
  await page.locator('.fr-jfromday button[aria-label="Link Owls in winter"]').click();
  await page.waitForSelector('.fr-jpage .fr-jlink:has-text("Owls in winter")');
  await page.waitForFunction(() => document.querySelectorAll('.fr-jfromday .fr-rows__row').length === 5);
  // Link all: the rest together, and the offer goes.
  await page.locator('.fr-jfromday button', { hasText: 'Link all 5' }).click();
  await page.waitForSelector('.fr-toast:has-text("Linked 5")');
  await page.waitForFunction(() => !document.querySelector('#fr-jentry-fromday'));
  assert.equal(await page.locator('.fr-jpage .fr-jlink').count(), 6);
  // Off in Settings: no offer at all.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('journal.fromDay', false));
  const other = store.addJournalEntry({ date: day, title: 'Later', body: 'More.', now: now + 1 });
  await lib(other.changes);
  await go(`/journal/${encodeURIComponent(other.key)}`);
  await page.waitForSelector('.fr-jpage');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#fr-jentry-fromday').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('On this day for your notes: a highlight from a year ago today on Home\'s On this day (with no entry for the day) and on Journal\'s, a tap back to its paragraph', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const go = (/** @type {string} */ path) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  // Noon, a year ago today, and noon yesterday a year ago, as the page's own day has them.
  const [yearAgo, dayBefore] = await page.evaluate(() => { const d = new Date(); return [new Date(d.getFullYear() - 1, d.getMonth(), d.getDate(), 12).getTime(), new Date(d.getFullYear() - 1, d.getMonth(), d.getDate() - 1, 12).getTime()]; });
  const marks = [
    store.addMoment({ kind: 'Highlight', itemKey: seed.keys.a1, quote: 'The ring is a shell of gas', now: yearAgo }),
    store.addMoment({ kind: 'Highlight', itemKey: seed.keys.a1, quote: 'Not this one: the day before', now: dayBefore }),
  ];
  await lib('change', [...seed.changes, ...marks.flatMap((m) => m.changes)]);
  const otd = '.fr-widget:has(h2:has-text("On this day"))';
  await page.waitForSelector(`${otd} .fr-wrow--note .fr-note__text:has-text("The ring is a shell of gas")`);
  assert.deepEqual(await entries(page, `${otd} .fr-wrow--note .fr-rows__meta`), ['1 year ago · on Seeing the Ring Nebula']);
  assert.equal(await page.locator(`${otd} .fr-wrow`).count(), 1, 'only the one from this day');
  // Journal's On this day, above today's entry.
  const today = store.addJournalEntry({ date: await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }), title: 'Clear tonight', body: 'Maybe the nebula again.', now: NOW });
  await lib('change', today.changes);
  await go('/journal');
  await page.waitForSelector('.fr-jotd .fr-jotd__note:has-text("The ring is a shell of gas")');
  assert.equal(await page.locator('.fr-jotd .fr-chip').first().innerText(), '1 year ago');
  assert.match(await page.locator('.fr-jotd__note .fr-rows__meta').innerText(), /^Highlight on Seeing the Ring Nebula$/);
  await page.locator('.fr-jotd__note').click();
  await page.waitForFunction(() => /^#moment-/.test(location.hash) && location.pathname.startsWith('/articles/item/'));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Prompts on a blank entry: a gentle question while it\'s empty; Another shows a different one; Use it puts it at the top as a quote, and the prompt goes; the setting turns them off', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/journal');
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const go = (/** @type {string} */ path) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  const day = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  const blank = store.addJournalEntry({ date: day, title: 'Tuesday', body: '', now: NOW });
  const written = store.addJournalEntry({ date: day, title: 'Already started', body: 'Some words.', now: NOW });
  await lib('change', [...blank.changes, ...written.changes]);
  await go(`/journal/${encodeURIComponent(written.key)}`);
  await page.waitForSelector('.fr-jpage textarea');
  assert.equal(await page.locator('.fr-jprompt').count(), 0, 'not on an entry with words');
  await go(`/journal/${encodeURIComponent(blank.key)}`);
  await page.waitForSelector('.fr-jprompt:has-text("Need a start?")');
  const first = await page.locator('.fr-jprompt__q').innerText();
  assert.match(first, /\?$|\.$/);
  await page.locator('.fr-jprompt button', { hasText: 'Another' }).click();
  await page.waitForFunction((q) => document.querySelector('.fr-jprompt__q')?.textContent !== q, first);
  const second = await page.locator('.fr-jprompt__q').innerText();
  await page.locator('.fr-jprompt button', { hasText: 'Use it' }).click();
  await page.waitForFunction(() => !document.querySelector('.fr-jprompt'));
  assert.equal(await page.locator('.fr-jpage textarea').inputValue(), `> ${second}\n\n`);
  // Typed on from the line after it, and kept (once the box has the cursor: it's moved there after a frame).
  await page.waitForFunction(() => document.activeElement?.matches('.fr-jpage textarea') && /** @type {HTMLTextAreaElement} */ (document.activeElement).selectionStart === /** @type {HTMLTextAreaElement} */ (document.activeElement).value.length);
  await page.keyboard.type('The pond froze.');
  await page.locator('h1#fr-title').evaluate((h) => /** @type {HTMLElement} */ (h).focus());
  await until(page, async () => (await /** @type {any} */ (window).seymour.library.query('journal.export', {})).some((/** @type {any} */ e) => e.title === 'Tuesday' && /^> .+\n\nThe pond froze\.$/.test(e.body)));
  // Off in Settings: no prompt on a blank entry.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('journal.prompts', false));
  const other = store.addJournalEntry({ date: day, title: 'Later', body: '', now: NOW });
  await lib('change', other.changes);
  await go(`/journal/${encodeURIComponent(other.key)}`);
  await page.waitForSelector('.fr-jpage textarea');
  assert.equal(await page.locator('.fr-jprompt').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('How\'s today?: one tap on Home records the day, energy then shows; the same tap clears it; a Journal day shows and changes it, and its date in the timeline and calendar carries it; off in Settings', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const go = (/** @type {string} */ path) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  const seed = await seedChanges();
  await lib('change', seed.changes);
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('home.layout', [{ id: 'journal', type: 'journal', on: true, size: 1 }]));
  const day = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  const checkin = page.locator('.fr-checkin');
  await checkin.locator('.fr-checkin__label:text-is("How’s today?")').waitFor();
  assert.equal(await checkin.locator('[aria-label="Energy"]').count(), 0, 'energy waits for a mood on Home');
  // One tap: Rough. A kind word, and energy.
  await checkin.locator('[aria-label="How the day went"] button', { hasText: 'Rough' }).click();
  await checkin.locator('.fr-checkin__note:has-text("Rough days count too")').waitFor();
  await until(page, async (d) => (await /** @type {any} */ (window).seymour.library.query('checkins.day', { day: d }))?.mood === 1, day);
  await checkin.locator('[aria-label="Energy"] button', { hasText: 'Drained' }).click();
  await until(page, async (d) => (await /** @type {any} */ (window).seymour.library.query('checkins.day', { day: d }))?.energy === 1, day);
  // Changed to Good, then cleared by the same tap.
  await checkin.locator('[aria-label="How the day went"] button', { hasText: 'Good' }).click();
  await checkin.locator('[aria-label="How the day went"] button[aria-pressed="true"]', { hasText: 'Good' }).waitFor();
  await checkin.locator('.fr-checkin__note').waitFor({ state: 'detached' });
  await checkin.locator('[aria-label="How the day went"] button', { hasText: 'Good' }).click();
  await until(page, async (d) => (await /** @type {any} */ (window).seymour.library.query('checkins.day', { day: d }))?.mood === null, day);
  // A Journal day: shows it, changes it.
  await go(`/journal/day/${day}`);
  await checkin.locator('[aria-label="Energy"] button[aria-pressed="true"]', { hasText: 'Drained' }).waitFor();
  await checkin.locator('[aria-label="How the day went"] button', { hasText: 'Great' }).click();
  await checkin.locator('[aria-label="How the day went"] button[aria-pressed="true"]', { hasText: 'Great' }).waitFor();
  // The timeline's date and the calendar's day carry it.
  const entry = store.addJournalEntry({ date: day, body: 'A long walk.', status: 'Final', now: Date.now() });
  await lib('change', entry.changes);
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('journal.view', 'timeline'));
  await go('/journal');
  await page.waitForSelector(`.fr-jday[data-day="${day}"] .fr-mood.is-5:text-is("Great")`);
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('journal.view', 'calendar'));
  await page.waitForSelector(`.fr-jcal__day.fr-mood.is-5[aria-label$=", Great"]`);
  // Off in Settings: gone from the Journal day.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('journal.checkIn', false));
  await go(`/journal/day/${day}`);
  await page.waitForSelector('.fr-jday');
  assert.equal(await page.locator('.fr-checkin').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('A line to today\'s entry from Home: the first starts today\'s entry; the next goes at its end as its own paragraph; Open from the toast', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/home');
  // A library (an empty one opens on Welcome), and Today's entry on Home (off at first) as the only widget.
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('home.layout', [{ id: 'journal', type: 'journal', on: true, size: 1 }]));
  const box = page.locator('.fr-wline input[aria-label="Add a line to today’s entry"]');
  await box.waitFor();
  assert.equal(await page.locator('.fr-wline button', { hasText: 'Add' }).isDisabled(), true, 'nothing to add yet');
  await box.fill('Frost on the car this morning.');
  await box.press('Enter');
  await page.waitForSelector('.fr-toast:has-text("Added to today’s entry")');
  const today = () => page.evaluate(() => /** @type {any} */ (window).seymour.library.query('journal.export', {}));
  await until(page, async () => (await /** @type {any} */ (window).seymour.library.query('journal.export', {})).length === 1);
  assert.equal((await today())[0].body, 'Frost on the car this morning.');
  assert.equal(await box.inputValue(), '', 'the box is ready for the next line');
  await page.waitForSelector('.fr-widget .fr-wrow__title');
  await box.fill('  Soup for dinner.  ');
  await page.locator('.fr-wline button', { hasText: 'Add' }).click();
  await until(page, async () => (await /** @type {any} */ (window).seymour.library.query('journal.export', {}))[0]?.body === 'Frost on the car this morning.\n\nSoup for dinner.');
  assert.equal((await today()).length, 1, 'the same entry, not a new one');
  await page.locator('.fr-toast button', { hasText: 'Open' }).click();
  await page.waitForFunction(() => document.querySelector('.fr-jpage textarea') && /** @type {HTMLTextAreaElement} */ (document.querySelector('.fr-jpage textarea')).value.endsWith('Soup for dinner.'));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Countdown on Home: the next events you\'re going to or favorited, however far off, nearest first, with how long until each; not one you only follow, nor a canceled one', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const cal = await store.followSource({ section: 'Events', kind: 'Calendar', name: 'Town hall', address: 'https://town.example/cal.ics', format: 'iCal', now: NOW });
  // Noon here, 10, 40, 3 and 5 days from today.
  const noon = /** @type {number[]} */ (await page.evaluate(() => [10, 40, 3, 5].map((n) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12).getTime(); })));
  const ev = (/** @type {string} */ id, /** @type {string} */ title, /** @type {number} */ at, /** @type {string} */ status = 'Confirmed') => store.storeFetched({ key: cal.key, section: 'Events' }, { externalId: id, title, publishedAt: NOW, details: { StartsAt: at, Status: status } }, NOW);
  const [fair, concert, talk, gone] = await Promise.all([ev('c1', 'Harvest fair', noon[0]), ev('c2', 'Winter concert', noon[1]), ev('c3', 'Library talk', noon[2]), ev('c4', 'Called-off parade', noon[3], 'Canceled')]);
  await lib('change', [...seed.changes, ...cal.changes, fair.change, concert.change, talk.change, gone.change,
    ...store.going(fair.key, 'Going'), ...store.favorite(concert.key, NOW), ...store.favorite(gone.key, NOW)]);
  await lib('eventDates', [fair, concert, talk, gone].map((x, i) => ({ item: x.key, dates: [[noon[i], noon[i] + 3600_000]] })));
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('home.layout', [{ id: 'countdown', type: 'countdown', on: true, size: 1 }]));
  const w = '.fr-widget:has(h2:has-text("Countdown"))';
  await page.waitForSelector(`${w} .fr-wrow`);
  await until(page, () => document.querySelectorAll('.fr-widget .fr-wrow').length === 2);
  assert.deepEqual(await entries(page, `${w} .fr-wrow__title`), ['Harvest fair', 'Winter concert'], 'going, then favorited; nearest first; not the talk you only follow, nor the canceled parade');
  const meta = await entries(page, `${w} .fr-rows__meta`);
  assert.match(meta[0], /^In 10 days · /);
  assert.match(meta[1], /^In 40 days · /);
  await page.locator(`${w} a`, { hasText: 'Winter concert' }).click();
  await page.waitForFunction(() => location.pathname.startsWith('/events/item/'));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Journal everywhere: Write about this from the reader with a quote, the entry in the article\'s Context, Search\'s Journal group, Home\'s On this day, Export', { skip, timeout: 150_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const seed = await seedChanges();
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg, /** @type {any} */ more) => page.evaluate(([f, a, m]) => /** @type {any} */ (window).seymour.library[f](a, m), [fn, arg, more]);
  const go = (/** @type {string} */ path) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  const essay = await store.storeFetched({ key: seed.keys.blog, section: 'Articles' }, { externalId: 'jw', title: 'The Ring Nebula up close', publishedAt: NOW - 600_000,
    content: '<p>The ring is a shell of gas thrown off by a dying star.</p><p>It glows for a few thousand years.</p>' }, NOW);
  const d = new Date(); const ago = `${d.getFullYear() - 2}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const old = store.addJournalEntry({ date: ago, title: 'First light', body: 'The scope arrived.', now: NOW });
  await lib('change', [...seed.changes, essay.change, ...old.changes]);
  // Home: On this day, two years ago.
  await page.waitForSelector('.fr-widget:has(h2:has-text("On this day")) .fr-wrow__title:has-text("First light")');
  assert.match(await page.locator('.fr-widget:has(h2:has-text("On this day")) .fr-rows__meta').first().innerText(), /2 years ago/);
  // The reader: select a sentence, then Write.
  await go(`/articles/item/${encodeURIComponent(essay.key)}`);
  await page.waitForSelector('.sy-item-text p');
  await page.evaluate(() => {
    const p = /** @type {Element} */ (document.querySelector('.sy-item-text p'));
    const r = document.createRange(); r.selectNodeContents(p);
    const sel = /** @type {Selection} */ (getSelection()); sel.removeAllRanges(); sel.addRange(r);
  });
  await page.locator('.fr-reader__bar button', { hasText: 'Write' }).click();
  await page.waitForSelector('.fr-toast:has-text("Draft started, linked to “The Ring Nebula up close”")');
  await page.waitForSelector('.fr-jpage .fr-jlink:has-text("The Ring Nebula up close")');
  assert.match(await page.locator('textarea[aria-labelledby="fr-jentry-text"]').inputValue(), /^> The ring is a shell of gas thrown off by a dying star\.\n\n$/);
  await page.locator('textarea[aria-labelledby="fr-jentry-text"]').press('End');
  await page.keyboard.type('Planetary nebulae are short-lived.');
  await page.locator('input[aria-label="Title (optional)"]').fill('Nebula notes');
  await page.locator('input[aria-label="Title (optional)"]').press('Enter');
  // The article's Context: Yours lists the entry; Write about this is there too.
  await go(`/articles/item/${encodeURIComponent(essay.key)}`);
  await page.waitForSelector('aside.fr-ctx #fr-ctx-yours');
  await page.waitForSelector('aside.fr-ctx .fr-ctx__title:has-text("Nebula notes")');
  await page.waitForSelector('aside.fr-ctx button:has-text("Write about this")');
  // Search: the Journal group.
  await go('/search?q=planetary');
  await page.waitForSelector('#fr-search-journal');
  await page.waitForSelector('.fr-sres__title:has-text("Nebula notes")');
  // Export every entry as Markdown.
  await go('/journal');
  await page.waitForSelector('.fr-jentry');
  await page.locator('summary', { hasText: 'Export' }).click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('.fr-menu__item', { hasText: 'Every entry' }).click()]);
  assert.match(file.suggestedFilename(), /^seymour-journal-\d{4}-\d{2}-\d{2}\.md$/);
  const text = readFileSync(/** @type {string} */ (await file.path()), 'utf8');
  assert.match(text, /## \d{4}-\d{2}-\d{2} · Nebula notes/);
  assert.match(text, /> The ring is a shell of gas/);
  assert.match(text, /- \[The Ring Nebula up close\]\(http/);
  assert.ok(text.indexOf('First light') < text.indexOf('Nebula notes'), 'oldest first');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Settings, Storage: the room used, the library\'s parts and sections, Keep it; transcripts and read articles\' whole text cleared; nearly full warns on every screen, at the share set', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/settings/storage');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.waitForSelector('.fr-storage:has-text("Seymour uses")');
  await page.waitForSelector('.fr-storage:has-text("Your library on this device")');
  await page.waitForSelector('.fr-storage .fr-rows__row:has-text("The search index")');
  await page.waitForSelector('.fr-storage .fr-rows__row:has-text("Articles")');
  await page.waitForSelector('.fr-storage:has-text("Keep Seymour’s storage")');
  assert.equal(await page.locator('.fr-appnote').count(), 0);
  // Fetched words let go on this device (12.10): a transcript, and an article's whole text once it's read.
  await page.evaluate((k) => /** @type {any} */ (window).seymour.library.change([{ o: 'set', t: 'Posts', k, v: { 'PostBodies.Transcript': '0|Ana|Welcome back', 'PostBodies.FullContent': '<p>The whole article.</p>', ReadAt: Date.now() } }]), seed.keys.a1);
  const row = (/** @type {string} */ label) => page.locator('.fr-storage .fr-setrow', { hasText: label });
  await row('Transcripts').locator('button', { hasText: 'Clear transcripts' }).click();
  await page.waitForSelector('[role="status"]:has-text("Your other devices keep theirs")');
  await row('Transcripts').locator(':text("None to let go.")').waitFor();
  await row('Whole articles you’ve read').locator('button', { hasText: 'Clear them' }).click();
  await row('Whole articles you’ve read').locator(':text("None to let go.")').waitFor();
  // Storage's settings follow the card.
  for (const label of ['Let a finished favorite’s downloads go', 'Most kept in each section', 'Warn when this full', 'Downloads wait when nearly full']) await page.locator('.fr-setrow__label', { hasText: label }).waitFor();
  // A device nearly out of room: every screen says so, and the card does too.
  await context.addInitScript(() => { /** @type {any} */ (navigator.storage).estimate = async () => ({ usage: 92, quota: 100 }); });
  await page.goto(served.origin + '/home');
  await page.waitForSelector('.fr-appnote:has-text("running out of room for Seymour (92% used)")');
  await page.locator('.fr-appnote a', { hasText: 'See what uses it' }).click();
  await page.waitForSelector('.fr-storage [role="alert"]:has-text("Nearly full")');
  // Warn at 95 percent instead: 92 isn't nearly full.
  await page.selectOption('#setting-storage-warnAt', '95');
  await page.waitForSelector('.fr-storage [role="alert"]', { state: 'detached' });
  await page.waitForSelector('.fr-appnote', { state: 'detached' });
  assert.deepEqual(errors, []);
  await context.close();
});

test('A screen that didn\'t load says so with Reload, which loads it', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/home');
  // The Trash's piece fails once (a dropped connection), then arrives.
  let refused = 0;
  await context.route('**/assets/Trash-*.js', (/** @type {any} */ route) => { refused += 1; return route.abort(); });
  await page.evaluate(() => { history.pushState(null, '', '/trash'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('[role="alert"]:has-text("This screen didn’t load")');
  assert.ok(refused > 0);
  await context.unroute('**/assets/Trash-*.js');
  await page.locator('.fr-screen button', { hasText: 'Reload' }).click();
  await page.waitForSelector('h1:has-text("Trash")');
  assert.equal(new URL(page.url()).pathname, '/trash');
  assert.equal(await page.locator('[role="alert"]:has-text("This screen didn’t load")').count(), 0);
  assert.deepEqual(errors.filter((e) => !/^Failed to load resource/.test(e)), [], 'only the refused piece');
  await context.close();
});

test('A browser that can\'t keep a library says why', { skip: notIn('firefox', 'an aborted download of SQLite\'s code leaves Firefox waiting rather than failing'), timeout: 60_000 }, async () => {
  // Here SQLite's code never arrives; in a browser without the file storage it needs, it's the same.
  const bare = await browser.newContext({ serviceWorkers: 'block' });
  await bare.route('**/*', (/** @type {any} */ route) => (new URL(route.request().url()).hostname === '127.0.0.1' && !/\.wasm$/.test(route.request().url()) ? route.continue() : route.abort()));
  const p = await bare.newPage();
  await p.goto(served.origin + '/home');
  await p.waitForSelector('.fr-appnote[role="alert"]:has-text("can’t keep a library in this browser window")', { timeout: 30_000 });
  assert.match(await p.locator('.fr-appnote[role="alert"]').innerText(), /Private windows often turn it off/);
  await bare.close();
});

test('A library slow to open says so with Reload, and the note goes once it opens', { skip, timeout: 90_000 }, async () => {
  const slow = await browser.newContext({ serviceWorkers: 'block' });
  /** @type {any[]} */ const held = [];
  await slow.route('**/*', (/** @type {any} */ route) => {
    const u = new URL(route.request().url());
    if (u.hostname !== '127.0.0.1') return route.abort();
    if (/\.wasm$/.test(u.pathname)) { held.push(route); return undefined; } // SQLite's code is on its way, slowly
    return route.continue();
  });
  const page = await slow.newPage();
  await page.goto(served.origin + '/home');
  await page.waitForSelector('.fr-appnote[role="status"]:has-text("taking longer than usual")', { timeout: 40_000 });
  assert.equal(await page.locator('.fr-appnote button', { hasText: 'Reload' }).count(), 1);
  for (const r of held.splice(0)) await r.continue();
  await page.waitForFunction(() => /** @type {any} */ (window).seymour?.library?.state?.value?.open === true, null, { timeout: 30_000 });
  await page.waitForSelector('.fr-appnote:has-text("taking longer than usual")', { state: 'detached' });
  await slow.close();
});

test('Seymour opens without a connection, says so, and a new version waits for Reload', { skip: notIn('firefox', 'Firefox won’t load a page while it’s set offline, even from the service worker'), timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/home', { worker: true });
  await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, { timeout: 20_000 });
  // Its files are on this device: with no connection it opens, on any screen's address.
  await context.setOffline(true);
  await page.goto(served.origin + '/articles');
  await page.waitForFunction(() => /** @type {any} */ (window).seymour?.library?.state?.value?.open === true, null, { timeout: 15_000 });
  await page.waitForSelector('.fr-appnote:has-text("You’re offline")');
  await page.waitForSelector('h1:has-text("Articles")');
  await context.setOffline(false);
  await page.waitForSelector('.fr-appnote', { state: 'detached' });
  // A new version installs and waits; Reload brings it in.
  site.swBump = 1;
  try {
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r?.update()));
    await page.waitForSelector('.fr-appnote:has-text("A new version of Seymour is ready")', { timeout: 20_000 });
    await Promise.all([page.waitForEvent('load'), page.locator('.fr-appnote button', { hasText: 'Reload' }).click()]);
    await page.waitForFunction(() => /** @type {any} */ (window).seymour?.library?.state?.value?.open === true, null, { timeout: 15_000 });
    assert.equal(await page.locator('.fr-appnote').count(), 0);
  } finally {
    site.swBump = 0;
  }
  assert.deepEqual(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch|net::/.test(e)), []);
  await context.close();
});

/**
 * What axe can't see (Quality step 3, WCAG 2.2 AA): a page's problems, by kind. Reflow:
 * nothing wider than the screen. Focus: each of the first stops Tab reaches shows a focus
 * ring and isn't hidden under the header, the player or the bottom bar. Targets: every
 * control at least 24 by 24 pixels (a link inside a sentence aside). Motion: with reduced
 * motion asked for, nothing animates.
 * @param {any} page @param {{ tabs?: number }} [o]
 */
async function auditPage(page, { tabs = 40 } = {}) {
  const out = /** @type {string[]} */ ([]);
  const wide = await page.evaluate(() => {
    if (document.documentElement.scrollWidth <= innerWidth + 1) return [];
    return [...document.querySelectorAll('body *')].filter((el) => { const r = el.getBoundingClientRect(); return r.right > innerWidth + 1 && r.width > 0 && getComputedStyle(el).position !== 'fixed'; })
      .slice(0, 4).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} ${Math.round(el.getBoundingClientRect().right)}px`);
  });
  if (wide.length) out.push(`reflow: wider than the screen: ${wide.join(', ')}`);
  const small = await page.evaluate(() => {
    const controls = document.querySelectorAll('a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="radio"], [role="tab"], [role="switch"], [role="checkbox"]');
    const bad = [];
    const shown = [...controls].filter((el) => { const r = el.getBoundingClientRect(); return r.width && r.height && getComputedStyle(el).visibility !== 'hidden' && !el.closest('.sy-visually-hidden, [inert], [aria-hidden="true"]'); });
    // A box inside its label is as big as the label: clicking either works.
    const rects = shown.map((el) => (el.tagName === 'INPUT' && el.closest('label') ? /** @type {Element} */ (el.closest('label')) : el).getBoundingClientRect());
    shown.forEach((el, i) => {
      const r = rects[i];
      const box = el.tagName === 'INPUT' && el.closest('label');
      // A link inside running text is exempt (WCAG 2.5.8's inline exception).
      if (el.tagName === 'A' && el.closest('p, li, td, .fr-reader__text, .fr-hint, .fr-setrow__help') && getComputedStyle(el).display === 'inline') return;
      if (r.width >= 24 && r.height >= 24) return;
      // The spacing exception: a 24-pixel circle on its middle touches no other target.
      const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
      const near = rects.some((o, j) => j !== i && !el.contains(shown[j]) && !shown[j].contains(el) && !(box && box.contains(shown[j]))
        && Math.hypot(Math.max(o.left - cx, 0, cx - o.right), Math.max(o.top - cy, 0, cy - o.bottom)) < 12);
      if (near) bad.push(`${el.parentElement?.className ?? ""} > ${el.tagName.toLowerCase()}[${el.getAttribute("type") ?? ""}]${el.className ? `.${String(el.className).split(' ')[0]}` : ''}${el.getAttribute('aria-label') ? `[${el.getAttribute('aria-label')}]` : ` "${(el.textContent ?? '').trim().slice(0, 20)}"`} ${Math.round(r.width)}x${Math.round(r.height)}`);
    });
    return [...new Set(bad)].slice(0, 6);
  });
  if (small.length) out.push(`targets under 24px: ${small.join(', ')}`);
  const moving = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((el) => {
    const c = getComputedStyle(el);
    const secs = (/** @type {string} */ v) => Math.max(...v.split(',').map((x) => parseFloat(x) * (x.trim().endsWith('ms') ? 0.001 : 1)));
    return (c.animationName !== 'none' && secs(c.animationDuration) > 0.01 && c.animationIterationCount !== '0') || secs(c.transitionDuration) > 0.01;
  }).slice(0, 4).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`));
  if (moving.length) out.push(`moves with reduced motion: ${moving.join(', ')}`);
  await page.evaluate(() => { /** @type {HTMLElement | null} */ (document.activeElement)?.blur?.(); window.scrollTo(0, 0); });
  /** @type {string[]} */ const unseen = [];
  /** @type {string[]} */ const hidden = [];
  for (let n = 0; n < tabs; n += 1) {
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => {
      const el = /** @type {HTMLElement | null} */ (document.activeElement);
      if (!el || el === document.body) return null;
      const c = getComputedStyle(el);
      const shows = (/** @type {Element} */ x) => { const k = getComputedStyle(x); return (k.outlineStyle !== 'none' && parseFloat(k.outlineWidth) > 0) || (k.boxShadow && k.boxShadow !== 'none'); };
      // Its own ring, a line drawn for it (the panel's resizer), or its field's (focus-within).
      const ring = shows(el) || c.backgroundImage !== 'none' || [el.parentElement, el.parentElement?.parentElement].some((x) => x && x.matches(':focus-within') && shows(x));
      const r = el.getBoundingClientRect();
      const name = `${el.tagName.toLowerCase()}${el.className ? `.${String(el.className).split(' ')[0]}` : ''}${el.getAttribute('aria-label') ? `[${el.getAttribute('aria-label')}]` : ''}`;
      if (!r.width || !r.height) return { name, ring, covered: false };
      // WCAG 2.4.11 (AA): not entirely hidden. Its start, middle and end are each looked at;
      // hidden means a bar is over all three.
      const y = Math.min(innerHeight - 1, Math.max(0, r.top + Math.min(r.height / 2, 12)));
      const onScreen = r.bottom > 0 && r.top < innerHeight;
      const covers = [r.left + 2, r.left + r.width / 2, r.right - 2].map((x) => {
        const at = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, x)), y);
        return at && !el.contains(at) && !at.contains(el) ? at.closest('.fr-header, .fr-tabbar, .fr-playerbar, .fr-toast-wrap, .fr-panel, thead') : null;
      });
      const bar = onScreen && covers.every(Boolean) ? covers[1] : null;
      return { name: bar ? `${name} "${(el.textContent ?? '').trim().slice(0, 20)}" under ${bar.className || bar.tagName}` : name, ring, covered: Boolean(bar) };
    });
    if (!f) continue;
    if (!f.ring) unseen.push(f.name);
    if (f.covered) hidden.push(f.name);
  }
  if (unseen.length) out.push(`no focus ring: ${[...new Set(unseen)].slice(0, 6).join(', ')}`);
  if (hidden.length) out.push(`focus hidden under a bar: ${[...new Set(hidden)].slice(0, 6).join(', ')}`);
  return out;
}

test('Security: every main screen runs under the content security policy and Trusted Types with nothing refused', { skip, timeout: 180_000 }, async () => {
  const { page, context, errors } = await open('/home');
  await page.evaluate(() => {
    /** @type {any} */ (window).__refused = [];
    document.addEventListener('securitypolicyviolation', (e) => /** @type {any} */ (window).__refused.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const head = await page.evaluate(async () => (await fetch('/')).headers.get('content-security-policy') ?? '');
  assert.match(head, /require-trusted-types-for 'script'/);
  assert.match(head, /script-src 'self'/);
  assert.ok(await page.evaluate(() => Boolean(/** @type {any} */ (window).trustedTypes?.getPolicyNames?.().length ?? true)), 'Trusted Types are in force');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  const paths = ['/home', '/articles', `/articles/item/${encodeURIComponent(seed.keys.a1)}`, '/podcasts', '/videos', '/watchlist', '/recalls', '/recalls', '/events', '/forums', '/social', '/tasks', '/projects',
    '/saved', '/saved/notes', '/journal', '/people', '/search?q=nebula', '/following', '/trash', '/settings/appearance', '/settings/storage', '/settings/about', '/bring'];
  for (const path of paths) {
    await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
    await page.waitForTimeout(400);
  }
  // Add and Help too, where most of the outside lookups start.
  await page.locator('.fr-panel button:is([aria-label="Add"], [aria-label="Follow anything"])').click();
  await page.waitForSelector('dialog[open]');
  await page.keyboard.press('Escape');
  await page.locator('.fr-panel button[aria-label="Help"]').click();
  await page.waitForSelector('dialog[open]');
  await page.keyboard.press('Escape');
  assert.deepEqual(await page.evaluate(() => /** @type {any} */ (window).__refused), []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('WCAG 2.2 AA by keyboard: dialogs keep focus inside, Escape closes them and menus, and focus goes back where it was', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  const focused = () => page.evaluate(() => { const el = document.activeElement; return el ? `${el.tagName.toLowerCase()}${el.getAttribute('aria-label') ? `[${el.getAttribute('aria-label')}]` : ''}` : ''; });
  // Add and Help, from the panel: focus moves in, stays in, and comes back on Escape.
  for (const label of ['Follow anything', 'Help']) {
    await page.locator(`.fr-panel button[aria-label="${label}"]`).focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('dialog[open]');
    for (let n = 0; n < 25; n += 1) {
      await page.keyboard.press('Tab');
      // Past the last control the browser's own controls get a turn (the page's body here), then the dialog again; nothing behind it.
      assert.ok(await page.evaluate(() => Boolean(document.activeElement?.closest('dialog[open]')) || document.activeElement === document.body), `${label}: focus stays in the dialog (Tab ${n + 1}): ${await focused()}`);
    }
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog[open]', { state: 'detached', timeout: 5000 }).catch(() => {});
    assert.equal(await page.locator('dialog[open]').count(), 0, `${label} closes on Escape`);
    assert.equal(await focused(), `button[${label}]`, `focus is back on ${label}`);
  }
  // A widget's menu: opens from the keyboard, Escape closes it and focus is back on its button.
  const summary = page.locator('.fr-widget .fr-menu summary').first();
  await summary.focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('.fr-widget .fr-menu[open]');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.fr-widget .fr-menu[open]', { state: 'detached' });
  assert.ok(await page.evaluate(() => document.activeElement?.tagName === 'SUMMARY'), 'focus is back on the menu button');
  // Articles: the Columns menu the same way, and a row's page opens with Enter and its heading takes focus.
  await page.evaluate(() => { history.pushState(null, '', '/articles'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('.fr-art-table');
  const link = page.locator('.fr-art-table .fr-art__title a').first();
  await link.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname.startsWith('/articles/item/'));
  await page.waitForFunction(() => document.activeElement?.id === 'fr-title' || Boolean(document.activeElement?.closest('main')));
  assert.deepEqual(errors, []);
  await context.close();
});

test('WCAG 2.2 AA beyond axe: reflow at 320 pixels and at 200% text, focus seen and never hidden, 24-pixel targets, reduced motion', { skip, timeout: 900_000 }, async () => {
  const seed = await seedChanges();
  const paths = ['/home', '/articles', `/articles/item/${encodeURIComponent(seed.keys.a1)}`, '/podcasts', '/videos', '/watchlist', '/recalls', '/civic', '/updates', '/pets', '/collections', '/garden', '/medical', '/fitness', '/recipes', '/groceries', '/meals', '/budget', '/taxes', '/devices', '/websites', '/gifts', '/notebook', '/books', '/games', '/music', '/trips', '/flights', '/events', '/forums', '/social', '/tasks', '/projects',
    '/saved', '/saved/notes', '/journal', '/people', '/search?q=nebula', '/following', '/trash', '/settings/appearance', '/settings/storage', '/bring', '/more'];
  // Every other screen too (November 24): each Settings group, an event's and a source's page, a category and a tag, Unfiled, Up next, the player.
  const more = ['/needs-attention', '/unfiled', '/queue', '/player', `/events/item/${encodeURIComponent(seed.keys.e1)}`, `/articles/source/${encodeURIComponent(seed.keys.blog)}`,
    `/cat/${encodeURIComponent(seed.keys.hobbies)}`, `/tag/${encodeURIComponent(seed.keys.weekend)}`, ...GROUPS.filter((g) => !['appearance', 'storage'].includes(g)).map((g) => `/settings/${g}`)];
  /** @type {string[]} */ const found = [];
  // A phone at 320 pixels (400% zoom on a computer), and a computer at 200% (a 640-pixel window).
  for (const [width, zoom] of /** @type {const} */ ([[320, 'phone, 320 px'], [640, 'computer at 200%'], [1280, 'computer']])) {
    const context = await browser.newContext({ viewport: { width: Number(width), height: 740 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const page = await context.newPage();
    await page.goto(served.origin + '/home', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => /** @type {any} */ (window).seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
    await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
    // The other screens at a phone's 320 pixels and on a computer, each with fewer Tab stops: the frame's own are the same on every screen.
    for (const path of width === 640 ? paths : [...paths, ...more]) {
      await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
      await page.waitForTimeout(500);
      for (const problem of await auditPage(page, { tabs: paths.includes(path) ? 40 : 25 })) found.push(`${zoom} ${path}: ${problem}`);
    }
    await context.close();
  }
  if (process.env.AUDIT) console.log(found.join('\n'));
  assert.deepEqual(found, []);
});

test('the frame passes the accessibility checks, light and dark, on a computer and a phone', { skip, timeout: 420_000 }, async () => {
  const seed = await seedChanges();
  for (const scheme of ['light', 'dark']) {
    for (const [width, path] of [[1280, '/home'], [760, '/home'], [390, '/more'], [1280, '/following'], [390, '/following'], [1280, '/trash'], [1280, '/needs-attention'], [1280, '/settings/appearance'], [1280, '/settings/reading'], [1280, '/settings/sync'], [390, '/settings/sync'], [390, '/settings'], [1280, '/bring'], [1280, '/articles'], [390, '/articles'], [1280, '/podcasts'], [390, '/podcasts'], [1280, '/queue'], [1280, '/videos'], [390, '/videos'], [1280, '/events'], [390, '/events'], [1280, '/forums'], [390, '/forums'], [1280, '/social'], [390, '/social'], [1280, '/tasks'], [390, '/tasks'], [1280, '/projects'], [390, '/projects'], [1280, '/saved'], [390, '/saved'], [1280, `/saved/tag/${encodeURIComponent(seed.keys.weekend)}`], [1280, '/saved/notes'], [390, '/saved/notes'], [1280, '/search?q=nebula'], [390, '/search?q=nebula'], [390, '/share?url=https%3A%2F%2Fdeepsky.example%2Fcarina&title=Carina'], [1280, `/articles/source/${encodeURIComponent(seed.keys.plain)}`], [390, `/articles/source/${encodeURIComponent(seed.keys.plain)}`], [1280, `/articles/item/${encodeURIComponent(seed.keys.a1)}`], [390, `/articles/item/${encodeURIComponent(seed.keys.a1)}`], [1280, '/people'], [390, '/people'], [1280, '/journal'], [390, '/journal'], [1280, '/videos/watch'], [390, '/videos/watch'], [1280, '/videos/tmdb/movie/603'], [390, '/videos/tmdb/tv/7']]) {
      const context = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: scheme, bypassCSP: true, serviceWorkers: 'block' });
      const page = await context.newPage();
      await page.goto(served.origin + path, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => /** @type {any} */ (window).seymour?.library?.state?.value?.open === true, null, { timeout: 15000 });
      await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
      await page.evaluate((k) => /** @type {any} */ (window).seymour.library.deviceWrite([{ table: 'Feeds', key: k, values: { Health: 'Broken' } }]), seed.keys.plain);
      if (path.endsWith('trash')) await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), store.unfollow(seed.keys.blog, NOW));
      if (path === '/social') {
        const ada = await store.followSource({ section: 'Social', kind: 'Account', name: 'Ada', address: served.origin + '/@ada.rss', format: 'RSS', platform: 'Mastodon', now: NOW });
        const posts = await Promise.all([
          ['s1', 'Tiles at dawn #lisbon', 'Photo', null, [{ url: `${served.origin}/__tile.png?a`, alt: 'Blue tiles' }, { url: `${served.origin}/__tile.png?b`, alt: null }]],
          ['s2', 'Election talk', 'Post', 'Politics', null],
          ['s3', 'Which day?', 'Poll', null, [{ kind: 'poll', options: [{ title: 'Saturday', votes: 3 }, { title: 'Sunday', votes: 1 }], votes: 4, closes: NOW + 86_400_000 }]],
        ].map(([id, title, kind, cw, media], i) => store.storeFetched({ key: ada.key, section: 'Social' }, { externalId: String(id), title: String(title), kind: String(kind), content: `<p>${title}</p>`,
          media, publishedAt: NOW - i * 3600_000, details: { Network: 'Mastodon', Account: '@ada@social.example', ContentWarning: cw, Hashtags: i ? null : ['lisbon'], Boosts: 2, Likes: 5, Replies: 1 } }, NOW)));
        await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...ada.changes, ...posts.map((x) => x.change)]);
        await page.waitForSelector(width === 1280 ? '.fr-social-table' : '.fr-post-cardrow');
        if (width === 1280) {
          await page.addScriptTag({ content: AXE });
          for (const v of ['Timeline', 'Media', 'By account', 'Conversations']) {
            await page.locator(`.fr-art-views [role="radio"][aria-label="${v}"]`).click();
            await page.waitForTimeout(200);
            const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
            assert.deepEqual(r.violations.map((/** @type {any} */ x) => `${scheme} Social ${v}: ${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
          }
          await page.locator('.fr-art-views [role="radio"][aria-label="Table"]').click();
          await page.waitForSelector('.fr-social-table');
          // A post's page and its account's page.
          for (const [where, wait] of [[`/social/item/${encodeURIComponent(posts[2].key)}`, '.fr-post-poll'], [`/social/source/${encodeURIComponent(ada.key)}`, '.fr-account']]) {
            await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, where);
            await page.waitForSelector(wait);
            await page.waitForTimeout(300);
            const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
            assert.deepEqual(r.violations.map((/** @type {any} */ x) => `${scheme} ${where}: ${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
          }
        }
      }
      if (path === '/journal') {
        // An entry today, linked and tagged, and one a year ago for On this day.
        const d = new Date(); const day = (/** @type {number} */ y) => `${y}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const a = store.addJournalEntry({ date: day(d.getFullYear()), title: 'Story time', body: '> Free, all ages\n\nThe kids loved it.', status: 'Draft', links: [{ table: 'Posts', key: seed.keys.a1 }], now: NOW });
        const b = store.addJournalEntry({ date: day(d.getFullYear() - 1), title: 'Star party', body: 'Cold, worth it.', now: NOW });
        await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...a.changes, ...b.changes]);
        await page.waitForSelector('.fr-jotd');
        if (width === 1280) {
          // An entry's page, and Link to….
          await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, `/journal/${encodeURIComponent(a.key)}`);
          await page.waitForSelector('.fr-jpage .fr-jlink');
          await page.locator('.fr-jpage button', { hasText: 'Link' }).click();
          await page.waitForSelector('dialog.fr-sheet[open] .fr-jpick__row');
          await page.addScriptTag({ content: AXE });
          const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
          assert.deepEqual(r.violations.map((/** @type {any} */ x) => `${scheme} journal entry: ${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
          await page.keyboard.press('Escape');
        }
      }
      if (path === '/people') {
        // A person you have, and a name in two places to ask about.
        const person = await store.answerPerson({ newPersonName: 'Rowan Hale', kind: 'Byline', value: 'Rowan Hale', answer: 'Yes', now: NOW });
        const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'Night Sky', address: 'https://night.example/rss', format: 'RSS', now: NOW });
        const ep = await store.storeFetched({ key: show.key, section: 'Podcasts' }, { externalId: 'n1', title: 'Listening for owls', publishedAt: NOW - DAY,
          details: { AudioURL: 'https://night.example/1.mp3', People: [{ name: 'Priya Nair', role: 'guest' }] } }, NOW);
        const essay = await store.storeFetched({ key: seed.keys.plain, section: 'Articles' }, { externalId: 'pn', title: 'Owls of the marsh', author: 'Priya Nair', publishedAt: NOW - DAY }, NOW);
        await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...person.changes, ...show.changes, ep.change, essay.change]);
        await page.waitForSelector('.fr-people__ask');
        await page.waitForSelector('.fr-person-card');
      }
      if (path === '/saved/notes') {
        const mark = store.addMoment({ kind: 'Highlight', itemKey: seed.keys.a1, quote: 'The ring is a shell of gas', note: 'Look for it in June', now: NOW });
        await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), mark.changes);
        await page.waitForSelector('.fr-note');
      }
      if (path.startsWith('/share')) await page.waitForSelector('.fr-share .fr-setcard');
      if (path === '/saved') {
        const mark = store.addMoment({ kind: 'Highlight', itemKey: seed.keys.a1, quote: 'The ring is a shell of gas', now: NOW });
        await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...store.favorite([seed.keys.a1, seed.keys.e1], NOW), ...store.done(seed.keys.e1, NOW), ...mark.changes]);
        await page.waitForSelector('.fr-saved-row');
        await page.locator('.fr-head button', { hasText: 'Bring and take' }).click();
        await page.waitForSelector('.fr-saved-more');
      }
      if (path === '/projects') {
        const lab = store.addProject({ name: 'Home lab', now: NOW });
        const nas = store.addProject({ name: 'NAS rebuild', now: NOW });
        const tasks = [store.addTask({ title: 'Test a restore', projectKey: lab.key, dueAt: NOW - 86_400_000, now: NOW }), store.addTask({ title: 'Order drives', projectKey: nas.key, now: NOW })];
        await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...lab.changes, ...nas.changes, ...store.editProject(lab.key, { sections: ['Backups'], color: '#3b7dd8' }),
          ...store.projectOptions(nas.key, { parentKey: lab.key }, false, NOW), ...tasks.flatMap((x) => x.changes)]);
        await page.waitForSelector(width === 1280 ? '.fr-projects-table tr.is-inner' : '.fr-projects-table, .fr-project-cards');
        if (width === 1280) {
          await page.addScriptTag({ content: AXE });
          for (const v of ['Cards', 'Table']) {
            await page.locator(`.fr-art-views [role="radio"][aria-label="${v}"]`).click();
            await page.waitForTimeout(200);
            const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
            assert.deepEqual(r.violations.map((/** @type {any} */ x) => `${scheme} Projects ${v}: ${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
          }
          for (const [where, board] of [[`/projects/${encodeURIComponent(lab.key)}`, false], [`/projects/${encodeURIComponent(lab.key)}`, true], ['/tasks', 'board'], ['/tasks', 'calendar']]) {
            await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, where);
            if (board === true) await page.locator('.fr-project-page button', { hasText: 'Board' }).click();
            if (board === 'board' || board === 'calendar') await page.locator(`.fr-art-views [role="radio"][aria-label="${board === 'board' ? 'Board' : 'Calendar'}"]`).click();
            await page.waitForTimeout(300);
            const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
            assert.deepEqual(r.violations.map((/** @type {any} */ x) => `${scheme} ${where} ${board}: ${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
          }
          await page.locator('.fr-art-views [role="radio"][aria-label="Table"]').click();
          await page.evaluate(() => { history.pushState(null, '', '/projects'); dispatchEvent(new PopStateEvent('popstate')); });
          await page.waitForSelector('.fr-projects-table');
        }
      }
      if (path === '/tasks') {
        const made = [store.addTask({ title: 'Order whetstones', dueAt: NOW - 86_400_000, priority: 3, estimateMinutes: 30, now: NOW }), store.addTask({ title: 'Plan the trip', now: NOW }),
          store.addTask({ title: 'Call the plumber', dueAt: NOW + 3600_000, dueHasTime: true, now: NOW })];
        const sub = store.addTask({ title: 'Measure the bench', parentKey: made[0].key, now: NOW });
        await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...made.flatMap((m) => m.changes), ...sub.changes, ...store.blockTask(made[0].key, made[1].key, true, NOW), ...store.favoriteTask(made[1].key, true, NOW)]);
        await page.waitForSelector(width === 1280 ? '.fr-tasks-table tbody tr:nth-child(3)' : '.fr-task-list .fr-rows__row');
        if (width === 1280) {
          await page.addScriptTag({ content: AXE });
          for (const v of ['List', 'Timeline', 'Focus', 'Table']) {
            await page.locator(`.fr-art-views [role="radio"][aria-label="${v}"]`).click();
            await page.waitForTimeout(200);
            const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
            assert.deepEqual(r.violations.map((/** @type {any} */ x) => `${scheme} Tasks ${v}: ${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
          }
          await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, `/tasks/${encodeURIComponent(made[0].key)}`);
          await page.waitForSelector('.fr-task-subs li');
          await page.locator('.fr-task-history summary').click();
          const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
          assert.deepEqual(r.violations.map((/** @type {any} */ x) => `${scheme} a task's page: ${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
          await page.evaluate(() => { history.pushState(null, '', '/tasks'); dispatchEvent(new PopStateEvent('popstate')); });
          await page.waitForSelector('.fr-tasks-table');
        }
      }
      if (path === '/forums') {
        const forum = await store.followSource({ section: 'Forums', kind: 'Forum', name: 'Self-Hosted Forum', address: served.origin + '/__forum/latest.rss', format: 'RSS', platform: 'Discourse', now: NOW });
        const threads = await Promise.all([['t1', 'What are you backing up to?', 'Backups', 40], ['t2', 'Is a UPS worth it?', 'Hardware', 12]].map(([id, title, board, n], i) => store.storeFetched({ key: forum.key, section: 'Forums' },
          { externalId: String(id), title: String(title), author: 'mara_k', url: `${served.origin}/t/topic-${i + 1}/${i + 1}`, publishedAt: NOW - (i + 1) * 3600_000, details: { Forum: 'Self-Hosted Forum', Board: board, Replies: n, LastActivityAt: NOW - i * 3600_000 } }, NOW)));
        await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...forum.changes, ...threads.map((x) => x.change), ...store.followThread(threads[1].key, NOW), ...store.threadsRead([{ key: threads[0].key, replies: 35 }], NOW)]);
        await page.waitForSelector(width === 1280 ? '.fr-forums-table' : '.fr-thread-list');
        if (width === 1280) {
          await page.addScriptTag({ content: AXE });
          for (const v of ['List', 'By forum']) {
            await page.locator(`.fr-art-views [role="radio"][aria-label="${v}"]`).click();
            await page.waitForTimeout(200);
            const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
            assert.deepEqual(r.violations.map((/** @type {any} */ x) => `${scheme} Forums ${v}: ${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
          }
          // A thread's page, read from the forum: new replies, an accepted answer, a folded quote.
          site.upsMore = 0;
          await page.goto(served.origin + `/forums/item/${encodeURIComponent(threads[1].key)}`, { waitUntil: 'networkidle' });
          await page.waitForSelector('.fr-thread__solution');
          await page.addScriptTag({ content: AXE });
          const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
          assert.deepEqual(r.violations.map((/** @type {any} */ x) => `${scheme} a thread: ${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
          await page.goto(served.origin + '/forums', { waitUntil: 'networkidle' });
          await page.waitForSelector('.fr-forums');
        }
      }
      if (path === '/videos') {
        await page.route('https://www.youtube-nocookie.com/**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'text/html', body: FAKE_EMBED }));
        await page.route('https://i.ytimg.com/**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64') }));
        const ch = await store.followSource({ section: 'Videos', kind: 'Channel', name: 'Backyard Astronomy', address: served.origin + '/__channel.xml', format: 'Atom', platform: 'YouTube', now: NOW });
        const vids = await Promise.all([['vid00000001', 'Finding Andromeda', 100], ['vid00000003', 'Quick tip', 45]].map(([id, title, d], n) => store.storeFetched({ key: ch.key, section: 'Videos' },
          { externalId: `yt:video:${id}`, title: String(title), publishedAt: NOW - n * 3600_000, kind: n ? 'Short' : 'Video', summary: '<p>About it.</p>', details: { Platform: 'YouTube', VideoID: id, DurationSeconds: d } }, NOW)));
        await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...ch.changes, ...vids.map((v) => v.change)]);
        await page.waitForSelector('.fr-vcard');
        if (width === 1280) {
          await page.addScriptTag({ content: AXE });
          for (const v of ['Table', 'List', 'By channel']) {
            await page.locator(`.fr-art-views [role="radio"][aria-label="${v}"]`).click();
            await page.waitForTimeout(200);
            const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
            assert.deepEqual(r.violations.map((/** @type {any} */ x) => `${scheme} Videos ${v}: ${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
          }
          await page.goto(served.origin + `/videos/item/${encodeURIComponent(vids[0].key)}`, { waitUntil: 'networkidle' });
          await page.waitForSelector('.fr-video iframe');
          await page.addScriptTag({ content: AXE });
          const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
          assert.deepEqual(r.violations.map((/** @type {any} */ x) => `${scheme} a video: ${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
          await page.goto(served.origin + '/videos', { waitUntil: 'networkidle' });
          await page.waitForSelector('.fr-vcard, .fr-ep-table, .fr-vlist, .fr-ep-shows');
        }
      }
      if (path === '/podcasts') {
        // A show with an episode playing, so the bar is checked too.
        const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'The Quiet Hour', address: served.origin + '/__pod.xml', format: 'RSS', now: NOW });
        const ep = await store.storeFetched({ key: show.key, section: 'Podcasts' }, { externalId: 'a11y', title: 'A quiet episode', publishedAt: NOW, details: { AudioURL: `${served.origin}/__audio/30`, DurationSeconds: 30, ChaptersURL: `${served.origin}/__chapters.json`, TranscriptURL: `${served.origin}/__transcript.vtt` } }, NOW);
        await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...show.changes, ep.change]);
        await page.locator('button[aria-label="Play A quiet episode"]').click();
        await page.waitForSelector('.fr-pbar');
        if (width === 1280) {
          // The full player, with its chapters and transcript.
          await page.locator('.fr-pbar__text').click();
          await page.waitForSelector('.fr-transcript__list li');
          await page.addScriptTag({ content: AXE });
          const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
          assert.deepEqual(r.violations.map((/** @type {any} */ v) => `${scheme} the player: ${v.id}: ${v.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
          await page.goBack();
          // Podcasts' Add: its two ways in, then following a show.
          await page.locator('.fr-head button', { hasText: 'Add' }).click();
          await page.waitForSelector('dialog[open] .fr-option');
          const a = await page.evaluate(() => /** @type {any} */ (window).axe.run(document.querySelector('dialog[open]'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
          assert.deepEqual(a.violations.map((/** @type {any} */ v) => `${scheme} Podcasts' Add: ${v.id}`), []);
          await page.locator('dialog[open] .fr-option', { hasText: 'Follow a show' }).click();
          await page.fill('input[aria-label="Show name or link"]', 'night sky');
          await page.locator('dialog[open] button', { hasText: 'Find' }).click();
          await page.waitForSelector('dialog[open] .fr-rows__title');
          const b = await page.evaluate(() => /** @type {any} */ (window).axe.run(document.querySelector('dialog[open]'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
          assert.deepEqual(b.violations.map((/** @type {any} */ v) => `${scheme} Follow a show: ${v.id}: ${v.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ') + ' ' + n.failureSummary).join(', ')}`), []);
          await page.keyboard.press('Escape');
        }
      }
      await page.waitForSelector('[data-section="articles"] .fr-count', { state: 'attached' });
      const tabs = path === '/home' || path === '/more' ? ['Sections', 'Categories', 'Sources'] : ['Sections'];
      for (const tab of tabs) {
        if (width !== 760 && tabs.length > 1) await page.locator('[role="tab"]:visible', { hasText: tab }).click();
        await page.waitForTimeout(150);
        await page.addScriptTag({ content: AXE });
        const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
        const found = r.violations.map((/** @type {any} */ v) => `${scheme} ${width} ${path} ${tab}: ${v.id}: ${v.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`);
        assert.deepEqual(found, []);
        if (width === 760) break;
      }
      // The help sheet and the Add sheet, open over the frame.
      if (path === '/home' && width !== 760) {
        await page.locator('.fr-panel button[aria-label="Help"], .fr-more button:has-text("Help")').locator('visible=true').first().click();
        await page.waitForSelector('dialog[open]');
        const h = await page.evaluate(() => /** @type {any} */ (window).axe.run(document.querySelector('dialog[open]'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
        assert.deepEqual(h.violations.map((/** @type {any} */ v) => `${scheme} ${width} Help: ${v.id}`), []);
        await page.keyboard.press('Escape');
        await page.locator('button:is([aria-label="Add"], [aria-label="Follow anything"]):visible').first().click();
        await page.waitForSelector('dialog[open]');
        const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document.querySelector('dialog[open]'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
        assert.deepEqual(r.violations.map((/** @type {any} */ v) => `${scheme} ${width} Add: ${v.id}`), []);
        await page.fill('dialog[open] input.fr-input', 'field notes');
        await page.locator('dialog[open] button', { hasText: 'Find' }).click();
        await page.waitForSelector('dialog[open] .fr-named');
        const n = await page.evaluate(() => /** @type {any} */ (window).axe.run(document.querySelector('dialog[open]'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
        assert.deepEqual(n.violations.map((/** @type {any} */ v) => `${scheme} ${width} Add by name: ${v.id}`), []);
      }
      // Articles' other views, then its Add: two ways in, then the one-article form.
      if (path === '/articles' && width === 1280) {
        await page.locator('button[aria-label="Reading stats"]').click();
        await page.waitForSelector('dialog[open] .fr-stat');
        const st = await page.evaluate(() => /** @type {any} */ (window).axe.run(document.querySelector('dialog[open]'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
        assert.deepEqual(st.violations.map((/** @type {any} */ x) => `${scheme} Reading stats: ${x.id}`), []);
        await page.keyboard.press('Escape');
        await page.locator('summary', { hasText: 'I have…' }).click();
        await page.locator('button', { hasText: 'More filters' }).click();
        await page.locator('.fr-menu summary', { hasText: 'Columns' }).click();
        const open_ = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
        assert.deepEqual(open_.violations.map((/** @type {any} */ x) => `${scheme} Articles filters and columns: ${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
        await page.keyboard.press('Escape');
        for (const v of ['Cards', 'Reader', 'Magazine', 'Digest', 'Table']) {
          await page.locator(`.fr-art-views [role="radio"][aria-label="${v}"]`).click();
          await page.waitForTimeout(250);
          const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
          assert.deepEqual(r.violations.map((/** @type {any} */ x) => `${scheme} Articles ${v}: ${x.id}: ${x.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
        }
        const dialog = async (/** @type {string} */ what) => {
          const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document.querySelector('dialog[open]'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
          assert.deepEqual(r.violations.map((/** @type {any} */ v) => `${scheme} ${what}: ${v.id}`), []);
        };
        await page.locator('.fr-head button', { hasText: 'Add' }).click();
        await page.waitForSelector('dialog[open] .fr-option');
        await dialog('Add to Articles');
        await page.locator('dialog[open] .fr-option', { hasText: 'Add one article' }).click();
        await page.fill('input[aria-label="The article’s address"]', served.origin + '/__post');
        await page.locator('dialog[open] button', { hasText: 'Fetch' }).click();
        await page.waitForSelector('dialog[open] .fr-found');
        await dialog('Add one article');
        await page.keyboard.press('Escape');
      }
      await context.close();
    }
  }
});

/**
 * A page that signs in to the tests' stand-in for Dropbox (sync/cloud/fakes.js): its
 * sign-in page answers at once with a code for the state and challenge asked, and its API
 * answers from the stand-in's files, shared by every device in the test.
 * @param {any} page @param {ReturnType<typeof fakeClouds>} clouds
 */
async function withDropbox(page, clouds) {
  await page.route('https://www.dropbox.com/oauth2/authorize**', (/** @type {any} */ route) => {
    const u = new URL(route.request().url());
    const code = clouds.server.issue('dropbox', u.searchParams.get('code_challenge'));
    route.fulfill({ status: 302, headers: { location: `${u.searchParams.get('redirect_uri')}?code=${code}&state=${u.searchParams.get('state')}` } });
  });
  for (const host of ['api.dropboxapi.com', 'content.dropboxapi.com']) {
    await page.route(`https://${host}/**`, async (/** @type {any} */ route) => {
      const req = route.request();
      const res = await clouds.fetch(req.url(), { method: req.method(), headers: req.headers(), body: req.postDataBuffer() ?? undefined });
      route.fulfill({ status: res.status, headers: { ...Object.fromEntries(res.headers), 'access-control-allow-origin': '*' }, body: Buffer.from(await res.arrayBuffer()) });
    });
  }
}

test('What syncs, as switches (0.2.1, 12.9): the journal turned off keeps its entries on this device; turned back on, they go out; nothing else waits', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/settings/sync');
  const status = () => page.evaluate(() => /** @type {any} */ (window).seymour.library.query('sync.status'));
  const journal = page.locator('.fr-setrow:has-text("Sync the journal") input[role="switch"]');
  await journal.waitFor();
  assert.equal(await journal.isChecked(), true, 'on by default');
  assert.match(await page.locator('.fr-setrow', { hasText: 'Sync the journal' }).innerText(), /This device/);
  await journal.uncheck();
  await page.waitForFunction(() => /** @type {any} */ (window).seymour.library.query('sync.status').then((/** @type {any} */ s) => JSON.parse(s?.heldKinds ?? '[]').includes('journal')));
  const before = Number((await status()).outbox);
  const entry = store.addJournalEntry({ date: '2026-11-24', title: 'Just for me', body: 'Words', status: 'Final', now: NOW });
  const task = store.addTask({ title: 'Water the tomatoes', now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...entry.changes, ...task.changes]);
  await page.waitForFunction(() => /** @type {any} */ (window).seymour.library.query('sync.status').then((/** @type {any} */ s) => Number(s?.held) === 1));
  assert.ok(Number((await status()).outbox) > before, 'the task waits to go as usual; the entry is kept apart');
  await page.waitForTimeout(500);
  const mid = Number((await status()).outbox);
  await journal.check();
  await page.waitForFunction(() => /** @type {any} */ (window).seymour.library.query('sync.status').then((/** @type {any} */ s) => Number(s?.held) === 0 && JSON.parse(s?.heldKinds ?? '[]').length === 0));
  await page.waitForTimeout(500);
  // Turned back on, the entry waits to go out with the rest (and the setting's own note, Recent changes).
  assert.ok(Number((await status()).outbox) >= mid + 1, 'the entry is in the outbox now');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Settings, the third look (12.2, 12.5, 12.8, 12.14): a 24-hour clock and the date order on an event\'s page; the focus ring always; a show\'s speed from Settings, with Reset; what else Seymour reaches', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/events');
  const setPref = (/** @type {string} */ k, /** @type {any} */ v) => page.evaluate(([a, b]) => /** @type {any} */ (window).seymour.setPref(a, b), [k, v]);
  // An event at 3:30 PM, three days on.
  const at = new Date(NOW); at.setDate(at.getDate() + 3); at.setHours(15, 30, 0, 0);
  const cal = await store.followSource({ section: 'Events', kind: 'Calendar', name: 'Astronomy club', address: 'https://club.example/cal.ics', format: 'iCal', now: NOW });
  const night = await store.storeFetched({ key: cal.key, section: 'Events' }, { externalId: 'f1', title: 'Star party', publishedAt: NOW, details: { StartsAt: at.getTime() } }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...cal.changes, night.change]);
  await page.evaluate((k) => { history.pushState(null, '', `/events/item/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, night.key);
  await page.waitForSelector('main :text("3:30 PM")');
  // General, Clock: 24-hour, at once, on the screen showing.
  await setPref('general.clock', 'h23');
  await page.waitForSelector('main :text("15:30")');
  assert.equal(await page.locator('main :text("3:30 PM")').count(), 0);
  await setPref('general.clock', 'auto');
  await page.waitForSelector('main :text("3:30 PM")');
  // The date's order: day before month, at once too.
  const mon = at.toLocaleDateString('en-US', { month: 'short' });
  const mainText = () => page.locator('main').innerText();
  assert.ok((await mainText()).includes(`${mon} ${at.getDate()}`), 'month, day');
  await setPref('general.dateOrder', 'dmy');
  for (let i = 0; i < 25 && !(await mainText()).includes(`${at.getDate()} ${mon}`); i += 1) await page.waitForTimeout(100);
  assert.ok((await mainText()).includes(`${at.getDate()} ${mon}`), 'day, month');
  await setPref('general.dateOrder', 'auto');
  // Accessibility, Where the keyboard is: Always.
  assert.equal(await page.evaluate(() => document.documentElement.dataset.focus ?? null), null);
  await setPref('access.focus', 'always');
  await page.waitForFunction(() => document.documentElement.dataset.focus === 'always');
  // A show's speed: the default says what Settings, Playback has; one chosen offers Reset to default.
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'The Quiet Hour', address: served.origin + '/__pod.xml', format: 'RSS', now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), show.changes);
  await setPref('playback.speed', 1.2);
  await page.evaluate((k) => { history.pushState(null, '', `/podcasts/source/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, show.key);
  const speed = page.locator('.fr-setrow:has-text("Speed for this show") select');
  await speed.waitFor();
  assert.equal(await speed.locator('option[value=""]').innerText(), 'Default (1.2×, from Settings, Playback)');
  assert.equal(await page.locator('button', { hasText: 'Reset to default' }).count(), 0);
  await speed.selectOption('2');
  await page.locator('button', { hasText: 'Reset to default' }).click();
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('source.options', { key: k }).then((/** @type {any} */ r) => r && !JSON.parse(r.options ?? '{}').speed), show.key);
  // The page draws the choice again a moment after the change lands.
  for (let i = 0; i < 30 && (await speed.inputValue()) !== ''; i += 1) await page.waitForTimeout(100);
  assert.equal(await speed.inputValue(), '');
  // Settings, Connections: what else Seymour reaches, with on or off where a setting decides.
  await page.goto(served.origin + '/settings/connections', { waitUntil: 'networkidle' });
  const card = page.locator('.fr-setcard', { hasText: 'What else Seymour reaches' });
  await card.waitFor();
  const text = await card.innerText();
  for (const name of ['Seymour’s relay', 'The open podcast index', 'YouTube', 'TVmaze and Wikidata', 'OpenStreetMap', 'OpenFreeMap', 'MET Norway', 'SponsorBlock', 'Translate and Summarize']) assert.ok(text.includes(name), name);
  // SponsorBlock's and DeArrow's data is CC BY-NC-SA 4.0: credited by name, author and license, as the terms say.
  for (const name of ['SponsorBlock', 'DeArrow']) assert.match(await card.locator('.fr-setrow', { hasText: name }).innerText(), /by Ajay Ramachandran and its contributors, under CC BY-NC-SA 4\.0/);
  assert.equal(await card.locator('.fr-setrow', { hasText: 'OpenFreeMap' }).locator('a').innerText(), 'When you tap Show the map');
  assert.equal(await card.locator('.fr-setrow', { hasText: 'MET Norway' }).locator('a').innerText(), 'Off');
  await setPref('events.weather', true);
  await page.waitForFunction(() => [...document.querySelectorAll('.fr-setrow')].some((r) => r.textContent?.includes('MET Norway') && r.querySelector('a')?.textContent === 'On'));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Every screen passes the accessibility checks (WCAG 2.2 AA and best practice), dark and light, on a computer and a phone', { skip: skip || ENGINE !== 'chromium', timeout: 600_000 }, async () => {
  /** @type {string[]} */ const found = [];
  const seed = await seedChanges();
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'The Quiet Hour', address: served.origin + '/__pod.xml', format: 'RSS', now: NOW });
  const ep = await store.storeFetched({ key: show.key, section: 'Podcasts' }, { externalId: 'q1', title: 'Owls at dusk', publishedAt: NOW - 60_000,
    details: { AudioURL: `${served.origin}/__audio/30`, DurationSeconds: 30 } }, NOW);
  const thread = await store.addThread({ url: 'https://forum.example/t/telescopes', title: 'Which telescope first?', author: 'Ana', html: '<p>Advice wanted.</p>', replies: 3, now: NOW });
  const post = await store.addPost({ externalId: 'p1', title: 'Clear skies tonight', url: 'https://social.example/@ana/1', publishedAt: NOW - 120_000, kind: 'Post', details: { Network: 'Mastodon', Account: '@ana@social.example' } }, NOW);
  const video = await store.addKept('Videos', { externalId: 'v1', title: 'Saturn in a small scope', url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', publishedAt: NOW - 300_000, kind: 'Video', details: { Platform: 'YouTube', VideoID: 'aaaaaaaaaaa' } }, NOW);
  const project = store.addProject({ name: 'Backyard observatory', now: NOW });
  const task = store.addTask({ title: 'Level the pier', now: NOW });
  const entry = store.addJournalEntry({ date: new Date(NOW).toISOString().slice(0, 10), title: 'First light', body: 'Saw the ring.', status: 'Final', now: NOW });
  const changes = [...seed.changes, ...show.changes, ep.change, ...thread.changes, ...post.changes, ...video.changes, ...project.changes, ...task.changes, ...entry.changes];
  const enc = encodeURIComponent;
  const paths = [
    '/home', '/search?q=nebula', '/saved', '/saved/notes', '/projects', `/projects/${enc(project.key)}`, '/tasks', `/tasks/${enc(task.key)}`,
    '/journal', `/journal/${enc(entry.key)}`, '/articles', `/articles/item/${enc(seed.keys.a1)}`, `/articles/source/${enc(seed.keys.blog)}`,
    '/events', `/events/item/${enc(seed.keys.e1)}`, '/forums', `/forums/item/${enc(thread.key)}`, '/social', `/social/item/${enc(post.key)}`,
    '/podcasts', `/podcasts/source/${enc(show.key)}`, `/podcasts/item/${enc(ep.key)}`, '/videos', `/videos/item/${enc(video.key)}`, '/watchlist', '/recalls', '/civic', '/updates', '/pets', '/collections', '/garden', '/medical', '/fitness', '/recipes', '/groceries', '/meals', '/budget', '/taxes', '/devices', '/websites', '/gifts', '/notebook', '/books', '/games', '/music', '/trips', '/flights',
    `/cat/${enc(seed.keys.hobbies)}`, `/tag/${enc(seed.keys.weekend)}`, '/unfiled', '/people', '/queue', '/player', '/following', '/needs-attention', '/trash', '/bring',
    ...GROUPS.map((g) => `/settings/${g}`),
  ];
  for (const [scheme, width, list] of /** @type {const} */ ([['dark', 1280, paths], ['light', 1280, paths], ['dark', 390, [...paths.slice(0, 12), '/more', '/settings']]])) {
    const { page, context, errors } = await open('/home', { scheme, width, height: width < 600 ? 844 : 800, touch: width < 600, bypassCSP: true }); // for the checker's script
    await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), changes);
    await page.addScriptTag({ content: AXE });
    for (const path of list) {
      await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
      await page.waitForSelector('main h1, main [role="heading"][aria-level="1"]', { timeout: 15_000 }).catch(() => {});
      await page.waitForTimeout(400); // the screen's queries answer
      const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
      for (const v of r.violations) found.push(`${scheme} ${width}px ${path}: ${v.id}: ${v.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`);
    }
    // Sheets over a screen: the keys (?), the reader's Aa (v), and the player with an episode playing.
    if (width > 600) {
      const check = async (/** @type {string} */ what) => {
        const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
        for (const v of r.violations) found.push(`${scheme} ${width}px ${what}: ${v.id}: ${v.nodes.slice(0, 3).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`);
      };
      await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, `/articles/item/${enc(seed.keys.a1)}`);
      await page.waitForSelector('.fr-reader h1#fr-title');
      await page.locator('h1#fr-title').click();
      await page.keyboard.press('?');
      await page.locator('dialog[open]').waitFor();
      await check('the keys sheet');
      await page.keyboard.press('Escape');
      await page.keyboard.press('v');
      await page.waitForSelector('#fr-aa');
      await check('the reader’s Aa');
      await page.keyboard.press('v');
      await page.evaluate(() => { history.pushState(null, '', '/podcasts'); dispatchEvent(new PopStateEvent('popstate')); });
      await page.locator('button[aria-label="Play Owls at dusk"]').click();
      await page.locator('.fr-pbar__text').click();
      await page.waitForSelector('.fr-pbar button[aria-label="Pause"], .fr-pbar button[aria-label="Play"]');
      await page.waitForTimeout(400);
      await check('the player, playing');
    }
    // Pictures from outside addresses (a video's, a post's) are refused here, as every request away from the test's server is.
    assert.deepEqual(errors.filter((e) => !/^Failed to load resource/.test(e)), [], `${scheme} ${width}px`);
    await context.close();
  }
  assert.deepEqual(found, []);
});

test('Article summaries (6.9): a long article in a few points by the browser\'s own summarizer, on the device; a short one offers none; none without a summarizer', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  const long = `<p>${Array.from({ length: 360 }, (_, i) => (i % 40 === 0 ? 'Nebula.' : 'word')).join(' ')}</p>`;
  await page.evaluate(([c, k, k2, html]) => /** @type {any} */ (window).seymour.library.change([...c,
    { o: 'set', t: 'Posts', k, v: { 'PostBodies.FullContent': html } }, { o: 'set', t: 'Posts', k: k2, v: { 'PostBodies.FullContent': '<p>Just a few words here.</p>' } }]), [seed.changes, seed.keys.a1, seed.keys.a2, long]);
  const go = (/** @type {string} */ k) => page.evaluate((x) => { history.pushState(null, '', `/articles/item/${encodeURIComponent(x)}`); dispatchEvent(new PopStateEvent('popstate')); }, k);
  // No summarizer in this browser: no button.
  await go(seed.keys.a1);
  await page.waitForSelector('.fr-reader__text:has-text("Nebula.")');
  assert.equal(await page.locator('.fr-reader__summarize').count(), 0);
  // A stand-in for the browser's own, as Chrome and Edge have it.
  await page.evaluate(() => {
    /** @type {any} */ (window).Summarizer = {
      availability: async () => 'available',
      create: async (/** @type {any} */ o) => ({ summarize: async (/** @type {string} */ text) => { /** @type {any} */ (window).summarized = { text, o }; return '- The ring is easy to find\n- A small scope is enough'; }, destroy() {} }),
    };
  });
  await go(seed.keys.a2);
  await page.waitForSelector('.fr-reader__text:has-text("Just a few words")');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.fr-reader__summarize').count(), 0, 'a short article reads quickly enough');
  await go(seed.keys.a1);
  await page.locator('.fr-reader__summarize button', { hasText: 'Summarize' }).click();
  await page.waitForSelector('.fr-reader__summary h2:has-text("In short")');
  assert.deepEqual(await page.locator('.fr-reader__summary li').allInnerTexts(), ['The ring is easy to find', 'A small scope is enough']);
  const asked = await page.evaluate(() => /** @type {any} */ (window).summarized);
  assert.equal(asked.o.type, 'key-points');
  assert.match(asked.o.sharedContext, /Seeing the Ring Nebula/);
  assert.match(asked.text, /^Nebula\. word word/, 'the words as the reader shows them');
  assert.doesNotMatch(asked.text, /<p>/);
  // Another article starts over.
  await go(seed.keys.a3);
  await page.waitForSelector('.fr-reader h1:has-text("On short sentences")');
  await page.waitForFunction(() => !document.querySelector('.fr-reader__summary'));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Where it\'s discussed (6.7): off, nothing is asked; on, an article\'s Hacker News and Lemmy threads at its end, with their comments', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  const ring = await store.storeFetched({ key: seed.keys.blog, section: 'Articles' }, { externalId: 'ring', title: 'The Ring in June', url: 'https://deepsky.example/ring-in-june', publishedAt: NOW - 600_000, content: '<p>Look south.</p>' }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, ring.change]);
  /** @type {string[]} */ const asked = [];
  const cors = { 'access-control-allow-origin': '*' };
  await context.route('https://hn.algolia.com/api/v1/search?**', (/** @type {any} */ route) => { asked.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ hits: [
    { objectID: '9001', title: 'The Ring in June', url: 'https://deepsky.example/ring-in-june', points: 120, num_comments: 48, created_at_i: Math.floor(NOW / 1000) - 7200 },
    { objectID: '9002', title: 'Something else', url: 'https://other.example/', points: 9, num_comments: 300 },
  ] }) }); });
  await context.route('https://lemmy.world/api/v3/search?**', (/** @type {any} */ route) => { asked.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ posts: [
    { post: { id: 5, name: 'Ring Nebula season', url: 'https://www.deepsky.example/ring-in-june?utm_source=lemmy', ap_id: 'https://lemmy.example/post/5', published: new Date(NOW - 86_400_000).toISOString() }, counts: { comments: 7, score: 30 }, community: { name: 'astronomy' } },
  ] }) }); });
  const read = () => page.evaluate((k) => { history.pushState(null, '', `/articles/item/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, ring.key);
  await read();
  await page.waitForSelector('.fr-reader__text:has-text("Look south.")');
  await page.waitForTimeout(800);
  assert.deepEqual(asked, [], 'off by default: nothing asked');
  assert.equal(await page.locator('.fr-discussions').count(), 0);
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('reading.discussions', true));
  await page.waitForSelector('.fr-discussions h2:has-text("Where it’s discussed")');
  await page.waitForSelector('.fr-discussions li');
  // The most commented first; when each was posted after (its words depend on the hour this runs).
  const rows = await entries(page, '.fr-discussions li');
  assert.equal(rows.length, 2);
  assert.match(rows[0], /^The Ring in June Hacker News · 48 comments · \S/);
  assert.match(rows[1], /^Ring Nebula season Lemmy !astronomy · 7 comments · \S/);
  assert.equal(await page.locator('.fr-discussions a', { hasText: 'The Ring in June' }).getAttribute('href'), 'https://news.ycombinator.com/item?id=9001');
  assert.equal(asked.length, 2);
  assert.ok(asked.every((u) => u.includes(encodeURIComponent('https://deepsky.example/ring-in-june'))));
  // Asked once a session: back on the article, it's shown again without asking.
  await page.evaluate(() => { history.pushState(null, '', '/articles'); dispatchEvent(new PopStateEvent('popstate')); });
  await read();
  await page.waitForSelector('.fr-discussions li');
  assert.equal(asked.length, 2);
  // Listed with what else Seymour reaches, on.
  await page.goto(served.origin + '/settings/connections', { waitUntil: 'networkidle' });
  assert.equal(await page.locator('.fr-setcard', { hasText: 'What else Seymour reaches' }).locator('.fr-setrow', { hasText: 'Hacker News and Lemmy' }).locator('a').innerText(), 'On');
  assert.deepEqual(errors, []);
  await context.close();
});

test('A pop-out player (0.20): where the browser has Document Picture-in-Picture, the player in its own small window, with Seymour\'s look, its controls the same player\'s; closed, nothing changes', { skip: skip || ENGINE !== 'chromium', timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/podcasts');
  const show = await store.followSource({ section: 'Podcasts', kind: 'Show', name: 'The Quiet Hour', address: served.origin + '/__pod.xml', format: 'RSS', now: NOW });
  const one = await store.storeFetched({ key: show.key, section: 'Podcasts' }, { externalId: 'k1', title: 'Owls and questions', publishedAt: NOW - 60_000,
    details: { AudioURL: `${served.origin}/__audio/30`, DurationSeconds: 30 } }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...show.changes, one.change]);
  await page.locator('button[aria-label="Play Owls and questions"]').click();
  await page.waitForFunction(() => !(/** @type {HTMLAudioElement} */ (/** @type {any} */ (window).seymour.media()).paused));
  // Chromium's own Document Picture-in-Picture, opened by the click.
  const pop = page.locator('.fr-pbar button[aria-label="Pop out the player"]');
  await pop.click();
  const pip = (/** @type {(w: Window) => any} */ fn) => page.evaluate((f) => { const w = /** @type {any} */ (window).documentPictureInPicture?.window; return w ? new Function('w', `return (${f})(w)`)(w) : null; }, String(fn));
  await page.waitForFunction(() => /** @type {any} */ (window).documentPictureInPicture?.window?.document.querySelector('.fr-mini'));
  assert.match(await pip((w) => w.document.querySelector('.fr-mini').textContent), /^Owls and questionsThe Quiet Hour · 0:\d\d \/ 0:30$/);
  assert.equal(await pop.getAttribute('aria-pressed'), 'true');
  // Seymour's styles and look went with it: the bar's colors, the same theme, its fonts.
  assert.equal(await pip((w) => w.document.documentElement.dataset.theme ?? null), await page.evaluate(() => document.documentElement.dataset.theme ?? null));
  assert.equal(await pip((w) => getComputedStyle(w.document.body).backgroundColor), await page.evaluate(() => getComputedStyle(/** @type {Element} */ (document.querySelector('.fr-pbar'))).backgroundColor));
  assert.equal(await pip((w) => getComputedStyle(w.document.querySelector('.fr-mini')).display), 'flex');
  // Its controls are the player's: Pause there pauses here, and both say Play.
  await pip((w) => w.document.querySelector('button[aria-label="Pause"]').click());
  await page.waitForFunction(() => /** @type {HTMLAudioElement} */ (/** @type {any} */ (window).seymour.media()).paused);
  await page.locator('.fr-pbar button[aria-label="Play"]').waitFor();
  assert.equal(await pip((w) => Boolean(w.document.querySelector('button[aria-label="Play"]'))), true);
  // Open already, Pop out brings it forward instead of a second one (the press finishes once its code has loaded).
  await pip((w) => { /** @type {any} */ (w).first = true; });
  await pop.click();
  await page.waitForTimeout(500);
  assert.equal(await pip((w) => /** @type {any} */ (w).first === true), true, 'the same window');
  // Closed: the player goes on as it was, and the button can open it again.
  await pip((w) => w.close());
  await page.waitForFunction(() => document.querySelector('.fr-pbar button[aria-label="Pop out the player"]')?.getAttribute('aria-pressed') === 'false');
  assert.equal(await page.locator('.fr-pbar__title').innerText(), 'Owls and questions');
  // A browser without it: no button.
  await page.evaluate(() => Object.defineProperty(window, 'documentPictureInPicture', { value: undefined, configurable: true }));
  await page.evaluate(() => { history.pushState(null, '', '/home'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForSelector('h1:has-text("Home"), main h1');
  assert.equal(await pop.count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Archived copies of dead links (6.8): a page that won\'t give its text offers the Wayback Machine\'s copy, asked only when you press it', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  const gone = await store.storeFetched({ key: seed.keys.blog, section: 'Articles' }, { externalId: 'gone', title: 'Behind a wall', url: served.origin + '/__blocked', publishedAt: NOW - 600_000, summary: '<p>Only this much.</p>' }, NOW);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, gone.change]);
  /** @type {string[]} */ const asked = [];
  let has = false;
  await context.route('https://archive.org/wayback/available?**', (/** @type {any} */ route) => {
    asked.push(route.request().url());
    const closest = has ? { status: '200', available: true, url: `http://web.archive.org/web/20250301120000/${served.origin}/__blocked`, timestamp: '20250301120000' } : undefined;
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ url: 'x', archived_snapshots: closest ? { closest } : {} }) });
  });
  await page.evaluate((k) => { history.pushState(null, '', `/articles/item/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, gone.key);
  await page.waitForSelector('.fr-reader__note:has-text("wouldn’t give Seymour the whole article")');
  assert.deepEqual(asked, [], 'nothing asked until you press it');
  const look = page.locator('.fr-reader__foot button', { hasText: 'Look for an archived copy' });
  await look.click();
  await page.waitForSelector('.fr-reader__foot [role="status"]:has-text("The Wayback Machine has no copy of this page.")');
  has = true;
  await look.click();
  const copy = page.locator('.fr-reader__foot a', { hasText: 'The archived copy, from' });
  await copy.waitFor();
  assert.equal(await copy.getAttribute('href'), `https://web.archive.org/web/20250301120000/${served.origin}/__blocked`);
  assert.equal(asked.length, 2);
  assert.ok(asked[0].includes(encodeURIComponent(served.origin + '/__blocked')));
  assert.deepEqual(errors.filter((e) => !/^Failed to load resource/.test(e)), []);
  await context.close();
});

test('Category suggestions (0.21): a source not filed yet is offered the category its words share with the ones you filed, learned on the device', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  const scopes = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Telescope Tuesday', address: 'https://scopes.example/feed', format: 'RSS', now: NOW });
  const items = await Promise.all([
    store.storeFetched({ key: scopes.key, section: 'Articles' }, { externalId: 's1', title: 'Ring Nebula filters tested', publishedAt: NOW - 1000 }, NOW),
    store.storeFetched({ key: scopes.key, section: 'Articles' }, { externalId: 's2', title: 'Choosing a first eyepiece', publishedAt: NOW - 2000 }, NOW),
  ]);
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, ...scopes.changes, ...items.map((i) => i.change)]);
  const open_ = (/** @type {string} */ k) => page.evaluate((x) => { history.pushState(null, '', `/articles/source/${encodeURIComponent(x)}`); dispatchEvent(new PopStateEvent('popstate')); }, k);
  await open_(scopes.key);
  const offer = page.locator('.fr-source__suggest button');
  await offer.waitFor();
  assert.equal(await offer.innerText(), 'File under Hobbies / Astronomy');
  await offer.click();
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('source.page', { key: k, now: Date.now() }).then((/** @type {any} */ r) => r?.categoryKey != null), scopes.key);
  await page.waitForSelector('.fr-source__suggest', { state: 'detached' });
  // Nothing in common with anything filed: nothing offered.
  await open_(seed.keys.plain);
  await page.locator('.fr-setrow__label', { hasText: 'Category' }).first().waitFor();
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.fr-source__suggest').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Topic feeds (6.11): a few words followed across world news, as the feed GDELT makes, arriving in Articles like any blog\'s', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  /** @type {string[]} */ const asked = [];
  const rss = (/** @type {number} */ n) => `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>GDELT DOC API</title><link>https://gdeltproject.org/</link><description>Search results</description>${
    Array.from({ length: n }, (_, i) => `<item><title>Webb sees a new galaxy ${i + 1}</title><link>https://news${i}.example/webb-${i}</link><pubDate>${new Date(Date.now() - i * 3600_000).toUTCString()}</pubDate><guid>https://news${i}.example/webb-${i}</guid></item>`).join('')}</channel></rss>`;
  await context.route('https://api.gdeltproject.org/api/v2/doc/doc?**', (/** @type {any} */ route) => {
    const u = new URL(route.request().url());
    asked.push(u.searchParams.get('query') ?? '');
    return route.fulfill({ status: 200, contentType: 'application/rss+xml', headers: { 'access-control-allow-origin': '*' }, body: rss(u.searchParams.get('query')?.startsWith('nothing') ? 0 : 3) });
  });
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a topic across world news' }).click();
  await page.waitForSelector('dialog[open] h2:has-text("Follow a topic across world news")');
  const words = page.locator('dialog[open] input[type="search"]');
  // Words no news uses: it says so, and nothing is followed.
  await words.fill('nothing like this');
  await page.locator('dialog[open] button', { hasText: 'Follow' }).click();
  await page.waitForSelector('dialog[open] [role="status"]:has-text("No news this week uses those words")');
  await words.fill('"James Webb"  telescope');
  await page.locator('dialog[open] button', { hasText: 'Follow' }).click();
  await page.locator('dialog[open] .fr-sheet__lead', { hasText: 'telescope” in Articles.' }).waitFor({ timeout: 10_000 }).catch(async (e) => { console.log('DIALOG', await page.locator('dialog[open]').innerText()); throw e; });
  assert.equal(await page.locator('dialog[open] .fr-sheet__lead').innerText(), 'Following “"James Webb" telescope” in Articles.');
  assert.equal(asked.at(-1), '"James Webb" telescope sourcelang:eng', 'in English unless asked');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.fr-art-table, .fr-art-rows');
  await page.waitForSelector(':text("Webb sees a new galaxy 1")');
  const sources = /** @type {any[]} */ (await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('panel.sources')));
  assert.ok(sources.some((x) => x.name === '"James Webb" telescope'));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Better titles and thumbnails (11.13): off, nothing asked; on, DeArrow\'s title and thumbnail for a YouTube video in place of its own, asked by scrambled prefixes, the original title kept on its page', { skip, timeout: 60_000 }, async () => {
  site.dearrowAsked = [];
  const { page, context, errors } = await open('/videos');
  // YouTube's own thumbnail loads here (one that doesn't load either gives way to the placeholder).
  await context.route('https://i.ytimg.com/**', (/** @type {any} */ route) => route.fulfill({ status: 200, contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64') }));
  const ch = await store.followSource({ section: 'Videos', kind: 'Channel', name: 'Backyard Astronomy', address: served.origin + '/__channel.xml', format: 'Atom', platform: 'YouTube', now: NOW });
  const vids = await Promise.all([['vidbrand001', 'I polished a NASA mirror (GONE WRONG)'], ['vidbrand002', 'Saturn tonight']].map(([id, title], i) => store.storeFetched({ key: ch.key, section: 'Videos' },
    { externalId: `yt:video:${id}`, title, kind: 'Video', publishedAt: NOW - (i + 1) * 3600_000, url: `https://www.youtube.com/watch?v=${id}`, details: { Platform: 'YouTube', VideoID: id } }, NOW)));
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...ch.changes, ...vids.map((v) => v.change)]);
  await page.waitForSelector(':text("I polished a NASA mirror (GONE WRONG)")');
  await page.waitForTimeout(400);
  assert.deepEqual(site.dearrowAsked, [], 'off by default: nothing asked');
  /** @type {string[]} */ const thumbs = [];
  page.on('request', (/** @type {any} */ r) => { if (r.url().includes('dearrow-thumb')) thumbs.push(r.url()); });
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('videos.dearrow', true));
  await page.waitForSelector('a:has-text("How a NASA mirror is polished")');
  assert.equal(await page.locator(':text("I polished a NASA mirror (GONE WRONG)")').count(), 0);
  await page.waitForSelector('a:has-text("Saturn tonight")');
  // Asked once, by prefixes: four characters of a scrambled number, never a video's id.
  assert.ok(site.dearrowAsked.length >= 1 && site.dearrowAsked.every((/** @type {string} */ p) => /^[0-9a-f]{4}$/.test(p)));
  // Its thumbnail, asked through the relay; here the relay can't reach it, so the video's own comes back.
  for (let i = 0; i < 30 && !thumbs.length; i += 1) await page.waitForTimeout(100);
  assert.equal(thumbs[0], `${served.origin}/api/fetch?url=${encodeURIComponent('https://dearrow-thumb.ajay.app/api/v1/getThumbnail?videoID=vidbrand001&time=12')}`);
  await page.waitForFunction(() => document.querySelector('.fr-vthumb img')?.getAttribute('src') === 'https://i.ytimg.com/vi/vidbrand001/mqdefault.jpg');
  // The video's page: DeArrow's title, and its own kept in view.
  await page.locator('a', { hasText: 'How a NASA mirror is polished' }).first().click();
  await page.waitForSelector('h1#fr-title:has-text("How a NASA mirror is polished")');
  assert.equal(await page.locator('.fr-player__original').innerText(), 'Its own title: I polished a NASA mirror (GONE WRONG)');
  assert.deepEqual(errors.filter((e) => !/^Failed to load resource/.test(e)), []);
  await context.close();
});

test('Pages without feeds (6.10): a page watched for changes, the page as it is first, then what changed, what\'s new first; nothing when it didn\'t', { skip, timeout: 90_000 }, async () => {
  site.watchV = 0;
  const { page, context, errors } = await open('/articles');
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Watch a page for changes' }).click();
  await page.waitForSelector('dialog[open] h2:has-text("Watch a page for changes")');
  await page.fill('dialog[open] input[type="url"]', served.origin + '/__watch.html');
  await page.locator('dialog[open] button', { hasText: 'Look' }).click();
  await page.waitForSelector('dialog[open] .fr-watchpage__lines:has-text("open Monday to Friday")');
  assert.equal(await page.locator('dialog[open] .fr-watchpage input').inputValue(), 'Library hours');
  await page.locator('dialog[open] button', { hasText: 'Watch it' }).click();
  await page.waitForSelector('dialog[open] :text("Watching Library hours.")');
  await page.keyboard.press('Escape');
  await page.waitForSelector(':text("Library hours, as it is now")');
  // The page changes: the next check brings what's new, first.
  site.watchV = 1;
  try {
    await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
    await page.waitForSelector(':text("Library hours changed")', { timeout: 20_000 });
    await page.locator('a', { hasText: 'Library hours changed' }).first().click();
    await page.waitForSelector('.fr-reader__text :text("New on the page: 1 paragraph.")');
    assert.match(await page.locator('.fr-reader__text blockquote').innerText(), /^New this month: late nights on Thursdays/);
    // Checked again with nothing changed: nothing new.
    await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
    await page.waitForTimeout(1500);
    const items = /** @type {any[]} */ (await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('panel.sources')));
    const watched = items.find((x) => x.name === 'Library hours');
    assert.ok(watched);
    const count = await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('source.latest', { key: k, limit: 10 }).then((/** @type {any[]} */ r) => r.length), watched.key);
    assert.equal(count, 2, 'the first look and one change');
  } finally {
    site.watchV = 0;
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test('Part of a page as a feed (6.10): where Add finds no feed, the page\'s list of links is followed instead; its newest come first, then each new one, and nothing when nothing\'s new', { skip, timeout: 90_000 }, async () => {
  site.linksV = 0;
  const { page, context, errors } = await open('/articles', { bypassCSP: true }); // for the accessibility check
  await page.locator('.fr-head button', { hasText: 'Add' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Follow a blog or newsletter' }).click();
  await page.fill('dialog[open] input.fr-input', served.origin + '/__links.html');
  await page.locator('dialog[open] button', { hasText: 'Find' }).click();
  await page.waitForSelector('dialog[open] [role="alert"]:has-text("No feed there")');
  // Watch it instead: the page sheet looks at the same address straight away, and finds the notices, not the menu or the footer.
  await page.locator('dialog[open] button', { hasText: 'Watch this page instead' }).click();
  await page.waitForSelector('dialog[open] [role="radiogroup"]');
  assert.equal(await page.locator('dialog[open] [role="radio"][aria-checked="true"]').innerText(), 'Changes to the page', 'the whole page, unless you choose the list');
  await page.locator('dialog[open] [role="radio"]', { hasText: 'New links in its list' }).click();
  await page.waitForSelector('dialog[open] :text("Seymour found a list of 3 links on it.")');
  assert.deepEqual(await page.locator('dialog[open] .fr-watchpage__links li').allInnerTexts(), ['Leaf collection starts in November', 'The budget hearing moves to the library', 'Water meter readings this week']);
  assert.equal(await page.locator('dialog[open] .fr-watchpage input').inputValue(), 'Town notices');
  assert.deepEqual(await axeFinds(page, 'Follow a page\'s list'), []);
  await page.locator('dialog[open] button', { hasText: 'Follow its list' }).click();
  await page.waitForSelector('dialog[open] :text("Following the list on Town notices.")');
  await page.waitForSelector('dialog[open] :text("Its newest 3 links are in Articles")');
  await page.keyboard.press('Escape');
  await page.waitForSelector(':text("Leaf collection starts in November")');
  const sources = /** @type {any[]} */ (await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('panel.sources')));
  const town = sources.find((x) => x.name === 'Town notices');
  assert.ok(town);
  const titles = () => page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('source.latest', { key: k, limit: 20 }).then((/** @type {any[]} */ r) => r.map((x) => x.title)), town.key);
  // The words around a link are its summary, a post's own links (its author, topics, comments) and all.
  const water = await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('source.latest', { key: k, limit: 20 }).then((/** @type {any[]} */ r) => r.find((x) => x.title === 'Water meter readings this week')?.key), town.key);
  const item = await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('articles.item', { key: k }), water);
  assert.match(item.summary, /^Readers will visit homes on the east side of the river\. By the clerk in Water and Homes, 2 comments$/);
  // A new notice at the top of the list: the next check brings it, and only it.
  site.linksV = 1;
  try {
    await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
    await page.waitForSelector(':text("Road closure on Elm Street next Tuesday")', { timeout: 20_000 });
    assert.equal((await titles()).length, 4);
    assert.ok((await titles()).includes('Road closure on Elm Street next Tuesday'));
    // Checked again with nothing new: nothing more, and nothing written that would sync.
    const kept = () => page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('source.options', { key: k }).then((/** @type {any} */ r) => r?.options ?? null), town.key);
    const before = await kept();
    await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
    await page.waitForTimeout(1500);
    assert.equal((await titles()).length, 4);
    assert.equal(await kept(), before, 'the same links: its options untouched');
    // Its page says what's followed, and changes it: the page itself, from now on, as it is now first.
    await page.evaluate((k) => { history.pushState(null, '', `/articles/source/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, town.key);
    const what = page.locator('.fr-setrow:has-text("What to follow") select');
    await what.waitFor();
    assert.equal(await what.inputValue(), 'links');
    await what.selectOption('page');
    await page.waitForFunction(async (k) => (await /** @type {any} */ (window).seymour.library.query('source.latest', { key: k, limit: 20 })).some((/** @type {any} */ x) => x.title === 'Town notices, as it is now'), town.key, { timeout: 20_000 });
    assert.equal(await what.inputValue(), 'page');
  } finally {
    site.linksV = 0;
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test('Private categories (0.19): one chosen in Settings, Privacy, and the ones under it, are kept off Home and blurred in their section until pointed at; chosen no longer, back', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/settings/privacy', { bypassCSP: true }); // for the accessibility check
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  const card = page.locator('.fr-setcard:has-text("Private categories")');
  const box = (/** @type {string} */ name) => card.locator('label.fr-check', { hasText: name }).locator('input');
  // A favorite from it, which Recent favorites would show.
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), store.favorite(seed.keys.a1, Date.now()));
  await box('Hobbies').check();
  await card.locator('[role="status"]', { hasText: '1 category is private.' }).waitFor();
  assert.equal(await box('Astronomy').isChecked(), true, 'the one under it too');
  assert.equal(await box('Astronomy').isDisabled(), true);
  assert.deepEqual(await axeFinds(page, 'Private categories'), []);
  const go = (/** @type {string} */ to) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, to);
  await go('/home');
  const newest = '.fr-widget:has(h2:has-text("Newest")) .fr-wrow__title';
  await page.waitForSelector(`${newest}:has-text("On short sentences")`);
  assert.deepEqual(await entries(page, newest), ['On short sentences']);
  const home = await page.locator('#fr-main').innerText();
  assert.ok(!home.includes('Ring Nebula'), 'nowhere on Home, Recent favorites too');

  // Still in its section, blurred until you point at it or move to it.
  await go('/articles');
  await page.waitForSelector('#fr-main :text("Seeing the Ring Nebula")');
  const ring = page.locator('[data-item][data-private]', { hasText: 'Seeing the Ring Nebula' }).first();
  await ring.waitFor();
  assert.equal(await page.locator('[data-item][data-private]', { hasText: 'On short sentences' }).count(), 0);
  const blur = () => ring.evaluate((el) => getComputedStyle(/** @type {Element} */ (el.firstElementChild)).filter);
  assert.equal(await blur(), 'blur(6px)');
  await ring.hover();
  assert.equal(await blur(), 'none');
  // Private no longer: back on Home.
  await go('/settings/privacy');
  await box('Hobbies').uncheck();
  await go('/home');
  await page.waitForSelector(`${newest}:has-text("Seeing the Ring Nebula")`);
  await page.waitForSelector('.fr-widget:has(h2:has-text("Recent favorites")) :text("Seeing the Ring Nebula")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Pausing history (0.19): while it’s on, an article opened isn’t marked read; every screen says so, with Resume; resumed, opening marks it again', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/settings/privacy');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.locator('.fr-setrow:has-text("Pause history") input[role="switch"]').check();
  const note = page.locator('.fr-appnote', { hasText: 'History is paused' });
  await note.waitFor();
  const go = (/** @type {string} */ to) => page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, to);
  const readAt = (/** @type {string} */ k) => page.evaluate((key) => /** @type {any} */ (window).seymour.library.query('articles.item', { key }).then((/** @type {any} */ r) => r?.readAt ?? null), k);
  await go(`/articles/item/${encodeURIComponent(seed.keys.a1)}`);
  await page.waitForSelector('h1:has-text("Seeing the Ring Nebula")');
  await note.waitFor();
  await page.waitForTimeout(1200);
  assert.equal(await readAt(seed.keys.a1), null, 'opened, not marked read');
  // Resume, here from Go anywhere (Resume in the note does the same): the note goes, and opening marks read again.
  await page.locator('h1').first().click();
  await page.keyboard.press('Control+k');
  await page.locator('dialog.fr-go[open] input').fill('resume history');
  await page.locator('dialog.fr-go[open] [role="option"][aria-selected="true"]', { hasText: 'Resume history' }).waitFor();
  await page.keyboard.press('Enter');
  await note.waitFor({ state: 'detached' });
  await page.keyboard.press('Control+k');
  await page.locator('dialog.fr-go[open] input').fill('pause history');
  await page.locator('dialog.fr-go[open] [role="option"][aria-selected="true"]', { hasText: 'Pause history' }).waitFor();
  await page.keyboard.press('Enter');
  await note.waitFor();
  await note.locator('button', { hasText: 'Resume' }).click();
  await note.waitFor({ state: 'detached' });
  await go(`/articles/item/${encodeURIComponent(seed.keys.a2)}`);
  await page.waitForSelector('h1:has-text("Choosing an eyepiece")');
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('articles.item', { key: k }).then((/** @type {any} */ r) => Boolean(r?.readAt)), seed.keys.a2);
  assert.equal(await readAt(seed.keys.a1), null);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Lock Seymour (0.19): a passcode set in Settings, Privacy is asked for when Seymour opens, the app behind out of reach; a wrong one refused; Lock now, and away longer than chosen; off again with the passcode', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/settings/privacy', { bypassCSP: true }); // for the accessibility check
  const card = page.locator('.fr-setcard:has-text("Lock Seymour")');
  await card.locator('button', { hasText: 'Set a passcode' }).click();
  const fill = async (/** @type {string[]} */ codes) => { for (const [i, c] of codes.entries()) await card.locator('input[type="password"]').nth(i).fill(c); await card.locator('form button[type="submit"]').click(); };
  await fill(['24', '24']);
  await card.locator('[role="alert"]:has-text("At least 4 characters")').waitFor();
  await fill(['2468', '2486']);
  await card.locator('[role="alert"]:has-text("The two aren’t the same.")').waitFor();
  await fill(['2468', '2468']);
  await page.waitForSelector(':text("Locked with a passcode. Seymour asks for it when it opens.")');
  await card.locator('.fr-setrow__label', { hasText: 'Locked with a passcode' }).waitFor();
  assert.ok(!(await page.evaluate(() => localStorage.getItem('seymour.lock') ?? '')).includes('2468'), 'only a hash of it is kept');
  // Opened again: the lock is up before Seymour, and the tab says only Seymour.
  await page.reload();
  const lockScreen = page.locator('dialog#fr-lock[open]');
  await lockScreen.locator('h1', { hasText: 'Seymour is locked' }).waitFor();
  assert.equal(await page.locator('#app').getAttribute('inert'), '');
  await page.waitForFunction(() => document.title === 'Seymour');
  assert.deepEqual(await axeFinds(page, 'Lock screen'), []);
  // A key meant for Seymour does nothing behind it.
  await page.keyboard.press('Control+k');
  assert.equal(await page.locator('dialog.fr-go[open]').count(), 0);
  // Wrong, then right. Five wrong in a row earn a wait, which a reload doesn't undo.
  await lockScreen.locator('input').fill('1111');
  await page.keyboard.press('Enter');
  await lockScreen.locator('[role="alert"]', { hasText: 'That’s not it.' }).waitFor();
  await page.evaluate(() => localStorage.setItem('seymour.lock.tries', JSON.stringify({ wrong: 5, until: Date.now() + 30_000 })));
  await page.reload();
  await lockScreen.locator('[role="alert"]', { hasText: /Try again in \d+ seconds/ }).waitFor();
  assert.equal(await lockScreen.locator('input').isDisabled(), true);
  await page.evaluate(() => localStorage.setItem('seymour.lock.tries', JSON.stringify({ wrong: 5, until: 0 })));
  await page.reload();
  await lockScreen.waitFor();
  await lockScreen.locator('input').fill('2468');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#fr-lock', { state: 'detached' });
  assert.equal(await page.locator('#app').getAttribute('inert'), null);
  await page.waitForFunction(() => document.title !== 'Seymour');
  // Lock now, from Go anywhere too. Esc doesn't take the lock screen away.
  await page.keyboard.press('Control+k');
  await page.locator('dialog.fr-go[open] input').fill('lock seymour');
  await page.locator('dialog.fr-go[open] [role="option"]', { hasText: 'Lock Seymour now' }).waitFor();
  await page.keyboard.press('Enter');
  await lockScreen.waitFor();
  await lockScreen.locator('input').fill('2468');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#fr-lock', { state: 'detached' });
  await card.locator('button', { hasText: 'Lock now' }).click();
  await lockScreen.waitFor();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  assert.equal(await lockScreen.count(), 1);
  await lockScreen.locator('input').fill('2468');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#fr-lock', { state: 'detached' });
  // Right away: away, even for a moment, locks it, over a sheet that was open.
  await page.selectOption('#fr-lock-after', '0');
  const away = (/** @type {'hidden' | 'visible'} */ state) => page.evaluate((s) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s }); document.dispatchEvent(new Event('visibilitychange')); }, state);
  await page.locator('h1').first().click();
  await page.keyboard.press('a');
  await page.waitForSelector('dialog[open].fr-sheet, dialog[open] .fr-sheet__body');
  await away('hidden');
  await away('visible');
  await lockScreen.waitFor();
  assert.ok(await page.evaluate(() => Boolean(document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('#fr-lock'))), 'the lock screen is above the sheet');
  await lockScreen.locator('input').fill('2468');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#fr-lock', { state: 'detached' });
  await page.keyboard.press('Escape');
  // For 5 minutes: a moment away doesn't.
  await page.selectOption('#fr-lock-after', '5');
  await away('hidden');
  await away('visible');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#fr-lock').count(), 0);
  // Off, with the passcode it has.
  await card.locator('button', { hasText: 'Turn the lock off' }).click();
  await fill(['0000']);
  await card.locator('[role="alert"]:has-text("That’s not the passcode now.")').waitFor();
  await fill(['2468']);
  await page.waitForSelector(':text("The lock is off.")');
  await page.reload();
  await card.locator('button', { hasText: 'Set a passcode' }).waitFor();
  assert.equal(await page.locator('#fr-lock').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Lock Seymour, unused (December 16): on screen with nothing pressed for the time chosen, it locks; using it keeps it open; Never turns that off', { skip, timeout: 90_000 }, async () => {
  const { context, errors } = await open('/');
  const { makeRecord } = await import('../core/passcode.js');
  const record = { ...(await makeRecord('2468', 60, 1000)), idle: 5 };
  const page = await context.newPage();
  await page.clock.install();
  await page.addInitScript((r) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('seymour.lock', r); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify(record));
  await page.goto(`${served.origin}/settings/privacy`);
  const unlock = async () => {
    await page.locator('#fr-lock input[type="password"]').fill('2468');
    await page.keyboard.press('Enter');
    await page.locator('#fr-lock').waitFor({ state: 'detached' });
  };
  await unlock();
  assert.equal(await page.locator('#fr-lock-idle').inputValue(), '5');
  // Used now and then: it stays open.
  for (let i = 0; i < 3; i += 1) { await page.clock.runFor(3 * 60_000); await page.mouse.wheel(0, 40); }
  assert.equal(await page.locator('#fr-lock').count(), 0, 'used every 3 minutes: still open');
  // Left alone for 5 minutes: locked.
  await page.clock.runFor(5 * 60_000 + 30_000);
  await page.locator('#fr-lock').waitFor();
  await unlock();
  await page.selectOption('#fr-lock-idle', '0');
  await page.clock.runFor(90 * 60_000);
  assert.equal(await page.locator('#fr-lock').count(), 0, 'Never: it stays open');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Rebinding keys (0.15.3): Settings, Keyboard changes a key; one already used or kept for something else is refused; Esc keeps it; the list and the ? sheet follow; every key as it comes again', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/settings/keyboard');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  const rowOf = (/** @type {string} */ what) => page.locator('.fr-setcard:has-text("Every key") .fr-keys__row', { hasText: what }).first();
  await rowOf('Down the list').waitFor();
  assert.equal(await rowOf('Down the list').locator('kbd').innerText(), 'j');
  // One already used where it works: refused, saying by what.
  await rowOf('Down the list').locator('button', { hasText: 'Change' }).click();
  await page.keyboard.press('s');
  await page.waitForSelector('.fr-setcard [role="status"]:has-text("s is already Favorite, or not.")');
  // A number keeps its job.
  await page.keyboard.press('3');
  await page.waitForSelector('.fr-setcard [role="status"]:has-text("Numbers, Enter, Esc, Space")');
  // Esc keeps it as it was.
  await page.keyboard.press('Escape');
  assert.equal(await rowOf('Down the list').locator('kbd').innerText(), 'j');
  // n, then: the list moves with n, and no longer with j.
  await rowOf('Down the list').locator('button', { hasText: 'Change' }).click();
  await page.keyboard.press('n');
  await page.waitForSelector('[role="status"]:has-text("Now n.")');
  assert.equal(await rowOf('Down the list').locator('kbd').innerText(), 'n');
  // The reader's j is its own: a list's key and the reader's never meet.
  assert.equal(await rowOf('The next article').locator('kbd').innerText(), 'j');
  await page.evaluate(() => { history.pushState(null, '', '/articles'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator(`[data-item="${seed.keys.a1}"]`).first().waitFor();
  await page.locator('h1').first().click();
  await page.keyboard.press('j');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('[data-cursor]').count(), 0, 'j does nothing in the list now');
  await page.keyboard.press('n');
  await page.waitForSelector('[data-cursor]');
  // The ? sheet says so.
  await page.keyboard.press('Escape');
  await page.keyboard.press('?');
  await page.waitForSelector('dialog[open] .fr-keys__row:has-text("Move down or up the list") kbd:has-text("n · k")');
  await page.keyboard.press('Escape');
  // Every key as it comes again.
  await page.evaluate(() => { history.pushState(null, '', '/settings/keyboard'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('button', { hasText: 'Every key as it comes' }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('.fr-keys__row')].some((r) => r.textContent?.includes('Down the list') && r.querySelector('kbd')?.textContent === 'j'));
  assert.equal(await page.locator('button', { hasText: 'Every key as it comes' }).count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('On mobile data, sync can wait for Wi-Fi (0.2.3): changes stay on the device until Wi-Fi or Sync now', { skip: skip || ENGINE !== 'chromium', timeout: 180_000 }, async () => {
  const clouds = fakeClouds(served.origin);
  const { page, context, errors } = await open('/settings/sync');
  // The browser says mobile data, as Chrome on Android does.
  await context.addInitScript(() => { Object.defineProperty(navigator, 'connection', { configurable: true, value: Object.assign(new EventTarget(), { type: 'cellular', saveData: false }) }); });
  await page.reload({ waitUntil: 'networkidle' });
  await withDropbox(page, clouds);
  let uploads = 0;
  page.on('request', (/** @type {any} */ r) => { if (r.url().includes('content.dropboxapi.com') && r.url().includes('/files/upload')) uploads += 1; });
  await page.locator('button', { hasText: 'Connect a cloud' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Dropbox' }).click();
  await page.waitForSelector('dialog[open] h2:has-text("A new library")', { timeout: 30_000 });
  await page.fill('dialog[open] label:has-text("This device’s name") input', 'The phone');
  await page.locator('dialog[open] button', { hasText: 'Start syncing' }).click();
  await page.waitForSelector('.fr-setrow__label:has-text("Dropbox · library “Personal”")');
  await page.selectOption('#setting-sync-mobileData', 'wifi');
  await page.waitForTimeout(4000);
  const before = uploads;
  const task = store.addTask({ title: 'Water the tomatoes', now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), task.changes);
  await page.waitForTimeout(5000);
  assert.equal(uploads, before, 'nothing goes out on mobile data');
  // Back on Wi-Fi: it goes out.
  await page.evaluate(() => { const c = /** @type {any} */ (navigator).connection; c.type = 'wifi'; c.dispatchEvent(new Event('change')); });
  for (let i = 0; i < 50 && uploads === before; i += 1) await page.waitForTimeout(200);
  assert.ok(uploads > before, 'on Wi-Fi, what changed went out');
  // Sync now syncs even on mobile data.
  await page.evaluate(() => { const c = /** @type {any} */ (navigator).connection; c.type = 'cellular'; });
  const again = uploads;
  const other = store.addTask({ title: 'Call the plumber', now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), other.changes);
  await page.locator('button', { hasText: 'Sync now' }).click();
  for (let i = 0; i < 50 && uploads === again; i += 1) await page.waitForTimeout(200);
  assert.ok(uploads > again, 'Sync now went out');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Automatic backups: connecting Dropbox makes the first in backups/; Settings lists it with Restore, which shows what\'s in it; Back up now, Weekly and Keep', { skip, timeout: 180_000 }, async () => {
  const clouds = fakeClouds(served.origin);
  const { page, context, errors } = await open('/settings/sync');
  await withDropbox(page, clouds);
  await page.locator('button', { hasText: 'Connect a cloud' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Dropbox' }).click();
  await page.waitForSelector('dialog[open] h2:has-text("A new library")', { timeout: 30_000 });
  await page.fill('dialog[open] label:has-text("This device’s name") input', 'The computer');
  const seed = await seedChanges();
  await page.locator('dialog[open] button', { hasText: 'Start syncing' }).click();
  await page.waitForSelector('.fr-setrow__label:has-text("Dropbox · library “Personal”")');
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  // The first sync after connecting finds no backup there, so it makes one.
  const today = new Date().toISOString().slice(0, 10);
  await until(page, () => /** @type {any} */ (window).seymour.library.sync().then(() => true));
  await until(page, (d) => /** @type {any} */ (window).seymour.library.cloudBackups({}).then((/** @type {any} */ r) => r?.backups?.[0]?.day === d), today, { timeout: 30_000 });
  for (let i = 0; i < 50 && !clouds.dropbox.file(`Personal/backups/Seymour backup ${today}.seymour`); i += 1) await new Promise((r) => setTimeout(r, 100));
  assert.ok(clouds.dropbox.file(`Personal/backups/Seymour backup ${today}.seymour`), 'beside the library, in backups/');
  // Sync keeps talking to the cloud, so the network may not go quiet for long: the list showing is what matters.
  await page.goto(served.origin + '/settings/io', { waitUntil: 'load' });
  await page.waitForSelector('.fr-backups li');
  assert.equal(await page.locator('#fr-backup-auto').isChecked(), true);
  assert.equal(await page.locator('[aria-labelledby="fr-backup-every"] [aria-checked="true"]').innerText(), 'Weekly');
  assert.equal(await page.locator('[aria-labelledby="fr-backup-keep"] [aria-checked="true"]').innerText(), '4');
  assert.match(await page.locator('.fr-backups li').first().innerText(), /Newest/);
  // Back up now.
  await page.locator('button', { hasText: 'Back up to Dropbox now' }).click();
  await page.waitForSelector('.fr-toast:has-text("Backed up to Dropbox")');
  // Restore shows what's in it, as for a file.
  await page.locator('.fr-backups button', { hasText: 'Restore…' }).first().click();
  await page.waitForSelector('dialog[open] h2:has-text("Restore this backup?")');
  assert.match(await page.locator('dialog[open] .fr-sync-there').innerText(), /on The computer/);
  await page.locator('dialog[open] button', { hasText: 'Cancel' }).click();
  // Monthly, keeping 2: synced settings.
  await page.locator('[aria-labelledby="fr-backup-every"] [role="radio"]', { hasText: 'Monthly' }).click();
  await page.locator('[aria-labelledby="fr-backup-keep"] [role="radio"]', { hasText: '2' }).click();
  await until(page, () => /** @type {any} */ (window).seymour.library.query('settings.all').then((/** @type {any} */ r) => JSON.stringify(r).includes('backup.every') && JSON.stringify(r).includes('backup.keep')));
  // Off: no list of what's to come, and Back up now still there.
  await page.locator('#fr-backup-auto').uncheck();
  assert.equal(await page.locator('[aria-labelledby="fr-backup-every"]').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Share as a page: a tag\'s favorites as a page in Dropbox, with Why I saved it when asked; the link opens Seymour\'s page, which shows them; updated after a sync; Stop sharing ends it', { skip, timeout: 180_000 }, async () => {
  const clouds = fakeClouds(served.origin);
  const { page, context, errors } = await open('/settings/sync');
  await withDropbox(page, clouds);
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('backup.auto', false));
  await page.locator('button', { hasText: 'Connect a cloud' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Dropbox' }).click();
  await page.waitForSelector('dialog[open] h2:has-text("A new library")', { timeout: 30_000 });
  await page.locator('dialog[open] button', { hasText: 'Start syncing' }).click();
  await page.waitForSelector('.fr-setrow__label:has-text("Dropbox · library “Personal”")');
  const seed = await seedChanges();
  const why = store.addMoment({ kind: 'Why I saved it', itemKey: seed.keys.a1, note: 'The clearest guide to the Ring I know.', now: NOW });
  const lib = (/** @type {string} */ fn, /** @type {any} */ arg) => page.evaluate(([f, a]) => /** @type {any} */ (window).seymour.library[f](a), [fn, arg]);
  await lib('change', [...seed.changes, ...store.favorite(seed.keys.a1, NOW), ...why.changes]);
  // The relay, as the page asks it: the stand-in Dropbox's file behind a shared link.
  const relay = async (/** @type {any} */ route) => {
    const { url } = JSON.parse(route.request().postData() ?? '{}');
    const f = [...clouds.dropbox.files.values()].find((x) => x.link && String(url).startsWith(String(x.link).split('?')[0]));
    if (!f) return route.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"gone"}' });
    return route.fulfill({ status: 200, contentType: 'application/json', body: Buffer.from(f.bytes) });
  };
  await page.goto(served.origin + `/saved/tag/${encodeURIComponent(seed.keys.weekend)}`, { waitUntil: 'networkidle' });
  await page.locator('button', { hasText: 'Share as a page…' }).click();
  await page.waitForSelector('dialog[open] h2:has-text("Share #weekend as a page")');
  await page.fill('dialog[open] .fr-list-field input', 'Weekend reads');
  await page.locator('dialog[open] #fr-list-notes').check();
  await page.locator('dialog[open] button', { hasText: 'Make the page' }).click();
  await page.waitForSelector('dialog[open] button:has-text("Copy the link")');
  const link = await page.locator('dialog[open] .fr-list-field input[readonly]').inputValue();
  assert.match(link, new RegExp(`^${served.origin}/list#https%3A%2F%2Fwww\\.dropbox\\.com%2Fscl%2Ffi%2F`));
  const listed = () => [...clouds.dropbox.files.values()].find((f) => /\/shared\/list-[0-9a-f]{20}\.json$/i.test(String(f.display ?? '')));
  assert.ok(listed(), 'the list is in shared/ beside the library');
  const data = JSON.parse(Buffer.from(listed().bytes).toString('utf8'));
  assert.equal(data.title, 'Weekend reads');
  assert.deepEqual(data.items.map((/** @type {any} */ i) => i.why), ['The clearest guide to the Ring I know.']);
  assert.ok(!JSON.stringify(data).includes('Hobbies'), 'only what the page shows');
  await page.keyboard.press('Escape');
  // Opened by someone else: Seymour's page shows it.
  const viewer = await context.newPage();
  await viewer.route('**/api/fetch', relay);
  await viewer.goto(link, { waitUntil: 'networkidle' });
  await viewer.waitForSelector('#items li');
  assert.equal(await viewer.locator('#title').textContent(), 'Weekend reads');
  assert.deepEqual(await viewer.locator('#items li > :first-child').allTextContents(), ['Seeing the Ring Nebula']);
  assert.match(await viewer.locator('#items li').first().innerText(), /Deep Sky Notes[\s\S]*The clearest guide/);
  // Another favorite with the tag: the page has it after the next sync.
  await lib('change', [...store.favorite(seed.keys.a2, NOW), ...store.tagItem(seed.keys.a2, seed.keys.weekend, true, NOW)]);
  await until(page, () => /** @type {any} */ (window).seymour.library.sync().then(() => true));
  await until(page, () => new Promise((r) => setTimeout(() => r(true), 300)));
  for (let i = 0; i < 50 && !Buffer.from(listed()?.bytes ?? []).toString('utf8').includes('Choosing an eyepiece'); i += 1) await new Promise((r) => setTimeout(r, 100));
  await viewer.reload({ waitUntil: 'networkidle' });
  await viewer.waitForSelector('#items li:nth-child(2)');
  // Stop sharing: the file goes, and the page says so.
  await page.locator('button', { hasText: 'Shared as a page' }).click();
  await page.locator('dialog[open] button', { hasText: 'Stop sharing' }).click();
  await page.waitForSelector('.fr-toast:has-text("Sharing stopped")');
  assert.equal(listed(), undefined, 'the file is gone');
  await viewer.reload({ waitUntil: 'networkidle' });
  await viewer.waitForSelector('#problem:not([hidden])');
  assert.equal(await viewer.locator('#title').textContent(), 'This reading list isn’t here');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Sync: a first device connects Dropbox and makes a library; a second joins it and gets what the first follows; Disconnect keeps everything (R14)', { skip, timeout: 180_000 }, async () => {
  const clouds = fakeClouds(served.origin);
  const first = await open('/settings/sync');
  await withDropbox(first.page, clouds);
  assert.match(await first.page.locator('.fr-status__text').innerText(), /On this device/);
  await first.page.locator('button', { hasText: 'Connect a cloud' }).click();
  await first.page.locator('dialog[open] .fr-option', { hasText: 'Dropbox' }).click();
  // Signed in at Dropbox's page and back: an empty place, so a new library.
  await first.page.waitForSelector('dialog[open] h2:has-text("A new library")', { timeout: 30_000 });
  await first.page.fill('dialog[open] label:has-text("This device’s name") input', 'The computer');
  await first.page.fill('dialog[open] label:has-text("Passphrase (four") input', 'short');
  await first.page.fill('dialog[open] label:has-text("The same again") input', 'short');
  await first.page.locator('dialog[open] button', { hasText: 'Start syncing' }).click();
  await first.page.waitForSelector('dialog[open] [role="alert"]:has-text("That’s short")');
  await first.page.fill('dialog[open] label:has-text("Passphrase (four") input', '');
  await first.page.fill('dialog[open] label:has-text("The same again") input', '');
  await first.page.locator('dialog[open] button', { hasText: 'Start syncing' }).click();
  await first.page.waitForSelector('.fr-setrow__label:has-text("Dropbox · library “Personal”")');
  const seed = await seedChanges();
  await first.page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await until(first.page, () => /** @type {any} */ (window).seymour.library.query('sync.status').then((/** @type {any} */ s) => s.outbox === 0 && Number(s.syncedAt) > 0));
  assert.ok(clouds.dropbox.file('Personal/library.json'), 'the library is in Apps/Seymour/Personal');
  await first.page.waitForSelector('.fr-status__text:has-text("Synced")');

  const second = await open('/settings/sync', { width: 390, height: 800 });
  await withDropbox(second.page, clouds);
  await second.page.locator('button', { hasText: 'Connect a cloud' }).click();
  await second.page.locator('dialog[open] .fr-option', { hasText: 'Dropbox' }).click();
  await second.page.waitForSelector('dialog[open] h2:has-text("Join your library")', { timeout: 30_000 });
  assert.match(await second.page.locator('dialog[open] .fr-sync-there').innerText(), /Personal[\s\S]*on The computer · 1 device/);
  await second.page.locator('dialog[open] button', { hasText: 'Join it' }).click();
  await second.page.waitForSelector('dialog[open] li.is-done:has-text("Ready to read")', { timeout: 60_000 });
  // Search gets its check too, once it's whole (it never did: November 23).
  await second.page.waitForSelector('dialog[open] li.is-done:has-text("Search is ready")', { timeout: 60_000 });
  await second.page.locator('dialog[open] button', { hasText: 'Done' }).click();
  await until(second.page, (k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }).then((/** @type {any} */ r) => Boolean(r)), seed.keys.a1);
  // Its events have their dates on this device too, which never sync, so they're on Events.
  await until(second.page, () => /** @type {any} */ (window).seymour.library.query('events.list', { limit: 50 }).then((/** @type {any[]} */ r) => r.some((x) => x.title === 'Star party')));

  // Disconnect on the second: it keeps what it has, and says so.
  await second.page.locator('button', { hasText: 'Disconnect…' }).click();
  await second.page.waitForSelector('dialog[open] h2:has-text("Disconnect Dropbox")');
  await second.page.locator('dialog[open] .fr-toolbar button', { hasText: 'Disconnect' }).click();
  await second.page.waitForSelector('button:has-text("Connect a cloud")');
  assert.ok(await second.page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }), seed.keys.a1), 'kept');
  assert.deepEqual(first.errors, []);
  assert.deepEqual(second.errors, []);
  await first.context.close();
  await second.context.close();
});

test('A category under a section keeps the list to it, subcategories included, with a chip back to everything; Mark all read keeps to it too', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.waitForSelector('.fr-art-table tbody tr');
  const titles = () => entries(page, '.fr-art-table tbody th a');
  assert.equal((await titles()).length, 3);
  // Hobbies: what's filed under Astronomy, its subcategory, and not the unfiled one.
  await page.locator('.fr-panel button[aria-label="Expand Articles"]').click();
  await page.locator('.fr-panel a.fr-entry--sub', { hasText: 'Hobbies' }).first().click();
  await page.waitForFunction(() => document.querySelectorAll('.fr-art-table tbody tr').length === 2);
  assert.deepEqual(await titles(), ['Seeing the Ring Nebula', 'Choosing an eyepiece']);
  assert.equal(await page.locator('.fr-head__title').innerText(), 'Articles · Hobbies');
  // Mark all as read marks only these two.
  await page.locator('.fr-head button', { hasText: 'Mark all as read' }).click();
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }).then((/** @type {any} */ r) => Boolean(r?.readAt)), seed.keys.a1);
  assert.equal((await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }), seed.keys.a3)).readAt, null, 'the unfiled article stays unread');
  // The chip shows everything again.
  await page.locator('.fr-catfilter a', { hasText: 'Hobbies' }).click();
  await page.waitForFunction(() => document.querySelector('.fr-head__title')?.textContent === 'Articles');
  assert.equal(new URL(page.url()).search, '');
  // Events: the library's calendar is filed under Local.
  await page.goto(`${served.origin}/events?cat=${encodeURIComponent(seed.keys.hobbies)}`);
  await page.waitForSelector('.fr-head__title:has-text("Events · Hobbies")');
  assert.equal(await page.locator('text=Star party').count(), 0, 'not filed under Hobbies');
  assert.deepEqual(errors, []);
  await context.close();
});

test('The new task form: every detail at once over the list; a click outside keeps what was typed until Add or Clear; Details carries on from the quick box', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/tasks', { bypassCSP: true });
  const hobbies = store.addCategory({ name: 'Hobbies', now: NOW });
  const lab = store.addProject({ name: 'Home lab', now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...hobbies.changes, ...lab.changes]);
  await page.locator('.fr-head button', { hasText: 'New task' }).click();
  const field = (/** @type {string} */ label, el = 'input') => page.locator(`dialog[open] label:has-text("${label}") ${el}`).first();
  await field('Title').fill('Replace the UPS battery');
  await field('Project', 'select').selectOption({ label: 'Home lab' });
  await field('Priority', 'select').selectOption({ label: 'High' });
  // Closed by a click outside: nothing is added, and it's all still there.
  await page.mouse.click(5, 5);
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  assert.equal(await page.locator('.fr-rows a, .fr-task-table tbody tr', { hasText: 'Replace the UPS battery' }).count(), 0, 'nothing added');
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.fr-head button', { hasText: 'New task' }).click();
  assert.equal(await field('Title').inputValue(), 'Replace the UPS battery', 'kept through a reload too');
  const d = new Date(Date.now() + 3 * 86_400_000);
  await field('Due', 'input[type="date"]').fill(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  await field('Estimate', 'select').selectOption({ label: '30 minutes' });
  await field('Repeats', 'select').selectOption({ label: 'Every month' });
  await field('Tags').fill('homelab, power');
  await field('Notes', 'textarea').fill('The 1500 VA one in the closet.');
  await page.locator('dialog[open] button[type="submit"]').click();
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  await page.waitForSelector('.fr-toast:has-text("Added “Replace the UPS battery”")');
  assert.equal(await page.locator('.fr-toast').count(), 1, 'in one place only, the sheet that closed keeping none');
  await page.locator('.fr-toast button', { hasText: 'Open' }).click();
  await page.waitForSelector('.fr-task-page__title');
  const key = await page.evaluate(() => decodeURIComponent(location.pathname.split('/').pop() ?? ''));
  const x = await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('tasks.item', { key: k }), key);
  assert.deepEqual([x.title, x.priority, x.estimate, x.project, x.repeat, x.notes, x.tags], ['Replace the UPS battery', 3, 30, 'Home lab', 'FREQ=MONTHLY', 'The 1500 VA one in the closet.', 'homelab, power']);
  // Added, the form is empty again; Details carries the quick box's words into it.
  await page.evaluate(() => { history.pushState(null, '', '/tasks'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.fill('input[aria-label="A new task"]', 'Call the library tomorrow !high');
  await page.locator('.fr-task-new button', { hasText: 'Details…' }).click();
  assert.equal(await field('Title').inputValue(), 'Call the library');
  assert.equal(await field('Priority', 'select').inputValue(), '3');
  assert.ok(await field('Due', 'input[type="date"]').inputValue(), 'tomorrow, as a date');
  await page.locator('dialog[open] button', { hasText: 'Clear' }).click();
  assert.equal(await field('Title').inputValue(), '');
  await page.keyboard.press('Escape');
  // Each form passes the accessibility checks.
  for (const [path, button] of [['/tasks', 'New task'], ['/projects', 'New project'], ['/journal', 'Write your first entry']]) {
    await page.evaluate((p) => { history.pushState(null, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
    // An empty Journal offers its first entry from the empty state, not a second New entry.
    await page.locator('.fr-head button, .fr-empty button', { hasText: button }).first().click();
    await page.waitForSelector('dialog[open] .fr-formsheet__foot');
    await page.addScriptTag({ content: AXE });
    const r = await page.evaluate(() => /** @type {any} */ (window).axe.run(document.querySelector('dialog[open]'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] }));
    assert.deepEqual(r.violations.map((/** @type {any} */ v) => `${button}: ${v.id} ${v.nodes.slice(0, 2).map((/** @type {any} */ n) => n.target.join(' ')).join(', ')}`), []);
    await page.keyboard.press('Escape');
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test('A podcast followed in Articles by mistake moves to Podcasts from its page, keeping what you did with its episodes', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  const show = await store.followSource({ section: 'Articles', kind: 'Site', name: 'The Quiet Hour', address: served.origin + '/__pod.xml', format: 'RSS', now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), show.changes);
  await page.evaluate(() => /** @type {any} */ (window).seymour.checkDue({ all: true }));
  await page.waitForSelector('.fr-art-table tbody th a:has-text("Episode one")');
  const key = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('articles.list', { unread: false }).then((/** @type {any[]} */ r) => r[0].key));
  await page.evaluate((k) => /** @type {any} */ (window).seymour.library.change([{ o: 'set', t: 'Posts', k, v: { FavoritedAt: Date.now() } }]), key);
  await page.goto(`${served.origin}/articles/source/${encodeURIComponent(show.key)}`);
  await page.waitForSelector('select[aria-labelledby="src-section"]');
  await page.selectOption('select[aria-labelledby="src-section"]', 'podcasts');
  await page.locator('button', { hasText: 'Move to Podcasts' }).click();
  await page.waitForFunction(() => location.pathname.startsWith('/podcasts/source/'));
  await page.waitForSelector('.fr-toast:has-text("Moved The Quiet Hour to Podcasts, with 1 item.")');
  const after = await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }), key);
  assert.deepEqual([after.section, Boolean(after.favoritedAt), after.audioUrl], ['podcasts', true, 'http://example.org/e1.mp3'], 'the same episode, still a favorite, now with its audio');
  assert.equal((await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('articles.list', { unread: false }))).length, 0, 'nothing left in Articles');
  assert.equal((await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('podcasts.list', { unplayed: false }))).length, 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Calendar feeds: without a cloud, a calendar file to download; with Dropbox, its one more permission asked for, then each feed\'s link, the file kept up to date after syncs, and off deleting it (R15)', { skip, timeout: 180_000 }, async () => {
  const clouds = fakeClouds(served.origin);
  const { page, context, errors } = await open('/settings/io', { bypassCSP: true });
  const NOW = Date.now();
  const seed = await seedChanges();
  const task = store.addTask({ title: 'Renew the passport', dueAt: NOW + 3 * 86_400_000, now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, ...task.changes, ...store.going(seed.keys.e1, 'Going')]);
  // The star party's calendar is filed under Local, made a private category: a feed shows it only as Busy.
  const local = await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('panel.categories').then((/** @type {any[]} */ r) => r.find((c) => c.name === 'Local')?.key));
  await page.evaluate((k) => /** @type {any} */ (window).seymour.library.change([{ o: 'put', t: 'Settings', k: 'privacy.privateCategories', v: { SettingValue: JSON.stringify([k]), CreatedAt: Date.now() } }]), local);
  await page.locator('button', { hasText: 'Set up…' }).click();
  await page.waitForSelector('dialog[open] h2:has-text("Calendar feeds")');
  await page.waitForSelector('dialog[open] :text("this library doesn’t sync")');
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('dialog[open] button', { hasText: 'Download a calendar file' }).click()]);
  const ics = await (await file.createReadStream()).toArray().then((b) => Buffer.concat(b).toString('utf8'));
  assert.match(ics, /^BEGIN:VCALENDAR\r\n[\s\S]*SUMMARY:Busy[\s\S]*SUMMARY:Renew the passport[\s\S]*END:VCALENDAR\r\n$/);
  assert.doesNotMatch(ics, /Star party|library\.example/, 'no title, place or link from a private category');
  assert.equal((ics.match(/BEGIN:VCALENDAR/g) ?? []).length, 1, 'one calendar, both kinds in it');
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();

  // Connect Dropbox, then turn the tasks feed on: Dropbox wants its sharing permission first.
  await withDropbox(page, clouds);
  await page.evaluate(() => { history.pushState(null, '', '/settings/sync'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('button', { hasText: 'Connect a cloud' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Dropbox' }).click();
  await page.waitForSelector('dialog[open] h2:has-text("A new library")', { timeout: 30_000 });
  await page.locator('dialog[open] button', { hasText: 'Start syncing' }).click();
  await page.waitForSelector('.fr-setrow__label:has-text("Dropbox · library “Personal”")', { timeout: 30_000 });
  await until(page, () => /** @type {any} */ (window).seymour.library.query('sync.status').then((/** @type {any} */ s) => s.outbox === 0 && Number(s.syncedAt) > 0), null, { timeout: 30_000 });
  await page.evaluate(() => { history.pushState(null, '', '/settings/io'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('button', { hasText: 'Set up…' }).click();
  await page.waitForSelector('dialog[open] :text("Dropbox asks you to let Seymour make links")');
  assert.deepEqual(await axeFinds(page, 'the calendar feeds sheet'), []);
  clouds.dropbox.noSharing = true;
  await page.locator('dialog[open] li', { hasText: 'Dated tasks' }).locator('button', { hasText: 'Turn on' }).click();
  await page.waitForSelector('dialog[open] [role="alert"]:has-text("Dropbox needs one more permission")');
  const asked = page.waitForRequest((r) => r.url().startsWith('https://www.dropbox.com/oauth2/authorize'));
  await page.locator('dialog[open] button', { hasText: 'Give Dropbox the permission' }).click();
  const authorize = new URL((await asked).url());
  assert.deepEqual([authorize.searchParams.get('scope'), authorize.searchParams.get('include_granted_scopes')], ['sharing.write', 'user'], 'only the one more, with what it has');
  await page.waitForURL((u) => u.pathname === '/connect/done' || u.pathname.startsWith('/settings/sync'), { timeout: 30_000 });
  await page.waitForURL((u) => u.pathname.startsWith('/settings/sync'), { timeout: 30_000 });
  await page.waitForSelector('.fr-setrow__label:has-text("Dropbox · library “Personal”")', { timeout: 30_000 });
  clouds.dropbox.noSharing = false;

  await page.evaluate(() => { history.pushState(null, '', '/settings/io'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('button', { hasText: 'Set up…' }).click();
  await page.locator('dialog[open] li', { hasText: 'Dated tasks' }).locator('button', { hasText: 'Turn on' }).click();
  await page.waitForSelector('dialog[open] li:has-text("Dated tasks") input[type="url"]');
  const url = await page.locator('dialog[open] li', { hasText: 'Dated tasks' }).locator('input[type="url"]').inputValue();
  assert.match(url, /^https:\/\/www\.dropbox\.com\/scl\/fi\/seymour-tasks\.ics\?rlkey=\w+&raw=1$/);
  assert.match(await page.locator('dialog[open] a', { hasText: 'Add to Google Calendar' }).getAttribute('href') ?? '', /^https:\/\/calendar\.google\.com\/calendar\/r\?cid=webcal%3A%2F%2Fwww\.dropbox\.com/);
  assert.match(await page.locator('dialog[open] a', { hasText: 'Add to Apple Calendar' }).getAttribute('href') ?? '', /^webcal:\/\/www\.dropbox\.com\//);
  const feed = () => new TextDecoder().decode(clouds.dropbox.file('Personal/calendar/seymour-tasks.ics')?.bytes ?? new Uint8Array());
  assert.match(feed(), /SUMMARY:Renew the passport/);
  await page.waitForSelector('dialog[open] :text("Events in a private category show only as Busy")');

  // A new dated task: the next sync writes the feed again.
  const later = store.addTask({ title: 'Pay the water bill', dueAt: NOW + 5 * 86_400_000, now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), later.changes);
  await until(page, () => /** @type {any} */ (window).seymour.library.query('sync.status').then((/** @type {any} */ s) => s.outbox === 0), null, { timeout: 30_000 });
  await page.waitForFunction(() => true);
  for (let i = 0; i < 60 && !/Pay the water bill/.test(feed()); i += 1) await page.waitForTimeout(500);
  assert.match(feed(), /SUMMARY:Pay the water bill/, 'kept up to date after a sync');

  // Off: the file goes, and its link with it.
  await page.locator('dialog[open] li', { hasText: 'Dated tasks' }).locator('button', { hasText: 'Turn off' }).click();
  await page.waitForSelector('dialog[open] li:has-text("Dated tasks") button:has-text("Turn on")');
  for (let i = 0; i < 20 && clouds.dropbox.file('Personal/calendar/seymour-tasks.ics'); i += 1) await page.waitForTimeout(250);
  assert.equal(clouds.dropbox.file('Personal/calendar/seymour-tasks.ics'), undefined);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Changed on two devices, for real (checkpoint 14): a task renamed on the phone while it\'s offline and differently on the computer; both list it once synced, and Keep this one instead on the phone settles it on both', { skip, timeout: 180_000 }, async () => {
  const clouds = fakeClouds(served.origin);
  const synced = (/** @type {any} */ page) => until(page, () => /** @type {any} */ (window).seymour.library.sync().then(() => /** @type {any} */ (window).seymour.library.query('sync.status')).then((/** @type {any} */ s) => !s.error && s.outbox === 0), null, { timeout: 30_000 });
  const connect = async (/** @type {any} */ page, /** @type {string} */ heading) => {
    await withDropbox(page, clouds);
    await page.locator('button', { hasText: 'Connect a cloud' }).click();
    await page.locator('dialog[open] .fr-option', { hasText: 'Dropbox' }).click();
    await page.waitForSelector(`dialog[open] h2:has-text("${heading}")`, { timeout: 30_000 });
  };
  const computer = await open('/settings/sync');
  await connect(computer.page, 'A new library');
  await computer.page.fill('dialog[open] label:has-text("This device’s name") input', 'The computer');
  await computer.page.locator('dialog[open] button', { hasText: 'Start syncing' }).click();
  await computer.page.waitForSelector('.fr-setrow__label:has-text("Dropbox · library “Personal”")');
  const task = store.addTask({ title: 'Weekly review', now: Date.now() });
  await computer.page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), task.changes);
  await synced(computer.page);
  const phone = await open('/settings/sync', { width: 390, height: 800 });
  await connect(phone.page, 'Join your library');
  await phone.page.locator('dialog[open] button', { hasText: 'Join it' }).click();
  await phone.page.waitForSelector('dialog[open] li.is-done:has-text("Ready to read")', { timeout: 60_000 });
  await phone.page.locator('dialog[open] button', { hasText: 'Done' }).click();
  await synced(computer.page); // it hears of the phone, and its name
  const path = `/tasks/${encodeURIComponent(task.key)}`;
  const rename = async (/** @type {any} */ page, /** @type {string} */ title) => {
    await page.fill('.fr-task-page__title', title);
    await page.keyboard.press('Enter');
    await until(page, ([k, t]) => /** @type {any} */ (window).seymour.library.query('tasks.item', { key: k }).then((/** @type {any} */ r) => r?.title === t), [task.key, title]);
  };
  await phone.page.goto(served.origin + path, { waitUntil: 'networkidle' });
  await phone.page.waitForSelector('.fr-task-page__title');
  // The phone goes offline (airplane mode) and renames it; the computer renames it too, and syncs.
  await phone.context.setOffline(true);
  await rename(phone.page, 'Weekly review and planning');
  await computer.page.goto(served.origin + path, { waitUntil: 'networkidle' });
  await rename(computer.page, 'Sunday review');
  await synced(computer.page);
  // Back online, both sync: the later change (the computer's) is kept, and both say so.
  await phone.context.setOffline(false);
  await synced(phone.page);
  await synced(computer.page);
  // Each finds the clash itself, or has it from the other in a later sync: both sync until
  // each holds it, so a slow round doesn't fail the test (and a failure names the device).
  const clashed = (/** @type {any} */ page) => until(page, () => /** @type {any} */ (window).seymour.library.sync()
    .then(() => /** @type {any} */ (window).seymour.library.query('conflicts.open', { now: Date.now() })).then((/** @type {any[]} */ r) => r.length > 0), null, { timeout: 45_000 });
  for (const device of [computer, phone]) {
    await clashed(device.page).catch((e) => { throw new Error(`${device === phone ? 'The phone' : 'The computer'} has no clash: ${e.message}`); });
    await synced(device === phone ? computer.page : phone.page);
  }
  for (const device of [computer, phone]) {
    await device.page.goto(served.origin + '/needs-attention', { waitUntil: 'networkidle' });
    await device.page.waitForSelector('.fr-clashrow');
    assert.equal(await device.page.locator('.fr-clashrow').count(), 1);
    assert.equal(await device.page.locator('.fr-clashrow .fr-rows__title').textContent(), 'Task “Sunday review” was renamed on two devices');
    assert.match(await device.page.locator('.fr-clashrow .fr-rows__meta').textContent() ?? '', /^Kept: “Sunday review” from .+\. Also: “Weekly review and planning” from .+\.$/);
    assert.match(await device.page.locator('.fr-clashrow .fr-rows__meta').textContent() ?? '', device === phone ? /from The computer\. Also: .+ from this device\./ : /from this device\. Also: .+ from /);
  }
  // Keep this one instead, on the phone: its name comes back everywhere, and the clash clears on both.
  await phone.page.locator('.fr-clashrow button', { hasText: 'Compare' }).click();
  await phone.page.locator('dialog.fr-clash[open] button', { hasText: 'Keep this one instead' }).click();
  await phone.page.waitForSelector('.fr-clashrow', { state: 'detached' });
  await synced(phone.page);
  await synced(computer.page);
  await until(computer.page, (k) => /** @type {any} */ (window).seymour.library.query('tasks.item', { key: k }).then((/** @type {any} */ r) => r?.title === 'Weekly review and planning'), task.key);
  await computer.page.goto(served.origin + '/needs-attention', { waitUntil: 'networkidle' });
  await computer.page.waitForSelector('.fr-head__sub, .fr-empty');
  assert.equal(await computer.page.locator('.fr-clashrow').count(), 0);
  assert.deepEqual(computer.errors, []);
  await computer.context.close();
  await phone.context.close();
});

test('The passphrase: set on one device with the short and mismatch checks, the other asked for it once and syncing on; changed with the current one, the other carrying on (R14)', { skip, timeout: 180_000 }, async () => {
  const clouds = fakeClouds(served.origin);
  const connectTo = async (/** @type {any} */ page, /** @type {string} */ heading) => {
    await page.locator('button', { hasText: 'Connect a cloud' }).click();
    await page.locator('dialog[open] .fr-option', { hasText: 'Dropbox' }).click();
    await page.waitForSelector(`dialog[open] h2:has-text("${heading}")`, { timeout: 30_000 });
  };
  const synced = (/** @type {any} */ page) => until(page, () => /** @type {any} */ (window).seymour.library.sync().then(() => /** @type {any} */ (window).seymour.library.query('sync.status')).then((/** @type {any} */ s) => !s.error && s.outbox === 0), null, { timeout: 30_000 });
  const tags = (/** @type {any} */ page) => page.evaluate(() => /** @type {any} */ (window).seymour.library.query('panel.tags').then((/** @type {any} */ r) => JSON.stringify(r)));
  const first = await open('/settings/sync', { bypassCSP: true });
  await withDropbox(first.page, clouds);
  await connectTo(first.page, 'A new library');
  await first.page.locator('dialog[open] button', { hasText: 'Start syncing' }).click();
  await first.page.waitForSelector('.fr-setrow__label:has-text("Off")');
  const seed = await seedChanges();
  await first.page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await synced(first.page);
  const second = await open('/settings/sync');
  await withDropbox(second.page, clouds);
  await connectTo(second.page, 'Join your library');
  await second.page.locator('dialog[open] button', { hasText: 'Join it' }).click();
  await second.page.waitForSelector('dialog[open] li.is-done:has-text("Ready to read")', { timeout: 60_000 });
  await second.page.locator('dialog[open] button', { hasText: 'Done' }).click();

  // Set on the first: too short, then two that differ, then one that's kept.
  await first.page.locator('button', { hasText: 'Set a passphrase…' }).click();
  await first.page.waitForSelector('dialog[open] h2:has-text("Set a passphrase")');
  const fill = async (/** @type {any} */ page, /** @type {string} */ label, /** @type {string} */ v) => page.fill(`dialog[open] label:has-text("${label}") input`, v);
  await fill(first.page, 'New passphrase', 'short');
  await fill(first.page, 'The same again', 'short');
  await first.page.locator('dialog[open] button', { hasText: 'Set it' }).click();
  await first.page.waitForSelector('dialog[open] [role="alert"]:has-text("That’s short")');
  await fill(first.page, 'New passphrase', 'correct horse battery staple');
  await fill(first.page, 'The same again', 'correct horse battery stable');
  await first.page.locator('dialog[open] button', { hasText: 'Set it' }).click();
  await first.page.waitForSelector('dialog[open] [role="alert"]:has-text("don’t match")');
  await fill(first.page, 'The same again', 'correct horse battery staple');
  await first.page.locator('dialog[open] button', { hasText: 'Set it' }).click();
  await first.page.waitForSelector('text=Passphrase set; files are being encrypted now');
  await first.page.waitForSelector('#group-sync-pass ~ .fr-setrow .fr-setrow__label:has-text("On")');
  assert.equal(await first.page.locator('dialog[open]').count(), 0, 'the sheet closed');
  assert.ok(JSON.parse(new TextDecoder().decode(clouds.dropbox.file('Personal/library.json').bytes)).encryption, 'library.json holds the wrapped key');
  const later = store.addTag({ name: 'after the lock', now: NOW });
  await first.page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), later.changes);
  await synced(first.page);

  // The second is asked once: a wrong one, then the right one, and it syncs on.
  await second.page.evaluate(() => /** @type {any} */ (window).seymour.library.sync());
  await second.page.waitForSelector('.fr-setrow__label:has-text("Locked on another device")');
  assert.match(await second.page.locator('.fr-status__text').innerText(), /passphrase/i);
  await second.page.fill('label:has-text("The library’s passphrase") input', 'wrong horse');
  await second.page.locator('button', { hasText: 'Unlock' }).click();
  await second.page.waitForSelector('[role="alert"]:has-text("doesn’t open this library")');
  await second.page.fill('label:has-text("The library’s passphrase") input', 'correct horse battery staple');
  await second.page.locator('button', { hasText: 'Unlock' }).click();
  await second.page.waitForSelector('text=Unlocked; syncing again');
  await synced(second.page);
  assert.match(await tags(second.page), /after the lock/);
  const files = [...clouds.dropbox.files.values()].filter((f) => f.bytes && !/library\.json$/.test(f.display));
  const plain = files.filter((f) => !Buffer.from(f.bytes).subarray(0, 4096).toString('latin1').includes('aes-256-gcm')).map((f) => f.display);
  assert.ok(files.length > 0, 'files in Dropbox');
  assert.deepEqual(plain, [], 'every file in Dropbox is encrypted');

  // Changed on the first, with the current one; the second carries on without asking.
  await first.page.locator('button', { hasText: 'Change…' }).click();
  await first.page.waitForSelector('dialog[open] h2:has-text("Change the passphrase")');
  await fill(first.page, 'The current passphrase', 'not it at all');
  await fill(first.page, 'New passphrase', 'a whole new passphrase here');
  await fill(first.page, 'The same again', 'a whole new passphrase here');
  await first.page.locator('dialog[open] button', { hasText: 'Change it' }).click();
  await first.page.waitForSelector('dialog[open] [role="alert"]:has-text("isn’t the current passphrase")');
  await fill(first.page, 'The current passphrase', 'correct horse battery staple');
  await first.page.locator('dialog[open] button', { hasText: 'Change it' }).click();
  await first.page.waitForSelector('text=Passphrase changed');
  const again = store.addTag({ name: 'after the change', now: NOW });
  await first.page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), again.changes);
  await synced(first.page);
  await synced(second.page);
  assert.match(await tags(second.page), /after the change/);
  assert.equal(await second.page.locator('text=Locked on another device').count(), 0);

  // Removed on the first, with the current one; the second carries on, and says Off.
  await first.page.locator('#group-sync-pass ~ .fr-setrow button', { hasText: 'Remove…' }).click();
  await first.page.waitForSelector('dialog[open] h2:has-text("Remove the passphrase")');
  await fill(first.page, 'The current passphrase', 'a whole new passphrase here');
  await first.page.locator('dialog[open] button', { hasText: 'Remove it' }).click();
  await first.page.waitForSelector('text=Passphrase removed; files are being written again without it');
  await first.page.waitForSelector('#group-sync-pass ~ .fr-setrow .fr-setrow__label:has-text("Off")');
  await synced(first.page);
  await second.page.evaluate(async () => { for (let n = 0; n < 11; n += 1) await /** @type {any} */ (window).seymour.library.sync(); });
  await second.page.waitForSelector('#group-sync-pass ~ .fr-setrow .fr-setrow__label:has-text("Off")');
  assert.equal(await second.page.locator('text=Locked on another device').count(), 0);
  const plainNow = [...clouds.dropbox.files.values()].filter((f) => f.bytes && !/library\.json$/.test(f.display)).filter((f) => Buffer.from(f.bytes).subarray(0, 4096).toString('latin1').includes('aes-256-gcm')).map((f) => f.display);
  assert.deepEqual(plainNow, [], 'every file written again without encryption');
  assert.deepEqual(await axeFinds(first.page, 'the Passphrase card'), []);
  assert.deepEqual(first.errors, []);
  assert.deepEqual(second.errors, []);
  await first.context.close();
  await second.context.close();
});

test('Devices: the other device listed with Last seen; Copy to my other devices takes this one\'s theme there once; Remove, and the removed device says so and keeps its library (R14)', { skip, timeout: 180_000 }, async () => {
  const clouds = fakeClouds(served.origin);
  const connectTo = async (/** @type {any} */ page, /** @type {string} */ heading, /** @type {string} */ name) => {
    await page.locator('button', { hasText: 'Connect a cloud' }).click();
    await page.locator('dialog[open] .fr-option', { hasText: 'Dropbox' }).click();
    await page.waitForSelector(`dialog[open] h2:has-text("${heading}")`, { timeout: 30_000 });
    await page.fill('dialog[open] label:has-text("This device’s name") input', name);
  };
  // As when Seymour opens: every device's file read again.
  const scan = (/** @type {any} */ page) => page.evaluate(async () => { for (let n = 0; n < 11; n += 1) await /** @type {any} */ (window).seymour.library.sync(); });
  const first = await open('/settings/sync', { bypassCSP: true });
  await withDropbox(first.page, clouds);
  await connectTo(first.page, 'A new library', 'The computer');
  await first.page.locator('dialog[open] button', { hasText: 'Start syncing' }).click();
  await first.page.waitForSelector('#group-sync-devices');
  assert.match(await first.page.locator('.fr-sync-devices').innerText(), /The computer\s*This one[\s\S]*Now/);
  await first.page.waitForSelector('text=No other device syncs this library yet');
  const seed = await seedChanges();
  await first.page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await scan(first.page);

  const second = await open('/settings/sync', { width: 390, height: 800 });
  await withDropbox(second.page, clouds);
  await connectTo(second.page, 'Join your library', 'The phone');
  await second.page.locator('dialog[open] button', { hasText: 'Join it' }).click();
  await second.page.waitForSelector('dialog[open] li.is-done:has-text("Ready to read")', { timeout: 60_000 });
  await second.page.locator('dialog[open] button', { hasText: 'Done' }).click();
  await scan(second.page);
  await scan(first.page);
  await first.page.waitForSelector('.fr-sync-devices li:has-text("The phone"):has-text("Last seen")');

  // Copy to my other devices: the first's theme (the other one from the phone's) reaches the phone, once.
  const was = await second.page.evaluate(() => document.documentElement.dataset.theme);
  const [pick, then] = was === 'midnight' ? ['Light', 'daylight'] : ['Dark', 'midnight'];
  await first.page.goto(`${served.origin}/settings/appearance`);
  await first.page.selectOption('#setting-appearance-theme', pick.toLowerCase());
  await until(first.page, (v) => /** @type {any} */ (window).seymour.library.query('settings.all').then((/** @type {any} */ r) => JSON.stringify(r).includes(v)), pick.toLowerCase());
  await first.page.goto(`${served.origin}/settings/sync`);
  await until(first.page, async (v) => document.documentElement.dataset.theme === v, then);
  await first.page.locator('button', { hasText: 'Copy now' }).click();
  await first.page.waitForSelector('text=your other devices take them when they next sync');
  await first.page.evaluate(() => /** @type {any} */ (window).seymour.library.sync());
  assert.equal(await second.page.evaluate(() => document.documentElement.dataset.theme), was);
  await second.page.evaluate(() => /** @type {any} */ (window).seymour.library.sync());
  await second.page.waitForSelector('text=Settings and layouts copied from The computer');
  await until(second.page, async (v) => document.documentElement.dataset.theme === v, then);

  // Remove the phone from the computer: marked at once; the phone stops the next time it opens.
  await first.page.locator('button[aria-label="Remove The phone…"]').click();
  await first.page.waitForSelector('dialog[open] h2:has-text("Remove The phone?")');
  assert.match(await first.page.locator('dialog[open]').innerText(), /keeps its own copy of the library/);
  assert.deepEqual(await axeFinds(first.page, 'the Remove sheet'), []);
  await first.page.locator('dialog[open] button', { hasText: /^Remove$/ }).click();
  await first.page.waitForSelector('text=The phone removed; it keeps its own copy');
  await first.page.waitForSelector('.fr-sync-devices li:has-text("The phone"):has-text("removed on The computer")');
  assert.equal(await first.page.locator('button[aria-label="Remove The phone…"]').count(), 0);
  await first.page.evaluate(() => /** @type {any} */ (window).seymour.library.sync());
  await second.page.reload();
  await second.page.waitForSelector('button:has-text("Connect a cloud")', { timeout: 30_000 });
  await second.page.waitForSelector('text=The computer removed this device from syncing');
  assert.ok(await second.page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }), seed.keys.a1), 'kept');
  assert.deepEqual(await axeFinds(first.page, 'the Devices card'), []);
  assert.deepEqual(first.errors, []);
  assert.deepEqual(second.errors, []);
  await first.context.close();
  await second.context.close();
});


test('Disconnect\'s choices: clear what came from other devices keeps what was made here; clear everything, with the folder deleted, asks once more and starts afresh (R14)', { skip, timeout: 180_000 }, async () => {
  const clouds = fakeClouds(served.origin);
  const connectTo = async (/** @type {any} */ page, /** @type {string} */ heading) => {
    await page.locator('button', { hasText: 'Connect a cloud' }).click();
    await page.locator('dialog[open] .fr-option', { hasText: 'Dropbox' }).click();
    await page.waitForSelector(`dialog[open] h2:has-text("${heading}")`, { timeout: 30_000 });
  };
  const item = (/** @type {any} */ page, /** @type {string} */ k) => page.evaluate((key) => /** @type {any} */ (window).seymour.library.query('player.item', { key }), k);
  const first = await open('/settings/sync', { bypassCSP: true });
  await withDropbox(first.page, clouds);
  await connectTo(first.page, 'A new library');
  await first.page.locator('dialog[open] button', { hasText: 'Start syncing' }).click();
  await first.page.waitForSelector('#group-sync-devices');
  const seed = await seedChanges();
  await first.page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await until(first.page, () => /** @type {any} */ (window).seymour.library.query('sync.status').then((/** @type {any} */ s) => s.outbox === 0 && Number(s.syncedAt) > 0));
  const second = await open('/settings/sync');
  await withDropbox(second.page, clouds);
  await connectTo(second.page, 'Join your library');
  await second.page.locator('dialog[open] button', { hasText: 'Join it' }).click();
  await second.page.waitForSelector('dialog[open] li.is-done:has-text("Ready to read")', { timeout: 60_000 });
  await second.page.locator('dialog[open] button', { hasText: 'Done' }).click();
  assert.ok(await item(second.page, seed.keys.a1));

  // On the second: something made here and not synced (offline, so it waits), then Clear what came from other devices.
  await second.context.setOffline(true);
  const mine = store.addTag({ name: 'made on the second', now: NOW });
  await second.page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), mine.changes);
  await until(second.page, () => /** @type {any} */ (window).seymour.library.query('sync.status').then((/** @type {any} */ s) => s.outbox > 0));
  await second.page.locator('button', { hasText: 'Disconnect…' }).click();
  await second.page.waitForSelector('dialog[open] h2:has-text("Disconnect Dropbox")');
  await second.page.locator('dialog[open] .fr-option', { hasText: 'Clear what came from other devices' }).click();
  assert.equal(await second.page.locator('dialog[open] .fr-option[aria-pressed="true"]').innerText().then((x) => /Clear what came/.test(x)), true);
  await second.page.locator('dialog[open] .fr-toolbar button', { hasText: 'Disconnect' }).click();
  await second.page.waitForSelector('text=what came from other devices is cleared here');
  await until(second.page, (k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }).then((/** @type {any} */ r) => !r), seed.keys.a1);
  assert.match(await second.page.evaluate(() => /** @type {any} */ (window).seymour.library.query('panel.tags').then((/** @type {any} */ r) => JSON.stringify(r))), /made on the second/);

  // On the first: Clear everything and delete the folder; asked once more, then it starts afresh.
  await first.page.locator('button', { hasText: 'Disconnect…' }).click();
  await first.page.locator('dialog[open] .fr-option', { hasText: 'Clear everything on this device' }).click();
  await first.page.locator('dialog[open] label', { hasText: 'Also delete Seymour’s folder in Dropbox' }).locator('input').check();
  assert.deepEqual(await axeFinds(first.page, 'the Disconnect sheet'), []);
  await first.page.locator('dialog[open] .fr-toolbar button', { hasText: 'Disconnect' }).click();
  await first.page.waitForSelector('dialog[open] [role="alert"]:has-text("Everything Seymour keeps on this device goes")');
  assert.ok(await item(first.page, seed.keys.a1), 'nothing gone yet');
  await first.page.locator('dialog[open] .fr-toolbar button', { hasText: 'Clear everything' }).click();
  // Seymour starts again at the bare address (a navigation the test can't hold on to: it's replaced).
  for (let t = 0; t < 300 && !/\/(home)?$/.test(new URL(first.page.url()).pathname); t += 1) await new Promise((r) => setTimeout(r, 100));
  assert.equal(clouds.dropbox.file('Personal/library.json'), undefined, 'the library is gone from Dropbox');
  await new Promise((r) => setTimeout(r, 1000));
  await first.page.goto(`${served.origin}/settings/sync`);
  await first.page.waitForSelector('button:has-text("Connect a cloud")', { timeout: 30_000 });
  await until(first.page, (k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }).then((/** @type {any} */ r) => !r), seed.keys.a1);
  // Firefox also logs the stand-in Dropbox's refused sign-out (the tests' routes don't answer its preflight).
  assert.deepEqual(second.errors.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e) && !(ENGINE === 'firefox' && /token\/revoke/.test(e))), [], 'only what being offline makes');
  await first.context.close();
  await second.context.close();
});

test('Backup: Back up now shows what the file holds and downloads it; Last backup; Restore shows a file\'s contents first, refuses one that isn\'t a backup, and puts the library back (R14)', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/settings/io', { bypassCSP: true });
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.waitForSelector('text=Last backup: never.');
  await page.locator('button', { hasText: 'Back up now' }).click();
  await page.waitForSelector('dialog[open] .fr-sync-there:has-text("Seymour backup")');
  assert.match(await page.locator('dialog[open] .fr-sync-there').innerText(), /\.seymour[\s\S]*3 sources · 4 items · 0 favorites · 0 tasks · 0 journal entries/);
  assert.match(await page.locator('dialog[open]').innerText(), /isn’t encrypted/);
  assert.deepEqual(await axeFinds(page, 'Back up now'), []);
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('dialog[open] button', { hasText: 'Download' }).click()]);
  assert.match(file.suggestedFilename(), /^Seymour backup \d{4}-\d\d-\d\d\.seymour$/);
  const saved = join(tmpdir(), `seymour-backup-${Date.now()}.seymour`);
  await file.saveAs(saved);
  await page.waitForSelector('text=Backup saved to your downloads');
  await page.waitForSelector('text=/Last backup: (now|this minute|\\d+ min)/');

  // Something changed since; a file that isn't a backup is refused; the backup puts it back.
  await page.evaluate((k) => /** @type {any} */ (window).seymour.library.change([{ o: 'del', t: 'Posts', k }]), seed.keys.a1);
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }).then((/** @type {any} */ r) => !r), seed.keys.a1);
  await page.locator('button', { hasText: 'Restore…' }).click();
  const junk = join(tmpdir(), `not-a-backup-${Date.now()}.seymour`);
  writeFileSync(junk, 'just some words');
  await page.locator('dialog[open] input[type="file"]').setInputFiles(junk);
  await page.waitForSelector('dialog[open] [role="alert"]:has-text("isn’t a Seymour backup")');
  await page.locator('dialog[open] input[type="file"]').setInputFiles(saved);
  await page.waitForSelector('dialog[open] h2:has-text("Restore this backup?")');
  assert.match(await page.locator('dialog[open] .fr-sync-there').innerText(), /Made [A-Z][a-z]+ \d+[\s\S]*3 sources · 4 items/);
  assert.deepEqual(await axeFinds(page, 'Restore'), []);
  await page.locator('dialog[open] button', { hasText: 'Replace this library' }).click();
  await page.waitForSelector('text=Library restored from the backup');
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }).then((/** @type {any} */ r) => Boolean(r)), seed.keys.a1);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Backup with a passphrase (December 16): Back up now, protected, downloads an encrypted file; Restore asks for its passphrase, refuses a wrong one, and puts the library back', { skip, timeout: 150_000 }, async () => {
  const { page, context, errors } = await open('/settings/io', { bypassCSP: true });
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.locator('button', { hasText: 'Back up now' }).click();
  await page.waitForSelector('dialog[open] .fr-sync-there:has-text("Seymour backup")');
  const sheet = page.locator('dialog[open]');
  await sheet.getByLabel('Protect it with a passphrase').check();
  await sheet.getByText(/only it opens the file/).waitFor();
  assert.deepEqual(await axeFinds(page, 'Back up now, protected'), []);
  await sheet.getByLabel('Passphrase', { exact: true }).fill('short');
  await sheet.getByLabel('The same again').fill('short');
  await sheet.getByRole('button', { name: 'Download' }).click();
  await sheet.locator('[role="alert"]', { hasText: 'At least 10 characters, please.' }).waitFor();
  await sheet.getByLabel('Passphrase', { exact: true }).fill('lantern harbor 42');
  await sheet.getByLabel('The same again').fill('lantern harbor 42');
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), sheet.getByRole('button', { name: 'Download' }).click()]);
  const saved = join(tmpdir(), `seymour-locked-${Date.now()}.seymour`);
  await file.saveAs(saved);
  await page.waitForSelector('text=Encrypted backup saved to your downloads');
  const head = readFileSync(saved).subarray(0, 700).toString('utf8');
  assert.ok(head.includes('aes-256-gcm-stream') && head.includes('argon2id') && !head.includes('lantern'), 'encrypted, and the passphrase isn’t in it');

  await page.evaluate((k) => /** @type {any} */ (window).seymour.library.change([{ o: 'del', t: 'Posts', k }]), seed.keys.a1);
  await page.locator('button', { hasText: 'Restore…' }).click();
  await page.locator('dialog[open] input[type="file"]').setInputFiles(saved);
  await page.waitForSelector('dialog[open] h2:has-text("Restore this backup?")');
  const replace = page.locator('dialog[open] button', { hasText: 'Replace this library' });
  assert.equal(await replace.isDisabled(), true, 'no passphrase yet');
  await page.locator('dialog[open]').getByLabel('This backup’s passphrase').fill('lantern harbor 41');
  await replace.click();
  await page.locator('dialog[open] [role="alert"]', { hasText: 'That passphrase doesn’t open this backup' }).waitFor({ timeout: 60_000 });
  assert.deepEqual(await axeFinds(page, 'Restore, protected'), []);
  await page.locator('dialog[open]').getByLabel('This backup’s passphrase').fill('lantern harbor 42');
  await replace.click();
  await page.waitForSelector('text=Library restored from the backup', { timeout: 60_000 });
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }).then((/** @type {any} */ r) => Boolean(r)), seed.keys.a1);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Restore on a device that syncs replaces the library on every device: the other device starts again from it and says so (R14)', { skip, timeout: 180_000 }, async () => {
  const clouds = fakeClouds(served.origin);
  const connectTo = async (/** @type {any} */ page, /** @type {string} */ heading) => {
    await page.locator('button', { hasText: 'Connect a cloud' }).click();
    await page.locator('dialog[open] .fr-option', { hasText: 'Dropbox' }).click();
    await page.waitForSelector(`dialog[open] h2:has-text("${heading}")`, { timeout: 30_000 });
  };
  const has = (/** @type {any} */ page, /** @type {string} */ k) => page.evaluate((key) => /** @type {any} */ (window).seymour.library.query('player.item', { key }).then((/** @type {any} */ r) => Boolean(r)), k);
  const first = await open('/settings/sync', { bypassCSP: true });
  await withDropbox(first.page, clouds);
  await connectTo(first.page, 'A new library');
  await first.page.locator('dialog[open] button', { hasText: 'Start syncing' }).click();
  await first.page.waitForSelector('#group-sync-devices');
  const seed = await seedChanges();
  await first.page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await until(first.page, () => /** @type {any} */ (window).seymour.library.query('sync.status').then((/** @type {any} */ s) => s.outbox === 0 && Number(s.syncedAt) > 0));
  const second = await open('/settings/sync');
  await withDropbox(second.page, clouds);
  await connectTo(second.page, 'Join your library');
  await second.page.locator('dialog[open] button', { hasText: 'Join it' }).click();
  await second.page.waitForSelector('dialog[open] li.is-done:has-text("Ready to read")', { timeout: 60_000 });
  await second.page.locator('dialog[open] button', { hasText: 'Done' }).click();

  // A backup on the first; then an item deleted on the second, which reaches the first.
  await first.page.goto(`${served.origin}/settings/io`);
  await first.page.locator('button', { hasText: 'Back up now' }).click();
  const [file] = await Promise.all([first.page.waitForEvent('download'), first.page.locator('dialog[open] button', { hasText: 'Download' }).click()]);
  const saved = join(tmpdir(), `seymour-everywhere-${Date.now()}.seymour`);
  await file.saveAs(saved);
  await second.page.evaluate((k) => /** @type {any} */ (window).seymour.library.change([{ o: 'del', t: 'Posts', k }]), seed.keys.a1);
  await until(second.page, () => /** @type {any} */ (window).seymour.library.sync().then(() => /** @type {any} */ (window).seymour.library.query('sync.status')).then((/** @type {any} */ s) => s.outbox === 0));
  await until(first.page, (k) => /** @type {any} */ (window).seymour.library.sync().then(() => /** @type {any} */ (window).seymour.library.query('player.item', { key: k })).then((/** @type {any} */ r) => !r), seed.keys.a1, { timeout: 30_000 });

  // Restore on the first: every device.
  await first.page.locator('.fr-setrow', { hasText: 'The whole library as one file' }).locator('button', { hasText: 'Restore…' }).click();
  await first.page.locator('dialog[open] input[type="file"]').setInputFiles(saved);
  await first.page.waitForSelector('dialog[open] h2:has-text("Restore this backup?")');
  assert.match(await first.page.locator('dialog[open]').innerText(), /every device using “Personal” gets the restored library too/);
  await first.page.locator('dialog[open] button', { hasText: 'Replace on every device' }).click();
  await first.page.waitForSelector('text=your other devices start again from it');
  assert.ok(await has(first.page, seed.keys.a1), 'back on the first');
  await until(first.page, () => /** @type {any} */ (window).seymour.library.sync().then(() => true));
  await until(second.page, (k) => /** @type {any} */ (window).seymour.library.sync().then(() => /** @type {any} */ (window).seymour.library.query('player.item', { key: k })).then((/** @type {any} */ r) => Boolean(r)), seed.keys.a1, { timeout: 60_000 });
  assert.equal(JSON.parse(new TextDecoder().decode(clouds.dropbox.file('Personal/library.json').bytes)).epoch, 1);
  assert.deepEqual(first.errors, []);
  assert.deepEqual(second.errors, []);
  await first.context.close();
  await second.context.close();
});

test('When sync goes wrong: an expired sign-in in Needs attention with Reconnect, which mends it; Remove Seymour\'s folder from my cloud; a library only here reminded of a backup after 30 days (R14)', { skip, timeout: 180_000 }, async () => {
  const clouds = fakeClouds(served.origin);
  const { page, context, errors } = await open('/settings/sync', { bypassCSP: true });
  await withDropbox(page, clouds);
  await page.locator('button', { hasText: 'Connect a cloud' }).click();
  await page.locator('dialog[open] .fr-option', { hasText: 'Dropbox' }).click();
  await page.waitForSelector('dialog[open] h2:has-text("A new library")', { timeout: 30_000 });
  await page.locator('dialog[open] button', { hasText: 'Start syncing' }).click();
  await page.waitForSelector('#group-sync-devices');
  // This test is about sign-ins: automatic backups (their own test) stay out of its way.
  await page.evaluate(() => /** @type {any} */ (window).seymour.setPref('backup.auto', false));
  // A month of following things, never backed up: no reminder while the cloud has a copy.
  const old = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Old Friend', address: 'https://old.example/feed', format: 'RSS', now: NOW - 40 * DAY });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), old.changes);
  await until(page, () => /** @type {any} */ (window).seymour.library.sync().then((/** @type {any} */ r) => !r?.error));

  // Dropbox ends Seymour's access: Needs attention says so, and Reconnect mends it.
  clouds.server.revokeAll('dropbox');
  await page.evaluate(() => /** @type {any} */ (window).seymour.library.sync());
  // Sync's settings say so, and what Dropbox itself said, under it.
  await page.waitForSelector('.fr-sync-error');
  await page.locator('.fr-sync-said summary', { hasText: 'What Dropbox said' }).click();
  assert.ok((await page.locator('.fr-sync-said code').innerText()).trim().length > 0);
  await page.goto(`${served.origin}/needs-attention`);
  await page.waitForSelector('.fr-rows__title:has-text("Seymour’s access to Dropbox has expired")');
  assert.match(await page.locator('.fr-status').innerText(), /1/);
  assert.equal(await page.locator('text=No backup').count(), 0, 'no backup reminder: the cloud has a copy');
  assert.deepEqual(await axeFinds(page, 'Needs attention with sync'), []);
  await page.locator('.fr-rows__row', { hasText: 'has expired' }).locator('button', { hasText: 'Reconnect' }).click();
  await page.waitForURL((u) => u.pathname === '/settings/sync', { timeout: 30_000 });
  await until(page, () => /** @type {any} */ (window).seymour.library.sync().then((/** @type {any} */ r) => !r?.error), null, { timeout: 30_000 });
  await page.goto(`${served.origin}/needs-attention`);
  await page.waitForSelector('text=All quiet');

  // Privacy → Remove Seymour's folder from my cloud: asked once, then disconnected, the files gone.
  await page.goto(`${served.origin}/settings/privacy`);
  await page.locator('#group-clear ~ .fr-setrow, .fr-setrow', { hasText: 'Remove Seymour’s folder from my cloud' }).locator('button', { hasText: 'Remove…' }).click();
  await page.waitForSelector('[role="alert"]:has-text("The library’s files in Dropbox are deleted")');
  await page.locator('button', { hasText: 'Yes, remove it' }).click();
  await page.waitForSelector('text=Seymour’s folder deleted from Dropbox');
  assert.equal(clouds.dropbox.file('Personal/library.json'), undefined);

  // Now only this device has the library: after 30 days without a backup, a reminder; snoozed for a week.
  await page.goto(`${served.origin}/needs-attention`);
  await page.waitForSelector('.fr-rows__title:has-text("No backup yet")');
  assert.equal(await page.locator('.fr-rows__row', { hasText: 'No backup yet' }).locator('a', { hasText: 'Back up now' }).getAttribute('href'), '/settings/io');
  await page.locator('.fr-rows__row', { hasText: 'No backup yet' }).locator('button', { hasText: 'Snooze a week' }).click();
  await page.waitForSelector('text=All quiet');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Privacy → Clear all data on this device asks first, then again, then Seymour starts afresh (R14)', { skip, timeout: 90_000 }, async () => {
  const { page, context } = await open('/settings/privacy');
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.locator('button', { hasText: 'Clear all…' }).click();
  await page.waitForSelector('[role="alert"]:has-text("Everything goes from this device")');
  await page.locator('button', { hasText: 'Yes, clear it' }).click();
  await page.waitForSelector('[role="alert"]:has-text("Last chance")');
  await page.locator('button', { hasText: 'Cancel' }).click();
  assert.ok(await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }), seed.keys.a1), 'Cancel keeps everything');
  await page.locator('button', { hasText: 'Clear all…' }).click();
  await page.locator('button', { hasText: 'Yes, clear it' }).click();
  await page.locator('button', { hasText: 'Clear everything' }).click();
  for (let n = 0; n < 300 && !/\/(home)?$/.test(new URL(page.url()).pathname); n += 1) await new Promise((r) => setTimeout(r, 100));
  await new Promise((r) => setTimeout(r, 1000));
  await page.goto(`${served.origin}/settings/privacy`);
  await page.waitForSelector('button:has-text("Clear all…")', { timeout: 30_000 });
  await until(page, (k) => /** @type {any} */ (window).seymour.library.query('player.item', { key: k }).then((/** @type {any} */ r) => !r), seed.keys.a1);
  await context.close();
});


test('Bring things in: a dropped file is worked out and shown first (Todoist, Pocket); a plain table asks what it holds; a file nobody reads says so; a backup goes to Restore; Undo from Recent imports (R15)', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/settings/io', { bypassCSP: true });
  const seed = await seedChanges();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), seed.changes);
  await page.waitForSelector('text=Nothing brought in yet.');
  const drop = (/** @type {string} */ name, /** @type {string} */ text, type = 'text/csv') => page.setInputFiles('.fr-drop input', { name, mimeType: type, buffer: Buffer.from(text) });
  // A Todoist project: open tasks, a done one to leave out.
  const todoist = 'TYPE,CONTENT,DESCRIPTION,PRIORITY,INDENT,AUTHOR,RESPONSIBLE,DATE,DATE_LANG,TIMEZONE\ntask,Renew the passport,,4,1,,,Dec 2 2026,en,\ntask,Plant the garlic,,1,1,,,every monday,en,\n';
  await drop('Garden.csv', todoist);
  await page.waitForSelector('dialog[open] h2:has-text("Bring in from Todoist")');
  const sheet = await page.locator('dialog[open]').innerText();
  assert.match(sheet, /Garden\.csv[\s\S]*Found: a Todoist project[\s\S]*1 · Projects[\s\S]*2 · Tasks/);
  assert.match(sheet, /Renew the passport/);
  assert.deepEqual(await axeFinds(page, 'the import preview'), []);
  await page.locator('dialog[open] button', { hasText: 'Bring it in' }).click();
  await page.waitForSelector('dialog[open] :text("Brought in 2 tasks.")');
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();
  await page.waitForSelector('.fr-setrow:has-text("Todoist"):has-text("2 tasks")');

  // Pocket: links to keep as favorites.
  const pocket = `title,url,time_added,tags,status\nSeeing the Ring Nebula,https://deepsky.example/ring,1700000000,space,unread\nA new one,https://new.example/a,1700000100,,unread\n`;
  await drop('pocket.csv', pocket);
  await page.waitForSelector('dialog[open] h2:has-text("Bring in from Pocket")');
  assert.match(await page.locator('dialog[open]').innerText(), /Favorites/);
  await page.locator('dialog[open] button', { hasText: 'Bring it in' }).click();
  await page.waitForSelector('dialog[open] :text("Brought in")');
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();

  // A plain table Seymour can read two ways: it asks.
  await drop('export (3).csv', 'Title,URL\nRead the manual,https://manual.example/\nCall the bank,https://bank.example/\n');
  await page.waitForSelector('dialog[open] h2:has-text("What is this file?")');
  await page.locator('dialog[open] .fr-option', { hasText: 'Tasks' }).click();
  await page.waitForSelector('dialog[open] :text("2 · Tasks")');
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();

  // A file nobody can read says so; a backup goes on to Restore.
  await drop('notes.txt', 'just some words', 'text/plain');
  await page.waitForSelector('dialog[open] [role="alert"]:has-text("couldn’t tell what notes.txt holds")');
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();
  await page.setInputFiles('.fr-drop input', { name: 'Seymour backup 2026-11-19.seymour', mimeType: 'application/octet-stream', buffer: Buffer.from('SEY1 not really') });
  await page.waitForSelector('dialog[open] :text("This is a Seymour backup")');
  await page.locator('dialog[open] button', { hasText: 'Restore this backup…' }).click();
  await page.waitForSelector('dialog[open] h2:has-text("Restore a backup")');
  await page.waitForSelector('dialog[open] [role="alert"]:has-text("isn’t a Seymour backup")');
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();

  // Undo the Todoist import: its project and tasks go to the Trash.
  await page.locator('.fr-setrow', { hasText: 'Todoist' }).locator('button', { hasText: 'Undo this import' }).click();
  await page.waitForSelector('text=/Undone: 3 things the Todoist import brought are in the Trash/');
  await page.waitForSelector('.fr-setrow:has-text("Todoist"):has-text("undone")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Tasks from other apps: a Trello board, its lists as sections and its archived card left out; the same board again, all of it here already; Google Takeout\'s zip through Tasks\' own Import (R15)', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/settings/io', { bypassCSP: true });
  await page.waitForSelector('text=Nothing brought in yet.');
  const drop = (/** @type {string} */ name, /** @type {string} */ text) => page.setInputFiles('.fr-drop input', { name, mimeType: 'application/json', buffer: Buffer.from(text) });
  const tasks = () => page.evaluate(() => /** @type {any} */ (window).seymour.library.query('tasks.export', { done: true }));
  const board = JSON.stringify({ name: 'Kitchen remodel', labels: [{ id: 'g1', name: 'Plumbing' }],
    lists: [{ id: 'l1', name: 'To do', pos: 1 }, { id: 'l2', name: 'Doing', pos: 2 }, { id: 'l3', name: 'Done', pos: 3 }],
    cards: [{ id: 'c1', name: 'Pick a sink', desc: 'Undermount', idList: 'l1', pos: 2, idLabels: ['g1'], due: '2026-11-25T17:00:00.000Z' },
      { id: 'c2', name: 'Measure cabinets', idList: 'l1', pos: 1, idLabels: [] },
      { id: 'c3', name: 'Order tile', idList: 'l3', pos: 1, idLabels: [], dateLastActivity: '2026-11-05T12:00:00.000Z' },
      { id: 'c4', name: 'Paint', idList: 'l2', pos: 1, idLabels: [], closed: true }],
    checklists: [{ id: 'k1', idCard: 'c1', pos: 1, checkItems: [{ name: 'Width', state: 'incomplete', pos: 1 }, { name: 'Faucet holes', state: 'complete', pos: 2 }] }],
    actions: [{ type: 'commentCard', date: '2026-11-09T10:00:00.000Z', data: { card: { id: 'c1' }, text: 'Lee likes the steel one' } }] });
  await drop('kitchen.json', board);
  await page.waitForSelector('dialog[open] h2:has-text("Bring in from Trello")');
  const sheet = await page.locator('dialog[open]').innerText();
  assert.match(sheet, /Found: a Trello board[\s\S]*1 · Projects[\s\S]*3 · Tasks[\s\S]*2 · Completed[\s\S]*1 · Archived[\s\S]*Leave out[\s\S]*1 · Tags/);
  assert.match(sheet, /Sections as the app had them[\s\S]*Checklist items as subtasks[\s\S]*Comments in each task’s notes/);
  assert.deepEqual(await axeFinds(page, 'the Trello preview'), []);
  await page.locator('dialog[open] button', { hasText: 'Bring it in' }).click();
  await page.waitForSelector('dialog[open] :text("Brought in 5 tasks.")');
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();
  const rows = /** @type {any[]} */ (await tasks());
  const by = (/** @type {string} */ title) => rows.find((r) => r.title === title);
  assert.equal(by('Paint'), undefined, 'the archived card stayed out');
  assert.deepEqual([by('Pick a sink').project, by('Pick a sink').section, by('Order tile').section, by('Order tile').status], ['Kitchen remodel', 'To do', 'Done', 'Done']);
  assert.equal(by('Order tile').completedAt, Date.parse('2026-11-05T12:00:00.000Z'), 'done on the day it was');
  assert.equal(by('Width').parentKey, by('Pick a sink').key);
  assert.equal(by('Faucet holes').status, 'Done');
  assert.match(by('Pick a sink').notes, /Undermount\n\n2026-11-09: Lee likes the steel one/);
  const kitchen = (/** @type {any[]} */ (await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('projects.list', { today: 0, archived: true })))).find((p) => p.name === 'Kitchen remodel');
  const project = await page.evaluate((k) => /** @type {any} */ (window).seymour.library.query('projects.item', { key: k }), kitchen.key);
  assert.deepEqual(JSON.parse(project.sections), ['To do', 'Done']);

  // The same board again: all of it here already, so only the archived card could come.
  await drop('kitchen.json', board);
  await page.waitForSelector('dialog[open] h2:has-text("Bring in from Trello")');
  assert.match(await page.locator('dialog[open]').innerText(), /0 · Tasks[\s\S]*1 · Archived[\s\S]*5 are here already and are skipped/);
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();

  // Google Takeout's zip, from Tasks' own Import: a list as a project, a subtask, a completed one.
  const takeout = JSON.stringify({ kind: 'tasks#taskLists', items: [{ kind: 'tasks#tasks', id: 'L1', title: 'Errands', items: [
    { id: 'a', title: 'Framing shop', status: 'needsAction', position: '1', due: '2026-11-20T00:00:00.000Z' },
    { id: 'b', title: 'Pick up the frames', status: 'needsAction', position: '2', parent: 'a' },
    { id: 'c', title: 'Return the drill', status: 'completed', position: '3', completed: '2026-11-02T15:04:05.000Z' }] }] });
  await page.evaluate(() => { history.pushState(null, '', '/tasks'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('.fr-menu summary', { hasText: 'More' }).click();
  await page.setInputFiles('.fr-menu input[type="file"]', { name: 'takeout-20261119T120000Z-001.zip', mimeType: 'application/zip',
    buffer: Buffer.from(zipOf({ 'Takeout/archive_browser.html': '<html></html>', 'Takeout/Tasks/Tasks.json': takeout })) });
  await page.waitForSelector('dialog[open] h2:has-text("Bring in from Google Tasks")');
  assert.match(await page.locator('dialog[open]').innerText(), /Google Tasks, from Google Takeout[\s\S]*1 · Projects[\s\S]*2 · Tasks[\s\S]*1 · Completed/);
  await page.locator('dialog[open] button', { hasText: 'Bring it in' }).click();
  await page.waitForSelector('dialog[open] :text("Brought in 3 tasks.")');
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();
  const after = /** @type {any[]} */ (await tasks());
  assert.equal(after.find((r) => r.title === 'Pick up the frames')?.parentKey, after.find((r) => r.title === 'Framing shop')?.key);
  assert.equal(after.find((r) => r.title === 'Return the drill')?.completedAt, Date.parse('2026-11-02T15:04:05.000Z'));
  assert.deepEqual(errors, []);
  await context.close();
});

test('Journals from other apps: Day One\'s zip with its photos named for later, the same zip again all here already; Daylio\'s CSV with its mood-only days left out; an Obsidian vault\'s daily notes from the Journal\'s own Import (R15)', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/settings/io', { bypassCSP: true });
  await page.waitForSelector('text=Nothing brought in yet.');
  const entries = () => page.evaluate(() => /** @type {any} */ (window).seymour.library.query('journal.export', {}).then((/** @type {any[]} */ r) => r.map((e) => ({ date: e.date, title: e.title, body: e.body, tags: JSON.parse(e.tags) }))));
  const dayOne = Buffer.from(zipOf({ 'Journal.json': JSON.stringify({ metadata: { version: '1.0' }, entries: [
    { uuid: 'A1', creationDate: '2026-11-20T03:30:00Z', timeZone: 'America/New_York', tags: ['family'], starred: true, text: '# Story time\n\nThe kids loved it\\. ![](dayone-moment://AB12)', photos: [{ md5: 'ab12', type: 'jpeg' }] },
    { uuid: 'A2', creationDate: '2026-11-14T15:00:00Z', timeZone: 'America/New_York', text: 'Cold, worth it.' }] }), 'photos/ab12.jpeg': 'not really a photo' }));
  await page.setInputFiles('.fr-drop input', { name: '11-20-2026_3-30-AM-export.zip', mimeType: 'application/zip', buffer: dayOne });
  await page.waitForSelector('dialog[open] h2:has-text("Bring in from Day One")');
  const sheet = await page.locator('dialog[open]').innerText();
  assert.match(sheet, /Found: Day One’s JSON export[\s\S]*2 · Journal[\s\S]*2 · Tags[\s\S]*1 photo stays behind for now/);
  assert.deepEqual(await axeFinds(page, 'the journal preview'), []);
  await page.locator('dialog[open] button', { hasText: 'Bring it in' }).click();
  await page.waitForSelector('dialog[open] :text("Brought in 2 entries.")');
  await page.locator('dialog[open] button', { hasText: 'Open Journal' }).waitFor();
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();
  const one = (await entries()).find((e) => e.title === 'Story time');
  assert.deepEqual([one?.date, one?.body, one?.tags.sort()], ['2026-11-19', 'The kids loved it.', ['Starred', 'family']]);
  await page.setInputFiles('.fr-drop input', { name: 'again.zip', mimeType: 'application/zip', buffer: dayOne });
  await page.waitForSelector('dialog[open] :text("2 are here already and are skipped")');
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();

  // Daylio: the day with words comes in; the mood-only day is left out this time.
  await page.setInputFiles('.fr-drop input', { name: 'daylio_export_2026_11_19.csv', mimeType: 'text/csv', buffer: Buffer.from('full_date,date,weekday,time,mood,activities,note_title,note\n'
    + '2026-11-18,November 18,Wednesday,9:26 PM,good,friends | good meal,Dinner out,Tacos with Sam\n2026-11-17,November 17,Tuesday,8:00 AM,meh,work,,\n') });
  await page.waitForSelector('dialog[open] h2:has-text("Bring in from Daylio")');
  assert.match(await page.locator('dialog[open]').innerText(), /1 · Journal[\s\S]*1 · Mood check-ins[\s\S]*Bring[\s\S]*Each mood opens its entry/);
  await page.locator('dialog[open] li', { hasText: 'Mood check-ins' }).locator('button').click();
  await page.locator('dialog[open] button', { hasText: 'Bring it in' }).click();
  await page.waitForSelector('dialog[open] :text("Brought in 1 entry.")');
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();
  const dinner = (await entries()).find((e) => e.title === 'Dinner out');
  assert.deepEqual([dinner?.date, dinner?.body, dinner?.tags.sort()], ['2026-11-18', 'Mood: good\n\nTacos with Sam', ['friends', 'good meal']]);
  assert.equal((await entries()).some((e) => e.body === 'Mood: meh'), false);

  // An Obsidian vault from the Journal's own Import: daily notes in, other notes left out unless brought.
  await page.evaluate(() => { history.pushState(null, '', '/journal'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.locator('summary', { hasText: 'Export and import' }).click();
  await page.setInputFiles('details[open] input[type="file"]', { name: 'Vault.zip', mimeType: 'application/zip', buffer: Buffer.from(zipOf({
    'Vault/Daily/2026-11-16.md': '---\ntags: [garden]\n---\nPlanted garlic.', 'Vault/Ideas/Bread.md': '# Bread\nMore water.', 'Vault/.obsidian/app.json': '{}' })) });
  await page.waitForSelector('dialog[open] h2:has-text("Bring in from Markdown notes")');
  assert.match(await page.locator('dialog[open]').innerText(), /1 · Journal[\s\S]*1 · Other notes[\s\S]*Leave out/);
  await page.locator('dialog[open] button', { hasText: 'Bring it in' }).click();
  await page.waitForSelector('dialog[open] :text("Brought in 1 entry.")');
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();
  const after = await entries();
  assert.ok(after.some((e) => e.date === '2026-11-16' && e.body === 'Planted garlic.' && e.tags.includes('garden')));
  assert.equal(after.some((e) => /More water/.test(e.body)), false, 'the note that isn’t a daily note stayed out');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Switching from another app: the guides by kind, one app\'s steps and what doesn\'t come yet, and its file to the preview; Take it all out: one zip with a README, every part, and nothing that needs Seymour (R15)', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/settings/io', { bypassCSP: true });
  const seed = await seedChanges();
  const NOW = Date.now();
  const project = store.addProject({ name: 'Garden', now: NOW });
  const task = store.addTask({ title: 'Plant the garlic', projectKey: project.key, now: NOW });
  const entry = store.addJournalEntry({ date: '2026-11-19', title: 'Story time', body: 'The kids loved it.', now: NOW });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), [...seed.changes, ...project.changes, ...task.changes, ...entry.changes,
    ...store.markRead(seed.keys.a1, NOW), ...store.favorite(seed.keys.a2, NOW), ...store.going(seed.keys.e1, 'Going')]);
  await page.waitForSelector('text=Nothing brought in yet.');

  // Switching from…: the list, Any.do's guide with what it can't export, then Trello's file to the preview.
  await page.locator('button', { hasText: 'Switching from another app…' }).click();
  await page.waitForSelector('dialog[open] h2:has-text("Switching from another app")');
  assert.match(await page.locator('dialog[open]').innerText(), /Feed readers[\s\S]*Podcasts[\s\S]*Tasks and projects[\s\S]*Journals[\s\S]*Read later and bookmarks[\s\S]*Movies and shows/);
  assert.deepEqual(await axeFinds(page, 'the Switching from list'), []);
  await page.locator('dialog[open] .fr-sw-apps button', { hasText: 'Any.do' }).click();
  await page.waitForSelector('dialog[open] h2:has-text("Switching from Any.do")');
  assert.match(await page.locator('dialog[open]').innerText(), /Archived Tasks[\s\S]*What comes along[\s\S]*archived \(completed\) tasks[\s\S]*What doesn’t, yet[\s\S]*Open tasks/);
  await page.locator('dialog[open] button', { hasText: 'Other apps' }).click();
  await page.locator('dialog[open] .fr-sw-apps button', { hasText: 'Trello' }).click();
  await page.waitForSelector('dialog[open] h2:has-text("Switching from Trello")');
  await page.setInputFiles('dialog[open] input[type="file"]', { name: 'board.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ name: 'Porch', lists: [{ id: 'l1', name: 'To do', pos: 1 }], cards: [{ id: 'c1', name: 'Sand the rail', idList: 'l1', pos: 1, idLabels: [] }] })) });
  await page.waitForSelector('dialog[open] h2:has-text("Bring in from Trello")');
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();

  // Take it all out.
  await page.locator('button', { hasText: 'Take it all out…' }).click();
  await page.waitForSelector('dialog[open] h2:has-text("Take it all out")');
  await page.waitForSelector('dialog[open] li:has-text("journal/"):has-text("(1)")');
  assert.match(await page.locator('dialog[open]').innerText(), /README\.html[\s\S]*sources\.opml[\s\S]*tasks\.csv · tasks\.json[\s\S]*\(1\)[\s\S]*Sign-ins and passwords are never in it/);
  assert.deepEqual(await axeFinds(page, 'the Take it all out sheet'), []);
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.locator('dialog[open] button', { hasText: 'Download' }).click()]);
  assert.match(file.suggestedFilename(), /^Seymour everything \d{4}-\d{2}-\d{2}\.zip$/);
  const bytes = new Uint8Array(await (await file.createReadStream()).toArray().then((b) => Buffer.concat(b)));
  const zip = readZip(bytes);
  const names = zip.map((f) => f.name);
  for (const want of ['README.html', 'sources.opml', 'journal/2026/2026-11-19 Story time.md', 'tasks.csv', 'tasks.json', 'projects/Garden.md', 'events.ics', 'favorites.html', 'history.csv']) {
    assert.ok(names.includes(want), `${want} is in the zip (${names.join(', ')})`);
  }
  const text = async (/** @type {string} */ n) => /** @type {any} */ (zip.find((f) => f.name === n)).text();
  assert.match(await text('README.html'), /Everything from Seymour[\s\S]*sources\.opml[\s\S]*Any feed reader or podcast app/);
  assert.doesNotMatch(await text('README.html'), /<script/i);
  assert.match(await text('journal/2026/2026-11-19 Story time.md'), /^---\ndate: 2026-11-19\ntitle: Story time\n---\n\nThe kids loved it\.\n$/);
  assert.match(await text('sources.opml'), /Deep Sky Notes/);
  assert.match(await text('projects/Garden.md'), /- \[ \] Plant the garlic/);
  assert.match(await text('events.ics'), /BEGIN:VCALENDAR[\s\S]*BEGIN:VEVENT/);
  assert.match(await text('history.csv'), /^When,Section,Kind,Title,From,Link,Favorite\r\n/);
  await page.waitForSelector('dialog[open] [role="status"]:has-text("Saved to your downloads")');
  assert.deepEqual(errors, []);
  await context.close();
});

test('History from other apps: Overcast\'s shows with what you played and where you stopped, AntennaPod\'s queue as Up next, Inoreader\'s starred articles with their text (R15)', { skip, timeout: 120_000 }, async () => {
  const { page, context, errors } = await open('/settings/io', { bypassCSP: true });
  const drop = (/** @type {string} */ name, /** @type {Buffer} */ buffer, type = 'application/octet-stream') => page.setInputFiles('.fr-drop input', { name, mimeType: type, buffer });
  const items = () => page.evaluate(() => /** @type {any} */ (window).seymour.library.request('dump', { tables: ['Posts'] }).then((/** @type {any} */ d) => d.Posts.map((/** @type {any} */ i) => ({ title: i.v.Name, read: i.v.ReadAt, progress: i.v.Progress, by: i.v.AddedBy }))));
  // Overcast: The Quiet Hour's one episode, played; its audio's address matched past a token.
  const overcast = `<?xml version="1.0" encoding="utf-8"?><opml version="1.0"><head><title>Overcast Podcast Subscriptions</title></head><body><outline text="feeds">
    <outline type="rss" overcastId="1" title="The Quiet Hour" xmlUrl="${served.origin}/__pod.xml">
      <outline type="podcast-episode" overcastId="9" title="Episode one" enclosureUrl="http://example.org/e1.mp3?token=abc" userUpdatedDate="2026-10-02T08:00:00-04:00" played="1"/>
    </outline></outline></body></opml>`;
  await drop('overcast.opml', Buffer.from(overcast), 'text/x-opml');
  await page.waitForSelector('dialog[open] h2:has-text("Bring in from Overcast")');
  assert.match(await page.locator('dialog[open]').innerText(), /1 · Podcasts[\s\S]*1 · Played/);
  assert.deepEqual(await axeFinds(page, 'the history preview'), []);
  await page.locator('dialog[open] button', { hasText: 'Bring it in' }).click();
  await page.waitForSelector('dialog[open] :text("Brought in 1 shows, 1 played episodes.")', { timeout: 30_000 });
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();
  const one = (await items()).find((/** @type {any} */ i) => i.title === 'Episode one');
  assert.equal(one?.read, Date.parse('2026-10-02T08:00:00-04:00'), 'played, on the day it was played');

  // AntennaPod: the same show, now with an episode the feed no longer lists, in the queue.
  const sqlite3 = await sqlite();
  const db = new sqlite3.oo1.DB(':memory:');
  db.exec(`CREATE TABLE Feeds (id INTEGER PRIMARY KEY, title TEXT, download_url TEXT, link TEXT);
    CREATE TABLE FeedItems (id INTEGER PRIMARY KEY, feed INTEGER, title TEXT, link TEXT, pubDate INTEGER, read INTEGER, item_identifier TEXT);
    CREATE TABLE FeedMedia (id INTEGER PRIMARY KEY, feeditem INTEGER, download_url TEXT, position INTEGER, last_played_time INTEGER, playback_completion_date INTEGER);
    CREATE TABLE Queue (id INTEGER PRIMARY KEY, feeditem INTEGER, feed INTEGER);
    INSERT INTO Feeds VALUES (1, 'The Quiet Hour', '${served.origin}/__pod.xml', NULL);
    INSERT INTO FeedItems VALUES (10, 1, 'An older episode', NULL, 1700000000000, 0, 'q0');
    INSERT INTO FeedMedia VALUES (1, 10, 'http://example.org/e0.mp3', 600000, 1700000500000, 0);
    INSERT INTO Queue VALUES (1, 10, 1);`);
  const bytes = Buffer.from(sqlite3.capi.sqlite3_js_db_export(db.pointer));
  db.close();
  await drop('AntennaPodBackup-2026-11-19.db', bytes);
  await page.waitForSelector('dialog[open] h2:has-text("Bring in from AntennaPod")');
  assert.match(await page.locator('dialog[open]').innerText(), /1 · In progress[\s\S]*1 · Up next[\s\S]*1 is here already/);
  await page.locator('dialog[open] button', { hasText: 'Bring it in' }).click();
  await page.waitForSelector('dialog[open] :text("Brought in")', { timeout: 30_000 });
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();
  const older = (await items()).find((/** @type {any} */ i) => i.title === 'An older episode');
  assert.equal(older?.progress, 600, 'where you stopped');
  assert.ok(await page.evaluate(() => /** @type {any} */ (window).seymour.library.query('upnext.list').then((/** @type {any} */ r) => r.some((/** @type {any} */ x) => x.title === 'An older episode'))), 'in Up next');

  // Inoreader: a starred article with its text, its feed offered and left out.
  const ino = JSON.stringify({ items: [{ title: 'A field guide to moss', starred: 1700100000, canonical: [{ href: 'https://moss.example/guide' }], summary: { content: '<p>Moss grows slowly.</p>' }, categories: ['user/1/label/garden'], origin: { streamId: 'feed/https://moss.example/feed', title: 'Leaf & Stone' } }] });
  await drop('starred.json', Buffer.from(ino), 'application/json');
  await page.waitForSelector('dialog[open] h2:has-text("Bring in from Inoreader")');
  const sheet = await page.locator('dialog[open]').innerText();
  assert.match(sheet, /1 · Favorites[\s\S]*1 · Tags[\s\S]*1 · Sources you don’t follow yet[\s\S]*Leave out/);
  await page.locator('dialog[open] button', { hasText: 'Bring it in' }).click();
  await page.waitForSelector('dialog[open] :text("Brought in 1 favorite.")');
  await page.locator('dialog[open] .fr-iconbtn:not(.fr-toast *)').click();
  const moss = (await items()).find((/** @type {any} */ i) => i.title === 'A field guide to moss');
  assert.equal(moss?.by, 'You');
  assert.equal(await page.evaluate(() => /** @type {any} */ (window).seymour.library.request('dump', { tables: ['Feeds'] }).then((/** @type {any} */ d) => d.Feeds.some((/** @type {any} */ s) => /moss/.test(s.v.FeedURL)))), false, 'the feed offered stays unfollowed');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Home: a widget with nothing to show is one quiet row with its name and why; once it has something, it is a full card again', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/home');
  await page.locator('.fr-welcome button', { hasText: 'Not now' }).click();
  await page.waitForSelector('.fr-wgrid');
  const tasks = page.locator('.fr-widget[data-widget="tasks"]');
  await tasks.locator('.fr-wempty').waitFor();
  const pad = () => tasks.evaluate((el) => getComputedStyle(el).paddingTop);
  assert.equal(await pad(), '6px');
  // The empty line keeps its way to add one.
  await tasks.locator('.fr-wfoot a', { hasText: 'Add Task' }).waitFor();
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), store.addTask({ title: 'Water the plants', dueAt: Date.now(), now: Date.now() }).changes);
  await tasks.locator('.fr-wrow__title', { hasText: 'Water the plants' }).waitFor();
  assert.equal(await pad(), '12px');
  assert.deepEqual(errors, []);
  await context.close();
});

test('Get older posts: a feed with no archive link pages by ?paged=, a page at a time, and says when that is everything', { skip, timeout: 90_000 }, async () => {
  const { page, context, errors } = await open('/home');
  const item = (/** @type {string} */ id) => `<item><title>Post ${id}</title><link>https://older.example/${id}</link><guid>older-${id}</guid><pubDate>Mon, 0${id.length} Jun 2026 10:00:00 GMT</pubDate></item>`;
  const rss = (/** @type {string[]} */ ids) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Older</title><link>https://older.example/</link>${ids.map(item).join('')}</channel></rss>`;
  const asked = /** @type {string[]} */ ([]);
  await context.route('https://older.example/**', (/** @type {any} */ route) => {
    const u = new URL(route.request().url());
    asked.push(u.search);
    const body = u.searchParams.get('paged') === '2' ? rss(['c', 'd']) : u.searchParams.get('paged') === '3' ? rss(['c', 'd']) : rss(['a', 'b']);
    return route.fulfill({ status: 200, contentType: 'application/rss+xml', headers: { 'access-control-allow-origin': '*' }, body });
  });
  const src = await store.followSource({ section: 'Articles', kind: 'Site', name: 'Older Blog', address: 'https://older.example/feed', format: 'RSS', now: Date.now() });
  await page.evaluate((c) => /** @type {any} */ (window).seymour.library.change(c), src.changes);
  await page.evaluate((k) => { history.pushState(null, '', `/articles/source/${encodeURIComponent(k)}`); dispatchEvent(new PopStateEvent('popstate')); }, src.key);
  const older = page.locator('.fr-source__older');
  await older.locator('button', { hasText: 'Get older posts' }).click();
  await older.locator('[role="status"]', { hasText: 'Added 2 older ones.' }).waitFor();
  assert.ok(asked.includes('?paged=2'));
  // Page 3 is page 2 again: nothing new, so that's everything.
  await older.locator('button', { hasText: 'Get older posts' }).click();
  await older.locator('[role="status"]', { hasText: 'That’s everything this feed keeps.' }).or(older.locator('[role="status"]', { hasText: "That's everything this feed keeps." })).waitFor();
  await older.locator('button').waitFor({ state: 'detached' });
  assert.deepEqual(errors, []);
  await context.close();
});

test('Send feedback (beta, December 2026): a sheet with the note, a screenshot and the details shown; without the relay it writes the email', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/settings/about');
  await page.locator('.fr-setcard a', { hasText: 'Send feedback' }).click();
  const sheet = page.locator('dialog.fr-feedback[open]');
  await sheet.getByRole('heading', { name: 'Send feedback' }).waitFor();
  await sheet.locator('.fr-feedback__details li', { hasText: 'Screen: /settings/about' }).waitFor();
  assert.equal(await sheet.locator('input[type="email"]').count(), 0);
  const write = sheet.getByRole('button', { name: 'Write the email' });
  assert.equal(await write.isDisabled(), true);
  await sheet.getByLabel('Your note').fill('The list jumped.');
  assert.equal(await write.isDisabled(), false);
  // Leaving the details out hides them, and they don't go.
  await sheet.getByLabel('Include these details').uncheck();
  assert.equal(await sheet.locator('.fr-feedback__details').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Send feedback through the relay: the note, the shrunk screenshot and the details go; the reply address only if given; then thanks', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/articles');
  /** @type {any[]} */ const sent = [];
  await page.route('**/api/config', (/** @type {any} */ r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ feedback: { ready: true }, usage: { ready: false } }) }));
  await page.route('**/api/feedback', (/** @type {any} */ r) => { sent.push(JSON.parse(r.request().postData())); r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
  await page.evaluate(() => { /** @type {any} */ (document.querySelector('.fr-help')).click(); });
  await page.locator('dialog[open] a', { hasText: 'Send feedback' }).click();
  const sheet = page.locator('dialog.fr-feedback[open]');
  await sheet.locator('input[type="email"]').waitFor();
  await sheet.getByLabel('Your note').fill('Podcasts paused by itself.');
  await sheet.getByLabel('Your email (optional)').fill('tester@example.org');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  await sheet.locator('input[type="file"]').setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: png });
  await sheet.getByRole('img', { name: 'The screenshot you added' }).waitFor();
  await sheet.getByRole('button', { name: 'Send', exact: true }).click();
  await sheet.getByText('Thank you. Your note is on its way.').waitFor();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].note, 'Podcasts paused by itself.');
  assert.equal(sent[0].email, 'tester@example.org');
  assert.match(sent[0].picture, /^data:image\/jpeg;base64,/);
  assert.ok(sent[0].details.includes('Screen: /articles'));
  assert.deepEqual(Object.keys(sent[0]).sort(), ['details', 'email', 'note', 'picture']);
  assert.deepEqual(errors, []);
  await context.close();
});

test('Usage counts: no switch until the relay takes them; then off until turned on, and nothing sent while off', { skip, timeout: 60_000 }, async () => {
  const { page, context, errors } = await open('/settings/privacy');
  await page.locator('#group-privacy').waitFor();
  await page.waitForTimeout(500);
  assert.equal(await page.getByLabel('Send usage counts').count(), 0);
  await context.close();
  const again = await open('/home');
  /** @type {string[]} */ const asked = [];
  await again.page.route('**/api/config', (/** @type {any} */ r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ usage: { ready: true } }) }));
  await again.page.route('**/api/usage', (/** @type {any} */ r) => { asked.push(r.request().postData()); r.fulfill({ status: 204 }); });
  await again.page.evaluate(() => { history.pushState(null, '', '/settings/privacy'); dispatchEvent(new PopStateEvent('popstate')); });
  const toggle = again.page.getByLabel('Send usage counts');
  await toggle.waitFor();
  assert.equal(await toggle.isChecked(), false);
  // Off: nothing kept for the day.
  await again.page.waitForTimeout(4500);
  assert.equal(await again.page.evaluate(() => localStorage.getItem('seymour.usage')), null);
  await toggle.check();
  await again.page.evaluate(() => { history.pushState(null, '', '/articles'); dispatchEvent(new PopStateEvent('popstate')); });
  await again.page.waitForFunction(() => JSON.parse(localStorage.getItem('seymour.usage') ?? '{}').places?.includes('articles'));
  // A day that's over goes at the next screen, with nothing but the day's counts.
  await again.page.evaluate(() => { const d = JSON.parse(/** @type {string} */ (localStorage.getItem('seymour.usage'))); const y = new Date(Date.now() - 86_400_000); d.day = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`; localStorage.setItem('seymour.usage', JSON.stringify(d)); history.pushState(null, '', '/tasks'); dispatchEvent(new PopStateEvent('popstate')); });
  await again.page.waitForFunction(() => JSON.parse(localStorage.getItem('seymour.usage') ?? '{}').places?.join() === 'tasks');
  await again.page.waitForTimeout(300);
  assert.equal(asked.length, 1);
  assert.deepEqual(Object.keys(JSON.parse(asked[0])).sort(), ['browser', 'day', 'form', 'installed', 'places', 'version']);
  assert.ok(JSON.parse(asked[0]).places.includes('articles'));
  // Off again: the day so far is let go.
  await again.page.evaluate(() => { history.pushState(null, '', '/settings/privacy'); dispatchEvent(new PopStateEvent('popstate')); });
  await again.page.getByLabel('Send usage counts').uncheck();
  await again.page.waitForFunction(() => localStorage.getItem('seymour.usage') === null);
  assert.deepEqual([...errors, ...again.errors], []);
  await again.context.close();
});
