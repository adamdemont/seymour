// The new frame's library: schema version 2, in its own storage pool and under its own
// lock (workers/library-v2.js, core/library-tab.js), so it never shares files with a tab
// of the first build. Its named queries are db/v2/queries.js, run in the worker.

import { signal } from '@preact/signals';
import { Library } from '@core/library-tab.js';
import { queryHook } from '@core/query-hook.js';
import { TABLES } from 'virtual:query-tables';
import workerUrl from '@workers/library-v2.js?worker&url';
import { LIBRARY } from './demo-mode.js';

/** The one library the frame talks to: the person's own, or in demo mode the demo's (app/demo-mode.js). */
export const library = typeof document !== 'undefined'
  ? new Library({ worker: workerUrl, ...LIBRARY }).start()
  : /** @type {Library} */ (/** @type {unknown} */ (null));

/**
 * The queries that failed and haven't read since, by name: a screen whose query fails
 * would otherwise just look empty. The frame says so above every screen (review,
 * November 20).
 */
export const queryTrouble = signal(/** @type {Record<string, string>} */ ({}));
const told = (/** @type {string} */ name, /** @type {string | null} */ message) => {
  const next = { ...queryTrouble.value };
  if (message) { next[name] = message; console.warn('Query', name, message); } else delete next[name];
  queryTrouble.value = next;
};

/** Each named query's tables (db/v2/queries.js, through vite.config.js): its SQL stays in the worker. */
const QUERIES = Object.fromEntries(Object.entries(TABLES).map(([name, tables]) => [name, { tables }]));

/** A named query as a signal, re-run when a table it reads changes. */
export const useQuery = queryHook(library, QUERIES, told);
