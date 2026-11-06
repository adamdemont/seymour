// Use recommended settings and Reset to defaults (0.10.4; General settings). Seymour's
// recommended settings are its defaults, the Requirements tab's (0.10.3): a setting with
// no value of yours reads as its default (docs/data-model.md, "Settings"). So both take
// your values away, each after asking, with Undo:
//
//   Use recommended settings  every setting on the Settings screen goes back to what
//                             Seymour recommends; how you've arranged things (columns,
//                             layouts per type, the dashboard's widgets, the reader's
//                             width) and which modules are on stay as they are.
//   Reset to defaults         every setting you've changed goes, those too.
//
// Neither touches what the app keeps for itself (setup done, the episode in the player,
// protected storage asked for: SettingDef.kept). Synced settings are reset in the library,
// as JSON null (sync/spec.js: a setting is never deleted), so every device follows; this
// device's own settings are reset on this device.

import { library } from './library.js';
import { allSettings, isDevice, definition } from './settings.js';

/** @typedef {import('./settings.js').SettingDef} SettingDef */
/** @typedef {{ key: string, value: unknown, device: boolean }} Override */

/** Which settings each one puts back. */
export const SCOPES = {
  recommended: (/** @type {SettingDef} */ d) => !d.hidden && !d.kept,
  defaults: (/** @type {SettingDef} */ d) => !d.kept,
};

/** Whether a stored value is the setting's default already (a number may be stored as text). */
export function isDefault(/** @type {SettingDef} */ d, /** @type {unknown} */ v) {
  if (v === null || v === undefined) return true;
  if (d.type === 'json') return JSON.stringify(v) === JSON.stringify(d.fallback);
  return String(v) === String(d.fallback);
}

/**
 * Your values for the settings in a scope that differ from Seymour's, where they're kept.
 * @param {'recommended' | 'defaults'} scope
 * @param {{ key: string, value: string, device: number }[]} rows the library's settings (settings.all)
 * @returns {Override[]}
 */
export function overridesIn(scope, rows) {
  const defs = new Map(allSettings().filter(SCOPES[scope]).map((d) => [d.key, d]));
  /** @type {Override[]} */ const out = [];
  for (const r of rows) {
    const d = defs.get(r.key);
    if (!d || Boolean(r.device) !== Boolean(isDevice(d))) continue;
    let value;
    try { value = JSON.parse(r.value); } catch { continue; }
    if (!isDefault(d, value)) out.push({ key: r.key, value, device: Boolean(r.device) });
  }
  return out;
}

/** What's about to change, for the question asked first. */
export async function pending(/** @type {'recommended' | 'defaults'} */ scope) {
  return overridesIn(scope, await library.query('settings.all'));
}

/**
 * Writes values back where each setting lives: null takes yours away.
 * @param {Override[]} list
 * @param {(o: Override) => unknown} valueOf
 */
async function write(list, valueOf) {
  const synced = list.filter((o) => !o.device);
  const own = list.filter((o) => o.device);
  if (synced.length) await library.change(synced.map((o) => ({ o: /** @type {const} */ ('set'), t: 'Settings', k: o.key, v: { SettingValue: JSON.stringify(valueOf(o)) } })));
  if (own.length) await library.deviceWrite(own.map((o) => ({ table: 'DeviceSettings', key: o.key, values: { value: valueOf(o) } })));
  // What a change does to what's already in the library (SettingDef.changed): null is the default.
  for (const o of list) {
    const def = definition(o.key);
    if (def?.changed) await def.changed(valueOf(o) ?? def.fallback).catch((e) => console.error(`after changing ${o.key}`, e));
  }
}

/**
 * Takes your values away for a scope. Resolves to what it changed, and how to undo it.
 * @param {'recommended' | 'defaults'} scope
 */
export async function putBack(scope) {
  const list = await pending(scope);
  if (list.length) await write(list, () => null);
  return { changed: list, undo: () => write(list, (o) => o.value) };
}
