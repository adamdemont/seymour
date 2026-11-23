// Spike 5 in Chromium: hostile items, the app's security rules, and the encrypted store.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { serve, launch, runSpike, chromiumPath, BEACON } from './browser.js';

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

test('under the app\'s rules, nothing from a hostile item gets through, runs or loads from outside', { skip }, async () => {
  const { results, outside, errors, report } = await runSpike(browser, `${server.origin}/05-security/`);
  if (results.failures.length) console.log(report);
  assert.deepEqual(errors, []);
  assert.deepEqual(results.hostile.problems, []);
  assert.deepEqual(results.ran, []);
  // The sanitizer left the browser nothing to refuse.
  assert.deepEqual(results.hostile.refusedByBrowser, []);
  // Nothing left the page for another site, and every image went through the proxy.
  assert.deepEqual(outside, []);
  assert.deepEqual(results.hostile.outside, []);
  // Exactly the images a reader should see, all through the proxy: a video's poster, one
  // size from each image list, a YouTube thumbnail. No pixels, no style images.
  assert.deepEqual(server.proxied.map((p) => p.url).sort(), [
    'https://evil.example/a.jpg', 'https://evil.example/a.webp', 'https://evil.example/poster.jpg', 'https://i.ytimg.com/vi/M7lc1UVf-VE/hqdefault.jpg',
  ]);
  assert.ok(server.proxied.every((p) => p.dest === 'image'));
  assert.deepEqual(results.rich, []);
  assert.deepEqual(results.added, []);
  assert.deepEqual(results.failures, []);
});

test('the page\'s own rules: no inline code, styles only from files, frames only from YouTube', { skip }, async () => {
  const { results } = await runSpike(browser, `${server.origin}/05-security/`);
  const p = results.policy;
  assert.equal(p.inlineScript, 'blocked');
  assert.equal(p.eval, 'blocked');
  assert.equal(p.trustedTypes, 'enforced');
  assert.deepEqual(p.styles, { sheet: 'blocked', attribute: 'blocked', fromCode: 'applied' });
  assert.equal(p.otherFrames, 'blocked');
  assert.equal(p.database.ok, true, p.database.error);
  assert.equal(p.database.evalBlocked, true);
  // Each refusal the page provoked on purpose shows up as a violation.
  const directives = new Set(results.violations.map((v) => v.directive));
  for (const d of ['style-src-elem', 'style-src-attr', 'frame-src']) assert.ok(directives.has(d), `${d} refused`);
});

test('the encrypted store keeps sign-ins only encrypted, under a key nothing can read out', { skip }, async () => {
  const { results } = await runSpike(browser, `${server.origin}/05-security/`);
  const s = results.secrets;
  assert.equal(s.error, undefined);
  assert.equal(s.readsBack, true);
  assert.equal(s.storedEncrypted, true);
  assert.equal(s.keyReadable, false);
  assert.equal(s.swapRefused, true);
  assert.deepEqual(s.libraryKey, { readableRefused: true, usable: true });
});

test('with no security headers at all, the sanitizer alone still stops every hostile item', { skip }, async () => {
  const { results, outside } = await runSpike(browser, `${server.origin}/nocsp/05-security/`);
  assert.deepEqual(results.hostile.problems, []);
  assert.deepEqual(results.ran, []);
  assert.deepEqual(results.hostile.outside, []);
  // The page's own probes run here (nothing refuses them); only the frame test leaves.
  assert.deepEqual(outside.filter((u) => !u.startsWith('https://example.com/')), []);
  assert.deepEqual(results.rich, []);
  assert.equal(results.policy.inlineScript, 'ran');
});

test('a script added on the way, as Cloudflare\'s Web Analytics does, is refused and reported', { skip }, async () => {
  const { results, outside } = await runSpike(browser, `${server.origin}/inject/05-security/`);
  assert.deepEqual(results.added, [BEACON]);
  assert.equal(results.beaconReported, undefined);
  assert.deepEqual(outside, []); // refused before it was requested
  assert.deepEqual(results.hostile.outside, []); // not blamed on the hostile items
  assert.equal(results.failures.length, 1);
  assert.match(results.failures[0], /added 1 script to the page \(static\.cloudflareinsights\.com\); the policy refused them/);
});

test('what the sanitizer turns things into', { skip }, async () => {
  const page = await browser.newPage();
  await page.goto(`${server.origin}/05-security/lib/NOTICE.md`);
  const out = await page.evaluate(async () => {
    const { default: DOMPurify } = await import('/05-security/lib/purify.es.mjs');
    const { createSanitizer, proxyImage } = await import('/05-security/lib/sanitize.js');
    const s = createSanitizer(DOMPurify, window);
    const item = (html, opts) => String(s.item(html, opts).html);
    return {
      utm: s.item('<a href="https://example.com/story?id=3&utm_source=feed&fbclid=abc">x</a>'),
      youtube: item('<iframe src="https://www.youtube-nocookie.com/embed/M7lc1UVf-VE?rel=0"></iframe>', { image: proxyImage('') }),
      vimeo: item('<p><iframe src="https://player.vimeo.com/video/1"></iframe></p>'),
      relative: item('<a href="/about">a</a><img src="pic.png">', { base: 'https://blog.example.com/posts/1' }),
      noBase: item('<a href="/about">a</a><img src="pic.png">'),
      ownSite: item(`<a href="${location.origin}/api/fetch?url=x">a</a><img src="${location.origin}/x.png">`),
      mailto: item('<a href="mailto:me@example.com">mail</a>'),
      foreign: item('<p>a</p><svg><text>t</text></svg><math><mi>x</mi></math><script>gone()</script><p>b</p>'),
      note: String(s.note('<p style="color: #c00; position: fixed; background: url(x); font-family: \'Open Sans\', sans-serif">hi <a href="https://example.com/">link</a></p><img src="https://example.com/x.png">').html),
      offProxy: item('<img src="https://example.com/x.png">', { image: () => null }),
      held: item('<p><img src="https://example.com/x.png" srcset="https://example.com/x2.png 2x" alt="A heron"></p>', { hold: true }),
    };
  });
  await page.close();
  assert.equal(out.utm.trackers, 2);
  assert.match(String(out.utm.html), /href="https:\/\/example\.com\/story\?id=3"/);
  assert.match(out.youtube, /^<a [^>]*href="https:\/\/www\.youtube\.com\/watch\?v=M7lc1UVf-VE"[^>]*data-seymour-video="M7lc1UVf-VE"[^>]*><img src="\/api\/fetch\?url=https%3A%2F%2Fi\.ytimg\.com/);
  assert.match(out.vimeo, /<a [^>]*href="https:\/\/player\.vimeo\.com\/video\/1"[^>]*>Embedded content from player\.vimeo\.com<\/a>/);
  assert.match(out.relative, /href="https:\/\/blog\.example\.com\/about"/);
  assert.match(out.relative, /src="https:\/\/blog\.example\.com\/posts\/pic\.png"/);
  assert.equal(out.noBase, '<a>a</a><img loading="lazy" decoding="async" referrerpolicy="no-referrer">');
  assert.doesNotMatch(out.ownSite, /api|x\.png/);
  assert.equal(out.mailto, '<a href="mailto:me@example.com">mail</a>');
  // SVG and MathML go with everything in them (DOMPurify won't move their contents into
  // HTML, a known way to confuse sanitizers); images in SVG format still show.
  assert.equal(out.foreign, '<p>a</p><p>b</p>');
  assert.equal(out.note, '<p style="color: #c00; font-family: \'Open Sans\', sans-serif">hi <a href="https://example.com/" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">link</a></p>');
  assert.equal(out.offProxy, '<img loading="lazy" decoding="async" referrerpolicy="no-referrer">');
  // Held until tapped: no address left where the browser would load it.
  assert.doesNotMatch(out.held, /\ssrc=|\ssrcset=/);
  assert.match(out.held, /data-sy-src="https:\/\/example\.com\/x\.png"/);
  assert.match(out.held, /data-sy-srcset="https:\/\/example\.com\/x2\.png 2x"/);
  assert.match(out.held, /alt="A heron"/);
});
