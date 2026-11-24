// A line at the foot of the screen saying what just happened, with Undo when it can be
// taken back (screens.md, Undo). One at a time; it leaves after a few seconds, or when
// you press Undo or close it. Read out by a screen reader as it appears. With a sheet open,
// it shows inside the sheet: an open sheet covers the rest of the page and keeps it from
// being pressed (glitch hunt 2, November 24).

import { render } from 'preact';
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { Icon } from './Icon.jsx';
import { pref } from './prefs.js';

/** @typedef {{ text: string, undo?: () => unknown, label?: string, id: number }} Note */

/** The note showing, or null. */
export const note = signal(/** @type {Note | null} */ (null));
let next = 1;

/** Says what just happened; with undo, offers to take it back (or, named, to do something else: Snooze). @param {string} text @param {() => unknown} [undo] @param {string} [label] */
export function say(text, undo, label) {
  note.value = { text, undo, label, id: next++ };
}

/** The sheet on top, if one is open. */
const topSheet = () => /** @type {HTMLDialogElement | null} */ ([...document.querySelectorAll('dialog[open]')].filter((d) => d.matches(':modal')).pop() ?? null);

/** @param {{ n: Note }} props */
function Line({ n }) {
  return (
    <div class="fr-toast">
      <span>{n.text}</span>
      {n.undo && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { note.value = null; n.undo?.(); }}>{n.label ?? t('frame.undo')}</button>}
      <button type="button" class="fr-iconbtn" aria-label={t('frame.toast.close')} onClick={() => { note.value = null; }}><Icon name="close" /></button>
    </div>
  );
}

export function Toast() {
  const n = note.value;
  useEffect(() => {
    if (!n) return undefined;
    // Undo stays as long as Settings, General says (0.1.2); a plain note, four seconds.
    const timer = setTimeout(() => { if (note.value?.id === n.id) note.value = null; }, n.undo ? (Number(pref('general.undoFor')) || 8) * 1000 : 4000);
    return () => clearTimeout(timer);
  }, [n?.id]);
  // While it shows, it follows sheets opening, closing and going away (a sheet taken off the
  // page while open never loses its open attribute).
  const [, looked] = useState(0);
  const shownIn = useRef(/** @type {HTMLDialogElement | null} */ (null));
  useEffect(() => {
    if (!n) return undefined;
    const check = () => { if (topSheet() !== shownIn.current) looked((x) => x + 1); };
    const watch = new MutationObserver(check);
    watch.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    check(); // a sheet that went while this rendered
    return () => watch.disconnect();
  }, [n?.id]);
  const sheet = n ? topSheet() : null;
  shownIn.current = sheet;
  const box = useMemo(() => (sheet ? document.createElement('div') : null), [sheet]);
  const ready = useRef(false);
  // In step with the render (layout effects), so the note never shows in two places at once
  // while a sheet closes: a plain effect waits a frame to take the old one away.
  useLayoutEffect(() => {
    if (!sheet || !box) return undefined;
    if (!sheet.isConnected) { looked((x) => x + 1); return undefined; }
    box.className = 'fr-toast-wrap fr-toast-wrap--sheet';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    sheet.append(box);
    // Filled a frame after it's in place, so a screen reader hears it.
    ready.current = false;
    const frame = requestAnimationFrame(() => { ready.current = true; if (note.value) render(<Line n={note.value} />, box); });
    return () => { cancelAnimationFrame(frame); render(null, box); box.remove(); };
  }, [box]);
  useLayoutEffect(() => { if (box && ready.current) render(n ? <Line n={n} /> : null, box); });
  return (
    <div class="fr-toast-wrap" role="status" aria-live="polite">
      {n && !sheet && <Line n={n} />}
    </div>
  );
}
