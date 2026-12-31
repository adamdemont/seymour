// Loads the locked page again and again, soon after each load, and says when one never comes. node reload.mjs <seymour folder> <seconds>
import { createRequire } from 'node:module'; import path from 'node:path'; import os from 'node:os';
const root = path.resolve(process.argv[2]); const secs = Number(process.argv[3] ?? 60);
const { serve } = await import(path.join(root, 'next/browser/serve.mjs')); const { fake } = await import(path.join(root, 'next/browser/fake-sites.mjs'));
let pw; try { pw = createRequire('/')('playwright'); } catch { pw = createRequire(path.join(root, 'package.json'))('playwright-core'); }
const { url, close } = await serve(path.join(root, 'dist/'), 0, fake); const HOME = `${url}/next/`;
const ctx = await pw.chromium.launchPersistentContext(path.join(os.tmpdir(), `reload-${process.pid}`), { viewport: { width: 1280, height: 850 } }); console.log(ctx.browser()?.version());
const p = await ctx.newPage(); let log = []; let t0 = Date.now(); const jot = (x) => log.push(`${Date.now() - t0} ${x}`);
p.on('request', (r) => { if (r.isNavigationRequest()) jot('asks'); }); p.on('response', (r) => { if (r.request().isNavigationRequest()) jot(`answered ${r.status()} ${r.fromServiceWorker()}`); }); p.on('requestfailed', (r) => jot(`failed ${r.url().slice(-30)} ${r.failure()?.errorText}`)); p.on('framenavigated', () => jot('went')); p.on('load', () => jot('loaded')); p.on('console', (m) => { if (m.type() === 'error') jot(`error ${m.text().slice(0, 160)}`); });
await p.goto(HOME); await p.waitForSelector('#pw2'); await p.fill('#pw', 'a dimension of sound'); await p.fill('#pw2', 'a dimension of sound'); await p.click('button.primary'); await p.check('#kept'); await p.click('#openit'); await p.waitForSelector('#wname', { timeout: 60000 }); await p.waitForTimeout(4000); await p.goto('about:blank'); await p.goto(HOME); await p.waitForSelector('#pw');
const end = Date.now() + secs * 1000; let n = 0; let bad = 0; const slow = []; let mode = 0;
while (Date.now() < end) {
  n++; mode = (mode + 1) % 6; log = []; t0 = Date.now(); const wait = [0, 40, 90, 160, 260, 420][mode];
  await p.evaluate((w) => { document.body.dataset.old = '1'; setTimeout(() => location.reload(), w); }, wait);
  try { await p.waitForSelector('body:not([data-old]) #pw', { timeout: 5000 }); const t = Date.now() - t0 - wait; if (t > 1500) { slow.push(t); console.log(`SLOW ${t} ms after ${wait}: ${log.join(' | ')}`); } } catch { bad++; console.log(`STUCK at try ${n}, wait ${wait}: ${log.join(' | ')}`); await p.waitForTimeout(3000); console.log(`   later: ${log.join(' | ')}`); await p.goto(HOME, { timeout: 15000 }).catch((e) => console.log(`   goto: ${e.message.split('\n')[0]}`)); await p.waitForSelector('#pw', { timeout: 15000 }).catch(() => console.log('   still stuck')); }
}
console.log(`${n} reloads, ${bad} stuck, ${slow.length} slow`); await ctx.close(); close(); process.exit(0);
