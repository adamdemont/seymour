// Weather's Plans tab (the prototype's "let it move your plans", December 16): what the next
// nine days' forecast means for what you already have planned. Worked out on the device from
// the forecasts Weather already asks for and your own tasks; nothing new leaves the device.
//
//   - An outdoor task (mow, paint, wash the car, a hike...) due on a wet day at your first
//     place, with the next dry day to move it to.
//   - A freezing night at any place you keep (a hard freeze at 28°F or below).
//   - The good days to be outside at your first place: dry, highs between 55°F and 85°F, and
//     no freeze.

/** @typedef {{ day: string, hi: number, lo: number, rain: number, symbol: string | null }} Day */
/** @typedef {{ key: string, name: string, days: Day[] }} PlaceDays */
/** @typedef {{ key: string, title: string, day: string }} DueTask */
/**
 * @typedef {{ kind: 'rain', task: DueTask, rain: number, to: string | null }
 *   | { kind: 'freeze', place: PlaceDays, day: string, lo: number, hard: boolean }
 *   | { kind: 'good', place: PlaceDays, days: string[] }} Plan
 */

/** Words in a task's title that mean it happens outside. Whole words, any case. */
export const OUTDOOR = /\b(mow(ing)?|lawn|yard ?work|yard|garden(ing)?|weed(ing)?|plant(ing)?|rake|raking|leaves|mulch(ing)?|prune|pruning|hedges?|trim the|car wash|wash (the |my )?(car|truck|van)|paint(ing)?|deck|fence|gutters?|roof|(pressure|power)[ -]?wash(ing)?|grill(ing)?|bbq|barbecue|cookout|picnic|hike|hiking|bik(e|ing)|cycling|jog(ging)?|beach|pool|camp(ing)?|fishing|golf|tennis|pickleball|patio|porch|driveway|shed|outside|outdoors?)\b/i;

/** A wet day: a tenth of an inch of rain or more. */
export const WET_MM = 2.5;
/** A dry day: less than about two hundredths of an inch. */
export const DRY_MM = 0.5;
/** Freezing (32°F) and a hard freeze (28°F), in °C. */
export const FREEZE_C = 0;
export const HARD_FREEZE_C = -2.2;
/** A good day to be outside: highs from 55°F to 85°F, in °C. */
export const GOOD_LOW_C = 12.8;
export const GOOD_HIGH_C = 29.4;

const isWet = (/** @type {Day} */ d) => d.rain >= WET_MM || /thunder|snow|sleet/.test(d.symbol ?? '');
const isDry = (/** @type {Day} */ d) => d.rain < DRY_MM && !/rain|thunder|snow|sleet/.test(d.symbol ?? '');

/**
 * What the forecast means for your plans, most pressing first: wet outdoor tasks by their
 * day, then freezes by their night, then the good days.
 * @param {{ home: PlaceDays | null, places: PlaceDays[], tasks: DueTask[] }} p
 * @returns {Plan[]}
 */
export function plansFrom({ home, places, tasks }) {
  /** @type {Plan[]} */ const out = [];
  if (home) {
    const byDay = new Map(home.days.map((d) => [d.day, d]));
    for (const task of [...tasks].sort((a, b) => a.day.localeCompare(b.day))) {
      if (!OUTDOOR.test(task.title)) continue;
      const day = byDay.get(task.day);
      if (!day || !isWet(day)) continue;
      const to = home.days.find((d) => d.day > task.day && isDry(d))?.day ?? null;
      out.push({ kind: 'rain', task, rain: day.rain, to });
    }
  }
  /** @type {Plan[]} */ const freezes = [];
  for (const place of places) {
    const cold = place.days.find((d) => d.lo <= FREEZE_C);
    if (cold) freezes.push({ kind: 'freeze', place, day: cold.day, lo: cold.lo, hard: cold.lo <= HARD_FREEZE_C });
  }
  freezes.sort((a, b) => (/** @type {any} */ (a).day).localeCompare(/** @type {any} */ (b).day));
  out.push(...freezes);
  if (home) {
    const good = home.days.filter((d) => isDry(d) && d.hi >= GOOD_LOW_C && d.hi <= GOOD_HIGH_C && d.lo > FREEZE_C).map((d) => d.day);
    if (good.length) out.push({ kind: 'good', place: home, days: good.slice(0, 5) });
  }
  return out;
}

/**
 * A due time moved to another day, keeping its time of day (device time).
 * @param {number} dueAt @param {string} from YYYY-MM-DD @param {string} to YYYY-MM-DD
 */
export function movedDue(dueAt, from, to) {
  const days = Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
  const d = new Date(dueAt);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

/** A device-time day, YYYY-MM-DD. @param {number} at */
export function localDay(at) {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
