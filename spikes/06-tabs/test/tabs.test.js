// Spike 6 in Chromium: several tabs (pages in one browser profile) sharing one library.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, chromiumPath } from '../../../security/browser.js';

const skip = chromiumPath() ? false : 'Chromium not found (set SEYMOUR_CHROMIUM)';
let server;
let browser;
let context;
const pages = [];

before(async () => {
  if (skip) return;
  server = await serve();
  browser = await launch();
  context = await browser.newContext();
});
after(async () => {
  await context?.close();
  await browser?.close();
  await server?.close();
});

async function openTab() {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.errors = errors;
  await page.goto(`${server.origin}/06-tabs/`);
  await page.waitForFunction(() => window.__spike?.lib.role === 'leader' || (window.__spike?.lib.role === 'follower' && window.__spike.lib.leader));
  pages.push(page);
  return page;
}

const role = (page) => page.evaluate(() => ({ tab: window.__spike.lib.tab, role: window.__spike.lib.role, leader: window.__spike.lib.leader?.tab, conflicts: window.__spike.lib.stats.conflicts || 0 }));
const open = () => pages.filter((p) => !p.isClosed());
async function leaderOf() {
  const roles = await Promise.all(open().map(role));
  return { roles, leaders: roles.filter((r) => r.role === 'leader') };
}

test('the first tab takes charge; a second works through it, and changes reach both', { skip, timeout: 120_000 }, async () => {
  const a = await openTab();
  assert.equal((await role(a)).role, 'leader');
  await a.evaluate(() => window.__spike.fill());
  const b = await openTab();
  const rb = await role(b);
  assert.equal(rb.role, 'follower');
  assert.equal(rb.leader, (await role(a)).tab);

  await b.evaluate(() => window.__spike.speedCheck());
  const checks = await b.evaluate(() => window.__results.checks);
  console.log(checks.map((c) => `  ${c.label}: ${c.ms?.toFixed(1)} ms`).join('\n'));
  assert.equal(checks.length, 5);
  for (const c of checks) assert.ok(Number.isFinite(c.ms), `${c.label} answered`);
  // A made B's 20 writes, and B heard about each one.
  assert.ok(await a.evaluate(() => window.__spike.lib.stats.notices) >= 20);
  assert.ok(await b.evaluate(() => window.__spike.lib.stats.notices) >= 20);
  assert.deepEqual([...a.errors, ...b.errors], []);
});

test('passing the library between tabs under a stream of writes loses and doubles nothing', { skip, timeout: 120_000 }, async () => {
  await openTab(); // a third tab
  const b = pages[1];
  await b.evaluate(() => window.__spike.handoverTest());
  const checks = (await b.evaluate(() => window.__results.checks)).slice(-3);
  console.log(checks.map((c) => `  ${c.label}: ${c.value ?? `${c.ms?.toFixed(0)} ms`}${c.detail ? ` (${c.detail})` : ''}`).join('\n'));
  assert.equal(checks[0].ok, true, checks[0].detail);
  assert.equal(checks[1].ok, true, checks[1].detail);
  const takeovers = await b.evaluate(() => window.__results.takeovers.filter((t) => t.reason !== 'first'));
  assert.ok(takeovers.length >= 3, `${takeovers.length} hand-overs`);
  const { roles, leaders } = await leaderOf();
  assert.equal(leaders.length, 1);
  assert.ok(roles.every((r) => r.leader === leaders[0].tab && r.conflicts === 0));
});

test('when the tab in charge closes, another takes over and every write still arrives once', { skip, timeout: 120_000 }, async () => {
  const { leaders } = await leaderOf();
  const leaderPage = open()[(await Promise.all(open().map(role))).findIndex((r) => r.tab === leaders[0].tab)];
  const writer = open().find((p) => p !== leaderPage);
  const storm = writer.evaluate(() => window.__spike.writeStorm({ seconds: 8, label: 'Closing' }));
  await new Promise((r) => setTimeout(r, 2500));
  await leaderPage.close();
  const s = await storm;
  console.log(`  sent ${s.sent}, bumps ${s.got} of ${s.expectedBumps}, longest wait ${Math.round(s.longest)} ms, resent ${s.resent}`);
  assert.equal(s.settled, true);
  assert.equal(s.failed, 0);
  assert.equal(s.got, s.expectedBumps);
  assert.equal(s.after.totalsMismatches, 0);
  const after = await leaderOf();
  assert.equal(after.leaders.length, 1);
  const seen = await writer.evaluate(() => window.__results.takeovers.at(-1));
  console.log(`  take-over: ${seen.reason}, unavailable ${Math.round(seen.gapMs ?? NaN)} ms, opening ${Math.round(seen.openMs ?? NaN)} ms`);
  assert.ok(['closed', 'first'].includes(seen.reason));
});

// Headless Chromium doesn't freeze pages (the DevTools freeze leaves them answering), so
// these two tests drive the same code paths directly.
async function storyAround(label, act) {
  await openTab(); // keep three tabs
  const roles = await Promise.all(open().map(role));
  const leaderPage = open()[roles.findIndex((r) => r.role === 'leader')];
  const others = open().filter((p) => p !== leaderPage);
  const writer = others[others.length - 1];
  console.log(`  ${label}: roles ${JSON.stringify(roles.map((r) => `${r.tab}:${r.role}->${r.leader}`))}, writer ${(await role(writer)).tab}, taker ${(await role(others[0])).tab}`);
  const storm = writer.evaluate((l) => window.__spike.writeStorm({ seconds: 14, label: l }), label);
  await new Promise((r) => setTimeout(r, 1500));
  const t0 = Date.now();
  const detail = await act(leaderPage, others[0]);
  const s = await storm;
  const seen = await writer.evaluate(() => window.__results.takeovers.slice(-3));
  console.log(`  ${label}: sent ${s.sent}, bumps ${s.got} of ${s.expectedBumps}, longest wait ${Math.round(s.longest)} ms after ${Date.now() - t0} ms`);
  for (const t of seen) console.log(`    take-over by ${t.tab}: ${t.reason}, unavailable ${Math.round(t.gapMs ?? NaN)} ms, opening ${Math.round(t.openMs ?? NaN)} ms`);
  if (detail) console.log(detail);
  assert.equal(s.settled, true);
  assert.equal(s.failed, 0);
  assert.equal(s.got, s.expectedBumps);
  assert.equal(s.after.totalsMismatches, 0);
  assert.equal(s.after.integrity, 'ok');
  return { leaderPage, s, seen };
}

test('a tab in charge that the browser freezes lets go first, and another takes over at once', { skip, timeout: 120_000 }, async () => {
  const { leaderPage, seen, s } = await storyAround('Frozen', async (leader) => {
    await leader.evaluate(() => document.dispatchEvent(new Event('freeze')));
    await new Promise((r) => setTimeout(r, 4000));
    await leader.evaluate(() => document.dispatchEvent(new Event('resume')));
  });
  assert.ok(seen.some((t) => t.reason === 'frozen' && t.gapMs < 5000));
  assert.ok(s.longest < 3000, `longest wait ${s.longest} ms`);
  await leaderPage.waitForFunction(() => window.__spike.lib.role === 'follower' && window.__spike.lib.leader);
  const { leaders } = await leaderOf();
  assert.equal(leaders.length, 1);
});

test('a stuck tab in charge that keeps the files: the others wait, then carry on, with nothing lost or doubled', { skip, timeout: 120_000 }, async () => {
  const { seen, s } = await storyAround('Stuck', async (leader, taker) => {
    await leader.evaluate(() => window.__spike.lib.stick(7000));
    await taker.evaluate(() => window.__spike.lib.takeCharge('button'));
    await new Promise((r) => setTimeout(r, 9000));
    return `    taker's log:\n${(await taker.evaluate(() => document.querySelector('#log').textContent.trim().split('\n').slice(-5).join('\n'))).replace(/^/gm, '      ')}`;
  });
  assert.ok(seen.length >= 1);
  // The stuck tab really held everything up: writes waited until it came back.
  assert.ok(s.longest > 5000, `longest wait ${s.longest} ms`);
  const { leaders } = await leaderOf();
  assert.equal(leaders.length, 1);
});

// Found on October 27: two tabs taking the lock one after the other (as when several
// visible tabs give up on a stuck tab at once) left the first stuck "taking over" for
// good, its requests never sent anywhere.
test('a tab whose take-over is cut short by another goes back to working through it', { skip, timeout: 120_000 }, async () => {
  while (open().length < 3) await openTab();
  let roles = await Promise.all(open().map(role));
  for (let i = 0; roles.filter((r) => r.role === 'leader').length !== 1 && i < 50; i += 1) {
    await new Promise((r) => setTimeout(r, 200));
    roles = await Promise.all(open().map(role));
  }
  const leader = open()[roles.findIndex((r) => r.role === 'leader')];
  const [a, b] = open().filter((p, i) => roles[i].role !== 'leader').slice(-2);
  // The tab in charge keeps the files for a second, so A's take-over can't finish before
  // B's starts: A's worker retries the busy files the whole time. Watching for "taking
  // over" inside the page means the moment can't fall between two polls (it did on a
  // loaded CI runner, when A opened the files before the next poll).
  await leader.evaluate(() => window.__spike.lib.stick(1000));
  const reached = await a.evaluate(() => new Promise((resolve) => {
    const lib = window.__spike.lib;
    const t0 = performance.now();
    lib.steal('test', t0);
    const timer = setInterval(() => {
      if (lib.role === 'taking-over' || performance.now() - t0 > 10_000) { clearInterval(timer); resolve(lib.role); }
    }, 1);
  }));
  assert.equal(reached, 'taking-over');
  await b.evaluate(() => window.__spike.lib.steal('test', performance.now()));
  await b.waitForFunction(() => window.__spike.lib.role === 'leader');
  await a.waitForFunction(() => window.__spike.lib.role === 'follower' && window.__spike.lib.leader, null, { timeout: 10_000 });
  const answered = await a.evaluate(() => Promise.race([
    window.__spike.lib.request('info').then(() => true),
    new Promise((r) => setTimeout(() => r(false), 10_000)),
  ]));
  assert.equal(answered, true);
  const { leaders } = await leaderOf();
  assert.equal(leaders.length, 1);
});

// Found on Samsung Internet, October 27: after the phone was unlocked, a hidden tab woke
// and took charge, and the tab being used carried on working through it.
test('a hidden tab that takes charge on its own hands the library to the tab being used', { skip, timeout: 60_000 }, async () => {
  const ctx = await browser.newContext();
  try {
    const tab = async () => {
      const p = await ctx.newPage();
      await p.goto(`${server.origin}/06-tabs/`);
      await p.waitForFunction(() => window.__spike?.lib.role === 'leader' || (window.__spike?.lib.role === 'follower' && window.__spike.lib.leader));
      return p;
    };
    const used = await tab();
    const hidden = await tab();
    await hidden.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await used.waitForFunction(() => window.__spike.lib.role === 'leader');
    // The hidden tab takes the library as it would on waking.
    await hidden.evaluate(() => window.__spike.lib.steal('woke', performance.now()));
    await used.waitForFunction(() => window.__spike.lib.role === 'leader' && window.__results.takeovers.at(-1)?.reason === 'shown', null, { timeout: 15_000 });
    assert.equal(await hidden.evaluate(() => window.__spike.lib.role), 'follower');
  } finally {
    await ctx.close();
  }
});
