// Jobs (December 11; docs/modules/jobs.md): a followed board's open jobs through the relay
// (relay/src/jobs.js), kept an hour on this page, for Find jobs and for saved searches
// (app/job-watch.js).

import { library } from './library.js';

/** @typedef {import('./jobs-math.js').Job} Job */
/** @typedef {{ key: string, company: string, ats: string, org: string }} Board */

const kept = new Map();
/** @param {string} ats @param {string} org @param {boolean} [fresh] skip this page's hour @returns {Promise<{ company: string | null, jobs: Job[] }>} */
export function boardJobs(ats, org, fresh = false) {
  const path = `/api/svc/jobs/board?ats=${ats}&org=${encodeURIComponent(org)}`;
  const k = kept.get(path);
  if (k && !fresh && Date.now() - k.at < 3600_000) return k.p;
  const p = fetch(path, { credentials: 'omit', headers: { accept: 'application/json', 'x-seymour-device': library.info?.deviceId ?? '' } }).then((r) => {
    if (!r.ok) { const e = /** @type {any} */ (new Error(String(r.status))); e.status = r.status; throw e; }
    return r.json();
  }).catch((e) => { kept.delete(path); throw e; });
  kept.set(path, { at: Date.now(), p });
  return p;
}

/** A job's id across boards: "ats:org:id". @param {Board} b @param {Job} j */
export const boardJobId = (b, j) => `${b.ats}:${b.org}:${j.id}`;

/** Every open job at these boards, each with its company and board, newest first; the boards that failed. @param {Board[]} boards @param {boolean} [fresh] */
export async function allJobs(boards, fresh = false) {
  /** @type {string[]} */
  const failed = [];
  const lists = await Promise.all(boards.map((b) => boardJobs(b.ats, b.org, fresh)
    .then((r) => (r.jobs ?? []).map((j) => ({ ...j, company: b.company, board: b.key, bj: boardJobId(b, j) })))
    .catch(() => { failed.push(b.company); return []; })));
  return { jobs: lists.flat().sort((a, b) => (b.posted ?? 0) - (a.posted ?? 0)), failed };
}
