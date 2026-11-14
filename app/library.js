// The new frame's library: schema version 2, in its own storage pool and under its own
// lock (workers/library-v2.js, core/library-tab.js), so it never shares files with a tab
// of the first build. Its named queries are db/v2/queries.js.

import { Library } from '@core/library-tab.js';
import { queryHook } from '@core/query-hook.js';
import { QUERIES } from '@db/v2/queries.js';
import workerUrl from '@workers/library-v2.js?worker&url';

/** The one library the frame talks to. */
export const library = typeof document !== 'undefined'
  ? new Library({ worker: workerUrl, name: 'seymour-library-v2' }).start()
  : /** @type {Library} */ (/** @type {unknown} */ (null));

/** A named query as a signal, re-run when a table it reads changes. */
export const useQuery = queryHook(library, QUERIES);
