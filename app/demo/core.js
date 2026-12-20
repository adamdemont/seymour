// Demo Mode's core rows (docs/demo.md): what the screens that aren't records screens show — sources and
// what they sent in every content section, tasks and projects, the journal, people, lists, places,
// documents, bills, a vehicle, things you own, products and watches. Written with the same store
// functions the screens use, so the rows are exactly what a person's would be. Every source, story and
// person is a pop culture reference, from many corners (CORE_REFS says which); addresses are on
// example domains, so nothing is ever fetched for them (and Demo Mode fetches nothing anyway).

import * as store from '../../db/v2/store.js';
import { addBill, setActive } from '../../db/v2/store-bills.js';
import { addVehicle, logService, logFuel } from '../../db/v2/store-vehicles.js';
import { addEducation } from '../../db/v2/store-career.js';
import { addBelonging } from '../../db/v2/store-recalls.js';
import { addPlace, addWatch, addProduct, addDocument, addList, addInterest, addJobApplication, addJobBoard, addJobSearch } from '../../db/v2/store-more.js';
import { addContact } from '../../db/v2/store-contacts.js';
import { addShow, addMovie } from '../../db/v2/store-watch.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const iso = (/** @type {number} */ ms) => new Date(ms).toISOString().slice(0, 10);

/** [hours ago, title, summary] by source. */
const ARTICLES = [
  { name: 'The Daily Planet', site: 'https://dailyplanet.example.com/', cat: 'Local news', items: [
    [0.5, 'Flying man catches falling helicopter over Centennial Park', 'Witnesses describe a blur in a red cape. Our reporter on the scene, C. Kent, somehow missed it.'],
    [6, 'LexCorp breaks ground on another tower downtown', 'The company says the new tower is for "the public good." The council has questions.'],
    [30, 'City desk: the Daily Planet globe gets a fresh coat of paint'],
  ] },
  { name: 'The Cabot Cove Gazette', site: 'https://cabotcove.example.com/', cat: 'Local news', items: [
    [3, 'Local author\'s new mystery tops the library\'s holds list', 'J.B. Fletcher says the book is fiction. The sheriff isn\'t so sure.'],
    [50, 'Harbor festival returns, with extra deputies'],
  ] },
  { name: 'Aperture Science Bulletin', site: 'https://aperture.example.com/', cat: 'Science and tech', items: [
    [1, 'Test chamber 19 reopens after renovations', 'Participants who finish will receive cake. Our lawyers ask us to add: probably.'],
    [20, 'Why we retired the neurotoxin (for now)'],
  ] },
  { name: 'Black Mesa Research Notes', site: 'https://blackmesa.example.com/', cat: 'Science and tech', items: [
    [4, 'Anomalous materials lab back online after "the incident"', 'The sample cart has been replaced. Please stop pushing it into the beam.'],
    [40, 'Reminder: the tram runs every 15 minutes, hazard suits required'],
  ] },
  // The school's own news (Schools, News: matched by its website).
  { name: 'The Miskatonic Review', site: 'https://miskatonic.example.com/', cat: 'Science and tech', items: [
    [5, 'Antarctic expedition report, measured and peer reviewed', 'The geology department asks readers not to look too closely at the appendix.'],
    [44, 'Orne Library extends hours for finals week'],
  ] },
  { name: 'Cult TV Rewatch', site: 'https://cultrewatch.example.com/', cat: 'Screens', items: [
    [0.8, 'Firefly at 25: still canceled too soon', 'Fourteen episodes, one movie, and a lot of fans who will never forgive the network.'],
    [8, 'Rewatching "Nightmare at 20,000 Feet": there\'s something on the wing', 'William Shatner, a storm, and a gremlin only one passenger can see. It still works.'],
    [33, 'Every TV robot, ranked: from Lost in Space to Red Dwarf\'s Kryten'],
    [60, 'Why Mystery Men deserved a sequel'],
  ] },
];
const SHOWS = [
  { name: 'Welcome to Night Vale', site: 'https://nightvalepod.example.com/', items: [[5, 'The Glow Cloud', 24], [80, 'Pilot', 22]] },
  { name: 'The Magnus Archives', site: 'https://magnusarchives.example.com/', items: [[12, 'Statement of a man who found a door that should not be there', 31], [100, 'The Boneturner\'s Tale', 28]] },
];
const VIDEOS = [
  { name: 'Practical Effects Workshop', site: 'https://practicalfx.example.com/', items: [[9, 'Stop motion like Ray Harryhausen: the skeleton fight from Jason and the Argonauts', 940], [70, 'How they built the xenomorph suit for Alien', 1260]] },
];
const THREADS = [
  { name: 'The Wheel of Time Forum', site: 'https://wheeloftime.example.com/', items: [[2, 'Best audiobook narrators for the whole series?', 128], [15, 'Is it worth pushing through book 10?', 64]] },
];
const SOCIAL = [
  { name: '@kermit@muppets.example', site: 'https://muppets.example.com/@kermit', items: [[1, 'It\'s not easy being green. Recycling goes out Tuesday.'], [10, 'Rainbow Connection on repeat again. No regrets.']] },
];
const EVENTS = [
  [3, 19, 'League night at the Bedrock Bowl-O-Rama', 'Bedrock Bowl-O-Rama'],
  [9, 20, 'Stargazing at the old quarry', 'Slate Rock quarry'],
  [16, 18, 'Rocky Horror Picture Show singalong', 'Riverside Theater'],
];

/** Where each core row's reference is from, by part of the app (scripts/demo.test.js counts these with the tabs' rows). */
export const CORE_REFS = {
  articles: ['Superman', 'Murder, She Wrote', 'Portal', 'Half-Life', 'H. P. Lovecraft (Miskatonic)', 'Firefly', 'The Twilight Zone (Nightmare at 20,000 Feet)', 'Mystery Men'],
  podcasts: ['Welcome to Night Vale', 'The Magnus Archives'], videos: ['Jason and the Argonauts', 'Alien'], forums: ['The Wheel of Time'],
  social: ['The Muppets'], events: ['The Flintstones', 'The Rocky Horror Picture Show'],
  tasks: ['National Lampoon\'s Vacation (Christmas Vacation)', 'Julie & Julia', 'Be Kind Rewind', 'Tamagotchi', 'Gilligan\'s Island'],
  journal: ['Bridget Jones\'s Diary', 'Doogie Howser, M.D.', 'Diary of a Wimpy Kid'],
  people: ['Anchorman', 'Pee-wee\'s Playhouse', 'The Big Bang Theory', 'King of the Hill', 'Uncle Buck'],
  lists: ['Scream', 'cult movie list'], places: ['The Andy Griffith Show'], watches: ['Galaxy Quest'],
  bills: ['The Flintstones', 'Mystery Science Theater 3000', 'Blockbuster Video'], vehicles: ['Christine'], documents: ['Christine', 'It\'s a Wonderful Life'],
  schools: ['H. P. Lovecraft'], jobs: ['Fringe'], products: ['Child\'s Play'], interests: ['Mothman'],
  shows: ['Firefly', 'The Outer Limits', 'Kolchak: The Night Stalker', 'Sapphire & Steel'], movies: ['Galaxy Quest', 'Forbidden Planet', 'Carnival of Souls', 'The Quiet Earth'],
  sports: ['Saved by the Bell', 'The Mighty Ducks'],
};

/**
 * The core demo rows, as changes. @param {number} now @param {string} today YYYY-MM-DD
 * @param {{ episodes?: string[] }} [kept] gets the podcast episodes' keys (Downloads shows two as downloaded)
 * @returns {Promise<import('@db/v2/store.js').Change[]>}
 */
export async function coreChanges(now, today, kept = {}) {
  /** @type {import('@db/v2/store.js').Change[]} */ const out = [];
  const cats = /** @type {Record<string, string>} */ ({});
  for (const [i, name] of ['Local news', 'Science and tech', 'Screens', 'Listening'].entries()) {
    const c = store.addCategory({ name, color: ['#4f8cff', '#2bb39a', '#b07cff', '#f0a54a'][i], now: now - 60 * DAY });
    cats[name] = c.key; out.push(...c.changes);
  }
  const tag = store.addTag({ name: 'Rewatch', color: '#b07cff', now: now - 30 * DAY });
  out.push(...tag.changes);
  let n = 0;
  /** @param {string} section @param {string} kind @param {string} name @param {string} site @param {string | null} cat */
  const source = (section, kind, name, site, cat) => store.followSource({ section, kind, name, address: `${site}feed.xml`, website: site, format: 'RSS', categoryKey: cat, now: now - 20 * DAY });
  /** @param {{ key: string }} src @param {string} section @param {string | null} cat @param {any} f */
  const item = async (src, section, cat, f) => { const it = await store.storeFetched({ key: src.key, section, categoryKey: cat }, { externalId: `demo-${++n}`, ...f }, now); out.push(it.change); return it.key; };
  /** @type {string[]} */ const articleKeys = [];
  for (const s of ARTICLES) {
    const src = await source('Articles', 'Site', s.name, s.site, cats[s.cat]); out.push(...src.changes);
    for (const [ago, title, summary] of s.items) articleKeys.push(await item(src, 'Articles', cats[s.cat], { title, url: `${s.site}story/${n + 1}`, publishedAt: now - Number(ago) * HOUR, summary: summary ? `<p>${summary}</p>` : null, details: { WordCount: 700 + n * 91 } }));
  }
  out.push(...store.markRead(articleKeys.slice(-4), now - HOUR), ...store.favorite(articleKeys[0], now - 2 * HOUR), ...store.tagItem(articleKeys[0], tag.key, true, now));
  for (const s of SHOWS) {
    const src = await source('Podcasts', 'Show', s.name, s.site, cats.Listening); out.push(...src.changes);
    for (const [ago, title, minutes] of s.items) (kept.episodes ??= []).push(await item(src, 'Podcasts', cats.Listening, { title, url: `${s.site}ep/${n + 1}`, publishedAt: now - Number(ago) * HOUR, summary: `<p>${title}.</p>`, details: { AudioURL: `${s.site}audio/${n + 1}.mp3`, AudioType: 'audio/mpeg', DurationSeconds: Number(minutes) * 60 } }));
  }
  for (const s of VIDEOS) {
    const src = await source('Videos', 'Channel', s.name, s.site, cats.Screens); out.push(...src.changes);
    for (const [ago, title, seconds] of s.items) await item(src, 'Videos', cats.Screens, { title, kind: 'Video', url: `${s.site}watch/${n + 1}`, publishedAt: now - Number(ago) * HOUR, details: { Platform: 'PeerTube', VideoID: `demo-${n + 1}`, DurationSeconds: seconds } });
  }
  for (const s of THREADS) {
    const src = await source('Forums', 'Forum', s.name, s.site, cats.Screens); out.push(...src.changes);
    for (const [ago, title, replies] of s.items) await item(src, 'Forums', cats.Screens, { title, url: `${s.site}t/${n + 1}`, publishedAt: now - Number(ago) * HOUR, details: { Forum: s.name, Replies: replies, LastActivityAt: now - Number(ago) * HOUR / 2 } });
  }
  for (const s of SOCIAL) {
    const src = await source('Social', 'Account', s.name, s.site, null); out.push(...src.changes);
    for (const [ago, text] of s.items) await item(src, 'Social', null, { title: text, url: `${s.site}/${n + 1}`, publishedAt: now - Number(ago) * HOUR, content: `<p>${text}</p>`, details: { Network: 'Mastodon', Account: s.name, Likes: 13 } });
  }
  const cal = await source('Events', 'Calendar', 'Bedrock Community Events', 'https://bedrock.example.com/', null); out.push(...cal.changes);
  for (const [days, hour, title, place] of EVENTS) {
    const start = new Date(now + Number(days) * DAY); start.setHours(Number(hour), 0, 0, 0);
    await item(cal, 'Events', null, { title, url: `https://bedrock.example.com/e/${n + 1}`, publishedAt: now - 5 * DAY, details: { StartsAt: start.getTime(), EndsAt: start.getTime() + 2 * HOUR, Place: place } });
  }

  // Projects and tasks.
  const p1 = store.addProject({ name: 'Holiday lights, Griswold level', notes: '25,000 imported Italian twinkle lights. Check the breaker first.', dueAt: now + 21 * DAY, now: now - 9 * DAY });
  const p2 = store.addProject({ name: 'Cook through Mastering the Art of French Cooking', notes: '524 recipes. Butter, mostly.', now: now - 30 * DAY });
  out.push(...p1.changes, ...p2.changes);
  for (const [title, due, project, priority] of /** @type {[string, number | null, string | null, number][]} */ ([
    ['Test every strand of lights before the ladder goes up', 2, p1.key, 3], ['Measure the ceiling before buying the tree', 5, p1.key, 2], ['Master boeuf bourguignon', 9, p2.key, 1],
    ['Return the VHS tapes (be kind, rewind)', 0, null, 3], ['Feed the Tamagotchi', 1, null, 0], ['Ask the Professor to fix the radio', null, null, 0],
  ])) out.push(...store.addTask({ title, dueAt: due == null ? null : now + due * DAY, priority, projectKey: project, now: now - 2 * DAY }).changes);

  // Journal.
  for (const [ago, title, body] of /** @type {[number, string, string][]} */ ([
    [0, 'Weight 132 lb, cups of coffee 4, v.g.', 'Resolved to be calmer this year. Burned the soup. Still v.g. on the whole.'],
    [2, 'Learned something today', 'Typed my journal at midnight like Doogie Howser. Lesson: the small stuff is most of the stuff.'],
    [6, 'This is NOT a diary', 'It\'s a journal. Write that down. Actually, I just did.'],
  ])) out.push(...store.addJournalEntry({ date: iso(now - ago * DAY), title, body, status: 'Final', now: now - ago * DAY }).changes);

  // People and keeping in touch.
  for (const [name, rel] of [['Ron Burgundy', 'Friend'], ['Pee-wee Herman', 'Friend'], ['Sheldon Cooper', 'Coworker'], ['Dale Gribble', 'Friend'], ['Buck Russell', 'Family']]) {
    const person = store.addPerson({ name, now: now - 40 * DAY }); out.push(...person.changes);
    out.push(...addContact({ name, personKey: person.key, relationship: rel, every: 30 }, now - 40 * DAY).changes);
  }

  // Lists.
  out.push(...addList({ name: 'How to survive a horror movie', type: 'Checklist', items: ['Never say "I\'ll be right back"', 'Don\'t go into the basement', 'Keep the car keys in your hand', 'Check the back seat', 'Answer no unknown calls asking your favorite scary movie'], now }).changes);
  out.push(...addList({ name: 'Cult movies to show a first-timer', type: 'List', items: ['Labyrinth', 'Big Trouble in Little China', 'The Iron Giant', 'Pan\'s Labyrinth', 'They Live'], now }).changes);

  // Places and watches, documents, bills, a car, things owned, a product, an interest, a job.
  out.push(...addPlace({ name: 'Home', label: 'Columbus, Ohio', lat: 39.9612, lon: -82.9988, country: 'US', now }).changes);
  out.push(...addPlace({ name: 'Mom\'s place', label: 'Mayberry, North Carolina (well, Mount Airy)', lat: 36.4993, lon: -80.6073, country: 'US', now }).changes);
  out.push(...addWatch({ kind: 'Words', name: 'Galaxy Quest series news', target: { words: ['galaxy quest'], sections: ['Articles'] }, now }).changes);
  out.push(...addDocument({ category: 'ID', type: 'Passport', name: 'Passport', number: '1138', expires: iso(now + 200 * DAY), leadDays: 90, now }).changes);
  out.push(...addDocument({ category: 'License or Permit', type: "Driver's License", name: 'Ohio driver\'s license', number: '2001', expires: iso(now + 25 * DAY), leadDays: 45, now }).changes);
  out.push(...addBill({ payee: 'Bedrock Power and Light', type: 'Bill', amount: 84.12, variable: true, frequency: 'Monthly', due: iso(now + 6 * DAY), autopay: true }, now).changes);
  out.push(...addBill({ payee: 'MST3K Gizmoplex', type: 'Subscription', amount: 4.99, frequency: 'Monthly', due: iso(now + 12 * DAY) }, now).changes);
  // One canceled (Bills, Canceled).
  const gone = addBill({ payee: 'Blockbuster Video membership', type: 'Subscription', amount: 9.99, frequency: 'Monthly', due: iso(now + 20 * DAY) }, now);
  out.push(...gone.changes, ...setActive(gone.key, false));
  const car = addVehicle({ year: 1958, make: { name: 'Plymouth', exists: false }, model: { name: 'Fury', exists: false }, nickname: 'Christine', color: 'Red and white', mileage: 41958 }, now, today);
  out.push(...car.changes);
  // Its service and fill-ups (Vehicles, Service and Fuel).
  for (const [ago, type, about, cost, miles] of /** @type {[number, string, string, number, number][]} */ ([
    [12, 'Oil Change', 'She ran rough until the oil was changed. Then she ran a little too well.', 49.95, 41800], [140, 'Tire Rotation', 'Darnell\'s Garage. Paid in cash.', 35, 39200], [300, 'Brakes', 'New pads. The old ones looked chewed.', 289.5, 36100],
  ])) out.push(...logService({ vehicleKey: car.key, date: iso(now - ago * DAY), odometer: miles, type, description: about, cost }, now - ago * DAY).changes);
  for (const [ago, gallons, total, miles] of [[3, 14.2, 46.73, 41950], [10, 13.8, 44.02, 41610], [18, 15.1, 49.83, 41290]]) {
    out.push(...logFuel({ vehicleKey: car.key, at: now - ago * DAY, odometer: miles, gallons, total }, now - ago * DAY).changes);
  }
  // Records (Documents), a mood a day for the last two weeks (Journal, Mood), a school whose own site has events (Schools).
  out.push(...addDocument({ category: 'Record', type: 'Vehicle Title', name: 'Title for Christine (1958 Plymouth Fury)', number: '1958', issued: '1978-04-01', keptAt: 'Fireproof box, garage shelf', now }).changes);
  out.push(...addDocument({ category: 'Record', type: 'Birth Certificate', name: 'Birth certificate', number: '0451', issued: '1986-03-14', keptAt: 'Safe deposit box, Bailey Building and Loan', now }).changes);
  for (let d = 1; d <= 14; d++) out.push(...store.checkIn(iso(now - d * DAY), { mood: 1 + ((d * 3 + 1) % 5), energy: 1 + ((d * 2 + 2) % 5) }, false, now - d * DAY));
  out.push(...addEducation({ school: { name: 'Miskatonic University', exists: false, website: 'https://miskatonic.example.com/' }, credential: 'Bachelor\'s', start: '2019-09', expected: iso(now + 160 * DAY), about: 'Folklore and comparative literature. Library card renewed every term.' }, now).changes);
  const campus = await source('Events', 'Calendar', 'Miskatonic University Events', 'https://miskatonic.example.com/', null); out.push(...campus.changes);
  for (const [days, title, place] of /** @type {[number, string, string][]} */ ([[3, 'Library open house: the restricted stacks (guided only)', 'Orne Library'], [9, 'Guest lecture: what the Antarctic expedition found', 'Hall of Sciences'], [16, 'Arkham film night: From Beyond', 'Student union']])) {
    const start = new Date(now + days * DAY); start.setHours(18, 30, 0, 0);
    await item(campus, 'Events', null, { title, url: `https://miskatonic.example.com/events/${n + 1}`, publishedAt: now - 4 * DAY, details: { StartsAt: start.getTime(), EndsAt: start.getTime() + 90 * 60_000, Place: place } });
  }
  // A company followed for its openings (their jobs are made up on this device, app/job-boards.js), and a saved search.
  out.push(...addJobBoard({ company: 'Massive Dynamic', ats: 'greenhouse', org: 'massivedynamic', now }).changes);
  out.push(...addJobSearch({ name: 'Systems administrator, Columbus', query: { q: 'systems administrator', where: 'Columbus', remote: false, board: null }, seen: [], now }).changes);
  out.push(...addBelonging({ name: 'Stand mixer', category: 'Appliances', purchased: iso(now - 300 * DAY), warranty: iso(now + 65 * DAY) }, now).changes);
  out.push(...addProduct({ url: 'https://shop.example.com/good-guys-doll', title: 'Good Guys doll (talks, probably friendly)', store: 'Play Pals Toys', price: 59.99, target: 45, inStock: true, now }).changes);
  out.push(...addInterest({ name: 'Cryptids', keywords: ['bigfoot', 'loch ness', 'mothman', 'chupacabra'], now }).changes);
  out.push(...addJobApplication({ title: 'Systems Administrator', company: 'Massive Dynamic', location: 'Columbus, OH', url: 'https://massivedynamic.example.com/jobs/1138', arrangement: 'Hybrid', now }).changes);

  // Shows and movies on the watchlist (ids far above any catalog's, and Demo Mode never asks a catalog).
  for (const [i, [name, premiered, ended, status, network, summary, eps]] of /** @type {[string, string, string | null, string, string, string, number][]} */ ([
    ['Firefly', '2002-09-20', '2002-12-20', 'Completed', 'FOX', 'A small crew on a Firefly-class ship takes any job that keeps them flying.', 3],
    ['The Outer Limits', '1963-09-16', '1965-01-16', 'In Progress', 'ABC', 'There is nothing wrong with your television set.', 2],
    ['Kolchak: The Night Stalker', '1974-09-13', '1975-03-28', 'Want To', 'ABC', 'A Chicago reporter keeps finding monsters his editor won\'t print.', 1],
    ['Sapphire & Steel', '1979-07-10', '1982-08-31', 'On Hold', 'ITV', 'Two mysterious agents mend breaks in time.', 1],
  ]).entries()) {
    const id = 99_000_001 + i;
    const episodes = Array.from({ length: eps }, (_, n) => ({ id: id * 10 + n, season: 1, number: n + 1, name: [`${name}: Pilot`, 'The second one', 'The third one'][n], airdate: premiered, runtime: 25 }));
    out.push(...addShow({ id, name, premiered, ended, status: 'Ended', network, runtime: 25, imdb: null, site: null, summary: `<p>${summary}</p>`, episodes }, { status, last: status === 'In Progress' ? episodes[0] : null }, now, today).changes);
  }
  for (const [i, [name, year, status, about]] of /** @type {[string, string, string, string][]} */ ([
    ['Galaxy Quest', '1999-12-25', 'Completed', 'The cast of a canceled space show gets drafted by real aliens. Never give up, never surrender.'],
    ['Forbidden Planet', '1956-03-15', 'Want To', 'A starship crew finds a scientist, his daughter and a very polite robot.'],
    ['Carnival of Souls', '1962-09-26', 'Want To', 'After a car accident, a young musician keeps seeing a pale stranger.'],
    ['The Quiet Earth', '1985-10-17', 'In Progress', 'A scientist wakes to find everyone else gone.'],
  ]).entries()) {
    out.push(...addMovie({ id: `demo-${i + 1}`, name, description: about, releases: [{ date: year, country: 'US' }], runtime: 101, imdb: null, site: null, wikipedia: null }, { status, country: 'US' }, now, today).changes);
  }

  // Teams: each one's schedule is a calendar, followed like one (Sports).
  for (const [name, league, site, games] of /** @type {[string, string, string, [number, string, string][]][]} */ ([
    ['Bayside Tigers', 'College', 'https://baysidetigers.example.com/', [[-6, 'Tigers 52, Valley Bulldogs 49', 'Bayside High gym'], [4, 'Tigers at Shermer Wildcats', 'Shermer High'], [11, 'Tigers vs. Rydell Rams', 'Bayside High gym']]],
    ['District 5 Ducks', 'Other', 'https://district5ducks.example.com/', [[-3, 'Ducks 4, Hawks 3', 'District 5 rink'], [8, 'Ducks vs. Team Iceland', 'Junior Goodwill Games arena']]],
  ])) {
    const team = await source('Events', 'Team', name, site, null);
    out.push(...team.changes, ...store.editSource(team.key, { options: { league } }));
    for (const [days, title, place] of games) {
      const start = new Date(now + days * DAY); start.setHours(19, 0, 0, 0);
      await item(team, 'Events', null, { title, url: `${site}game/${n + 1}`, publishedAt: now - 10 * DAY, summary: days < 0 ? `<p>Final: ${title}.</p>` : null, details: { StartsAt: start.getTime(), EndsAt: start.getTime() + 2 * HOUR, Place: place } });
    }
  }
  return out;
}
