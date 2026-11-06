// 5.1 Releases: the Software feed type and the Release item type (docs/modules/5.1-software.md).
// A project's releases, from its feed on GitHub, GitLab, Codeberg and other Forgejo or
// Gitea sites, PyPI, RubyGems, Packagist or crates.io, or any feed whose titles are
// versions: each with its version above the notes, pre-releases if you want them, and the
// project's whole history from its site; and software found by name in Add.
// The reader part, the platforms and the tests load the first time they're needed; this
// manifest, its settings, detection, the address recognizer and its words load with the app.

import { t } from '../../core/catalog.js';
import catalog from './catalog.js';
import settings from './settings.js';
import { detect } from './detect.js';
import { platformIdFor } from './addresses.js';

const part = (/** @type {'GitHub' | 'GitLab' | 'Forgejo' | 'PyPI'} */ which) => () => import('./platform.js').then((m) => ({ default: m[which] }));
const test = (/** @type {'github' | 'gitlab' | 'forgejo' | 'pypi' | 'npm' | 'ecosystems'} */ which) => () => import('./connection-test.js').then((m) => ({ default: m.TESTS[which] }));
const find = (/** @type {'github' | 'gitlab' | 'codeberg' | 'npm' | 'packages'} */ which) => () => import('./search.js').then((m) => ({ default: m.SOURCES[which] }));

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '5.1',
  name: 'Releases',
  label: () => t('software.module.name'),
  about: () => t('software.module.about'),
  reliesOn: [],
  services: ['github', 'gitlab', 'forgejo', 'pypi', 'npm', 'ecosystems'],
  premium: false,
  feedTypes: [{
    type: 'Software',
    itemType: 'Release',
    priority: 40, // after Video and Podcasts, before Blogs
    detect,
  }],
  itemTypes: [{
    type: 'Release',
    later: 'items.readLater',
    reader: () => import('./Reader.jsx'),
    downloadSetting: 'software_download_format',
  }],
  settings,
  sections: ['software'],
  // Finding software by name in Add (5.1.2), each tab asked only once it's chosen.
  search: [
    { id: 'github', label: () => t('software.search.github'), service: 'github', lazy: true, run: find('github') },
    { id: 'gitlab', label: () => t('software.search.gitlab'), service: 'gitlab', lazy: true, run: find('gitlab') },
    { id: 'codeberg', label: () => t('software.search.codeberg'), service: 'forgejo', lazy: true, run: find('codeberg') },
    { id: 'npm', label: () => t('software.search.npm'), service: 'npm', lazy: true, run: find('npm') },
    { id: 'packages', label: () => t('software.search.packages'), service: 'ecosystems', lazy: true, credit: () => t('software.search.credit'), run: find('packages') },
  ],
  platforms: [
    { id: 'GitHub', recognize: platformIdFor('GitHub'), part: part('GitHub') },
    { id: 'GitLab', recognize: platformIdFor('GitLab'), part: part('GitLab') },
    { id: 'Forgejo', recognize: platformIdFor('Forgejo'), part: part('Forgejo') },
    { id: 'PyPI', recognize: platformIdFor('PyPI'), part: part('PyPI') },
  ],
  // The sites a release's history comes from, on the Connections screen (0.11.1, 0.11.2):
  // asked from this device with no key; GitHub takes your own token for a larger allowance.
  connections: [
    { id: 'github', name: () => t('software.connection.github'), about: () => t('software.connection.github.about'), paused: () => t('software.connection.paused'), setting: 'software_github', ownKey: { where: 'https://github.com/settings/personal-access-tokens/new' }, test: test('github') },
    { id: 'gitlab', name: () => t('software.connection.gitlab'), about: () => t('software.connection.gitlab.about'), paused: () => t('software.connection.paused'), setting: 'software_gitlab', test: test('gitlab') },
    { id: 'forgejo', name: () => t('software.connection.forgejo'), about: () => t('software.connection.forgejo.about'), paused: () => t('software.connection.paused'), setting: 'software_forgejo', test: test('forgejo') },
    { id: 'pypi', name: () => t('software.connection.pypi'), about: () => t('software.connection.pypi.about'), paused: () => t('software.connection.paused'), setting: 'software_pypi', test: test('pypi') },
    { id: 'npm', name: () => t('software.connection.npm'), about: () => t('software.connection.npm.about'), paused: () => t('software.connection.searchPaused'), setting: 'software_npm', test: test('npm') },
    { id: 'ecosystems', name: () => t('software.connection.ecosystems'), about: () => t('software.connection.ecosystems.about'), paused: () => t('software.connection.searchPaused'), setting: 'software_ecosystems', test: test('ecosystems') },
  ],
  refine: () => import('./refine.js'),
  catalog,
};
