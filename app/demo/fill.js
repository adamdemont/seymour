// Fills the demo library (app/demo-mode.js, docs/demo.md) once it's open: the core rows the first
// time, then every tab of every module that has no rows yet, which after an update means only what
// the update added. Settings in the demo library say setup is done and every module is on, so there's
// nothing to do before exploring. The person's own library is never open while this runs.

import { library } from '../library.js';
import { pref, setPref, loaded } from '../prefs.js';
import { demoFilling } from '../demo-mode.js';
import { OPT_IN } from '../sections.js';
import { coreChanges } from './core.js';
import { fillTabs } from './build.js';
import { refreshEventDates } from '../event-dates.js';

/**
 * Bumped when the sample data changes as a whole (2: the hand-picked rows of December 20), so a demo
 * library made before starts over with the new rows instead of keeping the old ones beside them.
 */
export const CORE_VERSION = 2;

const until = (/** @type {() => boolean} */ ok) => new Promise((done) => { const t = setInterval(() => { if (ok()) { clearInterval(t); done(undefined); } }, 100); });

/** What the last fill did, for the browser test (window.seymour.demo). @type {{ filled: string[], missing: { tab: string, why: string }[], plain?: string[] } | null} */
export let lastFill = null;

/** Fills what's missing. @param {{ force?: boolean }} [o] */
export async function fillDemo({ force = false } = {}) {
  await until(() => Boolean(library.state.value?.open) && loaded.value);
  if (!force && pref('demo.filled') === String(__BUILT_AT__)) { lastFill = { filled: [], missing: [] }; return lastFill; }
  // A demo made with older sample data: it's all made up, so it starts over (as Start over does).
  const had = pref('demo.core');
  if (had != null && had !== CORE_VERSION) { await library.clearSynced(); await until(() => pref('demo.core') == null); }
  demoFilling.value = { done: 0, total: 1 };
  let coreError = '';
  try {
    const now = Date.now();
    if (pref('demo.core') !== CORE_VERSION) {
      const d = new Date(now);
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      // The core rows; if one can't be made, the modules still fill (and the browser test says what failed).
      try {
        /** @type {{ episodes?: string[] }} */ const kept = {};
        const changes = await coreChanges(now, today, kept);
        for (let i = 0; i < changes.length; i += 200) await library.change(changes.slice(i, i + 200));
        // Two episodes shown as downloaded (Podcasts, Downloads): rows only, nothing fetched; playing one streams its address as usual.
        const sizes = [38_412_288, 27_262_976];
        await library.offline((kept.episodes ?? []).slice(0, 2).map((item, i) => ({ o: 'put', item, kind: 'Audio', v: { Reason: 'You', Status: 'Done', ContentType: 'audio/mpeg', Bytes: sizes[i], TotalBytes: sizes[i], CompletedAt: now - (i + 1) * 3_600_000 } })));
      } catch (e) { coreError = String(/** @type {any} */ (e)?.message ?? e); console.warn('Demo mode, core rows:', coreError); }
      await setPref('setup.done', true);
      await setPref('sections.on', [...new Set([...(pref('sections.on') ?? []), ...OPT_IN])]);
      await setPref('civic.where', { state: 'OH', district: '3' });
      await setPref('demo.core', CORE_VERSION);
    }
    const tabs = await fillTabs(library, { now, progress: (done, total) => { demoFilling.value = { done, total }; } });
    lastFill = { ...tabs, missing: [...(coreError ? [{ tab: 'core', why: coreError }] : []), ...tabs.missing] };
    // The dates events happen on, which this device works out (Calendar, Coming up, Sports).
    await refreshEventDates().catch(() => {});
    if (lastFill.missing.length) console.warn('Demo mode: tabs left empty', lastFill.missing);
    await setPref('demo.filled', String(__BUILT_AT__));
    return lastFill;
  } catch (e) {
    lastFill = { filled: [], missing: [{ tab: 'all', why: String(/** @type {any} */ (e)?.message ?? e) }] };
    throw e;
  } finally {
    demoFilling.value = null;
  }
}

/** Starts the demo over: everything in the demo library goes, then it fills again. */
export async function resetDemo() {
  await library.clearSynced();
  await until(() => pref('demo.core') == null);
  return fillDemo({ force: true });
}
