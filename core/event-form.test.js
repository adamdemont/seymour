import test from 'node:test';
import assert from 'node:assert/strict';
import { eventFromForm, formFromEvent } from './event-form.js';

process.env.TZ = 'America/New_York';

const base = { title: 'Dentist', date: '2026-12-03', allDay: false, start: '09:30', end: '10:15', place: '', notes: '', repeat: '' };

test('an event typed in: a time here, or all day as midnight UTC of its day; repeats as a calendar keeps them', () => {
  const timed = /** @type {any} */ (eventFromForm(base, 'America/New_York'));
  assert.equal(timed.startsAt, new Date(2026, 11, 3, 9, 30).getTime());
  assert.equal(timed.endsAt, new Date(2026, 11, 3, 10, 15).getTime());
  assert.deepEqual([timed.allDay, timed.zone, timed.place, timed.summary, timed.recurrence], [false, 'America/New_York', null, null, null]);
  const birthday = /** @type {any} */ (eventFromForm({ ...base, title: '  Mom’s   birthday ', allDay: true, repeat: 'YEARLY', place: ' Home ', notes: 'Call her' }, 'America/New_York'));
  assert.deepEqual(birthday, { title: 'Mom’s birthday', startsAt: Date.UTC(2026, 11, 3), endsAt: null, allDay: true, zone: null, place: 'Home', summary: 'Call her', recurrence: 'RRULE:FREQ=YEARLY' });
  const noTime = /** @type {any} */ (eventFromForm({ ...base, start: '', end: '' }, 'America/New_York'));
  assert.equal(noTime.allDay, true, 'no time: all day');
  const noEnd = /** @type {any} */ (eventFromForm({ ...base, end: '' }, 'America/New_York'));
  assert.equal(noEnd.endsAt, null);
});

test('what the form needs: a title, a day, times that make sense', () => {
  assert.deepEqual(eventFromForm({ ...base, title: '  ' }, null), { error: 'title' });
  assert.deepEqual(eventFromForm({ ...base, date: '' }, null), { error: 'date' });
  assert.deepEqual(eventFromForm({ ...base, start: '9am' }, null), { error: 'time' });
  assert.deepEqual(eventFromForm({ ...base, end: '09:00' }, null), { error: 'endBeforeStart' });
  assert.deepEqual(eventFromForm({ ...base, repeat: 'HOURLY' }, null).hasOwnProperty('error'), false);
  assert.equal(/** @type {any} */ (eventFromForm({ ...base, repeat: 'HOURLY' }, null)).recurrence, null, 'only the repeats the form offers');
});

test('an event back as the form, for Edit: the same fields it was typed with', () => {
  for (const f of [base, { ...base, allDay: true, start: '', end: '', repeat: 'YEARLY', place: 'Home', notes: 'Call her' }, { ...base, end: '', repeat: 'WEEKLY' }]) {
    const e = /** @type {any} */ (eventFromForm(f, 'America/New_York'));
    assert.deepEqual(formFromEvent({ title: e.title, firstStartsAt: e.startsAt, firstEndsAt: e.endsAt, allDay: e.allDay, place: e.place, summary: e.summary, recurrence: e.recurrence }), f);
  }
});

test('a yearly event given an old year (a birthday with the year they were born) starts this year; February 29 on the latest leap year', async () => {
  const { yearlyFrom } = await import('./yearly.js');
  const now = new Date(2026, 10, 26).getTime();
  assert.equal(yearlyFrom(1990, 11, 25, now), 2026);
  assert.equal(yearlyFrom(2025, 12, 31, now), 2025, 'last year stays');
  assert.equal(yearlyFrom(2030, 1, 1, now), 2030, 'a later year stays');
  assert.equal(yearlyFrom(1992, 2, 29, now), 2024);
  const e = /** @type {any} */ (eventFromForm({ ...base, title: 'Sam’s birthday', date: '1990-11-25', allDay: true, start: '', end: '', repeat: 'YEARLY' }, null, now));
  assert.equal(e.startsAt, Date.UTC(2026, 10, 25));
  const once = /** @type {any} */ (eventFromForm({ ...base, date: '1990-11-25', allDay: true, start: '', end: '' }, null, now));
  assert.equal(once.startsAt, Date.UTC(1990, 10, 25), 'one that doesn\'t repeat keeps its year');
});
