// A named query as a signal (core/query-hook.js), on the first build's library.

import { library } from './library.js';
import { QUERIES } from './queries.js';
import { queryHook } from './query-hook.js';

export const useQuery = queryHook(library, QUERIES);
