// Needs attention (0.4.6, 0.15.1): the sources that need you on this device, less the ones
// you snoozed; sync's problems that need you (R14 step 5); and, for a library that
// doesn't sync, a reminder after 30 days without a backup; and what two devices changed at
// once (R16). The status line, the panel and
// the screen all read it from here.

import { useQuery } from './library.js';
import { pref, setPref } from './prefs.js';
import { useClashes } from './Clashes.jsx';

const WEEK = 7 * 86_400_000;
const MONTH = 30 * 86_400_000;
/** Sync's problems that need you: a passing failure to reach the cloud waits until it's lasted a day (it's an Error then). */
const SYNC_SHOWN = new Set(['sync.signed-out', 'sync.full', 'sync.locked', 'sync.removed', 'sync.gone', 'sync.newer-version', 'sync.unreachable']);

/**
 * What needs you: sources with problems (less the ones snoozed), and events you're going to
 * that their calendar moved, canceled or took online since you last looked (7.2.4).
 * @returns {{ open: any[], snoozed: { key: string, name: string, until: number }[], events: any[], sync: { id: number, code: string, level: string, at: number, params: any }[], backupDue: boolean, lastBackup: number, clashes: import('./Clashes.jsx').Clash[], count: number }}
 */
export function useAttention() {
  const rows = /** @type {any[]} */ (useQuery('frame.needsAttention').result.value ?? []);
  const problems = /** @type {any[]} */ (useQuery('attention.sync').result.value ?? []);
  const backup = /** @type {any} */ (useQuery('backup.status').result.value);
  const events = /** @type {any[]} */ (useQuery('events.changed', { now: Math.floor(Date.now() / 3_600_000) * 3_600_000 }).result.value ?? []);
  const clashes = useClashes(); // changed on two devices (R16)
  const snoozes = /** @type {Record<string, number>} */ (pref('attention.snoozed') ?? {});
  const now = Date.now();
  const open = rows.filter((r) => !(snoozes[r.key] > now));
  const snoozed = rows.filter((r) => snoozes[r.key] > now).map((r) => ({ key: r.key, name: r.name, until: snoozes[r.key] }));
  const sync = problems.filter((p) => SYNC_SHOWN.has(p.code) && (p.code !== 'sync.unreachable' || p.level === 'Error'))
    .map((p) => { let params = {}; try { params = JSON.parse(p.params ?? '{}') ?? {}; } catch { /* none */ } return { ...p, params }; });
  // No backup in 30 days, for a library only this device has (one that syncs has the cloud's copy).
  const last = Number(backup?.lastBackup) || 0;
  const since = last || Number(backup?.since) || 0;
  const backupDue = Boolean(backup) && !backup.folder && since > 0 && now - since > MONTH && !(snoozes.backup > now);
  return { open, snoozed, events, sync, backupDue, lastBackup: last, clashes, count: open.length + events.length + sync.length + clashes.length + (backupDue ? 1 : 0) };
}

/** Snoozes a source's problem (or the backup reminder, key "backup") for a week, or brings it back. @param {string} key @param {boolean} on */
export function snooze(key, on = true) {
  const now = Date.now();
  /** @type {Record<string, number>} */ const next = {};
  for (const [k, until] of Object.entries(pref('attention.snoozed') ?? {})) if (until > now && k !== key) next[k] = until;
  if (on) next[key] = now + WEEK;
  return setPref('attention.snoozed', next);
}
