// Has an outside list really been read, and when? "None found" is only true after a check, so an answer asks here first.
import { asDay, clock, nice, niceTime } from './dates.js';

/** When every subject of these automatic checks was last read without trouble, or null when one never was. jobs: ids from live/jobs.js. */
export function checkedAt(store, jobs, keys = null) {
  let log; try { log = JSON.parse(store.one('Settings', { SettingKey: 'live-checked' })?.SettingValue ?? '{}'); } catch { log = {}; }
  const at = []; for (const id of jobs) { const l = Object.entries(log).filter(([k, x]) => k.startsWith(`${id}|`) && x.ok); const got = keys ? keys.map((k) => log[`${id}|${k}`]).filter((x) => x?.ok) : l.map(([, x]) => x); if (!got.length || (keys && got.length < keys.length)) return null; at.push(Math.min(...got.map((x) => x.at))); }
  return at.length ? Math.min(...at) : null;
}
/** "No open recalls found on December 25", or "Not checked yet". */
export const noneFound = (store, what, jobs, keys = null) => { const at = checkedAt(store, jobs, keys); return at ? `No ${what} found on ${nice(asDay(at))}` : 'Not checked yet'; };
/** The same for what changes by the hour: "No warnings as of 3:10 PM". */
export const noneAsOf = (store, what, jobs, keys = null) => { const at = checkedAt(store, jobs, keys); return at ? `No ${what} as of ${asDay(at) === asDay(clock.now()) ? '' : `${nice(asDay(at))}, `}${niceTime(at)}` : 'Not checked yet'; };
