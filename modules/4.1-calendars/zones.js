// Time zones for calendar files (4.1.1): a wall-clock time in a named zone to an instant,
// and back, through the browser's own time zone data (Intl), so a 7 pm meeting in
// New York is 7 pm there on either side of a clock change. Outlook's files name zones
// the Windows way ("Eastern Standard Time"); the common ones are mapped to their IANA
// names. A zone nobody knows is taken as the device's.

/** @typedef {{ y: number, mo: number, d: number, h: number, mi: number, s: number }} Wall a wall-clock time; mo is 1 to 12 */

// Windows zone names as Outlook and Exchange write them, to IANA (CLDR's windowsZones, the common ones).
const WINDOWS = /** @type {Record<string, string>} */ ({
  'Dateline Standard Time': 'Etc/GMT+12', 'Hawaiian Standard Time': 'Pacific/Honolulu', 'Alaskan Standard Time': 'America/Anchorage',
  'Pacific Standard Time': 'America/Los_Angeles', 'US Mountain Standard Time': 'America/Phoenix', 'Mountain Standard Time': 'America/Denver',
  'Central Standard Time': 'America/Chicago', 'Central America Standard Time': 'America/Guatemala', 'Canada Central Standard Time': 'America/Regina',
  'Eastern Standard Time': 'America/New_York', 'US Eastern Standard Time': 'America/Indiana/Indianapolis', 'Atlantic Standard Time': 'America/Halifax',
  'Newfoundland Standard Time': 'America/St_Johns', 'SA Pacific Standard Time': 'America/Bogota', 'E. South America Standard Time': 'America/Sao_Paulo',
  'Argentina Standard Time': 'America/Argentina/Buenos_Aires', 'Mexico Standard Time': 'America/Mexico_City', 'Central Standard Time (Mexico)': 'America/Mexico_City',
  'UTC': 'Etc/UTC', 'Coordinated Universal Time': 'Etc/UTC', 'GMT Standard Time': 'Europe/London', 'Greenwich Standard Time': 'Atlantic/Reykjavik',
  'W. Europe Standard Time': 'Europe/Berlin', 'Romance Standard Time': 'Europe/Paris', 'Central Europe Standard Time': 'Europe/Budapest',
  'Central European Standard Time': 'Europe/Warsaw', 'GTB Standard Time': 'Europe/Bucharest', 'FLE Standard Time': 'Europe/Kiev', 'E. Europe Standard Time': 'Europe/Chisinau',
  'Russian Standard Time': 'Europe/Moscow', 'Turkey Standard Time': 'Europe/Istanbul', 'Israel Standard Time': 'Asia/Jerusalem', 'Egypt Standard Time': 'Africa/Cairo',
  'South Africa Standard Time': 'Africa/Johannesburg', 'W. Central Africa Standard Time': 'Africa/Lagos', 'E. Africa Standard Time': 'Africa/Nairobi',
  'Arabian Standard Time': 'Asia/Dubai', 'Arab Standard Time': 'Asia/Riyadh', 'Iran Standard Time': 'Asia/Tehran', 'Pakistan Standard Time': 'Asia/Karachi',
  'India Standard Time': 'Asia/Kolkata', 'Nepal Standard Time': 'Asia/Kathmandu', 'Bangladesh Standard Time': 'Asia/Dhaka', 'SE Asia Standard Time': 'Asia/Bangkok',
  'China Standard Time': 'Asia/Shanghai', 'Singapore Standard Time': 'Asia/Singapore', 'Taipei Standard Time': 'Asia/Taipei', 'Tokyo Standard Time': 'Asia/Tokyo',
  'Korea Standard Time': 'Asia/Seoul', 'W. Australia Standard Time': 'Australia/Perth', 'Cen. Australia Standard Time': 'Australia/Adelaide',
  'AUS Eastern Standard Time': 'Australia/Sydney', 'E. Australia Standard Time': 'Australia/Brisbane', 'Tasmania Standard Time': 'Australia/Hobart',
  'New Zealand Standard Time': 'Pacific/Auckland',
});

/** @type {Map<string, Intl.DateTimeFormat | null>} */ const formats = new Map();

/** A zone's formatter, or null when the zone isn't one the browser knows. */
function formatFor(/** @type {string} */ zone) {
  if (formats.has(zone)) return formats.get(zone) ?? null;
  let f = null;
  try {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  } catch { f = null; }
  formats.set(zone, f);
  return f;
}

/**
 * The IANA name of a calendar file's zone, or null when it's no zone the browser knows.
 * Takes IANA names, Windows names, and the "/mozilla.org/…/America/New_York" kind.
 * @param {string | null | undefined} tzid
 */
export function zoneOf(tzid) {
  const raw = String(tzid ?? '').trim().replace(/^"|"$/g, '');
  if (!raw) return null;
  const tail = /([A-Za-z]+\/[A-Za-z_+\-0-9]+(?:\/[A-Za-z_+\-0-9]+)?)$/.exec(raw)?.[1];
  for (const z of [WINDOWS[raw], raw, tail]) if (z && formatFor(z)) return z;
  return null;
}

/** The wall-clock time in a zone at an instant. @returns {Wall} */
export function wallAt(/** @type {number} */ ms, /** @type {string} */ zone) {
  const f = /** @type {Intl.DateTimeFormat} */ (formatFor(zone));
  /** @type {Record<string, number>} */ const p = {};
  for (const part of f.formatToParts(new Date(ms))) if (part.type !== 'literal') p[part.type] = Number(part.value);
  return { y: p.year, mo: p.month, d: p.day, h: p.hour === 24 ? 0 : p.hour, mi: p.minute, s: p.second };
}

const asUtc = (/** @type {Wall} */ w) => Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s);

/**
 * The instant a wall-clock time in a zone names. In the hour a clock change skips, the
 * time an hour later; in the hour it repeats, the first.
 * @param {Wall} wall
 * @param {string | null} zone null: the device's
 */
export function instantOf(wall, zone) {
  if (!zone) return new Date(wall.y, wall.mo - 1, wall.d, wall.h, wall.mi, wall.s).getTime();
  const guess = asUtc(wall);
  let ms = guess - (asUtc(wallAt(guess, zone)) - guess);
  // Once more, for an instant on the other side of a clock change from the guess.
  const off = asUtc(wallAt(ms, zone)) - ms;
  ms = guess - off;
  return ms;
}
