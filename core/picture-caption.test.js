import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captionFor, isPictureLink, tooSmall } from './picture-caption.js';

test('a description that says something becomes the caption', () => {
  assert.equal(captionFor('A heron standing in shallow water at dawn'), 'A heron standing in shallow water at dawn');
  assert.equal(captionFor('  Two   owls\non a branch '), 'Two owls on a branch');
  assert.equal(captionFor('Image 3: a map of the trail'), 'Image 3: a map of the trail');
});

test('file names, placeholders, custom emoji and nothing make no caption', () => {
  for (const alt of [null, undefined, '', ' ', 'ok', 'IMG_2041.JPG', 'photo.png', 'DSC 0012', 'PXL_20261103_154210', 'Screenshot 2026-11-02 at 10.14.33',
    'image', 'Image', 'an image', 'Photo', 'featured image', 'Untitled 2', 'logo', 'thumbnail', ':blobcat:', '1234', '—']) {
    assert.equal(captionFor(alt), null, String(alt));
  }
});

test('words already beside the picture are not shown twice', () => {
  assert.equal(captionFor('A heron at dawn', ['A heron at dawn.']), null);
  assert.equal(captionFor('A heron at dawn', ['Photo: A heron at dawn, by Kim Lee']), null);
  assert.equal(captionFor('A heron at dawn in the marsh beside the old mill', ['the marsh beside the old mill']), null);
  assert.equal(captionFor('A heron at dawn', ['The next paragraph talks about something else']), 'A heron at dawn');
  assert.equal(captionFor('A heron at dawn', ['dawn']), 'A heron at dawn');
});

test('a link to a picture opens it; a link to a page stays a link', () => {
  assert.equal(isPictureLink('https://example.org/full/heron.jpg'), true);
  assert.equal(isPictureLink('https://example.org/full/heron.JPEG?w=2000'), true);
  assert.equal(isPictureLink('https://example.org/2026/11/herons/'), false);
  assert.equal(isPictureLink('https://example.org/photo.php?id=4'), false);
  assert.equal(isPictureLink('mailto:a@example.org'), false);
  assert.equal(isPictureLink(null), false);
  assert.equal(isPictureLink('not a url'), false);
});

test('icons and emoji are too small to open', () => {
  assert.equal(tooSmall({ width: 16, height: 16 }), true);
  assert.equal(tooSmall({ width: 800, height: 40 }), true);
  assert.equal(tooSmall({ width: 800, height: 600 }), false);
  assert.equal(tooSmall({ width: null, height: null }), false);
  assert.equal(tooSmall({ width: 0, height: 0 }), false);
});
