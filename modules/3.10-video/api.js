// Asking YouTube: a channel by handle, username or video; a page of a playlist; lengths.
// Through the relay, which holds Seymour's key (relay/src/youtube.js), or, with your own
// key on this device, straight from the page (own-key.js, 0.11.2). Nothing is asked while
// YouTube is off in Connections or paused by Seymour's server (0.11.3; over the shared
// limit, your own key still works). What goes wrong goes to Logs once
// (connection.shared-limit or connection.own-limit with the time the day's allowance
// comes back, connection.key-rejected, or connection.unavailable), and clears itself the
// next time YouTube answers.

import { library } from '../../core/library.js';
import { t } from '../../core/catalog.js';
import { timeOfDay } from '../../core/time.js';
import { serviceState, ownKey } from '../../core/services.js';
import { notePaused } from '../../core/relay-config.js';

const TIMEOUT_MS = 20_000;

export class YouTubeFailed extends Error {
  /**
   * @param {string} code over_limit, unavailable, not_configured, slow_down, off, paused or rejected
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
async function answered() {
  if (!clearNext) return;
  clearNext = false;
  try { await library.logClear('connection-ok', { about: 'youtube' }); } catch { /* no library here */ }
}

/** The next midnight in California, when a key's daily units start again. */
function nextPacificMidnight(now = Date.now()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' })
    .formatToParts(new Date(now)).map((p) => [p.type, p.value]));
  const there = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day + 1) - (there - Math.floor(now / 1000) * 1000);
}

/**
 * The question asked with your own key, its refusals turned into the same failures.
 * @param {'channel' | 'list' | 'videos'} route
 * @param {Record<string, string>} params
 * @param {string} key
 */
async function askOwn(route, params, key) {
  const { askWithOwnKey } = await import('./own-key.js');
  try {
    const body = await askWithOwnKey(route, params, key);
    await answered();
    return body;
  } catch (e) {
    const code = /** @type {any} */ (e)?.code;
    if (code === 'not_found' || code === 'invalid_request') return null;
    if (code === 'slow_down') throw new YouTubeFailed('slow_down', t('video.problem.slowDown'), { slowDown: true });
    if (code === 'over_limit') {
      const resetsAt = nextPacificMidnight();
      const time = timeOfDay(resetsAt);
      await failed('connection.own-limit', { service: 'YouTube', time, paused: t('video.problem.paused') });
      throw new YouTubeFailed('over_limit', t('video.problem.ownLimit', { time }), { resetsAt });
    }
    if (code === 'not_configured') {
      await failed('connection.key-rejected', { service: 'YouTube', reason: t('video.problem.keyRefused') });
      throw new YouTubeFailed('rejected', t('video.problem.keyRefused'));
    }
    await failed('connection.unavailable', { service: 'YouTube' });
    throw new YouTubeFailed('unavailable', t('video.problem.unavailable'));
  }
}

/**
 * One question for YouTube. Resolves to the answer, or null when YouTube has nothing
 * there; throws YouTubeFailed otherwise.
 * @param {'channel' | 'list' | 'videos'} route
 * @param {Record<string, string>} params
 */
export async function ask(route, params) {
  const state = await serviceState('youtube');
  if (state === 'off') throw new YouTubeFailed('off', t('video.problem.off'));
  if (state === 'paused') throw new YouTubeFailed('paused', t('video.problem.pausedNow'));
  if (state === 'notSetUp') throw new YouTubeFailed('not_configured', t('video.problem.notSetUp'));
  const own = await ownKey('youtube');
  if (own) return askOwn(route, params, own.key);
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
    await answered();
    return body;
  }
  if (r.status === 404 && body?.error === 'not_found') return null;
  if (r.status === 429) throw new YouTubeFailed('slow_down', t('video.problem.slowDown'), { slowDown: true });
  if (body?.error === 'paused') {
    notePaused(body);
    throw new YouTubeFailed('paused', t('video.problem.pausedNow'));
  }
  if (body?.error === 'over_limit') {
    const time = timeOfDay(Number(body.resetsAt) || Date.now());
    await failed('connection.shared-limit', { service: 'YouTube', time, paused: t('video.problem.paused') });
    throw new YouTubeFailed('over_limit', t('video.problem.limit', { time }), { resetsAt: Number(body.resetsAt) || undefined });
  }
  if (body?.error === 'not_configured') throw new YouTubeFailed('not_configured', t('video.problem.notSetUp'));
  await failed('connection.unavailable', { service: 'YouTube' });
  throw new YouTubeFailed('unavailable', t('video.problem.unavailable'));
}
