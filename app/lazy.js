// A screen that loads when it's first shown (R10 step 0, docs/r10-plan.md): its code comes
// as a piece of its own, so the first download keeps to its budget as Seymour grows. Once
// loaded it stays loaded, and every screen is fetched in the background soon after the app
// opens, so moving around later never waits. A piece that doesn't arrive (offline before it
// was kept, or a connection dropped) says so with Reload, rather than staying blank: a
// browser remembers a failed import for the page's life, so only a reload fetches it again.

import { h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { wordsFor, preloadWords } from './words.js';

/** @typedef {import('preact').FunctionComponent<any>} Screen */
/** @typedef {() => Promise<Screen>} Loader */
/** @typedef {Promise<Screen>} Loading */

/** @type {Loader[]} */
const all = [];

/**
 * @param {Loader} load
 * @param {import('./words.js').Part[]} [words] the catalog's parts the screen shows, loaded with it (app/words.js)
 * @returns {Screen}
 */
export function lazyScreen(load, words = []) {
  /** @type {Screen | null} */ let got = null;
  /** @type {Loading | null} */ let loading = null;
  // A failed try is forgotten, so the next one fetches afresh.
  const get = () => (loading ??= Promise.all([load(), ...words.map(wordsFor)]).then(([c]) => { got = c; return c; }, (e) => { loading = null; throw e; }));
  all.push(get);
  /** @param {any} props */
  function Lazy(props) {
    const [, set] = useState(0);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      if (!got) get().then(() => set((n) => n + 1)).catch((/** @type {any} */ e) => { console.warn('Loading a screen:', e?.message ?? String(e)); setFailed(true); });
    }, []);
    if (!got && failed) {
      return h('div', { class: 'fr-screen' },
        h('p', { class: 'fr-reader__note', role: 'alert' }, t('frame.app.screenFailed')),
        h('p', null, h('button', { type: 'button', class: 'fr-btn', onClick: () => location.reload() }, t('frame.app.reload'))));
    }
    if (!got) return h('div', { class: 'fr-screen', 'aria-busy': 'true' });
    return h(got, props);
  }
  return Lazy;
}

/**
 * Fetches every screen, and the catalog's parts, while the app is idle, a few seconds after
 * the library has opened: on a first visit over a slow connection, fetching them sooner
 * shares the line with the library's own download and holds back the first screen's
 * contents by seconds (speed pass, November 30).
 * @param {Promise<unknown>} [ready] settles once the library is open
 */
export function preloadScreens(ready = Promise.resolve()) {
  const go = () => { for (const get of all) get().catch(() => {}); preloadWords(); };
  const idle = /** @type {any} */ (globalThis).requestIdleCallback;
  const later = () => setTimeout(() => (idle ? idle(go) : go()), 2000);
  ready.then(later, later);
}
