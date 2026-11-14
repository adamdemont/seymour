// A sample library on schema version 2, for measurements and tests: categories and
// subcategories, tags, people, sources in every section, and items with their text,
// details, links, tags, notes and tasks, written straight into the tables (the triggers
// keep totals and search as they go). Seeded, so every build is the same.

import { urlKey } from './links.js';

const NOW = Date.UTC(2026, 10, 11);
const DAY = 86_400_000;
const SECTIONS = ['Articles', 'Events', 'Forums', 'Social', 'Podcasts', 'Videos'];
const SHARE = [0.35, 0.05, 0.15, 0.25, 0.1, 0.1];
const KIND = { Articles: 'Post', Events: 'Event', Forums: 'Thread', Social: 'Post', Podcasts: 'Full', Videos: 'Video' };
const SOURCE_KIND = { Articles: 'Site', Events: 'Calendar', Forums: 'Forum', Social: 'Account', Podcasts: 'Show', Videos: 'Channel' };
const WORDS = ('backup restore server network router storage library garden bread telescope forum thread video podcast episode ' +
  'privacy design kitchen camera trail weather market council school music history science climate energy repair bike ' +
  'photo lens tram coffee harbor island festival budget housing transit bridge museum river nebula sourdough proxy').split(' ');


/**
 * @param {any} db an open version 2 library
 * @param {{ items?: number, sources?: number }} [options]
 * @returns {{ sources: { section: string, cat: number | null, id: number }[], cats: { id: number, subs: number[] }[], allSubs: number[], tags: number[], people: number[], urls: string[] }}
 */
export function buildLibrary(db, { items: ITEMS = 1000, sources: SOURCES = Math.max(10, Math.min(1000, Math.round(ITEMS / 100))) } = {}) {
  let seed = 42;
  const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pick = (/** @type {any[]} */ xs) => xs[Math.floor(rand() * xs.length)];
  const words = (/** @type {number} */ n) => Array.from({ length: n }, () => pick(WORDS)).join(' ');
  db.exec('BEGIN');
  const ins = (/** @type {string} */ sql, /** @type {any[]} */ bind) => { db.exec({ sql, bind }); return db.selectValue('SELECT last_insert_rowid()'); };
  const cats = [];
  for (let c = 0; c < 9; c += 1) {
    const id = ins('INSERT INTO Categories (Key, Name) VALUES (?, ?)', [`cat${c}`, `Category ${c}`]);
    const subs = [];
    for (let s = 0; s < 7; s += 1) subs.push(ins('INSERT INTO Categories (Key, Name, ParentID) VALUES (?, ?, ?)', [`cat${c}-${s}`, `Sub ${c}.${s}`, id]));
    cats.push({ id, subs });
  }
  const allSubs = cats.flatMap((c) => c.subs);
  const tags = Array.from({ length: 50 }, (_, n) => ins('INSERT INTO Tags (Key, Name) VALUES (?, ?)', [`tag${n}`, `tag ${n}`]));
  const people = Array.from({ length: 300 }, (_, n) => ins('INSERT INTO People (Key, Name) VALUES (?, ?)', [`p${n}`, `Person ${n}`]));
  const sources = [];
  for (let s = 0; s < SOURCES; s += 1) {
    let r = rand(); let k = 0; while (r > SHARE[k] && k < 5) { r -= SHARE[k]; k += 1; }
    const section = SECTIONS[k];
    const cat = rand() < 0.8 ? pick(allSubs) : null;
    sources.push({ section, cat, id: ins('INSERT INTO Sources (Key, Section, SourceKind, Name, Address, Format, CategoryID) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [`src${s}`, section, SOURCE_KIND[section], `Source ${s}`, `https://s${s}.example/feed`, 'RSS', cat]) });
  }
  // Some people confirmed at some sources.
  for (let n = 0; n < 300; n += 1) {
    db.exec({ sql: "INSERT INTO PersonIdentities (Key, PersonID, Kind, Value, SourceID, Answer) VALUES (?, ?, 'Byline', ?, ?, 'Yes')",
      bind: [`id${n}`, people[n], `person ${n}`, pick(sources).id] });
  }
  const itemSql = 'INSERT INTO Items (Key, SourceID, Section, Kind, Title, Author, URL, URLKey, PublishedAt, ReadAt, FavoritedAt, DoneAt, StoryHash, TrashedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)';
  const urls = [];
  for (let n = 0; n < ITEMS; n += 1) {
    const src = pick(sources);
    const when = NOW - Math.floor(rand() * 730 * DAY);
    const url = `https://s${src.id}.example/${n}`;
    const read = rand() < 0.7 ? when + DAY : null;
    const fav = rand() < 0.02 ? when + DAY : null;
    const id = ins(itemSql, [`i${n}`, src.id, src.section, KIND[src.section], words(6), rand() < 0.1 ? `Person ${Math.floor(rand() * 300)}` : `Writer ${Math.floor(rand() * 5000)}`,
      url, urlKey(url), when, read, fav, fav && rand() < 0.3 ? when + 2 * DAY : null, rand() < 0.03 ? Math.floor(rand() * 2000) : null, rand() < 0.01 ? NOW - 40 * DAY : null]);
    const links = urls.length && rand() < 0.15 ? JSON.stringify([urlKey(pick(urls)), urlKey(pick(urls))]) : null;
    db.exec({ sql: 'INSERT INTO ItemBodies (ItemID, ExternalID, Summary, Content, Links) VALUES (?, ?, ?, ?, ?)',
      bind: [id, `e${n}`, `<p>${words(30)}</p>`, `<p>${words(120)}</p>`, links] });
    if (src.section === 'Events') db.exec({ sql: 'INSERT INTO EventDetails (ItemID, StartsAt, Place) VALUES (?, ?, ?)', bind: [id, when + 14 * DAY, 'A place'] });
    else if (src.section === 'Forums') db.exec({ sql: 'INSERT INTO ThreadDetails (ItemID, Replies, LastActivityAt) VALUES (?, ?, ?)', bind: [id, Math.floor(rand() * 200), when] });
    else if (src.section === 'Social') db.exec({ sql: 'INSERT INTO PostDetails (ItemID, Network, Account) VALUES (?, ?, ?)', bind: [id, 'Mastodon', `@a${src.id}@example.social`] });
    else if (src.section === 'Podcasts') db.exec({ sql: 'INSERT INTO EpisodeDetails (ItemID, AudioURL, DurationSeconds) VALUES (?, ?, ?)', bind: [id, `${url}.mp3`, 3600] });
    else if (src.section === 'Videos') db.exec({ sql: 'INSERT INTO VideoDetails (ItemID, Platform, VideoID) VALUES (?, ?, ?)', bind: [id, 'YouTube', `v${n}`] });
    else db.exec({ sql: 'INSERT INTO ArticleDetails (ItemID, WordCount) VALUES (?, ?)', bind: [id, 900] });
    if (rand() < 0.2) db.exec({ sql: 'INSERT OR IGNORE INTO ItemTags (ItemID, TagID) VALUES (?, ?)', bind: [id, pick(tags)] });
    if (rand() < 0.03) db.exec({ sql: 'INSERT INTO Moments (Key, Kind, ItemID, Quote) VALUES (?, ?, ?, ?)', bind: [`m${n}`, 'Highlight', id, words(12)] });
    if (rand() < 0.02) db.exec({ sql: 'INSERT INTO Tasks (Key, Title, FromItemID, DueAt) VALUES (?, ?, ?, ?)', bind: [`t${n}`, words(4), id, NOW + Math.floor(rand() * 30) * DAY] });
    if (n % 50 === 0) urls.push(url);
  }
  db.exec('COMMIT');
  return { sources, cats, allSubs, tags, people, urls };
}
