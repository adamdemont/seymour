import { test } from 'node:test';
import assert from 'node:assert/strict';
import { benefitAt, carrierOf, saferLink, coolingOffEnds, dayTotals, freeTimes, overdue, fullAgeMonths, greenButton, parseMatch, rotated, milesBetween, refillsDue, quakesNear, clauses, monthlyPayment, packFor, priceTrend } from './tool-math.js';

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

test('address history newest first, with the months between homes that need explaining', async () => {
  const { addressHistory } = await import('./tool-math.js');
  const r = addressHistory([
    { key: 'a', MoveInDate: '2015-06', MoveOutDate: '2019-08' },
    { key: 'c', MoveInDate: '2022-01' },
    { key: 'b', MoveInDate: '2019-08', MoveOutDate: '2021-09' },
  ], '2026-12');
  assert.deepEqual(r.list.map((h) => h.key), ['c', 'b', 'a']);
  assert.deepEqual(r.gaps, [{ from: '2021-10', to: '2021-12' }]);
});

test('carrierOf guesses the carrier from a tracking number', () => {
  assert.equal(carrierOf('1Z 999 AA1 01 2345 6784'), 'UPS');
  assert.equal(carrierOf('9400 1000 0000 0000 0000 00'), 'USPS');
  assert.equal(carrierOf('EA123456789US'), 'USPS');
  assert.equal(carrierOf('123456789012'), 'FedEx');
  assert.equal(carrierOf('1234567890'), 'DHL');
  assert.equal(carrierOf('hello'), null);
});

test('greenButton adds up interval readings by month', () => {
  const xml = `<feed><espi:ReadingType><espi:powerOfTenMultiplier>0</espi:powerOfTenMultiplier><espi:uom>72</espi:uom></espi:ReadingType>
    <espi:LocalTimeParameters><espi:tzOffset>-18000</espi:tzOffset></espi:LocalTimeParameters>
    <espi:IntervalBlock><espi:IntervalReading><espi:timePeriod><espi:duration>3600</espi:duration><espi:start>1767243600</espi:start></espi:timePeriod><espi:value>1500</espi:value></espi:IntervalReading>
    <espi:IntervalReading><espi:timePeriod><espi:duration>3600</espi:duration><espi:start>1767247200</espi:start></espi:timePeriod><espi:value>500</espi:value></espi:IntervalReading>
    <espi:IntervalReading><espi:timePeriod><espi:duration>3600</espi:duration><espi:start>1769922000</espi:start></espi:timePeriod><espi:value>2500</espi:value></espi:IntervalReading></espi:IntervalBlock></feed>`;
  const r = greenButton(xml);
  assert.equal(r.readings, 3);
  assert.deepEqual(r.months, [{ month: '2026-01', kWh: 2 }, { month: '2026-02', kWh: 2.5 }]);
  assert.equal(greenButton('<uom>169</uom>').months.length, 0);
});

test('coolingOffEnds counts three business days, Monday through Saturday', () => {
  assert.equal(coolingOffEnds('2026-12-17'), '2026-12-21'); // Thursday: Fri, Sat, (Sun) Mon
  assert.equal(coolingOffEnds('2026-12-14'), '2026-12-17'); // Monday: Tue, Wed, Thu
});

test('freeTimes finds free evenings and weekend days around events', () => {
  const from = new Date(2026, 11, 20); // Sunday
  const ev = (d, h, hours = 2) => ({ StartAt: new Date(2026, 11, d, h).getTime(), EndAt: new Date(2026, 11, d, h + hours).getTime() });
  const free = freeTimes([ev(21, 19), ev(26, 12)], from, 7);
  assert.deepEqual(free.map((f) => `${f.day} ${f.part}`), ['2026-12-22 evening', '2026-12-23 evening', '2026-12-24 evening', '2026-12-25 evening', '2026-12-27 day']);
});

test('overdue ranks friends past their touch-base time', () => {
  const r = overdue([{ name: 'A', every: 30, lastDate: '2026-11-01' }, { name: 'B', every: 7, lastDate: '2026-12-18' }, { name: 'C', every: 14, lastDate: null }], '2026-12-19');
  assert.deepEqual(r.map((c) => [c.name, c.over]), [['C', Infinity], ['A', 18]]);
});

test('milesBetween, refillsDue and quakesNear', () => {
  assert.equal(Math.round(milesBetween(40.7128, -74.006, 34.0522, -118.2437)), 2446);
  const due = refillsDue([
    { k: 'a', NextRefillDate: '2027-01-10', Status: 'Active' },
    { k: 'b', LastFilledDate: '2026-12-01', DaysSupply: 30, Status: 'Active' },
    { k: 'c', NextRefillDate: '2026-12-20', Status: 'Stopped' },
    { k: 'd', Status: 'Active' },
  ]);
  assert.deepEqual(due.map((x) => [x.med.k, x.by]), [['b', '2026-12-31'], ['a', '2027-01-10']]);
  const feed = { features: [
    { id: 'far', geometry: { coordinates: [-118.24, 34.05, 10] }, properties: { mag: 4.1, place: 'Los Angeles', time: 2, url: 'https://earthquake.usgs.gov/x' } },
    { id: 'near', geometry: { coordinates: [-74.2, 40.6, 5] }, properties: { mag: 2.7, place: 'New Jersey', time: 1, url: 'https://evil.example/' } },
  ] };
  const q = quakesNear(feed, [{ name: 'Home', lat: 40.7128, lon: -74.006 }], 200);
  assert.equal(q.length, 1);
  assert.equal(q[0].near, 'Home');
  assert.equal(q[0].url, '');
});

test('clauses and monthlyPayment', () => {
  const c = clauses('This plan renews automatically each year. You may cancel with 30 days written notice. A late fee of $25 applies. Disputes go to binding arbitration. We may share your personal information with third parties. Thanks.');
  assert.equal(c.renew.length, 1);
  assert.match(c.cancel[0], /cancel with 30 days/);
  assert.equal(c.dates.length, 1);
  assert.match(c.fees[0], /\$25/);
  assert.match(c.disputes[0], /arbitration/);
  assert.equal(c.data.length, 1);
  assert.equal(Math.round(monthlyPayment(300000, 6, 30)), 1799);
  assert.equal(monthlyPayment(1200, 0, 1), 100);
});

test('saferLink opens a mover on FMCSA SAFER by USDOT or MC number', () => {
  const at = 'https://safer.fmcsa.dot.gov/query.asp?searchtype=ANY&query_type=queryCarrierSnapshot&query_param=';
  assert.equal(saferLink('1234567'), `${at}USDOT&query_string=1234567`);
  assert.equal(saferLink('USDOT 1234567'), `${at}USDOT&query_string=1234567`);
  assert.equal(saferLink('MC 123456'), `${at}MC_MX&query_string=123456`);
  assert.equal(saferLink('mc-123456'), `${at}MC_MX&query_string=123456`);
  assert.equal(saferLink('MC123456'), `${at}MC_MX&query_string=123456`);
  assert.equal(saferLink('no number'), null);
});

test('packFor picks clothes for a trip\'s days and season from the closet', () => {
  const closet = [
    { Name: 'Linen shirt', ClothingType: 'Top', Seasons: '["Summer"]', LastWornDate: '2026-07-01' },
    { Name: 'Wool sweater', ClothingType: 'Top', Seasons: '["Winter","Fall"]' },
    { Name: 'Plain tee', ClothingType: 'Top', Seasons: null, LastWornDate: '2026-08-01' },
    { Name: 'Shorts', ClothingType: 'Bottom', Seasons: 'Summer' },
    { Name: 'Parka', ClothingType: 'Outerwear', Seasons: 'Winter' },
    { Name: 'Running shorts', ClothingType: 'Activewear' },
  ];
  const summer = packFor(closet, '2027-07-10', '2027-07-12');
  assert.equal(summer.days, 3);
  assert.equal(summer.season, 'Summer');
  const tops = summer.lines.find((l) => l.type === 'Top');
  assert.deepEqual(tops?.items.map((c) => c.Name), ['Plain tee', 'Linen shirt']);
  assert.equal(tops?.count, 3);
  assert.equal(summer.lines.find((l) => l.type === 'Outerwear'), undefined);
  assert.equal(summer.lines.find((l) => l.type === 'Activewear')?.count, 1);
  const winter = packFor(closet, '2027-01-05', '2027-01-20');
  assert.equal(winter.season, 'Winter');
  assert.equal(winter.lines.find((l) => l.type === 'Top')?.count, 7);
  assert.equal(winter.lines.find((l) => l.type === 'Bottom')?.count, 4);
  assert.deepEqual(winter.lines.find((l) => l.type === 'Outerwear')?.items.map((c) => c.Name), ['Parka']);
  assert.equal(packFor([], '2027-04-01', null).days, 1);
});

test('priceTrend gives the change to the latest reported year over one, five and ten years', () => {
  const v = [100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200, 220, null];
  assert.deepEqual(priceTrend(v, 2013), { year: 2024, y1: 10, y5: 37.5, y10: 100 });
  assert.deepEqual(priceTrend([null, 150, 165], 2023), { year: 2025, y1: 10, y5: null, y10: null });
  assert.equal(priceTrend([null, null], 2024), null);
});
