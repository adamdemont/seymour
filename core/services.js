// Outside services (0.11; docs/screens.md, "Connections"): the core's own (the image proxy,
// oEmbed) and the ones each module that's on adds (core/modules.js, ConnectionPlug). For
// each, whether Seymour may use it right now: switched on in Connections, not paused by
// Seymour's server (0.11.3), and, for one that needs a key, with Seymour's ready on the
// relay or your own on this device (0.11.2).
//
// Your own keys are kept in the device's encrypted store (security/secrets.js), the one
// the cloud sign-ins use, under `ownkey:<service>`: encrypted under this device's key,
// never in the library, the cloud folder, a backup, a settings file or a log, so they
// never sync. Each device has its own; the screens show only the last four characters.

import { signal, effect } from '@preact/signals';
import { t } from './catalog.js';
import { setting } from './settings.js';
import { allModules, registeredModules } from './modules.js';
import { relayInfo, relayConfig, serviceReady } from './relay-config.js';
import { library } from './library.js';
import { notify } from './notices.js';
import { timeOfDay } from './time.js';

/** @typedef {import('./modules.js').ConnectionPlug} ConnectionPlug */
/** @typedef {{ key: string, secret?: string, savedAt: number }} OwnKey */

const coreTest = (/** @type {'imageProxy' | 'oembed'} */ name) => () => import('./connection-tests.js').then((m) => ({ default: m.TESTS[name] }));

/** The core's own outside services. @type {ConnectionPlug[]} */
export const CORE_CONNECTIONS = [
  { id: 'imageProxy', name: () => t('connection.imageProxy'), about: () => t('connection.imageProxy.about'), paused: () => t('connection.imageProxy.paused'), setting: 'image_proxy', test: coreTest('imageProxy') },
  { id: 'oembed', name: () => t('connection.oembed'), about: () => t('connection.oembed.about'), paused: () => t('connection.oembed.paused'), setting: 'oembed', test: coreTest('oembed') },
];

/** Every outside service in use: the core's, then those of the modules that are on. */
export const connections = () => [...CORE_CONNECTIONS, ...allModules().flatMap((m) => m.connections ?? [])];
const everyConnection = () => [...CORE_CONNECTIONS, ...registeredModules().flatMap((m) => m.connections ?? [])];
export const connectionOf = (/** @type {string} */ id) => everyConnection().find((c) => c.id === id) ?? null;

/**
 * Whether Seymour's server has paused a service for everyone, and why: down, closed or
 * over its limit (relay/src/paused.js), with when it ends if it says. Reading it in a
 * component redraws it when that changes.
 * @returns {{ state: 'down' | 'closed' | 'limit', until: number | null } | null}
 */
export function pausedNow(/** @type {string} */ id) {
  const p = relayInfo.value?.paused?.[id];
  if (!p || typeof p !== 'object' || !['down', 'closed', 'limit'].includes(p.state)) return null;
  const until = typeof p.until === 'number' ? p.until : null;
  if (until !== null && until <= Date.now()) return null;
  return { state: p.state, until };
}

/** Whether a service is switched on in Connections (one with no switch always is). */
export function switchedOn(/** @type {string} */ id) {
  const c = connectionOf(id);
  return !c?.setting || setting(c.setting) !== false;
}

/** Whether images go through the relay (0.4.21): the setting, unless Seymour has paused the image proxy. */
export const imageProxyOn = () => setting('image_proxy') !== false && !pausedNow('imageProxy');

/**
 * Whether Seymour may use a service now: ok, off (switched off), paused (by Seymour's
 * server; over its limit, your own key still works) or notSetUp (needs a key, and neither
 * Seymour's nor yours is there).
 * @param {string} id
 * @returns {Promise<'ok' | 'off' | 'paused' | 'notSetUp'>}
 */
export async function serviceState(id) {
  if (!switchedOn(id)) return 'off';
  await relayConfig();
  const c = connectionOf(id);
  const own = c?.ownKey ? await ownKey(id) : null;
  const p = pausedNow(id);
  if (p && !(p.state === 'limit' && own)) return 'paused';
  if (c?.keyed && !own && !(await serviceReady(id))) return 'notSetUp';
  return 'ok';
}

export const serviceUsable = async (/** @type {string} */ id) => (await serviceState(id)) === 'ok';

/* ------------------------------------------------------------------ your own keys (0.11.2) */

const PREFIX = 'ownkey:';
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('seymour-keys') : null;
// In Node (the tests) it mustn't keep the process waiting.
/** @type {any} */ (channel)?.unref?.();

/** Which services have your own key on this device, with its last four characters, for the screens. */
export const ownKeys = signal(/** @type {Record<string, { last: string, savedAt: number }>} */ ({}));

/** @type {Promise<any> | null} */ let store = null;
const secrets = () => (store ??= import('../security/secrets.js').then((m) => m.openSecrets()));
/** @type {Map<string, Promise<OwnKey | null>>} */ const cache = new Map();

const usable = (/** @type {any} */ v) => (v && typeof v.key === 'string' && v.key ? /** @type {OwnKey} */ (v) : null);

/** Your own key for a service, from the encrypted store, or null. */
export function ownKey(/** @type {string} */ id) {
  let p = cache.get(id);
  if (!p) {
    p = secrets().then((s) => s.get(PREFIX + id)).then(usable, () => null);
    cache.set(id, p);
  }
  return p;
}

/** "••••••••a1B2": all a screen ever shows of a key. */
export const masked = (/** @type {string} */ key) => `${'•'.repeat(8)}${String(key).slice(-4)}`;

/** Reads which services have a key, for the screens, and again when another tab changes one. */
export async function loadOwnKeys() {
  /** @type {Record<string, { last: string, savedAt: number }>} */ const found = {};
  for (const c of everyConnection().filter((x) => x.ownKey)) {
    const k = await ownKey(c.id);
    if (k) found[c.id] = { last: k.key.slice(-4), savedAt: k.savedAt };
  }
  ownKeys.value = found;
  return found;
}
if (channel) channel.onmessage = () => { cache.clear(); loadOwnKeys(); };

/**
 * Keeps your own key (and secret) for a service on this device, encrypted.
 * @param {string} id
 * @param {{ key: string, secret?: string }} value
 */
export async function saveOwnKey(id, { key, secret }) {
  const k = String(key ?? '').trim();
  if (!k) throw new Error('a key is needed');
  /** @type {OwnKey} */ const v = { key: k, savedAt: Date.now() };
  if (secret != null && String(secret).trim()) v.secret = String(secret).trim();
  await (await secrets()).set(PREFIX + id, v);
  cache.delete(id);
  channel?.postMessage('changed');
  await loadOwnKeys();
}

/** Forgets your own key for a service on this device. */
export async function removeOwnKey(/** @type {string} */ id) {
  await (await secrets()).delete(PREFIX + id);
  cache.delete(id);
  channel?.postMessage('changed');
  await loadOwnKeys();
}

/* ------------------------------------------------------------------ pauses everywhere (0.11.3) */

const SEEN = 'seymour.paused';

/** The pauses this device has already given a notice for, so one isn't repeated at every start. */
function seenPauses() {
  try { return /** @type {Record<string, string>} */ (JSON.parse(localStorage.getItem(SEEN) ?? '{}') ?? {}); } catch { return {}; }
}

/**
 * When Seymour's server pauses a service that's in use, every tab says so once with a
 * plain notice, and the tab in charge records it in Logs (connection.paused, under Worked
 * around), which ends by itself when the pause does. Nothing else is needed: the parts
 * that use a service ask serviceState() before each request.
 */
export function startPauseWatch() {
  if (!library) return;
  /** @type {Set<string>} */ const cleared = new Set();
  /** @type {Map<string, string>} the pause each service's problem was last recorded for, by this tab in charge */
  const logged = new Map();
  effect(() => {
    const info = relayInfo.value;
    const s = library.state.value;
    const leader = s.role === 'leader' && s.open;
    if (!info || !Object.keys(info).length) return;
    const seen = seenPauses();
    const own = ownKeys.value;
    for (const c of connections()) {
      const p = pausedNow(c.id);
      // Over the shared limit, your own key carries on, so nothing is paused for you.
      if (p && switchedOn(c.id) && !(p.state === 'limit' && own[c.id])) {
        cleared.delete(c.id);
        const mark = `${p.state} ${p.until ?? ''}`;
        const why = t(`connection.why.${p.state}`);
        if (seen[c.id] !== mark) {
          seen[c.id] = mark;
          try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch { /* private window */ }
          notify(t('connection.pausedNotice', { service: c.name(), why }), { kind: 'warn', ms: 0, href: `/settings/connections#${c.id}`, hrefLabel: t('connection.open') });
        }
        const paused = c.paused?.() ?? c.name();
        // Recorded once per pause by the tab in charge, not at every answer from the relay.
        if (!leader) logged.delete(c.id);
        else if (logged.get(c.id) !== mark) {
          logged.set(c.id, mark);
          // A used-up shared allowance with a key of your own to offer is the problem the
          // service's own requests report (connection.shared-limit), so it's one problem.
          if (p.state === 'limit' && c.ownKey) library.logProblem('connection.shared-limit', { service: c.name(), time: p.until ? timeOfDay(p.until) : t('connection.later'), paused }, { about: c.id }).catch(() => {});
          else library.logProblem('connection.paused', { service: c.name(), why, ...(p.until ? { time: timeOfDay(p.until) } : {}) }, { about: c.id }).catch(() => {});
        }
      } else if (leader && !cleared.has(c.id)) {
        cleared.add(c.id);
        logged.delete(c.id);
        if (seen[c.id]) { delete seen[c.id]; try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch { /* private window */ } }
        library.logClear('connection-unpaused', { about: c.id }).catch(() => {});
      }
    }
  });
}
