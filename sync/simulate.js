// Randomized runs of several devices sharing one library, to show that the merge rules
// always end in the same place (docs/sync.md, "How it was proven").
//   npm run simulate:sync              300 runs of 400 steps
//   RUNS=20 SEED=5 STEPS=1500 npm run simulate:sync
//
// Each run: 2 to 5 devices with clocks up to two hours wrong make random changes of every
// kind the app makes, on schema version 2: following, fetching items (often the same ones
// on two devices, and again when the source changes them), reading, favorites, Done,
// progress, muting, filing, tagging items and sources, Up next, renaming, moving, trashing,
// restoring and deleting categories, tags, items and sources, unfollowing, emptying the
// Trash, tasks with their tags, items added by hand, and settings. They
// exchange changes in random pieces, late, sometimes twice; new devices join from a copy
// of another's library; old stamps are pruned. At the end, with everything delivered:
//   - every device's library matches every other's,
//   - and matches a new device that applies every change in a different order,
//   - running totals match a full recount, the search index matches the items, each
//     item's source filing and Trash state match its source, each item has the detail row
//     of its own section, every link points somewhere real, and nothing is left waiting.

import { sqlite, totalsMismatches, rebuildTotals } from '../db/testing.js';
import { registerPlainText } from '../db/plain-text.js';
import { encode } from './hlc.js';
import { makeDevice } from './testing.js';

const URLS = Array.from({ length: 6 }, (_, i) => `https://site${i}.example/feed`);
const CATEGORY_NAMES = ['Technology', 'Travel', 'Health', 'Food'];
const SUB_NAMES = ['Networking', 'Security', 'Lodging'];
const TAG_NAMES = ['To-Do', 'News', 'Opinion', 'How-To'];
// Two sections whose items need nothing beyond the shared columns, one with its own detail row.
const SECTIONS = [['Articles', 'Site', 'Post'], ['Forums', 'Forum', 'Thread']];
const MINUTE = 60_000;

/* ------------------------------------------------------------------ random */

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
const next = (k) => `${k}+`;
// An item as its source sends it (db/v2/store.js storeFetched). The source sometimes
// changes it later (version): sent again as a newer put.
function fetched(d, s, n, version = 0) {
  const section = d.db.selectValue('SELECT Section FROM Sources WHERE Key = ?', [s]);
  const kind = SECTIONS.find((x) => x[0] === section)?.[2] ?? 'Post';
  return {
    SourceID: s, Section: section, Kind: kind, Title: `Item ${n} of ${s}`, PublishedAt: 1_000_000 + n,
    'ItemBodies.ExternalID': `guid-${n}`, 'ItemBodies.Content': `<p>Text of item ${n} cafe${version ? ` version ${version}` : ''}</p>`,
    ...(section === 'Forums' ? { 'ThreadDetails.Replies': version } : { 'ArticleDetails.CommentCount': version }),
  };
}
const trash = (on, withKey = null) => ({ TrashedAt: on ? 4_000 : null, TrashedWith: on ? withKey : null });

// One random change on device d, of the kinds the app makes, on rows d can see. Also
// drives syncer.test.js's devices, which sync through a folder instead.
export function act(d, r, stats) {
  const sources = keys(d, 'SELECT Key FROM Sources');
  const items = keys(d, 'SELECT Key FROM Items');
  const cats = keys(d, 'SELECT Key FROM Categories WHERE ParentID IS NULL');
  const allCats = keys(d, 'SELECT Key FROM Categories');
  const tags = keys(d, 'SELECT Key FROM Tags');
  const tasks = keys(d, 'SELECT Key FROM Tasks');
  const roll = r.int(120);
  const did = (what) => { stats[what] = (stats[what] ?? 0) + 1; };

  if (roll < 8 || !sources.length) {
    // Following: the key comes from the address, so two devices that follow it make one source.
    const i = r.int(URLS.length);
    if (d.db.selectValue('SELECT count(*) FROM Sources WHERE Address = ?', [URLS[i]])) return;
    let k = `S${i}`;
    while (dead(d, 'Sources', k)) k = next(k);
    if (known(d, 'Sources', k)) return;
    const [section, kind] = SECTIONS[i % 2];
    d.put('Sources', k, { Section: section, SourceKind: kind, Name: `Source ${i}`, Address: URLS[i], Format: 'RSS', CategoryID: allCats.length && r.chance(0.5) ? r.pick(allCats) : null });
    did('follow');
  } else if (roll < 26) {
    // Fetching: items get the same key on every device, so two devices often add the same one.
    const s = r.pick(sources);
    for (let m = 1 + r.int(4); m > 0; m -= 1) {
      const n = r.int(20);
      const k = `${s}.${n}`;
      if (dead(d, 'Items', k)) { did('fetched but deleted'); continue; }
      if (known(d, 'Items', k) || exists(d, 'Items', k) || held(d, 'Items', k)) {
        if (r.chance(0.15)) { d.put('Items', k, fetched(d, s, n, 1 + r.int(3))); did('source changed an item'); }
        continue;
      }
      d.put('Items', k, fetched(d, s, n));
      did('fetch');
    }
  } else if (roll < 34 && items.length) {
    d.set('Items', r.pick(items), { ReadAt: r.chance(0.7) ? 1_000 + r.int(1000) : null }); did('read');
  } else if (roll < 37 && sources.length) {
    const ks = keys(d, 'SELECT i.Key FROM Items i JOIN Sources s ON s.ID = i.SourceID WHERE s.Key = ? AND i.ReadAt IS NULL', [r.pick(sources)]);
    if (ks.length) { d.set('Items', ks, { ReadAt: 5_000 }); did('mark many read'); }
  } else if (roll < 42 && items.length) {
    const k = r.pick(items);
    const which = r.int(6);
    if (which === 0) d.set('Items', k, { FavoritedAt: r.chance(0.5) ? 7 : null });
    else if (which === 1) d.set('Items', k, { DoneAt: r.chance(0.5) ? 8 : null });
    else if (which === 2) for (let n = 1 + r.int(4); n > 0; n -= 1) d.set('Items', k, { Progress: r.int(3000), ProgressAt: 9 + n }); // listening
    else if (which === 3) d.set('Items', k, { MutedAt: r.chance(0.5) ? 10 : null });
    else if (which === 4) d.set('Items', k, { 'ItemBodies.FullContent': `<p>Whole article ${r.id()}</p>`, 'ArticleDetails.WordCount': r.int(4000) });
    else d.set('Items', k, { Title: `Retitled ${r.id()}`, Author: 'Someone' });
    did('item change');
  } else if (roll < 48 && items.length) {
    d.set('Items', r.pick(items), { CategoryID: allCats.length && r.chance(0.8) ? r.pick(allCats) : null, FiledBy: 'You' }); did('file');
  } else if (roll < 53) {
    // Categories: keys from parent and name, so two devices making the same one merge.
    if (r.chance(0.5) || !cats.length) {
      const name = r.pick(CATEGORY_NAMES);
      let k = `C:${name}`;
      if (exists(d, 'Categories', k)) return;
      if (dead(d, 'Categories', k) || held(d, 'Categories', k)) k = `${k}-${r.id()}`;
      d.put('Categories', k, { Name: name, Position: r.id() });
    } else {
      const parent = r.pick(cats);
      const name = r.pick(SUB_NAMES);
      let k = `${parent}/${name}`;
      if (exists(d, 'Categories', k)) return;
      if (dead(d, 'Categories', k) || held(d, 'Categories', k) || known(d, 'Categories', k)) k = `${k}-${r.id()}`;
      d.put('Categories', k, { Name: name, ParentID: parent, Position: r.id() });
    }
    did('category');
  } else if (roll < 56 && allCats.length) {
    const k = r.pick(allCats);
    const which = r.int(3);
    if (which === 0) d.set('Categories', k, { Name: `Renamed ${r.id()}` });
    else if (which === 1) d.set('Categories', k, { Color: `#${r.int(0xffffff).toString(16).padStart(6, '0')}` });
    else {
      // A subcategory moves under another category: one that has no parent here.
      const isSub = d.db.selectValue('SELECT ParentID IS NOT NULL FROM Categories WHERE Key = ?', [k]);
      const options = cats.filter((c) => c !== k);
      if (isSub && options.length) d.set('Categories', k, { ParentID: r.pick(options) });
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
  } else if (roll < 72 && sources.length && tags.length) {
    const k = `${r.pick(sources)} ${r.pick(tags)}`;
    if (known(d, 'SourceTags', k) || exists(d, 'SourceTags', k) || held(d, 'SourceTags', k)) d.set('SourceTags', k, { present: r.chance(0.5) });
    else d.put('SourceTags', k, {});
    did('tag a source');
  } else if (roll < 75 && items.length) {
    const k = r.pick(items);
    if (known(d, 'UpNext', k) || exists(d, 'UpNext', k) || held(d, 'UpNext', k)) {
      if (r.chance(0.5)) d.set('UpNext', k, { present: r.chance(0.5) }); else d.set('UpNext', k, { Position: r.id() });
    } else d.put('UpNext', k, { Position: r.id() });
    did('up next');
  } else if (roll < 77 && items.length) {
    d.set('Items', r.pick(items), trash(r.chance(0.7))); did('item to the Trash or back');
  } else if (roll < 79 && items.length) {
    d.del('Items', r.pick(items)); did('delete item');
  } else if (roll < 80 && sources.length) {
    d.del('Sources', r.pick(sources)); did('delete source');
  } else if (roll < 82 && sources.length) {
    d.set('Sources', r.pick(sources), trash(r.chance(0.6))); did('unfollow or follow again');
  } else if (roll < 83) {
    // Emptying the Trash: items you deleted, and a deleted source's items except favorites.
    const gone = keys(d, `SELECT Key FROM Items WHERE TrashedAt IS NOT NULL
      OR (FavoritedAt IS NULL AND SourceID IN (SELECT ID FROM Sources WHERE TrashedAt IS NOT NULL))`);
    const sourcesGone = keys(d, 'SELECT Key FROM Sources WHERE TrashedAt IS NOT NULL');
    if (gone.length) d.del('Items', gone);
    for (const s of sourcesGone) d.del('Sources', s);
    did('empty the Trash');
  } else if (roll < 93 && sources.length) {
    const k = r.pick(sources);
    const which = r.int(4);
    if (which === 0) d.set('Sources', k, { Status: r.pick(['Following', 'Paused', 'Muted']) });
    else if (which === 1) d.set('Sources', k, { Name: `Source ${r.id()}` });
    else if (which === 2) d.set('Sources', k, { CategoryID: allCats.length && r.chance(0.8) ? r.pick(allCats) : null });
    else d.set('Sources', k, { CheckEveryMinutes: r.pick([null, 15, 60]) });
    did('source change');
  } else if (roll < 96) {
    const hand = keys(d, 'SELECT Key FROM Items WHERE SourceID IS NULL');
    if (hand.length && r.chance(0.5)) d.set('Items', r.pick(hand), { Title: `Edited ${r.id()}`, Author: 'Me' });
    else d.put('Items', `H${r.id()}`, { SourceID: null, Section: 'Articles', Kind: 'Post', Title: 'Saved by hand', PublishedAt: 2_000_000, AddedBy: 'You',
      'ItemBodies.ExternalID': 'https://saved.example/page', FavoritedAt: 9 });
    did('item by hand');
  } else if (roll < 98) {
    const k = r.pick(['panel.showCounts', 'trash.emptyAfterDays', 'panel.sectionOrder']);
    const value = JSON.stringify(r.pick([null, true, false, 30, 7, ['events', 'articles']]));
    if (exists(d, 'Settings', k) || known(d, 'Settings', k)) d.set('Settings', k, { SettingValue: value });
    else d.put('Settings', k, { SettingValue: value });
    did('setting');
  } else {
    // Tasks: some from an item, some under another task; tagged, done, to the Trash, deleted.
    const which = r.int(6);
    if (which === 0 || !tasks.length) {
      d.put('Tasks', `K${r.id()}`, { Title: 'Do the thing', FromItemID: items.length && r.chance(0.5) ? r.pick(items) : null,
        ParentTaskID: tasks.length && r.chance(0.3) ? r.pick(tasks) : null, Position: r.id() });
    } else if (which === 1) d.set('Tasks', r.pick(tasks), { Status: r.pick(['Open', 'Doing', 'Done']), WaitingOn: null, CompletedAt: r.chance(0.5) ? 11 : null });
    else if (which === 2) d.set('Tasks', r.pick(tasks), { DueAt: r.chance(0.7) ? 3_000_000 + r.int(1000) : null, DueHasTime: 0, StartAt: null, IsSomeday: 0, SnoozedFrom: null });
    else if (which === 3 && tags.length) {
      const k = `${r.pick(tasks)} ${r.pick(tags)}`;
      if (known(d, 'TaskTags', k) || exists(d, 'TaskTags', k) || held(d, 'TaskTags', k)) d.set('TaskTags', k, { present: r.chance(0.5) });
      else d.put('TaskTags', k, {});
    } else if (which === 4) d.set('Tasks', r.pick(tasks), trash(r.chance(0.6)));
    else d.del('Tasks', r.pick(tasks));
    did('task');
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
    INSERT INTO ItemSearch (rowid, Title, Author, Summary, Content, Transcript)
      SELECT i.ID, i.Title, i.Author, plain_text(b.Summary), plain_text(coalesce(b.FullContent, b.Content)), b.Transcript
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
    // Worked out on each device, never synced: each item's source filing and whether its source is in the Trash.
    const offTrack = d.db.selectValue(`SELECT count(*) FROM Items i LEFT JOIN Sources s ON s.ID = i.SourceID
      WHERE i.SourceCategoryID IS NOT s.CategoryID OR i.SourceTrashed IS NOT coalesce(s.TrashedAt IS NOT NULL, 0)`);
    if (offTrack) problems.push(`device ${d.n}: ${offTrack} items with the wrong source filing or Trash state`);
    const details = d.db.selectValue(`SELECT count(*) FROM Items i WHERE (i.Section = 'Articles') IS NOT EXISTS (SELECT 1 FROM ArticleDetails a WHERE a.ItemID = i.ID)
      OR (i.Section = 'Forums') IS NOT EXISTS (SELECT 1 FROM ThreadDetails t WHERE t.ItemID = i.ID)`);
    if (details) problems.push(`device ${d.n}: ${details} items without their section's detail row, or with another's`);
  }
  // What Seymour promises: deleted items and sources never come back, an item's source is
  // one that exists, and every tag is on an item and tag that exist.
  const allChanges = devices.flatMap((d) => d.log);
  const deleted = (t) => new Set(allChanges.filter((c) => c.t === t && c.o === 'del').flatMap((c) => c.ks ?? [c.k]));
  const lib = freshDump;
  const items = new Set(lib.Items.map((p) => p.key));
  const sourcesNow = new Set(lib.Sources.map((f) => f.key));
  const deletedItems = deleted('Items');
  const deletedSources = deleted('Sources');
  for (const p of lib.Items) {
    if (deletedItems.has(p.key)) problems.push(`deleted item ${p.key} came back`);
    if (p.SourceID != null && (!sourcesNow.has(p.SourceID) || deletedSources.has(p.SourceID))) problems.push(`item ${p.key} links to a deleted source ${p.SourceID}`);
  }
  for (const f of lib.Sources) if (deletedSources.has(f.key)) problems.push(`deleted source ${f.key} came back`);
  for (const pt of lib.ItemTags) if (!items.has(pt.key.split(' ')[0])) problems.push(`tag on missing item ${pt.key}`);
  const rules = {};
  for (const d of [...devices, fresh]) for (const [k, v] of Object.entries(d.merger.stats)) rules[k] = (rules[k] ?? 0) + v;
  const summary = {
    seed, devices: devices.length, ...stats, rules,
    items: fresh.db.selectValue('SELECT count(*) FROM Items'), categories: fresh.db.selectValue('SELECT count(*) FROM Categories'),
    tagged: fresh.db.selectValue('SELECT count(*) FROM ItemTags'), trashed: fresh.db.selectValue('SELECT count(*) FROM Items WHERE InTrash'),
    tasks: fresh.db.selectValue('SELECT count(*) FROM Tasks'),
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
