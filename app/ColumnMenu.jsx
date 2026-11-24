// A column header's menu (0.6.4; app/col-menu.js): Sort ascending or descending, Move left
// or right, Hide this column (with Undo) and Choose columns, which opens the table's own
// Columns list. Loaded the first time a header is right-clicked.

import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useWords } from './words.js';
import { pref, setPref } from './prefs.js';
import { say } from './toast.jsx';
import { colMenu, moved } from './col-menu.js';

/** The menu's buttons, moved between with the arrow keys. @param {KeyboardEvent} e */
function arrows(e) {
  const items = /** @type {HTMLElement[]} */ ([...(/** @type {HTMLElement} */ (e.currentTarget)).querySelectorAll('[role^="menuitem"]:not([disabled])')]);
  const at = items.indexOf(/** @type {HTMLElement} */ (document.activeElement));
  const to = e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowUp' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : null;
  if (to == null) return;
  e.preventDefault();
  items[(to + items.length) % items.length]?.focus();
}

export function ColumnMenu() {
  const words = useWords('menus');
  const m = colMenu.value;
  const ref = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [at, setAt] = useState({ left: 0, top: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !m) return;
    const r = el.getBoundingClientRect();
    setAt({ left: Math.max(8, Math.min(m.x, innerWidth - r.width - 8)), top: Math.max(8, Math.min(m.y, innerHeight - r.height - 8)) });
    /** @type {HTMLElement | null} */ (el.querySelector('[role^="menuitem"]:not([disabled])'))?.focus();
  }, [m, words]);
  if (!m || !words) return null;
  const header = /** @type {HTMLElement | null} */ (document.querySelector(`th[data-col="${CSS.escape(m.id)}"]`));
  const close = (/** @type {boolean} */ back = true) => { colMenu.value = null; if (back) header?.querySelector('button')?.focus(); };
  const run = (/** @type {() => unknown} */ f, back = true) => () => { close(back); f(); };
  const list = m.prefKey ? /** @type {string[]} */ (pref(m.prefKey)) : [];
  const i = list.indexOf(m.id);
  const step = (/** @type {number} */ by) => { if (m.prefKey) setPref(m.prefKey, moved(list, m.id, list[i + by], by > 0)); };
  const hide = () => {
    if (!m.prefKey) return;
    const key = m.prefKey;
    setPref(key, list.filter((x) => x !== m.id));
    say(t('frame.menu.col.hidden', { name: m.label }), () => setPref(key, list), t('frame.undo'));
  };
  const choose = () => {
    const box = /** @type {HTMLDetailsElement | null} */ (document.querySelector('details[data-columns-menu]'));
    if (!box) return;
    box.open = true;
    /** @type {HTMLElement | null} */ (box.querySelector('input'))?.focus();
  };
  /** @param {string} words @param {() => unknown} f @param {{ on?: boolean, off?: boolean, back?: boolean }} [o] */
  const item = (words, f, o = {}) => (
    <button key={words} type="button" role={o.on == null ? 'menuitem' : 'menuitemradio'} aria-checked={o.on == null ? undefined : o.on} disabled={o.off}
      class="fr-rowmenu__item" onClick={run(f, o.back ?? true)}>{words}</button>
  );
  const s = m.sort;
  return (
    <>
      <div class="fr-rowmenu__away" onClick={() => close()} onContextMenu={(e) => { e.preventDefault(); close(); }} />
      <div ref={ref} class="fr-rowmenu fr-colmenu" role="menu" aria-label={t('frame.menu.col.title', { name: m.label })} style={{ left: `${at.left}px`, top: `${at.top}px` }}
        onKeyDown={(e) => { if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close(); } else arrows(e); }}>
        <p class="fr-rowmenu__head" aria-hidden="true">{m.label}</p>
        {s && item(t('frame.menu.col.asc'), () => s.set(true), { on: s.asc === true })}
        {s && item(t('frame.menu.col.desc'), () => s.set(false), { on: s.asc === false })}
        {m.prefKey && item(t('frame.menu.col.left'), () => step(-1), { off: i <= 0 })}
        {m.prefKey && item(t('frame.menu.col.right'), () => step(1), { off: i < 0 || i >= list.length - 1 })}
        {m.prefKey && item(t('frame.menu.col.hide'), hide, { back: false })}
        {m.prefKey && item(t('frame.menu.col.choose'), choose, { back: false })}
      </div>
    </>
  );
}
