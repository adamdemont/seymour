// Tracker stripping: which parameters go, which images are pixels, which links are YouTube.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanLink, isTrackingPixel, youtubeId } from './trackers.js';

test('tracking parameters are removed, and nothing else', () => {
  const cases = [
    ['https://example.com/a?utm_source=rss&utm_medium=feed', 'https://example.com/a', 2],
    ['https://example.com/a?id=7&fbclid=x&gclid=y', 'https://example.com/a?id=7', 2],
    ['https://example.com/a?mc_cid=1&mc_eid=2#top', 'https://example.com/a#top', 2],
    ['https://youtu.be/M7lc1UVf-VE?si=abc', 'https://youtu.be/M7lc1UVf-VE', 1],
    ['https://open.spotify.com/episode/1?si=abc', 'https://open.spotify.com/episode/1', 1],
    ['https://x.com/user/status/1?s=20&t=abc', 'https://x.com/user/status/1', 2],
    // Kept: these names mean something elsewhere, or always do.
    ['https://github.com/o/r/blob/main/x?ref=main', 'https://github.com/o/r/blob/main/x?ref=main', 0],
    ['https://example.com/search?q=utm&s=20&si=3', 'https://example.com/search?q=utm&s=20&si=3', 0],
    ['mailto:me@example.com?utm_source=x', 'mailto:me@example.com?utm_source=x', 0],
    ['not a link', 'not a link', 0],
  ];
  for (const [from, to, n] of cases) assert.deepEqual(cleanLink(from), { url: to, removed: n }, from);
});

test('tracking pixels are recognized by size or by who serves them', () => {
  const pixels = [
    { src: 'https://example.com/a.gif', width: '1', height: '1' },
    { src: 'https://example.com/a.gif', width: '0', height: '0px' },
    { src: 'https://feeds.feedburner.com/~r/blog/~4/abc' },
    { src: 'https://pixel.wp.com/b.gif?blog=1' },
    { src: 'https://medium.com/_/stat?event=post.clientViewed' },
    { src: 'https://example.us1.list-manage.com/track/open.php?u=1' },
    { src: 'https://www.google-analytics.com/collect?v=1' },
    { src: 'https://news.example.com/matomo.php?idsite=1' },
  ];
  const images = [
    { src: 'https://example.com/photo.jpg', width: '800', height: '1' },
    { src: 'https://example.com/photo.jpg' },
    { src: 'https://medium.com/max/1024/photo.png' },
    { src: '' },
  ];
  for (const p of pixels) assert.equal(isTrackingPixel(p), true, p.src);
  for (const p of images) assert.equal(isTrackingPixel(p), false, p.src);
});

test('YouTube links and embeds are recognized in every form', () => {
  for (const u of ['https://www.youtube.com/watch?v=M7lc1UVf-VE', 'https://youtu.be/M7lc1UVf-VE', 'https://m.youtube.com/watch?v=M7lc1UVf-VE&t=3',
    'https://www.youtube.com/embed/M7lc1UVf-VE', 'https://www.youtube-nocookie.com/embed/M7lc1UVf-VE?rel=0', 'https://www.youtube.com/shorts/M7lc1UVf-VE',
    'https://www.youtube.com/live/M7lc1UVf-VE']) assert.equal(youtubeId(u), 'M7lc1UVf-VE', u);
  for (const u of ['https://www.youtube.com/', 'https://www.youtube.com/watch?v=short', 'https://evil.example/watch?v=M7lc1UVf-VE', 'https://youtube.com.evil.example/embed/M7lc1UVf-VE']) {
    assert.equal(youtubeId(u), null, u);
  }
});
