// The unread count in the tab title and on the app icon (0.9.6), and a notice when a
// scheduled check brings new items. The count follows the sidebar's totals.

import { effect } from '@preact/signals';
import { library } from './library.js';
import { setting, loaded } from './settings.js';

const BASE = 'Seymour';

export function startBadge() {
  if (!library) return;
  let unread = 0;
  const apply = () => {
    const show = setting('unread_counts') !== false;
    document.title = show && unread > 0 ? `(${unread}) ${BASE}` : BASE;
    const nav = /** @type {any} */ (navigator);
    try { if (show && unread > 0) nav.setAppBadge?.(unread); else nav.clearAppBadge?.(); } catch { /* not installed, or no badges */ }
  };
  const refresh = async () => {
    try {
      const rows = await library.query('totals.sidebar');
      unread = Number(rows.find((/** @type {any} */ r) => r.kind === 'unread')?.unread ?? 0);
      apply();
    } catch { /* the library isn't open yet */ }
  };
  library.onChange((tables) => { if (tables.includes('TotalsFeed') || tables.includes('Items')) refresh(); });
  effect(() => { if (library.state.value.open && loaded.value) { void setting('unread_counts'); refresh(); } });
}
