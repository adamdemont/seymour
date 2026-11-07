// What Connections' Test asks the sites release histories come from (0.11.1), loaded when
// it's pressed: the cheapest real question for each. GitHub's costs nothing from its
// hourly allowance; with your own token, a refused one says so.

import { timed } from '../../core/connection-tests.js';
import { github, askJson, AskFailed } from './api.js';

/** @type {Record<'github' | 'gitlab' | 'forgejo' | 'pypi' | 'npm' | 'ecosystems', () => Promise<import('../../core/modules.js').ConnectionResult>>} */
export const TESTS = {
  github: () => timed('github', async () => {
    try { return Boolean((await github('/rate_limit'))?.resources); } catch (e) { return e instanceof AskFailed && e.status === 401 ? 'rejected' : e instanceof AskFailed && e.status === 403 ? 'limit' : false; }
  }),
  gitlab: () => timed('gitlab', async () => Array.isArray(await askJson('https://gitlab.com/api/v4/projects?per_page=1&simple=true', { service: 'gitlab', site: 'GitLab' }))),
  forgejo: () => timed('forgejo', async () => typeof (await askJson('https://codeberg.org/api/v1/version', { service: 'forgejo', site: 'Codeberg' }))?.version === 'string'),
  pypi: () => timed('pypi', async () => typeof (await askJson('https://pypi.org/pypi/sampleproject/json', { service: 'pypi', site: 'PyPI' }))?.info?.name === 'string'),
  npm: () => timed('npm', async () => Array.isArray((await askJson('https://registry.npmjs.org/-/v1/search?text=seymour&size=1', { service: 'npm', site: 'npm' }))?.objects)),
  ecosystems: () => timed('ecosystems', async () => Array.isArray(await askJson('https://packages.ecosyste.ms/api/v1/packages/lookup?ecosystem=pypi&name=numpy', { service: 'ecosystems', site: 'ecosyste.ms' }))),
};
