// 2.2 Forums: the Forums feed type and the Discussion item type (docs/modules/2.2-forums.md).
// Hacker News, Lobsters, Lemmy and PieFed, Mbin, Discourse, Stack Exchange and forums on a
// dozen kinds of software: each thread with its whole conversation, read from the site
// it's on, replies indented and folded past a depth, downloaded as one document; a
// forum's whole history; forums found by name in Add. The reader part, the platforms and
// the search load the first time they're needed; this manifest, its settings, detection,
// refinement and words load with the app.

import { t } from '../../core/catalog.js';
import catalog from './catalog.js';
import settings from './settings.js';
import { detect } from './detect.js';
import { platformIds } from './addresses.js';

const test = (/** @type {'hackerNews' | 'lobsters' | 'lemmy' | 'discourse' | 'stackExchange'} */ which) => () => import('./connection-test.js').then((m) => ({ default: m.TESTS[which] }));
const find = (/** @type {'hackerNews' | 'lemmy' | 'stackExchange'} */ which) => () => import('./search.js').then((m) => ({ default: m.SOURCES[which] }));
const part = (/** @type {'Discourse' | 'Lemmy' | 'Nothing'} */ which) => () => import('./platform.js').then((m) => ({ default: m[which] }));

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '2.2',
  name: 'Forums',
  label: () => t('forums.module.name'),
  about: () => t('forums.module.about'),
  reliesOn: [],
  services: [],
  premium: false,
  feedTypes: [{
    type: 'Forums',
    itemType: 'Discussion',
    priority: 45, // before Social and Images: a forum's threads have titles, and a known forum is a forum
    detect,
  }],
  itemTypes: [{
    type: 'Discussion',
    later: 'items.readLater',
    reader: () => import('./Reader.jsx'),
    downloads: ['docx', 'pdf', 'html', 'md', 'txt'],
    downloadSetting: 'forums_download_format',
    downloadAs: () => import('./download.js'),
    layout: 'list',
  }],
  platforms: [
    { id: 'Discourse', recognize: platformIds.Discourse, part: part('Discourse') },
    { id: 'Lemmy', recognize: platformIds.Lemmy, part: part('Lemmy') },
    { id: 'HackerNews', recognize: platformIds.HackerNews, part: part('Nothing') },
    { id: 'Lobsters', recognize: platformIds.Lobsters, part: part('Nothing') },
  ],
  search: [
    { id: 'hackerNews', label: () => t('forums.search.hackerNews'), service: 'hackerNews', lazy: true, run: find('hackerNews') },
    { id: 'lemmy', label: () => t('forums.search.lemmy'), service: 'lemmy', lazy: true, run: find('lemmy') },
    { id: 'stackExchange', label: () => t('forums.search.stackExchange'), service: 'stackExchange', lazy: true, run: find('stackExchange') },
  ],
  connections: [
    { id: 'hackerNews', name: () => t('forums.connection.hackerNews'), about: () => t('forums.connection.hackerNews.about'), paused: () => t('forums.connection.paused'), setting: 'forums_hn', test: test('hackerNews') },
    { id: 'lobsters', name: () => t('forums.connection.lobsters'), about: () => t('forums.connection.lobsters.about'), paused: () => t('forums.connection.paused'), setting: 'forums_lobsters', test: test('lobsters') },
    { id: 'lemmy', name: () => t('forums.connection.lemmy'), about: () => t('forums.connection.lemmy.about'), paused: () => t('forums.connection.paused'), setting: 'forums_lemmy', test: test('lemmy') },
    { id: 'discourse', name: () => t('forums.connection.discourse'), about: () => t('forums.connection.discourse.about'), paused: () => t('forums.connection.paused'), setting: 'forums_discourse', test: test('discourse') },
    { id: 'stackExchange', name: () => t('forums.connection.stackExchange'), about: () => t('forums.connection.stackExchange.about'), paused: () => t('forums.connection.paused'), setting: 'forums_stackexchange', test: test('stackExchange') },
  ],
  settings,
  sections: ['forums'],
  refine: () => import('./refine.js'),
  catalog,
};
