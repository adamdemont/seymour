// A glucose meter or sensor file, and the insulin beside each meal. It reads and files numbers; it never works out a dose. Used by Medical and Dietary. Not a module.
import { asDay, niceTime } from '../core/dates.js';
import { html } from '../vendor/preact.js';
import { meId, mine, name, num, own, plural, sh, sum, who } from './health.js';

const MIN = 6e4;
const FAST = /lispro|humalog|aspart|novolog|fiasp|glulisine|apidra|admelog|lyumjev|regular insulin|humulin r|novolin r|fast-acting|rapid/i; const SLOW = /glargine|lantus|basaglar|toujeo|semglee|degludec|tresiba|detemir|levemir|nph|long-acting/i;
const titleOf = (s, m) => s.get('Medications', m.MedicationID)?.Name ?? '';
/** The insulins on someone's list: kind 'fast', 'long' or either. */
export const insulins = (s, id, kind = null) => s.where('PersonMedications', (m) => { if (!mine(s, id)(m) || m.PetID) return false; const n = titleOf(s, m); return kind === 'long' ? SLOW.test(n) : kind === 'fast' ? FAST.test(n) : FAST.test(n) || SLOW.test(n) || /insulin/i.test(n); });
/** Units of insulin taken near a meal, from an hour before to an hour after. */
export function insulinNear(s, id, at) { const l = insulins(s, id).filter((m) => !SLOW.test(titleOf(s, m))).map((m) => m.ID); if (!l.length) return null; const d = s.where('MedicationDoses', (x) => l.includes(x.PersonMedicationID) && ['Taken', 'Late', 'Extra dose'].includes(x.Status) && x.Amount && x.TakenAt && Math.abs(x.TakenAt - at) <= 60 * MIN); return d.length ? sum(d, (x) => x.Amount) : null; }
/** Rows that keep one dose. The first dose of a kind adds that insulin to the medicine list. base: how many rows come before these. */
export function doseRows(s, id, kind, doses, base = 0) {
  if (!doses.length) return []; const have = insulins(s, id, kind)[0] ?? (kind === 'fast' ? insulins(s, id).find((m) => !SLOW.test(titleOf(s, m))) : null); const out = []; let ref = have?.ID;
  if (!have) { out.push({ table: 'Medications', set: { Name: kind === 'long' ? 'Long-acting insulin' : 'Fast-acting insulin' } }, { table: 'PersonMedications', set: { PersonID: own(s, id), MedicationID: `@${base}`, Frequency: 'Other', ReasonText: 'Diabetes', DoseUnit: 'unit', Status: 'Active' } }); ref = `@${base + 1}`; }
  const had = new Set(have ? s.where('MedicationDoses', { PersonMedicationID: have.ID }).map((x) => x.TakenAt) : []);
  for (const d of doses) if (!had.has(d.at)) out.push({ table: 'MedicationDoses', set: { PersonMedicationID: ref, Status: 'Taken', TakenAt: d.at, Amount: d.n } }); return out;
}

const EXAMPLE = `Index,Timestamp (YYYY-MM-DDThh:mm:ss),Event Type,Event Subtype,Glucose Value (mg/dL),Insulin Value (u),Carb Value (grams)
1,2026-01-05T17:30:00,EGV,,112,,
2,2026-01-05T17:40:00,Insulin,Fast-Acting,,5,
3,2026-01-05T17:50:00,Carbs,,,,60
4,2026-01-05T18:50:00,EGV,,186,,
5,2026-01-05T19:50:00,EGV,,154,,
6,2026-01-05T22:00:00,Insulin,Long-Acting,,14,
7,2026-01-06T03:10:00,EGV,,66,,
8,2026-01-06T07:00:00,EGV,,104,,`;
function cells(line, sep) { const out = []; let c = ''; let inq = false; for (const ch of line) { if (ch === '"') inq = !inq; else if (ch === sep && !inq) { out.push(c.trim()); c = ''; } else c += ch; } out.push(c.trim()); return out; }
/** 2026-01-05T17:30:00, 2026-01-05 17:30, 01-05-2026 5:30 PM or 1/5/2026 17:30, as local time. */
export function when(x) {
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[T ]+(\d{1,2}):(\d{2})/.exec(x ?? ''); let y; let mo; let d; let h; let mi; if (m) [, y, mo, d, h, mi] = m.map(Number); else { m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})[ T]+(\d{1,2}):(\d{2})/.exec(x ?? ''); if (!m) return null; [, mo, d, y, h, mi] = m.map(Number); }
  if (/pm/i.test(x) && h < 12) h += 12; if (/am/i.test(x) && h === 12) h = 0; const t = new Date(y, mo - 1, d, h, mi).getTime(); return mo < 1 || mo > 12 || d < 1 || d > 31 || !Number.isFinite(t) ? null : t;
}
/** Reads a Dexcom Clarity file, a LibreView file or any table with a time and a glucose column. */
export function readFile(text) {
  const rows = String(text ?? '').replace(/^\uFEFF/, '').split(/\r?\n/).filter((x) => x.trim()); const top = rows.findIndex((r, i) => i < 15 && /glucose/i.test(r) && /time|date/i.test(r)); if (top < 0) return null;
  const sep = [',', ';', '\t'].sort((a, b) => rows[top].split(b).length - rows[top].split(a).length)[0]; const head = cells(rows[top], sep).map((x) => x.toLowerCase()); const col = (re, not) => head.map((h, i) => (re.test(h) && !(not && not.test(h)) ? i : -1)).filter((i) => i >= 0);
  const time = col(/time|date/, /transmitter|duration/)[0]; const G = col(/glucose/, /rate/); const type = col(/^event type/)[0]; const sub = col(/subtype/)[0]; const long = col(/long.acting/, /non-numeric/); const fast = col(/insulin/, /non-numeric|long|correction|change/); const carb = col(/carb/, /non-numeric|servings/); const mmol = G.some((i) => /mmol/.test(head[i]));
  const o = { glucose: [], fast: [], long: [], carbs: [], bad: 0, edge: 0 }; const n = (x) => { const y = Number(x); return x !== '' && x !== undefined && Number.isFinite(y) && y > 0 ? y : null; };
  for (const r of rows.slice(top + 1)) {
    const c = cells(r, sep); const at = when(c[time]); if (at === null || at > Date.now()) { if (c[time]) o.bad += 1; continue; }
    if (type === undefined || /egv|calib|glucose/i.test(c[type])) for (const i of G) { if (/^(low|high)$/i.test(c[i])) o.edge += 1; const v = n(c[i]); if (v) { const x = Math.round(mmol ? v * 18.018 : v); if (x >= 20 && x <= 600) o.glucose.push({ at, n: x }); else o.bad += 1; break; } }
    for (const i of fast) if (n(c[i])) (sub !== undefined && /long/i.test(c[sub]) ? o.long : o.fast).push({ at, n: n(c[i]) }); for (const i of long) if (n(c[i])) o.long.push({ at, n: n(c[i]) }); for (const i of carb) if (n(c[i])) o.carbs.push({ at, n: n(c[i]) });
  }
  o.glucose.sort((a, b) => a.at - b.at); return o;
}
/** A sensor writes hundreds of numbers a day. Keep one an hour, each low, and the ones nearest a meal and two hours after it. */
export function thin(l, meals) {
  const keep = new Set(); let hour = null; let low = null; for (const x of l) { const h = Math.floor(x.at / (60 * MIN)); if (h !== hour) { keep.add(x); hour = h; } if (x.n < 70) { if (!low || x.n < low.n) low = x; } else if (low) { keep.add(low); low = null; } } if (low) keep.add(low);
  for (const m of meals) for (const [t, room] of [[m - 5 * MIN, 45], [m + 120 * MIN, 30]]) { const x = l.reduce((a, y) => (Math.abs(y.at - t) < Math.abs((a?.at ?? Infinity) - t) ? y : a), null); if (x && Math.abs(x.at - t) <= room * MIN) keep.add(x); } return l.filter((x) => keep.has(x));
}
const mealAt = (t) => { const h = new Date(t).getHours(); return h >= 4 && h < 11 ? 'Breakfast' : h >= 11 && h < 15 ? 'Lunch' : h >= 17 && h < 22 ? 'Dinner' : 'Snack'; };

/** Opens a file and puts its words in the box above, as if you had pasted them. Nothing leaves the device. */
const chooser = () => html`<label class="btn primary" style="cursor:pointer">Choose the file<input type="file" accept=".csv,.txt" class="sr" onChange=${async (e) => { const f = e.target.files?.[0]; const box = document.getElementById('t-meter-file-text'); if (!f || !box) return; box.value = await f.text(); box.dispatchEvent(new Event('input', { bubbles: true })); }} /></label>`;

export const SENSOR = {
  key: 'meter-file', icon: 'file-input', name: 'Bring in a meter or sensor file', about: 'Blood sugar, insulin and carbs from a Dexcom, Libre or meter file, put beside each meal.', features: ['F05-13'],
  words: 'cgm dexcom clarity libre libreview freestyle glucose meter sensor pump insulin blood sugar import upload readings type 1 diabetes',
  fields: [{ ...who('Whose'), when: (v) => String(v.text ?? '').trim() }, { key: 'text', label: 'The file, or paste it here', type: 'textarea', help: 'In Dexcom Clarity or LibreView on the web, look for Export or Download. Any table with a time and a glucose column works.' }],
  run(v, { store: s }) {
    const show = !String(v.text ?? '').trim(); const o = readFile(show ? EXAMPLE : v.text); const id = v.who ?? meId(s); const later = 'Reading a sensor live over Bluetooth needs the phone app. A file does the same job here.';
    if (!o || !(o.glucose.length || o.fast.length || o.long.length)) return { headline: 'No blood sugar numbers found', pictureName: 'Choose the file', picture: chooser(), steps: ['The first lines need a heading with a time and "glucose" in it.', 'One number at a time? Type it under Readings.'], links: [{ label: 'Readings and averages', to: 't-F05--readings' }] };
    const g = o.glucose; const pct = (f) => `${Math.round((g.filter(f).length / g.length) * 100)}%`; const food = s.where('FoodLog', (e) => mine(s, id)(e) && e.EatenAt); const known = new Set(s.where('HealthMeasurements', (m) => mine(s, id)(m) && m.MeasurementType === 'Blood glucose').map((m) => m.MeasuredAt)); const carbs = o.carbs.filter((c) => !food.some((e) => Math.abs(e.EatenAt - c.at) <= 45 * MIN)); const meals = [...o.carbs.map((c) => c.at), ...food.map((e) => e.EatenAt).filter((t) => g.length && t >= g[0].at - 60 * MIN && t <= g.at(-1).at)];
    const kept = thin(g, meals).filter((x) => !known.has(x.at)); const near = (t) => g.reduce((a, y) => (Math.abs(y.at - t) < Math.abs((a?.at ?? Infinity) - t) ? y : a), null); const at = (t, room) => { const x = near(t); return x && Math.abs(x.at - t) <= room * MIN ? x.n : null; };
    const eat = o.carbs.slice(-6).reverse().map((c) => { const u = sum(o.fast.filter((d) => Math.abs(d.at - c.at) <= 60 * MIN), (d) => d.n); const a = at(c.at - 5 * MIN, 45); const b = at(c.at + 120 * MIN, 30); return { label: `${sh(c.at)}, ${niceTime(c.at)}`, value: a && b ? `${a} to ${b}` : b ? `${b} after` : 'No number after', note: `${c.n} g of carbs, ${u ? plural(u, 'unit') : 'no insulin'} noted` }; });
    const first = [...kept.map((x) => ({ table: 'HealthMeasurements', set: { PersonID: own(s, id), MeasurementType: 'Blood glucose', Value: x.n, Unit: 'mg/dL', MeasuredAt: x.at } })), ...carbs.map((c) => ({ table: 'FoodLog', set: { Name: mealAt(c.at), PersonID: own(s, id), MealType: mealAt(c.at), EatenAt: c.at, CarbGrams: c.n, EntryMethod: 'Typed' } }))]; const f = doseRows(s, id, 'fast', o.fast, first.length); const rows = [...first, ...f, ...doseRows(s, id, 'long', o.long, first.length + f.length)]; const lows = g.filter((x) => x.n < 70).length;
    return {
      pictureName: 'Choose the file', picture: chooser(),
      headline: show ? 'An example. Add your own file to see yours' : g.length ? `${name(s, id)}: ${g.length.toLocaleString('en-US')} readings, average ${Math.round(sum(g, (x) => x.n) / g.length)}` : `${name(s, id)}: insulin and carbs, no readings`,
      lines: [...(g.length ? [{ label: 'Covers', value: asDay(g[0].at) === asDay(g.at(-1).at) ? sh(g[0].at) : `${sh(g[0].at)} to ${sh(g.at(-1).at)}` }, { label: 'From 70 to 180', value: pct((x) => x.n >= 70 && x.n <= 180), note: 'Of the readings in this file' }, { label: 'Under 70', value: lows ? plural(lows, 'reading') : 'None' }] : []), ...(o.edge ? [{ label: 'Off the sensor\'s scale', value: plural(o.edge, 'time'), note: 'The file says Low or High with no number. Look at those times yourself.' }] : []), ...(o.bad ? [{ label: 'Left out', value: plural(o.bad, 'line'), note: 'No clear time or number' }] : []), ...eat],
      steps: [...(show ? [later] : rows.length ? ['Keeps one reading an hour, every low, and the ones around each meal, so your list stays short.', 'Bring the same file in twice and nothing doubles.'] : ['Everything in this file is already here.']), 'Dose questions go to your diabetes team. This page never works one out.'], links: [{ label: 'Carbs, insulin and blood sugar by meal', to: 't-F02--carbs-and-sugar' }, { label: 'Every reading and average', to: 't-F05--readings' }],
      ...(!show && rows.length ? { save: { label: `Keep ${plural(kept.length, 'reading')}${o.fast.length + o.long.length ? ' and the insulin' : ''}`, rows } } : {}),
    };
  },
};
