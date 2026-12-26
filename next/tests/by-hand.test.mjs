// Moving things by hand: events between days, lines of a list, tasks onto hours, and the clock for one task.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { Store } from '../app/core/store.js'; import { clock } from '../app/core/dates.js'; import { saveFrom } from '../app/core/query.js'; import { moveRows, reorder, blockRows, canMove, setClock, clearClock, minutesOn, beganAt } from '../app/modules/drag.js'; import { asDay, at, minutesOf, occurrences } from '../app/modules/events.js';
import K05 from '../app/modules/K05.js'; import K03 from '../app/modules/K03.js'; import K02 from '../app/modules/K02.js';
const tables = JSON.parse(readFileSync(new URL('../data/tables.json', import.meta.url))); const D = '2027-03-08'; const real = clock.now;
const lib = () => { const s = new Store(tables); const cal = s.save('Calendars', { Name: 'Mine', CalendarKind: 'Mine' }); return { s, cal }; };
const does = (s, rows) => saveFrom(s, { name: 'Test' }, rows);
test('an event moves to another day and keeps its time and length', () => {
  const { s, cal } = lib(); const e = s.save('CalendarEvents', { CalendarID: cal.ID, Title: 'Dentist', StartAt: at(D, 570), EndAt: at(D, 630) }); does(s, moveRows(s, e.ID, D, '2027-03-15')); const x = s.get('CalendarEvents', e.ID);
  assert.equal(asDay(x.StartAt), '2027-03-15'); assert.equal(minutesOf(x.StartAt), 570); assert.equal(x.EndAt - x.StartAt, 36e5); assert.equal(moveRows(s, e.ID, D, D), null); assert.equal(moveRows(s, e.ID, D, 'x'), null);
});
test('one date of a repeating event moves and the others stay, twice over', () => {
  const { s, cal } = lib(); const e = s.save('CalendarEvents', { CalendarID: cal.ID, Title: 'Swim', StartAt: at(D, 960), EndAt: at(D, 1020), RecurrenceRule: 'FREQ=WEEKLY' }); does(s, moveRows(s, e.ID, '2027-03-15', '2027-03-16')); const days = () => occurrences(s, D, '2027-03-31').filter((o) => o.e.ID === e.ID).map((o) => o.day);
  assert.deepEqual(days(), [D, '2027-03-16', '2027-03-22', '2027-03-29']); does(s, moveRows(s, e.ID, '2027-03-16', '2027-03-18')); assert.deepEqual(days(), [D, '2027-03-18', '2027-03-22', '2027-03-29']); assert.equal(s.all('CalendarEventChanges').length, 1);
});
test('events of a calendar you follow stay put', () => { const { s, cal } = lib(); const f = s.save('Calendars', { Name: 'Team', CalendarKind: 'Subscribed' }); assert.equal(canMove(s, { CalendarID: f.ID }), false); assert.equal(canMove(s, s.save('CalendarEvents', { CalendarID: cal.ID, Title: 'A', StartAt: at(D, 60) })), true); });
test('lines move', () => { assert.deepEqual(reorder(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a']); assert.deepEqual(reorder(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']); assert.deepEqual(reorder(['a'], 0, 9), ['a']); });
test('a task gets an hour, and dropping it again moves the same block', () => { const { s, cal } = lib(); const k = s.save('Tasks', { Name: 'Call', EstimateMinutes: 45 }); does(s, blockRows(s, k, D, 600, cal.ID)); does(s, blockRows(s, s.get('Tasks', k.ID), D, 840, cal.ID)); const b = s.where('CalendarEvents', (e) => e.IsTimeBlock); assert.equal(b.length, 1); assert.equal(minutesOf(b[0].StartAt), 840); assert.equal(b[0].EndAt - b[0].StartAt, 45 * 6e4); assert.equal(s.get('Tasks', k.ID).DoOnDate, D); });
test('the clock counts, holds and starts over', () => { let t = 1e12; clock.now = () => t; try { setClock(5, true); t += 7 * 6e4; assert.equal(minutesOn(5), 7); setClock(5, false); t += 9e5; assert.equal(minutesOn(5), 7); setClock(5, true); t += 6e4; assert.equal(minutesOn(5), 8); assert.equal(beganAt(5), 1e12); setClock(6, true); assert.equal(minutesOn(5), 0); clearClock(); assert.equal(beganAt(6), null); } finally { clock.now = real; clearClock(); } });
test('the tools that use them run', () => {
  const { s, cal } = lib(); const today = asDay(clock.now()); const l = s.save('Lists', { Name: 'Trip' }); s.save('ListItems', { ListID: l.ID, Text: 'Socks' }); s.save('ListItems', { ListID: l.ID, Text: 'Hat' }); const k = s.save('Tasks', { Name: 'Call', EstimateMinutes: 45 }); const c = { store: s, today, now: clock.now() };
  assert.equal(K05.tools.find((t) => t.key === 'order').run({ list: l.ID }, c).headline, '2 lines in Trip'); const d = K03.tools.find((t) => t.key === 'do'); setClock(k.ID, true); const r = d.run({ task: k.ID, how: 'Finished it' }, c); clearClock(); assert.ok(r.picture); assert.equal(r.save.rows[0].set.FocusMinutes, 45);
  const b = K02.tools.find((t) => t.key === 'blocks').run({ day: D, from: '9am to 5pm', mine: true }, c); assert.ok(b.picture); assert.match(b.headline, /1 task/); assert.ok(cal);
});
