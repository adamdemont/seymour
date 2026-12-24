// The shell's core: days that never shift, dates that are one thing, reminders that make sense, and undo that takes it all back.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { Store } from '../app/core/store.js'; import { today, addTo, dayOf, fromDay, asDay, noonUTC } from '../app/core/dates.js';
import { lines, current, forHome, finisher, snooze, sayWhen, titleFor, watchDates, alerts } from '../app/core/reminders.js';
import { repeatDays, eventsBetween } from '../app/core/repeat.js'; import { openDay, closedOn, weekday } from '../app/core/closed.js'; import { fits } from '../app/core/query.js';
const tables = JSON.parse(readFileSync(new URL('../out/tables.json', import.meta.url)));
const day = (n, u = 'day') => addTo(today(), n, u);
/** An empty library that fills whatever else a table insists on. */
function world() {
  const s = new Store(structuredClone(tables)); watchDates(s);
  const add = (t, o) => { for (;;) { try { return s.save(t, o); } catch (x) { if (!/^This one is needed|^Fill at least one/.test(x.message)) throw x; const c = s.t(t).byName.get(x.field); o = { ...o, [x.field]: c.references ? add(c.references, {}).ID : c.options ? c.options[0] : c.type === 'DATE' ? today() : c.type === 'DATETIME' ? fromDay(today()) : /^(INT|REAL|DEC)/.test(c.type) ? 1 : 'Something' }; } } };
  const me = add('People', { FirstName: 'Ellen', IsMe: true }); const line = (t, r, f) => lines(s).find((l) => l.table === t && l.key === r.Key && l.field === f);
  return { s, add, me, line };
}
test('a task for a day is that day in every time zone', () => {
  const { s, add } = world(); const t = add('Tasks', { Name: 'Trash out', DueDate: '2027-03-01' }); assert.equal(t.DueDate, noonUTC('2027-03-01')); const was = process.env.TZ;
  try { for (const z of ['Pacific/Honolulu', 'America/New_York', 'Asia/Tokyo', 'Pacific/Auckland']) { process.env.TZ = z; new Date().getTimezoneOffset(); assert.equal(dayOf('Tasks', t, 'DueDate'), '2027-03-01', z); assert.equal(asDay(t.DueDate), '2027-03-01', z); } } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
  const u = s.save('Tasks', { HasDueTime: 1 }, { id: t.ID }); assert.equal(asDay(u.DueDate), '2027-03-01');
});
test('an all-day event keeps its last day', () => { const { s, add } = world(); const e = add('CalendarEvents', { Title: 'Winter break', IsAllDay: true, StartAt: day(1), EndAt: day(3) }); assert.deepEqual([dayOf('CalendarEvents', e, 'StartAt'), dayOf('CalendarEvents', e, 'EndAt')], [day(1), day(3)]); assert.equal(eventsBetween(s, day(3), day(3)).length, 1); assert.equal(eventsBetween(s, day(4), day(4)).length, 0); });
test('repeats fall on the right days', () => {
  assert.deepEqual(repeatDays('FREQ=WEEKLY;COUNT=3', '2026-12-01', '2026-12-01', '2027-02-01'), ['2026-12-01', '2026-12-08', '2026-12-15']);
  assert.deepEqual(repeatDays('FREQ=MONTHLY', '2026-01-31', '2026-02-01', '2026-04-30'), ['2026-02-28', '2026-03-31', '2026-04-30']);
  assert.deepEqual(repeatDays('FREQ=MONTHLY;BYDAY=-1FR', '2026-01-01', '2026-12-01', '2027-01-31'), ['2026-12-25', '2027-01-29']);
});
test('a date on a closed day moves the way it says', () => { const { s, add } = world(); let sat = day(1); while (weekday(sat) !== 6) sat = addTo(sat, 1, 'day'); assert.equal(openDay(s, sat, 'Day before', 'Banks').day, addTo(sat, -1, 'day')); assert.equal(closedOn(s, sat, 'Mail'), null); add('ClosedDays', { Name: 'Leap Day', WhoCloses: 'Mail', HolidayDate: sat, ClosedDate: sat, PlaceKey: 'country:US' }); assert.equal(closedOn(s, sat, 'Mail'), 'Leap Day'); assert.equal(openDay(s, sat, 'Keep the date', 'Banks').day, sat); });
test('a task about a date shows once, and both settle together', () => {
  const { s, add, line } = world(); const d = add('MatterDeadlines', { DueDate: day(3) }); const t = add('Tasks', { Name: 'File it', DueDate: day(3), EntityType: 'MatterDeadlines', EntityKey: d.Key, DateField: 'DueDate' });
  assert.equal(line('Tasks', t, 'DueDate'), undefined); const l = line('MatterDeadlines', d, 'DueDate'); assert.equal(l.also[0].table, 'Tasks'); finisher(s, l).run(); assert.equal(s.get('Tasks', t.ID).Status, 'Completed'); assert.equal(line('MatterDeadlines', d, 'DueDate'), undefined);
  s.undo(); assert.equal(s.get('Tasks', t.ID).Status, 'Not started'); assert.ok(line('MatterDeadlines', d, 'DueDate'));
});
test('moving a date moves its task, one undo puts both back, and a task never moves the deadline', () => {
  const { s, add } = world(); const d = add('MatterDeadlines', { DueDate: day(3) }); const t = add('Tasks', { Name: 'File it', DueDate: day(3), EntityType: 'MatterDeadlines', EntityKey: d.Key, DateField: 'DueDate' }); const due = () => dayOf('Tasks', s.get('Tasks', t.ID), 'DueDate');
  s.save('MatterDeadlines', { DueDate: day(9) }, { id: d.ID }); assert.equal(due(), day(9)); s.undo(); assert.equal(due(), day(3)); assert.equal(s.get('MatterDeadlines', d.ID).DueDate, day(3)); s.save('Tasks', { DueDate: day(5) }, { id: t.ID }); assert.equal(s.get('MatterDeadlines', d.ID).DueDate, day(3));
});
test('late, asked and gone are three different things', () => {
  const { s, add, line } = world(); const t = add('Tasks', { Name: 'Call', DueDate: day(-3) }); assert.equal(line('Tasks', t, 'DueDate').status, 'late'); assert.match(sayWhen(line('Tasks', t, 'DueDate')), /^Due 3 days ago$/);
  const m = add('MailItems', { ExpectedDate: day(-2), Description: 'Box' }); const l = line('MailItems', m, 'ExpectedDate'); assert.equal(l.status, 'ask'); assert.match(sayWhen(l), /^Did it come\?/); finisher(s, l).run(); assert.equal(line('MailItems', m, 'ExpectedDate'), undefined);
  const w = add('Warranties', { EndDate: day(-4) }); assert.equal(line('Warranties', w, 'EndDate'), undefined);
});
test('a repeating check comes back later', () => { const { s, add, line } = world(); add('DateRules', { Name: 'Practice', EntityType: 'EmergencyPlans', DateField: 'NextPracticeDate', RepeatEvery: 6, RepeatUnit: 'Months', RepeatFrom: 'Completion', LastDoneField: 'LastPracticedDate' }); const p = add('EmergencyPlans', { NextPracticeDate: day(-1) }); finisher(s, line('EmergencyPlans', p, 'NextPracticeDate')).run(); const r = s.get('EmergencyPlans', p.ID); assert.equal(r.NextPracticeDate, day(6, 'month')); assert.equal(asDay(r.LastPracticedDate), today()); });
test('a weekly task moves on instead of finishing', () => { const { s, add, line } = world(); const t = add('Tasks', { Name: 'Bins', DueDate: day(-1), Frequency: 'Weekly' }); finisher(s, line('Tasks', t, 'DueDate')).run(); const r = s.get('Tasks', t.ID); assert.equal(dayOf('Tasks', r, 'DueDate'), day(6)); assert.equal(r.Status, 'Not started'); });
test('later and stop are kept', () => { const { s, add, line } = world(); const t = add('Tasks', { Name: 'Call', DueDate: today() }); assert.equal(current(s).length, 1); snooze(s, line('Tasks', t, 'DueDate'), 1); assert.equal(current(s).length, 0); s.undo(); assert.equal(current(s).length, 1); s.save('RecordMarks', { EntityType: 'Tasks', EntityKey: t.Key, NoReminders: 1 }); assert.equal(current(s).length, 0); });
test('Home holds eight at most and skips what someone else has', () => {
  const { s, add } = world(); const kid = add('People', { FirstName: 'Newt' }); for (let i = 0; i < 30; i++) add(['Tasks', 'MedicalBills', 'Returns', 'Orders', 'TaxNotices'][i % 5], i % 5 === 0 ? { Name: `Job ${i}`, DueDate: today() } : i % 5 === 1 ? { DueDate: day(1) } : i % 5 === 2 ? { SendByDate: day(1) } : i % 5 === 3 ? { ReturnByDate: day(1) } : { ReplyByDate: day(1) });
  const hers = add('Tasks', { Name: 'Hers', DueDate: today(), Priority: 'High', AssignedToPersonID: kid.ID }); const h = forHome(s); assert.ok(h.top.length + h.alerts.length <= 8 && h.top.length >= 5); assert.ok(![...h.top, ...h.rest].some((l) => l.key === hers.Key)); for (const l of h.top) assert.ok(titleFor(s, l) && !/undefined|null/.test(sayWhen(l)));
});
test('a dangerous recall comes first', () => { const { s, add } = world(); const r = add('Recalls', { Summary: 'Stew', UrgencyLevel: 'Stop using it now', WhatToStopText: 'Do not eat it.' }); add('RecallMatches', { RecallID: r.ID, EntityType: 'People', EntityKey: s.me().Key, Status: 'New' }); assert.equal(alerts(s)[0].text, 'Do not eat it.'); assert.equal(forHome(s).alerts.length, 1); });
test('a surprise stays a surprise', () => { const { s, add, me } = world(); const g = add('GiftClaims', { PlannedPurchaseID: add('PlannedPurchases', { Name: 'Books' }).ID, HiddenFromPersonID: me.ID, RevealDate: day(5) }); assert.equal(s.secret('GiftClaims', g), true); assert.ok(!s.related('People', me).some((x) => x.table === 'GiftClaims')); s.save('GiftClaims', { RevealDate: day(-1) }, { id: g.ID }); assert.equal(s.secret('GiftClaims', s.get('GiftClaims', g.ID)), false); });
test('saved filters read links, lists and amounts', () => { const { s, add } = world(); const b = add('Belongings', { Name: 'Drill', PurchasePrice: 150 }); assert.ok(fits(s, 'Belongings', b, '{"PurchasePrice":{"over":100}}')); assert.ok(!fits(s, 'Belongings', b, { PurchasePrice: { over: 200 } })); assert.ok(fits(s, 'Belongings', b, { Name: ['Saw', 'Drill'], PurchaseDate: null })); });
test('a company page gathers what runs through its places and accounts', () => { const { s, add } = world(); const o = add('Organizations', { Name: 'ACME' }); const e = add('Establishments', { Name: 'ACME Main Street', OrganizationID: o.ID }); const v = add('Reservations', { EstablishmentID: e.ID }); const x = s.related('Organizations', o).find((r) => r.table === 'Reservations' && r.row.Key === v.Key); assert.ok(x); assert.equal(x.via, 'ACME Main Street'); });
test('a row that reads through a changed linked row is counted again', () => { const { s, add } = world(); const l = add('Leases', { MyRole: 'Tenant', Status: 'Active', StartDate: day(-10), EndDate: day(30) }); const k = `Leases|${l.Key}`; assert.ok(s.dates.get(k).some((d) => d.DateField === 'EndDate')); const p = add('Plantings', {}); const c = add('PlantCareSchedules', { PlantingID: p.ID, NextDueDate: day(1), CareType: 'Water' }); const open = () => s.dates.get(`PlantCareSchedules|${c.Key}`)?.[0].IsDone; assert.equal(open(), 0); s.save('Plantings', { Status: 'Died' }, { id: p.ID }); assert.equal(open(), 1); s.undo(); assert.equal(open(), 0); });
