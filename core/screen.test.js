import test from 'node:test';
import assert from 'node:assert/strict';
import { linkIn } from './screen.js';

test('an IMDb or TMDB link, or a bare IMDb id, is recognized; anything else is words', () => {
  assert.deepEqual(linkIn('https://www.imdb.com/title/tt1234567/'), { imdb: 'tt1234567' });
  assert.deepEqual(linkIn('https://m.imdb.com/es/title/tt7654321/?ref_=x'), { imdb: 'tt7654321' });
  assert.deepEqual(linkIn('tt0111161'), { imdb: 'tt0111161' });
  assert.deepEqual(linkIn('https://www.themoviedb.org/tv/1399-game-of-x'), { type: 'tv', id: 1399 });
  assert.deepEqual(linkIn('https://www.themoviedb.org/movie/603'), { type: 'movie', id: 603 });
  assert.equal(linkIn('the matrix'), null);
});
