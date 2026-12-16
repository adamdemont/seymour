// Remote job boards (Round 2, December 16; relay/src/remote-jobs.js): one search on five boards'
// free lists at once (Remotive, Remote OK, Jobicy, Himalayas and Arbeitnow), merged newest first
// with the same job on two boards shown once, each job naming the board it came from. Kept ten
// minutes on this page (and by the browser), so searching again asks nobody.

import { library } from './library.js';
import { mergeRemote } from './jobs-math.js';

export const REMOTE_SOURCES = /** @type {const} */ (['remotive', 'remoteok', 'jobicy', 'himalayas', 'arbeitnow']);

const kept = new Map();
/** One board's jobs for these words. @param {string} source @param {string} q @returns {Promise<{ jobs: any[], total: number, credit: { name: string, url: string } }>} */
export function boardSearch(source, q) {
  const path = `/api/svc/jobs/remote?source=${source}&q=${encodeURIComponent(q.trim().slice(0, 80))}`;
  const k = kept.get(path);
  if (k && Date.now() - k.at < 600_000) return k.p;
  const p = fetch(path, { credentials: 'omit', headers: { accept: 'application/json', 'x-seymour-device': library.info?.deviceId ?? '' } }).then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }).catch((e) => { kept.delete(path); throw e; });
  kept.set(path, { at: Date.now(), p });
  return p;
}

/** Search every board; the jobs and the boards that didn't answer. @param {string} q */
export async function searchRemote(q) {
  /** @type {string[]} */ const failed = [];
  const answers = await Promise.all(REMOTE_SOURCES.map((s) => boardSearch(s, q).then((a) => ({ source: s, ...a })).catch(() => { failed.push(s); return null; })));
  return { jobs: mergeRemote(/** @type {any[]} */ (answers.filter(Boolean))), failed };
}
