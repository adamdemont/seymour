// Keyboard shortcuts (0.7.16): one list, drawn by the ? sheet and read by the frame.
// Single-key shortcuts can be turned off (the Shortcuts setting); Ctrl/Cmd ones stay.
// Screens register what j, k, o and the item actions do while they're showing.

import { signal } from '@preact/signals';
import { navigate } from './router.js';
import { setting } from './settings.js';

/** @typedef {{ keys: string, action: string, group: 'items' | 'reading' | 'go' | 'app' }} Shortcut */

/** @type {Shortcut[]} the catalog keys are shortcuts.<action> */
export const SHORTCUTS = [
  { keys: 'j', action: 'next', group: 'items' },
  { keys: 'k', action: 'previous', group: 'items' },
  { keys: 'o, Enter', action: 'open', group: 'items' },
  { keys: 'Esc', action: 'close', group: 'items' },
  { keys: 'm', action: 'toggleRead', group: 'reading' },
  { keys: 's', action: 'star', group: 'reading' },
  { keys: 'b', action: 'later', group: 'reading' },
  { keys: 'v', action: 'original', group: 'reading' },
  { keys: '#', action: 'delete', group: 'reading' },
  { keys: 'r', action: 'checkNow', group: 'app' },
  { keys: 'a', action: 'add', group: 'app' },
  { keys: '/', action: 'search', group: 'app' },
  { keys: 'g i', action: 'goItems', group: 'go' },
  { keys: 'g f', action: 'goFeeds', group: 'go' },
  { keys: 'g o', action: 'goOrganize', group: 'go' },
  { keys: 'g l', action: 'goLogs', group: 'go' },
  { keys: 'g s', action: 'goSettings', group: 'go' },
  { keys: 'Ctrl K', action: 'palette', group: 'app' },
  { keys: '?', action: 'help', group: 'app' },
];

export const sheetOpen = signal(false);
export const paletteOpen = signal(false);

/** What the current screen does for each action; a screen sets these while showing. */
/** @type {Partial<Record<string, () => void>>} */
export const handlers = {};
/** Registers handlers over the current ones; the cleanup puts the previous ones back. */
export function setHandlers(/** @type {Partial<Record<string, () => void>>} */ h) {
  /** @type {Partial<Record<string, (() => void) | undefined>>} */ const before = {};
  for (const k of Object.keys(h)) before[k] = handlers[k];
  Object.assign(handlers, h);
  return () => { for (const k of Object.keys(h)) { if (before[k]) handlers[k] = before[k]; else delete handlers[k]; } };
}

const GO = /** @type {Record<string, string>} */ ({ i: '/items/unread', f: '/feeds', o: '/organize/categories', l: '/logs', s: '/settings' });
let pendingG = 0;

function typing(/** @type {EventTarget | null} */ el) {
  return el instanceof HTMLElement && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
}

export function startShortcuts() {
  if (typeof addEventListener === 'undefined') return;
  addEventListener('keydown', (/** @type {KeyboardEvent} */ e) => {
    if (e.defaultPrevented) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); paletteOpen.value = !paletteOpen.value; return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { if (sheetOpen.value || paletteOpen.value) { sheetOpen.value = false; paletteOpen.value = false; e.preventDefault(); return; } handlers.close?.(); return; }
    if (typing(e.target)) return;
    if (setting('single_key_shortcuts') === false && e.key !== '?') return;
    if (pendingG && Date.now() - pendingG < 1500) {
      pendingG = 0;
      const to = GO[e.key.toLowerCase()];
      if (to) { e.preventDefault(); navigate(to); }
      return;
    }
    switch (e.key) {
      case '?': e.preventDefault(); sheetOpen.value = !sheetOpen.value; break;
      case 'g': pendingG = Date.now(); break;
      case 'j': handlers.next?.(); break;
      case 'k': handlers.previous?.(); break;
      case 'o': case 'Enter': handlers.open?.(); break;
      case 'm': handlers.toggleRead?.(); break;
      case 's': handlers.star?.(); break;
      case 'b': handlers.later?.(); break;
      case 'v': handlers.original?.(); break;
      case '#': handlers.delete?.(); break;
      case 'r': handlers.checkNow?.(); break;
      case 'a': e.preventDefault(); navigate('/add'); break;
      case '/': e.preventDefault(); /** @type {HTMLInputElement | null} */ (document.querySelector('.items__search input'))?.focus(); break;
      default:
    }
  });
}
