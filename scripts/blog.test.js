// The blog (scripts/blog.mjs): what's on the site is what the posts say, drafts never
// reach it, and the feed is one Seymour can follow.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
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
  assert.match(post, /<h2 id="steps">Steps<\/h2>\n<ul>\n<li>one<\/li>\n<li><strong>two<\/strong><\/li>\n<\/ul>/);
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

test('every post earns its place: a drawing, a tool, pictures that say what they show, and links out and in (Adam, January 2, 2027)', () => {
  const files = blogFiles(allPosts());
  for (const p of allPosts().filter((x) => !x.draft)) {
    const html = files[`${p.slug}.html`]; const words = html.match(/<article>([\s\S]*)<\/article>/)?.[1] ?? '';
    assert.match(html, /class="art /, `${p.slug} has a drawing`);
    assert.match(words, /<section class="tool"/, `${p.slug} has a tool`);
    const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
    assert.deepEqual(scripts.map((m) => [m[1], m[2]]), [[` type="module" src="/blog-files/${p.script}.js"`, '']], 'its own script, never words run as code');
    assert.ok(existsSync(new URL(`../app/public/blog-files/${p.script}.js`, import.meta.url)));
    assert.doesNotMatch(html, /\sstyle=|\son[a-z]+=/i);
    const pictures = [...words.matchAll(/<img src="([^"]+)" width="\d+" height="\d+" alt="([^"]{20,})"/g)];
    assert.equal(pictures.length, (words.match(/<img/g) ?? []).length); assert.ok(pictures.length >= 2, `${p.slug} has pictures`);
    for (const [, src] of pictures) assert.ok(existsSync(new URL(`../app/public${src}`, import.meta.url)), src);
    for (const a of words.match(/<a [^>]*href="https?:[^>]*>/g) ?? []) assert.match(a, /target="_blank" rel="noopener"/, a);
    assert.ok((words.match(/href="https:/g) ?? []).length >= 4 && /href="\/(follow|settings)/.test(words), `${p.slug} links out and into the app`);
    for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes(`id="${id}"`), `#${id}`);
  }
  assert.doesNotMatch(files['feed.xml'], /&lt;input|&lt;form|src=&quot;\//, 'a feed reader gets the words and pictures, not the tools');
});
