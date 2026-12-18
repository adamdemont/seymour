// Websites' checks (modules redesign, December 16): whether each of your live sites answers,
// asked from this device while the Websites screen is open (when it opens, then every 15
// minutes). Nothing runs on a server and nothing is paid for. A browser may only ask another
// site in "no-cors" mode, which says that the site answered and how long it took, never what it
// answered: so Seymour says "answered", not "up", and an error page still counts as an answer.
// Results stay on this device for a week (they're about this device's view of the site).

import { signal } from '@preact/signals';

const SAVED = 'seymour.siteChecks';
export const EVERY = 15 * 60_000;
const KEEP = 7 * 86_400_000;
const WAIT = 15_000;
/** At most this many checks at once. */
const AT_ONCE = 4;

/** @typedef {{ at: number, ok: boolean, ms: number | null }} Check */

/** @returns {Record<string, Check[]>} */
function load() {
  try {
    const v = JSON.parse(localStorage.getItem(SAVED) ?? 'null');
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  } catch { /* nothing kept */ }
  return {};
}

/** Each address's checks this week, oldest first. */
export const checks = signal(load());
/** Whether a round of checks is running. */
export const checking = signal(false);

/** Only https addresses can be checked from a secure page. @param {unknown} url */
export const checkable = (url) => typeof url === 'string' && /^https:\/\/[^\s/$.?#][^\s]*$/i.test(url);

/**
 * Ask one address. A reply of any kind is an answer; a refused connection, an unknown name, a
 * bad certificate or 15 seconds of silence is not.
 * @param {string} url @param {typeof fetch} [get] @returns {Promise<Check>}
 */
export async function checkOne(url, get = fetch) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT);
  const start = performance.now();
  try {
    await get(url, { mode: 'no-cors', cache: 'no-store', credentials: 'omit', redirect: 'follow', referrerPolicy: 'no-referrer', signal: stop.signal });
    return { at: Date.now(), ok: true, ms: Math.round(performance.now() - start) };
  } catch {
    return { at: Date.now(), ok: false, ms: null };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Check every address (a few at a time) and keep the results. Nothing is asked while this
 * device is offline: every site would seem not to answer.
 * @param {string[]} urls @param {{ get?: typeof fetch, now?: number }} [o]
 */
export async function checkAll(urls, o = {}) {
  const list = [...new Set(urls.filter(checkable))];
  if (checking.value || !list.length || (typeof navigator !== 'undefined' && navigator.onLine === false)) return false;
  checking.value = true;
  try {
    /** @type {Record<string, Check>} */ const got = {};
    for (let i = 0; i < list.length; i += AT_ONCE) {
      const part = list.slice(i, i + AT_ONCE);
      const res = await Promise.all(part.map((u) => checkOne(u, o.get)));
      part.forEach((u, j) => { got[u] = res[j]; });
    }
    checks.value = kept({ ...checks.value }, got, o.now ?? Date.now(), list);
    try { localStorage.setItem(SAVED, JSON.stringify(checks.value)); } catch { /* storage full: kept for this visit */ }
    return true;
  } finally {
    checking.value = false;
  }
}

/**
 * The week's checks with the new ones added; addresses no longer checked are dropped.
 * @param {Record<string, Check[]>} was @param {Record<string, Check>} got @param {number} now @param {string[]} urls
 */
export function kept(was, got, now, urls) {
  /** @type {Record<string, Check[]>} */ const out = {};
  for (const u of urls) {
    const list = (was[u] ?? []).filter((c) => c && typeof c.at === 'number' && c.at > now - KEEP);
    if (got[u]) list.push(got[u]);
    out[u] = list;
  }
  return out;
}

/** When the newest check of any address ran. */
export const lastAt = () => Math.max(0, ...Object.values(checks.value).map((l) => l[l.length - 1]?.at ?? 0));

/**
 * One address's week: its newest check, how many answered, and the usual time to answer.
 * @param {string} url @param {Record<string, Check[]>} [all]
 */
export function summary(url, all = checks.value) {
  const list = all[url] ?? [];
  const last = list[list.length - 1] ?? null;
  const answered = list.filter((c) => c.ok);
  const times = answered.map((c) => /** @type {number} */ (c.ms)).filter((n) => typeof n === 'number').sort((a, b) => a - b);
  return {
    last, n: list.length, answered: answered.length,
    percent: list.length ? Math.round((answered.length / list.length) * 1000) / 10 : null,
    // The middle time, so one slow answer doesn't make a site look slow.
    ms: times.length ? times[Math.floor(times.length / 2)] : null,
  };
}
