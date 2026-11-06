// Asking the sites a release's whole history comes from (5.1.3), straight from this device:
// each lets web pages read its answers, and each counts its limits per network address, so
// every person has their own allowance. GitHub's is 60 questions an hour, or 5,000 with
// your own token (Connections), which goes only to GitHub. A site that doesn't let web
// pages read it is asked through the relay's single route, as feeds are (core/fetch-text.js),
// except GitHub, which always does, and with whom a token must never leave the device.

import { t } from '../../core/catalog.js';
import { fetchText, FetchFailed } from '../../core/fetch-text.js';
import { ownKey, serviceState } from '../../core/services.js';
import { timeOfDay } from '../../core/time.js';

const TIMEOUT_MS = 20_000;

/** Why a site couldn't be asked, in words the older-items problem shows (feed.older-items-stopped). */
export class AskFailed extends Error {
  constructor(/** @type {string} */ reason, /** @type {number | null} */ status = null) { super(reason); this.name = 'AskFailed'; this.reason = reason; this.status = status; }
}

/** Throws unless Seymour may use the service now (Connections' switch, a pause everywhere). */
export async function mayAsk(/** @type {string} */ id, /** @type {string} */ name) {
  const state = await serviceState(id);
  if (state === 'off') throw new AskFailed(t('software.problem.off', { site: name }));
  if (state !== 'ok') throw new AskFailed(t('software.problem.paused', { site: name }));
}

/**
 * GitHub's REST API. Resolves to the answer, or null when there's no such repository.
 * @param {string} path e.g. /repos/cli/cli/releases?per_page=100
 */
export async function github(path) {
  await mayAsk('github', 'GitHub');
  const token = await ownKey('github');
  /** @type {Record<string, string>} */ const headers = { accept: 'application/vnd.github.html+json', 'x-github-api-version': '2022-11-28' };
  if (token) headers.authorization = `Bearer ${token.key}`;
  let r;
  try {
    r = await fetch(`https://api.github.com${path}`, { headers, credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors', signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new AskFailed(t('software.problem.unreachable', { site: 'GitHub' }));
  }
  if (r.status === 404) return null;
  if ((r.status === 403 || r.status === 429) && r.headers.get('x-ratelimit-remaining') === '0') {
    const reset = Number(r.headers.get('x-ratelimit-reset')) * 1000;
    const time = Number.isFinite(reset) && reset > 0 ? timeOfDay(reset) : '';
    throw new AskFailed(token ? t('software.problem.githubOwnLimit', { time }) : t('software.problem.githubLimit', { time }), r.status);
  }
  if (r.status === 401) throw new AskFailed(t('software.problem.githubToken'), 401);
  if (!r.ok) throw new AskFailed(t('software.problem.answered', { site: 'GitHub', status: r.status }), r.status);
  try { return await r.json(); } catch { throw new AskFailed(t('software.problem.unreadable', { site: 'GitHub' })); }
}

/**
 * Any other site's JSON: GitLab, Forgejo and Gitea, PyPI. Null when it isn't there.
 * @param {string} url
 * @param {{ service: string, site: string }} who the Connections service, and the site's name for problems
 */
export async function askJson(url, { service, site }) {
  await mayAsk(service, site);
  let r;
  try {
    r = await fetchText(url, { accept: 'application/json' });
  } catch (e) {
    const status = e instanceof FetchFailed ? e.status : null;
    if (status === 404 || status === 410) return null;
    throw new AskFailed(status ? t('software.problem.answered', { site, status }) : t('software.problem.unreachable', { site }), status);
  }
  try { return JSON.parse(r.text); } catch { throw new AskFailed(t('software.problem.unreadable', { site })); }
}
