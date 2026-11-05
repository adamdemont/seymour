// The fixes that run where you are (0.14.2; core/fixes.js lists them): checking a feed
// again, unsubscribing, opening the site, the original or a saved copy, carrying on a
// download or a channel's history, syncing, reconnecting, updating. A fix that opens a
// screen goes there through the router, already pointed at what the problem is about.

import { library } from './library.js';
import { navigate } from './router.js';
import { syncNow, reconnect } from './sync.js';
import { protect, retryCopies, downloadDialog } from './offline.js';
import { unsubscribe } from './feed-actions.js';
import { ask } from './dialog.js';
import { t } from './catalog.js';
import { notify } from './notices.js';
import { FIX_ROUTES, FIX_RUNS, paramsOf, subjectKey, PROVIDER_PAGES } from './fixes.js';

/** @typedef {import('./fixes.js').ProblemRow & { id?: number, detail?: string | null }} Problem */

/** The fixes run in this tab, newest last (for the tests that walk them). */
export const fixesRun = /** @type {string[]} */ ([]);

/** Opens an outside page in a new tab, with no referrer: only http and https addresses. */
function openOutside(/** @type {string | null | undefined} */ url) {
  if (url && /^https?:\/\//i.test(url)) open(url, '_blank', 'noopener,noreferrer');
}

const itemOf = async (/** @type {Problem} */ p) => { const key = subjectKey(p, 'item'); return key ? library.query('items.one', { key }) : null; };
const feedOf = async (/** @type {Problem} */ p) => (p.feedKey ? library.query('feeds.one', { key: p.feedKey }) : null);
const siteOf = (/** @type {Problem} */ p) => paramsOf(p).site ?? subjectKey(p, 'site');

/** @type {Record<string, (p: Problem) => unknown>} */
const RUNS = {
  'check-now': (p) => library.request('check', p.feedKey ? { keys: [p.feedKey] } : { all: true }, { write: true }),
  // Its items stay readable; deleting them is the feed's own screen's choice.
  unsubscribe: async (p) => {
    const f = await feedOf(p);
    if (!f || !(await ask({ title: t('feeds.unsubscribe'), text: t('logs.fix.unsubscribe', { name: f.name }), yes: t('feeds.unsubscribe') }))) return;
    await unsubscribe(f.key, f.name, { keepItems: true });
  },
  'open-site': async (p) => {
    const f = await feedOf(p);
    let origin = null;
    try { origin = f?.url ? new URL(f.url).origin : null; } catch { /* not an address */ }
    openOutside(f?.site ?? origin ?? (siteOf(p) ? `https://${siteOf(p)}/` : null));
  },
  // An item's page; for a site's problem (whole articles), the site.
  'open-original': async (p) => {
    const it = await itemOf(p);
    openOutside(it?.url ?? (siteOf(p) ? `https://${siteOf(p)}/` : null));
  },
  // The Wayback Machine's newest saved copy of the item's page.
  'open-archived': async (p) => { const it = await itemOf(p); if (it?.url) openOutside(`https://web.archive.org/web/${it.url}`); },
  'continue-older-items': (p) => (p.feedKey ? library.request('older', { key: p.feedKey }, { write: true }) : null),
  'sync-now': () => syncNow(),
  reconnect: async () => { if (!(await reconnect())) navigate('/settings/data'); },
  'open-provider': (p) => openOutside(PROVIDER_PAGES[String(paramsOf(p).provider ?? '')] ?? null),
  'update-app': async () => {
    notify(t('logs.fix.updating'));
    const reg = await navigator.serviceWorker?.getRegistration?.().catch(() => undefined);
    await reg?.update().catch(() => {});
  },
  reload: () => location.reload(),
  'request-protection': () => protect(),
  // Offline and downloads (0.3): an item's problem names it in its subject (item:<key>).
  'retry-download': (p) => retry(p),
  redownload: (p) => retry(p),
  'save-to-device': (p) => { const key = subjectKey(p, 'item'); if (key) downloadDialog.value = { key, where: 'device' }; },
  'download-original': (p) => { const key = subjectKey(p, 'item'); if (key) downloadDialog.value = { key, format: 'published' }; },
  // The skipped items are the problem's detail: the Logs screen shows it on the card.
  'show-skipped': () => 'detail',
};

async function retry(/** @type {Problem} */ p) {
  const key = subjectKey(p, 'item');
  const rows = key ? await library.query('offline.forItem', { key }) : await library.query('offline.files');
  await retryCopies(rows.filter((/** @type {any} */ r) => r.status === 'Failed' && (key || r.error === 'cleared') && !r.trashedAt).map((/** @type {any} */ r) => r.id));
}

/**
 * Carries out a problem's fix: goes to its screen, or runs it. Resolves to what the
 * screen should do next ('detail': show the problem's detail), if anything.
 * @param {string} action
 * @param {Problem} p
 */
export async function runFix(action, p) {
  const route = FIX_ROUTES[action];
  if (route) { fixesRun.push(action); navigate(route(p)); return null; }
  const run = RUNS[action];
  if (!run || !FIX_RUNS.includes(action)) throw new Error(`No fix called ${action}`);
  fixesRun.push(action);
  return run(p);
}

/** For the test that walks the catalog: the fixes that run something here. */
export const runnable = () => Object.keys(RUNS);
