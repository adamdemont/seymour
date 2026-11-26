import test from 'node:test';
import assert from 'node:assert/strict';
import { eventFromWords } from './event-words.js';

process.env.TZ = 'America/New_York';
// Thursday, November 26, 2026, 5:30 AM.
const NOW = new Date(2026, 10, 26, 5, 30).getTime();
const read = (/** @type {string} */ s) => eventFromWords(s, NOW);

test('an event in plain words: what, the day, its time or all day, where, a repeat', () => {
  assert.deepEqual(read('Dinner with Sam Friday 7pm at Luigi’s'), { title: 'Dinner with Sam', date: '2026-11-27', allDay: false, start: '19:00', end: '', place: 'Luigi’s', repeat: '' });
  assert.deepEqual(read('Mom’s birthday dec 3 every year'), { title: 'Mom’s birthday', date: '2026-12-03', allDay: true, start: '', end: '', place: '', repeat: 'YEARLY' });
  assert.deepEqual(read('Lunch at noon tomorrow at Café Rio'), { title: 'Lunch', date: '2026-11-27', allDay: false, start: '12:00', end: '', place: 'Café Rio', repeat: '' });
  assert.equal(read('Party saturday at 8pm @ the Elks Lodge')?.place, 'the Elks Lodge');
  assert.equal(read('Book club every week thursday 7pm')?.repeat, 'WEEKLY');
});

test('a time range: its end, and morning or afternoon for a start said without one', () => {
  const range = (/** @type {string} */ s) => { const e = read(s); return [e?.start, e?.end]; };
  assert.deepEqual(range('Dinner at Luigi’s Friday 7-9pm'), ['19:00', '21:00']);
  assert.deepEqual(range('Meeting 10-11am monday'), ['10:00', '11:00']);
  assert.deepEqual(range('Brunch sunday 11-1pm'), ['11:00', '13:00']);
  assert.deepEqual(range('Class saturday 10-12pm'), ['10:00', '12:00']);
  assert.deepEqual(range('Book club thursday 7pm to 8:30pm'), ['19:00', '20:30']);
  assert.deepEqual(range('Show friday from 8 to 10pm'), ['20:00', '22:00']);
});

test('nothing to go on: no words is null; no day leaves the day for you', () => {
  assert.equal(read('   '), null);
  assert.deepEqual(read('Coffee with Ana'), { title: 'Coffee with Ana', date: null, allDay: true, start: '', end: '', place: '', repeat: '' });
});
