// Which forum a feed is, its name, where its feeds are, its boards and its search (8.3.1, 8.5, 8.6).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forumOf, forumName, forumFeedGuesses, discourseBoards, isReddit, looksLikeThread, searchAddress, searchResults, givesOf } from './forum-platform.js';

test('a forum by its feed\'s address, by what made it, or by its items being threads', () => {
  const none = { items: [] };
  assert.equal(forumOf('https://news.ycombinator.com/rss', none), 'Hacker News');
  assert.equal(forumOf('https://hnrss.org/newest?q=sqlite', none), 'Hacker News');
  assert.equal(forumOf('https://lemmy.world/feeds/c/selfhosted.xml?sort=New', none), 'Lemmy');
  assert.equal(forumOf('https://forum.example/c/backups/5.rss', none), 'Discourse');
  assert.equal(forumOf('https://serverfault.com/feeds', none), 'Stack Exchange');
  assert.equal(forumOf('https://board.example/feed', { generator: 'Discourse forum', items: [] }), 'Discourse');
  assert.equal(forumOf('https://board.example/app.php/feed', none), 'phpBB');
  assert.equal(forumOf('https://board.example/forums/-/index.rss', none), 'XenForo');
  const threads = { items: ['/viewtopic.php?t=1', '/viewtopic.php?t=2', '/viewtopic.php?t=3'].map((p) => ({ url: `https://old.example${p}` })) };
  assert.equal(forumOf('https://old.example/rss', threads), 'Forum');
  assert.equal(forumOf('https://blog.example/feed', { items: [{ url: 'https://blog.example/a' }, { url: 'https://blog.example/b' }, { url: 'https://blog.example/c' }] }), null);
  assert.ok(looksLikeThread('https://forum.example/t/a-topic/12'));
  assert.ok(!looksLikeThread('https://blog.example/2026/11/a-post'));
});

test('Reddit is refused; a forum\'s name leaves out what its feed calls the list', () => {
  assert.ok(isReddit('https://www.reddit.com/r/selfhosted/'));
  assert.ok(isReddit('https://old.reddit.com/r/homelab/.rss'));
  assert.ok(!isReddit('https://notreddit.example/'));
  assert.equal(forumName('Self-Hosted Forum - Latest topics'), 'Self-Hosted Forum');
  assert.equal(forumName('Woodworkers | Recent threads'), 'Woodworkers');
  assert.equal(forumName('Latest topics'), 'Latest topics', 'a name that is only that stays');
  assert.equal(forumName('Hacker News: Front Page'), 'Hacker News: Front Page');
});

test('where forum software keeps its feed, from any address on the site', () => {
  assert.deepEqual(forumFeedGuesses('https://news.ycombinator.com/news'), ['https://news.ycombinator.com/rss']);
  assert.deepEqual(forumFeedGuesses('https://lemmy.world/c/selfhosted'), ['https://lemmy.world/feeds/c/selfhosted.xml?sort=New', 'https://lemmy.world/c/selfhosted.rss']);
  assert.ok(forumFeedGuesses('https://forum.example/some/page').includes('https://forum.example/latest.rss'));
  assert.ok(forumFeedGuesses('https://board.example/').includes('https://board.example/app.php/feed'));
});

test('a Discourse forum\'s boards, each with its feed; what each platform gives', () => {
  assert.deepEqual(discourseBoards({ category_list: { categories: [{ id: 5, name: 'Backups', slug: 'backups', topic_count: 31 }, { id: 8, name: 'Staff', slug: 'staff', read_restricted: true }] } }, 'https://forum.example'),
    [{ name: 'Backups', url: 'https://forum.example/c/backups/5.rss', threads: 31 }]);
  assert.deepEqual(givesOf('Discourse'), { whole: true, solved: true, nested: false, search: true });
  assert.deepEqual(givesOf('phpBB'), { whole: false, solved: false, nested: false, search: false });
});

test('Search this forum: the forum\'s own search, and the threads it found', () => {
  assert.equal(searchAddress('Discourse', 'https://forum.example/latest.rss', 'ups battery'), 'https://forum.example/search.json?q=ups%20battery');
  assert.equal(searchAddress('Lemmy', 'https://lemmy.world/feeds/c/selfhosted.xml', 'nas'), 'https://lemmy.world/api/v3/search?type_=Posts&sort=TopAll&limit=20&q=nas&community_name=selfhosted');
  assert.match(String(searchAddress('Stack Exchange', 'https://unix.stackexchange.com/feeds', 'cron')), /site=unix&q=cron$/);
  assert.match(String(searchAddress('Stack Exchange', 'https://serverfault.com/feeds', 'cron')), /site=serverfault&q=cron$/);
  assert.equal(searchAddress('phpBB', 'https://board.example/app.php/feed', 'x'), null);
  assert.equal(searchAddress('Discourse', 'https://forum.example/latest.rss', '  '), null);
  assert.deepEqual(searchResults('Discourse', { topics: [{ id: 2, title: 'Is a UPS worth it?', slug: 'ups', posts_count: 13, created_at: '2026-11-15T10:00:00Z' }] }, 'https://forum.example/latest.rss'),
    [{ title: 'Is a UPS worth it?', url: 'https://forum.example/t/ups/2', author: null, replies: 12, at: Date.parse('2026-11-15T10:00:00Z') }]);
  assert.deepEqual(searchResults('Hacker News', { hits: [{ objectID: '101', title: 'Tiny server', author: 'ada', num_comments: 3, created_at_i: 100 }] }, 'https://news.ycombinator.com/rss'),
    [{ title: 'Tiny server', url: 'https://news.ycombinator.com/item?id=101', author: 'ada', replies: 3, at: 100_000 }]);
  assert.equal(searchResults('Stack Exchange', { items: [{ link: 'https://serverfault.com/q/1', title: 'Why isn&#39;t cron running?' }] }, 'https://serverfault.com/feeds')[0].title, 'Why isn\'t cron running?');
});
