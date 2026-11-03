import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageInfo } from './page-info.js';

test('title, description, author and image from a page head', () => {
  const html = `<!doctype html><html><head><title>Fallback &amp; title</title>
  <meta property="og:title" content="The real title"><meta name="description" content="A plain description">
  <meta property="og:description" content="The og description"><meta name="author" content="Ada L."><meta property="og:image" content="/pic.jpg">
  <meta property="og:site_name" content="Field Notes"></head><body></body></html>`;
  assert.deepEqual(pageInfo(html, 'https://fieldnotes.example/posts/1'), { title: 'The real title', description: 'The og description', author: 'Ada L.', image: 'https://fieldnotes.example/pic.jpg', site: 'Field Notes' });
  assert.deepEqual(pageInfo('<title>Only &#8220;this&#8221;</title>', 'https://x.example/'), { title: 'Only “this”', description: null, author: null, image: null, site: null });
});
