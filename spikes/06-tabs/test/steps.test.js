// Spike 6's page as someone follows it: one main tab, its six steps pressed in order, and
// the helper tab it opens and closes. Headless Chromium can't leave a tab in the
// background for six minutes, so step 4's absence is stood in for: the helper tab gets
// the browser's freeze event, and the main tab is told it was away for seven minutes.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, chromiumPath } from '../../../security/browser.js';

const skip = chromiumPath() ? false : 'Chromium not found (set SEYMOUR_CHROMIUM)';
let server;
let browser;
before(async () => {
  if (skip) return;
  server = await serve();
  browser = await launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
});

test('the six steps, pressed in order in one main tab, put every result in one copy', { skip, timeout: 240_000 }, async () => {
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const errors = [];
  const watch = (p) => p.on('pageerror', (e) => errors.push(String(e)));
  const main = await context.newPage();
  watch(main);
  await main.goto(`${server.origin}/06-tabs/`);
  await main.waitForFunction(() => window.__spike.lib.role === 'leader');
  const outcome = (n) => main.textContent(`[data-outcome="${n}"]`);
  const done = (n, timeout = 90_000) => main.waitForSelector(`.step[data-step="${n}"].done`, { timeout });

  // Only step 1 can be pressed at first.
  assert.equal(await main.isDisabled('[data-step-button="1"]'), false);
  for (const n of [2, 3, 4, 5]) assert.equal(await main.isDisabled(`[data-step-button="${n}"]`), true);

  // 1: the helper tab opens from the tap.
  const [helperPage] = await Promise.all([context.waitForEvent('page'), main.click('[data-step-button="1"]')]);
  watch(helperPage);
  await done(1);
  assert.match(await helperPage.textContent('#helper-view .big'), /helper tab/);
  assert.equal(await helperPage.isVisible('#main-view'), false);

  // 2: speed, in charge and through the helper.
  await main.click('[data-step-button="2"]');
  await done(2);
  assert.match(await outcome(2), /^Done: all 10 checks passed/);

  // A reload of the main tab keeps what's been done.
  await main.reload();
  await main.waitForFunction(() => window.__spike.helper && (window.__spike.lib.role === 'leader' || window.__spike.lib.leader));
  await done(2, 5000);
  assert.equal(await main.locator('#results tr').count(), 10);

  // 3: hand-overs under a stream of changes.
  await main.click('[data-step-button="3"]');
  await done(3);
  assert.match(await outcome(3), /^Done: all \d+ checks passed/);

  // 4: Start puts the helper in charge; then the browser freezes it while "away".
  await main.evaluate(() => { window.__spike.settings.minAwayMs = 60_000; });
  await main.click('[data-step-button="4"]');
  await main.waitForFunction(() => /^Waiting: the helper tab is in charge/.test(document.querySelector('[data-outcome="4"]').textContent));
  assert.equal(await main.evaluate(() => window.__spike.lib.leader?.tab === window.__spike.helper.tab), true);
  // Back too soon: asked to leave again.
  await main.evaluate(() => { window.__results.steps[4].leftAt = Date.now() - 20_000; return window.__spike.cameBack(); });
  assert.match(await outcome(4), /^You came back after 0 min 20 s/);
  await helperPage.evaluate(() => document.dispatchEvent(new Event('freeze')));
  await main.waitForFunction(() => window.__results.steps[4].helperFrozen && window.__spike.lib.role === 'leader');
  await main.evaluate(() => { window.__results.steps[4].leftAt = Date.now() - 7 * 60_000; return window.__spike.cameBack(); });
  await done(4);
  assert.match(await outcome(4), /^Done after 7 min 0\d s away: all \d+ checks passed/);
  const back = await main.evaluate(() => window.__results.checks.find((c) => c.label.startsWith('Back from the background')));
  assert.match(back.detail, /helper tab was frozen by the browser/);
  assert.match(back.detail, /While you were away, the tab in charge changed: .*the tab in charge was frozen by the browser/);
  await helperPage.evaluate(() => document.dispatchEvent(new Event('resume')));

  // 5: the helper, in charge, closes during a stream of changes.
  await main.click('[data-step-button="5"]');
  await helperPage.waitForEvent('close', { timeout: 60_000 });
  await done(5);
  assert.match(await outcome(5), /^Done: all \d+ checks passed/);
  assert.equal(await main.textContent('[data-step-button="1"]'), 'Open the helper tab again');

  // 6: one copy holds every step.
  await main.click('[data-step-button="6"]');
  await done(6, 5000);
  const copied = JSON.parse(await main.evaluate(() => navigator.clipboard.readText()));
  assert.deepEqual(Object.keys(copied.steps).sort(), ['1', '2', '3', '4', '5', '6']);
  assert.equal(copied.checks.length, 21); // speed 10, hand-over 3, background 4, closing 4
  assert.ok(copied.takeovers.some((t) => t.reason === 'closed'));
  console.log(copied.checks.map((c) => `  ${c.label}: ${c.value ?? `${Math.round(c.ms)} ms`}`).join('\n'));
  assert.deepEqual(errors, []);
  await context.close();
});
