// Which sections are on (Settings, Sections; the module manager). The list of those
// switched off is synced (sections.off), so a section stays off on every device. Off means
// hidden from the panel, the bottom bar, Home, Search and Saved, its sources aren't
// checked and nothing from it notifies; what's in it is kept until you delete it.

import { t } from '@core/catalog.js';
import { pref, setPref } from './prefs.js';
import { say } from './toast.jsx';
import { FIXED, TAB_BAR, contentOrder, onOnly } from './sections.js';

/** Whether a section is on. @param {string} id */
export const isOn = (id) => onOnly([id], pref('sections.off')).length === 1;

/** The content sections that are on, in your order. */
export const myContent = () => onOnly(contentOrder(pref('panel.sectionOrder')), pref('sections.off'));

/** Home to Journal, without those switched off. */
export const myFixed = () => onOnly(FIXED, pref('sections.off'));

/** The phone's bottom bar, without a section switched off. */
export const myTabBar = () => onOnly(TAB_BAR, pref('sections.off'));

/**
 * Switches a section off or on, everywhere, with Undo; switching off names first what else
 * changes (the Development Runbook: anything that relies on it is named).
 * @param {string} id @param {boolean} [on]
 */
export function switchOff(id, on = false) {
  const was = /** @type {string[]} */ (pref('sections.off') ?? []);
  const next = on ? was.filter((x) => x !== id) : [...new Set([...was, id])];
  setPref('sections.off', next);
  const section = t(`frame.section.${id}`);
  say(on ? t('frame.off.isOn', { section }) : `${t('frame.off.isOff', { section })} ${t(`frame.off.also.${id}`)}`, () => setPref('sections.off', was), t('frame.undo'));
}
