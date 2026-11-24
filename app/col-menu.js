// A table's column headers (0.6.1, 0.6.4): right-click one (or press the menu key on it, or
// press and hold on Android) for Sort, Move left or right, Hide and Choose columns; drag one
// onto another to put it there. Which columns show, and in what order, is the table's
// columns setting on this device (articles.columns and the like). The menu itself is
// app/ColumnMenu.jsx, loaded the first time it opens.

import { signal, effect } from '@preact/signals';
import { pref, setPref } from './prefs.js';
import { route } from './router.js';

/**
 * @typedef {{ asc: boolean | null, set: (asc: boolean) => void }} ColumnSort
 * asc: how the table is sorted by this column now, or null when it isn't.
 * @typedef {{ x: number, y: number, label: string, id: string, prefKey?: string, sort?: ColumnSort }} ColumnMenuAt
 */

/** The column menu showing, or null. */
export const colMenu = signal(/** @type {ColumnMenuAt | null} */ (null));
let shownAt = '';
effect(() => { const p = route.value.path; if (p !== shownAt) { shownAt = p; colMenu.value = null; } });

/**
 * A table's columns in the order its setting keeps them, each once.
 * @template {[string, ...any[]]} C
 * @param {string[]} chosen the setting's ids, in order
 * @param {readonly C[]} all every column the table has
 * @returns {C[]}
 */
export function orderedCols(chosen, all) {
  const seen = new Set();
  /** @type {C[]} */ const out = [];
  for (const id of chosen) {
    const c = all.find((x) => x[0] === id);
    if (c && !seen.has(id)) { seen.add(id); out.push(c); }
  }
  return out;
}

/** The setting's list with one column moved before or after another. @param {string[]} list @param {string} id @param {string} to @param {boolean} after */
export function moved(list, id, to, after) {
  if (id === to || !list.includes(id) || !list.includes(to)) return list;
  const rest = list.filter((x) => x !== id);
  const at = rest.indexOf(to) + (after ? 1 : 0);
  return [...rest.slice(0, at), id, ...rest.slice(at)];
}

/**
 * The setting's list with a column shown again: after the nearest column before it in the
 * table's own order that's showing, so it lands where it belongs even after moves.
 * @param {string[]} list @param {string} id @param {string[]} all the table's own order
 */
export function shownWith(list, id, all) {
  if (list.includes(id)) return list;
  const before = all.slice(0, all.indexOf(id)).reverse().find((x) => list.includes(x));
  const at = before ? list.indexOf(before) + 1 : 0;
  return [...list.slice(0, at), id, ...list.slice(at)];
}

const DRAG = 'text/x-seymour-column';

/**
 * What a header cell needs for its menu and, when the column can move, for dragging. The
 * first column (what each row is) has a menu for sorting only.
 * @param {{ id: string, prefKey?: string, sort?: ColumnSort }} props
 */
export function colHead({ id, prefKey, sort }) {
  const movable = Boolean(prefKey);
  /** @param {HTMLElement} th @param {number} [x] @param {number} [y] */
  const show = (th, x, y) => {
    const r = th.getBoundingClientRect();
    colMenu.value = { x: x ?? r.left, y: y ?? r.bottom, label: th.textContent?.trim() ?? '', id, prefKey, sort };
  };
  return {
    'data-col': id,
    /** @param {MouseEvent} e */
    onContextMenu: (e) => {
      if (e.shiftKey) return; // Shift+right-click keeps the browser's own menu
      e.preventDefault();
      // From the keyboard's menu key the point is 0, 0: under the header instead.
      const keyboard = e.clientX === 0 && e.clientY === 0;
      show(/** @type {HTMLElement} */ (e.currentTarget), keyboard ? undefined : e.clientX, keyboard ? undefined : e.clientY);
    },
    // The menu key and Shift+F10 themselves, for browsers that don't turn them into a contextmenu event (Firefox, some keyboards).
    /** @param {KeyboardEvent} e */
    onKeyDown: (e) => {
      if (e.key !== 'ContextMenu' && !(e.key === 'F10' && e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey)) return;
      e.preventDefault();
      show(/** @type {HTMLElement} */ (e.currentTarget));
    },
    ...(movable ? {
      draggable: true,
      /** @param {DragEvent} e */
      onDragStart: (e) => { e.dataTransfer?.setData(DRAG, id); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'; },
      /** @param {DragEvent} e */
      onDragOver: (e) => { if (e.dataTransfer?.types.includes(DRAG)) e.preventDefault(); },
      /** @param {DragEvent} e */
      onDrop: (e) => {
        const from = e.dataTransfer?.getData(DRAG);
        if (!from || !prefKey) return;
        e.preventDefault();
        const r = /** @type {HTMLElement} */ (e.currentTarget).getBoundingClientRect();
        const after = e.clientX > r.left + r.width / 2;
        setPref(prefKey, moved(/** @type {string[]} */ (pref(prefKey)), from, id, after));
      },
    } : {}),
  };
}
