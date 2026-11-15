// An event's date written in words (modules/events.md; 7.1): calendars that publish an RSS
// feed instead of iCal (Trumba, many venue and library sites) put the date at the top of
// each item: "Sunday, November 15, 2026, 9 – 11am". Read in the device's own time, as the
// page means it; a date with no time is a whole day.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_NAMES = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const MONTH = `(${MONTH_NAMES})\\.?`;
const DAYNAME = '(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\\.?,?\\s+)?';
const time = (/** @type {string} */ n) => `(?<h${n}>\\d{1,2})(?::(?<m${n}>\\d{2}))?\\s*(?<p${n}>a\\.?m\\.?|p\\.?m\\.?)?`;
// A date ("Sunday, November 15, 2026"), maybe running to another ("- November 17, 2026" or
// "- 17"), then maybe a time ("8:45 – 11am"), the time perhaps after "Event Time:".
const DATE = new RegExp(`${DAYNAME}(?<mon>${MONTH.replace('(', '(?:')})\\s+(?<d>\\d{1,2})(?:st|nd|rd|th)?,?\\s+(?<y>\\d{4})`
  + `(?:\\s*(?:-|–|—|to|through|thru)\\s*${DAYNAME}(?:(?<mon2>${MONTH.replace('(', '(?:')})\\s+)?(?<d2>\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(?<y2>\\d{4}))?(?![\\d:]))?`
  + `(?:[\\s,]*(?:(?:event\\s+)?times?\\s*:?\\s*)?(?:at\\s+|from\\s+)?${time('1')}(?:\\s*(?:-|–|—|to|until)\\s*${time('2')})?(?![\\d,]))?`, 'i');

/** HTML as plain text, with dashes and spaces kept. @param {string} html */
export function textOf(html) {
  return html.replace(/<[^>]+>/g, ' ').replace(/&(nbsp|#160|#xa0);/gi, ' ').replace(/&(ndash|mdash|#8211|#8212|#x2013|#x2014);/gi, '–')
    .replace(/&amp;/gi, '&').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\bnoon\b/gi, '12pm').replace(/\bmidnight\b/gi, '12am').replace(/\s+/g, ' ');
}

/** A clock time to hours, with its half of the day, or the other end's when it has none. @param {string | undefined} h @param {string | undefined} m @param {string | undefined} half @param {string | undefined} otherHalf */
function hours(h, m, half, otherHalf) {
  if (h == null) return null;
  let n = Number(h);
  const mins = Number(m ?? 0);
  if (n > 23 || mins > 59) return null;
  const p = (half ?? otherHalf ?? '').toLowerCase().replace(/\./g, '');
  if (p === 'pm' && n < 12) n += 12;
  if (p === 'am' && n === 12) n = 0;
  return { h: n, m: mins };
}

/** A time written alone, with its half of the day: "3:15 p.m.", "7pm", "10:30 AM". */
const LONE_TIME = /\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/i;
const NUMERIC = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s*(?:-|–|—|to|through|thru)\s*(\d{1,2})\/(\d{1,2})\/(\d{4}))?/;
const NO_YEAR = new RegExp(`\\b(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\\.?,?\\s+(${MONTH_NAMES})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\s*,?\\s*\\d{4})`, 'i');

/**
 * A moment from a day and maybe a time, here; a whole day (midnight UTC) without one.
 * @param {{ y: number, mo: number, d: number }} day mo from 0 @param {{ h: number, m: number } | null} at
 */
const momentOn = (day, at) => (at ? new Date(day.y, day.mo, day.d, at.h, at.m).getTime() : Date.UTC(day.y, day.mo, day.d));

/** The first time written within a little of a date, when none is next to it. @param {string} rest */
function nearbyTime(rest) {
  const m = LONE_TIME.exec(rest.slice(0, 120));
  return m ? hours(m[1], m[2], m[3], undefined) : null;
}

/**
 * The first date written in some words: its start and end here, or a whole day.
 * Besides "Sunday, November 15, 2026, 9 – 11am": "11/17/2026 to 11/20/2026" (US order), and,
 * given when the item was published (`ref`), a date without its year ("Saturday, Nov. 21",
 * the next one on or after it), with a time written near it ("kickoff at 3:15 p.m.").
 * @param {string} html
 * @param {{ ref?: number | null }} [o]
 * @returns {{ startsAt: number, endsAt: number | null, allDay: boolean } | null}
 */
export function dateInText(html, { ref = null } = {}) {
  const text = textOf(html).slice(0, 2000);
  const full = written(text);
  if (full) return full;
  const n = NUMERIC.exec(text);
  if (n) {
    const day = { y: Number(n[3]), mo: Number(n[1]) - 1, d: Number(n[2]) };
    if (day.mo >= 0 && day.mo < 12 && day.d >= 1 && day.d <= 31 && day.y >= 1990 && day.y <= 2100) {
      const last = n[4] ? { y: Number(n[6]), mo: Number(n[4]) - 1, d: Number(n[5]) } : null;
      const at = nearbyTime(text.slice(n.index + n[0].length));
      if (!at) return { startsAt: momentOn(day, null), endsAt: last ? momentOn(last, null) + 86_400_000 : null, allDay: true };
      return { startsAt: momentOn(day, at), endsAt: last ? new Date(last.y, last.mo, last.d, 23, 59).getTime() : null, allDay: false };
    }
  }
  if (ref == null) return null;
  const y = NO_YEAR.exec(text);
  if (!y) return null;
  const mo = MONTHS.indexOf(y[1].slice(0, 3).toLowerCase());
  const d = Number(y[2]);
  if (mo < 0 || d < 1 || d > 31) return null;
  // The year that puts it on or after a month before it was published.
  const base = new Date(ref);
  let year = base.getFullYear();
  if (new Date(year, mo, d).getTime() < ref - 30 * 86_400_000) year += 1;
  const at = nearbyTime(text.slice(y.index + y[0].length));
  return { startsAt: momentOn({ y: year, mo, d }, at), endsAt: null, allDay: !at };
}

/**
 * A date written in full, with its year.
 * @param {string} text
 * @returns {{ startsAt: number, endsAt: number | null, allDay: boolean } | null}
 */
function written(text) {
  const m = DATE.exec(text);
  if (!m?.groups) return null;
  const g = m.groups;
  const monthOf = (/** @type {string | undefined} */ v) => (v ? MONTHS.indexOf(v.slice(0, 3).toLowerCase()) : -1);
  const mo = monthOf(g.mon);
  const y = Number(g.y);
  const d = Number(g.d);
  if (mo < 0 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  // The last day, when it runs over several.
  const mo2 = g.mon2 ? monthOf(g.mon2) : mo;
  const d2 = g.d2 ? Number(g.d2) : d;
  const y2 = g.y2 ? Number(g.y2) : y;
  const lastDay = mo2 >= 0 && d2 >= 1 && d2 <= 31 ? { y: y2, mo: mo2, d: d2 } : { y, mo, d };
  // "9 – 11am": the start takes the end's half of the day, unless that would make it later.
  let start = hours(g.h1, g.m1, g.p1, g.p2);
  const end = hours(g.h2, g.m2, g.p2, g.p1);
  if (start && end && !g.p1 && g.p2 && start.h + start.m / 60 > end.h + end.m / 60 && start.h >= 12) start = { h: start.h - 12, m: start.m };
  const several = lastDay.y !== y || lastDay.mo !== mo || lastDay.d !== d;
  if (!start) return { startsAt: Date.UTC(y, mo, d), endsAt: several ? Date.UTC(lastDay.y, lastDay.mo, lastDay.d) + 86_400_000 : null, allDay: true };
  const startsAt = new Date(y, mo, d, start.h, start.m).getTime();
  let endsAt = end ? new Date(lastDay.y, lastDay.mo, lastDay.d, end.h, end.m).getTime() : several ? new Date(lastDay.y, lastDay.mo, lastDay.d, 23, 59).getTime() : null;
  if (endsAt != null && endsAt <= startsAt) endsAt += 86_400_000; // past midnight
  return { startsAt, endsAt, allDay: false };
}
