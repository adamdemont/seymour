// An add form as an overlay (the task, project and journal entry forms): opened over the
// screen, closed by its Close button, Escape, or a click outside it. Closing keeps what was
// typed (app/drafts.js); Clear empties it, and adding it does too.

import { useEffect, useRef } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { Icon } from './Icon.jsx';

/** Whether a point is between two edges. @param {number} v @param {number} lo @param {number} hi */
function inside(v, lo, hi) {
  if (v < lo) return false;
  return !(v > hi);
}

/**
 * @param {{ open: boolean, onClose: () => void, title: string, id: string, onSubmit: (e: Event) => void, onClear: () => void,
 *   submit: string, canSubmit?: boolean, busy?: boolean, children: import('preact').ComponentChildren, sized?: boolean }} props
 * sized: its fields say their own widths (a records form: app/form-smart.js), on a six-part row.
 */
export function FormSheet({ open, onClose, title, id, onSubmit, onClear, submit, canSubmit = true, busy = false, children, sized = false }) {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // Straight to the first field, not the close button (the browser's first focusable).
      /** @type {HTMLElement | null} */ (d.querySelector('input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])'))?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  // A click on the backdrop (outside the form's box) closes it; what's typed stays. Only a click
  // that also started there: a press inside that ends outside (selecting text, or a list that
  // shrinks the form as it's picked) isn't a click outside.
  const down = useRef(false);
  const beyond = (/** @type {MouseEvent} */ e) => {
    const d = ref.current;
    if (!d || e.target !== d) return false;
    const r = d.getBoundingClientRect();
    return !inside(e.clientX, r.left, r.right) || !inside(e.clientY, r.top, r.bottom);
  };
  const outside = (/** @type {MouseEvent} */ e) => {
    if (down.current && beyond(e)) onClose();
    down.current = false;
  };
  return (
    <dialog ref={ref} class="fr-sheet fr-formsheet" aria-labelledby={`${id}-title`} onClose={onClose} onCancel={onClose} onPointerDown={(e) => { down.current = beyond(e); }} onClick={outside}>
      <form class="fr-formsheet__form" onSubmit={(e) => { e.preventDefault(); if (canSubmit && !busy) onSubmit(e); }}>
        <div class="fr-sheet__head">
          <h2 class="fr-sheet__title" id={`${id}-title`}>{title}</h2>
          <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={onClose}><Icon name="close" /></button>
        </div>
        <div class={`fr-sheet__body fr-formsheet__body${sized ? ' is-sized' : ''}`}>{children}</div>
        <div class="fr-formsheet__foot">
          <button type="button" class="fr-btn fr-btn--quiet" onClick={onClear}>{t('frame.form.clear')}</button>
          <span class="fr-formsheet__grow" />
          <button type="button" class="fr-btn" onClick={onClose}>{t('frame.form.later')}</button>
          <button type="submit" class="fr-btn fr-btn--primary" disabled={!canSubmit || busy}>{submit}</button>
        </div>
      </form>
    </dialog>
  );
}

/**
 * A labeled field in a form sheet. size: its width in a records form (app/form-smart.js: s a third of
 * the row, m half, l all of it).
 * @param {{ label: import('preact').ComponentChildren, children: import('preact').ComponentChildren, wide?: boolean, hint?: string, size?: 's' | 'm' | 'l' }} props
 */
export function Field({ label, children, wide = false, hint, size }) {
  return (
    <label class={`fr-formfield${wide ? ' is-wide' : ''}${size ? ` fr-size-${size}` : ''}`}>
      <span class="fr-label">{label}</span>
      {children}
      {hint && <span class="fr-hint">{hint}</span>}
    </label>
  );
}
