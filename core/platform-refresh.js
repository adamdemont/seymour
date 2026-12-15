// What YouTube's API gave is kept no longer than 30 days without being fetched again
// (YouTube API Services Developer Policies, III.E.4; the privacy policy, YouTube). Each
// video is in one of 30 groups by its row number, and each day this device fetches one
// group's details again: its title, description, picture and length. A day missed is
// caught up the next time Seymour runs, so no video goes longer than 30 days. A video
// YouTube no longer has keeps only its title and your own marks and notes: its
// description, picture and length are removed. app/platform-refresh.js runs it.

export const REFRESH_DAYS = 30;
const DAY = 86_400_000;

/** The day number of a time, in days since 1970 (UTC). @param {number} at */
export const dayOf = (at) => Math.floor(at / DAY);

/**
 * The groups due today, after the last day this device refreshed: none on the same day,
 * every one after 30 days or more (or never).
 * @param {number | null} lastDay
 * @param {number} today
 * @returns {number[]}
 */
export function groupsDue(lastDay, today) {
  const from = lastDay == null || !Number.isFinite(lastDay) ? today - REFRESH_DAYS : Math.max(lastDay, today - REFRESH_DAYS);
  const groups = [];
  for (let d = from + 1; d <= today; d += 1) groups.push(((d % REFRESH_DAYS) + REFRESH_DAYS) % REFRESH_DAYS);
  return groups;
}

/**
 * @typedef {{ key: string, id: string, title: string, summary: string | null, image: string | null, duration: number | null }} Stored
 * @typedef {{ id: string, title?: string | null, description?: string | null, image?: string | null, duration?: number | null }} Fetched
 */

/**
 * The changes that bring stored videos up to date with what YouTube answered: an update
 * where something moved, the removal of YouTube's details where it no longer has the video.
 * @param {Stored[]} stored the videos asked about
 * @param {Fetched[]} answers YouTube's answer (a video that's gone isn't in it)
 * @param {(html: string) => string} clean what the checker does to a description before it's kept
 */
export function refreshChanges(stored, answers, clean) {
  const by = new Map(answers.filter((a) => a?.id).map((a) => [a.id, a]));
  /** @type {{ o: 'put', t: 'Posts', k: string, v: Record<string, unknown>, again: true }[]} */
  const changes = [];
  for (const s of stored) {
    const a = by.get(s.id);
    /** @type {Record<string, unknown>} */ const v = {};
    if (!a) {
      if (s.summary != null) v['PostBodies.Summary'] = null;
      if (s.image != null) v['PostBodies.ImageURL'] = null;
      if (s.duration != null) v['VideoDetails.DurationSeconds'] = null;
    } else {
      const title = typeof a.title === 'string' && a.title.trim() ? a.title : null;
      if (title && title !== s.title) v.Title = title;
      // A description the answer left out is left as it is; one YouTube emptied goes.
      if (a.description !== undefined) {
        const summary = typeof a.description === 'string' && a.description.trim() ? clean(a.description) || null : null;
        if (summary !== s.summary) v['PostBodies.Summary'] = summary;
      }
      const image = typeof a.image === 'string' && /^https:\/\//.test(a.image) ? a.image : null;
      if (image && image !== s.image) v['PostBodies.ImageURL'] = image;
      const duration = Number.isFinite(a.duration) ? /** @type {number} */ (a.duration) : null;
      if (duration != null && duration !== s.duration) v['VideoDetails.DurationSeconds'] = duration;
    }
    if (Object.keys(v).length) changes.push({ o: 'put', t: 'Posts', k: s.key, v, again: true });
  }
  return changes;
}
