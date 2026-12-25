// What the Fitness tools share: my workouts, what I own where, sore places and which exercises fit. Not a module.
import { addTo, asDay, daysBetween, today } from '../core/dates.js';
import { key } from './food.js';
import { meId, mine, num, sum } from './health.js';

/** Someone's workouts, oldest first. */
export const work = (s, id, from = '0', to = '9999') => s.where('Workouts', (w) => mine(s, id)(w) && asDay(w.StartedAt) >= from && asDay(w.StartedAt) <= to).sort((a, b) => a.StartedAt - b.StartedAt);
export const clock = (sec) => { const x = Math.max(0, Math.round(sec)); const h = Math.floor(x / 3600); const m = Math.floor((x % 3600) / 60); const r = String(x % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`; };
/** A time in words, for reading aloud: 8 min 41 sec, or 1 hr 52 min. */
export const long = (sec) => { const x = Math.max(0, Math.round(num(sec))); const h = Math.floor(x / 3600); const m = Math.floor((x % 3600) / 60); const r = x % 60; return h ? `${h} hr${m ? ` ${m} min` : ''}` : m ? `${m} min${r ? ` ${r} sec` : ''}` : `${r} sec`; };
export const mi = (n) => `${Math.round(num(n) * 10) / 10} mi`;
export const exName = (s, id) => s.get('FitnessExercises', id)?.Name ?? 'An exercise';
export const FOOT = ['Running', 'Walking', 'Hiking', 'Dog walk'];
export const STOP = 'Stop and call 911 for chest pain or pressure, fainting, or trouble breathing that does not ease with rest.';

/** Minutes that count: moderate as they are, vigorous twice, light not at all. */
export const counts = (w) => num(w.DurationMinutes) * ({ Vigorous: 2, Moderate: 1 }[w.Effort] ?? 0);
export const strong = (w) => ['Strength', 'Pilates', 'Climbing'].includes(w.WorkoutType);
export const load = (w) => num(w.TrainingLoad, null) ?? num(w.DurationMinutes) * num(w.EffortRating, { Light: 2, Moderate: 4, Vigorous: 7 }[w.Effort] ?? 3);

/** The equipment at a place: Home, Gym, Work, Outdoors or Travel. */
export const kit = (s, place) => new Set(s.where('MyFitnessEquipment', (m) => m.KeptWhere === place && !m.IsOutOfOrder).map((m) => m.FitnessEquipmentID));
/** Equipment an exercise needs, as groups: any one of a group will do. EitherOrText ties a dumbbell or a kettlebell into one group. */
export const needGroups = (s, ex) => { const rows = s.where('ExerciseEquipment', { FitnessExerciseID: ex.ID }); const out = new Map(); for (const e of rows) { const k = e.EitherOrText || (e.IsRequired ? `one${e.ID}` : null); if (k) out.set(k, [...(out.get(k) ?? []), e.FitnessEquipmentID]); } return [...out.values()]; };
/** Pool moves need a pool, and moves for a residual limb belong only to that program. */
export const special = (ex) => (/^Pool: /.test(ex.Name) ? 'pool' : /^Leg amputation: /.test(ex.Name) ? 'limb' : null);
export const missing = (s, ex, have) => (special(ex) && !have.has(special(ex)) ? [special(ex) === 'pool' ? 'pool' : 'leg amputation program'] : needGroups(s, ex).filter((g) => !g.some((e) => have.has(e))).map((g) => g.map((e) => s.get('FitnessEquipment', e)?.Name.toLowerCase()).filter(Boolean).join(' or ')));
export const dumbbells = (s, ids = null) => [...new Set(s.where('MyFitnessEquipment', (m) => m.KeptWhere === 'Home' && m.WeightPounds && !m.IsPlate && !m.IsBar && !m.IsOutOfOrder && (!ids || ids.includes(m.FitnessEquipmentID))).flatMap(settingsOf))].sort((a, b) => a - b);
/** Every weight one thing can be set to: one number, or steps up to its top. */
const settingsOf = (m) => { const lo = num(m.WeightPounds); const top = num(m.MaxWeightPounds, 0); const step = num(m.StepPounds, 0); if (!(top > lo) || !(step > 0)) return [lo]; const out = []; for (let w = lo; w <= top + 0.01 && out.length < 200; w += step) out.push(Math.round(w * 100) / 100); return out; };
/** What a machine or an adjustable set at home or the gym can be set to for an exercise, or nothing if you haven't said. */
export const weightsFor = (s, ex) => { const ids = s.where('ExerciseEquipment', { FitnessExerciseID: ex.ID }).map((e) => e.FitnessEquipmentID); const own = dumbbells(s, ids); return own.length ? own : [...new Set(s.where('MyFitnessEquipment', (m) => ids.includes(m.FitnessEquipmentID) && m.MaxWeightPounds && m.StepPounds && !m.IsOutOfOrder).flatMap(settingsOf))].sort((a, b) => a - b); };

/** Places that hurt now. */
export const sore = (s, id) => s.where('BodyLimits', (b) => mine(s, id)(b) && b.IsActive && (b.SinceDate ?? '0') <= today());
export const sheet = (s, id) => { const p = s.where('FitnessPrograms', (x) => mine(s, id)(x) && x.ProgramKind === 'Physical therapy' && x.Status === 'Active').map((x) => x.ID); const d = s.where('ProgramDays', (x) => p.includes(x.FitnessProgramID)).map((x) => x.ID); return s.where('ProgramExercises', (x) => d.includes(x.ProgramDayID) && onNow(x)); };
/** An exercise that has started and hasn't been taken off the plan. */
export const onNow = (x, day = today()) => (!x.FromDate || x.FromDate <= day) && (!x.UntilDate || x.UntilDate >= day);
/** A doctor said no exercise at all, and hasn't cleared it yet. */
export const stopped = (s, id) => sore(s, id).find((b) => b.StopsAllExercise && !(b.ClearedDate && b.ClearedDate <= today())) ?? null;
/** The most someone may lift: the doctor's limit or the one set for this exercise, whichever is lower. */
export const liftCap = (s, id, ex) => { const c = sore(s, id).flatMap((b) => [b.MaxLiftPounds, ...s.where('BodyLimitExercises', (x) => x.BodyLimitID === b.ID && x.FitnessExerciseID === ex?.ID).map((x) => x.MaxWeightPounds)]).filter((x) => num(x) > 0).map((x) => num(x)); return c.length ? Math.min(...c) : null; };
/** Weeks into a pregnancy now, or null. */
export const weeksPregnant = (s, id) => { const p = s.where('Pregnancies', (x) => mine(s, id)(x) && x.Status === 'Expecting' && (x.DueDate || x.LastPeriodDate))[0]; return p ? Math.floor(daysBetween(p.DueDate ? addTo(p.DueDate, -280, 'days') : p.LastPeriodDate, today()) / 7) : null; };
/** Does an exercise fit someone's sore places? out, light or ok, with the reason. extra: places being tried out. */
export function fitsBody(s, id, ex, extra = []) {
  const limits = [...sore(s, id), ...extra]; const parts = s.where('ExerciseAnatomy', { FitnessExerciseID: ex.ID });
  const no = stopped(s, id); if (no) return { level: 'out', why: 'No exercise until your doctor clears it' };
  if (ex.IsOnBack && num(weeksPregnant(s, id)) >= 14) return { level: 'out', why: 'Flat on your back, after the first three months of pregnancy' };
  for (const b of limits) {
    const place = (s.get('Anatomy', b.AnatomyID)?.Name ?? 'sore place').toLowerCase();
    const own = b.ID ? s.where('BodyLimitExercises', { BodyLimitID: b.ID }).find((x) => x.FitnessExerciseID === ex.ID) : null;
    if (own) { if (own.Choice === 'Skip') return { level: 'out', why: `You said skip it for your ${place}`, swap: own.SwapExerciseID }; if (own.Choice === 'Lighter') return { level: 'light', why: `Keep it light for your ${place}${num(own.MaxWeightPounds) ? `, ${own.MaxWeightPounds} lb or less` : ''}` }; continue; }
    if (sheet(s, id).some((x) => x.FitnessExerciseID === ex.ID)) return { level: 'ok', why: 'On your therapist\'s sheet' };
    const p = parts.find((x) => x.AnatomyID === b.AnatomyID); if (p) return { level: 'out', why: `${p.Role === 'Stresses' ? 'Loads' : 'Works'} your ${place}` };
  }
  return { level: 'ok', why: '' };
}
/** A kinder version of an exercise that fits, or something for the same muscle. */
export function swapFor(s, id, ex, { have = null, extra = [], avoid = [] } = {}) {
  const good = (x) => x && x.ID !== ex.ID && (!special(x) || special(x) === special(ex)) && !avoid.includes(x.ID) && fitsBody(s, id, x, extra).level === 'ok' && (!have || !missing(s, x, have).length);
  const own = fitsBody(s, id, ex, extra).swap; if (own && good(s.get('FitnessExercises', own))) return s.get('FitnessExercises', own);
  const order = ['No equipment', 'Easier', 'Low impact', 'Seated', 'Same muscles', 'One arm'];
  const v = s.where('ExerciseVersions', { FitnessExerciseID: ex.ID }).filter((x) => order.includes(x.VersionType)).sort((a, b) => order.indexOf(a.VersionType) - order.indexOf(b.VersionType)).map((x) => s.get('FitnessExercises', x.OtherExerciseID)).find(good); if (v) return v;
  const m = s.where('ExerciseAnatomy', { FitnessExerciseID: ex.ID }).filter((x) => x.Role === 'Primary').map((x) => x.AnatomyID);
  return s.all('FitnessExercises').find((x) => good(x) && s.where('ExerciseAnatomy', { FitnessExerciseID: x.ID }).some((p) => p.Role === 'Primary' && m.includes(p.AnatomyID))) ?? null;
}
export const muscles = (s, exId, role = 'Primary') => s.where('ExerciseAnatomy', { FitnessExerciseID: exId }).filter((a) => a.Role === role).map((a) => (s.get('Anatomy', a.AnatomyID)?.Name ?? '').replace(/ \(.*/, ''));

/** Every time I did an exercise, newest first, with its working sets. */
export const history = (s, id, exId) => s.where('WorkoutExercises', { FitnessExerciseID: exId }).map((e) => ({ e, w: s.get('Workouts', e.WorkoutID), sets: s.where('WorkoutSets', { WorkoutExerciseID: e.ID }).filter((x) => x.SetType !== 'Warm-up').sort((a, b) => a.SetNumber - b.SetNumber) })).filter((x) => x.w && mine(s, id)(x.w)).sort((a, b) => b.w.StartedAt - a.w.StartedAt);
export function setsText(l) {
  if (!l.length) return 'Done'; const w = l[0].WeightPounds; const same = l.every((x) => x.WeightPounds === w);
  if (l[0].Reps) return `${l.map((x) => (same ? x.Reps : `${x.Reps} at ${x.WeightPounds}`)).join(', ')}${same && w ? ` at ${w} lb` : ''}`;
  if (l[0].Seconds) return `${l.map((x) => clock(x.Seconds)).join(', ')}${l[0].DistanceMiles ? `, ${mi(sum(l, (x) => x.DistanceMiles))}` : ''}`;
  return 'Done';
}
/** How long to hold it, in words: never a time that reads like a clock. */
export const holdText = (sec) => { const x = Math.round(sec); const m = Math.floor(x / 60); const r = x % 60; return x < 60 ? `${x} seconds` : `${m} ${m === 1 ? 'minute' : 'minutes'}${r ? ` ${r} seconds` : ''}`; };
export const goalText = (p) => [p.Sets && p.Sets > 1 ? `${p.Sets} x` : '', p.RepsMin ? (p.RepsMax && p.RepsMax !== p.RepsMin ? `${p.RepsMin} to ${p.RepsMax}` : `${p.RepsMin}`) : p.HoldSeconds ? holdText(p.HoldSeconds) : '', p.WeightPounds ? `at ${p.WeightPounds} lb` : ''].filter(Boolean).join(' ') || 'As you like';
export const programs = (s, id, fn = () => true) => s.where('FitnessPrograms', (p) => !p.IsBuiltIn && mine(s, id)(p) && fn(p));
export const daysOf = (s, p) => s.where('ProgramDays', { FitnessProgramID: p.ID }).sort((a, b) => String(a.PlannedDate ?? '').localeCompare(String(b.PlannedDate ?? '')) || num(a.WeekNumber) - num(b.WeekNumber) || num(a.DayNumber) - num(b.DayNumber));
export const movesOf = (s, d) => s.where('ProgramExercises', { ProgramDayID: d.ID }).sort((a, b) => a.SortOrder - b.SortOrder);
export const planned = (s, id) => programs(s, id, (p) => p.Status === 'Active').flatMap((p) => daysOf(s, p)).filter((d) => d.PlannedDate?.length === 10).sort((a, b) => a.PlannedDate.localeCompare(b.PlannedDate));
export const weekAgo = (n = 6) => addTo(today(), -n, 'days');
export const findEx = (s, text) => { const t = key(text).trim(); if (!t) return null; const l = s.all('FitnessExercises'); return l.find((x) => key(x.Name) === t) ?? l.find((x) => key(x.Name).includes(t)) ?? null; };
export { daysBetween, meId };
