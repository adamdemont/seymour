// Container check (needs playwright and a local server on :8765 serving the built prototype): every tool with a sample-data result opens and shows it at phone and computer widths.
(async () => {
const { chromium } = require('playwright'); const b = await chromium.launch(); const errs = [];
for (const [n, vp] of [['computer', { width: 1366, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  const p = await b.newPage({ viewport: vp }); p.on('pageerror', (e) => errs.push(n + ': ' + e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.evaluate(() => { const S = { off: {}, starter: 'everything' }; for (const g of SEY.groups) for (const m of g.modules) S.off[g.id + '.' + m.id] = false; localStorage.setItem('seymour-in-depth-2', JSON.stringify(S)); }); await p.reload();
  for (const [hash, tool, want] of [['#m--finances--freestuff--owed', 'finances.freestuff.find-money', 'Treasury Hunt'], ['#m--safety--scams--check', 'safety.scams.number-check', 'Reported to the FTC'], ['#m--core--files', 'core.files.shred', 'Still keeping'], ['#m--core--tasks', 'core.tasks.weekly-review', 'Next two weeks'], ['#m--legal--contracts', 'legal.contracts.can-cancel', 'Cooling-Off'], ['#m--home--mail', 'home.mail.less-mail', 'OptOutPrescreen'], ['#m--health--medicines', 'health.medicines.refills', 'refill by'], ['#m--home--upkeep', 'home.upkeep.filters', '16x25x1'], ['#m--social--gifts', 'social.gifts.thanks', 'thank-you'], ['#m--social--gifts', 'social.gifts.budget', 'bought'], ['#m--business--inventory', 'business.inventory.profit', 'before what you paid'], ['#m--education--learning', 'education.learning.review', 'chmod 640'], ['#m--entertainment--games', 'entertainment.games.picker', 'Ticket to Ride'], ['#m--family--household', 'family.household.rotate', 'Walk Biscuit'], ['#m--food--groceries', 'food.groceries.use-soon', 'Leftover chili'], ['#m--government--elections', 'government.elections.reminders', 'Register by'], ['#m--hobbies--collections', 'hobbies.collections.value', 'Total:'], ['#m--local--attractions', 'local.attractions.free-today', 'Highbanks'], ['#m--nature--fungi', 'nature.fungi.feed', 'sourdough'], ['#m--personal--goals', 'personal.goals.review', 'Linux+'], ['#m--personal--journal', 'personal.journal.timeline', 'Enlisted']]) {
    await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(150);
    if (!tool) { console.log(n, hash, 'ok'); continue; }
    const btn = p.locator(`[data-act="tool"][data-arg="${tool}"]`).first();
    console.log(n, tool, 'button', await btn.count());
    if (await btn.count()) { await btn.click(); await p.waitForTimeout(150); const txt = await p.locator('[role=dialog]').first().innerText(); console.log('  has result:', txt.includes(want), ''); const ow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth); console.log('  overflow:', ow); await p.locator('.sh [data-act="close"]').first().click(); }
  }
}
console.log('errors', errs); await b.close(); })();
