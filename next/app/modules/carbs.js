// Carbs beside blood sugar: each meal with the number before it and the one after. Used by Dietary and Medical. Not a module.
import { addTo, asDay, nice, niceTime } from '../core/dates.js';
import { atTime } from './entertainment.js';
import { timeOfDay } from './typed.js';
import { facts, gapIn, inEntry, log, nutrient, quiet, QUIET } from './food.js';
import { meId, mine, name, num, own, plural, sh, sum, who } from './health.js';
import { doseRows, insulinNear } from './sensor.js';
import { carbsIn } from './food-body.js';
import { judge } from '../core/redlines.js';

const MIN = 6e4; const GAP = 45 * MIN;
const avg = (l) => (l.length ? Math.round(sum(l) / l.length) : null);
const sugar = (s, id) => s.where('HealthMeasurements', (m) => mine(s, id)(m) && m.MeasurementType === 'Blood glucose' && m.Value !== null && !m.IsLeftOut).sort((a, b) => a.MeasuredAt - b.MeasuredAt);
/** Foods eaten close together are one meal. A drink joins the meal it came with. */
function meals(s, id, from) {
  const f = facts(s); const out = [];
  for (const e of log(s, id, from)) { const c = inEntry(s, f, e, 'Carbohydrate'); const hole = gapIn(s, f, e, 'Carbohydrate'); const last = out.at(-1); const join = last && ((e.MealKey && e.MealKey === last.key) || (e.EatenAt - last.at <= GAP && (e.MealType === last.type || e.DrinkType))); if (join) { last.l.push(e); if (c !== null) last.carbs = num(last.carbs) + c; if (hole) last.gap = true; } else if (!e.DrinkType || c || hole) out.push({ at: e.EatenAt, type: e.MealType, key: e.MealKey, l: [e], carbs: c, gap: hole }); }
  return out;
}
/** Each reading goes to one meal: the one it is linked to, or by the clock, up to an hour before and one to three and a half hours after. */
function pair(s, id, from) {
  const l = meals(s, id, from).map((m) => ({ ...m, before: null, after: null }));
  for (const r of sugar(s, id).filter((x) => asDay(x.MeasuredAt) >= from)) {
    const by = r.FoodLogID ? l.find((m) => m.l.some((e) => e.ID === r.FoodLogID)) : null; const early = by ? r.MeasuredAt <= by.at + 10 * MIN : null;
    const b = by ? (early ? by : null) : l.find((m) => m.at - r.MeasuredAt >= -10 * MIN && m.at - r.MeasuredAt <= 60 * MIN && r.Situation !== 'After a meal');
    if (b) { b.before = r; continue; }
    const a = by ?? [...l].reverse().find((m) => r.MeasuredAt - m.at >= 60 * MIN && r.MeasuredAt - m.at <= 210 * MIN && r.Situation !== 'Before a meal'); if (a) a.after = r;
  }
  return l;
}
const forWho = ({ store: s }) => { const n = nutrient(s, 'Carbohydrate'); const t = n && s.where('NutritionTargets', (x) => x.NutrientID === n.ID && !x.EndDate)[0]; const r = s.where('HealthMeasurements', (m) => m.MeasurementType === 'Blood glucose' && !m.PetID)[0]; return t ? t.PersonID ?? meId(s) : r ? r.PersonID ?? meId(s) : meId(s); };

export const CARBS = {
  key: 'carbs-and-sugar', icon: 'activity', name: 'Carbs and blood sugar', about: 'Each meal with its carbs, any insulin, the number before it and the number after.', resultFirst: true, features: ['F02-19', 'F02-21'],
  words: 'carbs carbohydrates blood sugar glucose diabetes diabetic prediabetes a1c meal spike count carbs insulin units dose type 1 cgm sensor',
  fields: [{ ...who('Whose'), default: forWho }, { key: 'days', label: 'Days to look back', type: 'number', default: 14 }, { key: 'meal', label: 'Add a meal', type: 'text', help: 'What you ate, in a few words.' }, { key: 'type', label: 'Which meal', when: (v) => String(v.meal ?? '').trim() || v.carbs || v.units || v.before || v.after, type: 'select', options: ['Breakfast', 'Lunch', 'Dinner', 'Snack'], default: 'Dinner' }, { key: 'at', label: 'Started eating at', type: 'text', help: 'Such as 6:15 PM. Empty means now, or two hours ago when you add the number after.' }, { key: 'carbs', label: 'Carbs, in grams', type: 'number', help: 'From the label or your count.' }, { key: 'units', label: 'Insulin with it, in units', type: 'number', help: 'Only if you take it. This page writes it down and never works out a dose.' }, { key: 'before', label: 'Blood sugar before', type: 'number', help: 'In mg/dL.' }, { key: 'after', label: 'Two hours after', type: 'number', help: 'In mg/dL. Leave it empty and add it later under Readings.' }],
  run(v, { store: s, today: t }) {
    if (quiet(s)) return QUIET;
    const id = v.who ?? meId(s); const days = Math.min(365, Math.max(1, Math.round(num(v.days, 14)))); const l = pair(s, id, addTo(t, -(days - 1), 'days')); const both = l.filter((m) => m.after); const c = nutrient(s, 'Carbohydrate');
    const goals = c ? s.where('NutritionTargets', (x) => mine(s, id)(x) && x.NutrientID === c.ID && x.PerMeal && !(x.EndDate && x.EndDate < t)) : []; const goalFor = (type) => goals.find((g) => g.MealType === type) ?? goals.find((g) => !g.MealType);
    const goalText = (g) => (g.AmountMax ? `${num(g.Amount)} to ${num(g.AmountMax)} g` : `${g.Direction.toLowerCase()} ${num(g.Amount)} g`);
    // Compare meals with more carbs and fewer, only when each side has at least three.
    const top = (g) => num(g.AmountMax) || num(g.Amount); const split = goals[0] ? top(goals[0]) : null; const rise = (m) => (m.before ? m.after.Value - m.before.Value : null); const known = both.filter((m) => m.carbs !== null && !m.gap && rise(m) !== null); const cut = split ?? [...known.map((m) => m.carbs)].sort((a, b) => a - b)[Math.floor(known.length / 2)]; const more = known.filter((m) => m.carbs > cut); const less = known.filter((m) => m.carbs <= cut); const say = more.length >= 3 && less.length >= 3;
    const wait = l.filter((m) => m.before && !m.after && t === asDay(m.at)).at(-1); const n = name(s, id);
    const lines = [
      ...goals.map((g) => ({ label: `Goal${g.MealType ? ` at ${g.MealType.toLowerCase()}` : ' for each meal'}`, value: goalText(g), note: `From ${({ 'My dietitian': 'the dietitian', 'My doctor': 'the doctor', 'Public guideline': 'a public guideline' })[g.TargetSource] ?? 'your own choice'}` })),
      ...(say ? [{ label: `Up to ${Math.round(cut)} g of carbs`, value: `Up ${avg(less.map(rise))} on average`, note: plural(less.length, 'meal') }, { label: `More than ${Math.round(cut)} g`, value: `Up ${avg(more.map(rise))} on average`, note: plural(more.length, 'meal') }] : []),
      ...(both.length ? [{ label: 'Under 180 two hours after', value: `${both.filter((m) => m.after.Value < 180).length} of ${plural(both.length, 'meal')}`, note: 'A common target, says the CDC, with 80 to 130 before a meal. Yours may differ, so ask.' }] : []),
      ...(wait ? [{ label: 'Still to check', value: `${niceTime(wait.at + 2 * 60 * MIN)}`, note: `Two hours after ${wait.l[0].Name}` }] : [])];
    // A line for each meal, not a table: the change is what people look for, and a phone would cut it off.
    const each = [...both].reverse().map((m) => { const g = goalFor(m.type); const r = rise(m); return { label: `${sh(m.at)}, ${m.l.filter((e) => !e.DrinkType).map((e) => e.Name).join(', ') || m.l[0].Name}`, value: m.before ? `${num(m.before.Value)} to ${num(m.after.Value)}` : `${num(m.after.Value)} after`, note: [m.carbs === null ? 'Carbs not known' : `${Math.round(m.carbs)} g of carbs${m.gap ? ' or more' : ''}${g && m.carbs > top(g) ? ', over the goal' : ''}`, insulinNear(s, id, m.at) ? `${plural(insulinNear(s, id, m.at), 'unit')} of insulin` : null, r === null ? null : r > 0 ? `up ${r}` : r < 0 ? `down ${-r}` : 'no change'].filter(Boolean).join('. ') }; });
    const said = v.at ? timeOfDay(v.at, v.type === 'Breakfast' || (v.type === 'Lunch' && /^\s*(?:10|11)\b/.test(v.at)) ? 'am' : 'pm') : null; const typedAt = said ? atTime(t, said) : null; const when = (typedAt !== null && typedAt > Date.now() + 5 * MIN ? typedAt - 1440 * MIN : typedAt) ?? (num(v.after) > 0 ? Date.now() - 120 * MIN : Date.now()); const lost = !!String(v.at ?? '').trim() && !said; const p = own(s, id); const rows = [];
    if (/\b(?:insulin|units?|humalog|novolog|metformin)\b/i.test(v.meal ?? '')) return { headline: 'That isn\'t a meal', steps: ['Put insulin in the units box, and the food in the meal box.', 'Took insulin and haven\'t eaten? Eat now if that is your plan, and check your sugar. Under 70: take 15 grams of fast sugar and check again in 15 minutes.'] };
    const none = /^(?:nothing(?: yet)?|none|no|not yet|skipped(?: it)?)$/i.test(String(v.meal ?? '').trim()); if (none) v = { ...v, meal: '' }; const list = v.meal && num(v.carbs, null) === null ? carbsIn(s, v.meal) : null;
    // The latest number decides. A low before the meal is past once there is a number after it, and sugar for an old low can do harm.
    const b0 = num(v.before, null); const a0 = num(v.after, null); const J = (x) => (x === null ? null : judge('Blood glucose', x)); const latest = a0 !== null ? J(a0) : J(b0); const latestAt = a0 !== null ? Math.min(Date.now(), when + 120 * MIN) : when - 5 * MIN; const old = said && Date.now() - latestAt > 45 * MIN; const odd = [J(b0), J(a0)].find((x) => x?.level === 'ask') ?? null; const sick = odd ?? latest; const was = !odd && a0 !== null && b0 !== null ? J(b0) : null;
    const act = !sick ? null : { ...sick, head: odd ? sick.head : `${a0 !== null ? `${a0} two hours after` : `${b0} before the meal`}. ${sick.head}`, warn: [old && !odd ? `That number is from ${niceTime(latestAt)}. Check again now: the number now decides what to do.` : null, sick.warn].filter(Boolean).join(' ') }; const past = was ? [{ label: 'Before the meal', value: `${b0}. ${was.head.replace(/\. .*$/, '')}, but earlier`, note: b0 < 70 ? 'That low is past. Don\'t take sugar for it now. Tell the doctor about it.' : 'The number after the meal is the one to act on now.' }] : [];
    const units = num(v.units, null); const unitsOdd = units !== null && (units < 0 || units > 100); const carbsOdd = num(v.carbs, null) !== null && (num(v.carbs) < 0 || num(v.carbs) > 500);
    if (unitsOdd || carbsOdd) return { headline: 'Check that number', warn: act?.warn, lines: [{ label: unitsOdd ? 'Insulin' : 'Carbs', value: `${unitsOdd ? units : num(v.carbs)} ${unitsOdd ? 'units' : 'grams'}`, note: 'That is far outside one meal. Type it again. If that much insulin was really taken, call 911 or Poison Help, 1-800-222-1222, now.' }] };
    if (v.meal || num(v.carbs) > 0 || num(v.units) > 0) { rows.push({ table: 'FoodLog', set: { Name: v.meal || v.type, PersonID: p, MealType: v.type, EatenAt: when, CarbGrams: num(v.carbs, null), EntryMethod: 'Typed' } }); const at = (x, m, sit) => x > 0 && rows.push({ table: 'HealthMeasurements', set: { PersonID: p, MeasurementType: 'Blood glucose', Value: x, Unit: 'mg/dL', MeasuredAt: m, Situation: sit, FoodLogID: '@0' } }); at(num(v.before), when - 5 * MIN, 'Before a meal'); at(num(v.after), Math.min(Date.now(), when + 120 * MIN), 'After a meal'); if (num(v.units) > 0) rows.push(...doseRows(s, id, 'fast', [{ at: when, n: num(v.units) }], rows.length)); }
    return {
      headline: act ? act.head : say ? `${n}: meals over ${Math.round(cut)} g went up ${avg(more.map(rise))}, the rest ${avg(less.map(rise))}` : both.length ? `${n}: ${plural(both.length, 'meal')} with a number after` : `No meals with a blood sugar number yet${n === 'You' ? '' : ` for ${n}`}`,
      warn: act?.warn ?? (lost ? 'That time is not clear. Type it like 6:15 PM.' : undefined), lines: act ? [...past, { label: 'Where this comes from', value: act.at }, ...lines.slice(0, 1)] : [...(v.meal ? [{ label: `Your ${v.type.toLowerCase()}: ${v.meal}`, value: num(v.carbs, null) === null ? list?.grams !== null && list?.grams !== undefined ? `${list.missed.length ? 'At least' : 'About'} ${list.grams} g of carbs` : 'Carbs not known yet' : `${num(v.carbs)} g of carbs`, note: num(v.carbs, null) === null ? `${list?.grams ? `From the food list, for usual servings${list.missed.length ? `. Not counted: ${list.missed.join(', ')}` : ''}. Never set an insulin dose from it. ` : ''}Type them from the label if you have it. Saved without a number, never as zero.` : 'Your own count or the label' }, ...(said ? [{ label: 'Started eating', value: `${niceTime(when)}, ${sh(when)}` }] : [])] : []), ...past, ...lines, ...each],
      steps: act ? act.steps : (both.length ? ['Look at the same meal twice before you blame a food. Sleep, illness, stress and walking change the number too.', 'Show this to the doctor or dietitian. Don\'t change a medicine or insulin because of this page.'] : ['Open Change. Type a meal, its carbs, and the number before and two hours after.', 'Three or four of the same meal tell you more than one big day.']),
      text: both.length >= 3 && !act ? [`Meals and blood sugar for ${n}, last ${days} days (mg/dL)`, ...both.map((m) => `${nice(m.at, { short: true })} ${niceTime(m.at)}: ${m.l.filter((e) => !e.DrinkType).map((e) => e.Name).join(', ') || m.l[0].Name}. Carbs ${m.carbs === null ? 'not known' : `${Math.round(m.carbs)} g${m.gap ? ' or more' : ''}`}. Before ${m.before ? num(m.before.Value) : 'not taken'}, after ${num(m.after.Value)}.${insulinNear(s, id, m.at) ? ` Insulin ${plural(insulinNear(s, id, m.at), 'unit')}.` : ''}`)].join('\n') : undefined,
      links: [...(act ? [{ label: act.name, url: act.url }] : []), { label: 'Bring in a meter or sensor file', to: 't-F05--meter-file' }, { label: 'Every reading and average', to: 't-F05--readings' }, { label: 'Manage blood sugar, CDC', url: 'https://www.cdc.gov/diabetes/treatment/index.html' }],
      ...(rows.length && !lost && !odd ? { save: { label: rows.length > 1 ? 'Save the meal and the numbers' : 'Save the meal', rows } } : {}),
    };
  },
};
