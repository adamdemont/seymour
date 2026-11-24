// Archived copies of dead links (6.8): when an article's page won't give its text, the
// Wayback Machine's copy, found by asking the Internet Archive's availability API for the
// page's address. Asked only when you press Look for an archived copy. Pure.

/** The availability API's address for a page. @param {string} url */
export const waybackQuery = (url) => `https://archive.org/wayback/available?url=${encodeURIComponent(url)}`;

/**
 * The closest archived copy the answer names, or null: its address (on https) and when it
 * was taken. Only a copy of a page that answered 200 then counts.
 * @param {any} body
 * @returns {{ url: string, at: number } | null}
 */
export function closestCopy(body) {
  const c = body?.archived_snapshots?.closest;
  if (!c || c.available !== true || String(c.status) !== '200' || typeof c.url !== 'string') return null;
  let u;
  try { u = new URL(c.url); } catch { return null; }
  if (u.hostname !== 'web.archive.org') return null;
  u.protocol = 'https:';
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?$/.exec(String(c.timestamp ?? ''));
  const at = m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)) : 0;
  return { url: u.href, at };
}
