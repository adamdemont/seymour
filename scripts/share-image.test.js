// A shared link to Seymour shows a wide card: the page names a 1200 × 630 picture that is
// really there, at that size, small enough for chat apps' previews, with words for it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const page = readFileSync(root + 'app/index.html', 'utf8');
const meta = (/** @type {string} */ key) => page.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)">`))?.[1];

/** A JPEG's width and height, from its start-of-frame marker. @param {Buffer} b */
function jpegSize(b) {
  assert.equal(b.readUInt16BE(0), 0xffd8, 'a JPEG');
  for (let i = 2; i < b.length;) {
    const marker = b.readUInt16BE(i);
    if (marker >= 0xffc0 && marker <= 0xffcf && ![0xffc4, 0xffc8, 0xffcc].includes(marker)) return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error('no size in the JPEG');
}

test('Shared links show the wide picture, 1200 × 630, with words for it', () => {
  assert.equal(meta('og:image'), 'https://seymourfeeds.com/share.jpg');
  assert.equal(meta('twitter:image'), meta('og:image'));
  assert.equal(meta('twitter:card'), 'summary_large_image');
  assert.equal(meta('og:image:width'), '1200');
  assert.equal(meta('og:image:height'), '630');
  assert.match(meta('og:image:alt') ?? '', /Everything you follow, in one place/);
  assert.equal(meta('twitter:image:alt'), meta('og:image:alt'));

  const file = readFileSync(root + 'app/public/share.jpg');
  assert.deepEqual(jpegSize(file), { width: 1200, height: 630 });
  assert.ok(file.length < 300 * 1024, `under 300 KB for chat apps' previews (${file.length} bytes)`);
});
