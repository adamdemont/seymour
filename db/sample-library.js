// A realistic library for measuring: 9 categories, 70 subcategories and 30 topics, 5
// tags, feeds of every type (some far busier than others), and items with about 2 KB of
// text whose words follow a natural spread; 1% of the items are in the Trash. The same seed always builds the same library.

export const NOW = Date.UTC(2026, 9, 23);
const DAY = 86_400_000;

let seed = 7;
const rand = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const int = (n) => Math.floor(rand() * n);
const pick = (list) => list[int(list.length)];
// Text with a realistic spread of words: a 20,000-word made-up vocabulary where the nth
// most common word turns up about 1/n as often (Zipf's law), plus real words at known
// rates for the searches.
const SYLLABLES = ['ka', 'lo', 'mi', 'ne', 'ru', 'sa', 'te', 'vo', 'pi', 'da', 're', 'ben', 'tor', 'lan', 'mis', 'gor', 'fel', 'dun', 'ari', 'que'];
export const VOCAB = Array.from({ length: 20_000 }, (_, i) => {
  let w = ''; let n = i;
  do { w += SYLLABLES[n % SYLLABLES.length]; n = Math.floor(n / SYLLABLES.length); } while (n > 0);
  return w;
});
const CUMULATIVE = [];
VOCAB.reduce((sum, _, r) => { CUMULATIVE.push(sum + 1 / (r + 1)); return sum + 1 / (r + 1); }, 0);
function zipfWord() {
  const x = rand() * CUMULATIVE[CUMULATIVE.length - 1];
  let lo = 0; let hi = CUMULATIVE.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (CUMULATIVE[mid] < x) lo = mid + 1; else hi = mid; }
  return VOCAB[lo];
}
export const words = (n) => Array.from({ length: n }, zipfWord).join(' ');
const SPRINKLE = [['podcast', 0.10], ['security', 0.08], ['garden', 0.05], ['open source', 0.03], ['recipe', 0.02], ['Zürich', 0.01], ['jalapeño', 0.005]];
export function body(n) {
  const out = words(n).split(' ');
  for (const [w, p] of SPRINKLE) if (rand() < p) out.splice(int(out.length), 0, w);
  return out.join(' ');
}
const title = () => words(4 + int(8)) + (rand() < 0.03 ? ' election' : '');

const TYPES = [['Blogs', 0.4], ['Video', 0.18], ['Podcasts', 0.1], ['Forums', 0.08], ['Social', 0.08], ['Software', 0.05],
  ['Calendars', 0.03], ['Papers', 0.02], ['Alerts', 0.01], ['Status', 0.01], ['Images', 0.01], ['Books', 0.01],
  ['Collections', 0.01], ['Recipes', 0.01]];
function feedType() { let r = rand(); for (const [t, w] of TYPES) { if ((r -= w) < 0) return t; } return 'Blogs'; }

export function buildLibrary(db, { items: ITEMS = 100_000, feeds: FEEDS = 1_000, unread: UNREAD = 0.3, seed: start = 7 } = {}) {
  seed = start;
  const t0 = performance.now();
  const cats = [];
  db.transaction(() => {
    // 9 categories, 70 subcategories, 30 topics, 5 tags.
    for (let c = 0; c < 9; c += 1) {
      db.exec({ sql: "INSERT INTO Categories (Key, CategoryLevel, Name) VALUES (?, 'Category', ?)", bind: [`c${c}`, `Category ${c}`] });
      const cid = db.selectValue('SELECT last_insert_rowid()');
      const branch = { id: cid, subs: [] };
      for (let s = 0; s < (c < 7 ? 8 : 7); s += 1) {
        db.exec({ sql: "INSERT INTO Categories (Key, ParentID, CategoryLevel, Name) VALUES (?, ?, 'Subcategory', ?)", bind: [`c${c}s${s}`, cid, `Sub ${c}.${s}`] });
        const sid = db.selectValue('SELECT last_insert_rowid()');
        const sub = { id: sid, topics: [] };
        if (s < 3 && c < 5) {
          for (let t = 0; t < 2; t += 1) {
            db.exec({ sql: "INSERT INTO Categories (Key, ParentID, CategoryLevel, Name) VALUES (?, ?, 'Topic', ?)", bind: [`c${c}s${s}t${t}`, sid, `Topic ${c}.${s}.${t}`] });
            sub.topics.push(db.selectValue('SELECT last_insert_rowid()'));
          }
        }
        branch.subs.push(sub);
      }
      cats.push(branch);
    }
    for (let t = 0; t < 5; t += 1) db.exec({ sql: 'INSERT INTO Tags (Key, Name) VALUES (?, ?)', bind: [`t${t}`, `Tag ${t}`] });

    const filing = () => {
      const branch = pick(cats); const r = rand();
      if (r < 0.1) return null;
      if (r < 0.2) return branch.id;
      const sub = pick(branch.subs);
      return r < 0.8 || !sub.topics.length ? sub.id : pick(sub.topics);
    };
    const feeds = [];
    const addFeed = db.prepare(`INSERT INTO Feeds (Key, FeedType, Name, FeedURL, FeedFormat, CategoryID) VALUES (?, ?, ?, ?, 'RSS', ?)`);
    for (let f = 0; f < FEEDS; f += 1) {
      const type = feedType();
      addFeed.bind([`f${f}`, type, `Feed ${f}`, `https://site${f}.example/feed`, filing()]).stepReset();
      feeds.push({ id: db.selectValue('SELECT last_insert_rowid()'), type, category: db.selectValue('SELECT CategoryID FROM Feeds WHERE ID = last_insert_rowid()') });
    }
    addFeed.finalize();

    // Some feeds post far more than others.
    const busy = feeds.map((f) => ({ f, w: rand() ** 3 }));
    const total = busy.reduce((s, b) => s + b.w, 0);
    const feedFor = () => { let r = rand() * total; for (const b of busy) { if ((r -= b.w) < 0) return b.f; } return busy[0].f; };

    // Each item's type comes from its feed (the schema's triggers).
    const addItem = db.prepare(`INSERT INTO Items (Key, FeedID, Name, AuthorName, PublishedAt, StartTime, DurationSeconds,
      WordCount, StoryHash, TrackersRemoved, CategoryID, FiledBy, ReadAt, FavoritedAt, SavedAt, PlaybackPosition, Mark, TrashedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const addBody = db.prepare(`INSERT INTO ItemBodies (ItemID, ExternalID, ItemURL, Summary, Content, Notes) VALUES (?, ?, ?, ?, ?, ?)`);
    const addDate = db.prepare('INSERT INTO EventDates (ItemID, StartTime, EndTime) VALUES (?, ?, ?)');
    const addTag = db.prepare('INSERT OR IGNORE INTO ItemTags (ItemID, TagID) VALUES (?, ?)');
    const authors = Array.from({ length: 3000 }, (_, i) => `Author ${i}`);
    for (let p = 0; p < ITEMS; p += 1) {
      const feed = feedFor();
      const published = NOW - Math.floor(rand() ** 1.5 * 3 * 365 * DAY);
      const event = feed.type === 'Calendars';
      const start = event ? published + int(120) * DAY : null;
      const unread = rand() < UNREAD;
      const story = rand() < 0.05 ? 1_000_000 + int(2000) : p; // about 5% share a story
      addItem.bind([`p${p}`, feed.id, title(), pick(authors), published, start,
        feed.type === 'Podcasts' || feed.type === 'Video' ? 300 + int(5000) : null,
        200 + int(3000), story, int(3), rand() < 0.3 ? filing() : feed.category, 'Feed',
        unread ? null : published + int(5) * DAY, rand() < 0.02 ? published : null, rand() < 0.03 ? published : null,
        rand() < 0.002 ? 30 + int(1000) : null, rand() < 0.01 ? 'Muted' : null, rand() < 0.01 ? NOW - int(30) * DAY : null]).stepReset();
      const id = db.selectValue('SELECT last_insert_rowid()');
      addBody.bind([id, `guid-${p}`, `https://site.example/${p}`, words(30), `<p>${body(120)}</p><p>${body(120)}</p>`,
        rand() < 0.005 ? `<p>${words(20)}</p>` : null]).stepReset();
      if (event) {
        const repeats = rand() < 0.2 ? 10 : 1;
        for (let r = 0; r < repeats; r += 1) addDate.bind([id, start + r * 7 * DAY, start + r * 7 * DAY + 2 * 3600_000]).stepReset();
      }
      if (rand() < 0.05) addTag.bind([id, 1 + int(5)]).stepReset();
    }
    for (const s of [addItem, addBody, addDate, addTag]) s.finalize();
  });
  return { cats, ms: performance.now() - t0 };
}

