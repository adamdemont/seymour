// Switching modules on and off (0.13.1; docs/architecture.md, "Switching a module off").
// The modules that are off are the synced modules_off setting, so a module switched off
// on one device is off on every one; the registry (core/modules.js) follows it, and with
// it the module's sidebar entries, settings sections, Add sources, platforms and parts,
// and the checker skips its feeds. Nothing of its data is deleted: switched back on,
// everything is as it was.

import { effect } from '@preact/signals';
import { setting, setSetting } from './settings.js';
import { modulesOff, offFrom, dependentsOf, reliedOnBy, registeredModules } from './modules.js';
import { ask } from './dialog.js';
import { t } from './catalog.js';
import { notify } from './notices.js';

/** A module's name, from its catalog. @param {import('./modules.js').Module} m */
export const moduleName = (m) => m.label?.() ?? m.name;

const same = (/** @type {ReadonlySet<string>} */ a, /** @type {ReadonlySet<string>} */ b) => a.size === b.size && [...a].every((x) => b.has(x));

/** Keeps the registry in step with the setting, in every tab, from the first read of the library. */
export function startModuleSwitch() {
  effect(() => {
    const next = offFrom(setting('modules_off'));
    if (!same(next, modulesOff.peek())) modulesOff.value = next;
  });
}

/** Names in a list: "Podcasts", "Podcasts and Video", "A, B and C". */
const names = (/** @type {string[]} */ list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} ${t('modules.and')} ${list.at(-1)}`);

/**
 * Switches a module on or off. Modules that rely on it are named first, and go off with
 * it; one that relies on modules that are off brings them back on with it. Resolves to
 * whether anything changed (the question can be answered No).
 * @param {string} id
 * @param {boolean} on
 */
export async function switchModule(id, on) {
  const m = registeredModules().find((x) => x.id === id);
  if (!m || m.base) return false;
  const off = new Set(modulesOff.value);
  if (on === !off.has(id)) return false;
  /** @type {import('./modules.js').Module[]} */ let with_ = [];
  if (!on) {
    with_ = dependentsOf(id).filter((d) => !off.has(d.id));
    if (with_.length && !(await ask({ title: t('modules.offTitle', { name: moduleName(m) }), text: t('modules.offWith', { name: moduleName(m), others: names(with_.map(moduleName)), n: with_.length }), yes: t('modules.offAll', { n: with_.length + 1 }) }))) return false;
    off.add(id);
    for (const d of with_) off.add(d.id);
  } else {
    with_ = reliedOnBy(id).filter((d) => off.has(d.id));
    if (with_.length && !(await ask({ title: t('modules.onTitle', { name: moduleName(m) }), text: t('modules.onWith', { name: moduleName(m), others: names(with_.map(moduleName)), n: with_.length }), yes: t('modules.onAll', { n: with_.length + 1 }) }))) return false;
    off.delete(id);
    for (const d of with_) off.delete(d.id);
  }
  await setSetting('modules_off', [...off].sort());
  const all = names([m, ...with_].map(moduleName));
  notify(t(`modules.switched${on ? 'On' : 'Off'}`, { names: all }), { kind: 'ok' });
  return true;
}
