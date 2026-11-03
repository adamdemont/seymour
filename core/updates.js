// The service worker and app updates (0.3.1; docs/architecture.md, "Updates"): registers
// app/sw.js, and when a new version has installed and is waiting, offers Reload. The new
// worker takes over only when asked, so a tab mid-read is never pulled out from under.

import { scriptURL } from './trusted.js';
import { notify } from './notices.js';
import { t } from './catalog.js';

export async function startUpdates() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register(/** @type {string} */ (scriptURL('/sw.js')), { type: 'classic' });
    const offer = (/** @type {ServiceWorker} */ waiting) => {
      notify(t('update.ready'), { kind: 'ok', ms: 0, action: { label: t('update.reload'), run: () => waiting.postMessage('skip-waiting') } });
    };
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (!w) return;
      w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
    // The first worker takes the page quietly; a replacement reloads it, once.
    let reloading = !navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; location.reload(); } });
    // Look for a new version when the app comes back to the front.
    addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  } catch (e) {
    console.warn('service worker', e);
  }
}
