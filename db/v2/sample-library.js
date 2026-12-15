// A sample library on schema version 2, for measurements and tests: categories and
// subcategories, tags, people, sources in every section, and items with their text,
// details, links, tags, notes and tasks, written straight into the tables (the triggers
// keep totals and search as they go). Seeded, so every build is the same. With
// everything (Quality step 2), the sections built since are filled too: projects with
// their tasks, a journal with links, followed people, shows with their episodes, and
// movies on a watchlist.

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
 * @param {{ items?: number, sources?: number, everything?: boolean }} [options]
 * @returns {{ sources: { section: string, cat: number | null, id: number }[], cats: { id: number, subs: number[] }[], allSubs: number[], tags: number[], people: number[], urls: string[] }}
 */
export function buildLibrary(db, { items: ITEMS = 1000, sources: SOURCES = Math.max(10, Math.min(1000, Math.round(ITEMS / 100))), everything = false } = {}) {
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
    sources.push({ section, cat, id: ins('INSERT INTO Feeds (Key, Section, SourceKind, Name, FeedURL, FeedFormat, CategoryID) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [`src${s}`, section, SOURCE_KIND[section], `Source ${s}`, `https://s${s}.example/feed`, 'RSS', cat]) });
  }
  // Some people confirmed at some sources.
  for (let n = 0; n < 300; n += 1) {
    db.exec({ sql: "INSERT INTO PersonIdentities (Key, PersonID, Kind, Value, FeedID, Answer) VALUES (?, ?, 'Byline', ?, ?, 'Yes')",
      bind: [`id${n}`, people[n], `person ${n}`, pick(sources).id] });
  }
  // Fetched an hour after it was published, as a feed checked hourly would be.
  const itemSql = 'INSERT INTO Posts (Key, FeedID, Section, Kind, Name, AuthorName, PostURL, URLKey, PublishedAt, ReadAt, FavoritedAt, DoneAt, StoryHash, TrashedAt, CreatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?9 + 3600000)';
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
    db.exec({ sql: 'INSERT INTO PostBodies (PostID, ExternalID, Summary, Content, Links) VALUES (?, ?, ?, ?, ?)',
      bind: [id, `e${n}`, `<p>${words(30)}</p>`, `<p>${words(120)}</p>`, links] });
    if (src.section === 'Events') db.exec({ sql: 'INSERT INTO EventDetails (PostID, StartsAt, Place) VALUES (?, ?, ?)', bind: [id, when + 14 * DAY, 'A place'] });
    else if (src.section === 'Forums') db.exec({ sql: 'INSERT INTO ThreadDetails (PostID, Replies, LastActivityAt) VALUES (?, ?, ?)', bind: [id, Math.floor(rand() * 200), when] });
    else if (src.section === 'Social') db.exec({ sql: 'INSERT INTO PostDetails (PostID, Network, Account) VALUES (?, ?, ?)', bind: [id, 'Mastodon', `@a${src.id}@example.social`] });
    else if (src.section === 'Podcasts') db.exec({ sql: 'INSERT INTO EpisodeDetails (PostID, AudioURL, DurationSeconds) VALUES (?, ?, ?)', bind: [id, `${url}.mp3`, 3600] });
    else if (src.section === 'Videos') db.exec({ sql: 'INSERT INTO VideoDetails (PostID, Platform, VideoID) VALUES (?, ?, ?)', bind: [id, 'YouTube', `v${n}`] });
    else db.exec({ sql: 'INSERT INTO ArticleDetails (PostID, WordCount) VALUES (?, ?)', bind: [id, 900] });
    if (rand() < 0.2) db.exec({ sql: 'INSERT OR IGNORE INTO PostTags (PostID, TagID) VALUES (?, ?)', bind: [id, pick(tags)] });
    if (rand() < 0.03) db.exec({ sql: 'INSERT INTO Highlights (Key, Kind, PostID, Quote) VALUES (?, ?, ?, ?)', bind: [`m${n}`, 'Highlight', id, words(12)] });
    if (rand() < 0.02) db.exec({ sql: 'INSERT INTO Tasks (Key, Title, FromItemID, DueAt) VALUES (?, ?, ?, ?)', bind: [`t${n}`, words(4), id, NOW + Math.floor(rand() * 30) * DAY] });
    if (n % 50 === 0) urls.push(url);
  }
  if (everything) {
    // Projects, each with some of the tasks.
    const projects = Array.from({ length: 40 }, (_, n) => ins('INSERT INTO Projects (Key, Name, Status, DueAt) VALUES (?, ?, ?, ?)', [`pr${n}`, `Project ${n}`, n % 5 ? 'Active' : 'Done', NOW + n * DAY]));
    db.exec({ sql: `UPDATE Tasks SET ProjectID = (SELECT ID FROM Projects WHERE Key = 'pr' || (Tasks.ID % 40)) WHERE ID % 3 = 0` });
    // A journal: an entry most days for three years, some linked to items.
    for (let n = 0; n < Math.min(2000, ITEMS / 20); n += 1) {
      const day = new Date(NOW - n * DAY).toISOString().slice(0, 10);
      const e = ins('INSERT INTO JournalEntries (Key, Title, Body, EntryDate, Status) VALUES (?, ?, ?, ?, ?)', [`j${n}`, rand() < 0.5 ? words(4) : null, words(80), day, rand() < 0.1 ? 'Draft' : 'Final']);
      if (rand() < 0.3) db.exec({ sql: "INSERT OR IGNORE INTO JournalLinks (Key, EntryID, TargetTable, TargetKey) VALUES (?, ?, 'Posts', ?)", bind: [`jl${n}`, e, `i${Math.floor(rand() * ITEMS)}`] });
    }
    // People you follow.
    db.exec({ sql: `UPDATE People SET FollowedAt = ${NOW} WHERE ID % 10 = 0` });
    // Shows you follow, with their episodes; movies on the watchlist, some watched.
    for (let n = 0; n < 30; n += 1) {
      const show = ins("INSERT INTO Feeds (Key, Section, SourceKind, Name, FeedURL, FeedFormat, Platform, PlatformID) VALUES (?, 'Videos', 'Series', ?, ?, 'API', 'TMDB', ?)",
        [`show${n}`, `Show ${n}`, `https://www.themoviedb.org/tv/${n + 1}`, `tv/${n + 1}`]);
      for (let e = 1; e <= 40; e += 1) {
        const season = Math.ceil(e / 10);
        const id = ins(itemSql, [`ep${n}-${e}`, show, 'Videos', 'Episode', `Episode ${e}`, `Show ${n}`, `https://www.themoviedb.org/tv/${n + 1}/season/${season}/episode/${e}`, null,
          NOW - (40 - e) * 7 * DAY, e < 30 ? NOW : null, null, null, null, null]);
        db.exec({ sql: "INSERT INTO PostBodies (PostID, ExternalID) VALUES (?, ?)", bind: [id, `s${season}e${e}`] });
        db.exec({ sql: "INSERT INTO VideoDetails (PostID, Platform, VideoID, DurationSeconds, Playlist) VALUES (?, 'TMDB', ?, 2700, ?)", bind: [id, `tv/${n + 1}/${season}/${e}`, `Season ${season}`] });
      }
    }
    for (let n = 0; n < 500; n += 1) {
      const listed = rand() < 0.6;
      const id = ins(itemSql, [`mv${n}`, null, 'Videos', n % 20 ? 'Movie' : 'Special', `Movie ${n}`, null, `https://www.themoviedb.org/movie/${n + 1}`, null,
        NOW - Math.floor(rand() * 3000) * DAY, listed ? null : NOW, listed ? NOW : null, null, null, null]);
      db.exec({ sql: 'INSERT INTO PostBodies (PostID, ExternalID) VALUES (?, ?)', bind: [id, `tmdb:movie/${n + 1}`] });
      db.exec({ sql: "INSERT INTO VideoDetails (PostID, Platform, VideoID, DurationSeconds) VALUES (?, 'TMDB', ?, 6000)", bind: [id, `movie/${n + 1}`] });
    }
    void projects;
  }
  db.exec('COMMIT');
  return { sources, cats, allSubs, tags, people, urls };
}
