// The Releases module with the core (docs/modules/5.1-software.md): detection by address
// and by version titles (5.1), the platform each address names (5.1.3), versions and
// pre-releases (5.1.1), what it reads from a release feed's items, the Markdown release
// notes Forgejo gives, and each site's whole history, with which new releases GitHub and
// Forgejo say are pre-releases. Every site is faked.

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { setCatalog } from '../../core/catalog.js';
import { registerModule, resetModules, detectType, moduleWords, itemType, moduleSettings, moduleSections, platformOf, refineItems, feedTypes } from '../../core/modules.js';
import { parseFeed } from '../../core/feed-parse.js';
import en from '../../app/catalog/en.js';
import blogs from '../1.1-blogs/module.js';
import software from './module.js';
import settings from './settings.js';
import { versionOf, versionOfTag, tagInUrl, isPrerelease, looksLikeRelease } from './versions.js';
import { releaseFeedOf, releaseId } from './addresses.js';
import { markdownToHtml } from '../../core/markdown.js';

// The platform parts reach the library client through the core's fetcher, which the app's
// build gives the worker's address (`?worker&url`) and the schema (`?raw`); in Node they
// load here as they are.
register(`data:text/javascript,${encodeURIComponent(`
  import { readFileSync } from 'node:fs';
  export async function resolve(specifier, context, next) {
    const q = specifier.indexOf('?');
    if (q > 0 && /\\?(worker&url|raw)$/.test(specifier)) {
      const r = await next(specifier.slice(0, q), context);
      return { url: r.url + specifier.slice(q), format: 'module', shortCircuit: true };
    }
    return next(specifier, context);
  }
  export async function load(url, context, next) {
    if (url.endsWith('?worker&url')) return { format: 'module', source: 'export default ' + JSON.stringify(url.replace(/\\?.*$/, '')) + ';', shortCircuit: true };
    if (url.endsWith('?raw')) return { format: 'module', source: 'export default ' + JSON.stringify(readFileSync(new URL(url.replace(/\\?raw$/, '')), 'utf8')) + ';', shortCircuit: true };
    return next(url, context);
  }`)}`);
const { values } = await import('../../core/settings.js');
const { formatsFor } = await import('../../core/formats.js');
const { GitHub, GitLab, Forgejo, PyPI, forgetSaid } = await import('./platform.js');
const { default: refine } = await import('./refine.js');

resetModules();
registerModule(blogs);
registerModule(software);
setCatalog('en-US', { ...en, ...moduleWords() });

const atom = (entries) => `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><id>tag:github.com,2008:https://github.com/cli/cli/releases</id><title>Release notes from cli</title>${entries.join('')}</feed>`;
const ghEntry = (tag, title = tag) => `<entry><id>tag:github.com,2008:Repository/212613049/${tag}</id><updated>2026-10-30T15:00:07Z</updated><link rel="alternate" type="text/html" href="https://github.com/cli/cli/releases/tag/${tag}"/><title>${title}</title><content type="html">&lt;p&gt;Notes for ${tag}&lt;/p&gt;</content><author><name>octocat</name></author></entry>`;
const rss = (titles) => parseFeed(`<?xml version="1.0"?><rss version="2.0"><channel><title>Things</title><link>https://x.example/</link>${titles.map((t, i) => `<item><title>${t}</title><guid>g${i}</guid><link>https://x.example/${i}</link></item>`).join('')}</channel></rss>`);

/** Every site asked, and its answers by path. */
let asked = /** @type {string[]} */ ([]);
let answers = /** @type {Record<string, (u: URL, init: any) => Response>} */ ({});
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
beforeEach(() => {
  asked = [];
  answers = {};
  forgetSaid();
  values.value = {};
  globalThis.fetch = async (raw, init) => {
    const u = new URL(String(raw), 'https://seymourfeeds.com');
    asked.push(u.href);
    if (u.pathname === '/api/config') return json({});
    const fn = answers[`${u.host}${u.pathname}`];
    return fn ? fn(u, init) : json({ message: 'Not Found' }, 404);
  };
});

test('5.1: a project\'s release feed is Software by its address, or by most of its titles being versions; its items are Releases', () => {
  const feed = parseFeed(atom([ghEntry('v2.62.0'), ghEntry('v2.61.0')]));
  assert.deepEqual(detectType({ url: 'https://github.com/cli/cli/releases.atom', feed }), { type: 'Software', itemType: 'Release', reason: 'A project’s releases on GitHub' });
  assert.equal(detectType({ url: 'https://github.com/cli/cli/tags.atom', feed }).reason, 'A project’s tags on GitHub');
  assert.equal(detectType({ url: 'https://gitlab.com/gitlab-org/gitlab-runner/-/releases.atom', feed }).reason, 'A project’s releases on GitLab');
  assert.equal(detectType({ url: 'https://gitlab.example/a/b/-/tags?format=atom', feed }).reason, 'A project’s tags on GitLab');
  assert.equal(detectType({ url: 'https://codeberg.org/forgejo/forgejo/releases.rss', feed }).reason, 'A project’s releases on Forgejo or Gitea');
  assert.equal(detectType({ url: 'https://pypi.org/rss/project/requests/releases.xml', feed }).reason, 'A project’s releases on PyPI');
  // By its titles: seven in ten or more read as versions.
  assert.equal(detectType({ url: 'https://x.example/feed', feed: rss(['v1.4.0', 'Seymour 1.3.2', '1.3.1: a fix for sync', 'Release 1.3', 'Notes']) }).reason, 'Version numbers as the titles of 4 of 5 items');
  assert.equal(detectType({ url: 'https://x.example/feed', feed: rss(['Python 3.12 is out', 'What we learned from 2.0', 'Tea', 'v1.0']) }).type, 'Blogs');
  assert.equal(detectType({ url: 'https://x.example/feed', feed: rss(['v1.0', 'v1.1']) }).type, 'Blogs', 'too few to tell');
  assert.deepEqual(feedTypes().map((f) => f.type), ['Software', 'Blogs']);
  assert.equal(itemType('Release')?.later, 'items.readLater');
  assert.equal(itemType('Release')?.downloadSetting, 'software_download_format');
});

test('5.1.3: the platform a release feed names; a tag feed is read but its history isn\'t fetched', () => {
  assert.deepEqual(platformOf('https://github.com/cli/cli/releases.atom'), { platform: 'GitHub', platformId: 'cli/cli' });
  assert.deepEqual(platformOf('https://gitlab.com/gitlab-org/cli/-/releases.atom'), { platform: 'GitLab', platformId: 'gitlab.com/gitlab-org/cli' });
  assert.deepEqual(platformOf('https://git.example:8443/group/sub/project/-/releases.atom'), { platform: 'GitLab', platformId: 'git.example:8443/group/sub/project' });
  assert.deepEqual(platformOf('https://codeberg.org/forgejo/forgejo/releases.atom'), { platform: 'Forgejo', platformId: 'codeberg.org/forgejo/forgejo' });
  assert.deepEqual(platformOf('https://pypi.org/rss/project/requests/releases.xml'), { platform: 'PyPI', platformId: 'requests' });
  assert.equal(platformOf('https://github.com/cli/cli/tags.atom'), null);
  assert.equal(platformOf('https://github.com/cli/cli/commits.atom'), null);
  assert.equal(platformOf('https://blog.example/feed.xml'), null);
  assert.equal(releaseFeedOf('https://gitlab.com/a/b/-/tags'), null, 'GitLab\'s tags as a page, not its feed');
  assert.equal(releaseId('https://GitHub.com/Cli/CLI/releases/tag/v2.0.0/'), 'release:github.com/cli/cli/releases/tag/v2.0.0');
});

test('5.1.1: a release\'s version, from its page\'s address or its title; pre-releases by their wording', () => {
  for (const [tag, v] of [['v1.2.3', '1.2.3'], ['1.2.3', '1.2.3'], ['pkg-v1.2.3', '1.2.3'], ['@scope/pkg@1.2.3', '1.2.3'], ['release-2026.11.06', '2026.11.06'], ['nightly', 'nightly'], ['V2', '2']]) assert.equal(versionOfTag(tag), v, tag);
  assert.equal(tagInUrl('https://github.com/cli/cli/releases/tag/v2.62.0'), 'v2.62.0');
  assert.equal(tagInUrl('https://gitlab.com/a/b/-/releases/v1.0%2Bbuild'), 'v1.0+build');
  assert.equal(tagInUrl('https://gitlab.com/a/b/-/tags/v1.0'), 'v1.0');
  assert.equal(tagInUrl('https://pypi.org/project/requests/2.32.3/'), '2.32.3');
  assert.equal(tagInUrl('https://blog.example/2026/release-notes'), null);
  assert.equal(versionOf({ url: 'https://x.example/post', name: 'Seymour 1.4.0 is here' }), '1.4.0');
  assert.equal(versionOf({ url: null, name: 'Notes' }), null);
  for (const v of ['2.0.0-beta.1', '1.0.0-rc.2', '3.13.0rc2', '3.13.0a1', '2.0b3', '1.0.0-0.3.7', '4.0-preview2', '2026.11.06-nightly', '1.2.3-canary.4', '5.0.0.dev1']) assert.equal(isPrerelease(v), true, v);
  for (const v of ['1.2.3', '1.2.3-1', '2026.11.06', 'v10', '1.0.0+build.5', '3.12.0']) assert.equal(isPrerelease(v), false, v);
  assert.equal(isPrerelease('2.0.0', 'v2.0.0 (pre-release)'), true, 'said in its title');
  assert.equal(looksLikeRelease('v1.2.3'), true);
  assert.equal(looksLikeRelease('Seymour 1.2.3'), true);
  assert.equal(looksLikeRelease('1.2.3: a fix'), true);
  assert.equal(looksLikeRelease('Python 3.12 is out'), false);
});

test('5.1.1: a release feed\'s items get their version, whether they\'re pre-releases, and their page as their id; pre-releases are left out unless wanted', async () => {
  const feed = parseFeed(atom([ghEntry('v2.62.0'), ghEntry('v2.63.0-rc.1')]));
  const blog = parseFeed(atom([ghEntry('v2.62.0')]));
  await refineItems(blog.items, blog, { itemType: 'Article', platform: null });
  assert.equal(blog.items[0].version, undefined, 'a blog\'s items are left alone');
  assert.match(blog.items[0].externalId, /^tag:github/);
  await refineItems(feed.items, feed, { itemType: 'Release', platform: null });
  assert.deepEqual(feed.items.map((it) => [it.version, it.prerelease, it.externalId, !!it.leaveOut]), [
    ['2.62.0', false, 'release:github.com/cli/cli/releases/tag/v2.62.0', false],
    ['2.63.0-rc.1', true, 'release:github.com/cli/cli/releases/tag/v2.63.0-rc.1', true],
  ]);
  // GitHub says for itself which ones are pre-releases (fill, below), so its feed waits for it.
  assert.equal(refine(parseFeed(atom([ghEntry('v3.0.0-rc.1')])).items[0], feed, { itemType: 'Release', platform: 'GitHub' })?.leaveOut, undefined);
  values.value = { software_prereleases: true };
  assert.equal(refine(parseFeed(atom([ghEntry('v3.0.0-rc.1')])).items[0], feed, { itemType: 'Release', platform: null })?.leaveOut, undefined, 'wanted');
});

test('5.1: the Software settings and their defaults, and the format a release downloads as first', () => {
  const byKey = Object.fromEntries(moduleSettings().map((s) => [s.key, s]));
  assert.deepEqual(settings.map((s) => [s.key, s.fallback]), [
    ['software_prereleases', false], ['software_show_version', true], ['software_download_format', 'md'],
    ['software_github', true], ['software_gitlab', true], ['software_forgejo', true], ['software_pypi', true], ['software_npm', true], ['software_ecosystems', true],
  ]);
  assert.equal(byKey.software_download_format.section, 'software');
  assert.deepEqual(moduleSections(), ['software']);
  assert.deepEqual(formatsFor({}, undefined, 'md'), ['md', 'docx', 'pdf', 'html', 'txt']);
  assert.deepEqual(formatsFor({}, undefined, 'published'), ['docx', 'pdf', 'html', 'md', 'txt'], 'one it can\'t have is passed over');
});

test('Markdown release notes become HTML: headings, nested lists, code, quotes and safe links only', () => {
  const html = markdownToHtml([
    '## What\'s new', '', '- Faster **sync** and `--quiet`', '  - nested *detail*', '- See [the docs](https://docs.example/a?b=1&c=2)', '', '```js', 'if (a < b) run();', '```',
    '> Thanks to everyone', '', '1. First', '2. Second', '', 'Fixed #12 at https://git.example/x/y/pulls/12.', '[bad](javascript:alert(1)) and <script>x</script> ~~gone~~', '---',
  ].join('\n'), 'https://codeberg.org/o/r/releases/tag/v1');
  assert.equal(html, [
    '<h2>What&#39;s new</h2>'.replace('&#39;', '\''),
    '<ul><li>Faster <strong>sync</strong> and <code>--quiet</code><ul><li>nested <em>detail</em></li></ul></li><li>See <a href="https://docs.example/a?b=1&amp;c=2">the docs</a></li></ul>',
    '<pre><code>if (a &lt; b) run();</code></pre>',
    '<blockquote><p>Thanks to everyone</p></blockquote>',
    '<ol><li>First</li><li>Second</li></ol>',
    '<p>Fixed #12 at <a href="https://git.example/x/y/pulls/12">https://git.example/x/y/pulls/12</a>. bad and &lt;script&gt;x&lt;/script&gt; <del>gone</del></p>',
    '<hr>',
  ].join(''));
  assert.equal(markdownToHtml('see [notes](/o/r/wiki)', 'https://codeberg.org/o/r/releases/tag/v1'), '<p>see <a href="https://codeberg.org/o/r/wiki">notes</a></p>');
});

test('5.1.3: GitHub\'s whole history, a hundred a page, drafts and unwanted pre-releases left out, each the same item its feed gives', async () => {
  const release = (n, extra = {}) => ({ tag_name: `v1.${n}.0`, name: `v1.${n}.0`, html_url: `https://github.com/cli/cli/releases/tag/v1.${n}.0`, published_at: `2026-0${(n % 9) + 1}-01T00:00:00Z`, author: { login: 'octocat' }, body_html: `<p>Notes ${n}</p>`, prerelease: false, draft: false, ...extra });
  let accept = '';
  answers['api.github.com/repos/cli/cli/releases'] = (u, init) => {
    accept = init?.headers?.accept ?? '';
    const page = Number(u.searchParams.get('page'));
    return json(page === 1 ? [...Array.from({ length: 98 }, (_, i) => release(i)), release(98, { draft: true }), release(99, { tag_name: 'v2.0.0-rc.1', html_url: 'https://github.com/cli/cli/releases/tag/v2.0.0-rc.1', prerelease: true })] : [release(100)]);
  };
  const first = await GitHub.older?.('cli/cli', null);
  assert.equal(accept, 'application/vnd.github.html+json', 'notes as HTML');
  assert.equal(first?.next, '2');
  const kept = first?.items.filter((it) => !it.leaveOut) ?? [];
  assert.equal(kept.length, 98, 'the draft and the pre-release left out');
  assert.deepEqual([kept[0].name, kept[0].version, kept[0].author, kept[0].content, kept[0].publishedAt], ['v1.0.0', '1.0.0', 'octocat', '<p>Notes 0</p>', Date.parse('2026-01-01T00:00:00Z')]);
  // The feed's entry for the same release is the same item.
  const feed = parseFeed(atom([ghEntry('v1.0.0')]));
  await refineItems(feed.items, feed, { itemType: 'Release', platform: 'GitHub' });
  assert.equal(feed.items[0].externalId, kept[0].externalId);
  const last = await GitHub.older?.('cli/cli', '2');
  assert.deepEqual([last?.items.length, last?.next], [1, null]);
  assert.deepEqual(await GitHub.older?.('gone/away', null), { items: [], next: null, total: 0 }, 'a repository that isn\'t there');
});

test('5.1.1: GitHub and Forgejo say which new releases are pre-releases, asked once for a few hours; when they can\'t be asked, the version decides', async () => {
  let calls = 0;
  answers['api.github.com/repos/cli/cli/releases'] = () => { calls += 1; return json([{ tag_name: 'v2.63.0', prerelease: true }, { tag_name: 'v2.62.0-rc.1', prerelease: false }]); };
  const feed = parseFeed(atom([ghEntry('v2.63.0'), ghEntry('v2.62.0-rc.1')]));
  await refineItems(feed.items, feed, { itemType: 'Release', platform: 'GitHub' });
  await GitHub.fill?.(feed.items, 'cli/cli');
  assert.deepEqual(feed.items.map((it) => [it.prerelease, !!it.leaveOut]), [[true, true], [false, false]], 'as GitHub says, not as the versions read');
  const again = parseFeed(atom([ghEntry('v2.63.0')]));
  await GitHub.fill?.(again.items, 'cli/cli');
  assert.equal(calls, 1, 'not asked again for a release it already listed');
  // GitHub's hourly limit reached: the version's wording decides.
  answers['api.github.com/repos/o/p/releases'] = () => json({ message: 'API rate limit exceeded' }, 403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' });
  const limited = parseFeed(atom([ghEntry('v3.0.0-beta.1').replace(/cli\/cli/g, 'o/p')]));
  await refineItems(limited.items, limited, { itemType: 'Release', platform: 'GitHub' });
  await assert.rejects(() => GitHub.fill?.(limited.items, 'o/p') ?? Promise.resolve(), /GitHub’s 60 questions an hour are used up until/);
  assert.equal(limited.items[0].leaveOut, true);
  // Forgejo, the same way.
  answers['codeberg.org/api/v1/repos/forgejo/forgejo/releases'] = () => json([{ tag_name: 'v9.0.0', prerelease: true }]);
  const fj = parseFeed(`<?xml version="1.0"?><rss version="2.0"><channel><title>Forgejo</title><item><title>v9.0.0</title><link>https://codeberg.org/forgejo/forgejo/releases/tag/v9.0.0</link><guid>1</guid></item></channel></rss>`);
  await refineItems(fj.items, fj, { itemType: 'Release', platform: 'Forgejo' });
  await Forgejo.fill?.(fj.items, 'codeberg.org/forgejo/forgejo');
  assert.deepEqual([fj.items[0].prerelease, fj.items[0].leaveOut], [true, true]);
  // Switched off in Connections: not asked.
  values.value = { software_github: false };
  forgetSaid();
  calls = 0;
  await assert.rejects(() => GitHub.older?.('cli/cli', null) ?? Promise.resolve(), /GitHub is switched off in Connections/);
  assert.equal(calls, 0);
});

test('5.1.3: GitLab, Forgejo and PyPI histories', async () => {
  answers['gitlab.com/api/v4/projects/gitlab-org%2Fcli/releases'] = (u) => {
    assert.equal(u.searchParams.get('include_html_description'), 'true');
    return json([
      { tag_name: 'v1.50.0', name: 'v1.50.0', released_at: '2026-10-01T00:00:00Z', description_html: '<p>Fixes</p>', author: { username: 'gl' }, _links: { self: 'https://gitlab.com/gitlab-org/cli/-/releases/v1.50.0' } },
      { tag_name: 'v1.51.0', released_at: '2027-01-01T00:00:00Z', upcoming_release: true },
    ]);
  };
  const gl = await GitLab.older?.('gitlab.com/gitlab-org/cli', null);
  assert.deepEqual(gl?.items.map((it) => [it.name, it.version, it.content, it.author, it.externalId]), [['v1.50.0', '1.50.0', '<p>Fixes</p>', 'gl', 'release:gitlab.com/gitlab-org/cli/-/releases/v1.50.0']]);
  assert.equal(asked.some((a) => a.includes('gitlab-org%2Fcli')), true, 'the project\'s path as one part');
  answers['codeberg.org/api/v1/repos/forgejo/forgejo/releases'] = () => json([{ tag_name: 'v9.0.0', name: 'Forgejo v9.0.0', html_url: 'https://codeberg.org/forgejo/forgejo/releases/tag/v9.0.0', body: '## Breaking\n- one', published_at: '2026-10-16T00:00:00Z', prerelease: false, draft: false }]);
  const fj = await Forgejo.older?.('codeberg.org/forgejo/forgejo', null);
  assert.deepEqual(fj?.items.map((it) => [it.name, it.version, it.content]), [['Forgejo v9.0.0', '9.0.0', '<h2>Breaking</h2><ul><li>one</li></ul>']]);
  assert.equal(fj?.next, null);
  answers['pypi.org/pypi/requests/json'] = () => json({ info: { name: 'requests' }, releases: {
    '2.32.3': [{ upload_time_iso_8601: '2024-05-29T15:37:47Z' }, { upload_time_iso_8601: '2024-05-29T15:30:00Z' }],
    '2.32.1': [{ upload_time_iso_8601: '2024-05-20T00:00:00Z', yanked: true }],
    '3.0.0b1': [{ upload_time_iso_8601: '2026-10-01T00:00:00Z' }],
    '0.0.1': [],
  } });
  const py = await PyPI.older?.('requests', null);
  assert.deepEqual(py?.items.map((it) => [it.name, it.publishedAt, it.prerelease, !!it.leaveOut, it.externalId]), [
    ['2.32.3', Date.parse('2024-05-29T15:30:00Z'), false, false, 'release:pypi.org/project/requests/2.32.3'],
    ['3.0.0b1', Date.parse('2026-10-01T00:00:00Z'), true, true, 'release:pypi.org/project/requests/3.0.0b1'],
  ], 'yanked and empty versions left out; the earliest upload is when it came out');
});

test('5.1.2: software found by name, each result the feed of its releases; the sites are asked only once their tab is chosen', async () => {
  const { fromGitHub, fromGitLab, fromCodeberg, fromNpm, fromEcosystems, releasesFeedOf, SOURCES } = await import('./search.js');
  const { searchSources } = await import('../../core/modules.js');
  assert.deepEqual(searchSources().map((s) => [s.id, s.label(), s.lazy, s.service]), [
    ['github', 'GitHub', true, 'github'], ['gitlab', 'GitLab', true, 'gitlab'], ['codeberg', 'Codeberg', true, 'forgejo'], ['npm', 'npm', true, 'npm'], ['packages', 'Packages', true, 'ecosystems'],
  ]);
  assert.equal(searchSources().find((s) => s.id === 'packages')?.credit?.(), 'Package data from ecosyste.ms, shared under CC BY-SA 4.0.');
  for (const [repo, feed] of [
    ['https://github.com/vitejs/vite', 'https://github.com/vitejs/vite/releases.atom'],
    ['git+https://github.com/vitejs/vite.git', 'https://github.com/vitejs/vite/releases.atom'],
    ['git://github.com/lodash/lodash.git', 'https://github.com/lodash/lodash/releases.atom'],
    ['https://github.com/babel/babel/tree/main/packages/babel-core', 'https://github.com/babel/babel/releases.atom'],
    ['https://gitlab.com/group/sub/project/-/tree/main', 'https://gitlab.com/group/sub/project/-/releases.atom'],
    ['https://codeberg.org/forgejo/forgejo', 'https://codeberg.org/forgejo/forgejo/releases.rss'],
    ['https://bitbucket.org/a/b', null], ['not an address', null], [null, null],
  ]) assert.equal(releasesFeedOf(repo), feed, String(repo));
  assert.deepEqual(fromGitHub({ items: [{ full_name: 'vitejs/vite', description: 'Next generation frontend tooling', stargazers_count: 70500, html_url: 'https://github.com/vitejs/vite' }] }),
    [{ name: 'vitejs/vite', by: 'Next generation frontend tooling', feedUrl: 'https://github.com/vitejs/vite/releases.atom', image: null, count: null, detail: '70,500 stars' }]);
  assert.deepEqual(fromGitLab([{ path_with_namespace: 'gitlab-org/cli', description: null, star_count: 1 }]).map((r) => [r.feedUrl, r.detail]), [['https://gitlab.com/gitlab-org/cli/-/releases.atom', '1 star']]);
  assert.deepEqual(fromCodeberg({ ok: true, data: [{ full_name: 'forgejo/forgejo', stars_count: 0 }] }).map((r) => [r.feedUrl, r.detail]), [['https://codeberg.org/forgejo/forgejo/releases.rss', null]]);
  assert.deepEqual(fromNpm({ objects: [
    { package: { name: 'vite', version: '6.0.0', description: 'Native-ESM powered web dev build tool', links: { repository: 'https://github.com/vitejs/vite' } } },
    { package: { name: 'left-pad', version: '1.3.0', links: {} } },
  ] }).map((r) => [r.name, r.feedUrl, r.detail]), [['vite', 'https://github.com/vitejs/vite/releases.atom', 'latest 6.0.0']], 'a package with no project to follow is left out');
  assert.deepEqual(fromEcosystems([
    { name: 'requests', ecosystem: 'pypi', registry: { name: 'pypi.org' }, latest_release_number: '2.32.3', downloads: 900 },
    { name: 'requests', ecosystem: 'npm', registry: { name: 'npmjs.org' }, repository_url: 'https://github.com/request/request', downloads: 9000 },
    { name: 'requests', ecosystem: 'rubygems', registry: { name: 'rubygems.org' }, downloads: 5 },
    { name: 'requests', ecosystem: 'cargo', registry: { name: 'crates.io' } },
    { name: 'requests', ecosystem: 'nuget', registry: { name: 'nuget.org' } },
  ]).map((r) => [r.feedUrl, r.detail]), [
    ['https://github.com/request/request/releases.atom', 'npmjs.org'],
    ['https://pypi.org/rss/project/requests/releases.xml', 'pypi.org · latest 2.32.3'],
    ['https://rubygems.org/gems/requests/versions.atom', 'rubygems.org'],
    ['https://static.crates.io/rss/crates/requests.xml', 'crates.io'],
  ], 'the most downloaded first; one with no feed and no project to follow left out');
  // Each asks its site with the words, straight from the device.
  answers['registry.npmjs.org/-/v1/search'] = (u) => json({ objects: [{ package: { name: u.searchParams.get('text'), version: '1.0.0', links: { repository: 'https://github.com/o/r' } } }] });
  assert.equal((await SOURCES.npm.search('vite plugin'))[0].name, 'vite plugin');
  answers['packages.ecosyste.ms/api/v1/packages/lookup'] = (u) => json([{ name: u.searchParams.get('name'), ecosystem: 'pypi', registry: { name: 'pypi.org' } }]);
  assert.equal((await SOURCES.packages.search('numpy'))[0].feedUrl, 'https://pypi.org/rss/project/numpy/releases.xml');
  values.value = { software_npm: false };
  await assert.rejects(() => SOURCES.npm.search('vite'), /npm is switched off in Connections/);
});

test('5.1: RubyGems\', Packagist\'s and crates.io\'s feeds of a package\'s versions are Software, with their versions read from each release', async () => {
  const feed = parseFeed(`<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>rails versions</title><entry><id>https://rubygems.org/gems/rails/versions/8.0.0</id><title>rails (8.0.0)</title><link rel="alternate" href="https://rubygems.org/gems/rails/versions/8.0.0"/><updated>2026-10-01T00:00:00Z</updated></entry></feed>`);
  assert.equal(detectType({ url: 'https://rubygems.org/gems/rails/versions.atom', feed }).reason, 'A project’s releases on RubyGems');
  assert.equal(detectType({ url: 'https://packagist.org/feeds/package.monolog/monolog.rss', feed }).reason, 'A project’s releases on Packagist');
  assert.equal(detectType({ url: 'https://static.crates.io/rss/crates/serde.xml', feed }).reason, 'A project’s releases on crates.io');
  assert.equal(platformOf('https://rubygems.org/gems/rails/versions.atom'), null, 'what the feed holds, and no more');
  await refineItems(feed.items, feed, { itemType: 'Release', platform: null });
  assert.equal(feed.items[0].version, '8.0.0');
  assert.equal(versionOf({ url: 'https://crates.io/crates/serde/1.0.215', name: 'serde 1.0.215' }), '1.0.215');
  assert.equal(versionOf({ url: 'https://packagist.org/packages/monolog/monolog', name: 'monolog/monolog (3.8.0)' }), '3.8.0');
});
