// The modules you opened last (layout pass, December 20): Go anywhere offers them before you type,
// and the panel lists them under Today, so getting back is one click (recognition, not recall).
// Kept on this device only, never synced; nothing is kept while history is paused (Settings, Privacy).

import { signal } from '@preact/signals';
import { pref } from './prefs.js';

const KEY = 'seymour.recent';
const MOST = 6;

function read() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, MOST) : [];
  } catch { return []; }
}

/** Section ids, most recent first. */
export const recent = signal(/** @type {string[]} */ (typeof localStorage === 'undefined' ? [] : read()));

/** Notes that a module's section was opened. @param {string | null} section */
export function noteVisit(section) {
  if (!section || pref('privacy.pauseHistory')) return;
  if (recent.value[0] === section) return;
  const next = [section, ...recent.value.filter((x) => x !== section)].slice(0, MOST);
  recent.value = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private window: kept for this visit only */ }
}

/** Forgets them (Settings, Privacy, Clear history). */
export function clearRecent() {
  recent.value = [];
  try { localStorage.removeItem(KEY); } catch { /* nothing kept */ }
}
