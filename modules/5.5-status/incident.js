// A status page's incident (5.5.1), from the feed status page software writes (Atlassian
// Statuspage's history.rss and .atom, and the many like it): each incident is one item
// whose text lists its updates, newest first, each led by its state in bold
// ("<strong>Resolved</strong> - This incident has been resolved."). Small and with no
// imports, since detection uses it.

const STATE = /<(?:strong|b)>\s*(Investigating|Identified|Monitoring|Update|Resolved|Postmortem|Scheduled|In progress|Verifying|Completed|Degraded|Partial outage|Major outage|Operational)\s*<\/(?:strong|b)>/i;
const RESOLVED = /^(resolved|completed|postmortem|operational)$/i;
const MAINTENANCE = /^(scheduled|in progress|verifying|completed)$/i;

/** The incident's latest state, as its newest update says, or null. */
export function stateOf(/** @type {string | null | undefined} */ html) {
  const m = STATE.exec(String(html ?? ''));
  return m ? m[1].replace(/\s+/g, ' ') : null;
}

/** Whether a state ends the incident. */
export const isResolved = (/** @type {string | null} */ state) => !!state && RESOLVED.test(state);

/** Whether the item is scheduled maintenance rather than an incident: its states, or its title. */
export function isMaintenance(/** @type {string | null} */ state, /** @type {string} */ title, /** @type {string | null | undefined} */ html) {
  if (/maintenance/i.test(title)) return true;
  const states = [...String(html ?? '').matchAll(new RegExp(STATE.source, 'gi'))].map((m) => m[1]);
  return states.length > 0 && states.every((s) => MAINTENANCE.test(s)) && !!state;
}

/** What it affects, when its text says ("This incident affected: API Requests and Webhooks."). */
export function affectedOf(/** @type {string | null | undefined} */ html) {
  const text = String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
  const m = /This (?:incident|maintenance|scheduled maintenance) affected:\s*([^.]+)\./i.exec(text);
  return m ? m[1].trim() : null;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/**
 * When the newest update was posted, from its small print ("Nov 6, 14:32 UTC", which has
 * no year: the year that puts it in the past), or null.
 */
export function newestUpdateAt(/** @type {string | null | undefined} */ html, /** @type {number} */ now) {
  const small = /<small>([\s\S]*?)<\/small>/i.exec(String(html ?? ''));
  if (!small) return null;
  const text = small[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const m = /([A-Z][a-z]{2})[a-z]*\s+(\d{1,2})\s*,?\s+(\d{1,2}):(\d{2})\s*(UTC|GMT)?/.exec(text);
  if (!m) return null;
  const month = MONTHS.indexOf(m[1].toLowerCase());
  if (month < 0) return null;
  const year = new Date(now).getUTCFullYear();
  let at = Date.UTC(year, month, Number(m[2]), Number(m[3]), Number(m[4]));
  if (at > now + 86_400_000) at = Date.UTC(year - 1, month, Number(m[2]), Number(m[3]), Number(m[4]));
  return at;
}
