// Asking YouTube through the relay, which holds Seymour's key (relay/src/youtube.js):
// a channel by handle, username or video; a page of a playlist; lengths. What goes wrong
// goes to Logs once (connection.shared-limit with the time the day's allowance comes
// back, or connection.unavailable), and clears itself the next time YouTube answers.

import { library } from '../../core/library.js';
import { t, getLocale } from '../../core/catalog.js';
import { serviceReady } from '../../core/relay-config.js';

const TIMEOUT_MS = 20_000;

export class YouTubeFailed extends Error {
  /**
   * @param {string} code over_limit, unavailable, not_configured or slow_down
   * @param {string} reason in plain words, for the log
   * @param {{ slowDown?: boolean, resetsAt?: number }} [more]
   */
  constructor(code, reason, more = {}) {
    super(reason);
    this.name = 'YouTubeFailed';
    this.code = code;
    this.reason = reason;
    this.slowDown = !!more.slowDown;
    this.resetsAt = more.resetsAt ?? null;
  }
}

// A problem may be open from an earlier visit: the first answer here clears it, and so
// does the first after a failure. Clearing on every answer would wake every tab's Logs.
let clearNext = true;
async function failed(/** @type {string} */ code, /** @type {Record<string, string>} */ params) {
  clearNext = true;
  try { await library.logProblem(code, params, { about: 'youtube' }); } catch { /* no library here: nothing to log to */ }
}

const at = (/** @type {number} */ ms) => new Intl.DateTimeFormat(getLocale(), { hour: 'numeric', minute: '2-digit' }).format(ms);

/**
 * One question for YouTube. Resolves to the answer, or null when YouTube has nothing
 * there; throws YouTubeFailed otherwise.
 * @param {'channel' | 'list' | 'videos'} route
 * @param {Record<string, string>} params
 */
export async function ask(route, params) {
  if (!(await serviceReady('youtube'))) throw new YouTubeFailed('not_configured', t('video.problem.notSetUp'));
  const device = library?.info?.deviceId ?? '';
  let r;
  try {
    r = await fetch(`/api/svc/youtube/${route}?${new URLSearchParams(params)}`, {
      credentials: 'omit', referrerPolicy: 'no-referrer', headers: device ? { 'x-seymour-device': device } : {}, signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    await failed('connection.unavailable', { service: 'YouTube' });
    throw new YouTubeFailed('unavailable', t('video.problem.unavailable'));
  }
  /** @type {any} */ const body = await r.json().catch(() => ({}));
  if (r.ok) {
    if (clearNext) { clearNext = false; try { await library.logClear('connection-ok', { about: 'youtube' }); } catch { /* no library here */ } }
    return body;
  }
  if (r.status === 404 && body?.error === 'not_found') return null;
  if (r.status === 429) throw new YouTubeFailed('slow_down', t('video.problem.slowDown'), { slowDown: true });
  if (body?.error === 'over_limit') {
    const time = at(Number(body.resetsAt) || Date.now());
    await failed('connection.shared-limit', { service: 'YouTube', time, paused: t('video.problem.paused') });
    throw new YouTubeFailed('over_limit', t('video.problem.limit', { time }), { resetsAt: Number(body.resetsAt) || undefined });
  }
  if (body?.error === 'not_configured') throw new YouTubeFailed('not_configured', t('video.problem.notSetUp'));
  await failed('connection.unavailable', { service: 'YouTube' });
  throw new YouTubeFailed('unavailable', t('video.problem.unavailable'));
}
