import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matches, actionValues, wordListRule, holds, subjectOf } from './rules.js';

const item = { name: 'Café Notes: a long read', content: '<p>Hello <b>world</b> of feeds</p>', author: 'Ada', url: 'https://x.example/a?b=1', feedName: 'Field Notes', type: 'Article', words: 1200, startTime: Date.UTC(2026, 11, 1) };

test('every operator, ignoring case and accents', () => {
  const s = subjectOf(item);
  assert.equal(holds({ field: 'title', op: 'contains', value: 'cafe' }, s), true);
  assert.equal(holds({ field: 'title', op: 'notContains', value: 'cafe' }, s), false);
  assert.equal(holds({ field: 'content', op: 'is', value: 'hello world of feeds' }, s), true);
  assert.equal(holds({ field: 'author', op: 'isNot', value: 'Bob' }, s), true);
  assert.equal(holds({ field: 'link', op: 'startsWith', value: 'https://x.example' }, s), true);
  assert.equal(holds({ field: 'feed', op: 'endsWith', value: 'notes' }, s), true);
  assert.equal(holds({ field: 'title', op: 'matches', value: '^caf. notes' }, s), true);
  assert.equal(holds({ field: 'title', op: 'matches', value: '(' }, s), false);
  assert.equal(holds({ field: 'length', op: 'gt', value: '1000' }, s), true);
  assert.equal(holds({ field: 'length', op: 'lt', value: '1000' }, s), false);
  assert.equal(holds({ field: 'eventDate', op: 'gt', value: '2026-11-15' }, s), true);
  assert.equal(holds({ field: 'type', op: 'is', value: 'article' }, s), true);
  assert.equal(holds({ field: 'title', op: 'contains', value: '' }, s), false);
});

test('all or any, and the actions', () => {
  const rule = { key: 'r', name: 'r', enabled: 1, matchAll: 1, conditions: [{ field: 'title', op: 'contains', value: 'notes' }, { field: 'author', op: 'is', value: 'bob' }], actions: { category: 'c1', favorite: true } };
  assert.equal(matches(rule, item), false);
  assert.equal(matches({ ...rule, matchAll: 0 }, item), true);
  assert.deepEqual(actionValues(rule.actions, {}, 5), { CategoryID: 'c1', FiledBy: 'Rule', FavoritedAt: 5 });
  assert.deepEqual(actionValues(rule.actions, { filedBy: 'You' }, 5), { FavoritedAt: 5 }); // never re-files what you filed
  assert.deepEqual(actionValues({ mark: 'Muted', read: true }, {}, 5), { ReadAt: 5, Mark: 'Muted' });
});

test('a mute list matches any word in the title or text', () => {
  const r = { key: 'm', name: 'm', enabled: 1, ...wordListRule('Muted', ['spoiler', 'feeds']) };
  assert.equal(matches(r, item), true);
  assert.equal(matches(r, { ...item, name: 'x', content: 'y' }), false);
});
