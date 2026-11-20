// A screen that loads when it's first shown (R10 step 0, docs/r10-plan.md): its code comes
// as a piece of its own, so the first download keeps to its budget as Seymour grows. Once
// loaded it stays loaded, and every screen is fetched in the background soon after the app
// opens, so moving around later never waits.

import { h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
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
  const get = () => (loading ??= Promise.all([load(), ...words.map(wordsFor)]).then(([c]) => { got = c; return c; }));
  all.push(get);
  /** @param {any} props */
  function Lazy(props) {
    const [, set] = useState(0);
    useEffect(() => { if (!got) get().then(() => set((n) => n + 1)).catch((e) => console.error('Loading a screen', e)); }, []);
    if (!got) return h('div', { class: 'fr-screen', 'aria-busy': 'true' });
    return h(got, props);
  }
  return Lazy;
}

/** Fetches every screen, and the catalog's parts, while the app is idle, a few seconds after it opens. */
export function preloadScreens() {
  const go = () => { for (const get of all) get().catch(() => {}); preloadWords(); };
  const idle = /** @type {any} */ (globalThis).requestIdleCallback;
  setTimeout(() => (idle ? idle(go) : go()), 4000);
}
