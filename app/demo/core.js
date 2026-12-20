// Demo Mode's core rows (docs/demo.md): what the screens that aren't records screens show — sources and
// what they sent in every content section, tasks and projects, the journal, people, lists, places,
// documents, bills, a vehicle, things you own, products and watches. Written with the same store
// functions the screens use, so the rows are exactly what a person's would be. Every source, story and
// person is a fictional pop culture reference (The Twilight Zone first among them); addresses are on
// example domains, so nothing is ever fetched for them (and Demo Mode fetches nothing anyway).

import * as store from '../../db/v2/store.js';
import { addBill } from '../../db/v2/store-bills.js';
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
  { name: 'The Castle Rock Gazette', site: 'https://castlerockgazette.example.com/', cat: 'Local news', items: [
    [0.5, 'Town meeting tables vote on the new Needful Things storefront', 'Shoppers say every item seems to be exactly what they always wanted. The council wants to know the price.'],
    [6, 'Dog days: Cujo-proofing your garden fence', 'A local carpenter shares a sturdier gate design after a busy summer.'],
    [30, 'Library adds late hours, and a mysterious extra floor'],
  ] },
  { name: 'Night Vale Community Radio Transcripts', site: 'https://nightvale.example.com/', cat: 'Local news', items: [
    [2, 'Traffic report: the dog park remains closed, and you should not think about it', 'Also, a glow cloud over the high school. All hail.'],
    [26, 'Weather: a pleasant song', 'And now, the weather.'],
  ] },
  { name: 'Willoughby Weekly', site: 'https://willoughby.example.com/', cat: 'Local news', items: [
    [3, 'Band concert at the gazebo returns this Saturday', 'Peaceful, relaxed, a place where a man can slow down to a walk.'],
    [50, 'Station platform restored to its 1888 look'],
  ] },
  { name: 'Weyland-Yutani Quarterly', site: 'https://weyland-yutani.example.com/', cat: 'Science and tech', items: [
    [1, 'Building better worlds: terraforming on LV-426 ahead of schedule', 'A company update with a suspicious lack of crew interviews.'],
    [20, 'Why our science officers are the best you can hire'],
  ] },
  { name: 'The Miskatonic Review', site: 'https://miskatonic.example.com/', cat: 'Science and tech', items: [
    [4, 'Antarctic expedition report: the mountains of madness, measured', 'The geology department asks readers not to look too closely at the appendix.'],
    [40, 'A careful reading of the Pnakotic Manuscripts'],
  ] },
  { name: 'Twilight Zone Rewatch', site: 'https://tzrewatch.example.com/', cat: 'Screens', items: [
    [0.8, 'Rewatching "Time Enough at Last": the cruelest pair of broken glasses on TV', 'Henry Bemis finally has all the time in the world. We talk about the ending.'],
    [8, 'Why "Nightmare at 20,000 Feet" still works, from 1963 to the 1983 movie', 'Two Bobs, one gremlin, and the wing of a plane.'],
    [33, 'The 1985 revival\'s best hour: "Shatterday"'],
    [60, 'Jordan Peele\'s 2019 season, ranked'],
  ] },
];
const SHOWS = [
  { name: 'Signpost Up Ahead', site: 'https://signpost.example.com/', items: [[5, 'The Monsters Are Due on Maple Street, at 65', 42], [80, 'Talky Tina and the haunted toy', 38]] },
  { name: 'Kolchak\'s Notebook', site: 'https://kolchak.example.com/', items: [[12, 'The Night Strangler, revisited', 51], [100, 'Monsters of the week, 1974', 47]] },
];
const VIDEOS = [
  { name: 'Practical Effects Workshop', site: 'https://practicalfx.example.com/', items: [[9, 'Building a gremlin puppet, the 1963 way', 940], [70, 'How Forbidden Planet made Robby the Robot', 1260]] },
];
const THREADS = [
  { name: 'The Fifth Dimension Forum', site: 'https://fifthdimension.example.com/', items: [[2, 'Best opening narration of all six seasons?', 128], [15, 'Episodes to show someone who has never seen the show', 64]] },
];
const SOCIAL = [
  { name: '@talkytina@spooky.example', site: 'https://spooky.example.com/@talkytina', items: [[1, 'My name is Talky Tina, and I\'m going to be so nice to you.'], [10, 'Reminder: be kind to your dolls.']] },
];
const EVENTS = [
  [3, 19, 'Twilight Zone marathon at the Homewood Bijou', 'Homewood Bijou Theater'],
  [9, 20, 'Stargazing on the Maple Street green', 'Maple Street green'],
  [16, 18, 'Rocky Horror Picture Show singalong', 'The Overlook Ballroom'],
];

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
  const cal = await source('Events', 'Calendar', 'Homewood Events', 'https://homewood.example.com/', null); out.push(...cal.changes);
  for (const [days, hour, title, place] of EVENTS) {
    const start = new Date(now + Number(days) * DAY); start.setHours(Number(hour), 0, 0, 0);
    await item(cal, 'Events', null, { title, url: `https://homewood.example.com/e/${n + 1}`, publishedAt: now - 5 * DAY, details: { StartsAt: start.getTime(), EndsAt: start.getTime() + 2 * HOUR, Place: place } });
  }

  // Projects and tasks.
  const p1 = store.addProject({ name: 'Fallout shelter, Maple Street', notes: 'Room for everyone this time.', dueAt: now + 21 * DAY, now: now - 9 * DAY });
  const p2 = store.addProject({ name: 'Read everything in the bank vault', notes: 'Time enough, at last.', now: now - 30 * DAY });
  out.push(...p1.changes, ...p2.changes);
  for (const [title, due, project, priority] of /** @type {[string, number | null, string | null, number][]} */ ([
    ['Buy spare reading glasses (two pairs)', 2, p2.key, 3], ['Stock the shelter with canned goods', 5, p1.key, 2], ['Return Fahrenheit 451 to Willoughby library', 1, null, 1],
    ['Check the wing bolts before the flight', 0, null, 3], ['Call Mr. Dingle about the moving van', 8, null, 0], ['Rewatch "Walking Distance"', null, null, 0],
  ])) out.push(...store.addTask({ title, dueAt: due == null ? null : now + due * DAY, priority, projectKey: project, now: now - 2 * DAY }).changes);

  // Journal.
  for (const [ago, title, body] of /** @type {[number, string, string][]} */ ([
    [0, 'A stop at Willoughby', 'Fell asleep on the 5:25 and dreamed of a town where the band plays in the park. Woke up two stops late.'],
    [2, 'The doll said something', 'Talky Tina is back on the high shelf. The kids say it was a joke. Nobody is laughing.'],
    [6, 'Maple Street, after the lights went out', 'Neighbors were strange tonight. We all calmed down once the power came back.'],
  ])) out.push(...store.addJournalEntry({ date: iso(now - ago * DAY), title, body, status: 'Final', now: now - ago * DAY }).changes);

  // People and keeping in touch.
  for (const [name, rel] of [['Mr. Bevis', 'Friend'], ['Nan Adams', 'Friend'], ['Martin Sloan', 'Family'], ['Agnes Grep', 'Coworker']]) {
    const person = store.addPerson({ name, now: now - 40 * DAY }); out.push(...person.changes);
    out.push(...addContact({ name, personKey: person.key, relationship: rel, every: 30 }, now - 40 * DAY).changes);
  }

  // Lists.
  out.push(...addList({ name: 'Shelter checklist', type: 'Checklist', items: ['Water, 14 gallons', 'Canned peaches', 'Hand-crank radio', 'Board games (Arkham Horror)', 'Spare reading glasses'], now }).changes);
  out.push(...addList({ name: 'Episodes to show a first-timer', type: 'List', items: ['Time Enough at Last', 'Eye of the Beholder', 'Nightmare at 20,000 Feet', 'To Serve Man', 'Living Doll'], now }).changes);

  // Places and watches, documents, bills, a car, things owned, a product, an interest, a job.
  out.push(...addPlace({ name: 'Home', label: 'Columbus, Ohio', lat: 39.9612, lon: -82.9988, country: 'US', now }).changes);
  out.push(...addPlace({ name: 'Mom\'s place', label: 'Twin Peaks, Washington (well, North Bend)', lat: 47.4957, lon: -121.7868, country: 'US', now }).changes);
  out.push(...addWatch({ kind: 'Words', name: 'Twilight Zone revival news', target: { words: ['twilight zone'], sections: ['Articles'] }, now }).changes);
  out.push(...addDocument({ category: 'ID', type: 'Passport', name: 'Passport', number: '1138', expires: iso(now + 200 * DAY), leadDays: 90, now }).changes);
  out.push(...addDocument({ category: 'License or Permit', type: "Driver's License", name: 'Ohio driver\'s license', number: '2001', expires: iso(now + 25 * DAY), leadDays: 45, now }).changes);
  out.push(...addBill({ payee: 'Hawkins Power and Light', type: 'Bill', amount: 84.12, variable: true, frequency: 'Monthly', due: iso(now + 6 * DAY), autopay: true }, now).changes);
  out.push(...addBill({ payee: 'Paramount+ (for the 1959 series)', type: 'Subscription', amount: 7.99, frequency: 'Monthly', due: iso(now + 12 * DAY) }, now).changes);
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
  out.push(...addDocument({ category: 'Record', type: 'Birth Certificate', name: 'Birth certificate', number: '0451', issued: '1985-10-26', keptAt: 'Safe deposit box, Peaksville Savings', now }).changes);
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
  out.push(...addBelonging({ name: 'Stand mixer (it\'s a cookbook!)', category: 'Appliances', purchased: iso(now - 300 * DAY), warranty: iso(now + 65 * DAY) }, now).changes);
  out.push(...addProduct({ url: 'https://shop.example.com/talky-tina-replica', title: 'Talky Tina replica doll', store: 'Peaksville General Store', price: 59.59, target: 45, inStock: true, now }).changes);
  out.push(...addInterest({ name: 'The Twilight Zone', keywords: ['twilight zone', 'rod serling', 'fifth dimension'], now }).changes);
  out.push(...addJobApplication({ title: 'Systems Administrator', company: 'Massive Dynamic', location: 'Columbus, OH', url: 'https://massivedynamic.example.com/jobs/1138', arrangement: 'Hybrid', now }).changes);

  // Shows and movies on the watchlist (ids far above any catalog's, and Demo Mode never asks a catalog).
  for (const [i, [name, premiered, ended, status, network, summary, eps]] of /** @type {[string, string, string | null, string, string, string, number][]} */ ([
    ['The Twilight Zone', '1959-10-02', '1964-06-19', 'Completed', 'CBS', 'Ordinary people step into the fifth dimension, one half hour at a time.', 3],
    ['The Outer Limits', '1963-09-16', '1965-01-16', 'In Progress', 'ABC', 'There is nothing wrong with your television set.', 2],
    ['Kolchak: The Night Stalker', '1974-09-13', '1975-03-28', 'Want To', 'ABC', 'A Chicago reporter keeps finding monsters his editor won\'t print.', 1],
    ['Sapphire & Steel', '1979-07-10', '1982-08-31', 'On Hold', 'ITV', 'Two mysterious agents mend breaks in time.', 1],
  ]).entries()) {
    const id = 99_000_001 + i;
    const episodes = Array.from({ length: eps }, (_, n) => ({ id: id * 10 + n, season: 1, number: n + 1, name: [`${name}: Pilot`, 'The second one', 'The third one'][n], airdate: premiered, runtime: 25 }));
    out.push(...addShow({ id, name, premiered, ended, status: 'Ended', network, runtime: 25, imdb: null, site: null, summary: `<p>${summary}</p>`, episodes }, { status, last: status === 'In Progress' ? episodes[0] : null }, now, today).changes);
  }
  for (const [i, [name, year, status, about]] of /** @type {[string, string, string, string][]} */ ([
    ['Twilight Zone: The Movie', '1983-06-24', 'Completed', 'Four stories, including a new "Nightmare at 20,000 Feet".'],
    ['Forbidden Planet', '1956-03-15', 'Want To', 'A starship crew finds a scientist, his daughter and a very polite robot.'],
    ['Carnival of Souls', '1962-09-26', 'Want To', 'After a car accident, a young musician keeps seeing a pale stranger.'],
    ['The Quiet Earth', '1985-10-17', 'In Progress', 'A scientist wakes to find everyone else gone.'],
  ]).entries()) {
    out.push(...addMovie({ id: `demo-${i + 1}`, name, description: about, releases: [{ date: year, country: 'US' }], runtime: 101, imdb: null, site: null, wikipedia: null }, { status, country: 'US' }, now, today).changes);
  }

  // Teams: each one's schedule is a calendar, followed like one (Sports).
  for (const [name, league, site, games] of /** @type {[string, string, string, [number, string, string][]][]} */ ([
    ['Hawkins High Tigers', 'College', 'https://hawkinstigers.example.com/', [[-6, 'Tigers 52, Riverdale Bulldogs 49', 'Hawkins High gym'], [4, 'Tigers at Shermer Wildcats', 'Shermer High'], [11, 'Tigers vs. Hill Valley Hornets', 'Hawkins High gym']]],
    ['Holyhead Harpies', 'Other', 'https://holyheadharpies.example.com/', [[-3, 'Harpies 260, Chudley Cannons 30', 'Holyhead pitch'], [8, 'Harpies vs. Puddlemere United', 'Puddlemere pitch']]],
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
