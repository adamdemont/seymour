// Keyboard shortcuts (0.7.16): one list, drawn by the ? sheet and read by the frame.
// Single-key shortcuts can be turned off (the Shortcuts setting); Ctrl/Cmd ones stay.
// Screens register what j, k, o and the item actions do while they're showing.
// v0.5 (0.8.17): each single key can be changed in Settings → Shortcuts, and all shortcuts
// can be turned off.

import { signal } from '@preact/signals';
import { navigate } from './router.js';
import { setting, setSetting } from './settings.js';
import { notices, undo } from './notices.js';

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
  { keys: 'z', action: 'undo', group: 'app' },
  { keys: 'g i', action: 'goItems', group: 'go' },
  { keys: 'g f', action: 'goFeeds', group: 'go' },
  { keys: 'g o', action: 'goOrganize', group: 'go' },
  { keys: 'g l', action: 'goLogs', group: 'go' },
  { keys: 'g s', action: 'goSettings', group: 'go' },
  { keys: 'Ctrl K', action: 'palette', group: 'app' },
  { keys: '?', action: 'help', group: 'app' },
];

/* ------------------------------------------------------------------ remapping (v0.5) */

/** The actions on a single key, with the keys they ship with; Settings → Shortcuts changes them. */
export const DEFAULT_KEYS = /** @type {Record<string, string>} */ ({ next: 'j', previous: 'k', open: 'o', toggleRead: 'm', star: 's', later: 'b', original: 'v', delete: '#', checkNow: 'r', add: 'a', search: '/', undo: 'z' });
export const REMAPPABLE = Object.keys(DEFAULT_KEYS);
/** Keys that mean something already: g starts Go to, ? opens the list. */
const RESERVED = new Set(['g', '?']);

/** The key an action is on now. */
export function keyFor(/** @type {string} */ action) {
  const own = /** @type {Record<string, unknown>} */ (setting('shortcut_keys') ?? {})[action];
  return typeof own === 'string' && own.length === 1 ? own : DEFAULT_KEYS[action];
}

/** How a shortcut reads in the ? sheet and Settings, with any key you gave it. */
export function keysOf(/** @type {Shortcut} */ s) {
  if (!(s.action in DEFAULT_KEYS)) return s.keys;
  return s.action === 'open' ? `${keyFor('open')}, Enter` : keyFor(s.action);
}

/**
 * Whether a key can go to an action: null when it can, 'reserved', 'notAKey', or the action that has it.
 * @returns {string | null}
 */
export function clash(/** @type {string} */ action, /** @type {string} */ key) {
  if (key.length !== 1 || key === ' ') return 'notAKey';
  if (RESERVED.has(key.toLowerCase())) return 'reserved';
  return REMAPPABLE.find((a) => a !== action && keyFor(a) === key) ?? null;
}

/** Gives an action another key (or its own back). Resolves when it's kept. */
export function remap(/** @type {string} */ action, /** @type {string} */ key) {
  const keys = { .../** @type {Record<string, string>} */ (setting('shortcut_keys') ?? {}) };
  if (key === DEFAULT_KEYS[action]) delete keys[action]; else keys[action] = key;
  return setSetting('shortcut_keys', keys);
}
export const resetKeys = () => setSetting('shortcut_keys', {});

/** Undo for the newest notice that has it (z). */
function undoLatest() {
  const n = [...notices.value].reverse().find((x) => x.undo);
  if (n) undo(n.id);
}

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
    if (setting('keyboard_shortcuts') === false) { if (e.key === 'Escape' && (sheetOpen.value || paletteOpen.value)) { sheetOpen.value = false; paletteOpen.value = false; } return; }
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
    if (e.key === '?') { e.preventDefault(); sheetOpen.value = !sheetOpen.value; return; }
    if (e.key === 'g') { pendingG = Date.now(); return; }
    const action = e.key === 'Enter' ? 'open' : REMAPPABLE.find((a) => keyFor(a) === e.key);
    switch (action) {
      case 'add': e.preventDefault(); navigate('/add'); break;
      case 'search': e.preventDefault(); /** @type {HTMLInputElement | null} */ (document.querySelector('.items__search input'))?.focus(); break;
      case 'undo': undoLatest(); break;
      case undefined: break;
      default: handlers[action]?.();
    }
  });
}
