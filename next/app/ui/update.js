// Opens without a connection, and says when a new version is ready. It never changes under you: the new one waits for a press.
import { app, redraw } from './base.js';
import { scriptURL } from './trusted.js';

let waiting = null;
/** On a first visit the offline copy waits for `here`, the app's own files, so the two don't share a slow connection. */
export async function startOffline(here) {
  if (!('serviceWorker' in navigator) || !import.meta.env?.PROD) return; const had = !!navigator.serviceWorker.controller; let again = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !again) { again = true; console.info('Opening again: a new version took over.'); location.reload(); } });
  if (!had) await here;
  try {
    const reg = await navigator.serviceWorker.register(scriptURL('sw.js'), { updateViaCache: 'none' }); const see = (w) => { if (w && navigator.serviceWorker.controller) { waiting = w; app.ui.newer = true; redraw(); } };
    navigator.serviceWorker.controller?.postMessage('fill'); see(reg.waiting); reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') see(w); }); });
    const look = () => reg.update().catch(() => { /* offline */ }); setInterval(look, 36e5); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
  } catch (e) { console.warn('No offline copy:', e.message); }
}
export const takeUpdate = () => waiting?.postMessage('skip-waiting');
