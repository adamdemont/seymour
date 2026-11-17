import test from 'node:test';
import assert from 'node:assert/strict';
import { picturesIn } from './pictures.js';

test('a favorite\'s pictures: its own, a post\'s and its card\'s, those in its text; web addresses only, each once, a dozen at most', () => {
  assert.deepEqual(picturesIn({
    imageUrl: 'https://cdn.example/lead.jpg',
    media: JSON.stringify([{ url: 'https://files.example/a.png', alt: 'A' }, { kind: 'card', url: 'https://x', image: 'https://cdn.example/card.jpg' }, { kind: 'poll', options: [] }]),
    html: '<p>Hi</p><img alt="x" src="https://cdn.example/lead.jpg"><img src="http://plain.example/b.png"><img src=\'https://cdn.example/c.jpg?w=1&amp;h=2\'><img data-src="https://no.example">',
  }), ['https://cdn.example/lead.jpg', 'https://files.example/a.png', 'https://cdn.example/card.jpg', 'https://cdn.example/c.jpg?w=1&h=2']);
  const many = Array.from({ length: 20 }, (_, i) => `<img src="https://p.example/${i}.jpg">`).join('');
  assert.equal(picturesIn({ html: many }).length, 12);
  assert.deepEqual(picturesIn({ media: 'not json', html: null }), []);
});
