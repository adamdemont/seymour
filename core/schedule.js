// A source's learned schedule (11.6): which days it usually posts on and around what hour,
// from when its posts came out, on this device's clock. Nothing is said for a source with
// too few posts or no pattern: a guess would mislead.

/**
 * @param {number[]} times when its posts came out, in milliseconds
 * @returns {{ days: number[], mostDays: boolean, hour: number | null } | null} days 0 (Sunday) to 6
 */
export function learnSchedule(times) {
  if (times.length < 6) return null;
  const byDay = Array(7).fill(0);
  const byHour = Array(24).fill(0);
  for (const at of times) {
    const d = new Date(at);
    byDay[d.getDay()] += 1;
    byHour[d.getHours()] += 1;
  }
  const most = Math.max(...byDay);
  const days = byDay.map((n, i) => (n >= 2 && n >= most * 0.6 ? i : -1)).filter((i) => i >= 0);
  if (!days.length) return null;
  // The hour most of them come out around: an hour either side counts.
  let hour = null;
  let best = 0;
  for (let h = 0; h < 24; h++) {
    const near = byHour[(h + 23) % 24] + byHour[h] + byHour[(h + 1) % 24];
    if (near > best || (near === best && byHour[h] > byHour[hour ?? 0])) { best = near; hour = h; }
  }
  if (best < times.length * 0.5) hour = null;
  return { days, mostDays: days.length >= 5, hour };
}
