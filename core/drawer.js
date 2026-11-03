// The sidebar as a drawer on phones (0.8.3, 0.8.4): open from a screen's menu button,
// closed by the scrim, Escape, or going somewhere.

import { signal } from '@preact/signals';
import { route } from './router.js';

export const drawerOpen = signal(false);
export const openDrawer = () => { drawerOpen.value = true; };
export const closeDrawer = () => { drawerOpen.value = false; };

if (typeof addEventListener !== 'undefined') {
  addEventListener('keydown', (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') closeDrawer(); });
  let last = route.value.path;
  route.subscribe((r) => { if (r.path !== last) { last = r.path; closeDrawer(); } });
}
