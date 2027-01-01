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
});
