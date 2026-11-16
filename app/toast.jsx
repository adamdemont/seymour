// A line at the foot of the screen saying what just happened, with Undo when it can be
// taken back (screens.md, Undo). One at a time; it leaves after a few seconds, or when
// you press Undo or close it. Read out by a screen reader as it appears.

import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { Icon } from './Icon.jsx';

/** @typedef {{ text: string, undo?: () => unknown, label?: string, id: number }} Note */

/** The note showing, or null. */
export const note = signal(/** @type {Note | null} */ (null));
let next = 1;

/** Says what just happened; with undo, offers to take it back (or, named, to do something else: Snooze). @param {string} text @param {() => unknown} [undo] @param {string} [label] */
export function say(text, undo, label) {
  note.value = { text, undo, label, id: next++ };
}

export function Toast() {
  const n = note.value;
  useEffect(() => {
    if (!n) return undefined;
    const timer = setTimeout(() => { if (note.value?.id === n.id) note.value = null; }, n.undo ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [n?.id]);
  return (
    <div class="fr-toast-wrap" role="status" aria-live="polite">
      {n && (
        <div class="fr-toast">
          <span>{n.text}</span>
          {n.undo && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { note.value = null; n.undo?.(); }}>{n.label ?? t('frame.undo')}</button>}
          <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={() => { note.value = null; }}><Icon name="close" /></button>
        </div>
      )}
    </div>
  );
}
