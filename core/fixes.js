// What each fix button in the log catalog does (0.14.2; db/log-catalog.js names them,
// docs/logs.md shows them): it opens the screen where the fix is, already pointed at the
// right feed, rule or service, or it runs the fix itself (core/fix-actions.js, loaded by
// the Logs screen). A test walks the catalog: every fix is one or the other, or waits for
// the feature it needs, named below.

/** @typedef {{ code: string, subject?: string | null, feedKey?: string | null, feedName?: string | null, params?: string | null }} ProblemRow */

/** The values a problem was logged with. */
export const paramsOf = (/** @type {ProblemRow} */ p) => { try { return p.params ? JSON.parse(p.params) : {}; } catch { return {}; } };

/** What a problem's subject names after its kind: "rule:abc" → "abc". */
export const subjectKey = (/** @type {ProblemRow} */ p, /** @type {string} */ kind) => (String(p.subject ?? '').startsWith(`${kind}:`) ? String(p.subject).slice(kind.length + 1) : null);

const feedPage = (/** @type {ProblemRow} */ p, extra = '') => (p.feedKey ? `/feeds/${encodeURIComponent(p.feedKey)}${extra}` : null);
const feedsFor = (/** @type {string | null | undefined} */ words) => (words ? `/feeds?q=${encodeURIComponent(words)}` : '/feeds');
const connectionsFor = (/** @type {ProblemRow} */ p) => `/settings/connections${subjectKey(p, 'connection') ? `#${subjectKey(p, 'connection')}` : ''}`;
const organizeFor = (/** @type {ProblemRow} */ p) => (paramsOf(p).kind === 'tag' ? '/organize/tags' : '/organize/categories');

/** The fixes that open a screen: where each goes for a problem. @type {Record<string, (p: ProblemRow) => string>} */
export const FIX_ROUTES = {
  'open-feed': (p) => feedPage(p) ?? '/feeds',
  'find-address': (p) => feedPage(p, '?find=1') ?? '/feeds/health',
  'edit-address': (p) => feedPage(p, '?edit=address') ?? '/feeds',
  'feed-settings': (p) => feedPage(p) ?? feedsFor(paramsOf(p).site ?? subjectKey(p, 'site')),
  'updates-settings': () => '/settings/updates',
  'edit-rule': (p) => (subjectKey(p, 'rule') ? `/organize/rules/${encodeURIComponent(/** @type {string} */ (subjectKey(p, 'rule')))}` : '/organize/rules'),
  rename: organizeFor,
  'refile-category': () => '/organize/categories',
  'open-storage': () => '/settings/storage',
  install: () => '/setup/install',
  'sync-settings': () => '/settings/data',
  'enter-passphrase': () => '/settings/data',
  'retry-export': () => '/settings/data',
  'add-key': connectionsFor,
  'edit-key': connectionsFor,
  connections: connectionsFor,
  'choose-import': () => '/add?what=import',
};

/** The fixes that run something where you are (core/fix-actions.js). */
export const FIX_RUNS = [
  'check-now', 'unsubscribe', 'open-site', 'open-original', 'open-archived', 'continue-older-items',
  'sync-now', 'reconnect', 'open-provider', 'update-app', 'reload',
  'request-protection', 'retry-download', 'redownload', 'save-to-device', 'download-original', 'show-skipped',
];

/** Fixes whose feature isn't built yet: their buttons stay hidden until it is. */
export const FIX_WAITING = {
  'send-report': 'Crash reports are off until you agree, and the reporter comes with the privacy policy (docs/security.md)',
  // Two copies of a feed or a name can't arise yet (keys come from addresses and names);
  // finding the rest, and merging them, come together (docs/sync.md, "Duplicates").
  'merge-feeds': 'Finding and merging two copies of a feed (docs/sync.md, "Duplicates"); nothing raises feed.duplicate yet',
  'merge-names': 'Finding and merging two categories or tags of one name (docs/sync.md, "Duplicates"); nothing raises organize.duplicate-name yet',
};

/** Whether this version has a fix button for an action. */
export const canFix = (/** @type {string} */ action) => action in FIX_ROUTES || FIX_RUNS.includes(action);

/** Where the cloud providers' own pages are, for Open {provider} (sync.full). */
export const PROVIDER_PAGES = /** @type {Record<string, string>} */ ({
  'Google Drive': 'https://drive.google.com/', Dropbox: 'https://www.dropbox.com/home', OneDrive: 'https://onedrive.live.com/', Box: 'https://app.box.com/',
});
