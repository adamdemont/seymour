// Growth chart percentiles, worked out on the device from the L, M, S tables in growth-lms.js.
// Under 24 months: the WHO Child Growth Standards, as CDC recommends for children under 2
// (weight, length and head size for age, and weight for length). From 24 months to 20 years: the
// CDC growth charts (weight and height for age, and BMI for age with the 2022 Extended BMI method
// above the 95th percentile). Methods:
// - LMS z-score: z = ((x / M)^L - 1) / (L S), or ln(x / M) / S when L is 0 (CDC and WHO).
// - WHO's "restricted application" past z = ±3 for weight and weight for length (WHO Child Growth
//   Standards, 2006, chapter 7): distances beyond 3 SD are measured in the 2-to-3 SD gap there.
// - Extended BMI above the 95th: percentile = 90 + 10 Φ((BMI - P95) / sigma), z = Φ⁻¹(percentile / 100)
//   (https://www.cdc.gov/growthcharts/extended-bmi-data-files.htm).
// - Ages between table rows are interpolated in a straight line, as CDC's own programs do.

/** @typedef {{ 1: number[][], 2: number[][] }} BySex */
/** @typedef {{ who: { weight: BySex, length: BySex, head: BySex, weightForLength: BySex }, cdc: { weight: BySex, stature: BySex, bmi: BySex } }} Tables */
/** @typedef {1 | 2} Sex 1 = boy, 2 = girl, as in CDC's files */
/** @typedef {{ z: number, pct: number }} Score */

const LB = 0.45359237;
const IN = 2.54;
/** Days in an average month, as WHO counts age. */
const MONTH_DAYS = 30.4375;

/** The standard normal distribution's CDF (Numerical Recipes' erfcc, error under 1.2e-7: far finer than the tenth of a percentile shown). @param {number} z */
export function normCdf(z) {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.5 * x);
  const erfc = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return z >= 0 ? 1 - erfc / 2 : erfc / 2;
}

/** The standard normal distribution's inverse CDF (Acklam's method, relative error under 1.2e-9). @param {number} p @returns {number} */
export function normInv(p) {
  if (!(p > 0 && p < 1)) return p <= 0 ? -Infinity : Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - lo) return -normInv(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/** A measurement's z-score from L, M and S. @param {number} x @param {number} L @param {number} M @param {number} S */
export function lmsZ(x, L, M, S) {
  return Math.abs(L) < 1e-9 ? Math.log(x / M) / S : ((x / M) ** L - 1) / (L * S);
}

/** The measurement at a z-score. @param {number} z @param {number} L @param {number} M @param {number} S */
const lmsX = (z, L, M, S) => (Math.abs(L) < 1e-9 ? M * Math.exp(S * z) : M * (1 + L * S * z) ** (1 / L));

/** WHO's z-score for weight past ±3 SD. @param {number} x @param {number} L @param {number} M @param {number} S */
export function whoZ(x, L, M, S) {
  const z = lmsZ(x, L, M, S);
  if (z > 3) {
    const sd3 = lmsX(3, L, M, S);
    return 3 + (x - sd3) / (sd3 - lmsX(2, L, M, S));
  }
  if (z < -3) {
    const sd3 = lmsX(-3, L, M, S);
    return -3 - (sd3 - x) / (lmsX(-2, L, M, S) - sd3);
  }
  return z;
}

/** A table's row at an age (or length), in a straight line between rows; null outside it. @param {number[][]} rows @param {number} at */
export function rowAt(rows, at) {
  if (!rows.length || at < rows[0][0] || at > rows[rows.length - 1][0]) return null;
  let i = 0;
  while (i < rows.length - 1 && rows[i + 1][0] < at) i++;
  const a = rows[i];
  const b = rows[Math.min(i + 1, rows.length - 1)];
  if (b[0] === a[0] || at <= a[0]) return a.slice(1);
  const f = (at - a[0]) / (b[0] - a[0]);
  return a.slice(1).map((v, j) => v + (b[j + 1] - v) * f);
}

/** @param {number} z @returns {Score} */
const score = (z) => ({ z, pct: normCdf(z) * 100 });

/** BMI for age with the Extended method above the 95th percentile. @param {number} bmi @param {number[]} r [L, M, S, sigma, P95] */
export function bmiScore(bmi, r) {
  const [L, M, S, sigma, p95] = r;
  if (bmi <= p95) return score(lmsZ(bmi, L, M, S));
  const pct = 90 + 10 * normCdf((bmi - p95) / sigma);
  return { z: normInv(pct / 100), pct };
}

/**
 * Age in months between a birth date and a measurement date (both YYYY-MM-DD), as WHO and CDC
 * count it (days / 30.4375); null when either date is incomplete or the order is wrong.
 * @param {string} born @param {string} on
 */
export function ageMonths(born, on) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(born ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(on ?? '')) return null;
  const days = (Date.parse(`${on}T00:00:00Z`) - Date.parse(`${born}T00:00:00Z`)) / 86_400_000;
  return Number.isFinite(days) && days >= 0 ? days / MONTH_DAYS : null;
}

/**
 * CDC's BMI category for children and teens (https://www.cdc.gov/bmi/child-teen-calculator/bmi-categories.html).
 * @param {number} pct @param {number} bmi @param {number} p95
 * @returns {'under' | 'healthy' | 'over' | 'obesity' | 'severe'}
 */
export function bmiCategory(pct, bmi, p95) {
  if (bmi >= 1.2 * p95 || bmi >= 35) return 'severe';
  if (pct >= 95) return 'obesity';
  if (pct >= 85) return 'over';
  if (pct >= 5) return 'healthy';
  return 'under';
}

/**
 * Percentiles for one measurement. Weight in pounds, length or height and head size in inches;
 * any may be missing. Under 24 months: WHO (length lying down); 24 to 240 months: CDC.
 * @param {Tables} T @param {{ sex: Sex, months: number, lb?: number | null, inches?: number | null, headIn?: number | null }} m
 * @returns {{ chart: 'who' | 'cdc' | null, weight?: Score, length?: Score, head?: Score, weightForLength?: Score, bmi?: Score & { value: number, category: ReturnType<typeof bmiCategory> } }}
 */
export function growthAt(T, { sex, months, lb, inches, headIn }) {
  const kg = lb && lb > 0 ? lb * LB : null;
  const cm = inches && inches > 0 ? inches * IN : null;
  const head = headIn && headIn > 0 ? headIn * IN : null;
  /** @type {ReturnType<typeof growthAt>} */ const out = { chart: null };
  if (!(months >= 0) || months > 240) return out;
  /** @param {number[][]} rows @param {number} at @param {number | null} x @param {boolean} [restricted] */
  const z = (rows, at, x, restricted = false) => {
    const r = x == null ? null : rowAt(rows, at);
    if (!r || x == null) return undefined;
    return score(restricted ? whoZ(x, r[0], r[1], r[2]) : lmsZ(x, r[0], r[1], r[2]));
  };
  if (months < 24) {
    out.chart = 'who';
    out.weight = z(T.who.weight[sex], months, kg, true);
    out.length = z(T.who.length[sex], months, cm);
    out.head = z(T.who.head[sex], months, head);
    if (cm != null) out.weightForLength = z(T.who.weightForLength[sex], cm, kg, true);
    return out;
  }
  out.chart = 'cdc';
  out.weight = z(T.cdc.weight[sex], months, kg);
  out.length = z(T.cdc.stature[sex], months, cm);
  if (kg != null && cm != null) {
    const value = kg / (cm / 100) ** 2;
    const r = rowAt(T.cdc.bmi[sex], months);
    if (r) {
      const s = bmiScore(value, r);
      out.bmi = { ...s, value, category: bmiCategory(s.pct, value, r[4]) };
    }
  }
  return out;
}

/** A percentile as people read it: whole numbers, a tenth near the ends. @param {number} pct */
export function pctText(pct) {
  if (pct < 0.1) return '<0.1';
  if (pct > 99.9) return '>99.9';
  return pct < 1 || pct > 99 ? pct.toFixed(1) : String(Math.round(pct));
}
