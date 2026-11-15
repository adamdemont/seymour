// Which forum a feed is, its name, where its feeds are, its boards and its search (8.3.1, 8.5, 8.6).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forumOf, forumName, forumFeedGuesses, discourseBoards, isReddit, looksLikeThread, searchAddress, searchResults, givesOf, communitiesNamed, khorosBoard, threadOfPost, threadTitle, postsByThread, historyAddress, historyItems } from './forum-platform.js';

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
  assert.equal(forumName('Recent Questions - Server Fault'), 'Server Fault', 'Stack Exchange’s way');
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

test('a feed of posts from many threads, grouped back into its threads', () => {
  assert.equal(threadOfPost('https://forum.example/t/is-a-ups-worth-it/2/14'), 'https://forum.example/t/is-a-ups-worth-it/2');
  assert.equal(threadOfPost('https://board.example/viewtopic.php?f=3&t=77&p=901#p901'), 'https://board.example/viewtopic.php?t=77');
  assert.equal(threadOfPost('https://xf.example/threads/sharpening-stones.123/post-456'), 'https://xf.example/threads/sharpening-stones.123/');
  assert.equal(threadOfPost('https://smf.example/index.php?topic=55.msg300#msg300'), 'https://smf.example/index.php?topic=55.0');
  assert.equal(threadOfPost('https://blog.example/post#comments'), 'https://blog.example/post');
  assert.equal(threadTitle('Re: Finish for a kitchen table?'), 'Finish for a kitchen table?');
  const item = (/** @type {string} */ name, /** @type {string} */ url, /** @type {number} */ at) => ({ name, url, publishedAt: at });
  const g = postsByThread('https://board.example/app.php/feed', { items: [
    item('Re: Finish for a kitchen table?', 'https://board.example/viewtopic.php?t=1&p=3#p3', 300),
    item('Shop lighting', 'https://board.example/viewtopic.php?t=2&p=4#p4', 250),
    item('Finish for a kitchen table?', 'https://board.example/viewtopic.php?t=1&p=1#p1', 100),
    item('Re: Finish for a kitchen table?', 'https://board.example/viewtopic.php?t=1&p=2#p2', 200),
  ] });
  assert.deepEqual(g?.map((x) => [x.url, x.title, x.posts.map((p) => p.publishedAt)]), [
    ['https://board.example/viewtopic.php?t=1', 'Finish for a kitchen table?', [100, 200, 300]],
    ['https://board.example/viewtopic.php?t=2', 'Shop lighting', [250]],
  ]);
  assert.equal(postsByThread('https://forum.example/latest.rss', { items: [item('A', 'https://forum.example/t/a/1', 1), item('B', 'https://forum.example/t/b/2', 2)] }), null, 'a feed of threads stays as it is');
});

test('a forum\'s history a page at a time, named as its feed names its threads', () => {
  assert.equal(historyAddress('Discourse', 'https://forum.example/latest.rss', 1), 'https://forum.example/latest.json?page=1');
  assert.equal(historyAddress('Discourse', 'https://forum.example/c/backups/5.rss', 2), 'https://forum.example/c/backups/5.json?page=2');
  assert.equal(historyAddress('Lemmy', 'https://lemmy.world/feeds/c/selfhosted.xml?sort=New', 1), 'https://lemmy.world/api/v3/post/list?community_name=selfhosted&sort=New&type_=All&limit=50&page=2');
  assert.equal(historyAddress('phpBB', 'https://board.example/app.php/feed', 1), null);
  const d = historyItems('Discourse', { users: [{ id: 7, username: 'mara' }], topic_list: { more_topics_url: '/latest?page=2', topics: [
    { id: 4, title: 'Old thread', slug: 'old-thread', posts_count: 6, created_at: '2026-01-01T00:00:00Z', last_posted_at: '2026-02-01T00:00:00Z', posters: [{ user_id: 7, description: 'Original Poster' }] },
    { id: 5, title: 'A message', archetype: 'private_message' }] } }, 'https://forum.example/latest.rss');
  assert.deepEqual(d.items.map((i) => [i.externalId, i.url, i.name, i.author, i.extra['slash:comments']]), [['forum.example-topic-4', 'https://forum.example/t/old-thread/4', 'Old thread', 'mara', '5']]);
  assert.equal(d.more, true);
  const l = historyItems('Lemmy', { posts: [{ post: { id: 9, name: 'Older', published: '2026-01-01T00:00:00Z' }, creator: { name: 'kit' }, counts: { comments: 4 } }] }, 'https://lemmy.world/feeds/c/selfhosted.xml');
  assert.deepEqual(l.items.map((i) => [i.externalId, i.extra['slash:comments']]), [['https://lemmy.world/post/9', '4']]);
  assert.equal(l.more, false);
});

test('companies\' own communities by name, and a Khoros community\'s boards from its addresses', () => {
  assert.deepEqual(communitiesNamed('Microsoft').map((c) => c.name), ['Microsoft Tech Community']);
  assert.deepEqual(communitiesNamed('excel').map((c) => c.name), ['Microsoft Tech Community']);
  assert.deepEqual(communitiesNamed('micro').map((c) => c.name), ['Microsoft Tech Community']);
  assert.deepEqual(communitiesNamed('server').map((c) => c.name), ['ServeTheHome Forums']);
  assert.deepEqual(communitiesNamed('Home Assistant').map((c) => c.name), ['Home Assistant Community']);
  assert.equal(communitiesNamed('linux').length, 5, 'five at most');
  assert.equal(communitiesNamed('arch linux')[0].name, 'Arch Linux Forums', 'its own name first');
  assert.equal(communitiesNamed('apple')[0].feed, 'https://forums.macrumors.com/forums/-/index.rss', 'checked: followed at once');
  assert.equal(communitiesNamed('jellyfin')[0].feed, undefined, 'looked on when chosen');
  assert.equal(communitiesNamed('plex')[0].feed, 'https://forums.plex.tv/latest.rss', 'Discourse: its feed at once');
  assert.equal(forumOf('https://techcommunity.microsoft.com/t5/s/gxcuf89792/rss/Community', { items: [] }), 'Khoros');
  assert.equal(forumName('rss.livelink.threads-in-node'), '', 'a template name is no name');
  assert.equal(khorosBoard('https://techcommunity.microsoft.com/t5/windows-11/quot-something-went-wrong-quot/m-p/4567443#M52361'), 'Windows 11');
  assert.equal(khorosBoard('https://techcommunity.microsoft.com/t5/azure-database-support-blog/lessons-learned-562/ba-p/4567476'), 'Azure Database Support Blog');
  assert.equal(khorosBoard('https://forum.example/t/a/1'), null);
});
