// Occasions (0.13): things in other sections that happen at a time, offered as events. The
// Events settings switch each kind on or off; one you accept becomes an Events item linked
// back to where it came from (db/v2/store.js, occasion), and isn't offered again.
//
// Built here: premieres and streams from Videos (their start time is in VideoDetails), and
// favorites' anniversaries ("a year ago today"). Dates written inside posts, and a show's
// expected next episode, come with the Events slice (R5), which owns how they're read.

const DAY = 86_400_000;

/**
 * Upcoming premieres and streams in the next `days` days not yet made into events.
 * @param {any} db
 * @param {number} now
 * @param {number} [days]
 * @returns {{ originId: number, title: string, startsAt: number, url: string | null }[]}
 */
export function premieresToOffer(db, now, days = 14) {
  return db.selectObjects(`SELECT i.ID AS originId, i.Name AS title, v.StartsAt AS startsAt, i.PostURL AS url
    FROM VideoDetails v JOIN Posts i ON i.ID = v.PostID
    WHERE v.StartsAt BETWEEN ? AND ? AND i.Kind IN ('Premiere', 'Live', 'Upcoming') AND NOT i.InTrash
      AND NOT EXISTS (SELECT 1 FROM Posts o WHERE o.OriginItemID = i.ID)
    ORDER BY v.StartsAt`, [now, now + days * DAY]);
}

/**
 * Favorites whose anniversary (of when you saved them) falls in the next `days` days, a
 * whole number of years on, in the device's time zone (offsetMinutes from UTC, as
 * Date.getTimezoneOffset gives with its sign flipped).
 * @param {any} db
 * @param {number} now
 * @param {number} offsetMinutes
 * @param {number} [days]
 * @returns {{ originId: number, title: string, section: string, years: number, on: number }[]}
 */
export function anniversariesToOffer(db, now, offsetMinutes, days = 7) {
  const local = (/** @type {number} */ t) => new Date(t + offsetMinutes * 60_000);
  const today = local(now);
  const out = [];
  for (const r of db.selectObjects(`SELECT ID AS originId, Name AS title, Section AS section, FavoritedAt AS at FROM Posts
    WHERE IsFavorite AND NOT InTrash AND FavoritedAt < ? AND NOT EXISTS (SELECT 1 FROM Posts o WHERE o.OriginItemID = Posts.ID AND o.AddedBy = 'Occasion')`, [now - 300 * DAY])) {
    const saved = local(r.at);
    for (let y = today.getUTCFullYear(); y <= today.getUTCFullYear() + 1; y += 1) {
      const on = Date.UTC(y, saved.getUTCMonth(), saved.getUTCDate()) - offsetMinutes * 60_000;
      const startOfToday = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - offsetMinutes * 60_000;
      if (on >= startOfToday && on < startOfToday + days * DAY && y > saved.getUTCFullYear()) {
        out.push({ originId: r.originId, title: r.title, section: r.section, years: y - saved.getUTCFullYear(), on });
        break;
      }
    }
  }
  return out.sort((a, b) => a.on - b.on);
}
