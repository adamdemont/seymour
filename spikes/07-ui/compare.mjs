// Runs each framework's app (built by build.mjs) in Chromium under Seymour's real security
// rules (security/csp.js) and records whether it works, what the browser refused, and how
// long it took. ALLOW=1 also allows each framework's own HTML policy, for Lit and Svelte.

import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { headers, SPIKE } from '../../security/csp.js';
import { launch } from '../../security/browser.js';

const OWN_POLICY = { lit: 'lit-html', svelte: 'svelte-trusted-html' };
const ALLOW = process.env.ALLOW === '1';
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const server = http.createServer((req, res) => {
  if (req.url === '/favicon.ico') { res.writeHead(204); res.end(); return; } // browsers ask for one
  const f = `out${new URL(req.url, 'http://x').pathname}`;
  if (!existsSync(f)) { res.writeHead(404); res.end(); return; }
  const name = f.split('/').pop().split('.')[0];
  const policy = ALLOW && OWN_POLICY[name] ? { ...SPIKE, 'trusted-types': [...SPIKE['trusted-types'], OWN_POLICY[name]] } : SPIKE;
  res.writeHead(200, { 'Content-Type': TYPES[f.split('.').pop()], ...headers(policy) });
  res.end(readFileSync(f));
}).listen(0);
const { port } = server.address();
const browser = await launch();
const sizes = JSON.parse(readFileSync('out/sizes.json'));
const out = {};
for (const name of (process.env.ONLY ?? 'vanilla,preact,react,lit,svelte,solid').split(',')) {
  const page = await browser.newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message.slice(0, 160)}`));
  await page.addInitScript(() => {
    window.__violations = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violations.push(`${e.violatedDirective} ${e.blockedURI} ${e.sample ?? ''}`.slice(0, 160)));
  });
  await page.goto(`http://localhost:${port}/${name}.html`);
  await page.waitForFunction(() => window.__mounted != null, null, { timeout: 10000 }).catch(() => problems.push('never mounted'));
  const mounted = await page.evaluate(() => window.__mounted);
  let ok = true; const steps = {};
  try {
    steps.rows = await page.evaluate(() => document.querySelectorAll('#list li').length);
    steps.body = await page.evaluate(() => document.querySelector('#body')?.innerHTML.includes('<b>item</b>'));
    const t = Date.now();
    await page.click('#all');
    await page.waitForFunction(() => !document.querySelector('#list li.unread'));
    steps.markAllMs = Date.now() - t;
    await page.click('#list li:first-child button.t');
    await page.waitForFunction(() => document.querySelector('#list li:first-child').className === 'unread');
    await page.fill('#q', 'Item 19');
    await page.waitForFunction(() => document.querySelectorAll('#list li').length === 111);
    steps.note = await page.isVisible('#note');
    steps.color = await page.evaluate(() => getComputedStyle(document.querySelector('#list li')).borderLeftColor);
  } catch (e) { ok = false; problems.push(`step failed: ${e.message.split('\n')[0].slice(0, 120)}`); }
  const violations = await page.evaluate(() => window.__violations);
  const refused = {};
  for (const v of violations) refused[v.trim()] = (refused[v.trim()] ?? 0) + 1;
  out[name] = { gzipKB: +(sizes[name].gzip / 1024).toFixed(1), mountMs: mounted && +mounted.toFixed(1), ...steps,
    ok: ok && !problems.length && !violations.length, refused, problems: [...new Set(problems)].slice(0, 4) };
  await page.close();
}
await browser.close();
server.close();
console.log(JSON.stringify(out, null, 1));
