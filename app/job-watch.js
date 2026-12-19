// Jobs (December 11; docs/modules/jobs.md): saved searches, "tell me about new jobs like
// these" at the companies you follow, checked every six hours while Seymour is open (the tab
// in charge, from app/watches.js). New matches are kept on the search and told once, as a
// notification where this device allows them. What's been told syncs.

import { t } from '@core/catalog.js';
import * as store from '@db/v2/store-more.js';
import { library } from './library.js';
import { isOn } from './sections-on.js';
import { permission } from './notify.js';
import { notice } from './notify-log.js';
import { wordsFor } from './words.js';
import { allJobs } from './job-boards.js';
import { matching } from './jobs-math.js';

export const EVERY = 6 * 3600_000;
/** @typedef {{ key: string, name: string, query: string, seen: string | null, hits: string | null, checkedAt: number | null, createdAt: number }} SearchRow */
const json = (/** @type {string | null} */ s, /** @type {any} */ fallback) => { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } };

/** The jobs a search matches now. @param {import('./job-boards.js').Board[]} boards @param {Record<string, any>} q @param {boolean} [fresh] */
export async function matchesOf(boards, q, fresh = false) {
  const { jobs } = await allJobs(q.board ? boards.filter((b) => b.key === q.board) : boards, fresh);
  return matching(jobs, { q: q.q, where: q.where, remote: !!q.remote, board: q.board ?? null });
}

/** Each saved search not checked in six hours. @param {number} [now] @param {{ all?: boolean }} [o] */
export async function checkJobSearches(now = Date.now(), { all = false } = {}) {
  if (!isOn('jobs') || library.state.value.open !== true || library.state.value.role !== 'leader') return;
  const searches = /** @type {SearchRow[]} */ (await library.query('jobs.searches'));
  if (!searches.length) return;
  const boards = /** @type {import('./job-boards.js').Board[]} */ (await library.query('jobs.boards'));
  for (const s of searches) {
    if (!all && now - (s.checkedAt ?? 0) < EVERY) continue;
    const found = await matchesOf(boards, json(s.query, {}), all);
    const seen = new Set(/** @type {string[]} */ (json(s.seen, [])));
    const fresh = found.filter((j) => !seen.has(/** @type {any} */ (j).bj));
    const hits = [...fresh.map((j) => ({ at: now, title: j.title, company: j.company ?? null, url: j.url })), ...json(s.hits, [])];
    library.change(store.jobSearchChecked(s.key, [...seen, ...fresh.map((j) => /** @type {any} */ (j).bj)], hits, now));
    if (fresh.length && permission() === 'granted') {
      await wordsFor('jobs');
      try {
        notice(t('frame.jobs.notify', { n: fresh.length, name: s.name }), { body: fresh.slice(0, 3).map((j) => `${j.title}, ${j.company}`).join('\n'), tag: `jobs:${s.key}` }, '/jobs/searches');
      } catch { /* this browser shows them only from a service worker */ }
    }
  }
}
