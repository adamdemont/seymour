// A named query as a signal: runs when first read, re-runs when a table it reads changes
// in any tab, and when its params change. Screens read `result.value`.

import { signal, effect } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import { library } from './library.js';
import { QUERIES } from './queries.js';

/**
 * @template T
 * @param {string} name
 * @param {Record<string, unknown>} [params]
 * @returns {{ result: import('@preact/signals').Signal<T | undefined>, loading: import('@preact/signals').Signal<boolean>, error: import('@preact/signals').Signal<string | null> }}
 */
export function useQuery(name, params = {}) {
  const key = JSON.stringify(params);
  const q = useMemo(() => ({ result: signal(/** @type {T | undefined} */ (undefined)), loading: signal(true), error: signal(/** @type {string | null} */ (null)) }), [name, key]);
  useEffect(() => {
    let alive = true;
    let running = false;
    let again = false;
    const run = async () => {
      if (running) { again = true; return; }
      running = true;
      try {
        const r = await library.query(name, JSON.parse(key));
        if (alive) { q.result.value = r; q.error.value = null; }
      } catch (e) {
        if (alive) q.error.value = String(/** @type {any} */ (e)?.message ?? e);
      } finally {
        if (alive) q.loading.value = false;
        running = false;
        if (again) { again = false; run(); }
      }
    };
    // Until a tab is in charge, the request waits in the library's queue; nothing to do here.
    run();
    const reads = new Set(QUERIES[name]?.tables ?? []);
    const stop = library.onChange((tables) => { if (tables.some((t) => reads.has(t))) run(); });
    // A tab that just took charge, or lost it, re-runs what it shows. The effect runs once
    // as it's made, right after the first run above; that time it only starts listening
    // (it used to run every query twice whenever a screen opened).
    let first = true;
    const stopState = effect(() => {
      const open = library.state.value.open;
      if (first) { first = false; return; }
      if (open) run();
    });
    return () => { alive = false; stop(); stopState(); };
  }, [name, key, q]);
  return q;
}
