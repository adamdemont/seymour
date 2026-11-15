// An event's date written in words (modules/events.md; 7.1): calendars that publish an RSS
// feed instead of iCal (Trumba, many venue and library sites) put the date at the top of
// each item: "Sunday, November 15, 2026, 9 – 11am". Read in the device's own time, as the
// page means it; a date with no time is a whole day.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const TIME = '(\\d{1,2})(?::(\\d{2}))?\\s*(a\\.?m\\.?|p\\.?m\\.?)?';
const DATE = new RegExp(`(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\\.?,?\\s+)?${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})(?:,?\\s*(?:at\\s+|from\\s+)?${TIME}(?:\\s*(?:-|–|—|to|until)\\s*${TIME})?)?`, 'i');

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

/**
 * The first date written in some words: its start and end here, or a whole day.
 * @param {string} html
 * @returns {{ startsAt: number, endsAt: number | null, allDay: boolean } | null}
 */
export function dateInText(html) {
  const m = DATE.exec(textOf(html).slice(0, 2000));
  if (!m) return null;
  const [, mon, day, year, h1, m1, half1, h2, m2, half2] = m;
  const mo = MONTHS.indexOf(mon.slice(0, 3).toLowerCase());
  const y = Number(year);
  const d = Number(day);
  if (mo < 0 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  // "9 – 11am": the start takes the end's half of the day, unless that would make it later.
  let start = hours(h1, m1, half1, half2);
  const end = hours(h2, m2, half2, half1);
  if (start && end && !half1 && half2 && start.h + start.m / 60 > end.h + end.m / 60 && start.h >= 12) start = { h: start.h - 12, m: start.m };
  if (!start) return { startsAt: Date.UTC(y, mo, d), endsAt: null, allDay: true };
  const startsAt = new Date(y, mo, d, start.h, start.m).getTime();
  let endsAt = end ? new Date(y, mo, d, end.h, end.m).getTime() : null;
  if (endsAt != null && endsAt <= startsAt) endsAt += 86_400_000; // past midnight
  return { startsAt, endsAt, allDay: false };
}
