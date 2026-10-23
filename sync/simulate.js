// Randomized runs of several devices sharing one library, to show that the merge rules
// always end in the same place (docs/sync.md, "How it was proven").
//   npm run simulate:sync              300 runs of 400 steps
//   RUNS=20 SEED=5 STEPS=1500 npm run simulate:sync
//
// Each run: 2 to 5 devices with clocks up to two hours wrong make random changes of every
// kind the app makes: subscribing, fetching posts (often the same ones on two devices),
// reading, filing, tagging, queueing, renaming, moving and deleting categories, tags,
// posts and feeds, editing posts added by hand, and settings. They exchange changes in
// random pieces, late, sometimes twice; new devices join from a copy of another's
// library; old stamps are pruned. At the end, with everything delivered:
//   - every device's library matches every other's,
//   - and matches a new device that applies every change in a different order,
//   - running totals match a full recount, the search index matches the posts, every
//     link points somewhere real, and nothing is left waiting.

import { sqlite, totalsMismatches, rebuildTotals } from '../db/testing.js';
import { registerPlainText } from '../db/plain-text.js';
import { encode } from './hlc.js';
import { makeDevice } from './testing.js';

const URLS = Array.from({ length: 6 }, (_, i) => `https://site${i}.example/feed`);
const CATEGORY_NAMES = ['Technology', 'Travel', 'Health', 'Food'];
const SUB_NAMES = ['Networking', 'Security', 'Lodging'];
const TAG_NAMES = ['To-Do', 'News', 'Opinion', 'How-To'];
const TYPES = ['Blog', 'Podcast', 'YouTube', 'Forum', 'Software', 'Calendar'];
const MINUTE = 60_000;

function random(seed) {
  let s = seed >>> 0;
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
  const int = (n) => Math.floor(next() * n);
  return { next, int, pick: (list) => list[int(list.length)], chance: (p) => next() < p, id: () => int(36 ** 6).toString(36) };
}

const keys = (d, sql, bind) => d.db.selectValues(sql, bind);
const known = (d, t, k) => d.db.selectValue("SELECT count(*) FROM SyncClock WHERE TableName = ? AND Key = ? AND Field IN ('', '~')", [t, k]) > 0;
const dead = (d, t, k) => d.db.selectValue("SELECT count(*) FROM SyncClock WHERE TableName = ? AND Key = ? AND Field = '~'", [t, k]) > 0;
const exists = (d, t, k) => d.merger.idOf(t, k) != null;
const held = (d, t, k) => d.db.selectValue('SELECT count(*) FROM SyncHeld WHERE TableName = ? AND Key = ?', [t, k]) > 0;

// One random change on device d, of the kinds the app makes, on rows d can see.
function act(d, r, stats) {
  const feeds = keys(d, 'SELECT Key FROM Feeds');
  const posts = keys(d, 'SELECT Key FROM Posts');
  const cats = keys(d, "SELECT Key FROM Categories WHERE CategoryLevel = 'Category'");
  const subs = keys(d, "SELECT Key FROM Categories WHERE CategoryLevel = 'Subcategory'");
  const allCats = keys(d, 'SELECT Key FROM Categories');
  const tags = keys(d, 'SELECT Key FROM Tags');
  const roll = r.int(100);
  const did = (what) => { stats[what] = (stats[what] ?? 0) + 1; };

  if (roll < 8 || !feeds.length) {
    const i = r.int(URLS.length);
    if (d.db.selectValue('SELECT count(*) FROM Feeds WHERE FeedURL = ?', [URLS[i]])) return;
    // The key comes from the address, unless that feed was deleted: then a new one.
    const k = dead(d, 'Feeds', `F${i}`) || held(d, 'Feeds', `F${i}`) ? `F${i}-${r.id()}` : `F${i}`;
    d.put('Feeds', k, { FeedType: r.pick(TYPES), Name: `Feed ${i}`, FeedURL: URLS[i], FeedFormat: 'RSS', CategoryID: cats.length && r.chance(0.5) ? r.pick(cats) : null });
    did('subscribe');
  } else if (roll < 26) {
    // Fetching: items get the same key on every device, so two devices often add the same post.
    const f = r.pick(feeds);
    const filing = d.db.selectValue('SELECT c.Key FROM Feeds f LEFT JOIN Categories c ON c.ID = f.CategoryID WHERE f.Key = ?', [f]);
    for (let n = 1 + r.int(4); n > 0; n -= 1) {
      const item = r.int(20);
      const k = `${f}.${item}`;
      if (known(d, 'Posts', k) || exists(d, 'Posts', k) || held(d, 'Posts', k)) continue; // only new items are processed
      d.put('Posts', k, {
        FeedID: f, PostType: 'Article', Name: `Item ${item} of ${f}`, PublishedAt: 1_000_000 + item, 'PostBodies.ExternalID': `guid-${item}`,
        'PostBodies.Content': `<p>Text of item ${item} cafe</p>`, CategoryID: filing, FiledBy: filing ? 'Feed' : null,
      });
      did('fetch');
    }
  } else if (roll < 34 && posts.length) {
    d.set('Posts', r.pick(posts), { ReadAt: r.chance(0.7) ? 1_000 + r.int(1000) : null }); did('read');
  } else if (roll < 37 && feeds.length) {
    const f = r.pick(feeds);
    const ks = keys(d, 'SELECT p.Key FROM Posts p JOIN Feeds f ON f.ID = p.FeedID WHERE f.Key = ? AND p.ReadAt IS NULL', [f]);
    if (ks.length) { d.set('Posts', ks, { ReadAt: 5_000 }); did('mark many read'); }
  } else if (roll < 42 && posts.length) {
    const k = r.pick(posts);
    const which = r.int(6);
    if (which === 0) d.set('Posts', k, { FavoritedAt: r.chance(0.5) ? 7 : null });
    else if (which === 1) d.set('Posts', k, { SavedAt: r.chance(0.5) ? 8 : null });
    else if (which === 2) for (let n = 1 + r.int(4); n > 0; n -= 1) d.set('Posts', k, { PlaybackPosition: r.int(3000) }); // listening
    else if (which === 3) d.set('Posts', k, { Mark: r.pick([null, 'Muted', 'Watched']) });
    else if (which === 4) d.set('Posts', k, { 'PostBodies.FullContent': `<p>Whole article ${r.id()}</p>`, WordCount: r.int(4000) });
    else d.set('Posts', k, { 'PostBodies.Notes': `<p>note ${r.id()}</p>` });
    did('post change');
  } else if (roll < 48 && posts.length) {
    d.set('Posts', r.pick(posts), { CategoryID: allCats.length && r.chance(0.8) ? r.pick(allCats) : null, FiledBy: 'You' }); did('file');
  } else if (roll < 53) {
    // Categories: keys from parent and name, so two devices making the same one merge.
    const level = r.int(3);
    if (level === 0) {
      const name = r.pick(CATEGORY_NAMES);
      let k = `C:${name}`;
      if (exists(d, 'Categories', k)) return;
      if (dead(d, 'Categories', k) || held(d, 'Categories', k)) k = `${k}-${r.id()}`;
      d.put('Categories', k, { CategoryLevel: 'Category', Name: name, Position: r.id() });
    } else {
      const parents = level === 1 ? cats : subs;
      if (!parents.length) return;
      const parent = r.pick(parents);
      const name = r.pick(SUB_NAMES);
      let k = `${parent}/${name}`;
      if (exists(d, 'Categories', k)) return;
      if (dead(d, 'Categories', k) || held(d, 'Categories', k) || known(d, 'Categories', k)) k = `${k}-${r.id()}`;
      d.put('Categories', k, { CategoryLevel: level === 1 ? 'Subcategory' : 'Topic', Name: name, ParentID: parent, Position: r.id() });
    }
    did('category');
  } else if (roll < 56 && allCats.length) {
    const k = r.pick(allCats);
    const which = r.int(3);
    if (which === 0) d.set('Categories', k, { Name: `Renamed ${r.id()}` });
    else if (which === 1) d.set('Categories', k, { Color: `#${r.int(0xffffff).toString(16).padStart(6, '0')}` });
    else {
      const level = d.db.selectValue('SELECT CategoryLevel FROM Categories WHERE Key = ?', [k]);
      const options = level === 'Subcategory' ? cats : level === 'Topic' ? subs : [];
      if (options.length) d.set('Categories', k, { ParentID: r.pick(options) });
    }
    did('category change');
  } else if (roll < 59 && allCats.length) {
    d.del('Categories', r.pick(allCats)); did('delete category');
  } else if (roll < 62) {
    const name = r.pick(TAG_NAMES);
    let k = `T:${name}`;
    if (exists(d, 'Tags', k)) { d.set('Tags', k, { Color: '#123456' }); return; }
    if (dead(d, 'Tags', k) || held(d, 'Tags', k)) k = `${k}-${r.id()}`;
    d.put('Tags', k, { Name: name, Position: r.id() }); did('tag');
  } else if (roll < 63 && tags.length) {
    d.del('Tags', r.pick(tags)); did('delete tag');
  } else if (roll < 70 && posts.length && tags.length) {
    // Tagging: created once, then switched on and off.
    const k = `${r.pick(posts)} ${r.pick(tags)}`;
    if (known(d, 'PostTags', k) || exists(d, 'PostTags', k) || held(d, 'PostTags', k)) d.set('PostTags', k, { present: r.chance(0.5) });
    else d.put('PostTags', k, {});
    did('tag a post');
  } else if (roll < 72 && feeds.length && tags.length) {
    const k = `${r.pick(feeds)} ${r.pick(tags)}`;
    if (known(d, 'FeedTags', k) || exists(d, 'FeedTags', k) || held(d, 'FeedTags', k)) d.set('FeedTags', k, { present: r.chance(0.5) });
    else d.put('FeedTags', k, {});
    did('tag a feed');
  } else if (roll < 75 && posts.length) {
    const k = r.pick(posts);
    if (known(d, 'UpNext', k) || exists(d, 'UpNext', k) || held(d, 'UpNext', k)) {
      if (r.chance(0.5)) d.set('UpNext', k, { present: r.chance(0.5) }); else d.set('UpNext', k, { Position: r.id() });
    } else d.put('UpNext', k, { Position: r.id() });
    did('up next');
  } else if (roll < 79 && posts.length) {
    d.del('Posts', r.pick(posts)); did('delete post');
  } else if (roll < 81 && feeds.length) {
    d.del('Feeds', r.pick(feeds)); did('delete feed');
  } else if (roll < 87 && feeds.length) {
    const k = r.pick(feeds);
    const which = r.int(4);
    if (which === 0) d.set('Feeds', k, { Status: r.pick(['Active', 'Paused', 'Unsubscribed']) });
    else if (which === 1) d.set('Feeds', k, { FeedType: r.pick(TYPES), TypeSource: 'You', TypeReason: null });
    else if (which === 2) d.set('Feeds', k, { Name: `Feed ${r.id()}` });
    else d.set('Feeds', k, { CategoryID: allCats.length ? r.pick(allCats) : null });
    did('feed change');
  } else if (roll < 91) {
    const hand = keys(d, 'SELECT Key FROM Posts WHERE FeedID IS NULL');
    if (hand.length && r.chance(0.5)) {
      const k = r.pick(hand);
      if (r.chance(0.5)) d.set('Posts', k, { Name: `Edited ${r.id()}`, AuthorName: 'Me' });
      else d.set('Posts', k, { PostType: r.pick(['Article', 'Video', 'Podcast']) });
    } else {
      d.put('Posts', `H${r.id()}`, { FeedID: null, PostType: 'Article', Name: 'Saved by hand', PublishedAt: 2_000_000, 'PostBodies.ExternalID': 'https://saved.example/page', SavedAt: 9 });
    }
    did('post by hand');
  } else if (roll < 95) {
    const k = r.pick(['posts_per_page', 'theme', 'feed_fetch_interval_minutes']);
    const value = JSON.stringify(r.pick([null, 100, 200, 'Paper', 'Midnight', 30]));
    if (exists(d, 'Settings', k) || known(d, 'Settings', k)) d.set('Settings', k, { SettingValue: value });
    else d.put('Settings', k, { SettingValue: value });
    did('setting');
  } else {
    const rules = keys(d, 'SELECT Key FROM Rules');
    if (rules.length && r.chance(0.5)) {
      if (r.chance(0.3)) d.del('Rules', r.pick(rules)); else d.set('Rules', r.pick(rules), { IsEnabled: r.int(2) });
    } else {
      d.put('Rules', `R${r.id()}`, { Name: 'Mute', Conditions: JSON.stringify([{ field: 'title', op: 'contains', value: 'x' }]), Actions: JSON.stringify([{ mark: 'Muted' }]) });
    }
    did('rule');
  }
}

/* ------------------------------------------------------------------ devices joining from a copy */

async function joinFromCopy(source, n, now) {
  const sqlite3 = await sqlite();
  const { capi, wasm } = sqlite3;
  const bytes = capi.sqlite3_js_db_export(source.db.pointer);
  const db = new sqlite3.oo1.DB(':memory:');
  const p = wasm.allocFromTypedArray(bytes);
  capi.sqlite3_deserialize(db.pointer, 'main', p, bytes.byteLength, bytes.byteLength,
    capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE);
  db.exec('PRAGMA foreign_keys = ON');
  registerPlainText(db);
  // What a snapshot leaves out, rebuilt here: this device's own state, totals, search.
  db.exec(`DELETE FROM SyncOutbox; DELETE FROM SyncState;
    INSERT INTO PostSearch (PostSearch) VALUES ('delete-all');
    INSERT INTO PostSearch (rowid, Name, Summary, Content)
      SELECT p.ID, p.Name, plain_text(b.Summary), plain_text(coalesce(b.FullContent, b.Content)) FROM Posts p JOIN PostBodies b ON b.PostID = p.ID;`);
  rebuildTotals(db);
  const d = await makeDevice(n, { now, db, clockState: source.clock.state() });
  d.applied = new Map(source.applied);
  d.applied.set(source.n, source.log.length);
  return d;
}

// The first few rows that differ between two libraries, for finding a failure.
function difference(a, b) {
  const out = [];
  for (const t of Object.keys(a)) {
    const ra = new Map(a[t].map((x) => [x.key, x]));
    const rb = new Map(b[t].map((x) => [x.key, x]));
    for (const k of new Set([...ra.keys(), ...rb.keys()])) {
      const x = ra.get(k); const y = rb.get(k);
      if (!x || !y) { out.push(`${t} ${k} only on ${x ? 'device' : 'replay'}`); continue; }
      for (const c of Object.keys(x)) if (JSON.stringify(x[c]) !== JSON.stringify(y[c])) out.push(`${t} ${k}.${c}: ${JSON.stringify(x[c])} vs ${JSON.stringify(y[c])}`);
    }
  }
  return out.slice(0, 6).join(' | ');
}

/* ------------------------------------------------------------------ one run */

export async function run(seed, { steps = 400 } = {}) {
  const r = random(seed);
  let t = Date.UTC(2026, 9, 1);
  const offsets = [];
  const clockFor = (n) => () => t + offsets[n];
  const devices = [];
  const add = async (n, from) => {
    offsets[n] = Math.round((r.next() * 2 - 1) * 120 * MINUTE);
    const d = from ? await joinFromCopy(from, n, clockFor(n)) : await makeDevice(n, { now: clockFor(n) });
    d.applied ??= new Map();
    devices.push(d);
    return d;
  };
  const initial = 2 + r.int(4);
  for (let n = 0; n < initial; n += 1) await add(n);
  const stats = { joins: 0, prunes: 0, duplicates: 0, changes: 0 };

  // d applies the next piece of src's changes it hasn't applied yet (or, now and then,
  // some it has: applying a change twice must do nothing).
  const pull = (d, src, all = false) => {
    const from = d.applied.get(src.n) ?? 0;
    if (from >= src.log.length) return;
    const to = all ? src.log.length : from + 1 + r.int(Math.min(25, src.log.length - from));
    const start = !all && from > 0 && r.chance(0.05) ? Math.max(0, from - 3) : from;
    if (start < from) stats.duplicates += 1;
    d.receive(src.log.slice(start, to));
    d.applied.set(src.n, to);
    src.sent = Math.max(src.sent, to); // once received anywhere, a change can't be replaced
  };

  for (let step = 0; step < steps; step += 1) {
    t += r.int(5 * MINUTE);
    const d = r.pick(devices);
    const roll = r.next();
    if (roll < 0.6) {
      act(d, r, stats);
    } else if (roll < 0.95) {
      const src = r.pick(devices);
      if (src !== d) pull(d, src);
    } else if (roll < 0.97 && devices.length < 6) {
      await add(devices.length, r.pick(devices));
      stats.joins += 1;
    } else {
      // Everything older than every device's next stamp and every undelivered change.
      let horizon = null;
      for (const dev of devices) {
        const own = encode(dev.clock.ms, dev.clock.counter, '');
        horizon = horizon == null || own < horizon ? own : horizon;
        for (const src of devices) {
          const next = src.log[dev.applied.get(src.n) ?? 0];
          if (src !== dev && next && next.h < horizon) horizon = next.h;
        }
      }
      if (!process.env.NOPRUNE) for (const dev of devices) dev.merger.prune(horizon);
      stats.prunes += 1;
    }
  }

  // Deliver everything, in random order.
  for (let round = 0; round < 3; round += 1) {
    for (const d of [...devices].sort(() => r.next() - 0.5)) for (const src of devices) if (src !== d) pull(d, src, true);
  }
  // A device that has seen nothing applies every log, interleaved at random.
  const fresh = await makeDevice(31, { now: clockFor(0) });
  const cursors = devices.map(() => 0);
  for (;;) {
    const open = devices.map((dev, i) => i).filter((i) => cursors[i] < devices[i].log.length);
    if (!open.length) break;
    const i = r.pick(open);
    const n = 1 + r.int(10);
    fresh.receive(devices[i].log.slice(cursors[i], cursors[i] + n));
    cursors[i] += n;
  }

  stats.changes = devices.reduce((s, d) => s + d.log.length, 0);
  stats.coalesced = devices.reduce((s, d) => s + (d.coalesced ?? 0), 0);
  const problems = [];
  const freshDump = fresh.dump();
  const reference = JSON.stringify(freshDump);
  for (const d of [...devices, fresh]) {
    const dump = d.dump();
    if (JSON.stringify(dump) !== reference) problems.push(`device ${d.n} differs from a fresh replay${process.env.DEBUG ? `: ${difference(dump, freshDump)}` : ''}`);
    const totals = totalsMismatches(d.db);
    if (totals.length) problems.push(`device ${d.n}: ${totals.length} running totals wrong`);
    const searchRows = d.db.selectValue('SELECT count(*) FROM PostSearch');
    const posts = d.db.selectValue('SELECT count(*) FROM Posts');
    if (searchRows !== posts) problems.push(`device ${d.n}: search index has ${searchRows} rows for ${posts} posts`);
    if (d.db.selectValues('PRAGMA foreign_key_check').length) problems.push(`device ${d.n}: broken links`);
    const waiting = d.db.selectValue('SELECT count(*) FROM SyncWaiting') + d.db.selectValue("SELECT count(*) FROM SyncHeld WHERE Reason = 'parent'");
    if (waiting) problems.push(`device ${d.n}: ${waiting} rows still waiting`);
  }
  // What Seymour promises: deleted posts and feeds never come back, no post outlives its
  // feed, and every tag is on a post and tag that exist.
  const allChanges = devices.flatMap((d) => d.log);
  const deleted = (t) => new Set(allChanges.filter((c) => c.t === t && c.o === 'del').flatMap((c) => c.ks ?? [c.k]));
  const lib = freshDump;
  const posts = new Set(lib.Posts.map((p) => p.key));
  const feedsNow = new Set(lib.Feeds.map((f) => f.key));
  const deletedPosts = deleted('Posts');
  const deletedFeeds = deleted('Feeds');
  for (const p of lib.Posts) {
    if (deletedPosts.has(p.key)) problems.push(`deleted post ${p.key} came back`);
    if (p.FeedID != null && (!feedsNow.has(p.FeedID) || deletedFeeds.has(p.FeedID))) problems.push(`post ${p.key} outlived its feed ${p.FeedID}`);
  }
  for (const f of lib.Feeds) if (deletedFeeds.has(f.key)) problems.push(`deleted feed ${f.key} came back`);
  for (const pt of lib.PostTags) if (!posts.has(pt.key.split(' ')[0])) problems.push(`tag on missing post ${pt.key}`);
  const rules = {};
  for (const d of [...devices, fresh]) for (const [k, v] of Object.entries(d.merger.stats)) rules[k] = (rules[k] ?? 0) + v;
  const summary = {
    seed, devices: devices.length, ...stats, rules,
    posts: fresh.db.selectValue('SELECT count(*) FROM Posts'), categories: fresh.db.selectValue('SELECT count(*) FROM Categories'),
    tagged: fresh.db.selectValue('SELECT count(*) FROM PostTags'),
  };
  for (const d of [...devices, fresh]) d.close();
  return { ok: problems.length === 0, problems, summary, reference: problems.length ? reference : null };
}

/* ------------------------------------------------------------------ many runs */

if (import.meta.url === `file://${process.argv[1]}`) {
  const runs = Number(process.env.RUNS || 300);
  const first = Number(process.env.SEED || 1);
  const totals = { runs: 0, changes: 0, joins: 0, prunes: 0, duplicates: 0, coalesced: 0, failed: 0 };
  const rules = {};
  const t0 = performance.now();
  for (let seed = first; seed < first + runs; seed += 1) {
    const res = await run(seed, { steps: Number(process.env.STEPS || 400) });
    totals.runs += 1;
    for (const k of ['changes', 'joins', 'prunes', 'duplicates', 'coalesced']) totals[k] += res.summary[k];
    for (const [k, v] of Object.entries(res.summary.rules)) rules[k] = (rules[k] ?? 0) + v;
    if (!res.ok) { totals.failed += 1; console.log(`seed ${seed}:`, res.problems.join('; ')); }
  }
  console.log(`${totals.runs} runs, ${totals.changes.toLocaleString()} changes, ${totals.joins} devices joined from a copy, ${totals.prunes} prunes, ${totals.duplicates} repeated deliveries, ${totals.coalesced.toLocaleString()} unsent playback positions replaced: ${totals.failed} failed (${((performance.now() - t0) / 1000).toFixed(0)} s)`);
  console.log('Rules applied across all devices:', Object.entries(rules).map(([k, v]) => `${k} ${v.toLocaleString()}`).join(', '));
  process.exitCode = totals.failed ? 1 : 0;
}
