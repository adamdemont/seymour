// Category suggestions (0.21): learned from where you filed the others, a clear winner only.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordsOf, suggestCategory } from './category-suggest.js';

const cats = [{ key: 'astro', name: 'Astronomy' }, { key: 'cook', name: 'Cooking' }, { key: 'local', name: 'Local' }];
const filed = [
  { categoryKey: 'astro', name: 'Deep Sky Notes', address: 'https://deepsky.example/feed', titles: 'Seeing the Ring Nebula\nChoosing an eyepiece\nTelescope collimation' },
  { categoryKey: 'astro', name: 'Sky at Night', address: 'https://skyatnight.example/rss', titles: 'Jupiter at opposition\nA beginner telescope' },
  { categoryKey: 'cook', name: 'Serious Eats', address: 'https://seriouseats.example/feed', titles: 'Perfect sourdough\nThe best roast chicken\nBraised beans' },
  { categoryKey: 'local', name: 'Tampa Bay Times', address: 'https://tampabay.example/feed', titles: 'City council votes\nTraffic on the bridge' },
];

test('words: lowercased, no accents, no common or short words', () => {
  assert.deepEqual(wordsOf('The Café at Night: 42 new Telescopes!'), ['cafe', 'night', 'telescopes']);
});

test('a new source is offered the category whose sources share its words', () => {
  const got = suggestCategory({ name: 'Telescope Tuesday', address: 'https://scopes.example/feed', titles: 'Nebula filters tested\nA telescope for kids' }, filed, cats);
  assert.equal(got?.key, 'astro');
  assert.equal(got?.name, 'Astronomy');
  assert.equal(suggestCategory({ name: 'Bread Club', titles: 'Sourdough starter tips\nRoast vegetables' }, filed, cats)?.key, 'cook');
});

test('a category\'s own name counts, so a first source can be offered one', () => {
  assert.equal(suggestCategory({ name: 'Cooking with Ana', titles: 'Weeknight dinners' }, [], cats)?.key, 'cook');
});

test('nothing offered when nothing is clear, or nothing is filed', () => {
  assert.equal(suggestCategory({ name: 'Random Thoughts', titles: 'On things\nMore things' }, filed, cats), null);
  assert.equal(suggestCategory({ name: 'Nebula Sourdough' }, filed, cats), null, 'two equally likely');
  // Mostly about one of them: that one.
  assert.equal(suggestCategory({ name: 'Telescope bread', titles: 'Sourdough under the stars, telescope included' }, filed, cats)?.key, 'astro');
  assert.equal(suggestCategory({ name: 'Telescopes' }, filed, []), null, 'no categories');
  // A category in the Trash (left out of the list) isn't offered.
  assert.equal(suggestCategory({ name: 'Telescope Tuesday', titles: 'Nebula filters' }, filed, cats.filter((c) => c.key !== 'astro')), null);
});

test('with commons\' topic words (December 15), a new library is offered a category from its standard topic', async () => {
  const { default: topics } = await import('./topic-words.json', { with: { type: 'json' } });
  const mine = [{ key: 'ent', name: 'Entertainment' }, { key: 'movies', name: 'Entertainment › Movies', plain: 'Movies' }, { key: 'tech', name: 'Technology' }, { key: 'fin', name: 'Finances' }];
  const cartoon = { name: 'Toon Tuesday', titles: 'The best cartoon of the year\nHow animation studios work' };
  assert.equal(suggestCategory(cartoon, [], mine), null, 'names alone know nothing of cartoons');
  assert.equal(suggestCategory(cartoon, [], mine, topics.words)?.key, 'movies');
  assert.equal(suggestCategory({ name: 'Byte Size', titles: 'Robotics kits for kids\nNetworking basics\nWhich software to pick' }, [], mine, topics.words)?.key, 'tech');
  assert.equal(suggestCategory({ name: 'Random Thoughts', titles: 'On things' }, [], mine, topics.words), null, 'still nothing when nothing is clear');
});
