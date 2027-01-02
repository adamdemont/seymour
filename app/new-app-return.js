// A cloud's sign-in page always comes back to /connect/done, which this app answers. When the sign-in was started by the new app
// (next/app/ui/cloud.js), it goes on there, and nothing of this app starts: this file comes first in main.jsx and stops it.
/** @param {{ pathname: string, search: string, replace: (url: string) => void }} [where] @param {Storage | null} [kept] */
export function goesOn(where = globalThis.location, kept = (() => { try { return globalThis.sessionStorage; } catch { return null; } })()) {
  if (where.pathname !== '/connect/done') return false;
  const KEY = 'seymour-next-return';
  /** @type {any} */ let r = null;
  try { r = JSON.parse(kept?.getItem(KEY) ?? 'null'); } catch { /* not the new app's */ }
  const state = new URLSearchParams(where.search).get('state');
  if (!kept || !r?.state || r.state !== state) return false;
  kept.setItem(KEY, JSON.stringify({ ...r, search: where.search })); // the one-time code stays out of the next address
  where.replace('/next/');
  return true;
}
if (globalThis.location && goesOn()) throw new Error('Going on to the new app.'); // stops main.jsx, which imports this first
