// A small web server for checks: dist/ with the same security headers as the live site (security/csp.js).
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path'; import { headers } from '../../security/csp.js';
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
export async function serve(root = process.env.DIST ?? new URL('../../dist/', import.meta.url).pathname, port = 0, relay = null) {
  const h = headers(); h['Content-Security-Policy'] = h['Content-Security-Policy'].replace(/; ?upgrade-insecure-requests/, ''); // plain http on this machine only
  const server = createServer(async (q, r) => { if (relay && q.url.startsWith('/api/')) { const [code, body] = relay(q.url); r.writeHead(code, { 'content-type': 'application/json', 'x-seymour-status': String(code) }); r.end(JSON.stringify(body)); return; } const p = decodeURIComponent(new URL(q.url, 'http://x').pathname); const f = path.join(root, p.endsWith('/') ? `${p}index.html` : p); if (!f.startsWith(root)) { r.writeHead(403).end(); return; } try { const b = await readFile(f); r.writeHead(200, { ...h, 'content-type': TYPE[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(b); } catch { r.writeHead(404, h).end('Not here'); } });
  await new Promise((ok) => { server.listen(port, '127.0.0.1', ok); }); return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
if (process.argv[1] === new URL(import.meta.url).pathname) console.log((await serve(undefined, Number(process.argv[2] ?? 8123))).url);
