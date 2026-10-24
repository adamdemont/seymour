// Copies the security modules into spike 5 and writes the site's security headers, so
// the spike always runs exactly the code and rules in security/. Run after changing
// either: npm run build:spike5. The tests fail if the copies are out of date.

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { headers, SPIKE } from './csp.js';

const root = new URL('../', import.meta.url);
const lib = new URL('spikes/05-security/lib/', root);

export const COPIES = {
  'sanitize.js': new URL('security/sanitize.js', root),
  'trackers.js': new URL('security/trackers.js', root),
  'corpus.js': new URL('security/corpus.js', root),
  'checks.js': new URL('security/checks.js', root),
  'secrets.js': new URL('security/secrets.js', root),
  'purify.es.mjs': new URL('node_modules/dompurify/dist/purify.es.mjs', root),
};

// The source map isn't shipped, so its comment would only cause a missing-file request.
const contents = (name) => {
  const text = readFileSync(COPIES[name], 'utf8');
  return name === 'purify.es.mjs' ? text.replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n') : text;
};

// Every page's address: index.html is served at its folder's address.
function pages(dir = new URL('spikes/', root), at = '/') {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'lib' && entry.name !== 'test') {
      out.push(...pages(new URL(`${entry.name}/`, dir), `${at}${entry.name}/`));
    } else if (entry.name === 'index.html') out.push(at);
    // Cloudflare serves other pages without .html (callback.html redirects to callback).
    else if (entry.name.endsWith('.html')) out.push(`${at}${entry.name.slice(0, -5)}`);
  }
  return out.sort();
}

// Cloudflare applies these to the static files it serves (docs/security.md). Only spike
// 5 gets the app's policy for now; the other spikes predate it.
export function headersFile() {
  const block = (path, h) => [path, ...Object.entries(h).map(([k, v]) => `  ${k}: ${v}`)].join('\n');
  return [
    '# Security headers for the static files. Written by security/build-spike.js from',
    '# security/csp.js; edit those, not this file.',
    '',
    block('/*', { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains', 'X-Content-Type-Options': 'nosniff' }),
    '',
    // no-transform: Cloudflare may not change Seymour's pages on the way, so none of its
    // features (Web Analytics, Rocket Loader, email obfuscation) can add a script.
    ...pages().flatMap((path) => [block(path, { 'Cache-Control': 'public, max-age=0, must-revalidate, no-transform' }), '']),
    // nosniff is already on every file (above); a header listed twice is sent twice.
    block('/05-security/*', Object.fromEntries(Object.entries(headers(SPIKE)).filter(([k]) => k !== 'X-Content-Type-Options'))),
    '',
  ].join('\n');
}

export const expected = () => ({
  ...Object.fromEntries(Object.keys(COPIES).map((name) => [new URL(name, lib).pathname, contents(name)])),
  [new URL('spikes/_headers', root).pathname]: headersFile(),
});

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(lib, { recursive: true });
  for (const [path, text] of Object.entries(expected())) writeFileSync(path, text);
  writeFileSync(new URL('NOTICE.md', lib), `# Third-party code in this folder

- \`purify.es.mjs\`: DOMPurify ${JSON.parse(readFileSync(new URL('node_modules/dompurify/package.json', root))).version}, by Cure53 and contributors, https://github.com/cure53/DOMPurify.
  Dual-licensed under the Apache License 2.0 and the Mozilla Public License 2.0; used here under the Apache License 2.0.

The other files are copies of Seymour's own \`security/\` modules, made by \`npm run build:spike5\`.
`);
  console.log('Spike 5 copies and spikes/_headers written.');
}
