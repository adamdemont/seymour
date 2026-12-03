// Getting started's "Open something" step (app/Guide.jsx) is done the first time an item's
// page opens: an article, an episode, a video, an event, a thread or a post. Loaded a moment
// after the app opens (app/main.jsx).

import { effect } from '@preact/signals';
import { route } from './router.js';
import { pref, setPref, loaded } from './prefs.js';

/**
 * Whether Getting started and the tips stay out of the way on this browser: set by
 * automated runs (the tests, and scripts/screenshots.mjs for the install screenshots) with
 * localStorage seymour.quiet = 1, so what they look at is the app's own screens.
 */
export const quietGuide = () => { try { return localStorage.getItem('seymour.quiet') === '1'; } catch { return false; } };

/** Screens that are one thing to read, watch or listen to. */
const OPENED = new Set(['item', 'player', 'show', 'title']);

/** Marks a Getting started step done (or skipped), once. @param {string} step */
export function stepDone(step) {
  const done = /** @type {string[]} */ (pref('guide.done') ?? []);
  if (!done.includes(step)) setPref('guide.done', [...done, step]);
}

export function startGuideWatch() {
  effect(() => {
    const r = route.value;
    if (!loaded.value || !OPENED.has(r.screen)) return;
    if (!(/** @type {string[]} */ (pref('guide.done') ?? [])).includes('read')) stepDone('read');
  });
}
