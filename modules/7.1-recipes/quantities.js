// Ingredients that scale with servings (7.1.1), and the Units setting: as written, metric
// or US. An ingredient's leading amount ("1 1/2 cups flour", "½ tsp salt", "2-3 cloves
// garlic", "200 g butter") is read, multiplied, converted if asked, and written back the
// way cooks write it: fractions for cups and spoons, round numbers for grams and
// milliliters. A line with no amount ("salt to taste") is left as it is. Oven
// temperatures in the steps follow the Units setting too.

/** @typedef {'written' | 'metric' | 'us'} Units */

const VULGAR = /** @type {Record<string, number>} */ ({ '½': 1 / 2, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 1 / 4, '¾': 3 / 4, '⅕': 1 / 5, '⅖': 2 / 5, '⅗': 3 / 5, '⅘': 4 / 5, '⅙': 1 / 6, '⅚': 5 / 6, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 });
const V = Object.keys(VULGAR).join('');
// Longest first: "1 1/2", then "1/2", then "1.5" or "1½", then "½".
const NUM = `(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:[.,]\\d+)?(?:\\s*[${V}])?|[${V}])`;
const LEAD = new RegExp(`^(${NUM})(?:\\s*(?:-|–|to)\\s*(${NUM}))?\\s*`, 'i');

/** "1 1/2", "1½", "1,5", "½" as a number. */
export function numberOf(/** @type {string} */ s) {
  const t = s.trim();
  let total = 0;
  const vulgar = [...t].find((c) => c in VULGAR);
  const rest = vulgar ? t.replace(vulgar, '').trim() : t;
  if (vulgar) total += VULGAR[vulgar];
  for (const part of rest.split(/\s+/).filter(Boolean)) {
    const f = /^(\d+)\/(\d+)$/.exec(part);
    total += f ? Number(f[1]) / Number(f[2]) : Number(part.replace(',', '.'));
  }
  return Number.isFinite(total) ? total : NaN;
}

/**
 * The units Seymour knows: what each is called, what it measures, and its size in
 * milliliters or grams. Abbreviations that differ only by case (T for a tablespoon, t for
 * a teaspoon) are matched as written.
 * @type {{ id: string, re: RegExp, kind: 'volume' | 'weight', size: number, us?: boolean }[]}
 */
const UNITS = [
  { id: 'fl oz', re: /^(?:fl\.?\s?oz\.?|fluid ounces?)(?![a-z])/i, kind: 'volume', size: 29.5735, us: true },
  { id: 'cup', re: /^(?:cups?|c\.)(?![a-z])/i, kind: 'volume', size: 240, us: true },
  { id: 'tbsp', re: /^(?:tablespoons?|tbsps?\.?|tbs\.?|tbl\.?)(?![a-z])/i, kind: 'volume', size: 15, us: true },
  { id: 'tbsp', re: /^T(?![a-zA-Z])/, kind: 'volume', size: 15, us: true },
  { id: 'tsp', re: /^(?:teaspoons?|tsps?\.?)(?![a-z])/i, kind: 'volume', size: 5, us: true },
  { id: 'tsp', re: /^t(?![a-zA-Z])/, kind: 'volume', size: 5, us: true },
  { id: 'qt', re: /^(?:quarts?|qts?\.?)(?![a-z])/i, kind: 'volume', size: 946.353, us: true },
  { id: 'pt', re: /^(?:pints?|pts?\.?)(?![a-z])/i, kind: 'volume', size: 473.176, us: true },
  { id: 'ml', re: /^(?:ml|milliliters?|millilitres?)(?![a-z])/i, kind: 'volume', size: 1 },
  { id: 'l', re: /^(?:l|liters?|litres?)(?![a-z])/i, kind: 'volume', size: 1000 },
  { id: 'oz', re: /^(?:oz\.?|ounces?)(?![a-z])/i, kind: 'weight', size: 28.3495, us: true },
  { id: 'lb', re: /^(?:lbs?\.?|pounds?)(?![a-z])/i, kind: 'weight', size: 453.592, us: true },
  { id: 'kg', re: /^(?:kg|kilograms?|kilos?)(?![a-z])/i, kind: 'weight', size: 1000 },
  { id: 'g', re: /^(?:g|grams?|gr)(?![a-z])/i, kind: 'weight', size: 1 },
];

/** A quantity for cups and spoons: whole numbers and the fractions cooks use. */
function fraction(/** @type {number} */ n) {
  const whole = Math.floor(n + 1e-9);
  const part = n - whole;
  const options = /** @type {[number, string][]} */ ([[0, ''], [1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [3 / 8, '⅜'], [1 / 2, '½'], [5 / 8, '⅝'], [2 / 3, '⅔'], [3 / 4, '¾'], [7 / 8, '⅞'], [1, '']]);
  const [value, glyph] = options.reduce((best, o) => (Math.abs(o[0] - part) < Math.abs(best[0] - part) ? o : best));
  const w = whole + (value === 1 ? 1 : 0);
  if (!w && !glyph) return n > 0 ? '⅛' : '0';
  return `${w || ''}${glyph}`;
}

/** A quantity for grams and milliliters, or anything counted: rounded as a kitchen scale would show it. */
function rounded(/** @type {number} */ n) {
  if (n >= 100) return String(Math.round(n / 5) * 5);
  if (n >= 10) return String(Math.round(n));
  return String(Math.round(n * 10) / 10).replace(/\.0$/, '');
}

/** A count (eggs, cloves): fractions under ten, as a cook would say them, else whole numbers. */
function counted(/** @type {number} */ n) {
  return n < 10 ? fraction(n) : String(Math.round(n));
}

/** The sizes of the units a conversion gives, in milliliters or grams. @type {Record<string, number>} */
const SIZES = { ml: 1, l: 1000, g: 1, kg: 1000, tsp: 5, tbsp: 15, cup: 240, cups: 240, oz: 28.3495, lb: 453.592 };

/** In metric: milliliters or grams, liters or kilograms past a thousand. @returns {[number, string]} */
function toMetric(/** @type {number} */ amount, /** @type {typeof UNITS[number]} */ u) {
  const base = amount * u.size;
  if (u.kind === 'volume') return base >= 1000 ? [base / 1000, 'l'] : [base, 'ml'];
  return base >= 1000 ? [base / 1000, 'kg'] : [base, 'g'];
}

/** In US measures: spoons, cups, ounces and pounds, whichever reads best. @returns {[number, string]} */
function toUs(/** @type {number} */ amount, /** @type {typeof UNITS[number]} */ u) {
  const base = amount * u.size;
  if (u.kind === 'volume') {
    if (base < 15) return [base / 5, 'tsp'];
    if (base < 60) return [base / 15, 'tbsp'];
    return [base / 240, base / 240 < 1.5 ? 'cup' : 'cups'];
  }
  return base >= 453.592 ? [base / 453.592, 'lb'] : [base / 28.3495, 'oz'];
}

/**
 * An ingredient's line for a number of servings, in the units asked for.
 * @param {string} line
 * @param {number} factor servings wanted ÷ servings written
 * @param {Units} units
 */
export function scaleLine(line, factor, units = 'written') {
  const m = LEAD.exec(line);
  if (!m) return line;
  const low = numberOf(m[1]);
  const high = m[2] ? numberOf(m[2]) : null;
  if (!Number.isFinite(low) || (high !== null && !Number.isFinite(high))) return line;
  let rest = line.slice(m[0].length);
  const unit = UNITS.find((u) => u.re.test(rest));
  const unitText = unit ? (/** @type {RegExpExecArray} */ (unit.re.exec(rest)))[0] : '';
  if (unit) rest = rest.slice(unitText.length);
  const convert = !!unit && ((units === 'metric' && !!unit.us) || (units === 'us' && !unit.us));
  if (factor === 1 && !convert) return line;
  // Converted, both ends of a range take the unit the first one reads best in.
  let outUnit = unitText;
  let ratio = 1;
  if (convert && unit) {
    outUnit = (units === 'metric' ? toMetric : toUs)(low * factor, unit)[1];
    ratio = unit.size / SIZES[outUnit];
  }
  const usStyle = unit ? (convert ? units === 'us' : !!unit.us) : false;
  const shown = (/** @type {number} */ n) => { const a = n * factor * ratio; return !unit ? counted(a) : usStyle ? fraction(a) : rounded(a); };
  const amount = high !== null ? `${shown(low)}–${shown(high)}` : shown(low);
  if (!unit) return `${amount} ${rest.replace(/^\s*/, '')}`.replace(/\s+$/, '');
  return `${amount} ${outUnit}${/^\s/.test(rest) || !rest ? rest : ` ${rest}`}`.replace(/\s+$/, '');
}

/** A step's oven temperatures in the units asked for: 350°F reads 175°C in metric, 180°C reads 355°F in US. */
export function stepIn(/** @type {string} */ step, /** @type {Units} */ units) {
  if (units === 'written') return step;
  return step.replace(/(\d{2,3})\s*(?:°|º|degrees?\s*)\s*([FC])\b/gi, (all, n, scale) => {
    const v = Number(n);
    const f = scale.toUpperCase() === 'F';
    if (units === 'metric' && f) return `${Math.round(((v - 32) * 5) / 9 / 5) * 5}°C`;
    if (units === 'us' && !f) return `${Math.round(((v * 9) / 5 + 32) / 5) * 5}°F`;
    return all;
  });
}
