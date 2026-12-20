// Fitness (Health; modules redesign, December 16; prototype "Fitness"): your workouts and your
// sleep, over weeks rather than one day. Commons Workouts and SleepLog, your own rows. Miles,
// minutes and hours only as you gave them: nothing is estimated.

import { t } from '@core/catalog.js';
import { RecordsScreen, moment } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

const WEEK = 7 * 86_400_000;
const DISTANCE = ['Running', 'Walking', 'Cycling', 'Swimming'];

/** Minutes as "45 min" or "1 h 30 min". @param {number} m */
export function duration(m) {
  const h = Math.floor(m / 60), r = Math.round(m % 60);
  return h ? (r ? t('frame.fitness.hm', { h, m: r }) : t('frame.fitness.h', { h })) : t('frame.fitness.m', { m: r });
}

/** A run's or walk's pace as "10:30 /mi", from its minutes and miles. @param {number | null} minutes @param {number | null} miles */
export function pace(minutes, miles) {
  if (!minutes || !miles) return null;
  const per = minutes / miles, m = Math.floor(per), s = Math.round((per - m) * 60);
  return s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, '0')}`;
}

/** Whether a moment falls in the week that ended i weeks ago. @param {number} at @param {number} i */
const inWeek = (at, i) => at >= Date.now() - (i + 1) * WEEK && Date.now() - i * WEEK > at;

/** A night's length in minutes, if it has a start. @param {any} r */
const slept = (r) => (r.SleepStart && r.SleepEnd > r.SleepStart ? (r.SleepEnd - r.SleepStart) / 60_000 : null);

/** A time of day: "11:15 PM". @param {number} ms */
const clock = (ms) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** Last night, 11 PM to 7 AM, as this device's time. */
function lastNight() {
  const end = new Date(); end.setHours(7, 0, 0, 0);
  const start = new Date(end); start.setDate(start.getDate() - 1); start.setHours(23, 0, 0, 0);
  return { SleepStart: start.getTime(), SleepEnd: end.getTime() };
}

/** The key of a workout done again, kept so Undo takes back that one. @type {Map<string, string>} */
const again = new Map();

/** @type {RecordModule} */
export const FITNESS = {
  id: 'fitness', group: 'health', icon: 'dumbbell',
  sub: (all) => {
    const week = all.workouts.filter((w) => w.StartedAt >= Date.now() - WEEK);
    if (!all.workouts.length && !all.sleep.length) return t('frame.fitness.subEmpty');
    return t('frame.fitness.sub', { n: week.length, minutes: duration(week.reduce((n, w) => n + (w.DurationMinutes ?? 0), 0)) });
  },
  tabs: [
    {
      id: 'workouts', table: 'Workouts', query: 'fitness.workouts', icon: 'dumbbell',
      fields: [{ col: 'WorkoutType', words: true }, { col: 'Name', hint: true }, { col: 'StartedAt' }, { col: 'DurationMinutes' },
        { col: 'DistanceMiles', show: (v) => DISTANCE.includes(v.WorkoutType) }, { col: 'CaloriesBurned', hint: true, table: false }, { col: 'AvgHeartRate', table: false }, { col: 'Notes', table: false }],
      defaults: (rows) => ({ WorkoutType: rows[0]?.WorkoutType ?? 'Walking', StartedAt: Date.now() }),
      title: (r) => r.Name || t(`frame.fitness.o.WorkoutType.${r.WorkoutType}`),
      meta: (r) => [
        r.Name ? t(`frame.fitness.o.WorkoutType.${r.WorkoutType}`) : null,
        moment(r.StartedAt),
        r.DurationMinutes ? duration(r.DurationMinutes) : null,
        r.DistanceMiles ? t('frame.fitness.miles', { n: Math.round(r.DistanceMiles * 100) / 100 }) : null,
        (r.WorkoutType === 'Running' || r.WorkoutType === 'Walking') && pace(r.DurationMinutes, r.DistanceMiles) ? t('frame.fitness.pace', { pace: pace(r.DurationMinutes, r.DistanceMiles) ?? '' }) : null,
        r.CaloriesBurned ? t('frame.fitness.calories', { n: r.CaloriesBurned }) : null,
        r.AvgHeartRate ? t('frame.fitness.heart', { n: r.AvgHeartRate }) : null,
      ],
      text: (r) => r.Notes,
      stats: (rows) => {
        const week = rows.filter((w) => w.StartedAt >= Date.now() - WEEK);
        const weeks = Array.from({ length: 8 }, (_, i) => rows.filter((w) => inWeek(w.StartedAt, i)).reduce((n, w) => n + (w.DurationMinutes ?? 0), 0)).reverse();
        const miles = week.reduce((n, w) => n + (w.DistanceMiles ?? 0), 0);
        return [
          { label: t('frame.fitness.stat.workouts'), value: week.length, note: t('frame.fitness.stat.week') },
          { label: t('frame.fitness.stat.time'), value: duration(weeks[7]), note: t('frame.fitness.stat.weekLine'), spark: weeks },
          { label: t('frame.fitness.stat.miles'), value: Math.round(miles * 10) / 10, note: t('frame.fitness.stat.week') },
        ];
      },
      actions: [{
        id: 'again', icon: 'repeat', label: 'frame.fitness.again',
        run: (r) => {
          const at = Date.now(), k = `${r.key.split('@')[0]}@${at}`;
          again.set(r.key, k);
          return [{ o: 'put', t: 'Workouts', k, v: { Name: r.Name, WorkoutType: r.WorkoutType, StartedAt: at, DurationMinutes: r.DurationMinutes, DistanceMiles: r.DistanceMiles, CreatedAt: at } }];
        },
        said: (r) => t('frame.fitness.againSaid', { name: r.Name || t(`frame.fitness.o.WorkoutType.${r.WorkoutType}`) }),
        undo: (r) => [{ o: 'del', t: 'Workouts', k: again.get(r.key) ?? `${r.key}@none` }],
      }],
    },
    {
      id: 'sleep', table: 'SleepLog', query: 'fitness.sleep', icon: 'bed',
      fields: [{ col: 'SleepStart' }, { col: 'SleepEnd' }, { col: 'Quality', hint: true }, { col: 'Notes', wide: true }],
      defaults: () => lastNight(),
      title: (r) => {
        const m = slept(r);
        return m ? t('frame.fitness.night', { length: duration(m), date: new Date(r.SleepEnd).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) })
          : t('frame.fitness.woke', { when: moment(r.SleepEnd) });
      },
      meta: (r) => [r.SleepStart ? t('frame.fitness.span', { from: clock(r.SleepStart), to: clock(r.SleepEnd) }) : null, r.Quality ? t('frame.fitness.quality', { n: r.Quality }) : null],
      badges: (r) => [r.SleepStart && r.SleepStart >= r.SleepEnd && { text: t('frame.fitness.check'), tone: /** @type {const} */ ('warn') }],
      text: (r) => r.Notes,
      stats: (rows) => {
        const nights = rows.filter((r) => r.SleepEnd >= Date.now() - WEEK).map(slept).filter((m) => m != null);
        const avg = nights.length ? nights.reduce((a, b) => a + /** @type {number} */ (b), 0) / nights.length : null;
        const recent = rows.slice(0, 14).map(slept).filter((m) => m != null).reverse();
        const q = rows.filter((r) => r.SleepEnd >= Date.now() - WEEK && r.Quality);
        return [
          { label: t('frame.fitness.stat.average'), value: avg != null ? duration(avg) : t('frame.fitness.stat.none'), note: t('frame.fitness.stat.nights', { n: nights.length }), spark: /** @type {number[]} */ (recent) },
          { label: t('frame.fitness.stat.quality'), value: q.length ? String(Math.round((q.reduce((n, r) => n + r.Quality, 0) / q.length) * 10) / 10) : t('frame.fitness.stat.none'), note: q.length ? t('frame.fitness.stat.of5') : undefined },
        ];
      },
    },
  ],
};

export function FitnessScreen() {
  useWords('fitness');
  return <RecordsScreen m={FITNESS} />;
}
