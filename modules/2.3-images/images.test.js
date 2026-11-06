// The Images module with the core (docs/modules/2.3-images.md): detection by Flickr's and
// Pixelfed's addresses and by pictures with few words (2.3), and each item's gallery from
// its Media RSS and its text, with alt text and captions, tracking pixels and emoji left
// out (2.3.1).

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { setCatalog } from '../../core/catalog.js';
import { registerModule, resetModules, detectType, moduleWords, itemType, feedTypes, refineItems } from '../../core/modules.js';
import { parseFeed } from '../../core/feed-parse.js';
import en from '../../app/catalog/en.js';
import blogs from '../1.1-blogs/module.js';
import images from './module.js';
import settings from './settings.js';
import { picturesIn, picturesOf } from './pictures.js';

register(`data:text/javascript,${encodeURIComponent(`
  import { readFileSync } from 'node:fs';
  export async function resolve(specifier, context, next) {
    const q = specifier.indexOf('?');
    if (q > 0 && /\\?(worker&url|raw)$/.test(specifier)) {
      const r = await next(specifier.slice(0, q), context);
      return { url: r.url + specifier.slice(q), format: 'module', shortCircuit: true };
    }
    return next(specifier, context);
  }
  export async function load(url, context, next) {
    if (url.endsWith('?worker&url')) return { format: 'module', source: 'export default ' + JSON.stringify(url.replace(/\\?.*$/, '')) + ';', shortCircuit: true };
    if (url.endsWith('?raw')) return { format: 'module', source: 'export default ' + JSON.stringify(readFileSync(new URL(url.replace(/\\?raw$/, '')), 'utf8')) + ';', shortCircuit: true };
    return next(url, context);
  }`)}`);
const { values } = await import('../../core/settings.js');

resetModules();
registerModule(blogs);
registerModule(images);
setCatalog('en-US', { ...en, ...moduleWords() });
beforeEach(() => { values.value = {}; });

// Flickr's public feed: Media RSS with each photo's title and description.
const FLICKR = `<?xml version="1.0" encoding="utf-8"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
<title>Uploads from Ada</title>${[1, 2, 3].map((n) => `<entry><title>Pitcher ${n}</title><link rel="alternate" type="text/html" href="https://www.flickr.com/photos/ada/${n}/"/><id>tag:flickr.com,2005:/photo/${n}</id>
<published>2026-11-0${n}T10:00:00Z</published><content type="html">&lt;p&gt;&lt;a href="https://www.flickr.com/photos/ada/${n}/"&gt;&lt;img src="https://live.staticflickr.com/1/${n}_m.jpg" width="240" height="180" alt="Pitcher ${n}" /&gt;&lt;/a&gt;&lt;/p&gt;</content>
<link rel="enclosure" type="image/jpeg" href="https://live.staticflickr.com/1/${n}_b.jpg"/>
<media:content url="https://live.staticflickr.com/1/${n}_b.jpg" type="image/jpeg" medium="image" width="1024" height="768"/><media:title>Pitcher ${n}</media:title><media:description type="html">&lt;p&gt;A green pitcher, ${n}.&lt;/p&gt;</media:description>
<media:thumbnail url="https://live.staticflickr.com/1/${n}_s.jpg" height="75" width="75"/></entry>`).join('')}</feed>`;

test('2.3: Flickr\'s and Pixelfed\'s feeds are Images by their address; a feed of pictures with few words is too; a blog with pictures isn\'t', () => {
  const feed = parseFeed(FLICKR);
  assert.deepEqual(detectType({ url: 'https://www.flickr.com/services/feeds/photos_public.gne?id=1&format=atom', feed }), { type: 'Images', itemType: 'Image', reason: 'Flickr’s photos' });
  assert.equal(detectType({ url: 'https://pixelfed.social/users/ada.atom', feed }).reason, 'A Pixelfed account’s photos');
  assert.equal(detectType({ url: 'https://comic.example/rss', feed }).reason, 'Pictures and few words in 3 of 3 items');
  const words = Array.from({ length: 120 }, () => 'word').join(' ');
  const blog = parseFeed(`<?xml version="1.0"?><rss version="2.0"><channel><title>B</title>${[1, 2, 3].map((n) => `<item><title>Post ${n}</title><guid>${n}</guid><description><![CDATA[<p><img src="https://b.example/${n}.jpg"> ${words}</p>]]></description></item>`).join('')}</channel></rss>`);
  assert.equal(detectType({ url: 'https://b.example/feed', feed: blog }).type, 'Blogs', 'pictures with long posts are a blog');
  assert.deepEqual(feedTypes().map((f) => f.type), ['Images', 'Blogs']);
  const plug = itemType('Image');
  assert.deepEqual([plug?.gallery, plug?.layoutSetting, plug?.gallerySizeSetting, plug?.ownImage], [true, 'images_layout', 'images_tile', true]);
  assert.deepEqual(settings.map((s) => [s.key, s.fallback]), [['images_layout', 'gallery'], ['images_tile', 'medium'], ['images_full', 'opened'], ['images_captions', true], ['images_read_full', true]]);
});

test('2.3.1: each item\'s gallery: its Media RSS pictures with their titles and descriptions, then its text\'s, once each', async () => {
  const feed = parseFeed(FLICKR);
  assert.deepEqual(feed.items[0].media, [{ url: 'https://live.staticflickr.com/1/1_b.jpg', width: 1024, height: 768, caption: 'Pitcher 1', alt: 'A green pitcher, 1.' }], 'the core reads Media RSS, the enclosure the same picture');
  await refineItems(feed.items, feed, { itemType: 'Image', platform: null });
  assert.deepEqual(feed.items[0].media?.map((p) => [p.url, p.caption, p.alt]), [
    ['https://live.staticflickr.com/1/1_b.jpg', 'Pitcher 1', 'A green pitcher, 1.'],
    ['https://live.staticflickr.com/1/1_m.jpg', null, 'Pitcher 1'],
  ]);
  assert.equal(feed.items[0].image, 'https://live.staticflickr.com/1/1_s.jpg', 'the feed\'s thumbnail for the tile');
  // Load with the list: the tile is the full picture.
  values.value = { images_full: 'list' };
  const again = parseFeed(FLICKR);
  await refineItems(again.items, again, { itemType: 'Image', platform: null });
  assert.equal(again.items[0].image, 'https://live.staticflickr.com/1/1_b.jpg');
  // A blog's items are left alone.
  const blog = parseFeed(FLICKR);
  await refineItems(blog.items, blog, { itemType: 'Article', platform: null });
  assert.equal(blog.items[0].media?.length, 1);
});

test('2.3.1: pictures in an item\'s text: a figure\'s caption, the alt text, lazy images\' addresses; no tracking pixels or emoji', () => {
  const html = `<figure><img src="/strip-1.png" alt="Two pitchers talking" width="800" height="300"><figcaption>Episode 1: <em>Hello</em></figcaption></figure>
    <p><img data-src="https://comic.example/strip-2.png" title="The joke"></p>
    <img src="https://t.example/pixel.gif" width="1" height="1"><img class="wp-smiley emoji" src="https://s.w.org/images/core/emoji/15/72x72/1f600.png" alt="😀">
    <img src="javascript:alert(1)">`;
  assert.deepEqual(picturesIn(html, 'https://comic.example/1/'), [
    { url: 'https://comic.example/strip-1.png', width: 800, height: 300, caption: 'Episode 1: Hello', alt: 'Two pitchers talking' },
    { url: 'https://comic.example/strip-2.png', width: null, height: null, caption: 'The joke', alt: null },
  ]);
  const merged = picturesOf(/** @type {any} */ ({ media: [{ url: 'https://comic.example/strip-1.png', width: null, height: null, caption: null, alt: null }], content: html, url: 'https://comic.example/1/' }));
  assert.deepEqual(merged[0], { url: 'https://comic.example/strip-1.png', width: 800, height: 300, caption: 'Episode 1: Hello', alt: 'Two pitchers talking' }, 'what one source leaves out, from the other');
});
