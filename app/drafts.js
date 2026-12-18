// What you've typed into an add form (a task, a project, a journal entry), kept until you
// add it or press Clear: closing the form, by a click outside it or Escape, keeps it, and
// so does reloading Seymour. On this device only, in its own storage; never synced.

import { signal } from '@preact/signals';

const PREFIX = 'seymour-draft:';
/** @type {Map<string, import('@preact/signals').Signal<Record<string, any>>>} */ const drafts = new Map();

/** A form's draft, as a signal of its fields. @param {string} name */
export function draftOf(name) {
  let d = drafts.get(name);
  if (!d) {
    let kept = {};
    try { kept = JSON.parse(localStorage.getItem(PREFIX + name) ?? '{}') ?? {}; } catch { /* none kept */ }
    d = signal(/** @type {Record<string, any>} */ (kept));
    drafts.set(name, d);
  }
  return d;
}

/** Changes some of a draft's fields, and keeps them. @param {string} name @param {Record<string, any>} fields */
export function setDraft(name, fields) {
  const d = draftOf(name);
  d.value = { ...d.value, ...fields };
  try { localStorage.setItem(PREFIX + name, JSON.stringify(d.value)); } catch { /* kept for this visit */ }
}

/** Replaces a draft with these fields, and keeps them (none: empties it). @param {string} name @param {Record<string, any>} fields */
export function keepDraft(name, fields) {
  if (!Object.keys(fields).length) { clearDraft(name); return; }
  draftOf(name).value = fields;
  try { localStorage.setItem(PREFIX + name, JSON.stringify(fields)); } catch { /* kept for this visit */ }
}

/** Empties a draft: Clear, or once it's been added. @param {string} name */
export function clearDraft(name) {
  draftOf(name).value = {};
  try { localStorage.removeItem(PREFIX + name); } catch { /* nothing kept */ }
}

/** Whether a draft holds anything typed. @param {string} name */
export const hasDraft = (name) => Object.values(draftOf(name).value).some((v) => (Array.isArray(v) ? v.length : v !== '' && v != null && v !== false));
