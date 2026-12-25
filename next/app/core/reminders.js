// What needs you and when: reads every date in the library, the rules in DateRules, your own reminders and marks, and turns them into
// plain lines. The same thing written in two places shows once. Home, Reminders and the calendar all read from here. No drawing.
import { recalled } from './official.js';
import { addTo, today, toDay, daysBetween, dayOf, nice, niceTime, clock, noonUTC, isDayOnly } from './dates.js';
import { openDay } from './closed.js';
import { nextRepeat } from './repeat.js';
import { canDo, doAction } from './query.js';
import { billPaid, leftOn } from './finance.js';
import { near } from './near.js';

export const LIVE = new Set(['Due', 'Deadline', 'CancelBy', 'ReturnBy', 'Expires', 'Renews', 'Service', 'FollowUp', 'Appointment', 'Expected', 'SupportEnds', 'Ends']);
const DO = new Set(['Due', 'Deadline', 'Service']);
// Things that run out and still need doing after the day: papers, licenses, medicine in the house. A coupon or a warranty is simply over.
const STILL = new Set(['PersonDocuments', 'PersonCertifications', 'VehicleRegistrations', 'InsuranceCards', 'Permits', 'WorkProfiles', 'SchoolForms', 'ActivitySignups', 'LearnerDriverPlans', 'ProtectiveOrders', 'LeaseTenants', 'EmergencyKitItems', 'MedicationFills', 'HealthSupplies', 'PersonMedications', 'Websites', 'RemoteAccess', 'ImmigrationCases', 'LibraryCards', 'PriorAuthorizations', 'TransitPasses']);
const id = (t, k, f) => `${t}|${k}|${f}`;
const WINDOW = { back: 60, ahead: 400 };

/** The rules about one table's dates, and which dates stand for the same thing. */
export function dateRules(store) {
  if (store.dateRules?.rev === store.data.get('DateRules')?.rows.size && store.dateRules.last === store.lastBatch) return store.dateRules;
  const by = new Map(); const joins = []; const from = new Map(); const to = new Map();
  const put = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const r of store.data.has('DateRules') ? store.all('DateRules') : []) {
    by.set(`${r.EntityType}|${r.DateField}`, r); if (!r.SameAsLink || !r.SameAsField) continue;
    const c = store.tables.get(r.EntityType)?.byName.get(r.SameAsLink); if (!c?.references || !store.t(c.references).byName.has(r.SameAsField)) continue;
    const j = { table: r.EntityType, field: r.DateField, link: r.SameAsLink, other: c.references, otherField: r.SameAsField }; joins.push(j); put(from, j.table, j); put(to, j.other, j);
  }
  store.dateRules = { by, joins, from, to, rev: store.data.get('DateRules')?.rows.size, last: store.lastBatch }; return store.dateRules;
}

const ASK = [[/refund|deposit|pay(ment|out)?\b|money|credit/i, 'Did the money come?', 'It came'], [/promised/i, 'Did they do it?', 'They did'], [/repl(y|ies)|answer|response|decision/i, 'Did they answer?', 'They did'], [/ready/i, 'Is it ready?', 'It is'], [/test|score|grade/i, 'Did it come in?', 'It did']];
const askOf = (l) => ASK.find(([re]) => re.test(l.label)) ?? [null, 'Did it come?', 'It came'];
/** Small facts about a few tables that a date alone can't say. Returns changes to the line, or null to leave it out. */
/** Tax days wait until there is something to file: income, a job or a tax record. */
const files = (s) => ['TaxReturns', 'TaxDocuments', 'IncomeSources', 'PayStubs', 'EstimatedTaxPayments', 'PersonOrganizations'].some((n) => s.all(n).some((r) => n !== 'PersonOrganizations' || ['Job', 'Gig or side work', 'Self-employment', 'Internship'].includes(r.RoleKind)));
const TUNE = {
  TaxDeadlines: (r, l, s) => (near(s, 'TaxDeadlines', [r]).length && files(s) ? {} : null),
  // A pickup the town moved or skipped shows on its new day everywhere: Home, the calendar and search.
  PickupDays: (r, l, s) => { const c = s.where('PickupChanges', (x) => x.PickupDayID === r.ID && x.NormalDate === l.set && !x.IsDone)[0]; const to = c?.WhatChanged === 'Moved' ? c.NewDate : c?.WhatChanged === 'Skipped' ? c.NewDate ?? addTo(l.set, /INTERVAL=2/.test(r.RecurrenceRule ?? '') ? 14 : 7, 'day') : null; return to ? { date: to, moved: c.Reason ?? `${c.WhatChanged} that week` } : {}; },
  Tasks: (r, l) => (r.IsSomeday || r.Status === 'On hold' || (r.StartDate && r.StartDate > today()) ? null : { priority: r.Priority, canWait: r.CanWait === 1, timed: r.HasDueTime ? r.DueDate : null, who: r.AssignedToPersonID, ...(l.field === 'DueDate' && (r.WaitingOnID || r.WaitingOnOrganizationID || r.WaitingFor) ? { waiting: true } : {}) }),
  RecordReminders: (r, l, s) => ({ priority: { Important: 'High', Quiet: 'Low' }[r.Priority] ?? 'Medium', timed: r.RemindAt, who: adults(s).has(r.ForPersonID) ? r.ForPersonID : null, plain: true, routine: r.RecurrenceRule === 'FREQ=DAILY' && r.Priority !== 'Important', about: r.EntityType && [r.EntityType, r.EntityKey] }),
  ExpectedPayments: (r) => (Number(r.AmountDue) > 0 ? { kind: 'Expected', title: r.Name, label: 'Payment to you' } : r.Status === 'Scheduled' && r.DueDate >= today() ? { quiet: true, title: r.Name, label: 'Autopay' } : r.Status === 'Scheduled' ? { kind: 'Expected', title: r.Name, label: 'Autopay', ask: ['Did it go through?', 'It did'] } : { title: r.Name, label: 'Payment due' }),
  Interactions: (r, l, s) => { const who = s.title('People', s.get('People', r.ContactPersonID)) || s.title('Organizations', s.get('Organizations', r.OrganizationID)); return l.field === 'PromisedByDate' ? (r.PromisedText ? { title: r.PromisedText, sub: who && `${who} promised this`, ask: ['Did they do it?', 'They did'] } : r.MyPromiseText ? { title: r.MyPromiseText, sub: who && `You promised ${who}`, kind: 'Due', label: 'Due' } : { sub: who }) : l.field === 'FollowUpDate' ? { title: `Follow up${who ? ` with ${who}` : ''}`, sub: r.Topic, label: 'Follow up' } : {}; },
  SentDocuments: (r) => ({ ask: ['Did they answer?', 'They did'], about: r.EntityType && [r.EntityType, r.EntityKey] }),
  Contacts: (r, l, s) => { const who = s.title('People', s.get('People', r.PersonID)); return who ? { title: `Get in touch with ${who}` } : {}; },
  SignUpSlots: (r) => (r.PersonID || r.Status !== 'Open' ? {} : { quiet: true }),
  BelongingLoans: (r) => ({ kind: r.DueBackDate < today() ? 'FollowUp' : 'Due' }),
  Elections: (r, l) => (l.field === 'CertificationDate' ? null : {}), Invoices: () => ({ ask: ['Did the money come?', 'It came'] }), ProgramDays: (r) => (r.PlannedDate < today() ? { kind: 'FollowUp' } : {}),
  WeatherAlerts: () => null, JobHolidays: () => null, SpoilerShields: () => null, RecordMarks: () => null, SuggestionMutes: () => null, Mutes: () => null, FeedRules: () => null, AvoidedTopics: () => null, Watches: () => null,
};
const PEOPLE = ['PersonID', 'ForPersonID', 'AssignedToPersonID', 'ChildPersonID', 'StudentPersonID', 'MemberPersonID'];
/** Who does this one, when the record says it's another grown-up: they said they'd handle it, or it's their own (their shift, their class). Null means it's yours. What you do for a child or a parent stays yours, and so does a gift for anyone. */
const DOERS = ['AssignedToPersonID', 'AssignedPersonID', 'HandledByPersonID', 'ResponsiblePersonID', 'TreatedByPersonID', 'DeciderPersonID'];
const grownUps = (store, me) => {
  const fam = store.where('FamilyMembers', (m) => m.IsActive !== 0); const no = new Set([me, ...fam.filter((m) => m.IsChild || m.IsCaredFor).map((m) => m.PersonID)]);
  return new Set([...fam, ...store.where('HouseholdMembers', (m) => (m.Status ?? 'Active') === 'Active' && ['Owner', 'Partner', 'Adult'].includes(m.Role))].map((m) => m.PersonID).filter((id) => id && !no.has(id)));
};
export const adults = (store) => { if (store.adultMemo?.rev !== store.rev) { const me = store.me()?.ID; store.adultMemo = { rev: store.rev, set: grownUps(store, me) }; } return store.adultMemo.set; };
export function doer(store, table, row, depth = 0) {
  if (!row || /^Dates$|Gift|Thank|Occasion|Relationship|Wish|PersonUpdates|LaterLetters|Access|SharedScopes|Beneficiar/.test(table)) return null; const meId = store.me()?.ID; const t = store.t(table); const grown = adults(store);
  for (const c of DOERS) if (row[c]) return row[c] === meId ? null : row[c];
  if (table === 'CalendarEvents') { if (row.CoveredByPersonID) return row.CoveredByPersonID === meId ? null : row.CoveredByPersonID; const c = store.get('Calendars', row.CalendarID)?.PersonID; if (c && grown.has(c)) return c; const about = row.EntityType && depth < 2 && store.byKey(row.EntityType, row.EntityKey); return about ? doer(store, row.EntityType, about, depth + 1) : null; }
  for (const c of ['PersonID', 'MemberPersonID', 'StudentPersonID']) if (row[c]) return grown.has(row[c]) ? row[c] : null;
  if (row.ForPersonID && grown.has(row.ForPersonID) && ['Shifts', 'RecordReminders'].includes(table)) return row.ForPersonID;
  if (depth < 2) for (const c of t.columns) if (c.references && c.required && row[c.name] && !['People', 'Organizations', 'Homes', 'Lists', 'Calendars'].includes(c.references)) { const p = doer(store, c.references, store.get(c.references, row[c.name]), depth + 1); if (p) return p; }
  return null;
}
const RANK = { Tasks: 1, CalendarEvents: 1, ExpectedPayments: 2, RecordReminders: 0 };

/** Which day a reminder set by hand counts for. */
const markers = (store) => { const own = new Map(); const done = new Set(); for (const r of store.all('RecordReminders')) { if (!r.DateField) continue; if (r.DoneAt && r.MinutesBefore === 0 && r.RemindAt) done.add(`${id(r.EntityType, r.EntityKey, r.DateField)}|${toDay(r.RemindAt)}`); else if (r.IsOn && !r.DoneAt) { const k = id(r.EntityType, r.EntityKey, r.DateField); if (!own.has(k)) own.set(k, []); own.get(k).push(r); } } return { own, done }; };

/** Every open line from two months back to a year ahead, soonest first. Kept until something changes. */
export function lines(store) {
  const now = today(); if (store.lineMemo?.rev === store.rev && store.lineMemo.day === now) return store.lineMemo.list;
  const rules = dateRules(store); const { own, done } = markers(store); const lo = addTo(now, -WINDOW.back, 'day'); const hi = addTo(now, WINDOW.ahead, 'day'); const all = new Map(); const byRecord = new Map(); const meId = store.me()?.ID; const used = new Set();
  const yearly = (md) => { const y = Number(now.slice(0, 4)); const a = `${y}-${md}`; return a >= now ? a : `${y + 1}-${md}`; };
  for (const list of store.dates.values()) for (const d of list) {
    if (d.IsDone) continue; const born = !!d.MonthDay; if (!LIVE.has(d.DateKind) && !(born || (d.LeadDays && d.DateKind === 'Starts'))) continue;
    let date = born ? yearly(d.MonthDay) : d.DateValue; if (date.length !== 10 || date < lo || date > hi) continue; if (d.DateKind === 'Starts' && date < now) continue;
    const rule = rules.by.get(`${d.EntityType}|${d.DateField}`); if (rule && (rule.ShowOn === 'Neither' || rule.ShowOn === 'Calendar only')) continue;
    const k = id(d.EntityType, d.EntityKey, d.DateField); if (done.has(`${k}|${date}`)) continue; const row = store.byKey(d.EntityType, d.EntityKey); if (!row || store.secret(d.EntityType, row)) continue;
    if (born && d.DateKind === 'Anniversary' && d.EntityType === 'PersonRelationships' && ['PersonID', 'RelatedPersonID'].some((c) => store.get('People', row[c])?.DeathDate)) continue;
    if (d.DateKind === 'Birthday' && (row.DeathDate || row.Status === 'Deceased')) continue;
    const how = row.IfDayOff ?? rule?.IfDayOff; const open = openDay(store, date, how, row.DayOffGroup ?? rule?.DayOffGroup ?? null); const mine = own.get(k) ?? [];
    let l = { id: k, table: d.EntityType, key: d.EntityKey, field: d.DateField, kind: d.DateKind, label: d.Label, set: date, date: open.day, moved: open.why, lead: rule?.NoticeDays ?? d.LeadDays ?? 7, code: d.ModuleCode, row, routine: !!rule?.ShowAsOne, also: [], reminders: mine, yearly: born };
    const tune = TUNE[d.EntityType]; if (tune) { const x = tune(row, l, store); if (!x) continue; Object.assign(l, x); }
    if (l.who === undefined) { const p = PEOPLE.find((c) => row[c]); l.whose = p ? row[p] : null; if (!l.yearly) l.who = doer(store, l.table, row); }
    l.from = mine.length ? mine.map((r) => (r.RemindAt ? toDay(r.RemindAt) : addTo(l.date, -Math.ceil((r.MinutesBefore ?? 0) / 1440), 'day'))).sort()[0] : addTo(l.date, -l.lead, 'day'); if (l.table === 'Tasks' && l.priority === 'High' && !mine.length && l.from === l.date) l.from = addTo(l.date, -1, 'day'); // High tasks show the day before
    if (mine.some((r) => r.Priority === 'Important')) l.priority = 'High'; if (mine.some((r) => r.SnoozedUntil > clock.now())) l.asleep = Math.max(...mine.map((r) => r.SnoozedUntil ?? 0)); if (mine.length) { l.note = mine.find((r) => r.Label !== l.label)?.Label ?? null; for (const r of mine) used.add(r.Key); }
    all.set(k, l); const rk = `${d.EntityType}|${d.EntityKey}`; if (!byRecord.has(rk)) byRecord.set(rk, []); byRecord.get(rk).push(l);
  }
  // A reminder on a date that is showing belongs to that line; one whose date is settled goes quiet with it.
  for (const l of [...all.values()]) if (l.table === 'RecordReminders' && (used.has(l.key) || (l.row.DateField && !l.row.DateField.startsWith('Custom.') && store.dates.has(`${l.row.EntityType}|${l.row.EntityKey}`)))) all.delete(l.id);
  // The same thing in two places shows once: the record itself leads, and its task, event or payment rides along.
  const boss = new Map(); const top = (l) => { while (boss.has(l.id)) l = boss.get(l.id); return l; };
  const heavy = (l) => (RANK[l.table] ?? 3) * 10 + ({ Deadline: 3, CancelBy: 3, ReturnBy: 2, Due: 1 }[l.kind] ?? 0);
  const join = (a, b) => { a = top(a); b = top(b); if (a === b) return; if (heavy(b) > heavy(a)) [a, b] = [b, a]; boss.set(b.id, a); a.also.push(b, ...b.also); b.also = []; if (b.priority === 'High') a.priority = 'High'; if (b.from < a.from) a.from = b.from; a.timed ??= b.timed; if (b.asleep && !a.asleep) a.asleep = b.asleep; };
  const differ = (l, o) => { if (o && l.date !== o.date && !l.differs) l.differs = { table: o.table, key: o.key, date: o.date }; };
  for (const l of all.values()) {
    for (const j of rules.from.get(l.table) ?? []) if (j.field === l.field && l.row[j.link]) { const o = store.get(j.other, l.row[j.link]); const x = o && all.get(id(j.other, o.Key, j.otherField)); if (!x) continue; if (x.date === l.date) join(l, x); else differ(l, x); }
    const r = l.row; if (!r.EntityType || !r.EntityKey || !(l.table in RANK) || l.table === 'RecordReminders') continue;
    if (r.DateField && ((l.table === 'Tasks' && l.field === 'DueDate') || (l.table === 'CalendarEvents' && l.field === 'StartAt'))) { const x = all.get(id(r.EntityType, r.EntityKey, r.DateField)); if (x) { if (x.date === l.date) join(x, l); else differ(x, l); } continue; }
    const same = (byRecord.get(`${r.EntityType}|${r.EntityKey}`) ?? []).find((x) => x.date === l.date && x !== l); if (same) join(same, l);
  }
  // One record with two dates on one day is one line.
  for (const list of byRecord.values()) if (list.length > 1) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (list[i].date === list[j].date && all.has(list[i].id) && all.has(list[j].id)) join(list[i], list[j]);
  // Late means you can still do something about it. A last day that went by, or a date with no way to finish it, is not late.
  const canSettle = (l) => { if (l.kind === 'Deadline' && (/^Last day\b/.test(l.label) || /\b(ends?|closes?)$/.test(l.label))) return false; const t = store.t(l.table); return !!(rules.by.get(`${l.table}|${l.field}`)?.RepeatEvery || OWN[l.table]?.next === l.field || (t.meta.done ?? []).some((d) => !d.dates || d.dates.includes(l.field))); };
  const out = [];
  for (const l of all.values()) {
    if (boss.has(l.id)) continue; const n = daysBetween(now, l.date); l.n = n;
    if (l.waiting && n < 0) l.kind = 'FollowUp';
    l.status = n >= 0 ? 'ahead' : l.kind === 'Expected' ? (n >= -45 ? 'ask' : null) : l.plain ? (n >= -14 ? 'open' : null) : DO.has(l.kind) ? (canSettle(l) ? 'late' : l.kind === 'Deadline' ? null : 'open') : l.kind === 'FollowUp' ? (n >= -30 ? 'open' : null) : l.kind === 'Expires' && STILL.has(l.table) ? 'late' : null;
    if (!l.status) continue; l.mine = !(l.who ?? null) || l.who === meId; out.push(l);
  }
  out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.timed ?? 0) - (b.timed ?? 0)));
  store.lineMemo = { rev: store.rev, day: now, list: out }; return out;
}

const PAST = { ends: 'ended', end: 'ended', expires: 'expired', renews: 'renewed', starts: 'started', closes: 'closed', close: 'closed', opens: 'opened', open: 'opened', arrives: 'arrived', unpins: 'unpinned' };
const VERB = /^(Act|Add|Confirm|Explain|Measure|Rotate|Treat|Trim|Answer|Apply|Ask|Bring|Book|Buy|Call|Change|Check|Choose|Claim|Clean|Decide|Drop|Enroll|Feed|File|Fill|Finish|Follow|Get|Give|Go|Keep|Look|Make|Meet|Mount|Move|Nudge|Open|Order|Pay|Pick|Post|Practice|Put|Read|Refresh|Register|Remind|Renew|Reorder|Replace|Reply|Report|Rescan|Return|Review|Say|Send|Show|Sign|Study|Swap|Take|Talk|Tell|Test|Thank|Try|Turn|Update|Use|Visit|Vote|Wake|Water|Write)\b/;
/** A day the way a person says it: today, tomorrow, Saturday, Jan 9. */
export function dayWord(date, now = today()) {
  const n = daysBetween(now, date); if (n === 0) return 'today'; if (n === 1) return 'tomorrow'; if (n === -1) return 'yesterday'; if (n > 1 && n < 7) return nice(date, { weekday: true }).split(',')[0]; if (n < -1 && n >= -13) return `${-n} days ago`; const s = nice(date, { short: true }); return n > -200 && n < 200 ? s.split(',')[0] : s;
}
const plainDay = (date) => nice(date, { short: true }).split(',')[0];
/** What to say under the name: "Due tomorrow", "Report it by Saturday", "Trial ends today", "Did it come? Expected yesterday." */
export function sayWhen(l) {
  const w = dayWord(l.date); const n = l.n ?? daysBetween(today(), l.date); const near = /^t/.test(w); const label = l.label.replace(/\s+(on|date|today)$/i, ''); const on = near || n < 0 ? ` ${w}` : ` on ${w}`; const late = `${n === -1 ? 'one day' : `${-n} days`} late`; const clockAt = l.timed && n >= 0 && n < 2 && !isNaN(l.timed) ? ` at ${niceTime(l.timed)}` : '';
  if (l.status === 'ask') return `${(l.ask ?? askOf(l).slice(1))[0]} ${l.kind === 'Expected' ? 'Expected' : 'Due'} ${w}.`;
  if (l.yearly) return `${label}${on}`; if (l.plain) return `Reminder${n < 0 ? ` from ${n === -1 ? 'yesterday' : plainDay(l.date)}` : `${on}${clockAt}`}`;
  const last = label.split(' ').at(-1).toLowerCase();
  if (label.endsWith('?')) return n <= 0 ? label : `${label} ${w[0].toUpperCase()}${w.slice(1)}.`;
  if (last === 'by') return n < 0 ? `${label} ${plainDay(l.date)}, ${late}` : `${label} ${w}`;
  if (last === 'due' || last === 'needed') return n < 0 ? `${label} ${w}` : `${label}${on}${clockAt}`;
  if (VERB.test(label)) return n < 0 ? `${label}, ${l.status === 'late' ? late : `since ${plainDay(l.date)}`}` : n === 0 ? `${label} today` : `${label}${['Due', 'Deadline', 'CancelBy', 'ReturnBy', 'Expires'].includes(l.kind) ? ` by ${w}` : on}`;
  if (PAST[last]) return n < 0 ? `${label.slice(0, -last.length)}${label.includes(' ') ? PAST[last] : PAST[last][0].toUpperCase() + PAST[last].slice(1)} ${w}` : `${label}${on}`;
  return n < 0 ? `${label}, since ${n === -1 ? 'yesterday' : plainDay(l.date)}` : `${label}: ${w}`;
}
export const askWords = (l) => (l.ask ?? askOf(l).slice(1));

/** How much a line matters this morning. Law, health and money first; what costs most to miss; then how soon. */
const BASE = { Deadline: 34, CancelBy: 32, ReturnBy: 26, Due: 22, Expires: 18, Service: 12, Birthday: 14, Renews: 8, Expected: 8, FollowUp: 9, SupportEnds: 2, Ends: 2, Anniversary: 8, Starts: 5, Appointment: 0 };
const GROUP = { D: 5, E: 5, F: 7, H: 8, G: 3, K: 2, X: 2, A: 2, B: 5, C: -8, I: -2, J: -8, L: -3 };
export function weight(store, l) {
  let x = (BASE[l.kind] ?? 0) + (GROUP[l.code?.[0]] ?? 0); const n = l.n;
  x += n < 0 ? 14 - Math.min(-n, 30) * 0.7 : n === 0 ? 22 : n === 1 ? 17 : n <= 3 ? 9 : n <= 7 ? 4 : n <= 14 ? 0 : n <= 30 ? -7 : -14;
  x += { High: 12, Medium: 0, Low: -10 }[l.priority] ?? 0; if (l.table === 'Tasks') x += l.canWait ? -2 : 5; if (l.waiting) x -= 12; if (l.quiet) x -= 25; if (l.routine) x -= 30;
  if (l.status === 'ask') x += 2; const owed = amount(store, l); if (owed) x += owed >= 500 ? 9 : owed >= 100 ? 6 : 3; return x;
}
/** What the line would cost, when its record says money is owed on that date. */
export function amount(store, l) { const m = [l, ...l.also].flatMap((x) => (store.money.get(`${x.table}|${x.key}`) ?? []).filter((y) => ['Owed', 'Planned'].includes(y.MoneyKind) && (!y.MoneyDate || y.MoneyDate === x.set))); return m.length ? Math.abs(m[0].Amount) : null; }

/** Which lines to bring up now: inside their notice, not snoozed, not muted, not another person's. */
export function current(store, { home = false, days = null } = {}) {
  const now = today(); const t = clock.now(); const marks = new Map(store.all('RecordMarks').map((m) => [`${m.EntityType}|${m.EntityKey}`, m])); const mods = new Map(store.all('ModuleSettings').map((m) => [m.ModuleCode, m]));
  return lines(store).filter((l) => {
    const m = marks.get(`${l.table}|${l.key}`); const s = mods.get(l.code); if (s && (s.IsOn === 0 || (home && s.IsHiddenFromHome))) return false;
    if (m?.IsArchived || (m?.NoReminders && !l.plain && !l.reminders.length) || m?.SnoozedUntil > t || l.asleep > t) return false; if (home && (m?.IsHiddenFromHome || !l.mine || l.kind === 'Appointment')) return false;
    l.hush = !!m?.IsQuiet; return days === null ? l.from <= now : l.date <= addTo(now, days, 'day');
  });
}
const parentOf = (store, l) => { const c = store.t(l.table).columns.find((x) => x.references && x.required && l.row[x.name] && !['People', 'Organizations', 'Lists', 'Calendars'].includes(x.references)); return c ? `${l.table}|${l.field}|${l.date}|${c.name}|${l.row[c.name]}` : null; };
/** Home's list: the few that matter most, in the order to tackle them, and a count of the rest. Routines (flashcards, plants, chores) are summed up apart. */
export function forHome(store, { limit = 8, must = false } = {}) {
  const every = alerts(store); const warn = every.slice(0, 3); const small = every.length - warn.length; limit = Math.max(3, limit - warn.length);
  const onToday = (l) => l.plain && l.n === 0 && l.row.EntityType === 'CalendarEvents'; const open = current(store, { home: true }); const rows = open.filter((l) => !l.routine && !onToday(l) && (!must || (l.n <= 1 && ['Due', 'Deadline', 'CancelBy', 'ReturnBy', 'Expires'].includes(l.kind) && !(l.table === 'Tasks' && l.canWait && l.priority !== 'High'))));
  const seen = new Set(); const groups = new Map(); const list = [];
  for (const l of rows.map((x) => ({ ...x, score: weight(store, x) })).sort((a, b) => b.score - a.score || a.n - b.n)) {
    const rk = `${l.table}|${l.key}`; if (seen.has(rk)) continue; seen.add(rk); const p = parentOf(store, l); if (p && groups.has(p)) { groups.get(p).same.push(l); continue; } l.same = []; if (p) groups.set(p, l); list.push(l);
  }
  const top = []; const rest = []; const per = {}; for (const l of list) { const c = (per[l.table] = (per[l.table] ?? 0) + 1); const m = l.code === 'X' || l.table === 'Tasks' ? 0 : (per[l.code] = (per[l.code] ?? 0) + 1); if (top.length < limit && l.score >= 20 && c <= (l.table === 'Tasks' ? 3 : 2) && m <= 2) top.push(l); else rest.push(l); }
  const routine = new Map(); for (const l of open) if (l.routine && l.n <= 0) routine.set(l.table, (routine.get(l.table) ?? 0) + 1);
  // What you marked High and is due by tomorrow is never left out: it takes the place of the lightest line that can wait.
  if (!must) for (const l of rest.filter((x) => x.table === 'Tasks' && x.priority === 'High' && x.n >= 0 && x.n <= 1 && !x.waiting).slice(0, 3)) { const out = top.filter((x) => !(x.priority === 'High' && x.n <= 1)).sort((a, b) => (a.n < 2) - (b.n < 2) || a.score - b.score)[0]; if (out && top.length >= limit) { top.splice(top.indexOf(out), 1); rest.unshift(out); } rest.splice(rest.indexOf(l), 1); top.push(l); }
  top.sort((a, b) => Math.max(a.n, 0) - Math.max(b.n, 0) || b.score - a.score);
  return { alerts: warn, small, top, rest, routine: [...routine].map(([table, n]) => ({ table, n })) };
}
/** What the long list of reminders holds, before any chip is pressed: no everyday rows, appointments or endings. */
export const listed = (x) => !x.routine && !(['Appointment', 'Ends', 'SupportEnds'].includes(x.kind) || (x.kind === 'Starts' && !x.yearly));
/** What comes after the days a list shows, soonest first: a task 26 days off is written down, not lost. days: how far the list already looks. */
export const comingLater = (store, { days = 14, home = false, most = 5 } = {}) => { const seen = new Set(); return current(store, { home, days: 730 }).filter((x) => listed(x) && !x.plain && x.n > days && !seen.has(`${x.table}|${x.key}`) && seen.add(`${x.table}|${x.key}`)).sort((a, b) => a.n - b.n).slice(0, most); };
/** Reminders that switched-off modules hold back, past due or in the next days: [{ code, n, next }], most first. codes: modules to ask about, on or off. */
export function heldBack(store, { codes = null, days = 365 } = {}) {
  const off = new Set(codes ?? store.all('ModuleSettings').filter((m) => m.IsOn === 0).map((m) => m.ModuleCode)); if (!off.size) return []; const by = new Map(); const end = addTo(today(), days, 'day');
  for (const l of lines(store)) { if (!off.has(l.code) || !listed(l) || l.plain || l.date > end || !['ahead', 'late', 'open', 'ask'].includes(l.status)) continue; const x = by.get(l.code) ?? { code: l.code, n: 0, next: null }; x.n++; if (l.n >= 0 && (!x.next || l.date < x.next.date)) x.next = l; by.set(l.code, x); } return [...by.values()].sort((a, b) => b.n - a.n);
}
/** Everything past due, the same count on Home and in Reminders. */
export const pastDue = (store) => current(store, { days: 14 }).filter((x) => listed(x) && x.status === 'late');
const GONE = /^(?:Sold|Given away|Donated|Totaled|Returned|Recycled|Thrown away)$/;
/** Warnings that come before any list: a recall that may be yours, a storm on the way. */
export function alerts(store) {
  const t = clock.now(); const out = []; const URGENT = 'Stop using it now'; const muted = new Set(store.all('RecordMarks').filter((m) => m.NoReminders || m.SnoozedUntil > t).map((m) => `${m.EntityType}|${m.EntityKey}`));
  // A recall on something you have shows until you say you saw it or it is fixed. Several on one thing, none of them urgent, are one line.
  const by = new Map();
  for (const m of store.all('RecallMatches')) { const r = store.get('Recalls', m.RecallID); if (!r || !['New', 'Checking', 'Affected'].includes(m.Status) || muted.has(`RecallMatches|${m.Key}`)) continue; const thing = store.titleByKey(m.EntityType, m.EntityKey); const own = store.byKey(m.EntityType, m.EntityKey); if (own?.TrashedAt || GONE.test(own?.Status ?? '')) continue; const now = r.UrgencyLevel === URGENT; const what = recalled(r.Component ?? r.Summary ?? ''); const text = (now && r.WhatToStopText) || `${m.Status === 'Affected' ? r.FixText ?? r.Hazard ?? '' : r.LotNumbers ? 'Check the numbers on yours.' : 'See if yours is one of them.'}`;
    const a = { table: 'RecallMatches', row: m, rows: [m], thing, icon: 'triangle-alert', rank: now ? 0 : m.Status === 'Affected' ? 1 : 2.5, title: `Recall: ${[what, thing].filter(Boolean).filter((x, i, l) => !i || !l[0].toLowerCase().includes(x.toLowerCase())).join(', ')}`, text }; const k = `${m.EntityType}|${m.EntityKey}`; const old = a.rank === 2.5 && by.get(k); if (!old) { if (a.rank === 2.5) by.set(k, a); out.push(a); continue; } old.rows.push(m); old.title = `${old.rows.length} recalls: ${thing}`; old.text = 'See if yours is one of them.'; }
  for (const a of store.all('WeatherAlerts')) { if (a.Status !== 'Active' || (a.ExpiresAt && a.ExpiresAt < t) || muted.has(`WeatherAlerts|${a.Key}`)) continue; const now = ['Warning', 'Emergency'].includes(a.AlertLevel); out.push({ table: 'WeatherAlerts', row: a, icon: 'cloud-alert', rank: a.AlertLevel === 'Emergency' ? 0 : now ? 1 : 2, title: a.Event, text: [a.Headline, a.Instructions].filter(Boolean).join('. ') }); }
  return out.sort((a, b) => a.rank - b.rank);
}

// Finishing. A module's own button knows best (it keeps the log, moves the next date). Then the table's "done" field, then the repeat, then a plain mark.
const NOPE = /\b(no|not|never|cancel(ed)?|skip|gave up|give up|turn(ed)? .*down|pause|pass on|withdraw|lost|avoid|rule|let it go|ask|remind|too|stop(ped)?)\b|n't|didn’t/i;
const YES = /^(Done|Paid|Returned|Finished|Completed?|Sent|Received|Renewed|Filed|Submitted|Answered|Arrived|Delivered|Registered|Enrolled|Voted|Posted|Thanked|Kept|Picked up|Yes)$/;
const OWN = { MaintenanceSchedules: { last: 'LastDoneDate', next: 'NextDueDate', every: (r) => (r.IntervalDays ? [r.IntervalDays, 'day'] : r.IntervalMonths ? [r.IntervalMonths, 'month'] : null) }, PreventiveCare: { last: 'LastDoneDate', next: 'NextDueDate', every: (r) => (r.EveryMonths ? [r.EveryMonths, 'month'] : null) }, FermentationBatches: { last: 'LastFedAt', next: 'NextFeedDate', every: (r) => (r.FeedEveryDays ? [r.FeedEveryDays, 'day'] : null) }, PetCareSchedules: { last: 'LastDoneAt', next: 'NextDueDate', every: (r) => [r.EveryDays || 1, 'day'] }, PlantCareSchedules: { last: 'LastDoneDate', next: 'NextDueDate', every: (r) => (r.IntervalDays ? [r.IntervalDays, 'day'] : null) }, Chores: { last: 'LastDoneAt', next: 'NextDueDate', every: (r) => (r.IntervalDays ? [r.IntervalDays, 'day'] : { Daily: [1, 'day'], Weekly: [7, 'day'], 'Every two weeks': [14, 'day'], Monthly: [1, 'month'], Quarterly: [3, 'month'], Yearly: [1, 'year'] }[r.Frequency] ?? null) } };
const liveDates = (t) => t.meta.dates.filter((d) => LIVE.has(d.kind)).length;
/** The field that says this one date is settled. A status that settles the whole record counts only when this is its one date, or when it was a bill and you paid it. */
const doneCol = (store, l) => {
  if (l.table === 'ExpectedPayments' && l.field === 'DueDate') return { col: 'Status', value: 'Paid' };
  const t = store.t(l.table); const paid = (store.money.get(`${l.table}|${l.key}`) ?? []).some((m) => m.MoneyKind === 'Owed' && m.MoneyDate === l.set);
  for (const d of t.meta.done ?? []) {
    if (d.not || d.col.includes('.') || (d.dates && !d.dates.includes(l.field))) continue; const c = t.byName.get(d.col); if (!c || c.references) continue; const own = !!d.dates && d.dates.length < 3;
    if (d.is) { const v = (paid && d.is.find((x) => /^Paid( in full)?$/.test(x))) || ((own || liveDates(t) === 1) && d.is.find((x) => YES.test(x) && !/^Paid/.test(x))); if (v) return { col: d.col, value: v }; continue; }
    if ((own || liveDates(t) === 1) && !/Cancel|Last|Closed|Denied|Stopped/.test(d.col) && ['DATE', 'DATETIME', 'BOOLEAN'].includes(c.type)) return { col: d.col, value: c.type === 'DATE' ? today() : c.type === 'DATETIME' ? clock.now() : 1 };
  }
  return null;
};
/** Marks a bill paid. Its cost is written down once: on the thing it is for, or as money spent when no bank account of yours will bring the line in. */
function paid(store, e) {
  const r = store.get('RecurringTransactions', e.RecurringTransactionID); const n = leftOn(store, e); const plain = n < 0 && !e.ToAccountID && !r?.ToAccountID && !e.AccountID && !r?.AccountID && !(r ?? e).EntityType && !r?.ServiceSubscriptionID;
  const t = plain && store.save('Transactions', { TransactionDate: today(), Amount: n, PayeeName: e.Name, PayeeOrganizationID: e.PayeeOrganizationID ?? r?.PayeeOrganizationID ?? null, CategoryID: e.CategoryID ?? r?.CategoryID ?? null, RecurringTransactionID: r?.ID ?? null, ExpectedPaymentID: e.ID });
  if (!n) { store.save('ExpectedPayments', { Status: 'Paid', PaidDate: today() }, { id: e.ID }); return; } for (const x of billPaid(store, { bill: e, txn: t?.ID ?? null, amount: n, date: today() })) store.save(x.table, x.set, x.id ? { id: x.id } : {});
}
const BUTTON = { CancelBy: 'Decided', ReturnBy: 'Returned', Expires: 'Handled', Renews: 'Got it', Birthday: 'Got it', Anniversary: 'Got it', Starts: 'Got it' };
/** The button that settles a line: { label, run }. Everything that stands for the same thing is settled with it, as one step. */
export function finisher(store, l, actions = []) {
  const t = store.t(l.table); const row = store.byKey(l.table, l.key); if (!row || ['Appointment', 'Ends', 'SupportEnds'].includes(l.kind) || (l.kind === 'Starts' && !l.yearly)) return null; const rule = dateRules(store).by.get(`${l.table}|${l.field}`); const own = OWN[l.table]?.next === l.field ? OWN[l.table] : null;
  const settles = (a) => a.do?.some((s) => (s.change === 'row' && (Object.keys(s.set).some((c) => c === l.field || c === rule?.LastDoneField || c === own?.last) || (t.meta.done ?? []).some((d) => d.col in s.set && (d.dates?.includes(l.field) || (!d.dates && !['FollowUp', 'Expected'].includes(l.kind))) && (d.is ? d.is.includes(String(s.set[d.col])) : s.set[d.col] !== null)))) || (own && /^Done/.test(a.label) && s.add));
  const act = l.table === 'Tasks' ? null : actions.find((a) => !NOPE.test(a.label) && settles(a) && canDo(store, l.table, row, a)); const col = doneCol(store, l); const label = l.status === 'ask' ? (l.ask ?? askOf(l).slice(1))[1] : act?.label ?? (l.table === 'Tasks' ? 'Done' : rule?.RepeatEvery ? 'Checked' : typeof col?.value === 'string' && YES.test(col.value) && col.value !== 'Yes' ? col.value : /^(Returned|Paid|Sent|Received|Answered|Filed|Thanked|Submitted|Registered|Fixed)(?=Date|At|On)/.exec(col?.col ?? '')?.[0] ?? BUTTON[l.kind] ?? 'Done');
  if (!act && !col && !own && !rule?.RepeatEvery && !DO.has(l.kind) && !['Expected', 'FollowUp', 'Expires', 'Renews', 'CancelBy', 'ReturnBy', 'Birthday', 'Anniversary', 'Starts'].includes(l.kind) && !l.plain) return null;
  const run = () => store.group(`${label}: ${titleFor(store, l)}`, 'Edit', () => {
    const dayNow = (m) => (store.dates.get(`${m.table}|${m.key}`) ?? []).find((x) => x.DateField === m.field)?.DateValue; const was = new Map((l.also ?? []).map((m) => [m, dayNow(m)]));
    const still = () => { const d = (store.dates.get(`${l.table}|${l.key}`) ?? []).find((x) => x.DateField === l.field); return d && !d.IsDone && d.DateValue === l.set; };
    if (l.table === 'RecordReminders') finishReminder(store, row); else if (l.table === 'Tasks') finishTask(store, row); else if (act) doAction(store, l.table, row, act);
    if (still() && l.table !== 'RecordReminders') { if (rule?.RepeatEvery) again(store, l, rule); else if (own?.every(row)) { let d = today(); d = addTo(d, ...own.every(row)); store.save(l.table, { [own.last]: t.byName.get(own.last).type === 'DATE' ? today() : clock.now(), [own.next]: d }, { id: row.ID }); } else if (l.table === 'ExpectedPayments' && col) paid(store, row); else if (col) { try { store.save(l.table, { [col.col]: col.value }, { id: row.ID }); } catch { /* the plain mark below settles it */ } } }
    if (still() && l.table !== 'RecordReminders') settle(store, l);
    for (const r of l.reminders) if (!r.DoneAt) finishReminder(store, store.get('RecordReminders', r.ID));
    for (const m of l.also) if (m.table === 'Tasks') { const x = store.byKey('Tasks', m.key); if (x && x.Status !== 'Completed') finishTask(store, x, { record: l.table === 'Tasks' }); } else if (m.table === 'RecordReminders') { const x = store.byKey('RecordReminders', m.key); if (x) finishReminder(store, x); } else if (m.table !== 'CalendarEvents' && !(m.table === l.table && m.key === l.key)) { const d = (store.dates.get(`${m.table}|${m.key}`) ?? []).find((x) => x.DateField === m.field); const c = doneCol(store, m); if (d && !d.IsDone && d.DateValue === was.get(m)) { if (c) store.save(m.table, { [c.col]: c.value }, { id: store.byKey(m.table, m.key).ID }); else settle(store, m); } }
  });
  return { label, run };
}
/** A plain "this one is handled" for a date whose table has no field for it. */
const settle = (store, l) => store.save('RecordReminders', { EntityType: l.table, EntityKey: l.key, DateField: l.field, Label: l.label, MinutesBefore: 0, RemindAt: noonUTC(l.set), DoneAt: clock.now() });
function again(store, l, rule) {
  const unit = rule.RepeatUnit.toLowerCase().replace(/s$/, ''); const t = store.t(l.table); let d = rule.RepeatFrom === 'Due date' ? l.set : today(); do d = addTo(d, rule.RepeatEvery, unit); while (d <= today()); const last = rule.LastDoneField && t.byName.get(rule.LastDoneField);
  store.save(l.table, { [l.field]: t.byName.get(l.field).type === 'DATETIME' ? store.byKey(l.table, l.key)[l.field] + daysBetween(l.set, d) * 864e5 : d, ...(last ? { [rule.LastDoneField]: last.type === 'DATETIME' ? clock.now() : today() } : {}) }, { id: l.row.ID });
}
const step = { Hourly: null, Daily: [1, 'day'], Weekly: [1, 'week'], Monthly: [1, 'month'], Quarterly: [3, 'month'], Yearly: [1, 'year'] };
/** A task that repeats moves to its next day; any other is completed. Either way it keeps a line in the log, and the record it stands for (a filter, a checkup, a plant) moves to its own next date too. */
export function finishTask(store, row, { record = true } = {}) {
  return store.batch ? finish(store, row, record) : store.group(`Done: ${row.Name}`, 'Edit', () => finish(store, row, record));
}
function finish(store, row, record) {
  const now = clock.now(); const day = dayOf('Tasks', row, 'DueDate') ?? today(); const base = row.RepeatFrom === 'Completion' ? today() : day; let next = null;
  if (row.RecurrenceRule) next = nextRepeat(row.RecurrenceRule, base, base > today() ? base : today()); else if (step[row.Frequency]) { next = base; do next = addTo(next, ...step[row.Frequency]); while (next <= today()); }
  if (store.tables.has('TaskCompletions')) store.save('TaskCompletions', { TaskID: row.ID, CompletedAt: now, CompletedByPersonID: store.me()?.ID ?? null, Result: 'Done', ForDueDate: row.DueDate ? day : null });
  const over = !next || (row.RepeatUntilDate && next > row.RepeatUntilDate);
  const out = store.save('Tasks', over ? { Status: 'Completed', CompletedAt: now } : { LastCompletedAt: now, Status: 'Not started', PostponedCount: 0, DueDate: row.DueDate ? row.DueDate + daysBetween(day, next) * 864e5 : noonUTC(next) }, { id: row.ID });
  if (record) moveSchedule(store, row); return out;
}
/** Unchecking a finished task opens it again and takes its line out of the log. */
export const reopenTask = (store, row) => store.group(`Back on the list: ${row.Name}`, 'Edit', () => { for (const c of store.where('TaskCompletions', { TaskID: row.ID, CompletedAt: row.CompletedAt })) store.trash('TaskCompletions', c.ID); return store.save('Tasks', { Status: 'Not started', CompletedAt: null }, { id: row.ID }); });
/** The record a finished task stands for: its "last done" day is today, and its next date is counted from there. */
function moveSchedule(store, task) {
  const t = store.tables.get(task.EntityType); const row = t && store.byKey(task.EntityType, task.EntityKey); if (!row || row.TrashedAt) return;
  const own = OWN[t.name]; const rules = dateRules(store).by; const mine = task.DateField ? rules.get(`${t.name}|${task.DateField}`) : null; const put = (col) => ({ [col]: t.byName.get(col).type === 'DATETIME' ? clock.now() : today() });
  if (own && (!task.DateField || task.DateField === own.next)) { const every = own.every(row); store.save(t.name, { ...put(own.last), ...(every ? { [own.next]: addTo(today(), ...every) } : {}) }, { id: row.ID }); return; }
  if (mine?.RepeatEvery && row[task.DateField]) { const l = { table: t.name, key: row.Key, field: task.DateField, set: dayOf(t.name, row, task.DateField), row }; if (l.set?.length === 10) again(store, l, mine); return; }
  const last = ['LastDoneDate', 'LastDoneAt'].find((c) => t.byName.has(c)); if (last && !own && !task.DateField) store.save(t.name, put(last), { id: row.ID });
}
function finishReminder(store, r) {
  const day = r.RemindAt ? toDay(r.RemindAt) : today(); const next = r.RecurrenceRule && !r.DateField ? nextRepeat(r.RecurrenceRule, day, day > today() ? day : today()) : null;
  if (next && !(r.RepeatUntilDate && next > r.RepeatUntilDate)) { const d = new Date(r.RemindAt); const [y, m, x] = next.split('-').map(Number); d.setFullYear(y, m - 1, x); return store.save('RecordReminders', { RemindAt: d.getTime(), SnoozedUntil: null, LastShownAt: clock.now() }, { id: r.ID }); }
  return store.save('RecordReminders', { DoneAt: clock.now() }, { id: r.ID });
}
/** Things to do that have no day yet, newest first: written down, so they never vanish. Someday ideas, things on hold and other people's tasks stay out. */
export function undated(store) {
  if (!store.tables.has('Tasks')) return []; const hid = store.hidden(); const me = store.me()?.ID; const projects = new Set(['On hold', 'Canceled', 'Completed', 'Done']);
  return store.where('Tasks', (r) => !r.DueDate && !r.DoOnDate && !r.StartDate && !r.NudgeOnDate && !r.CompletedAt && !r.IsSomeday && !r.ParentTaskID && !r.WaitingOnID && !projects.has(r.Status) && (!r.AssignedToPersonID || r.AssignedToPersonID === me)).filter((r) => !hid.has(`Tasks|${r.Key}`) && !store.isShut('Tasks', r)).sort((a, b) => (b.Priority === 'High') - (a.Priority === 'High') || (b.CreatedAt ?? 0) - (a.CreatedAt ?? 0) || b.ID - a.ID);
}
/** Brings one date back later. It never moves the date itself. */
export function snooze(store, l, days) {
  const until = new Date(`${addTo(today(), days, 'day')}T07:00:00`).getTime(); const r = l.table === 'RecordReminders' ? store.byKey('RecordReminders', l.key) : l.reminders[0] && store.get('RecordReminders', l.reminders[0].ID);
  return store.group(`Later: ${titleFor(store, l)}`, 'Edit', () => (r ? store.save('RecordReminders', { SnoozedUntil: until, SnoozeCount: (r.SnoozeCount ?? 0) + 1 }, { id: r.ID }) : store.save('RecordReminders', { EntityType: l.table, EntityKey: l.key, DateField: l.field, Label: l.label, MinutesBefore: Math.max(l.lead, 1) * 1440, SnoozedUntil: until, SnoozeCount: 1 })));
}
/** Settles many lines as one step, so one Undo takes it all back. how: 'done' (finished, the usual way for each), 'clear' (off the list; the records stay as they are),
 *  'later' (ask again on that day), 'move' (your own tasks and reminders get the new day; a date someone else set stays, and Seymour asks again that day).
 *  date: the day for later and move. actionsFor(l): the module's buttons for that record. Gives { n, moved }. */
export function settleMany(store, list, how, { date = null, actionsFor = () => [] } = {}) {
  const days = date ? daysBetween(today(), date) : 0; let moved = 0; if (!list.length || (['later', 'move'].includes(how) && !(days > 0))) return { n: 0, moved };
  store.wide(() => store.group(`${{ done: 'Done', clear: 'Cleared', later: 'Later', move: 'Moved' }[how]}: ${list.length} ${list.length === 1 ? 'reminder' : 'reminders'}`, 'Edit', () => {
    for (const l of list) {
      if (!store.byKey(l.table, l.key)) continue;
      if (how === 'done') { const f = finisher(store, l, actionsFor(l)); if (f) f.run(); else settle(store, l); } else if (how === 'clear') { if (l.table === 'RecordReminders') finishReminder(store, store.byKey(l.table, l.key)); else settle(store, l); for (const m of l.also) if (!['RecordReminders', 'CalendarEvents'].includes(m.table) && !(m.table === l.table && m.key === l.key)) settle(store, m); } else if (how === 'move' && l.table === 'Tasks' && l.field === 'DueDate') { const r = store.byKey('Tasks', l.key); store.save('Tasks', { DueDate: r.DueDate + daysBetween(dayOf('Tasks', r, 'DueDate'), date) * 864e5, PostponedCount: (r.PostponedCount ?? 0) + 1 }, { id: r.ID }); moved++; } else if (how === 'move' && l.table === 'RecordReminders' && l.row.RemindAt) { const r = store.byKey('RecordReminders', l.key); store.save('RecordReminders', { RemindAt: r.RemindAt + daysBetween(toDay(r.RemindAt), date) * 864e5, SnoozedUntil: null }, { id: r.ID }); moved++; } else snooze(store, l, days);
    }
  }));
  return { n: list.length, moved };
}
/** The name to show: the record's own, or a better sentence when the table has one. */
export const titleFor = (store, l) => (l.hush ? 'Reminder' : l.title ?? (l.table === 'RecordReminders' ? l.row.Label : l.table === 'CalendarEvents' && l.row.CoverTitle ? l.row.CoverTitle : store.titleByKey(l.table, l.key) ?? ''));

/** Dates that stand for the same thing move together, inside the same step. Your own copy (a task, an event) follows the record; moving a task never moves a court's or a company's date. */
export function watchDates(store) {
  let busy = false;
  const move = (table, row, field, from, to) => {
    if (!row || row.TrashedAt || (table === 'Tasks' && row.CompletedAt) || dayOf(table, row, field) !== from) return; const c = store.t(table).byName.get(field); const by = daysBetween(from, to); const set = { [field]: c.type === 'DATE' ? to : shift(table, row, field, by) }; if (table === 'CalendarEvents' && field === 'StartAt' && row.EndAt) set.EndAt = shift(table, row, 'EndAt', by); store.save(table, set, { id: row.ID });
  };
  const shift = (table, row, field, by) => (isDayOnly(table, field, row) ? row[field] + by * 864e5 : addTo(row[field], by, 'day'));
  store.after.push((n, row, old) => {
    if (busy || !old || store.recording === false || row.TrashedAt) return; const r = dateRules(store); const changed = (f) => { const a = dayOf(n, old, f); const b = dayOf(n, row, f); return a && b && a !== b && a.length === 10 && b.length === 10 ? [a, b] : null; }; const todo = [];
    for (const j of r.from.get(n) ?? []) { const c = changed(j.field); if (c && row[j.link]) todo.push([j.other, () => [store.get(j.other, row[j.link])], j.otherField, c]); }
    for (const j of r.to.get(n) ?? []) { const c = n === 'Tasks' ? null : changed(j.otherField); if (c) todo.push([j.table, () => store.where(j.table, (x) => x[j.link] === row.ID), j.field, c]); }
    if (n === 'CalendarEvents' && row.DateField && row.EntityKey) { const c = changed('StartAt'); const x = c && store.tables.get(row.EntityType)?.byName.has(row.DateField) && store.byKey(row.EntityType, row.EntityKey); if (x) todo.push([row.EntityType, () => [x], row.DateField, c]); }
    const mine = store.t(n).meta.dates.map((d) => [d.col, changed(d.col)]).filter(([, c]) => c); if (mine.length) for (const [table, f] of [['Tasks', 'DueDate'], ['CalendarEvents', 'StartAt']]) for (const [col, c] of mine) if (table !== n) todo.push([table, () => store.where(table, (x) => x.EntityKey === row.Key && x.EntityType === n && x.DateField === col), f, c]);
    // The rest of the day's plan: a reminder set for a date moves with it.
    for (const [col, [a, b]] of mine) todo.push(['RecordReminders', () => store.where('RecordReminders', (x) => x.EntityKey === row.Key && x.EntityType === n && x.DateField === col && !x.DoneAt && x.RemindAt).filter((x) => { store.pending ??= []; store.pending.push([x, daysBetween(a, b)]); return false; }), 'RemindAt', [a, b]]);
    if (!todo.length) return; busy = true;
    try { store.more(() => { for (const [table, rows, f, [a, b]] of todo) for (const x of rows()) move(table, x, f, a, b); for (const [x, by] of store.pending ?? []) store.save('RecordReminders', { RemindAt: addTo(x.RemindAt, by, 'day'), SnoozedUntil: null }, { id: x.ID }); }); } finally { store.pending = null; busy = false; }
  });
}
