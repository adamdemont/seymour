// The library on this device for the first build, schema version 1 (core/library-tab.js
// does the work). The new frame opens its own, on version 2 (app/next/library.js).

import { Library } from './library-tab.js';
import workerUrl from '../workers/library.js?worker&url';

export { Library };
/** @typedef {import('../workers/library-ops.js').LocalChange} LocalChange */

/** The one library the page talks to. */
export const library = typeof document !== 'undefined' ? new Library({ worker: workerUrl }).start() : /** @type {Library} */ (/** @type {unknown} */ (null));
