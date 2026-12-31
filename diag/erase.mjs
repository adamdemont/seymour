import { createRequire } from 'node:module'; import path from 'node:path'; import os from 'node:os';
const root = path.resolve(process.argv[2]); const secs = Number(process.argv[3] ?? 60);
const { serve } = await import(path.join(root, 'next/browser/serve.mjs')); const { fake } = await import(path.join(root, 'next/browser/fake-sites.mjs'));
let pw; try { pw = createRequire('/')('playwright'); } catch { pw = createRequire(path.join(root, 'package.json'))('playwright-core'); }
const { url, close } = await serve(path.join(root, 'dist/'), 0, fake); const HOME = `${url}/next/`;
const ctx = await pw.chromium.launchPersistentContext(path.join(os.tmpdir(), `erase-${process.pid}`), { viewport: { width: 1280, height: 850 } });
const p = await ctx.newPage(); p.setDefaultTimeout(9000); let log = []; let t0 = Date.now(); const jot = (x) => log.push(`${Date.now() - t0} ${x}`);
p.on('dialog', (d) => { jot(`asked ${d.type()}`); d.accept().then(() => jot('accepted'), (e) => jot(`not accepted ${e.message.slice(0, 80)}`)); });
p.on('request', (r) => { if (r.isNavigationRequest()) jot('asks'); }); p.on('response', (r) => { if (r.request().isNavigationRequest()) jot(`answered ${r.status()} ${r.fromServiceWorker()}`); }); p.on('requestfailed', (r) => jot(`failed ${r.url().slice(-16)} ${r.failure()?.errorText}`)); p.on('framenavigated', () => jot('went')); p.on('load', () => jot('loaded')); p.on('console', (m) => { if (m.type() === 'error') jot(`error ${m.text().slice(0, 160)}`); }); p.on('pageerror', (e) => jot(`pageerror ${String(e).slice(0, 160)}`));
const cdp = await ctx.newCDPSession(p);
const again = async () => { await p.evaluate(() => { document.body.dataset.old = '1'; setTimeout(() => location.reload(), 0); }); await p.waitForSelector('body:not([data-old])', { state: 'attached' }); };
const end = Date.now() + secs * 1000; let n = 0; let bad = 0;
while (Date.now() < end) {
  n++; let at = 'start'; log = []; t0 = Date.now();
  try {
    await p.goto(HOME); await p.waitForSelector('#pw2'); await p.fill('#pw', 'a dimension of sound'); await p.fill('#pw2', 'a dimension of sound'); await p.click('button.primary'); await p.check('#kept'); await p.click('#openit'); await p.waitForSelector('#wname', { timeout: 60000 }); at = 'lock';
    await p.evaluate(() => { location.reload(); }).catch(() => {}); await p.waitForSelector('#pw', { timeout: 15000 }); await again(); await p.waitForSelector('#pw'); at = 'erase'; log = []; t0 = Date.now();
    await p.click('button:has-text("I lost both")'); await p.fill('.lockbox input', 'delete'); await p.click('button.danger'); jot('pressed'); await p.waitForSelector('#pw2');
  } catch (e) {
    bad++; const ask = (x) => Promise.race([cdp.send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }).then((r) => JSON.stringify(r.result?.value ?? r)), new Promise((ok) => { setTimeout(() => ok('no answer'), 3000); })]).catch((y) => String(y));
    console.log(`STUCK try ${n} at ${at}: ${e.message.split('\n')[0]} | ${log.slice(-30).join(' | ')}`); console.log(`  simple: ${await ask('1+1')} text: ${await ask('document.body.innerText.slice(0,200)')} busy: ${await ask('[...document.querySelectorAll("button")].map(b=>b.textContent+b.disabled).join()')} dbs: ${await ask('indexedDB.databases().then(x=>x.map(y=>y.name).join())')} locks: ${await ask('navigator.locks.query().then(x=>JSON.stringify(x))')} caches: ${await ask('caches.keys().then(x=>x.join())')} opfs: ${await ask('navigator.storage.getDirectory().then(()=>"ok")')}`);
    if (bad > 5) break; await p.goto('about:blank', { timeout: 15000 }).catch(() => {}); await p.goto(HOME).catch(() => {}); await p.evaluate(async () => { for (const d of await indexedDB.databases()) indexedDB.deleteDatabase(d.name); }).catch(() => {});
  }
}
console.log(`${n} times, ${bad} stuck`); await ctx.close().catch(() => {}); close(); process.exit(0);
