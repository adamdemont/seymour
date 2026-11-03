// Seymour's own dialogs (docs/screens.md: everything that asks first): a question with
// Yes and No, or a box for a name. One at a time; the Dialog component draws the open one.
//
//   if (await ask({ title, text, yes, danger: true })) …
//   const name = await askText({ title, label, placeholder });   // null = canceled

import { signal } from '@preact/signals';

/** @typedef {{ id: number, kind: 'ask' | 'text', title: string, text?: string, yes?: string, no?: string, danger?: boolean, label?: string, placeholder?: string, value?: string, resolve: (v: any) => void }} Dialog */

/** @type {import('@preact/signals').Signal<Dialog | null>} */
export const dialog = signal(null);
let seq = 0;

/** @param {{ title: string, text?: string, yes?: string, no?: string, danger?: boolean }} q @returns {Promise<boolean>} */
export function ask(q) {
  return new Promise((resolve) => { dialog.value = { id: (seq += 1), kind: 'ask', ...q, resolve: (v) => { dialog.value = null; resolve(!!v); } }; });
}

/** @param {{ title: string, label?: string, placeholder?: string, value?: string, yes?: string }} q @returns {Promise<string | null>} */
export function askText(q) {
  return new Promise((resolve) => { dialog.value = { id: (seq += 1), kind: 'text', ...q, resolve: (v) => { dialog.value = null; resolve(typeof v === 'string' && v.trim() ? v.trim() : null); } }; });
}
