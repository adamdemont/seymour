import { test } from 'node:test';
import assert from 'node:assert/strict';
import { releasesAddress, statusAddresses, cleanName, statusOf, releaseKind, plain } from './updates.js';

test('a GitHub project, however it is pasted, is its releases feed', () => {
  for (const s of ['adamdemont/seymour', 'https://github.com/adamdemont/seymour', 'github.com/adamdemont/seymour/releases', 'https://github.com/adamdemont/seymour.git', 'https://www.github.com/adamdemont/seymour/tree/main/app']) {
    assert.deepEqual(releasesAddress(s), { url: 'https://github.com/adamdemont/seymour/releases.atom', name: 'seymour' }, s);
  }
  assert.deepEqual(releasesAddress('https://nodejs.org/en/feed/releases.xml'), { url: 'https://nodejs.org/en/feed/releases.xml', name: null });
  assert.deepEqual(releasesAddress('example.com'), { url: 'example.com', name: null });
  assert.equal(releasesAddress('   '), null);
  // GitHub's own pages aren't projects.
  assert.equal(releasesAddress('https://github.com/orgs/acme').name, null);
});

test('a status page is looked for at its history feeds first', () => {
  assert.deepEqual(statusAddresses('status.example.com'), ['https://status.example.com/history.atom', 'https://status.example.com/history.rss', 'https://status.example.com/']);
  assert.deepEqual(statusAddresses('https://status.example.com/incidents/abc'), ['https://status.example.com/history.atom', 'https://status.example.com/history.rss', 'https://status.example.com/incidents/abc']);
  assert.deepEqual(statusAddresses('https://status.example.com/feed.rss'), ['https://status.example.com/feed.rss']);
  assert.deepEqual(statusAddresses('nothing'), []);
});

test('feed titles lose what every status page and release feed adds', () => {
  assert.equal(cleanName('Dropbox Status - Incident History'), 'Dropbox');
  assert.equal(cleanName('Release notes from seymour'), 'seymour');
  assert.equal(cleanName('GitHub Status'), 'GitHub');
  assert.equal(cleanName('Firefox'), 'Firefox');
});

test('an incident’s state is its newest update’s word', () => {
  const now = Date.UTC(2026, 11, 16, 12);
  const html = '<p><small>Dec <var>16</var>, 08:20 UTC</small><br><strong>Identified</strong> - A storage cluster is overloaded.</p><p><small>Dec 16, 07:48 UTC</small><br><strong>Investigating</strong> - Some users see delays.</p>';
  assert.deepEqual(statusOf(html, now - 3_600_000, now), { state: 'problem', word: 'Identified' });
  assert.deepEqual(statusOf('<p><strong>Resolved</strong> - This incident has been resolved.</p><p><strong>Investigating</strong> - …</p>', now - 3_600_000, now), { state: 'fine', word: 'Resolved' });
  assert.deepEqual(statusOf('<p><strong>Scheduled</strong> - Maintenance Saturday 2 to 4 AM.</p>', now, now), { state: 'planned', word: 'Scheduled' });
  assert.deepEqual(statusOf('<p>Something happened.</p>', now, now), { state: 'notice', word: null });
  // Open for weeks in the feed: a notice, not a problem now.
  assert.equal(statusOf('<strong>Monitoring</strong> - …', now - 30 * 86_400_000, now).state, 'notice');
  // Written without bold.
  assert.equal(statusOf('Investigating - We are looking into it.', now, now).word, 'Investigating');
});

test('a release is a pre-release, a security fix or an update', () => {
  assert.equal(releaseKind('v2.0.0-rc.1', ''), 'prerelease');
  assert.equal(releaseKind('Version 3 beta 2', ''), 'prerelease');
  assert.equal(releaseKind('v1.4.2', '<p>Fixes CVE-2026-12345 in remote admin.</p>'), 'security');
  assert.equal(releaseKind('v1.4.3', '<ul><li>Security fix for the login page</li></ul>'), 'security');
  assert.equal(releaseKind('v1.5.0', '<p>Faster tabs.</p>'), 'update');
  assert.equal(releaseKind('Precise 2.0', ''), 'update');
});

test('notes read as plain words, cut at a word', () => {
  assert.equal(plain('<h2>What’s new</h2><ul><li>Faster &amp; smaller</li><li>New PDF signing</li></ul>'), 'What’s new · Faster & smaller · New PDF signing');
  const long = plain(`<p>${'word '.repeat(100)}</p>`, 40);
  assert.ok(long.length <= 40 && long.endsWith('…'), long);
});

test('an incident’s newest update reads without its date and word', async () => {
  const { latestText } = await import('./updates.js');
  assert.equal(latestText('<p><small>Dec <var>16</var>, 08:20 UTC</small><br><strong>Identified</strong> - A storage cluster is overloaded.</p><p><strong>Investigating</strong> - Delays.</p>'), 'A storage cluster is overloaded.');
  assert.equal(latestText('<p>Nothing bold here.</p>'), 'Nothing bold here.');
});
