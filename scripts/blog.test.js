// The blog (scripts/blog.mjs): what's on the site is what the posts say, drafts never
// reach it, and the feed is one Seymour can follow.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { allPosts, blogFiles, readPost } from './blog.mjs';

const OUT = new URL('../app/public/blog/', import.meta.url);

test('app/public/blog/ is in step with blog/ (run node scripts/blog.mjs after changing a post)', () => {
  const want = blogFiles(allPosts());
  assert.deepEqual(readdirSync(OUT).sort(), Object.keys(want).sort());
  for (const [name, text] of Object.entries(want)) assert.equal(readFileSync(new URL(name, OUT), 'utf8'), text, name);
});

test('a draft never reaches the site; a published post gets its page, a place in the list and in the feed', () => {
  const head = (/** @type {string} */ draft) => `---\ntitle: Finding feeds & more\ndescription: How.\ndate: 2027-01-05\ndraft: ${draft}\n---\nRead [the help](/help/) or [a site](https://example.com).\n\n## Steps\n\n- one\n- **two**\n`;
  const hidden = blogFiles([readPost('2027-01-05-finding-feeds.md', head('true'))]);
  assert.deepEqual(Object.keys(hidden).sort(), ['feed.xml', 'index.html']);
  assert.doesNotMatch(hidden['index.html'] + hidden['feed.xml'], /finding-feeds/);
  const shown = blogFiles([readPost('2027-01-05-finding-feeds.md', head('false'))]);
  const post = shown['finding-feeds.html'];
  assert.match(post, /<title>Finding feeds &amp; more · Seymour<\/title>/);
  assert.match(post, /<a href="https:\/\/example\.com" target="_blank" rel="noopener">a site<\/a>/, 'another site opens in a new tab');
  assert.match(post, /<a href="\/help\/">the help<\/a>/);
  assert.match(post, /<h2>Steps<\/h2>\n<ul>\n<li>one<\/li>\n<li><strong>two<\/strong><\/li>\n<\/ul>/);
  assert.match(post, /href="\/feedback"/, 'the footer has the feedback form');
  assert.doesNotMatch(post, /<script|mailto:|tel:/);
  assert.match(shown['index.html'], /<a href="\/blog\/finding-feeds">Finding feeds &amp; more<\/a>/);
  assert.match(shown['feed.xml'], /<item>\n<title>Finding feeds &amp; more<\/title>\n<link>https:\/\/seymourfeeds\.com\/blog\/finding-feeds<\/link>/);
  assert.match(shown['feed.xml'], /<pubDate>Tue, 05 Jan 2027 12:00:00 GMT<\/pubDate>/);
});

test('a post missing its title, its date or with a bad name says which', () => {
  assert.throws(() => readPost('2027-01-05-x.md', 'no head'), /between two --- lines/);
  assert.throws(() => readPost('2027-01-05-x.md', '---\ndescription: d\ndate: 2027-01-05\n---\nx'), /title: is missing/);
  assert.throws(() => readPost('2027-01-05-x.md', '---\ntitle: t\ndescription: d\ndate: Jan 5\n---\nx'), /2027-01-15/);
  assert.throws(() => readPost('2027-01-05-Big Name.md', '---\ntitle: t\ndescription: d\ndate: 2027-01-05\n---\nx'), /lowercase/);
});
