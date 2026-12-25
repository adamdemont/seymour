// Helpers for Tasks (K03): what is open, blocked or due, how habits stand, and counting goals from real records. Not a module.
import { fits } from '../core/query.js';
import { nextRepeat } from '../core/repeat.js';
import { TODO } from '../core/words.js';
import { addTo, asDay, clock, dayOf, daysBetween, noonUTC, today, weekday, DAYS, dow, saysRule } from './events.js';

const RANK = { High: 0, Medium: 1, Low: 2 };
export const isOpen = (t) => !t.CompletedAt && !['Completed', 'Canceled'].includes(t.Status);
export const isLive = (t) => isOpen(t) && !t.IsSomeday && t.Status !== 'On hold';
export const dueOf = (t) => (t.DueDate ? dayOf('Tasks', t, 'DueDate') : null);
export const meId = (store) => store.me()?.ID ?? null;
export const forMe = (store, t) => !t.AssignedToPersonID || t.AssignedToPersonID === meId(store);
/** The unfinished tasks one task waits for. */
export const blockers = (store, t) => store.where('TaskDependencies', { TaskID: t.ID }).map((d) => store.get('Tasks', d.BlockedByTaskID)).filter((x) => x && isOpen(x));
export const ready = (store, t) => isLive(t) && !t.WaitingFor && !blockers(store, t).length && (!t.StartDate || t.StartDate <= today());
/** Lower comes first: late, then due soon, then important. */
export const rank = (t) => { const d = dueOf(t); const n = d ? daysBetween(today(), d) : 40; return Math.max(-20, Math.min(n, 40)) + (RANK[t.Priority] ?? 1) * 4; };
export const sorted = (l) => [...l].sort((a, b) => rank(a) - rank(b) || (a.EstimateMinutes ?? 30) - (b.EstimateMinutes ?? 30) || a.ID - b.ID);
export const GUESS = 20; export const est = (t) => t.EstimateMinutes ?? GUESS;
export const dueSays = (t) => { const d = dueOf(t); if (!d) return 'Any time'; const n = daysBetween(today(), d); return n < 0 ? `${-n} ${n === -1 ? 'day' : 'days'} late` : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : dow(d); };
export const taskPick = (test = isLive) => ({ store }) => sorted(store.where('Tasks', (t) => test(t, store))).slice(0, 150).map((t) => ({ value: t.ID, label: `${t.Name} (${dueSays(t).toLowerCase()})` }));
export const pickKey = (key, test = isLive) => ({ store }) => { const t = store.byKey('Tasks', key); return t && test(t, store) ? t.ID : sorted(store.where('Tasks', (x) => test(x, store)))[0]?.ID ?? null; };
export const project = (store, t) => (t.ProjectID ? store.get('Projects', t.ProjectID)?.Name ?? null : null);
export const step = (store, t) => store.where('Tasks', (x) => x.ParentTaskID === t.ID && isOpen(x)).sort((a, b) => String(a.SortKey ?? '').localeCompare(String(b.SortKey ?? '')) || a.ID - b.ID)[0] ?? null;

/* ---- Repeats ---- */
const EVERY = { Daily: [1, 'day'], Weekly: [1, 'week'], Monthly: [1, 'month'], Quarterly: [3, 'month'], Yearly: [1, 'year'] };
export const repeats = (t) => !!(t.RecurrenceRule || EVERY[t.Frequency]);
export const repeatSays = (t) => (t.RecurrenceRule ? saysRule(t.RecurrenceRule, dueOf(t)) : EVERY[t.Frequency] ? t.Frequency : 'One time') + (repeats(t) ? t.RepeatFrom === 'Completion' ? ', counted from when you last did it' : ', on the calendar' : '');
/** The next day after doing a repeating task on `did`; null when it's finished for good. */
export function nextDay(t, did = today()) {
  const due = dueOf(t) ?? did; const base = t.RepeatFrom === 'Completion' ? did : due; let n = null; const floor = did > due && t.RepeatFrom !== 'Completion' ? did : base;
  if (t.RecurrenceRule) n = nextRepeat(t.RecurrenceRule, base, floor); else if (EVERY[t.Frequency]) { n = base; let g = 0; do n = addTo(n, ...EVERY[t.Frequency]); while (n <= floor && g++ < 900); }
  return n && !(t.RepeatUntilDate && n > t.RepeatUntilDate) ? n : null;
}
export const moveDue = (t, day) => (t.DueDate && dueOf(t) ? t.DueDate + daysBetween(dueOf(t), day) * 864e5 : noonUTC(day));
/** Moving a day later counts as one more time put off. */
export const later = (t, day) => ({ DueDate: moveDue(t, day), DoOnDate: null, ...(dueOf(t) && day > dueOf(t) ? { PostponedCount: (t.PostponedCount ?? 0) + 1, OriginalDueDate: t.OriginalDueDate ?? dueOf(t) } : {}) });
/** The rows that finish a task on a day, with its log line. */
export function finishRows(store, t, { on = today(), minutes = null, cost = null, note = null, who = null, result = 'Done' } = {}) {
  const at = on === today() ? clock.now() : noonUTC(on); const log = { table: 'TaskCompletions', set: { TaskID: t.ID, CompletedAt: at, MinutesSpent: minutes, Cost: cost, Notes: note, CompletedByPersonID: who ?? meId(store), Result: result, ForDueDate: dueOf(t) } }; if (result === 'Partly') return [log, { table: 'Tasks', id: t.ID, set: { Status: 'In progress' } }];
  const n = repeats(t) ? nextDay(t, on) : null; return [log, { table: 'Tasks', id: t.ID, set: n ? { ...(result === 'Done' ? { LastCompletedAt: at } : {}), Status: 'Not started', DueDate: moveDue(t, n), PostponedCount: 0 } : result === 'Done' ? { Status: 'Completed', CompletedAt: at, ...(minutes ? { ActualMinutes: minutes } : {}) } : { Status: 'Canceled' } }];
}

/* ---- Counting ---- */
const follow = (store, table, row, path) => { let t = store.t(table); let v = row; const ps = String(path).split('.'); for (const [i, p] of ps.entries()) { const c = t?.byName.get(p); v = v?.[p] ?? null; if (i < ps.length - 1 && c?.references && v !== null) { v = store.get(c.references, v); t = store.t(c.references); } } return v; };
/** What to count for a goal or a habit: its kind, or its own table and filters. */
export const kindFor = (store, x) => store.get('CountKinds', x.CountKindID) ?? (x.CountTable && store.t(x.CountTable) ? { CountTable: x.CountTable, CountMethod: x.CountMethod ?? 'Count', CountField: x.CountField, CountDateField: x.CountDateField ?? 'CreatedAt', CountPersonField: store.t(x.CountTable).byName.has('PersonID') ? 'PersonID' : null, CountFilters: x.CountFilters, Unit: x.Unit } : null);
/** The records behind a number from one day to another, newest last. */
export function countRows(store, k, from, to, person = null) {
  if (!k?.CountTable || !store.t(k.CountTable) || !store.t(k.CountTable).byName.has(k.CountDateField)) return []; const who = person ?? meId(store); const l = [];
  for (const r of store.all(k.CountTable)) { const d = asDay(r[k.CountDateField]); if (!d || d < from || d > to || !fits(store, k.CountTable, r, k.CountFilters)) continue; if (k.CountPersonField) { const p = follow(store, k.CountTable, r, k.CountPersonField); if ((p ?? meId(store)) !== who) continue; } l.push({ d, r, n: Number(r[k.CountField]) || 0 }); }
  return l.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
}
export function total(k, l) { if (!l.length) return 0; const n = l.map((x) => x.n); const m = k.CountMethod ?? 'Count'; return m === 'Count' ? l.length : m === 'Count different' ? new Set(l.map((x) => x.r[k.CountField])).size : m === 'Latest' ? n.at(-1) : m === 'Highest' ? Math.max(...n) : m === 'Average' ? n.reduce((a, b) => a + b, 0) / n.length : n.reduce((a, b) => a + b, 0); }
export const weekStart = (d) => addTo(d, -weekday(d), 'day');
export const periodStart = (per, d) => ({ 'Each day': d, 'Each week': weekStart(d), 'Each month': `${d.slice(0, 7)}-01`, 'Each year': `${d.slice(0, 4)}-01-01` }[per] ?? null);

/* ---- Habits ---- */
const PER = ['Times a week', 'Times a month'];
/** What the habit asked for on a day. A raise never changes the past. */
export const askedOn = (store, h, d) => { const t = store.where('HabitTargets', (x) => x.HabitID === h.ID && (!x.FromDate || x.FromDate <= d)).sort((a, b) => ((a.FromDate ?? '') < (b.FromDate ?? '') ? 1 : -1))[0]; return { want: t?.TargetPerPeriod ?? h.TargetPerPeriod ?? 1, how: t?.Frequency ?? h.Frequency ?? 'Daily', days: t?.WeekdaysText ?? h.WeekdaysText }; };
export const pausedOn = (store, h, d) => store.where('HabitPauses', (p) => p.HabitID === h.ID && p.StartDate <= d && (!p.EndDate || p.EndDate >= d))[0] ?? null;
/** A map of everything known about a habit, by day. Your own mark wins over a counted one. */
export function habitDays(store, h, from, to = today()) {
  const m = new Map(); const k = kindFor(store, h); const target = (d) => (PER.includes(askedOn(store, h, d).how) || k?.CountMethod === 'Count' ? 1 : askedOn(store, h, d).want);
  if (k) { const g = new Map(); for (const x of countRows(store, k, from, to, h.PersonID)) g.set(x.d, [...(g.get(x.d) ?? []), x]); for (const [d, l] of g) { const n = total(k, l); m.set(d, { status: h.TargetMeans === 'At most' ? n <= target(d) ? 'Done' : 'Missed' : n >= target(d) ? 'Done' : n > 0 ? 'Partly' : 'Missed', amount: n, counted: true }); } }
  for (const c of store.where('HabitCheckIns', (c) => c.HabitID === h.ID && c.CheckInDate >= from && c.CheckInDate <= to)) m.set(c.CheckInDate, { status: c.Status ?? 'Done', amount: c.Amount ?? m.get(c.CheckInDate)?.amount ?? null, id: c.ID, counted: c.CountedFrom === 'Other records' }); return m;
}
export const wanted = (store, h, d) => { const a = askedOn(store, h, d); const w = weekday(d); if ((h.StartDate && d < h.StartDate && !h.SinceDate) || (h.EndDate && d > h.EndDate)) return false; if (h.WorkDays === 'Work days only' && (w === 0 || w === 6)) return false; if (h.WorkDays === 'Days off only' && w > 0 && w < 6) return false; return a.how === 'Chosen weekdays' ? String(a.days ?? '').includes(DAYS[w].slice(0, 3)) : true; };
const GOOD = ['Done', 'Partly']; const NEUTRAL = ['Rest', 'Skipped'];
/** { n, unit, forgiven, best } A pause, a rest day and the month's free misses never end a streak. */
export function streak(store, h) {
  const t = today(); if (h.HabitType === 'Break') { const slips = store.where('HabitCheckIns', (c) => c.HabitID === h.ID && c.Status === 'Slipped').map((c) => c.CheckInDate).sort(); const since = [h.SinceDate, slips.length ? addTo(slips.at(-1), 1, 'day') : null].filter(Boolean).sort().at(-1) ?? h.StartDate ?? t; return { n: Math.max(0, daysBetween(since, t)), unit: 'day', forgiven: 0, since }; }
  const from = [h.StartDate ?? addTo(t, -400, 'day'), store.where('HabitCheckIns', { HabitID: h.ID }).map((c) => c.CheckInDate).sort()[0]].filter(Boolean).sort()[0]; const lo = from < addTo(t, -400, 'day') ? addTo(t, -400, 'day') : from; const m = habitDays(store, h, lo); let n = 0; let forgiven = 0;
  if (PER.includes(askedOn(store, h, t).how)) { const month = askedOn(store, h, t).how === 'Times a month'; let s = month ? `${t.slice(0, 7)}-01` : weekStart(t); let now = true; while (s >= (month ? `${lo.slice(0, 7)}-01` : weekStart(lo))) { const e = month ? addTo(addTo(s, 1, 'month'), -1, 'day') : addTo(s, 6, 'day'); const want = askedOn(store, h, e > t ? t : e).want; let got = 0; let off = 0; for (let d = s; d <= e; d = addTo(d, 1, 'day')) { if (GOOD.includes(m.get(d)?.status)) got++; else if (pausedOn(store, h, d)) off++; } if (got >= want) n++; else if (off >= 3) forgiven++; else if (!now) break; now = false; s = addTo(s, -1, month ? 'month' : 'week'); } return { n, unit: month ? 'month' : 'week', forgiven }; }
  const grace = new Map(); if (askedOn(store, h, t).how === 'Every so many days') { const l = [...m].filter(([, x]) => GOOD.includes(x.status)).map(([d]) => d).sort().reverse(); let last = t; for (const d of l) { if (daysBetween(d, last) > (h.EveryDays ?? 1) + 1) break; n++; last = d; } return { n, unit: 'time', forgiven }; }
  for (let d = t; d >= lo; d = addTo(d, -1, 'day')) { const s = m.get(d)?.status; if (GOOD.includes(s)) { n++; continue; } if (d === t || !wanted(store, h, d) || NEUTRAL.includes(s) || pausedOn(store, h, d)) continue; const mo = d.slice(0, 7); const used = grace.get(mo) ?? 0; if (used < (h.GraceDaysPerMonth ?? 0)) { grace.set(mo, used + 1); forgiven++; continue; } break; } return { n, unit: 'day', forgiven };
}
/** How the habit stands today, in words. */
export function habitToday(store, h) {
  const t = today(); const a = askedOn(store, h, t); const m = habitDays(store, h, addTo(t, -31, 'day')); const x = m.get(t); const p = pausedOn(store, h, t); if (p) return { done: true, says: `Paused${p.EndDate ? ` until ${dow(p.EndDate)}` : ''}` }; if (x?.status === 'Rest' || x?.status === 'Skipped') return { done: true, says: x.status === 'Rest' ? 'Rest day' : 'Skipped today' };
  if (h.HabitType === 'Break') { const s = streak(store, h); return { done: x?.status === 'Done', says: x?.status === 'Slipped' ? 'Slipped today. Tomorrow is a new day' : `${s.n} ${s.n === 1 ? 'day' : 'days'} without` }; }
  if (PER.includes(a.how)) { const s = a.how === 'Times a month' ? `${t.slice(0, 7)}-01` : weekStart(t); const n = [...m].filter(([d, y]) => d >= s && GOOD.includes(y.status)).length; return { done: n >= a.want || !!x, says: `${n} of ${a.want} this ${a.how === 'Times a month' ? 'month' : 'week'}` }; }
  if (!wanted(store, h, t)) return { done: true, says: 'Not today' }; const k = kindFor(store, h); if ((h.HabitType === 'Count' || a.want > 1) && !(k && k.CountMethod === 'Count')) { const u = h.Unit ?? k?.Unit ?? ''; const n = Math.round((x?.amount ?? 0) * 10) / 10; return { done: h.TargetMeans === 'At most' ? n > 0 : n >= a.want, says: h.TargetMeans === 'At most' ? `${n} ${u} so far, at most ${a.want}` : `${n} of ${a.want} ${u}`.trim() }; } return { done: GOOD.includes(x?.status), says: x ? x.status === 'Partly' ? 'The small version, done' : x.status : 'Not yet' };
}

/* ---- Goals ---- */
export const round = (n) => Math.round(Number(n || 0) * 100) / 100;
/** Where a goal stands: its number, what it needs, and an even pace. */
export function goalNow(store, g, day = today()) {
  const k = kindFor(store, g); const from = periodStart(g.TargetPer, day) ?? g.StartDate ?? '1900-01-01'; const l = k ? countRows(store, k, from, day, g.PersonID) : []; const checks = store.where('GoalCheckIns', (c) => c.GoalID === g.ID && c.Value !== null && c.CheckInDate <= day).sort((a, b) => (a.CheckInDate < b.CheckInDate ? -1 : 1)); const counted = l.length > 0; const last = checks.at(-1)?.Value;
  const value = k && (counted || g.CurrentValue === null) ? total(k, l) : last ?? g.CurrentValue ?? (g.TargetValue ? 0 : null); const o = { value: value === null ? null : round(value), want: g.TargetValue, unit: g.Unit ?? k?.Unit ?? '', counted, rows: l, k, checks };
  if (g.StartDate && g.TargetDate?.length === 10 && g.TargetValue && !periodStart(g.TargetPer, day) && g.TargetMeans !== 'At most' && value !== null) { const all = Math.max(1, daysBetween(g.StartDate, g.TargetDate)); const s = g.StartValue ?? 0; o.even = round(s + (g.TargetValue - s) * Math.max(0, Math.min(1, daysBetween(g.StartDate, day) / all))); const left = daysBetween(day, g.TargetDate); o.left = left; o.perMonth = left > 0 ? round(Math.max(0, (g.TargetValue - value) / (left / 30.4))) : null; o.says = value >= g.TargetValue ? 'Reached' : left < 0 ? 'Past its day' : value >= o.even * 1.05 ? 'Ahead' : value >= o.even * 0.9 ? 'On track' : 'Behind an even pace'; }
  else if (g.TargetValue && value !== null) o.says = g.TargetMeans === 'At most' ? value <= g.TargetValue ? 'Within your limit' : 'Over your limit' : value >= g.TargetValue ? 'Reached' : `${round(g.TargetValue - value)} to go`; else o.says = 'No number to reach';
  return o;
}

/* ---- Breaking down ---- */
const has = (text, w) => new RegExp(`\\b${w.trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:s|es|d|ed|ing|ning)?\\b`, 'i').test(text);
/** The ready-made steps that match the words of a task: the most words matched wins. */
export const patternFor = (store, name) => { const s = String(name ?? '').toLowerCase(); return store.where('TaskTemplates', (t) => t.MatchWords && t.IsActive !== 0).map((t) => ({ t, n: t.MatchWords.split(',').filter((w) => w.trim().length > 3 && has(s, w)).length, size: store.where('TaskTemplateItems', { TaskTemplateID: t.ID }).length })).filter((x) => x.n && x.size).sort((a, b) => b.n - a.n || b.size - a.size)[0]?.t ?? null; };
const VERBS = [[/\b(?:party|shower|get-together|cookout|reunion|potluck)\b/i, ['Pick the day and about how many people', 'Pick the place, and ask if it is free', 'Invite people and give a day to answer by', 'Decide the food, and who brings what', 'Buy supplies and make a cake or order one', 'Set up the day before']], [/\btax(?:es)?\b/i, ['Put every tax form that came into one pile', 'List the forms still missing, and who sends them', 'Pick how you will file: free file, software or a preparer', 'Fill it in one sitting, or book the preparer', 'File it, and keep a copy with the forms']], [/\b(call|phone|ring)\b/i, ['Find the number and what you need to say', 'Call, and write down who you spoke to', 'Put what they said on this task']], [/\b(write|draft|letter|email|essay|report)\b/i, ['Open a page and write one bad line', 'List the points to make', 'Write it through without fixing', 'Read it once and send it']], [/\b(clean|tidy|sort|clear|organize)\b/i, ['Set a 10 minute timer and take a trash bag', 'Take out the trash and what belongs elsewhere', 'Sort what is left into keep, give and toss', 'Put the keep pile back and take the rest out']], [/\b(buy|order|get|shop)\b/i, ['Write down the size, count or model you need', 'Check whether you already have one', 'Buy it']], [/\b(fix|repair|replace|install)\b/i, ['Look at it and take one photo', 'Check you have the part and the tool', 'Do the fix', 'Test it and put the tools away']], [/\b(plan|book|schedule)\b/i, ['Pick two days that could work', 'Ask or check who has to agree', 'Book it and add it to the calendar']]];
/** A paper is days of work, not an hour. Minutes grow with its pages. */
const PAPER = /\b(?:essay|report|paper|thesis|dissertation|term paper|book report|manuscript|speech|presentation)\b/i; const SHOP = /\b(?:buy|order|print|grade|sign|recycle|deliver|shred|toilet|wrapping)\b|paper (?:towels?|plates|route|bags?)/i;
export const paperSteps = (name) => { if (!PAPER.test(name) || SHOP.test(name)) return null; const said = /(\d+)\s*-?\s*pages?\b/i.exec(name) ?? /(\d[\d,]*)\s*-?\s*words?\b/i.exec(name); const n = said ? Number(said[1].replace(/,/g, '')) : null; const pages = Math.max(1, Math.round(n === null ? 5 : /words?$/i.test(said[0]) ? n / 275 : n)); return { pages, guessed: n === null, steps: [['Read the assignment and write the question in one line', 15], ['Find what you will use, such as books and articles', 30 + pages * 12], ['Read and take notes, with where each came from', 30 + pages * 15], ['List your points in order', 45], ['Write it through without fixing', pages * 60], ['Leave it a night, then fix the order and the gaps', 20 + pages * 12], ['Check the sources, names and spelling, then hand it in', 30 + pages * 3]].map(([x, m]) => [x, Math.round(m / 5) * 5]) }; };
export const stepsFor = (name) => VERBS.find(([re]) => re.test(name))?.[1] ?? ['Open it and look for two minutes', 'Gather what you need in one place', 'Do the first small part', 'Finish it and put things away'];

/* ---- Reading a list from another app ---- */
const COL = { name: /^(task( name)?|title|name|content|subject|to-?do)$/i, due: /^(due( date)?|date|deadline|due on)$/i, priority: /^priority$/i, project: /^(project( name)?|list( name)?|folder|category)$/i, notes: /^(notes?|description|details)$/i, done: /^(status|completed( at| date)?|done|is completed)$/i, minutes: /^(estimate|minutes|duration)$/i };
export function readTasks(text, readCsv, readWords, store) {
  const all = String(text ?? '').replace(/\r/g, ''); const raw = !all.trim().includes('\n') && (all.match(/;/g) ?? []).length ? all.replace(/\s*;\s*/g, '\n') : !all.trim().includes('\n') && all.split(',').length > 1 && all.split(',').every((x) => TODO.test(x.trim().replace(/^and /i, ''))) ? all.replace(/\s*,\s*(and\s+)?/gi, '\n') : all; const lines = raw.split('\n').filter((l) => l.trim()); if (!lines.length) return { items: [], kind: 'Nothing yet', left: [] }; const sheet = readCsv(raw); const head = sheet.cols ?? []; const at = Object.fromEntries(Object.entries(COL).map(([k, re]) => [k, head.findIndex((h) => re.test(String(h).trim()))]));
  if (head.length > 1 && at.name >= 0) { const rows = sheet.rows.map((r) => head.map((h) => r[h])); const cell = (r, k) => (at[k] >= 0 ? String(r[at[k]] ?? '').trim() : ''); return { kind: 'A spreadsheet', left: head.filter((h, i) => h && !Object.values(at).includes(i)), items: rows.filter((r) => cell(r, 'name')).map((r) => { const d = cell(r, 'due'); const p = cell(r, 'priority').toLowerCase(); const w = d ? readWords(store, d) : null; const iso = /^(\d{4}-\d\d-\d\d)/.exec(d)?.[1]; const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(d); return { name: cell(r, 'name'), day: iso ?? (us ? `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}` : w?.day ?? null), odd: d && !iso && !us && !w?.day ? d : null, priority: /^(1|high|p1|urgent)$/.test(p) ? 'High' : /^(4|low|p4)$/.test(p) ? 'Low' : null, project: cell(r, 'project') || null, notes: cell(r, 'notes') || null, minutes: Number(cell(r, 'minutes')) || null, done: /^(true|yes|1|done|completed|\d{4}-)/i.test(cell(r, 'done')), parent: null }; }) }; }
  const items = []; let proj = null; const stack = []; for (const l of lines) { const indent = /^[\t ]*/.exec(l)[0].replace(/\t/g, '  ').length; let s = l.trim(); const h = /^#+\s+(.+)$/.exec(s) ?? (indent === 0 && !/^[-*•[]/.test(s) ? /^(.{2,60}):$/.exec(s) : null); if (h) { proj = h[1].trim(); stack.length = 0; continue; } s = s.replace(/^([-*•]|\d+[.)])\s+/, ''); const box = /^\[([ xX])\]\s*/.exec(s); s = s.replace(/^\[[ xX]\]\s*/, ''); const w = readWords(store, s); while (stack.length && stack.at(-1).indent >= indent) stack.pop(); items.push({ name: w.title || s, day: w.day, rule: w.rule, minutes: w.minutes, project: proj, done: /x/i.test(box?.[1] ?? ''), parent: stack.at(-1)?.i ?? null }); stack.push({ indent, i: items.length - 1 }); } return { kind: 'A plain list', items, left: [] };
}
/** Everything finished between two days, repeats too: [{ d, k, m }]. No person means everyone. The list, the week and the year all count this way. */
export function finishedIn(store, from, to, who = null) {
  const mine = (id) => who === null || (id ?? meId(store)) === who; const l = []; const seen = new Set(); const inside = (ms) => ms && asDay(ms) >= from && asDay(ms) <= to;
  for (const c of store.where('TaskCompletions', (x) => inside(x.CompletedAt) && x.Result !== 'Skipped this time' && mine(x.CompletedByPersonID))) { const k = store.get('Tasks', c.TaskID); if (!k) continue; seen.add(`${k.ID}|${asDay(c.CompletedAt)}`); l.push({ d: asDay(c.CompletedAt), k, m: c.MinutesSpent }); }
  for (const k of store.where('Tasks', (x) => inside(x.CompletedAt) && x.Status !== 'Canceled' && mine(x.AssignedToPersonID))) if (!seen.has(`${k.ID}|${asDay(k.CompletedAt)}`)) l.push({ d: asDay(k.CompletedAt), k, m: k.ActualMinutes });
  return l;
}
