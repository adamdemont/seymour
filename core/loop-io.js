// Loop Habit Tracker's "Export as CSV" (Settings > Database), read on the device. The format,
// from Loop's own exporter (uhabits-core HabitsCSVExporter.kt, HabitList.writeCSV, Entry.kt,
// checked December 20, 2026):
//   Habits.csv: Position,Name,Type,Question,Description,FrequencyNumerator,FrequencyDenominator,
//     Color,Unit,Target Type,Target Value,Archived?  (older versions: Position,Name,Description,
//     NumRepetitions,Interval,Color)
//   "001 Name/Checkmarks.csv": Date,Value,Notes, one row per known day (older versions: no
//     header, date,value). Value is YES_MANUAL, YES_AUTO, NO, SKIP or UNKNOWN for a yes-or-no
//     habit (older versions 2, 1, 0, 3, -1), and the amount times 1000 for a measurable one.
//   Checkmarks.csv at the top: Date then one column per habit, read only when the folders aren't there.
// Only days you marked come in: YES_AUTO (a day off the habit's schedule) and NO are what Loop
// works out, not something you did.

import { readCsv } from './task-io.js';

/**
 * @typedef {{ date: string, status: 'Done' | 'Skipped', amount: number | null, notes: string }} LoopCheck
 * @typedef {{ pos: number, name: string, question: string, description: string, numeric: boolean, unit: string,
 *   target: number | null, atMost: boolean, num: number, den: number, color: string, archived: boolean, checks: LoopCheck[] }} LoopHabit
 */

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const LABELS = /** @type {Record<string, number>} */ ({ YES_MANUAL: 2, YES_AUTO: 1, NO: 0, SKIP: 3, UNKNOWN: -1 });
const base = (/** @type {string} */ name) => name.split('/').pop() ?? '';

/**
 * One day's mark, or null when it isn't one you made.
 * @param {string} date @param {string | undefined} raw @param {boolean} numeric @param {string} [notes]
 * @returns {LoopCheck | null}
 */
export function loopCheck(date, raw, numeric, notes = '') {
  const v = String(raw ?? '').trim();
  if (!DAY.test(date) || !v) return null;
  const n = v in LABELS ? LABELS[v] : Number(v);
  if (!Number.isFinite(n)) return null;
  if (numeric) {
    if (v === 'SKIP') return { date, status: 'Skipped', amount: null, notes };
    if (n <= 0) return null;
    return { date, status: 'Done', amount: Math.round(n) / 1000, notes };
  }
  if (n === 2) return { date, status: 'Done', amount: null, notes };
  if (n === 3) return { date, status: 'Skipped', amount: null, notes };
  return null;
}

/**
 * The habits in a Loop export and the days you marked, or null when the files aren't one.
 * @param {{ name: string, text: string }[]} files
 * @returns {{ habits: LoopHabit[] } | null}
 */
export function readLoopFiles(files) {
  const list = files.find((f) => base(f.name) === 'Habits.csv' && !/\d{3} [^/]*\/Habits\.csv$/.test(f.name));
  if (!list) return null;
  const rows = readCsv(list.text).filter((r) => r.some((c) => c.trim()));
  const head = (rows[0] ?? []).map((c) => c.trim());
  const col = (/** @type {string} */ name) => head.indexOf(name);
  if (col('Position') < 0 || col('Name') < 0 || (col('FrequencyNumerator') < 0 && col('NumRepetitions') < 0)) return null;
  const cell = (/** @type {string[]} */ r, /** @type {string} */ name) => (col(name) >= 0 ? String(r[col(name)] ?? '').trim() : '');
  /** @type {Map<number, LoopHabit>} */ const byPos = new Map();
  for (const r of rows.slice(1)) {
    const name = cell(r, 'Name');
    const pos = Number.parseInt(cell(r, 'Position'), 10);
    if (!name || !Number.isFinite(pos)) continue;
    const numeric = cell(r, 'Type') === 'NUMERICAL';
    const target = Number(cell(r, 'Target Value'));
    byPos.set(pos, {
      pos, name, numeric,
      question: cell(r, 'Question'),
      description: cell(r, 'Description'),
      unit: numeric ? cell(r, 'Unit') : '',
      target: numeric && Number.isFinite(target) && target > 0 ? target : null,
      atMost: numeric && cell(r, 'Target Type') === 'AT_MOST',
      num: Number.parseInt(cell(r, 'FrequencyNumerator') || cell(r, 'NumRepetitions'), 10) || 1,
      den: Number.parseInt(cell(r, 'FrequencyDenominator') || cell(r, 'Interval'), 10) || 1,
      color: /^#[0-9a-f]{6}$/i.test(cell(r, 'Color')) ? cell(r, 'Color').toUpperCase() : '',
      archived: cell(r, 'Archived?') === 'true',
      checks: [],
    });
  }
  if (!byPos.size) return null;
  // Each habit's own folder: "001 Meditate/Checkmarks.csv", wherever the zip put it.
  let folders = 0;
  for (const f of files) {
    const m = /(?:^|\/)(\d{3}) [^/]*\/Checkmarks\.csv$/.exec(f.name);
    const h = m ? byPos.get(Number(m[1])) : null;
    if (!h) continue;
    folders += 1;
    for (const r of readCsv(f.text)) {
      const date = String(r[0] ?? '').trim();
      const mark = loopCheck(date, r[1], h.numeric, String(r[2] ?? '').trim().slice(0, 300));
      if (mark) h.checks.push(mark);
    }
  }
  // An export without the folders: the table of every habit at the top, by name.
  const all = !folders ? files.find((f) => f.name === 'Checkmarks.csv' || (/^[^/]+\/Checkmarks\.csv$/.test(f.name) && !/\d{3} /.test(f.name))) : null;
  if (all) {
    const table = readCsv(all.text);
    const names = (table[0] ?? []).map((c) => c.trim());
    const habits = [...byPos.values()];
    const at = names.map((n) => habits.find((h) => h.name === n) ?? null);
    for (const r of table.slice(1)) {
      const date = String(r[0] ?? '').trim();
      at.forEach((h, i) => { if (h && i > 0) { const mark = loopCheck(date, r[i], h.numeric); if (mark) h.checks.push(mark); } });
    }
  }
  const habits = [...byPos.values()].sort((a, b) => a.pos - b.pos);
  for (const h of habits) h.checks.sort((a, b) => a.date.localeCompare(b.date));
  return { habits };
}

/**
 * How often, as Seymour's Habits say it: 1 in 1 is daily, n in 7 weekly, n in 30 or 31 monthly;
 * anything else is Custom, with the numbers kept in the words.
 * @param {number} num @param {number} den
 * @returns {{ frequency: 'Daily' | 'Weekly' | 'Monthly' | 'Custom', times: number | null, custom: boolean }}
 */
export function loopFrequency(num, den) {
  if (num >= den) return { frequency: 'Daily', times: null, custom: false };
  if (den === 7) return { frequency: 'Weekly', times: num, custom: false };
  if (den === 30 || den === 31) return { frequency: 'Monthly', times: num, custom: false };
  return { frequency: 'Custom', times: num, custom: true };
}
