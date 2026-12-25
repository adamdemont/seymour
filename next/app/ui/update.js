// Opens without a connection, and says when a new version is ready. It never changes under you: the new one waits for a press.
import { app, redraw } from './base.js';

let waiting = null;
/** The one script address this page may load by name, for the browser's Trusted Types rule (security/csp.js). */
const worker = () => { const here = new URL('sw.js', document.baseURI).pathname; const make = (u) => { if (u !== here) throw new TypeError('Not a Seymour script.'); return u; }; return globalThis.trustedTypes?.createPolicy ? trustedTypes.createPolicy('seymour-url', { createScriptURL: make }).createScriptURL(here) : here; };
export async function startOffline() {
  if (!('serviceWorker' in navigator) || !import.meta.env?.PROD) return; const had = !!navigator.serviceWorker.controller; let again = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !again) { again = true; console.info('Opening again: a new version took over.'); location.reload(); } });
  try {
    const reg = await navigator.serviceWorker.register(worker(), { updateViaCache: 'none' }); const see = (w) => { if (w && navigator.serviceWorker.controller) { waiting = w; app.ui.newer = true; redraw(); } };
    navigator.serviceWorker.controller?.postMessage('fill'); see(reg.waiting); reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') see(w); }); });
    const look = () => reg.update().catch(() => { /* offline */ }); setInterval(look, 36e5); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
  } catch (e) { console.warn('No offline copy:', e.message); }
}
export const takeUpdate = () => waiting?.postMessage('skip-waiting');
