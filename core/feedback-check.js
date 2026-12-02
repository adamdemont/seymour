// What the relay takes (relay/src/feedback.js, relay/src/usage.js), checked on both sides:
// a Send feedback note (core/feedback.js, app/FeedbackSheet.jsx) and a day's usage counts
// (app/usage.js). Plain checks with nothing of the page in them, so the relay can use them.

export const FEEDBACK_LIMITS = /** @type {const} */ ({ note: 5000, email: 254, details: 600, picture: 1_500_000 });
const EMAIL = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,189}\.[a-z]{2,24}$/i;
const PICTURE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

/**
 * A note as the relay accepts it, or why not: words of a sensible length, a reply address
 * only if it looks like one, details as plain lines, and a picture only as a JPEG, PNG or
 * WebP data address under 1.5 MB.
 * @param {any} b
 * @returns {{ ok: true, note: string, email: string, details: string[], picture: string } | { ok: false, why: string }}
 */
export function cleanFeedback(b) {
  if (!b || typeof b !== 'object') return { ok: false, why: 'Send a note.' };
  const note = typeof b.note === 'string' ? b.note.replace(/\r\n?/g, '\n').trim() : '';
  if (!note) return { ok: false, why: 'Send a note.' };
  if (note.length > FEEDBACK_LIMITS.note) return { ok: false, why: 'The note is too long.' };
  const email = typeof b.email === 'string' ? b.email.trim() : '';
  if (email && (email.length > FEEDBACK_LIMITS.email || !EMAIL.test(email))) return { ok: false, why: 'That email address doesn\'t look right.' };
  const details = Array.isArray(b.details) ? b.details.filter((/** @type {any} */ l) => typeof l === 'string').map((/** @type {string} */ l) => l.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 200)).slice(0, 8) : [];
  if (details.join('\n').length > FEEDBACK_LIMITS.details) return { ok: false, why: 'The details are too long.' };
  const picture = typeof b.picture === 'string' ? b.picture : '';
  if (picture && (picture.length > FEEDBACK_LIMITS.picture || !PICTURE.test(picture))) return { ok: false, why: 'The picture can\'t be sent.' };
  return { ok: true, note, email, details, picture };
}


// Usage counts (app/usage.js): one report per device per day it was used, only with Send
// usage counts on (Settings, Privacy). No device number, no network address, nothing from
// the library: the day, the version, phone or computer, installed or in a browser, the
// browser's name, and which parts of Seymour were opened that day.
export const USAGE_FORMS = /** @type {const} */ (['phone', 'tablet', 'computer']);
export const USAGE_BROWSERS = /** @type {const} */ (['Edge', 'Samsung Internet', 'Firefox', 'Chrome', 'Safari', 'Another browser']);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PLACE = /^[a-z][a-z-]{0,23}$/;

/**
 * A day's report as the relay accepts it, or null.
 * @param {any} b @param {number} [now]
 * @returns {{ day: string, version: string, form: string, installed: boolean, browser: string, places: string[] } | null}
 */
export function cleanUsage(b, now = Date.now()) {
  if (!b || typeof b !== 'object' || typeof b.day !== 'string' || !DAY.test(b.day)) return null;
  // Yesterday or the few days before (a device closed over a weekend), never the future.
  const at = Date.parse(`${b.day}T00:00:00Z`);
  if (!(at <= now + 86_400_000 && at >= now - 8 * 86_400_000)) return null;
  const version = typeof b.version === 'string' && /^[0-9a-z.+-]{1,32}$/i.test(b.version) ? b.version : '';
  if (!version || !USAGE_FORMS.includes(b.form) || !USAGE_BROWSERS.includes(b.browser) || typeof b.installed !== 'boolean') return null;
  if (!Array.isArray(b.places) || b.places.length > 40 || !b.places.every((/** @type {any} */ p) => typeof p === 'string' && PLACE.test(p))) return null;
  return { day: b.day, version, form: b.form, installed: b.installed, browser: b.browser, places: [...new Set(/** @type {string[]} */ (b.places))].sort() };
}
