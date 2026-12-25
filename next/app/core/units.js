// A number and its unit are one fact: "3 lb", "61 percent", "page 188", "$20 to $22 an hour". Which columns belong together is read from the
// table's own definition (Quantity with Unit, ProgressValue with ProgressUnit, Price with PricePer, PayMin, PayMax and PayPeriod), so a new table works by itself.
import { moneyColumn, fieldLabel } from './registry.js';

const isNum = (c) => /^(INTEGER|REAL|DECIMAL)/.test(c.type) && !c.references;
// These already say what they count.
const OWN = /(Days|Hours|Minutes|Seconds|Months|Years|Weeks|Percent|Pounds|Ounces|Grams|Inches|Feet|Miles|Factor|Rating|Order|Year|Row|Weight|Units?Back|PerDay|PerWeek)$/;
const PLAIN = /^(Quantity\w*|Amount(Given|Left|Number)?|Reading|(Low|High|From|To|Until|Below|Above|ActAbove|Normal|Limit|Goal|Reveal|Target|Current|Start|Starting|Metric|Measured|Result|Number|Daily|Correct|Margin)?(Value|Number)|ValueNumber|AtLeast|AtMost|(Low|Good|Bad)At|ChangeAmount|(Reference|Target)(Low|High)|Reorder(Point|Quantity)|UsedPerDay|SuggestedTarget|LowStockThreshold)$/;
const AFTER = '(Amount|Value|Number|Quantity|Count|Size|Used|AtValue|PerUnit|Every|Days|Text)?';
const PERS = { hour: 'an hour', hourly: 'an hour', day: 'a day', daily: 'a day', week: 'a week', weekly: 'a week', month: 'a month', monthly: 'a month', quarter: 'a quarter', quarterly: 'a quarter', year: 'a year', yearly: 'a year', 'each year': 'a year', 'each term': 'a term', once: 'once', 'one-time': 'once', 'the whole course': 'for the whole course' };
const SOLO = /^(unpaid|not paid|lifetime|none|in all|any time|other|as needed|varies|as they come|irregular)/i;
/** "Hourly" and "Hour" both say "an hour"; "Every two weeks" stays as it is. Null when it isn't a rate. */
export function perWords(v) { const x = String(v ?? '').trim().toLowerCase(); if (!x || SOLO.test(x)) return null; if (PERS[x]) return PERS[x]; if (/^(every|each|twice|per|three|four|several|when|semi)/.test(x)) return x; return /^(shift|visit|night|session|meeting|person|car|family or group|game|season|meal|snack|boat|vehicle|household|job|project|mile|page|word|class|lesson|ride|trip|item|unit|two weeks|paycheck)$/.test(x) ? (x === 'two weeks' ? 'every two weeks' : `${/^[aeiou](?!nit)/.test(x) ? 'an' : 'a'} ${x}`) : null; }

const memo = new WeakMap();
/** What belongs together in one table: { value: Map(col -> { unit, per, to, from }), part: Map(unit col -> [value cols]) }. */
export function pairs(t) {
  if (memo.has(t)) return memo.get(t); const value = new Map(); const part = new Map(); const has = new Map(t.columns.map((c) => [c.name, c])); const link = (col, k, u) => { const v = value.get(col) ?? {}; if (v[k]) return; v[k] = u; value.set(col, v); part.set(u, [...(part.get(u) ?? []), col]); };
  for (const c of t.columns) {
    if (c.type !== 'TEXT') continue; let m = /^(.*?)Unit(?:Text|Name)?$/.exec(c.name);
    if (m) { const p = m[1]; const re = p && new RegExp(`^${p}${AFTER}$`); const l = t.columns.filter((x) => x.name !== c.name && (isNum(x) ? !moneyColumn(t, x) || (p === 'Price' && /Price|PricePer/.test(x.name)) : /^((Dose|Amount|Portion)(Amount|Text)|Dosage)$/.test(x.name)) && (p === 'Price' ? /^(PricePerUnit|SupplyPrice|DeliveryPrice)$/.test(x.name) : re ? re.test(x.name) || (p === 'Dose' && x.name === 'Dosage') || (x.name.endsWith(p) && !/Per[A-Z]/.test(x.name) && !OWN.test(x.name)) : PLAIN.test(x.name) && !OWN.test(x.name.replace(/^(\w+)PerDay$/, '$1')))); for (const x of l) link(x.name, p === 'Price' ? 'priceUnit' : 'unit', c.name); continue; }
    m = /^(.*?)(Per|Period|Frequency|Basis)$/.exec(c.name); if (!m || /^(GroupBy|Review|Once|Plan)$/.test(m[1])) continue; const p = m[1].replace(/^Billing$/, 'Cost').replace(/^Dues$/, 'DuesAmount').replace(/^PayAsked$/, 'PayAsked'); if (m[2] === 'Basis') continue;
    const re = p ? new RegExp(`^(${p}(Amount|Price|Rate|Min|Max|Low|High|Quoted|Asked)?|(Base|Lowest|Target|Expected)${p}|${p === 'Award' ? 'Amount|AwardedAmount' : p === 'Pay' && !has.has('PayRate') && !has.has('PayAmount') ? 'Amount' : p === 'Limit' ? 'LimitNumber|LimitAmount' : p === 'Rate' ? 'RateAmount' : p === 'Installment' ? 'InstallmentAmount' : p})$`) : /^(Amount|Price|Cost|Premium|ExpectedAmount)$/;
    for (const x of t.columns) if (isNum(x) && re.test(x.name) && (moneyColumn(t, x) || p === 'Limit')) link(x.name, 'per', c.name);
  }
  // The two ends of a range, when both are measured the same way: PayMin and PayMax, LowValue and HighValue.
  for (const c of t.columns) { if (!isNum(c)) continue; for (const [a, b] of [['Min', 'Max'], ['Low', 'High'], ['From', 'To'], ['From', 'Until'], ['Minimum', 'Maximum'], ['AtLeast', 'AtMost'], ['', 'Max']]) { const n = !a ? `${c.name}Max` : c.name.startsWith(a) ? b + c.name.slice(a.length) : c.name.endsWith(a) ? c.name.slice(0, -a.length) + b : null; const o = n && has.get(n); if (!o || !isNum(o)) continue; const v = value.get(c.name); const w = value.get(n); if ((v || w) && v?.unit === w?.unit && v?.per === w?.per) { value.set(c.name, { ...v, to: n }); value.set(n, { ...w, from: c.name }); part.set(n, [c.name]); } } }
  const out = { value, part }; memo.set(t, out); return out;
}
const IRREG = { foot: 'feet', inch: 'inches', each: 'each', dozen: 'dozen', box: 'boxes', bunch: 'bunches', pinch: 'pinches', loaf: 'loaves', leaf: 'leaves' }; const ONE = Object.fromEntries(Object.entries(IRREG).map(([a, b]) => [b, a]));
const SHORT = /^(oz|lbs?|fl oz|pt|qt|gal|ml|mg|mcg|kg|g|l|tbsp|tsp|in|ft|yd|cm|mm|m|km|mi|sq ft|cu ft|bpm|ppm|ppb|ph|psi|mph|ft-lb|in-lb|tds|iu|meq|percent|celsius|fahrenheit|hz|khz|mhz|db|cal|kcal|ntu|cfu|cfs|sg|kwh|ccf|mcf|pm|am)\b/i;
const word = (w, n) => { const one = ONE[w] ?? (/(ss|sh|ch|x|zz)es$/.test(w) ? w.slice(0, -2) : /ies$/.test(w) && w.length > 5 ? `${w.slice(0, -3)}y` : /[^s]s$/.test(w) ? w.slice(0, -1) : w); return n === 1 ? one : IRREG[one] ?? (/(s|sh|ch|x|z)$/.test(one) ? `${one}es` : /[^aeiou]y$/.test(one) ? `${one.slice(0, -1)}ies` : `${one}s`); };
/** Unit words that fit the number: "1 skein", "2 skeins", "3 hours a week", "5 lb". */
export function unitWords(u, n) {
  let x = String(u).trim(); if (SHORT.test(x) || /[/°%\d]/.test(x) || /[a-z][A-Z]|^[A-Z]{2,}/.test(x)) return x.replace(/^Percent$/, 'percent'); x = x[0].toLowerCase() + x.slice(1); const m = /^(\S+)( (?:a|an|per|in|of|not|on|from|each|worked|under|over|ago)\b.*)$/.exec(x); if (m) return word(m[1], n) + m[2];
  const w = x.split(' '); if (w.length > 3) return x; const l = w.pop(); return [...w, /^[a-z-]+$/.test(l) ? word(l, n) : l].join(' ');
}
const BEFORE = /^(page|chapter|episode)s?$/i; const BARE = /^(count|each|number|score|none|yes or no|level|points? out of .*)$/i;
/** One number said with its unit. num is how it reads by itself. */
export function withUnit(num, u, n = Number(String(num).replace(/,/g, ''))) {
  const x = String(u ?? '').trim(); if (!x || BARE.test(x) || /[a-z%°]/i.test(num)) return num; if (x === '%' || /^percent$/i.test(x)) return `${num} percent`.replace(/^\$/, ''); if (BEFORE.test(x)) return `${x.toLowerCase().replace(/s$/, '')} ${num}`; if (/^(°F?|degrees f)$/i.test(x)) return `${num}°F`;
  const d = /^dollars?(\b.*)$/i.exec(x) ?? (x === '$' ? ['', ''] : null); if (d) return `${/^\$/.test(num) ? '' : '$'}${num}${d[1]}`; if (/^(AM|PM)$/.test(x)) return `${num} ${x}`; return `${num} ${unitWords(x, n)}`;
}
/** A column's value with everything that belongs to it, or null when it stands alone. say(col) gives one column's own words. */
export function together(t, col, row, say) {
  const p = pairs(t).value.get(col); if (!p) return null; let v = say(col); if (v === '') return null; const u = p.unit ? say(p.unit) : null; let done = false;
  const other = p.to ? say(p.to) : ''; if (other && other !== v) { const flip = Number(row[col]) > Number(row[p.to]); [v, done] = [`${flip ? other : v} to ${flip ? v : other}`, true]; }
  if (u && !(BEFORE.test(u) && done)) v = done && !/[a-z%°]/i.test(v.replace(/ to /, '')) ? v.replace(/^(.*) to (.*)$/, (_, a, b) => `${/^dollar|^\$$/i.test(u) ? `$${a.replace('$', '')}` : a} to ${withUnit(b, u)}`) : done ? v : withUnit(v, u, Number(row[col])); else if (u) v = `${u.toLowerCase()}s ${v}`;
  if (p.priceUnit && say(p.priceUnit)) { const one = unitWords(say(p.priceUnit), 1); v = `${v} ${/^\d/.test(one) ? 'per' : /^[aeiou](?!ni)/.test(one) ? 'an' : 'a'} ${one}`; }
  const every = p.per ? say(p.per) : ''; if (every) { const w = perWords(every); v = w ? `${v} ${w}` : `${v}, ${every[0].toLowerCase()}${every.slice(1)}`; } return v === say(col) ? null : v;
}
/** The columns of a list, less the ones already said beside their number. A unit column stays while any of these rows has it without a number. */
export function folded(t, cols, rows) {
  const { part } = pairs(t); const here = new Set(cols); const full = (r, c) => r[c] !== null && r[c] !== undefined && r[c] !== '';
  return cols.filter((c) => { const l = part.get(c)?.filter((x) => here.has(x)); return !l?.length || rows.some((r) => full(r, c) && !l.some((x) => full(r, x))); });
}
/** The label once the value carries its unit: "Progress", not "Progress value"; "Pay", not "Pay min". */
export function unitLabel(t, col, l = fieldLabel(t, col)) { const p = pairs(t).value.get(col); if (!p) return l; const x = l.replace(p.to ? /(?:,? (?:min(?:imum)?|low(?:est)?|from|at least))$|^(?:min(?:imum)?|low(?:est)?) (?=\w)/i : /(?<=\w) (?:value|number|count)$/i, ''); return x ? x[0].toUpperCase() + x.slice(1) : l; }
/** In a list the value alone is enough when its label would only say "Quantity" or "Amount". */
export const saysItself = (t, col, row) => { const p = pairs(t).value.get(col); return !!p && !!(p.unit && row[p.unit] && !BARE.test(row[p.unit])) && /^(Quantity|Value|Amount|Reading|ProgressValue)$/.test(col) || !!(p?.to && p.per && row[p.per] && /^Pay/.test(col)); };
