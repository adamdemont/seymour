import { test } from 'node:test';
import assert from 'node:assert/strict';
import { benefitAt, dayTotals, fullAgeMonths, parseMatch, rotated } from './tool-math.js';

test('employer matches as people write them', () => {
  assert.deepEqual(parseMatch('50% up to 6%'), { rate: 0.5, upTo: 6 });
  assert.deepEqual(parseMatch('100% of the first 4%'), { rate: 1, upTo: 4 });
  assert.deepEqual(parseMatch('up to 3%'), { rate: 1, upTo: 3 });
  assert.equal(parseMatch('a match'), null);
});

test('Social Security: full retirement age and the benefit at each claiming age (SSA rules)', () => {
  assert.equal(fullAgeMonths(1950), 66 * 12);
  assert.equal(fullAgeMonths(1957), 66 * 12 + 6);
  assert.equal(fullAgeMonths(1960), 67 * 12);
  const full = fullAgeMonths(1960);
  assert.equal(Math.round(benefitAt(1000, 62 * 12, full)), 700); // 30% less
  assert.equal(Math.round(benefitAt(1000, 64 * 12, full)), 800); // 36 months early: 20% less
  assert.equal(Math.round(benefitAt(1000, 67 * 12, full)), 1000);
  assert.equal(Math.round(benefitAt(1000, 70 * 12, full)), 1240); // 8% a year more
  assert.equal(Math.round(benefitAt(1000, 72 * 12, full)), 1240); // nothing more after 70
});

test('a newborn day: feeds, ounces, diapers and sleep, a nap still going counting to now', () => {
  const now = 100 * 3_600_000;
  const h = (/** @type {number} */ x) => now - x * 3_600_000;
  const log = /** @type {import('./tool-math.js').Entry[]} */ ([
    { at: h(30), kind: 'feed' }, { at: h(5), kind: 'feed' }, { at: h(4), kind: 'bottle', oz: 3 }, { at: h(3.5), kind: 'wet' },
    { at: h(3), kind: 'sleep' }, { at: h(1), kind: 'wake' }, { at: h(0.5), kind: 'dirty' }, { at: h(0.25), kind: 'sleep' },
  ]);
  assert.deepEqual(dayTotals(log, now), { feeds: 2, oz: 3, wet: 1, dirty: 1, hours: 2.3, sleeping: true });
});

test('chores rotate to the next person, everyone taking a turn', () => {
  assert.deepEqual(rotated([{ key: 'a', AssignedPersonID: 'p1' }, { key: 'b', AssignedPersonID: 'p2' }, { key: 'c', AssignedPersonID: null }], ['p1', 'p2', 'p3']), [{ key: 'a', to: 'p2' }, { key: 'b', to: 'p3' }]);
  assert.deepEqual(rotated([{ key: 'a', AssignedPersonID: 'p1' }], ['p1']), []);
});

test('a handmade price: materials, time and a share for tools, then the 2x and 4x rule', async () => {
  const { makerPrice } = await import('./tool-math.js');
  assert.deepEqual(makerPrice([12, 3.5], 4, 15, 10), { materials: 15.5, labor: 60, overhead: 7.55, cost: 83.05, wholesale: 166.1, retail: 332.2 });
});

test('practice this week by skill, and the days in a row', async () => {
  const { practiceWeek } = await import('./tool-math.js');
  // Saturday, December 19, 2026: the week began Monday the 14th.
  const rows = [
    { PracticeDate: '2026-12-19', Skill: 'Guitar', Minutes: 20 }, { PracticeDate: '2026-12-18', Skill: 'Guitar', Minutes: 30 },
    { PracticeDate: '2026-12-17', Skill: 'Drawing', Minutes: 15 }, { PracticeDate: '2026-12-13', Skill: 'Guitar', Minutes: 60 },
  ];
  assert.deepEqual(practiceWeek(rows, '2026-12-19'), { bySkill: [['Guitar', 50], ['Drawing', 15]], streak: 3 });
  assert.equal(practiceWeek(rows, '2026-12-21').streak, 0);
});
