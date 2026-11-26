// Quick add in plain words (5.2.2) and repeats read back and stepped forward (5.3.1).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuick } from './quick-add.js';
import { repeatSentence, nextDates, nextRepeat, withFromCompletion } from './task-repeat.js';

// Sunday, November 15, 2026, 10:00 in this device's zone.
const NOW = new Date(2026, 10, 15, 10, 0).getTime();
const at = (/** @type {number} */ mo, /** @type {number} */ d, h = 0, mi = 0, y = 2026) => new Date(y, mo - 1, d, h, mi).getTime();

test('the New direction tab\'s example: every part a chip, the rest the title', () => {
  const q = parseQuick('Order sharpening stones Friday 5pm !high #shop ~20m @Workshop every month', NOW);
  assert.equal(q.title, 'Order sharpening stones');
  assert.equal(q.dueAt, at(11, 20, 17));
  assert.equal(q.dueHasTime, true);
  assert.equal(q.priority, 3);
  assert.deepEqual(q.tags, ['shop']);
  assert.equal(q.estimate, 20);
  assert.equal(q.project, 'Workshop');
  assert.equal(q.repeat, 'FREQ=MONTHLY');
  assert.deepEqual(q.found.map((f) => [f.kind, f.text]), [['due', 'Friday 5pm'], ['repeat', 'every month'], ['priority', '!high'], ['tag', '#shop'], ['estimate', '~20m'], ['project', '@Workshop']]);
});

test('the ways a day and a time are written', () => {
  const due = (/** @type {string} */ s) => { const q = parseQuick(s, NOW); return [q.title, q.dueAt, q.dueHasTime]; };
  assert.deepEqual(due('Call mom tomorrow'), ['Call mom', at(11, 16), false]);
  assert.deepEqual(due('Pay rent today at 9:30 pm'), ['Pay rent', at(11, 15, 21, 30), true]);
  assert.deepEqual(due('Take out recycling tonight'), ['Take out recycling', at(11, 15, 20), true]);
  assert.deepEqual(due('Standup 9am'), ['Standup', at(11, 16, 9), true], 'a time already past today is tomorrow\'s');
  assert.deepEqual(due('Lunch 13:15'), ['Lunch', at(11, 15, 13, 15), true]);
  assert.deepEqual(due('Plan the week next week'), ['Plan the week', at(11, 16), false]);
  assert.deepEqual(due('Book flights next sunday'), ['Book flights', at(11, 22), false], '"next" on the same weekday is a week on');
  assert.deepEqual(due('Renew passport in 3 weeks'), ['Renew passport', at(12, 6), false]);
  assert.deepEqual(due('Send card Dec 3rd'), ['Send card', at(12, 3), false]);
  assert.deepEqual(due('File taxes April 15'), ['File taxes', at(4, 15, 0, 0, 2027), false], 'a month and day already past is next year\'s');
  assert.deepEqual(due('Dentist 11/20 at noon'), ['Dentist', at(11, 20, 12), true]);
  assert.deepEqual(due('Read Dune someday'), ['Read Dune', null, false]);
  assert.equal(parseQuick('Read Dune someday', NOW).someday, true);
  assert.deepEqual(due('Fix the gate'), ['Fix the gate', null, false]);
});

test('priority, estimates and repeats in their other spellings', () => {
  assert.equal(parseQuick('Thing !!', NOW).priority, 2);
  assert.equal(parseQuick('Thing !4', NOW).priority, 4);
  assert.equal(parseQuick('Thing ~1h30m', NOW).estimate, 90);
  assert.equal(parseQuick('Thing ~2h', NOW).estimate, 120);
  const weekly = parseQuick('Water the plants every friday', NOW);
  assert.deepEqual([weekly.title, weekly.repeat, weekly.dueAt], ['Water the plants', 'FREQ=WEEKLY;BYDAY=FR', at(11, 20)]);
  assert.equal(parseQuick('Stretch every weekday', NOW).repeat, 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR');
  assert.equal(parseQuick('Back up every other week', NOW).repeat, 'FREQ=WEEKLY;INTERVAL=2');
  assert.equal(parseQuick('Journal daily', NOW).repeat, 'FREQ=DAILY');
  assert.equal(parseQuick('Journal daily', NOW).dueAt, at(11, 15), 'a repeat with no date starts today');
  assert.deepEqual(parseQuick('Email #work #urgent-ish', NOW).tags, ['work', 'urgent-ish']);
});

test('a repeat read back as a sentence, its next five dates, and the next one when done', () => {
  assert.equal(repeatSentence('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'), 'Every weekday');
  assert.equal(repeatSentence('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR'), 'Every 2 weeks on Monday and Friday');
  assert.equal(repeatSentence('FREQ=MONTHLY;BYDAY=-1FR'), 'Every month on the last Friday');
  assert.equal(repeatSentence('FREQ=MONTHLY;BYMONTHDAY=1'), 'Every month on the 1st');
  assert.equal(repeatSentence('FREQ=YEARLY;COUNT=5'), 'Every year, 5 times');
  assert.equal(repeatSentence('FREQ=DAILY;INTERVAL=3;X-FROM=COMPLETION'), 'Every 3 days, counted from when it’s done');
  const due = at(11, 20, 17);
  assert.deepEqual(nextDates('FREQ=MONTHLY', due, due), [at(12, 20, 17), at(1, 20, 17, 0, 2027), at(2, 20, 17, 0, 2027), at(3, 20, 17, 0, 2027), at(4, 20, 17, 0, 2027)]);
  assert.deepEqual(nextDates('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', due, due, 3), [at(11, 23, 17), at(11, 24, 17), at(11, 25, 17)]);
  // From its due date: done early keeps the schedule; done late doesn't come due in the past.
  assert.equal(nextRepeat('FREQ=WEEKLY', due, at(11, 18))?.dueAt, at(11, 27, 17));
  assert.equal(nextRepeat('FREQ=DAILY', at(11, 10, 9), at(11, 15, 10))?.dueAt, at(11, 16, 9));
  // From completion: counted from the day it was done.
  const fromDone = withFromCompletion('FREQ=DAILY;INTERVAL=3', true);
  assert.equal(fromDone, 'FREQ=DAILY;INTERVAL=3;X-FROM=COMPLETION');
  assert.equal(nextRepeat(fromDone, due, at(11, 25, 8))?.dueAt, at(11, 28, 17));
  // A count runs down, then the repeat ends.
  assert.deepEqual(nextRepeat('FREQ=WEEKLY;COUNT=2', due, due), { dueAt: at(11, 27, 17), rule: 'FREQ=WEEKLY;COUNT=1' });
  assert.equal(nextRepeat('FREQ=WEEKLY;COUNT=1', due, due), null);
  assert.equal(nextRepeat('FREQ=WEEKLY;UNTIL=20261125', due, due), null);
});

test('an amount in quick add (5.3.4): a symbol before it; the dollar is yours; the rest still read', () => {
  const q = parseQuick('Netflix $15.49 every month', NOW);
  assert.deepEqual([q.title, q.amount, q.repeat], ['Netflix', { minor: 1549, currency: 'USD' }, 'FREQ=MONTHLY']);
  assert.deepEqual(q.found.map((f) => [f.kind, f.text]), [['repeat', 'every month'], ['amount', '$15.49']]);
  assert.deepEqual(parseQuick('Gym $40 tomorrow', NOW, { currency: 'CAD' }).amount, { minor: 4000, currency: 'CAD' });
  assert.deepEqual(parseQuick('Insurance £1,200.50 yearly', NOW).amount, { minor: 120050, currency: 'GBP' });
  assert.deepEqual(parseQuick('Train ¥1200 Friday', NOW).amount, { minor: 1200, currency: 'JPY' });
  assert.equal(parseQuick('Buy 3 apples', NOW).amount, null);
  assert.equal(parseQuick('Pay rent today at 9:30 pm', NOW).amount, null);
});
