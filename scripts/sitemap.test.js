import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { sitemap } from './sitemap.mjs';

const read = (/** @type {string} */ f) => readFileSync(new URL(`../app/public/${f}`, import.meta.url), 'utf8');

test('the sitemap is up to date (node scripts/sitemap.mjs), and robots.txt points to it', () => {
  assert.equal(read('sitemap.xml'), sitemap());
  assert.match(read('robots.txt'), /^Sitemap: https:\/\/seymourfeeds\.com\/sitemap\.xml$/m);
});

test('the Welcome page is a preview until Adam says otherwise: no search engine, no public page leads to it', () => {
  assert.match(read('welcome.html'), /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(sitemap(), /welcome|\/next/);
  for (const f of ['about.html', 'credits.html', 'privacy.html', 'terms.html', ...readdirSync(new URL('../app/public/help/', import.meta.url)).filter((f) => f.endsWith('.html')).map((f) => `help/${f}`)]) assert.doesNotMatch(read(f), /href="\/(welcome|next)/, f);
});

test('every picture on the Welcome page exists, has a size and says what it shows', () => {
  const images = [...read('welcome.html').matchAll(/<img src="(\/welcome\/[^"]+)"([^>]*)>/g)];
  assert.ok(images.length);
  for (const [, src, rest] of images) { assert.ok(readFileSync(new URL(`../app/public${src}`, import.meta.url)).length < 80_000, src); assert.match(rest, /width="\d+" height="\d+"/); assert.match(rest, /alt="[^"]{20,}"/); }
  for (const [, src] of read('welcome.html').matchAll(/srcset="([^"]+)"/g)) assert.ok(readFileSync(new URL(`../app/public${src}`, import.meta.url)).length < 80_000, src);
});

test('the page on how the library is locked is a preview too, and its numbers are the ones in the code', async () => {
  const html = read('welcome/locked.html'); const { KDF, newCode } = await import('../next/library/crypt.js'); const { PAGES } = await import('../next/library/library.js');
  assert.match(html, /<meta name="robots" content="noindex">/); assert.match(read('welcome.html'), /href="\/welcome\/locked"/); assert.doesNotMatch(html, /<script|\sstyle=/);
  assert.ok(html.includes(`${KDF.memory / 1024} MiB of memory, ${KDF.passes} passes, ${KDF.lanes} lane`)); assert.ok(html.includes(`${PAGES} sealed pages`)); assert.ok(html.includes(`${newCode().replace(/-/g, '').length} characters`));
  const { NEXT } = await import('../security/csp.js'); assert.deepEqual(NEXT['connect-src'], ["'self'"]); assert.deepEqual(NEXT['img-src'], ["'self'", 'data:', 'blob:']);
});
