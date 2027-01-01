// Runs spike 5 in a real browser for the tests: a small local server that serves spikes/
// with the same headers Cloudflare applies (spikes/_headers), and Chromium driven by
// Playwright. /nocsp/... serves the same files with no security headers, to show the
// sanitizer is enough on its own. /inject/... adds a script to each page on the way, as
// Cloudflare's Web Analytics does. /api/fetch stands in for the relay's image proxy.

import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const SPIKES = fileURLToPath(new URL('../spikes/', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.wasm': 'application/wasm', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.md': 'text/plain',
};
export const BEACON = 'https://static.cloudflareinsights.com/beacon.min.js/v123';
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/6X8nLwAAAAASUVORK5CYII=', 'base64');

// spikes/_headers: "path pattern" lines, each followed by indented "Name: value" lines.
export function readHeaders(text = readFileSync(join(SPIKES, '_headers'), 'utf8')) {
  const rules = [];
  for (const line of text.split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    if (!/^\s/.test(line)) rules.push({ pattern: line.trim(), headers: {} });
    else {
      const at = line.indexOf(':');
      rules.at(-1).headers[line.slice(0, at).trim()] = line.slice(at + 1).trim();
    }
  }
  return rules;
}

const matches = (pattern, path) => (pattern.endsWith('*') ? path.startsWith(pattern.slice(0, -1)) : path === pattern);

export function serve({ https = false } = {}) {
  const rules = readHeaders();
  const proxied = [];
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/fetch') {
      proxied.push({ url: url.searchParams.get('url'), dest: req.headers['sec-fetch-dest'] });
      res.writeHead(200, { 'content-type': 'image/png', 'content-security-policy': "default-src 'none'; sandbox" });
      res.end(PIXEL);
      return;
    }
    const bare = url.pathname.startsWith('/nocsp/');
    const inject = url.pathname.startsWith('/inject/');
    const path = bare ? url.pathname.slice('/nocsp'.length) : inject ? url.pathname.slice('/inject'.length) : url.pathname;
    let file = normalize(join(SPIKES, decodeURIComponent(path)));
    if (!file.startsWith(SPIKES)) { res.writeHead(403); res.end(); return; }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) { res.writeHead(404); res.end('Not found'); return; }
    const headers = { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' };
    if (!bare) {
      for (const rule of rules) {
        if (!matches(rule.pattern, path)) continue;
        for (const [k, v] of Object.entries(rule.headers)) {
          // This server is plain http on 127.0.0.1, where upgrading requests to https
          // would break every request. It changes nothing the tests check.
          headers[k] = k === 'Content-Security-Policy' ? v.replace(/;\s*upgrade-insecure-requests/, '') : v;
        }
      }
      delete headers['Strict-Transport-Security'];
    }
    res.writeHead(200, headers);
    let body = readFileSync(file);
    if (inject && file.endsWith('.html')) {
      body = body.toString().replace('</body>', `<script defer src="${BEACON}" data-cf-beacon='{"token":"x"}'></script></body>`);
    }
    res.end(body);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ origin: `http://127.0.0.1:${port}`, proxied, close: () => new Promise((r) => server.close(r)) });
    });
  });
}

// Chromium, if this machine has it (the cloud workspace does; set SEYMOUR_CHROMIUM elsewhere).
export const chromiumPath = () => [process.env.SEYMOUR_CHROMIUM, '/opt/pw-browsers/chromium'].find((p) => p && existsSync(p)) || null;

// The app's own browser tests (app/frame.test.js) also run in Safari's engine and Firefox's
// (SEYMOUR_ENGINE=webkit or firefox, as the checks' Engines job does, with Playwright's own
// builds of them); everything else runs in Chromium.
export const ENGINE = /** @type {'chromium' | 'webkit' | 'firefox'} */ (process.env.SEYMOUR_ENGINE || 'chromium');
/** Whether the engine the tests asked for is here to run. */
export const engineReady = () => (ENGINE === 'chromium' ? Boolean(chromiumPath()) : true);

export async function launch({ engine = 'chromium' } = {}) {
  const pw = await import('playwright-core');
  if (engine === 'chromium') return pw.chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox'] });
  if (engine !== 'firefox') return pw[engine].launch();
  // Firefox lets a page read the clipboard back only with its own testing setting. Nothing listens at the proxy's
  // address, so every request that leaves this machine is refused without the tests stepping into each one.
  return pw.firefox.launch({ proxy: { server: 'http://127.0.0.1:9', bypass: '127.0.0.1' }, firefoxUserPrefs: { 'dom.events.testing.asyncClipboard': true } });
}

// Opens a page and waits for spike 5 to finish. Every request that leaves the local
// server is refused and recorded.
export async function runSpike(browser, url) {
  const context = await browser.newContext();
  const outside = [];
  const errors = [];
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === '127.0.0.1') return route.continue();
    outside.push(u.href);
    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.waitForFunction(() => window.__results?.done, null, { timeout: 60_000 });
  const results = await page.evaluate(() => JSON.parse(JSON.stringify(window.__results)));
  const report = await page.textContent('#report');
  await context.close();
  return { results, outside, errors, report };
}
