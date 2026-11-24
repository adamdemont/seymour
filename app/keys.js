// The frame's keyboard (screens.md, Keyboard; 0.15): 1 to 9 for the first nine panel
// entries, g then a letter for a section, / for Search, ? for the help sheet, r to check
// your sources now. Keys never fire while you type in a field. Each screen's own keys (j,
// k, Enter, s, x on a table) come with its slice and join the sheet. Ctrl+K (⌘K on a Mac)
// opens Go anywhere from anywhere, even while typing, as it does in most apps. Settings,
// Keyboard can turn the single keys off (WCAG 2.1.4); Ctrl+K stays.

import { navigate, route } from './router.js';
import { SECTIONS, FIXED, contentOrder } from './sections.js';
import { pref } from './prefs.js';
import { helpOpen } from './Help.jsx';
import { addOpen } from './Add.jsx';
import { checkDue } from './checker.js';
import { goOpen } from './go.js';
import { singleKeys } from './rows.js';

const typing = (/** @type {EventTarget | null} */ el) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

let waitingForG = 0;
export function startKeys() {
  addEventListener('keydown', (/** @type {KeyboardEvent} */ e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]:not(.fr-go)')) {
      e.preventDefault();
      goOpen.value = !goOpen.value;
      return;
    }
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || document.querySelector('dialog[open]') || !singleKeys()) return;
    const k = e.key;
    if (waitingForG && Date.now() - waitingForG < 1500) {
      waitingForG = 0;
      const s = SECTIONS.find((x) => x.key === k.toLowerCase());
      if (s) { e.preventDefault(); navigate(`/${s.id}`); }
      return;
    }
    if (k === 'g') { waitingForG = Date.now(); return; }
    if (/^[1-9]$/.test(k)) {
      const order = [...FIXED, ...contentOrder(pref('panel.sectionOrder')), 'settings'];
      const id = order[Number(k) - 1];
      if (id) { e.preventDefault(); navigate(`/${id}`); }
      return;
    }
    if (k === '/') { e.preventDefault(); if (route.value.screen === 'search') /** @type {HTMLElement | null} */ (document.querySelector('.fr-bigsearch input'))?.focus(); else navigate('/search'); return; }
    if (k === '?') { e.preventDefault(); helpOpen.value = true; return; }
    if (k === 'a') { e.preventDefault(); addOpen.value = {}; return; }
    if (k === 'r') { e.preventDefault(); checkDue({ all: true }); }
  });
}
