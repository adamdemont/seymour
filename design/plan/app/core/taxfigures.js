// Every yearly figure Seymour uses comes from the OfficialFigures table: one row for each number, with its year, its official source and the day it
// was checked. A new year adds rows, and old ones stay for old returns. A figure not published yet is null, and tools say so. No amounts live here.
import { nice } from './dates.js';

/** Official pages that explain a rule. Pages behind a figure come from its own row. */
const PAGES = {
  estimated: ['IRS Form 1040-ES', 'https://www.irs.gov/forms-pubs/about-form-1040-es'], withholding: ['IRS Publication 505: withholding and estimated tax', 'https://www.irs.gov/publications/p505'],
  scheduleA: ['IRS Schedule A instructions', 'https://www.irs.gov/instructions/i1040sca'], mileage: ['IRS standard mileage rates', 'https://www.irs.gov/tax-professionals/standard-mileage-rates'],
  ssa: ['Social Security: this year\'s changes', 'https://www.ssa.gov/cola/'], ssaAge: ['Social Security: born in 1960 or later', 'https://www.ssa.gov/benefits/retirement/planner/1960.html'],
  office: ['IRS Publication 587: business use of your home', 'https://www.irs.gov/publications/p587'], investing: ['IRS Publication 550: investment income', 'https://www.irs.gov/publications/p550'],
  required: ['IRS Publication 590-B: taking money out', 'https://www.irs.gov/publications/p590b'], keep: ['IRS: how long to keep records', 'https://www.irs.gov/businesses/small-businesses-self-employed/how-long-should-i-keep-records'],
  calendar: ['IRS Publication 509: tax calendars', 'https://www.irs.gov/publications/p509'], file: ['IRS: file your taxes for free', 'https://www.irs.gov/file-your-taxes-for-free'],
  pin: ['IRS: get an identity protection PIN', 'https://www.irs.gov/identity-theft-fraud-scams/get-an-identity-protection-pin'],
};
/** Filing status, short: joint, separate, head, single. */
export const statusKey = (s) => ({ 'Married filing jointly': 'joint', 'Qualifying surviving spouse': 'joint', 'Married filing separately': 'separate', 'Head of household': 'head', Single: 'single' }[s] ?? 'single');
export const STATUSES = ['Married filing jointly', 'Married filing separately', 'Head of household', 'Single', 'Qualifying surviving spouse'];
const FULL = { joint: STATUSES[0], separate: STATUSES[1], head: STATUSES[2], single: STATUSES[3], other: 'Not filing jointly' };
/** The published IRS dates, moved for weekends and holidays, by tax year. A deadline saved in TaxDeadlines wins, so a date the IRS moves is followed. */
const CALENDAR = {
  2026: { 'estimated-q1': '2026-04-15', 'estimated-q2': '2026-06-15', 'estimated-q3': '2026-09-15', 'estimated-q4': '2027-01-15', return: '2027-04-15', 'extended-return': '2027-10-15', 'wage-forms': '2027-02-01', 'broker-forms': '2027-02-16' },
  2027: { 'estimated-q1': '2027-04-15', 'estimated-q2': '2027-06-15', 'estimated-q3': '2027-09-15' },
};

const num = (v) => (v === null || v === undefined ? null : Number(v));
const checked = (d) => (d ? `Checked ${nice(d, { short: true })}` : 'Not checked yet');
const src = (r) => (r ? { label: r.SourceName ?? 'No source saved', url: r.SourceURL, checked: r.CheckedDate } : null);
const memo = new WeakMap();
/** The table read once: rows by figure, then each year's figures. Read again after any change. */
function book(store) {
  const old = memo.get(store); if (old?.rev === store.rev) return old;
  const by = new Map(); for (const r of store.all('OfficialFigures')) { if (!by.has(r.FigureKey)) by.set(r.FigureKey, []); by.get(r.FigureKey).push(r); }
  const b = { rev: store.rev, rows: (k) => by.get(k) ?? [], years: [...new Set((by.get('standard-deduction') ?? []).map((r) => r.FigureYear))].sort((x, z) => x - z), made: new Map() };
  memo.set(store, b); return b;
}
/** One figure's row: the year, the filing status that fits best, and any other test. */
function find(b, key, year = null, st = null, test = null) {
  const l = b.rows(key).filter((r) => (r.FigureYear ?? null) === year && (!test || test(r)));
  return (st && l.find((r) => r.FilingStatus === FULL[st])) || (st !== 'joint' && l.find((r) => r.FilingStatus === FULL.other)) || l.find((r) => (r.FilingStatus ?? 'Any') === 'Any') || (st ? null : l[0]) || null;
}
const steps = (b, key, y, st) => { const l = b.rows(key).filter((r) => r.FigureYear === y && r.StepNumber); const mine = l.filter((r) => r.FilingStatus === FULL[st]); return (mine.length ? mine : l.filter((r) => r.FilingStatus === FULL.other)).sort((x, z) => x.StepNumber - z.StepNumber); };

function year(store, b, y) {
  const row = (k, st, test) => find(b, k, y, st, test); const n = (k, st, test) => num(row(k, st, test)?.Value); const from = (k, st) => num(row(k, st)?.RangeFrom);
  const each = (l, f) => Object.fromEntries(l.map((k) => [k, f(k)])); const four = ['joint', 'separate', 'head', 'single']; const two = ['joint', 'other'];
  const range = (k, st, test) => { const r = row(k, st, test); return r && r.RangeFrom !== null ? [num(r.RangeFrom), num(r.RangeTo)] : null; };
  const tops = (k, st) => steps(b, k, y, st).map((r) => num(r.RangeTo)).filter((x) => x !== null); const counts = [0, 1, 2, 3]; const child = (c) => (r) => r.ForChildren === c;
  const has = (k, st) => n(k, st) !== null; const shrink = (k, st) => ({ most: n(k, st), start: from(k, st) }); const cal = CALENDAR[y] ?? {}; const mine = store.where('TaxDeadlines', (d) => d.TaxYear === y && d.DueDate);
  const day = (k) => mine.find((d) => String(d.DeadlineKey ?? '').replace(/^us-\d{4}-\d{2}-\d{2}-/, '') === k)?.DueDate ?? cal[k] ?? null; const lim = (k, test) => n(k, null, test); const work = /^You have/; const mate = /^Only your spouse/;
  const other = 'single'; const saver = steps(b, 'savers-credit', y, 'joint').length ? { joint: tops('savers-credit', 'joint'), head: tops('savers-credit', 'head'), other: tops('savers-credit', 'other') } : null;
  return {
    year: y, exact: true, source: src(row('income-tax-bracket', 'joint')), plans: src(row('work-plan-limit')), hsaSource: src(row('hsa-limit')), itemizeSource: src(row('state-tax-cap', 'joint')),
    brackets: each(four, (k) => tops('income-tax-bracket', k)), rates: steps(b, 'income-tax-bracket', y, 'joint').map((r) => num(r.Value)),
    standard: each(four, (k) => n('standard-deduction', k)), older: each(four, (k) => n('standard-deduction-extra', k)), dependentLeast: lim('standard-deduction-dependent-least'), dependentPlus: lim('standard-deduction-dependent-plus'),
    gains: each(four, (k) => tops('long-gains-bracket', k)), child: { each: lim('child-credit'), refundable: lim('child-credit-refundable'), other: lim('other-dependent-credit'), under: (row('child-credit')?.ToAge ?? 16) + 1, start: each(four, (k) => from('child-credit-shrinks', k)) },
    earned: { max: counts.map((c) => lim('earned-credit', child(c))), full: counts.map((c) => lim('earned-credit-full-at', child(c))), begins: each(two, (k) => counts.map((c) => range('earned-credit-shrinks', k === 'other' ? other : k, child(c))?.[0])), ends: each(two, (k) => counts.map((c) => range('earned-credit-shrinks', k === 'other' ? other : k, child(c))?.[1])), investing: lim('earned-credit-investing') },
    care: lim('care-credit-costs', child(1)) === null ? null : { most: [lim('care-credit-costs', child(1)), lim('care-credit-costs', child(2))], under: (row('care-credit-costs', null, child(1)).ToAge ?? 12) + 1 }, careSource: src(row('care-credit-costs')), benefitCare: lim('care-account-limit'),
    education: has('college-credit') ? { most: lim('college-credit'), refundable: lim('college-credit-refundable'), start: each(two, (k) => range('college-credit-shrinks', k === 'other' ? other : k)?.[0]), end: each(two, (k) => range('college-credit-shrinks', k === 'other' ? other : k)?.[1]), lifetime: lim('lifetime-learning-credit') } : null,
    student: { most: lim('student-loan-interest'), start: each(two, (k) => range('student-loan-interest-shrinks', k === 'other' ? other : k)?.[0]), end: each(two, (k) => range('student-loan-interest-shrinks', k === 'other' ? other : k)?.[1]) }, saver,
    qbi: { percent: lim('business-income-deduction'), limit: each(four, (k) => from('business-income-deduction-limit', k)), least: lim('business-income-deduction-least'), leastProfit: from('business-income-deduction-least') },
    extra: has('overtime-deduction', 'single') ? each(['overtime', 'tips', 'car', 'older'], (k) => { const key = { overtime: 'overtime-deduction', tips: 'tips-deduction', car: 'car-loan-deduction', older: 'senior-deduction' }[k]; const a = shrink(key, 'single'); const j = shrink(key, 'joint'); return { most: a.most, joint: j.most, start: a.start, startJoint: j.start }; }) : null,
    itemize: has('state-tax-cap', 'joint') ? { stateTax: n('state-tax-cap', 'joint'), stateTaxSeparate: n('state-tax-cap', 'separate'), stateTaxStart: from('state-tax-cap', 'joint'), medicalFloor: lim('medical-floor'), givingFloor: lim('giving-floor'), cashGiving: n('cash-gifts-without-itemizing', 'single'), cashGivingJoint: n('cash-gifts-without-itemizing', 'joint') } : null,
    writeOff: lim('equipment-write-off'), gift: lim('gift-tax-yearly'), dependentIncome: lim('dependent-income'), educator: lim('educator-expenses'), healthFsa: lim('health-fsa-limit'), bondCollege: each(two, (k) => range('college-bond-shrinks', k === 'other' ? other : k)),
    socialSecurity: { base: lim('social-security-wage-base'), credit: lim('social-security-credit'), early: lim('social-security-earnings-early'), fullYear: lim('social-security-earnings-full-year') }, ssaSource: src(row('social-security-earnings-early')),
    limits: { plan: lim('work-plan-limit'), planOlder: lim('work-plan-catch-up'), plan60: lim('work-plan-catch-up-60'), all: lim('work-plan-all-sources'), ira: lim('ira-limit'), iraOlder: lim('ira-catch-up'), simple: lim('simple-plan-limit'), simpleOlder: lim('simple-plan-catch-up'), hsaSelf: lim('hsa-limit', (r) => /one person/.test(r.AppliesTo)), hsaFamily: lim('hsa-limit', (r) => /Family/.test(r.AppliesTo)), hsaOlder: lim('hsa-catch-up'),
      roth: each(two, (k) => range('roth-ira-shrinks', k === 'other' ? other : k)), iraCovered: each(two, (k) => range('ira-deduction-shrinks', k === 'other' ? other : k, (r) => work.test(r.AppliesTo))), iraSpouse: range('ira-deduction-shrinks', 'joint', (r) => mate.test(r.AppliesTo)) },
    medicare: { partB: lim('medicare-part-b-premium'), partBDeductible: lim('medicare-part-b-deductible'), source: src(row('medicare-part-b-premium')) },
    estimated: [1, 2, 3, 4].map((q) => day(`estimated-q${q}`)), due: day('return'), extended: day('extended-return'), wagesBy: day('wage-forms'), brokerBy: day('broker-forms'),
  };
}
/** The figures for a year. When that year isn't in the table, the nearest one, with exact false so the tool says which year it used. */
export function figures(store, wantYear) {
  const b = book(store); const y = Number(wantYear); if (!b.years.length) throw new Error('The official figures are missing. Update Seymour to bring them back.');
  const use = b.years.includes(y) ? y : y > b.years.at(-1) ? b.years.at(-1) : b.years[0]; if (!b.made.has(use)) b.made.set(use, year(store, b, use)); const f = b.made.get(use); return use === y ? f : { ...f, exact: false };
}
/** Rules that hold until a law changes them: self-employment tax, the home office, prepaying, losses, gifts, required withdrawals and Social Security by age. */
export function rules(store) {
  const b = book(store); if (b.rules) return b.rules; const n = (k, st, test) => num(find(b, k, null, st, test)?.Value); const table = (k, re) => Object.fromEntries(b.rows(k).filter((r) => !re || re.test(r.AppliesTo)).map((r) => [r.FromAge, num(r.Value)]));
  return (b.rules = {
    office: { perFoot: n('home-office-rate'), most: n('home-office-most') }, self: { share: n('self-employment-share') / 100, social: n('self-employment-social-security'), medicare: n('self-employment-medicare'), least: n('self-employment-least') },
    safe: { thisYear: n('safe-prepay-this-year'), lastYear: n('safe-prepay-last-year'), lastYearHigh: n('safe-prepay-last-year-high'), high: num(find(b, 'safe-prepay-last-year-high')?.RangeFrom), small: n('no-penalty-under') },
    loss: { most: n('capital-loss-limit', 'single'), separate: n('capital-loss-limit', 'separate') }, divisor: table('required-withdrawal-divisor'), claim: { own: table('social-security-claim-percent', /^Your own/), spouse: table('social-security-claim-percent', /^Spouse/) },
    gifts: { letter: n('gift-letter-from'), back: n('gift-back-statement-from'), form: n('goods-form-from'), appraisal: n('goods-appraisal-from'), source: src(find(b, 'gift-letter-from')) }, divisorRow: (age) => find(b, 'required-withdrawal-divisor', null, null, (r) => r.FromAge === Math.min(100, age)),
  });
}
/** The first year of required withdrawals is the year someone turns 73, by the law in effect. */
export const REQUIRED_AGE = 73;
/** Cents a mile for a purpose on a day, or null when no rate is published. */
export const mileRate = (store, purpose, day) => num(book(store).rows('mileage-rate').find((r) => r.AppliesTo === purpose && day >= r.FromDate && day <= r.UntilDate)?.Value);
/** Each stretch of a year with its mileage rates, oldest first. */
export function mileRates(store, y) {
  const by = new Map(); for (const r of book(store).rows('mileage-rate').filter((x) => x.FromDate?.startsWith(String(y)))) { if (!by.has(r.FromDate)) by.set(r.FromDate, { from: r.FromDate, until: r.UntilDate, source: src(r) }); by.get(r.FromDate)[r.AppliesTo] = num(r.Value); }
  return [...by.values()].sort((a, b) => (a.from < b.from ? -1 : 1));
}
/** A link to an official page: a page name above, or the source of a figure. */
export const link = (k) => (typeof k === 'string' ? { label: PAGES[k][0], url: PAGES[k][1] } : { label: k.label, url: k.url });
/** "IRS Rev. Proc. 2025-32: figures for 2026. Checked Dec 24, 2026" */
export const sourceNote = (k) => (typeof k === 'string' ? PAGES[k][0] : `${k.label}. ${checked(k.checked)}`);
/** "2026 figures from IRS Rev. Proc. 2025-32" for the note under an answer. */
export const from = (f, k = f.source) => `${f.year} figures from ${k.label.split(':')[0]}`;
export const yearsKnown = (store) => book(store).years;
