// Randomized runs of several devices sharing one library, to show that the merge rules
// always end in the same place (docs/sync.md, "How it was proven").
//   npm run simulate:sync              300 runs of 400 steps
//   RUNS=20 SEED=5 STEPS=1500 npm run simulate:sync
//
// Each run: 2 to 5 devices with clocks up to two hours wrong make random changes of every
// kind the app makes: subscribing, fetching items (often the same ones on two devices,
// and again when the feed changes them), reading, filing, tagging, queueing, giving items
// their own type, renaming, moving, trashing, restoring and deleting categories, tags,
// items and feeds, emptying the Trash, resubscribing (restoring deleted items, or
// starting fresh), tracking titles, editing items added by hand, and settings. They
// exchange changes in random pieces, late, sometimes twice; new devices join from a copy
// of another's library; old stamps are pruned. At the end, with everything delivered:
//   - every device's library matches every other's,
//   - and matches a new device that applies every change in a different order,
//   - running totals match a full recount, the search index matches the items, each
//     item's type and Trash state match its feed, every link points somewhere real, and
//     nothing is left waiting.

import { sqlite, totalsMismatches, rebuildTotals } from '../db/testing.js';
import { registerPlainText } from '../db/plain-text.js';
import { encode } from './hlc.js';
import { makeDevice } from './testing.js';

const URLS = Array.from({ length: 6 }, (_, i) => `https://site${i}.example/feed`);
const CATEGORY_NAMES = ['Technology', 'Travel', 'Health', 'Food'];
const SUB_NAMES = ['Networking', 'Security', 'Lodging'];
const TAG_NAMES = ['To-Do', 'News', 'Opinion', 'How-To'];
const TYPES = ['Blogs', 'Social', 'Forums', 'Images', 'Books', 'Podcasts', 'Video', 'Calendars', 'Alerts', 'Software', 'Status',
  'Papers', 'Collections', 'Recipes'];
const ITEM_TYPES = ['Article', 'Post', 'Discussion', 'Episode', 'Video', 'Event', 'Recipe'];
const TITLE_IDS = ['tv/95480', 'movie/603', 'book/OL45804W', 'game/1942'];
const MINUTE = 60_000;

export function random(seed) {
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
// The key after one deleted for good: keyFor.next in db/keys.js, readable here.
const next = (k) => `${k}+`;
// What the fetcher does (db/keys.js, itemKeyToFetch): the item's key, moving past deletes
// the feed has forgiven, or null if it stays deleted.
function itemKey(d, f, n) {
  const forgive = d.db.selectValue('SELECT ForgiveDeletesBefore FROM Feeds WHERE Key = ?', [f]);
  let k = `${f}.${n}`;
  for (let stamp = d.merger.deleteStamp('Items', k); stamp != null; stamp = d.merger.deleteStamp('Items', k)) {
    if (!forgive || !(stamp < forgive)) return null;
    k = next(k);
  }
  return k;
}
// An item as its feed sends it. The feed sometimes changes it later (version).
const fetched = (f, n, filing, version = 0) => ({
  FeedID: f, ContentType: n % 5 === 0 ? 'Episode' : null, Name: `Item ${n} of ${f}`, PublishedAt: 1_000_000 + n,
  EndTime: version ? 2_000_000 + version : null, 'ItemBodies.ExternalID': `guid-${n}`,
  'ItemBodies.Content': `<p>Text of item ${n} cafe${version ? ` version ${version}` : ''}</p>`, CategoryID: filing, FiledBy: filing ? 'Feed' : null,
});
const trash = (on, withKey = null) => ({ TrashedAt: on ? 4_000 : null, TrashedWith: on ? withKey : null });

// One random change on device d, of the kinds the app makes, on rows d can see. Also
// drives syncer.test.js's devices, which sync through a folder instead.
export function act(d, r, stats) {
  const feeds = keys(d, 'SELECT Key FROM Feeds');
  const items = keys(d, 'SELECT Key FROM Items');
  const cats = keys(d, "SELECT Key FROM Categories WHERE CategoryLevel = 'Category'");
  const subs = keys(d, "SELECT Key FROM Categories WHERE CategoryLevel = 'Subcategory'");
  const allCats = keys(d, 'SELECT Key FROM Categories');
  const tags = keys(d, 'SELECT Key FROM Tags');
  const roll = r.int(120);
  const did = (what) => { stats[what] = (stats[what] ?? 0) + 1; };

  if (roll < 8 || !feeds.length) {
    const i = r.int(URLS.length);
    if (d.db.selectValue('SELECT count(*) FROM Feeds WHERE FeedURL = ?', [URLS[i]])) return;
    // The key comes from the address, moving past any feed deleted for good
    // (db/keys.js, feedKeyToAdd), so two devices that resubscribe still make one feed.
    let k = `F${i}`;
    while (dead(d, 'Feeds', k)) k = next(k);
    if (known(d, 'Feeds', k)) return;
    d.put('Feeds', k, { FeedType: r.pick(TYPES), Name: `Feed ${i}`, FeedURL: URLS[i], FeedFormat: 'RSS', CategoryID: cats.length && r.chance(0.5) ? r.pick(cats) : null });
    did('subscribe');
  } else if (roll < 26) {
    // Fetching: items get the same key on every device, so two devices often add the same item.
    const f = r.pick(feeds);
    const filing = d.db.selectValue('SELECT c.Key FROM Feeds f LEFT JOIN Categories c ON c.ID = f.CategoryID WHERE f.Key = ?', [f]);
    for (let m = 1 + r.int(4); m > 0; m -= 1) {
      const n = r.int(20);
      const k = itemKey(d, f, n);
      if (k == null) { did('fetched but deleted'); continue; }
      if (k.endsWith('+') && !known(d, 'Items', k)) did('deleted item restored');
      if (known(d, 'Items', k) || exists(d, 'Items', k) || held(d, 'Items', k)) {
        // Already here: sent again only if the feed changed it since.
        if (r.chance(0.15)) { d.put('Items', k, fetched(f, n, filing, 1 + r.int(3))); did('feed changed an item'); }
        continue;
      }
      d.put('Items', k, fetched(f, n, filing));
      did('fetch');
    }
  } else if (roll < 34 && items.length) {
    d.set('Items', r.pick(items), { ReadAt: r.chance(0.7) ? 1_000 + r.int(1000) : null }); did('read');
  } else if (roll < 37 && feeds.length) {
    const f = r.pick(feeds);
    const ks = keys(d, 'SELECT p.Key FROM Items p JOIN Feeds f ON f.ID = p.FeedID WHERE f.Key = ? AND p.ReadAt IS NULL', [f]);
    if (ks.length) { d.set('Items', ks, { ReadAt: 5_000 }); did('mark many read'); }
  } else if (roll < 42 && items.length) {
    const k = r.pick(items);
    const which = r.int(6);
    if (which === 0) d.set('Items', k, { FavoritedAt: r.chance(0.5) ? 7 : null });
    else if (which === 1) d.set('Items', k, { SavedAt: r.chance(0.5) ? 8 : null });
    else if (which === 2) for (let n = 1 + r.int(4); n > 0; n -= 1) d.set('Items', k, { PlaybackPosition: r.int(3000) }); // listening
    else if (which === 3) d.set('Items', k, { Mark: r.pick([null, 'Muted', 'Watched']) });
    else if (which === 4) d.set('Items', k, { 'ItemBodies.FullContent': `<p>Whole article ${r.id()}</p>`, WordCount: r.int(4000) });
    else d.set('Items', k, { 'ItemBodies.Notes': `<p>note ${r.id()}</p>` });
    did('item change');
  } else if (roll < 48 && items.length) {
    d.set('Items', r.pick(items), { CategoryID: allCats.length && r.chance(0.8) ? r.pick(allCats) : null, FiledBy: 'You' }); did('file');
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
  } else if (roll < 58 && allCats.length) {
    // To the Trash with what was filed under it, or back.
    const k = r.pick(allCats);
    const on = r.chance(0.6);
    d.set('Categories', k, trash(on));
    const filed = on
      ? keys(d, 'SELECT i.Key FROM Items i JOIN Categories c ON c.ID = i.CategoryID WHERE c.Key = ? AND i.TrashedAt IS NULL', [k])
      : keys(d, 'SELECT Key FROM Items WHERE TrashedWith = ?', [k]);
    if (filed.length && r.chance(0.5)) d.set('Items', filed, trash(on, k));
    did('category to the Trash or back');
  } else if (roll < 59 && allCats.length) {
    d.del('Categories', r.pick(allCats)); did('delete category');
  } else if (roll < 62) {
    const name = r.pick(TAG_NAMES);
    let k = `T:${name}`;
    if (exists(d, 'Tags', k)) { d.set('Tags', k, { Color: '#123456' }); return; }
    if (dead(d, 'Tags', k) || held(d, 'Tags', k)) k = `${k}-${r.id()}`;
    d.put('Tags', k, { Name: name, Position: r.id() }); did('tag');
  } else if (roll < 63 && tags.length) {
    if (r.chance(0.5)) d.del('Tags', r.pick(tags)); else d.set('Tags', r.pick(tags), { TrashedAt: r.chance(0.5) ? 4_000 : null });
    did('delete tag');
  } else if (roll < 70 && items.length && tags.length) {
    // Tagging: created once, then switched on and off.
    const k = `${r.pick(items)} ${r.pick(tags)}`;
    if (known(d, 'ItemTags', k) || exists(d, 'ItemTags', k) || held(d, 'ItemTags', k)) d.set('ItemTags', k, { present: r.chance(0.5) });
    else d.put('ItemTags', k, {});
    did('tag an item');
  } else if (roll < 72 && feeds.length && tags.length) {
    const k = `${r.pick(feeds)} ${r.pick(tags)}`;
    if (known(d, 'FeedTags', k) || exists(d, 'FeedTags', k) || held(d, 'FeedTags', k)) d.set('FeedTags', k, { present: r.chance(0.5) });
    else d.put('FeedTags', k, {});
    did('tag a feed');
  } else if (roll < 75 && items.length) {
    const k = r.pick(items);
    if (known(d, 'UpNext', k) || exists(d, 'UpNext', k) || held(d, 'UpNext', k)) {
      if (r.chance(0.5)) d.set('UpNext', k, { present: r.chance(0.5) }); else d.set('UpNext', k, { Position: r.id() });
    } else d.put('UpNext', k, { Position: r.id() });
    did('up next');
  } else if (roll < 77 && items.length) {
    d.set('Items', r.pick(items), trash(r.chance(0.7))); did('item to the Trash or back');
  } else if (roll < 79 && items.length) {
    // Deleting for good: from the Trash, or by the retention setting.
    d.del('Items', r.pick(items)); did('delete item');
  } else if (roll < 80 && feeds.length) {
    d.del('Feeds', r.pick(feeds)); did('delete feed');
  } else if (roll < 82 && feeds.length) {
    d.set('Feeds', r.pick(feeds), trash(r.chance(0.6))); did('feed to the Trash or back');
  } else if (roll < 83) {
    // Emptying the Trash.
    const gone = keys(d, 'SELECT Key FROM Items WHERE TrashedAt IS NOT NULL');
    const feedsGone = keys(d, 'SELECT Key FROM Feeds WHERE TrashedAt IS NOT NULL');
    if (gone.length) d.del('Items', gone);
    for (const f of feedsGone) d.del('Feeds', f);
    did('empty the Trash');
  } else if (roll < 86 && feeds.length) {
    // Resubscribing: pick up where it left off, also restore deleted items, or start fresh.
    const f = r.pick(feeds);
    const how = r.int(3);
    d.set('Feeds', f, { Status: 'Active' });
    if (how === 1) {
      d.set('Feeds', f, { ForgiveDeletesBefore: d.clock.tick() });
      const back = keys(d, 'SELECT i.Key FROM Items i JOIN Feeds f ON f.ID = i.FeedID WHERE f.Key = ? AND i.TrashedAt IS NOT NULL', [f]);
      if (back.length) d.set('Items', back, trash(false));
    } else if (how === 2) {
      const row = d.db.selectObject('SELECT FeedURL, Name FROM Feeds WHERE Key = ?', [f]);
      d.set('Feeds', f, trash(true));
      d.put('Feeds', `${f}*${r.id()}`, { FeedType: r.pick(TYPES), Name: row.Name, FeedURL: row.FeedURL, FeedFormat: 'RSS' });
    }
    did(['resubscribe', 'resubscribe and restore', 'resubscribe fresh'][how]);
  } else if (roll < 88 && items.length) {
    d.set('Items', r.pick(items), { TypeOverride: r.chance(0.3) ? null : r.pick(ITEM_TYPES) }); did('item type');
  } else if (roll < 93 && feeds.length) {
    const k = r.pick(feeds);
    const which = r.int(4);
    if (which === 0) d.set('Feeds', k, { Status: r.pick(['Active', 'Paused', 'Unsubscribed']) });
    else if (which === 1) d.set('Feeds', k, { FeedType: r.pick(TYPES), TypeSource: 'You', TypeReason: null });
    else if (which === 2) d.set('Feeds', k, { Name: `Feed ${r.id()}` });
    else d.set('Feeds', k, { CategoryID: allCats.length ? r.pick(allCats) : null });
    did('feed change');
  } else if (roll < 96) {
    const hand = keys(d, 'SELECT Key FROM Items WHERE FeedID IS NULL');
    if (hand.length && r.chance(0.5)) {
      const k = r.pick(hand);
      if (r.chance(0.5)) d.set('Items', k, { Name: `Edited ${r.id()}`, AuthorName: 'Me' });
      else d.set('Items', k, { TypeOverride: r.pick(ITEM_TYPES) });
    } else {
      d.put('Items', `H${r.id()}`, { FeedID: null, Name: 'Saved by hand', PublishedAt: 2_000_000, 'ItemBodies.ExternalID': 'https://saved.example/page', SavedAt: 9 });
    }
    did('item by hand');
  } else if (roll < 98) {
    const k = r.pick(['items_per_page', 'theme', 'feed_fetch_interval_minutes']);
    const value = JSON.stringify(r.pick([null, 100, 200, 'Paper', 'Midnight', 30]));
    if (exists(d, 'Settings', k) || known(d, 'Settings', k)) d.set('Settings', k, { SettingValue: value });
    else d.put('Settings', k, { SettingValue: value });
    did('setting');
  } else if (roll >= 110) {
    // Titles: keys from the source and its id, so two devices adding the same one merge.
    const titles = keys(d, 'SELECT Key FROM Titles');
    const which = r.int(6);
    if (which === 0 || !titles.length) {
      const id = r.pick(TITLE_IDS);
      const k = `S:${id}`;
      if (known(d, 'Titles', k)) return;
      d.put('Titles', k, { Section: 'TV', TitleKind: 'Show', Name: `Title ${id}`, Source: 'TMDB', SourceID: id, Status: 'Want to' });
    } else if (which === 1) {
      d.set('Titles', r.pick(titles), { Status: r.pick(['In progress', 'Done', 'Dropped']), StatusAt: 3_000, StartedAt: 3_000, FinishedAt: null, TimesFinished: r.int(3) });
    } else if (which === 2) {
      d.set('Titles', r.pick(titles), r.chance(0.5) ? { Rating: 1 + r.int(10) } : { Progress: JSON.stringify({ season: 1, episode: 1 + r.int(8) }) });
    } else if (which === 3) {
      d.set('Titles', r.pick(titles), { FeedID: feeds.length && r.chance(0.7) ? r.pick(feeds) : null });
    } else if (which === 4 && tags.length) {
      const k = `${r.pick(titles)} ${r.pick(tags)}`;
      if (known(d, 'TitleTags', k) || exists(d, 'TitleTags', k) || held(d, 'TitleTags', k)) d.set('TitleTags', k, { present: r.chance(0.5) });
      else d.put('TitleTags', k, {});
    } else if (r.chance(0.5)) d.set('Titles', r.pick(titles), trash(r.chance(0.6)));
    else d.del('Titles', r.pick(titles));
    did('title');
  } else {
    const rules = keys(d, 'SELECT Key FROM Rules');
    if (rules.length && r.chance(0.5)) {
      if (r.chance(0.3)) d.del('Rules', r.pick(rules));
      else if (r.chance(0.5)) d.set('Rules', r.pick(rules), { TrashedAt: r.chance(0.5) ? 4_000 : null });
      else d.set('Rules', r.pick(rules), { IsEnabled: r.int(2) });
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
    INSERT INTO ItemSearch (ItemSearch) VALUES ('delete-all');
    INSERT INTO ItemSearch (rowid, Name, Summary, Content, Transcript)
      SELECT i.ID, i.Name, plain_text(b.Summary), plain_text(coalesce(b.FullContent, b.Content)), b.Transcript
      FROM Items i JOIN ItemBodies b ON b.ItemID = i.ID;`);
  rebuildTotals(db);
  const d = await makeDevice(n, { now, db, clockState: source.clock.state() });
  d.applied = new Map(source.applied);
  d.applied.set(source.n, source.log.length);
  return d;
}

// The first few rows that differ between two libraries, for finding a failure.
export function difference(a, b) {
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
    if (totals.length) problems.push(`device ${d.n}: ${totals.length} running totals wrong${process.env.DEBUG ? `: ${JSON.stringify(totals.slice(0, 4))}` : ''}`);
    const searchRows = d.db.selectValue('SELECT count(*) FROM ItemSearch');
    const items = d.db.selectValue('SELECT count(*) FROM Items');
    if (searchRows !== items) problems.push(`device ${d.n}: search index has ${searchRows} rows for ${items} items`);
    if (d.db.selectValues('PRAGMA foreign_key_check').length) problems.push(`device ${d.n}: broken links`);
    const waiting = d.db.selectValue('SELECT count(*) FROM SyncWaiting') + d.db.selectValue("SELECT count(*) FROM SyncHeld WHERE Reason = 'parent'");
    if (waiting) problems.push(`device ${d.n}: ${waiting} rows still waiting`);
    // Worked out on each device, never synced: every item's type and whether its feed is in the Trash.
    const offTrack = d.db.selectValue(`SELECT count(*) FROM Items i LEFT JOIN Feeds f ON f.ID = i.FeedID
      WHERE i.ItemType IS NOT coalesce(i.TypeOverride, i.ContentType, f.ItemType, 'Article')
        OR i.FeedTrashed IS NOT coalesce(f.TrashedAt IS NOT NULL, 0)`);
    if (offTrack) problems.push(`device ${d.n}: ${offTrack} items with the wrong type or Trash state`);
    if (d.db.selectValue('SELECT count(*) FROM TitleSearch') !== d.db.selectValue('SELECT count(*) FROM Titles')) problems.push(`device ${d.n}: title search out of step`);
  }
  // What Seymour promises: deleted items and feeds never come back, no item outlives its
  // feed, and every tag is on an item and tag that exist.
  const allChanges = devices.flatMap((d) => d.log);
  const deleted = (t) => new Set(allChanges.filter((c) => c.t === t && c.o === 'del').flatMap((c) => c.ks ?? [c.k]));
  const lib = freshDump;
  const items = new Set(lib.Items.map((p) => p.key));
  const feedsNow = new Set(lib.Feeds.map((f) => f.key));
  const deletedItems = deleted('Items');
  const deletedFeeds = deleted('Feeds');
  for (const p of lib.Items) {
    if (deletedItems.has(p.key)) problems.push(`deleted item ${p.key} came back`);
    // Restored under the next key only after the one before it was deleted.
    if (p.key.endsWith('+') && !deletedItems.has(p.key.slice(0, -1))) problems.push(`item ${p.key} restored though ${p.key.slice(0, -1)} wasn't deleted`);
    if (p.FeedID != null && (!feedsNow.has(p.FeedID) || deletedFeeds.has(p.FeedID))) problems.push(`item ${p.key} outlived its feed ${p.FeedID}`);
  }
  for (const f of lib.Feeds) if (deletedFeeds.has(f.key)) problems.push(`deleted feed ${f.key} came back`);
  for (const pt of lib.ItemTags) if (!items.has(pt.key.split(' ')[0])) problems.push(`tag on missing item ${pt.key}`);
  const rules = {};
  for (const d of [...devices, fresh]) for (const [k, v] of Object.entries(d.merger.stats)) rules[k] = (rules[k] ?? 0) + v;
  const summary = {
    seed, devices: devices.length, ...stats, rules,
    items: fresh.db.selectValue('SELECT count(*) FROM Items'), categories: fresh.db.selectValue('SELECT count(*) FROM Categories'),
    tagged: fresh.db.selectValue('SELECT count(*) FROM ItemTags'), trashed: fresh.db.selectValue('SELECT count(*) FROM Items WHERE InTrash'),
    titles: fresh.db.selectValue('SELECT count(*) FROM Titles'),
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
