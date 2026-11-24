// Better titles and thumbnails (11.13): DeArrow's choice, or the original.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brandingFor, cleanTitle, thumbAddress } from './dearrow.js';

const answer = {
  vidA: { titles: [{ title: 'How a >NASA mirror is polished', original: false, votes: 3, locked: false }], thumbnails: [{ timestamp: 42.5, original: false, votes: 1 }] },
  vidB: { titles: [{ title: 'YOU WON’T BELIEVE THIS', original: true, votes: 9 }], thumbnails: [{ original: true, votes: 2 }] },
  vidC: { titles: [{ title: 'Downvoted', original: false, votes: -1, locked: false }], thumbnails: [] },
  vidD: { titles: [{ title: 'Locked by a moderator', original: false, votes: -2, locked: true }] },
};

test('a title and a moment the community chose; the original where it stands', () => {
  assert.deepEqual(brandingFor('vidA', answer), { title: 'How a NASA mirror is polished', thumbAt: 42.5 });
  assert.deepEqual(brandingFor('vidB', answer), { title: null, thumbAt: null });
  assert.deepEqual(brandingFor('vidC', answer), { title: null, thumbAt: null });
  assert.deepEqual(brandingFor('vidD', answer), { title: 'Locked by a moderator', thumbAt: null });
  assert.deepEqual(brandingFor('missing', answer), { title: null, thumbAt: null });
  assert.deepEqual(brandingFor('vidA', null), { title: null, thumbAt: null });
});

test('the marks DeArrow keeps case with are not shown; the thumbnail goes through the relay', () => {
  assert.equal(cleanTitle('>iPhone   vs >Pixel'), 'iPhone vs Pixel');
  assert.equal(thumbAddress('vidA', 42.5), `/api/fetch?url=${encodeURIComponent('https://dearrow-thumb.ajay.app/api/v1/getThumbnail?videoID=vidA&time=42.5')}`);
});
