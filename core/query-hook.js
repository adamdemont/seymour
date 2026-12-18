// A named query as a signal, for a given library and its queries: runs when first read,
// re-runs when a table it reads changes in any tab, and when its params change. Screens
// read `result.value`. The first build's hook is core/use-query.js; the new frame's is
// app/query.js, on schema version 2.

import { signal, effect } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';

/** Params that only say what time it is: screens round the clock to the minute, so these change while a page is open. */
const CLOCK = new Set(['now', 'since', 'until', 'todayEnd']);
/** What a query asks about, leaving the clock out. @param {string} name @param {Record<string, unknown>} params */
const asksAbout = (name, params) => `${name} ${JSON.stringify(Object.entries(params).filter(([k]) => !CLOCK.has(k)))}`;

/**
 * @param {import('./library-tab.js').Library} library
 * @param {Record<string, { tables: string[] }>} QUERIES
 * @param {(name: string, message: string | null) => void} [told] hears each query that fails, and null when it reads again
 */
export const queryHook = (library, QUERIES, told = () => {}) =>
/**
 * @template T
 * @param {string} name
 * @param {Record<string, unknown>} [params]
 * @returns {{ result: import('@preact/signals').Signal<T | undefined>, loading: import('@preact/signals').Signal<boolean>, error: import('@preact/signals').Signal<string | null> }}
 */
function useQuery(name, params = {}) {
  const key = JSON.stringify(params);
  const about = asksAbout(name, params);
  const held = useRef(/** @type {{ about: string, q: { result: import('@preact/signals').Signal<T | undefined> } } | null} */ (null));
  // When only the minute moved, the page keeps what it showed until the new answer is in: an empty
  // result would unmount the page for a moment and lose what its parts were saying (a status line).
  const q = useMemo(() => {
    const was = held.current?.about === about ? held.current.q.result.peek() : undefined;
    return { result: signal(/** @type {T | undefined} */ (was)), loading: signal(true), error: signal(/** @type {string | null} */ (null)) };
  }, [name, key]);
  held.current = { about, q };
  useEffect(() => {
    let alive = true;
    let running = false;
    let again = false;
    const run = async () => {
      if (running) { again = true; return; }
      running = true;
      try {
        const r = await library.query(name, JSON.parse(key));
        if (alive) { q.result.value = r; if (q.error.value) told(name, null); q.error.value = null; }
      } catch (e) {
        const message = String(/** @type {any} */ (e)?.message ?? e);
        if (alive) { q.error.value = message; told(name, message); }
      } finally {
        if (alive) q.loading.value = false;
        running = false;
        if (again) { again = false; run(); }
      }
    };
    // Until a tab is in charge, the request waits in the library's queue; nothing to do here.
    run();
    const reads = new Set(QUERIES[name]?.tables ?? []);
    // While the tab is out of sight, a change only marks the result stale: a check bringing
    // in hundreds of items would otherwise re-run every query on every screen kept open in
    // a background tab. It runs once when the tab is seen again (review, November 20).
    const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
    let stale = false;
    const stop = library.onChange((tables) => {
      if (!tables.some((t) => reads.has(t))) return;
      if (hidden()) stale = true; else run();
    });
    const seen = () => { if (stale && !hidden()) { stale = false; run(); } };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', seen);
    // A tab that just took charge, or lost it, re-runs what it shows. The effect runs once
    // as it's made, right after the first run above; that time it only starts listening
    // (it used to run every query twice whenever a screen opened).
    let first = true;
    const stopState = effect(() => {
      const open = library.state.value.open;
      if (first) { first = false; return; }
      if (open) run();
    });
    return () => { alive = false; if (q.error.value) told(name, null); stop(); stopState(); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', seen); };
  }, [name, key, q]);
  return q;
}
