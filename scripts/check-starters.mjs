// Checks every starter set's source (app/starters.js) the way Seymour would read it: the
// address answers, what comes back is a feed, and it has published in the last four months.
// Run by .github/workflows/starters.yml weekly and on any change to the sets, since the
// sandbox the app is built in can't reach these sites. Writes a table of what each answered
// (its title, items, newest date) to the run's summary, and fails when any can't be used.
//
//   node scripts/check-starters.mjs

import { appendFileSync } from 'node:fs';
import { parseFeed } from '../core/feed-parse.js';
import { INTERESTS } from '../app/starters.js';

const STALE = 120 * 86_400_000;
const TIMEOUT = 25_000;
const now = Date.now();

/** @param {string} url */
async function check(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const r = await fetch(url, { redirect: 'follow', signal: ctl.signal, headers: {
      'user-agent': 'Mozilla/5.0 (compatible; Seymour/1.0; +https://seymourfeeds.com)',
      accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5',
    } });
    // Too many requests: the site is there and asked the runner to slow down (NASA, December 19), so it's
    // shown as busy and checked again next week, not counted as gone.
    if (r.status === 429) { r.body?.cancel(); return { ok: false, busy: true, why: 'HTTP 429, asked to slow down' }; }
    if (!r.ok) return { ok: false, why: `HTTP ${r.status}` };
    const text = await r.text();
    const feed = parseFeed(text, { url: r.url, contentType: r.headers.get('content-type') });
    const newest = Math.max(0, ...feed.items.map((x) => x.publishedAt || 0));
    const moved = r.url !== url ? r.url : '';
    if (!feed.items.length) return { ok: false, why: 'no items', title: feed.title, moved };
    if (newest && now - newest > STALE) return { ok: false, why: `newest ${new Date(newest).toISOString().slice(0, 10)}`, title: feed.title, items: feed.items.length, moved };
    return { ok: true, title: feed.title, items: feed.items.length, newest, moved };
  } catch (e) {
    return { ok: false, why: /** @type {Error} */ (e).name === 'AbortError' ? 'timed out' : /** @type {Error} */ (e).message.slice(0, 120) };
  } finally {
    clearTimeout(timer);
  }
}

const all = INTERESTS.flatMap((i) => i.sources.map((s) => ({ interest: i.id, ...s })));
const results = [];
// A few at a time, so no site sees a burst.
for (let i = 0; i < all.length; i += 6) {
  const batch = all.slice(i, i + 6);
  // A site that drops one connection gets a second try a few seconds later, so the weekly
  // run fails for a source that's gone, not for a blip.
  const once = async (/** @type {string} */ url) => { const r = await check(url); if (r.ok) return r; await new Promise((ok) => setTimeout(ok, 4000)); return check(url); };
  results.push(...(await Promise.all(batch.map(async (s) => ({ ...s, ...(await once(s.url)) })))));
}

const cell = (/** @type {unknown} */ v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ');
const lines = [
  '| | Interest | Section | Name | Feed’s title | Posts | Newest | Moved to |',
  '|---|---|---|---|---|---|---|---|',
  ...results.map((r) => `| ${r.ok ? '✓' : r.busy ? `⚠ ${cell(r.why)}` : `✗ ${cell(r.why)}`} | ${r.interest} | ${r.section} | ${cell(r.name)} | ${cell(r.title)} | ${r.items ?? ''} | ${r.newest ? new Date(r.newest).toISOString().slice(0, 10) : ''} | ${cell(r.moved)} |`),
];
const failed = results.filter((r) => !r.ok && !r.busy);
const busy = results.filter((r) => r.busy);
const head = (failed.length ? `${failed.length} of ${results.length} starter sources can't be used.` : `All ${results.length - busy.length} starter sources checked answer with a feed.`)
  + (busy.length ? ` ${busy.length} asked to slow down and are checked next time.` : '');
console.log([head, '', ...lines].join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Starter sets\n\n${head}\n\n${lines.join('\n')}\n`);
process.exit(failed.length ? 1 : 0);
