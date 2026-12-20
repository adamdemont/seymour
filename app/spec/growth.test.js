import { test } from 'node:test';
import assert from 'node:assert/strict';
import T from './growth-lms.js';
import { ageMonths, bmiCategory, bmiScore, growthAt, normCdf, normInv, pctText, rowAt, whoZ } from './growth.js';

test('the tables cover WHO from birth to 24 months and CDC from 24 to 240 months, for both sexes', () => {
  for (const sex of /** @type {const} */ ([1, 2])) {
    for (const k of /** @type {const} */ (['weight', 'length', 'head'])) {
      assert.equal(T.who[k][sex][0][0], 0);
      assert.equal(T.who[k][sex].at(-1)?.[0], 24);
    }
    assert.equal(T.who.weightForLength[sex][0][0], 45);
    assert.equal(T.who.weightForLength[sex].at(-1)?.[0], 110);
    for (const k of /** @type {const} */ (['weight', 'stature', 'bmi'])) {
      assert.equal(T.cdc[k][sex][0][0], 24);
      assert.ok(Number(T.cdc[k][sex].at(-1)?.[0]) >= 240);
    }
    assert.equal(T.cdc.bmi[sex][0].length, 6, 'BMI rows carry sigma and P95');
  }
});

test('the normal distribution and its inverse agree', () => {
  assert.ok(Math.abs(normCdf(0) - 0.5) < 1e-7);
  assert.ok(Math.abs(normCdf(1.96) - 0.975) < 1e-4);
  for (const p of [0.001, 0.05, 0.5, 0.922, 0.999]) assert.ok(Math.abs(normCdf(normInv(p)) - p) < 1e-6);
});

test('BMI percentiles match CDC’s own worked examples, below and above the 95th percentile', () => {
  // https://www.cdc.gov/growthcharts/extended-bmi-data-files.htm
  const girl = bmiScore(21.2, /** @type {number[]} */ (rowAt(T.cdc.bmi[2], 114.5)));
  assert.equal(girl.z.toFixed(4), '1.4215');
  assert.equal(girl.pct.toFixed(1), '92.2');
  const boy = bmiScore(22.6, /** @type {number[]} */ (rowAt(T.cdc.bmi[1], 50.5)));
  assert.equal(boy.pct.toFixed(4), '99.7683');
  assert.equal(boy.z.toFixed(2), '2.83');
});

test('CDC’s category example: a 12-year-old girl, 5 feet and 136 pounds, is at the 96th percentile (obesity)', () => {
  // https://www.cdc.gov/bmi/child-teen-calculator/bmi-categories.html
  const r = growthAt(T, { sex: 2, months: 144.5, lb: 136, inches: 60 });
  assert.equal(r.chart, 'cdc');
  assert.equal(r.bmi?.value.toFixed(1), '26.6');
  assert.equal(Math.round(Number(r.bmi?.pct)), 96);
  assert.equal(r.bmi?.category, 'obesity');
});

test('BMI categories follow CDC’s cut points, with severe obesity at 120% of the 95th percentile or 35', () => {
  assert.equal(bmiCategory(4.9, 14, 20), 'under');
  assert.equal(bmiCategory(5, 15, 20), 'healthy');
  assert.equal(bmiCategory(85, 18, 20), 'over');
  assert.equal(bmiCategory(95, 21, 20), 'obesity');
  assert.equal(bmiCategory(99, 24, 20), 'severe');
  assert.equal(bmiCategory(99, 35, 30), 'severe');
});

test('a baby at the WHO median sits at the 50th percentile, and under 2 uses WHO charts', () => {
  const M = T.who.weight[1][0][2];
  const r = growthAt(T, { sex: 1, months: 0, lb: M / 0.45359237, inches: T.who.length[1][0][2] / 2.54, headIn: T.who.head[1][0][2] / 2.54 });
  assert.equal(r.chart, 'who');
  assert.equal(Math.round(Number(r.weight?.pct)), 50);
  assert.equal(Math.round(Number(r.length?.pct)), 50);
  assert.equal(Math.round(Number(r.head?.pct)), 50);
  assert.ok(r.weightForLength, 'weight for length once a length is given');
});

test('WHO weight past 3 SD is measured in the 2-to-3 SD gap', () => {
  const [L, M, S] = /** @type {number[]} */ (rowAt(T.who.weight[2], 12));
  const sd3 = M * (1 + L * S * 3) ** (1 / L);
  const sd2 = M * (1 + L * S * 2) ** (1 / L);
  assert.ok(Math.abs(whoZ(sd3 + (sd3 - sd2), L, M, S) - 4) < 1e-9);
  assert.ok(Math.abs(whoZ(M, L, M, S)) < 1e-9);
});

test('ages between rows are interpolated, and out-of-range ages give nothing', () => {
  const a = /** @type {number[]} */ (rowAt(T.who.weight[1], 1));
  const b = /** @type {number[]} */ (rowAt(T.who.weight[1], 2));
  const mid = /** @type {number[]} */ (rowAt(T.who.weight[1], 1.5));
  assert.ok(Math.abs(mid[1] - (a[1] + b[1]) / 2) < 1e-9);
  assert.equal(rowAt(T.who.weight[1], 25), null);
  assert.equal(growthAt(T, { sex: 1, months: 241, lb: 150 }).chart, null);
});

test('age in months counts days the way WHO does, and needs full dates', () => {
  assert.equal(ageMonths('2025-01-01', '2025-01-01'), 0);
  assert.ok(Math.abs(Number(ageMonths('2024-01-01', '2026-01-01')) - 731 / 30.4375) < 1e-9);
  assert.equal(ageMonths('2024-05', '2026-01-01'), null);
  assert.equal(ageMonths('2026-01-02', '2026-01-01'), null);
});

test('percentiles read as whole numbers, a tenth near the ends', () => {
  assert.equal(pctText(50.4), '50');
  assert.equal(pctText(0.46), '0.5');
  assert.equal(pctText(99.42), '99.4');
  assert.equal(pctText(0.01), '<0.1');
  assert.equal(pctText(99.99), '>99.9');
});
