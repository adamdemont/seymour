import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plansFrom, movedDue, localDay, OUTDOOR } from './weather-plans.js';

const day = (/** @type {string} */ d, hi = 20, lo = 10, rain = 0, symbol = 'partlycloudy') => ({ day: d, hi, lo, rain, symbol });

test('outdoor words: whole words only', () => {
  for (const s of ['Mow the lawn', 'Paint the fence', 'Wash the car', 'Clean gutters', 'Hike Sky Ridge', 'Pressure-wash the driveway']) assert.ok(OUTDOOR.test(s), s);
  for (const s of ['Call the dentist', 'Pay rent', 'Read Dune', 'Plan trip', 'Mowgli night']) assert.ok(!OUTDOOR.test(s), s);
});

test('a wet outdoor task gets the next dry day; an indoor one and a dry day get nothing', () => {
  const home = { key: 'h', name: 'Home', days: [day('2026-12-17', 22, 15, 8, 'heavyrain'), day('2026-12-18', 21, 14, 1, 'lightrain'), day('2026-12-19', 20, 12, 0), day('2026-12-20', 19, 11, 0)] };
  const tasks = [
    { key: 't1', title: 'Mow the lawn', day: '2026-12-17' },
    { key: 't2', title: 'Call the bank', day: '2026-12-17' },
    { key: 't3', title: 'Wash the car', day: '2026-12-19' },
  ];
  const plans = plansFrom({ home, places: [home], tasks });
  assert.deepEqual(plans[0], { kind: 'rain', task: tasks[0], rain: 8, to: '2026-12-19' });
  assert.equal(plans.filter((p) => p.kind === 'rain').length, 1);
  const good = plans.find((p) => p.kind === 'good');
  assert.deepEqual(good && good.kind === 'good' ? good.days : null, ['2026-12-19', '2026-12-20']);
});

test('no dry day ahead: nowhere to move it', () => {
  const home = { key: 'h', name: 'Home', days: [day('2026-12-17', 22, 15, 5), day('2026-12-18', 21, 14, 3)] };
  const [p] = plansFrom({ home, places: [home], tasks: [{ key: 't', title: 'Paint the deck', day: '2026-12-17' }] });
  assert.equal(p.kind === 'rain' && p.to, null);
});

test('freezes: the first freezing night at each place, hard at 28°F or below, soonest first', () => {
  const home = { key: 'h', name: 'Home', days: [day('2026-12-17', 25, 18), day('2026-12-18', 24, 17)] };
  const mom = { key: 'm', name: 'Mom', days: [day('2026-12-17', 5, 1), day('2026-12-18', 2, -6), day('2026-12-19', 1, -1)] };
  const cabin = { key: 'c', name: 'Cabin', days: [day('2026-12-17', 3, -1)] };
  const plans = plansFrom({ home, places: [home, mom, cabin], tasks: [] }).filter((p) => p.kind === 'freeze');
  assert.deepEqual(plans.map((p) => p.kind === 'freeze' && [p.place.name, p.day, p.hard]), [['Cabin', '2026-12-17', false], ['Mom', '2026-12-18', true]]);
});

test('good days: dry and mild only, five at most; none without a first place', () => {
  const days = ['17', '18', '19', '20', '21', '22', '23'].map((d) => day(`2026-12-${d}`, 20, 10, 0));
  days[1] = day('2026-12-18', 33, 24, 0); // too hot
  days[2] = day('2026-12-19', 10, 2, 0); // too cold
  days[3] = day('2026-12-20', 20, -1, 0); // a mild afternoon after a freeze
  days.push(day('2026-12-24', 20, 10, 0));
  const home = { key: 'h', name: 'Home', days };
  const good = plansFrom({ home, places: [home], tasks: [] }).find((p) => p.kind === 'good');
  assert.deepEqual(good && good.kind === 'good' ? good.days : null, ['2026-12-17', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24']);
  assert.deepEqual(plansFrom({ home: null, places: [], tasks: [{ key: 't', title: 'Mow', day: '2026-12-17' }] }), []);
});

test('moving a due date keeps its time of day', () => {
  const at = new Date(2026, 11, 17, 9, 30).getTime();
  const moved = new Date(movedDue(at, '2026-12-17', '2026-12-19'));
  assert.deepEqual([moved.getFullYear(), moved.getMonth(), moved.getDate(), moved.getHours(), moved.getMinutes()], [2026, 11, 19, 9, 30]);
  assert.equal(localDay(at), '2026-12-17');
});
