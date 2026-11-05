// Notices (docs/screens.md, "Notices"): what just happened, at the bottom of the frame,
// with Undo when it can be undone (0.1.3) or Open when there's somewhere to go. Each one
// stays for the Undo period, then goes; Undo runs its function and takes it away.

import { signal } from '@preact/signals';

export const UNDO_MS = 8_000;
/** How long notices stay (0.8.17, Accessibility): as they are, three times as long, or until dismissed. */
export const lasting = signal(/** @type {'normal' | 'longer' | 'dismiss'} */ ('normal'));
const LONGER = 3;

/** @typedef {{ id: number, text: string, kind: 'ok' | 'warn' | 'danger' | 'plain', undo?: () => Promise<unknown> | unknown, href?: string, hrefLabel?: string, action?: { label: string, run: () => unknown }, until: number }} Notice */

/** @type {import('@preact/signals').Signal<Notice[]>} */
export const notices = signal([]);
let seq = 0;

/**
 * @param {string} text
 * @param {{ kind?: Notice['kind'], undo?: Notice['undo'], href?: string, hrefLabel?: string, action?: Notice['action'], ms?: number }} [opts] ms: 0 keeps it until dismissed
 */
export function notify(text, { kind = 'plain', undo, href, hrefLabel, action, ms: asked = UNDO_MS } = {}) {
  const id = (seq += 1);
  const ms = asked > 0 && lasting.value === 'dismiss' ? 0 : asked * (lasting.value === 'longer' ? LONGER : 1);
  const n = { id, text, kind, undo, href, hrefLabel, action, until: Date.now() + ms };
  notices.value = [...notices.value.slice(-2), n];
  if (ms > 0) setTimeout(() => dismiss(id), ms);
  return id;
}

export function dismiss(/** @type {number} */ id) {
  if (notices.value.some((n) => n.id === id)) notices.value = notices.value.filter((n) => n.id !== id);
}

export async function undo(/** @type {number} */ id) {
  const n = notices.value.find((x) => x.id === id);
  dismiss(id);
  if (n?.undo) await n.undo();
}
