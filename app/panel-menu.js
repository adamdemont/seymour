// The panel's menus (round 18; 0.6.4; docs/r25-plan.md): a right-click on a section, a
// category, a tag or a source in the panel (or a long press, on a phone's More screen)
// opens what can be done with it: open it, add to it, mark everything in it read, check it
// now, rename it, make a subcategory, unfollow it or move it to the Trash. A category's or
// a tag's own page opens the same menu from its More button. Naming something (a new
// category or tag, or a new name) asks in a small sheet. The menu and the sheet load the
// first time they're needed (app/PanelMenu.jsx); this part is in the first download.

import { signal } from '@preact/signals';

/** @typedef {{ kind: 'section' | 'category' | 'tag' | 'source', key: string, section?: string }} PanelThing */

/** The menu open now, for what and where on the screen; null when closed. */
export const panelMenu = signal(/** @type {null | (PanelThing & { x: number, y: number })} */ (null));

/** The name being asked for: the sheet's title and button, the name so far, and where the answer goes. */
export const naming = signal(/** @type {null | { title: string, label: string, value: string, done: (name: string | null) => void }} */ (null));

/**
 * Asks for a name in the sheet: what was typed (trimmed), or null when it's put away.
 * @param {{ title: string, label: string, value?: string }} ask
 * @returns {Promise<string | null>}
 */
export function askName(ask) {
  return new Promise((resolve) => {
    naming.value?.done(null);
    naming.value = { title: ask.title, label: ask.label, value: ask.value ?? '', done: (name) => { naming.value = null; resolve(name?.trim() || null); } };
  });
}

/** A panel entry's attributes, for its menu. @param {PanelThing} thing */
export const menuOf = (thing) => ({ 'data-menu': thing.kind, 'data-menu-key': thing.key, ...(thing.section ? { 'data-menu-section': thing.section } : {}) });

/** Opens the menu for an entry (or a page's More button) at a point. @param {Element} el @param {number} x @param {number} y */
export function openPanelMenu(el, x, y) {
  const d = /** @type {HTMLElement} */ (el).dataset;
  if (!d.menu) return;
  panelMenu.value = { kind: /** @type {any} */ (d.menu), key: d.menuKey ?? '', section: d.menuSection, x, y };
}

export function startPanelMenu() {
  addEventListener('contextmenu', (/** @type {MouseEvent} */ e) => {
    const el = e.target instanceof Element ? e.target.closest('[data-menu]') : null;
    if (!el || e.shiftKey) return; // Shift+right-click keeps the browser's own menu
    e.preventDefault();
    openPanelMenu(el, e.clientX, e.clientY);
  });
}
