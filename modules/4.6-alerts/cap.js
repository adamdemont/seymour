// What an agency's alert says (4.6.1), from the Common Alerting Protocol's elements that
// alert feeds carry beside each entry (the National Weather Service's, MeteoAlarm's,
// Canada's and others': cap:severity, cap:areaDesc, cap:onset, cap:expires...), or from
// GDACS's for disasters worldwide. Small and with no imports, since detection uses it.

/** @typedef {'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown'} Severity */

export const SEVERITIES = /** @type {const} */ (['Extreme', 'Severe', 'Moderate', 'Minor', 'Unknown']);

/** An element's words, however the reader kept it. */
export function textOf(/** @type {unknown} */ v) {
  if (v == null) return null;
  if (Array.isArray(v)) return textOf(v[0]);
  if (typeof v === 'object') { const o = /** @type {Record<string, unknown>} */ (v); return textOf(o['#'] ?? o['#cdata'] ?? null); }
  const s = String(v).replace(/\s+/g, ' ').trim();
  return s || null;
}

const ms = (/** @type {string | null} */ s) => { if (!s) return null; const n = Date.parse(s); return Number.isFinite(n) ? n : null; };

/** CAP's severity as written, or null. @returns {Severity | null} */
export function severityOf(/** @type {string | null} */ s) {
  const v = String(s ?? '').trim().toLowerCase();
  return /** @type {Severity | undefined} */ (SEVERITIES.find((x) => x.toLowerCase() === v)) ?? null;
}

/** GDACS's alert level: red, orange or green. @returns {Severity | null} */
const gdacsLevel = (/** @type {string | null} */ s) => ({ red: /** @type {Severity} */ ('Extreme'), orange: /** @type {Severity} */ ('Severe'), green: /** @type {Severity} */ ('Minor') })[String(s ?? '').trim().toLowerCase()] ?? null;

/** Whether an item carries an alert's elements. */
export const isAlert = (/** @type {import('../../core/feed-parse.js').ParsedItem} */ it) => {
  const x = /** @type {Record<string, unknown>} */ (it.extra ?? {});
  return 'cap:severity' in x || 'cap:event' in x || 'gdacs:alertlevel' in x;
};

/**
 * @param {import('../../core/feed-parse.js').ParsedItem} it
 * @returns {{ severity: Severity | null, area: string | null, start: number | null, end: number | null, event: string | null, kind: string | null, status: string | null, references: string[] }}
 */
export function alertOf(it) {
  const x = /** @type {Record<string, unknown>} */ (it.extra ?? {});
  if ('gdacs:alertlevel' in x) {
    return {
      severity: gdacsLevel(textOf(x['gdacs:alertlevel'])), area: textOf(x['gdacs:country']),
      start: ms(textOf(x['gdacs:fromdate'])), end: ms(textOf(x['gdacs:todate'])), event: textOf(x['gdacs:eventtype']), kind: null, status: null, references: [],
    };
  }
  // CAP's references: "sender,identifier,sent" each, separated by spaces.
  const references = (textOf(x['cap:references']) ?? '').split(/\s+/).map((r) => r.split(',')[1]).filter((r) => !!r);
  return {
    severity: severityOf(textOf(x['cap:severity'])),
    area: textOf(x['cap:areaDesc']),
    start: ms(textOf(x['cap:onset'])) ?? ms(textOf(x['cap:effective'])) ?? ms(textOf(x['cap:sent'])),
    end: ms(textOf(x['cap:ends'])) ?? ms(textOf(x['cap:expires'])),
    event: textOf(x['cap:event']),
    kind: textOf(x['cap:msgType']),
    status: textOf(x['cap:status']),
    references,
  };
}
