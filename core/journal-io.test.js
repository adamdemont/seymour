import test from 'node:test';
import assert from 'node:assert/strict';
import { journalMarkdown } from './journal-io.js';

test('the journal as Markdown: oldest day first, a draft and tags marked, the text as written, links', () => {
  const md = journalMarkdown([
    { title: 'Story time', date: '2026-11-14', status: 'Draft', body: '> Free, all ages\n\nThe kids loved it.', tags: ['family'], links: [{ name: 'Story time [Library]', url: 'https://seymourfeeds.com/events/item/k1' }] },
    { title: null, date: '2025-11-14', status: 'Final', body: 'Cold, worth it.' },
  ]);
  assert.equal(md, [
    '# Journal', '',
    '## 2025-11-14', '', 'Cold, worth it.', '',
    '## 2026-11-14 · Story time', '', '*Draft · #family*', '', '> Free, all ages', '', 'The kids loved it.', '',
    'Linked to:', '- [Story time Library](https://seymourfeeds.com/events/item/k1)', '',
  ].join('\n'));
});
