// 0.4.1: a page's feed links are found without a DOM, relative addresses made whole.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedLinks, completeAddress, looksLikeAddress } from './addresses.js';

test('feed links in a page head', () => {
  const html = `<!doctype html><html><head><title>x</title><!-- <link rel="alternate" type="application/rss+xml" href="/no"> -->
  <link rel="stylesheet" href="/s.css"><link rel="alternate" type="application/rss+xml" title="Posts &amp; more" href="/feed.xml">
  <link rel='alternate' type='application/atom+xml' href='https://other.example/atom'>
  <link rel="alternate" type="application/feed+json" href=feed.json>
  <link rel="alternate" type="text/html" hreflang="fr" href="/fr/"></head><body></body></html>`;
  assert.deepEqual(feedLinks(html, 'https://site.example/blog/'), [
    { url: 'https://site.example/feed.xml', title: 'Posts & more' },
    { url: 'https://other.example/atom', title: '' },
    { url: 'https://site.example/blog/feed.json', title: '' },
  ]);
});

test('a <base> tag changes where relative links point', () => {
  const html = `<head><base href="https://cdn.example/root/"><link rel="alternate" type="application/rss+xml" href="rss"></head>`;
  assert.deepEqual(feedLinks(html, 'https://site.example/'), [{ url: 'https://cdn.example/root/rss', title: '' }]);
});

test('what was typed becomes an address, or not', () => {
  assert.equal(completeAddress('example.com'), 'https://example.com/');
  assert.equal(completeAddress(' http://example.com/feed '), 'http://example.com/feed');
  assert.equal(completeAddress('ftp://example.com'), null);
  assert.equal(completeAddress('just words'), null);
  assert.equal(looksLikeAddress('the verge'), false);
  assert.equal(looksLikeAddress('theverge.com'), true);
  assert.equal(looksLikeAddress('https://x.y/z'), true);
});
