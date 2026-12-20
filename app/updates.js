// Updates (Technology; modules redesign, December 16): new versions of the software you use and
// the incidents on the status pages of services you rely on. Both are feeds Seymour already
// reads, followed into Articles with their own kind ("Releases" or "Status page"), so the
// notes are in your reading too. What this file adds is finding the feed from what people
// paste (a GitHub project, a status page's address) and reading a status page's latest state.

/** @typedef {'problem' | 'planned' | 'fine' | 'notice'} State */

const GITHUB = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i;
const SHORT = /^([\w.-]+)\/([\w.-]+?)(?:\.git)?$/;

/**
 * A software project's releases feed: GitHub's for a project ("owner/name" or any page of it),
 * and any other address as it is (Seymour looks for the feed there).
 * @param {string} raw
 * @returns {{ url: string, name: string | null } | null}
 */
export function releasesAddress(raw) {
  const s = raw.trim();
  if (!s) return null;
  const m = GITHUB.exec(s) ?? (/^https?:|\s|^\.|\.\./.test(s) || s.includes('.') && !s.includes('/') ? null : SHORT.exec(s));
  if (m && !['orgs', 'users', 'settings', 'marketplace', 'topics', 'sponsors'].includes(m[1].toLowerCase())) {
    return { url: `https://github.com/${m[1]}/${m[2]}/releases.atom`, name: m[2] };
  }
  return { url: s, name: null };
}

/**
 * Where a status page keeps its incident history as a feed: most status pages (Atlassian
 * Statuspage, which most services use) publish it at /history.atom and /history.rss.
 * Anything else is looked for on the page itself.
 * @param {string} raw
 * @returns {string[]}
 */
export function statusAddresses(raw) {
  const s = raw.trim();
  if (!s) return [];
  let u;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return []; }
  if (!/\./.test(u.hostname)) return [];
  if (/\.(atom|rss|xml)$|\/feed\b|format=(rss|atom)/i.test(u.pathname + u.search)) return [u.href];
  return [`${u.origin}/history.atom`, `${u.origin}/history.rss`, u.href];
}

/** A feed's title, without what every status page and release feed adds. @param {string} title */
export function cleanName(title) {
  return title.replace(/^Release notes from\s+/i, '').replace(/\s*[-–|:]\s*(Incident History|Status History|Incidents?)$/i, '').replace(/\s+Status( Page)?$/i, '').trim();
}

// The words Statuspage (and most status pages) put first in each update of an incident.
const OPEN = ['investigating', 'identified', 'monitoring', 'update', 'in progress', 'verifying', 'degraded performance', 'partial outage', 'major outage'];
const PLANNED = ['scheduled', 'upcoming'];
const DONE = ['resolved', 'completed', 'postmortem', 'fixed', 'operational'];

/**
 * An incident's latest state: the first update's word ("Investigating", "Resolved"...),
 * newest first as status pages write them. Unknown words, or none, say only that there's a
 * notice.
 * @param {string | null} html the incident's text
 * @param {number} publishedAt
 * @param {number} now
 * @returns {{ state: State, word: string | null }}
 */
export function statusOf(html, publishedAt, now = Date.now()) {
  const text = (html ?? '').replace(/<(?!\/?strong\b)[^>]*>/gi, ' ');
  const m = /<strong>\s*([^<]{2,40}?)\s*<\/strong>/i.exec(text) ?? /(?:^|\s)(Investigating|Identified|Monitoring|Resolved|Completed|Scheduled|In progress|Verifying)\s+-\s/i.exec(text);
  const word = m ? m[1].trim() : null;
  const w = word?.toLowerCase() ?? '';
  // An incident nobody closed in the feed for two weeks isn't news any more.
  const recent = now - publishedAt < 14 * 86_400_000;
  if (OPEN.includes(w)) return { state: recent ? 'problem' : 'notice', word };
  if (PLANNED.includes(w)) return { state: 'planned', word };
  if (DONE.includes(w)) return { state: 'fine', word };
  return { state: 'notice', word };
}

/**
 * What kind of release it is, from its name and notes: a pre-release, one that fixes security
 * problems, or an ordinary update.
 * @param {string} name
 * @param {string | null} html
 * @returns {'prerelease' | 'security' | 'update'}
 */
export function releaseKind(name, html) {
  if (/[-.\s](alpha|beta|rc|pre|preview|nightly|canary)\.?\d*\b/i.test(` ${name}`)) return 'prerelease';
  const text = (html ?? '').replace(/<[^>]*>/g, ' ').slice(0, 4000);
  if (/\bCVE-\d{4}-\d{4,}\b|\bsecurity (fix|issue|update|advisory|vulnerabilit|patch)|\bvulnerabilit(y|ies)\b/i.test(`${name} ${text}`)) return 'security';
  return 'update';
}

/**
 * What an incident's newest update says, without its date and state word (the card shows
 * both): "A storage cluster is overloaded." Falls back to the start of the whole text.
 * @param {string | null} html
 * @param {number} [max]
 */
export function latestText(html, max = 240) {
  const s = html ?? '';
  const first = /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(s)?.[1] ?? s;
  const after = /<strong>[^<]*<\/strong>\s*(?:-|–|—|:)?\s*([\s\S]*)$/i.exec(first)?.[1];
  return plain(after ?? s, max);
}

/** The start of a release's notes or an incident's text, as plain words. @param {string | null} html @param {number} [max] */
export function plain(html, max = 220) {
  const s = (html ?? '').replace(/<(br|\/p|\/li|\/h\d)[^>]*>/gi, ' · ').replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, '’')
    .replace(/\s+/g, ' ').replace(/(\s*·\s*){2,}/g, ' · ').replace(/^(\s*·\s*)+|(\s*·\s*)+$/g, '').trim();
  return s.length > max ? `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : s;
}
