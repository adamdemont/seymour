// Which sections are on (Settings, Sections; the module manager). The list of those
// switched off is synced (sections.off), so a section stays off on every device. Off means
// hidden from the panel, the bottom bar, Home, Search and Saved, its sources aren't
// checked and nothing from it notifies; what's in it is kept until you delete it.

import { t } from '@core/catalog.js';
import { pref, setPref } from './prefs.js';
import { say } from './toast.jsx';
import { FIXED, TAB_BAR, OPT_IN, SWITCHABLE, contentOrder, onOnly } from './sections.js';

/** Whether a section is on. @param {string} id */
export const isOn = (id) => onOnly([id], pref('sections.off'), pref('sections.on')).length === 1;

/** The content sections that are on, in your order. */
export const myContent = () => onOnly(contentOrder(pref('panel.sectionOrder')), pref('sections.off'), pref('sections.on'));

/** Home to Journal, without those switched off. */
export const myFixed = () => onOnly(FIXED, pref('sections.off'), pref('sections.on'));

/** The phone's bottom bar, without a section switched off. */
export const myTabBar = () => onOnly(TAB_BAR, pref('sections.off'), pref('sections.on'));

/**
 * Switches a section off or on, everywhere, with Undo; switching off names first what else
 * changes (the Development Runbook: anything that relies on it is named).
 * @param {string} id @param {boolean} [on]
 */
export function switchOff(id, on = false) {
  // A section that starts off (OPT_IN) is on while it's in sections.on; the rest while they're not in sections.off.
  const list = OPT_IN.includes(id) ? 'sections.on' : 'sections.off';
  const was = /** @type {string[]} */ (pref(list) ?? []);
  const add = OPT_IN.includes(id) ? on : !on;
  const next = add ? [...new Set([...was, id])] : was.filter((x) => x !== id);
  setPref(list, next);
  if (OPT_IN.includes(id) && !on) setPref('sections.off', (/** @type {string[]} */ (pref('sections.off') ?? [])).filter((x) => x !== id));
  const section = t(`frame.section.${id}`);
  say(on ? t('frame.off.isOn', { section }) : `${t('frame.off.isOff', { section })} ${t(`frame.off.also.${id}`)}`, () => setPref(list, was), t('frame.undo'));
}

/**
 * Switches a module off or on with all its views (Feeds with Articles, Forums and Social),
 * everywhere, with Undo: from Modules and from the module's menu in the panel.
 * @param {string[]} parts the module's sections @param {string} name its name @param {boolean} [on]
 */
export function switchModule(parts, name, on = false) {
  const mine = parts.filter((x) => SWITCHABLE.includes(x));
  if (mine.length === 1) { switchOff(mine[0], on); return; }
  const was = /** @type {string[]} */ (pref('sections.off') ?? []);
  setPref('sections.off', on ? was.filter((x) => !mine.includes(x)) : [...new Set([...was, ...mine])]);
  say(on ? t('frame.off.isOn', { section: name }) : t('frame.off.isOff', { section: name }), () => setPref('sections.off', was), t('frame.undo'));
}
