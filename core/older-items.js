// Older items beyond the feed file (10.1.1), for now from a feed's platform: a YouTube
// channel's whole upload list (3.10.3). Archive links, sitemaps and the Wayback Machine
// for blogs join this runner later.
//
// It runs in the tab in charge, one feed at a time, a page at a time: the platform's part
// gives a page and where the next starts; the items go in like any feed's new ones, unread
// (0.4.9), skipping those already there. Where it got to is kept on this device
// (Feeds.OlderItemsCursor, as { next, count }), so a run cut short by a reload or a closed
// tab carries on when Seymour opens again; when it ends, Feeds.OlderItemsFetchedAt syncs,
// so other devices don't repeat it, and the timeline says how many came. A platform that
// fails stops it with feed.older-items-stopped, whose Continue carries on from there.

import { signal, effect } from '@preact/signals';
import { library } from './library.js';
import { feedType, platformPart } from './modules.js';
import { itemChanges, activeRules, deletedItems } from './checker.js';

/** Between pages, so a channel's history stays inside the relay's 30 a minute per device. */
export const OLDER = { pauseMs: 2500, slowDownMs: 60_000 };

/** The feeds this tab is fetching older items for, with how many have come so far. */
export const olderRunning = signal(/** @type {Record<string, number>} */ ({}));

/** @type {{ key: string, fresh: boolean, done: () => void }[]} */ const queue = [];
let running = false;

const wait = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

/** Where a feed's last run got to, from its column. @returns {{ next: string | null, count: number } | null} */
export function cursorOf(/** @type {unknown} */ raw) {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const v = JSON.parse(raw);
    return { next: typeof v?.next === 'string' && v.next ? v.next : null, count: Number.isFinite(v?.count) ? Number(v.count) : 0 };
  } catch { return null; }
}

/**
 * Fetches a feed's older items, after any already queued. From where its last run
 * stopped, or from the start when fresh (Fetch older items again).
 * @param {string} key
 * @param {{ fresh?: boolean }} [opts]
 * @returns {Promise<void>} when this feed's run ends
 */
export function fetchOlder(key, { fresh = false } = {}) {
  if (queue.some((q) => q.key === key) || key in olderRunning.value) return Promise.resolve();
  return new Promise((done) => {
    queue.push({ key, fresh, done });
    if (!running) drain();
  });
}

async function drain() {
  running = true;
  for (let job = queue.shift(); job; job = queue.shift()) {
    try { await runOne(job.key, job.fresh); } catch (e) { console.error('older items', e); }
    const { [job.key]: _, ...rest } = olderRunning.value;
    olderRunning.value = rest;
    job.done();
  }
  running = false;
}

/** @param {string} key @param {boolean} fresh */
async function runOne(key, fresh) {
  const f = await library.query('feeds.one', { key });
  if (!f || f.trashedAt || f.status !== 'Active' || !f.platform || !f.platformId) return;
  const part = await platformPart(f.platform);
  if (!part?.older) return;
  let at = (!fresh && cursorOf(f.olderCursor)) || { next: null, count: 0 };
  olderRunning.value = { ...olderRunning.value, [key]: at.count };
  const keep = () => library.deviceWrite([{ table: 'Feeds', key, values: { OlderItemsCursor: JSON.stringify(at) } }]);
  await keep();
  const known = new Set((await library.query('items.externalIds', { feedId: f.id })).map((/** @type {any} */ x) => x.externalId));
  const rules = await activeRules();
  const deleted = await deletedItems();
  const itemType = feedType(f.type)?.itemType ?? 'Article';
  for (;;) {
    /** @type {Awaited<ReturnType<NonNullable<typeof part.older>>>} */ let page;
    try {
      page = await part.older(f.platformId, at.next);
    } catch (e) {
      const err = /** @type {any} */ (e);
      if (err?.slowDown) { await wait(OLDER.slowDownMs); continue; }
      await library.logProblem('feed.older-items-stopped', { feed: f.name, count: at.count, reason: String(err?.reason ?? err?.message ?? e) }, { feedId: f.id });
      return;
    }
    const arriving = page.items.filter((it) => !it.leaveOut && !known.has(it.externalId));
    for (const it of arriving) known.add(it.externalId);
    const { changes } = await itemChanges({ key, itemType, forgive: f.forgive ?? null, categoryKey: f.categoryKey ?? null, name: f.name }, arriving, Date.now(), rules, deleted, null);
    if (changes.length) await library.change(changes);
    at = { next: page.next, count: at.count + changes.filter((c) => c.t === 'Items' && c.o === 'put').length };
    olderRunning.value = { ...olderRunning.value, [key]: at.count };
    if (!page.next) break;
    await keep();
    await wait(OLDER.pauseMs);
  }
  await library.deviceWrite([{ table: 'Feeds', key, values: { OlderItemsCursor: null } }]);
  await library.change([{ o: 'set', t: 'Feeds', k: key, v: { OlderItemsFetchedAt: Date.now() } }]);
  await library.logEvent('feed.older-items', { feed: f.name, count: at.count, source: f.platform }, { feedId: f.id });
  await library.logClear('feed-older-items-done', { feedId: f.id });
}

let started = false;

/**
 * Any tab can ask the tab in charge to fetch a feed's older items (the feed's screen,
 * Logs' Continue); runs that stopped partway carry on once the library opens here.
 */
export function startOlder() {
  if (started || !library) return;
  started = true;
  library.handle('older', async ({ key, fresh = false }) => { fetchOlder(key, { fresh }); return { started: true }; });
  let resumed = false;
  effect(() => {
    const s = library.state.value;
    if (resumed || s.role !== 'leader' || !s.open) return;
    resumed = true;
    library.query('feeds.olderUnfinished').then((rows) => { for (const r of rows) fetchOlder(r.key); }).catch(() => {});
  });
}
