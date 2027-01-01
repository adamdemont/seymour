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
    // 503 says the same of the site's side: unavailable for now. YouTube gives it to GitHub's runners for a few
    // channels at a time, different ones each run (January 1). A channel that's gone answers 404, which still fails.
    if (r.status === 429 || r.status === 503) { r.body?.cancel(); return { ok: false, busy: true, why: r.status === 429 ? 'HTTP 429, asked to slow down' : 'HTTP 503, unavailable for now' }; }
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
  // A site that drops one connection, or is busy, gets two more tries with a longer wait each time, so
  // the weekly run fails for a source that's gone, not for a blip.
  const once = async (/** @type {string} */ url) => {
    let r = await check(url);
    for (const wait of [4000, 15_000]) { if (r.ok) break; await new Promise((ok) => setTimeout(ok, wait)); r = await check(url); }
    return r;
  };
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
  + (busy.length ? ` ${busy.length} were busy and are checked next time.` : '');
console.log([head, '', ...lines].join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Starter sets\n\n${head}\n\n${lines.join('\n')}\n`);
// Busy is for a few at a time: when a quarter of them can't be checked, the run proved too little to pass.
const unproved = busy.length > results.length / 4;
if (unproved) console.log(`Too many were busy to say the sets are fine: ${busy.length} of ${results.length}.`);
process.exit(failed.length || unproved ? 1 : 0);
