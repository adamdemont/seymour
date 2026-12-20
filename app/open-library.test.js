// Open Library's answer, read as plain values: only its own work ids make keys and links.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { booksFrom } from './open-library.js';

test('books from an Open Library search: work ids checked, values cut to size, odd ones left out', () => {
  const hits = booksFrom({ docs: [
    { key: '/works/OL20922427W', title: '  Klara   and the Sun ', author_name: ['Kazuo Ishiguro'], first_publish_year: 2021, number_of_pages_median: 303 },
    { key: '/works/OL20922427W', title: 'Klara and the Sun (again)' },
    { key: 'https://evil.example/works/OL1W', title: 'Not a work id' },
    { key: '/works/OL2W', title: 'x'.repeat(400), author_name: ['A', 'B', 'C', 'D', 7], first_publish_year: 99999, number_of_pages_median: -3 },
    { key: '/works/OL3W', title: '' },
  ] });
  assert.equal(hits.length, 2);
  assert.deepEqual(hits[0], { id: 'ol-OL20922427W', name: 'Klara and the Sun', detail: 'Kazuo Ishiguro · 2021',
    values: { Title: 'Klara and the Sun', Author: 'Kazuo Ishiguro', Year: 2021, Pages: 303, Link: 'https://openlibrary.org/works/OL20922427W' } });
  assert.equal(hits[1].name.length, 300);
  assert.equal(hits[1].values.Author, 'A, B, C');
  assert.equal(hits[1].values.Year, null);
  assert.equal(hits[1].values.Pages, null);
  assert.deepEqual(booksFrom(null), []);
  assert.deepEqual(booksFrom({ docs: 'nope' }), []);
});
