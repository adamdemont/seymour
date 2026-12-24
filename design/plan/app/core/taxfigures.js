// Every tax figure Seymour uses, in one place, each with its year and its official source.
// Checked December 24, 2026 against the IRS, SSA and Department of Labor pages named in SOURCES. A figure not published yet is null, and tools say so.
export const CHECKED = '2026-12-24';
const pub = 'https://www.irs.gov/pub/irs-drop';
export const SOURCES = {
  tax2026: { label: 'IRS Rev. Proc. 2025-32: figures for 2026', url: `${pub}/rp-25-32.pdf` },
  tax2027: { label: 'IRS Rev. Proc. 2026-35: figures for 2027', url: `${pub}/rp-26-35.pdf` },
  plans2026: { label: 'IRS Notice 2025-67: retirement limits for 2026', url: `${pub}/n-25-67.pdf` },
  plans2027: { label: 'IRS Notice 2026-66: retirement limits for 2027', url: `${pub}/n-26-66.pdf` },
  hsa2026: { label: 'IRS Form 8889 instructions: HSA limits for 2026', url: 'https://www.irs.gov/instructions/i8889' },
  hsa2027: { label: 'IRS Rev. Proc. 2026-24: HSA limits for 2027', url: `${pub}/rp-26-24.pdf` },
  estimated: { label: 'IRS Form 1040-ES for 2026', url: 'https://www.irs.gov/forms-pubs/about-form-1040-es' },
  withholding: { label: 'IRS Publication 505: withholding and estimated tax', url: 'https://www.irs.gov/publications/p505' },
  care: { label: 'IRS Form 2441 instructions for 2026', url: 'https://www.irs.gov/instructions/i2441' },
  education: { label: 'IRS Form 8863 for 2026', url: 'https://www.irs.gov/forms-pubs/about-form-8863' },
  schedule1a: { label: 'IRS Schedule 1-A for 2026', url: 'https://www.irs.gov/forms-pubs/about-form-1040' },
  scheduleA: { label: 'IRS Schedule A instructions for 2026', url: 'https://www.irs.gov/instructions/i1040sca' },
  mileage: { label: 'IRS standard mileage rates', url: 'https://www.irs.gov/tax-professionals/standard-mileage-rates' },
  ssa: { label: 'Social Security changes for 2027', url: 'https://www.ssa.gov/news/en/cola/factsheets/2027.html' },
  ssaAge: { label: 'Social Security: born in 1960 or later', url: 'https://www.ssa.gov/benefits/retirement/planner/1960.html' },
  office: { label: 'IRS Publication 587: business use of your home', url: 'https://www.irs.gov/publications/p587' },
  investing: { label: 'IRS Publication 550: investment income', url: 'https://www.irs.gov/publications/p550' },
  required: { label: 'IRS Publication 590-B: taking money out', url: 'https://www.irs.gov/publications/p590b' },
  keep: { label: 'IRS: how long to keep records', url: 'https://www.irs.gov/businesses/small-businesses-self-employed/how-long-should-i-keep-records' },
  calendar: { label: 'IRS Publication 509: tax calendars', url: 'https://www.irs.gov/publications/p509' },
  file: { label: 'IRS: file your taxes for free', url: 'https://www.irs.gov/file-your-taxes-for-free' },
  pin: { label: 'IRS: get an identity protection PIN', url: 'https://www.irs.gov/identity-theft-fraud-scams/get-an-identity-protection-pin' },
};
/** Filing status, short: joint, separate, head, single. */
export const statusKey = (s) => ({ 'Married filing jointly': 'joint', 'Qualifying surviving spouse': 'joint', 'Married filing separately': 'separate', 'Head of household': 'head', Single: 'single' }[s] ?? 'single');
export const STATUSES = ['Married filing jointly', 'Married filing separately', 'Head of household', 'Single', 'Qualifying surviving spouse'];
export const RATES = [10, 12, 22, 24, 32, 35, 37];

export const FIGURES = {
  2026: {
    source: 'tax2026', plans: 'plans2026', hsaSource: 'hsa2026',
    brackets: { joint: [24800, 100800, 211400, 403550, 512450, 768700], head: [17700, 67450, 105700, 201750, 256200, 640600], single: [12400, 50400, 105700, 201775, 256225, 640600], separate: [12400, 50400, 105700, 201775, 256225, 384350] },
    standard: { joint: 32200, head: 24150, single: 16100, separate: 16100 }, older: { joint: 1650, separate: 1650, head: 2050, single: 2050 }, dependentLeast: 1350, dependentPlus: 450,
    gains: { joint: [98900, 613700], separate: [49450, 306850], head: [66200, 579600], single: [49450, 545500] },
    child: { each: 2200, refundable: 1700, other: 500, under: 17, start: { joint: 400000, separate: 200000, head: 200000, single: 200000 } },
    earned: { max: [664, 4427, 7316, 8231], full: [8680, 13020, 18290, 18290], begins: { joint: [18140, 31160, 31160, 31160], other: [10860, 23890, 23890, 23890] }, ends: { joint: [26820, 58863, 65899, 70244], other: [19540, 51593, 58629, 62974] }, investing: 12200 },
    care: { most: [3000, 6000], under: 13 }, benefitCare: 7500,
    education: { most: 2500, refundable: 40, start: { joint: 160000, other: 80000 }, end: { joint: 180000, other: 90000 }, lifetime: 2000 },
    student: { most: 2500, start: { joint: 175000, other: 85000 }, end: { joint: 205000, other: 100000 } },
    saver: { joint: [48500, 52500, 80500], head: [36375, 39375, 60375], other: [24250, 26250, 40250] },
    qbi: { percent: 20, limit: { joint: 403500, separate: 201775, head: 201750, single: 201750 }, least: 400, leastProfit: 1000 },
    extra: { overtime: { most: 12500, joint: 25000, start: 150000, startJoint: 300000 }, tips: { most: 25000, start: 150000, startJoint: 300000 }, car: { most: 10000, start: 100000, startJoint: 200000 }, older: { each: 6000, start: 75000, startJoint: 150000 } },
    itemize: { stateTax: 40400, stateTaxSeparate: 20200, stateTaxStart: 505000, medicalFloor: 7.5, givingFloor: 0.5, cashGiving: 1000, cashGivingJoint: 2000 },
    writeOff: 2500000, gift: 19000, dependentIncome: 5300, educator: 350, healthFsa: 3400, bondCollege: { joint: [152650, 182650], other: [101800, 116800] },
    socialSecurity: { base: 184500, credit: 1890, early: 24480, fullYear: 65160 },
    limits: { plan: 24500, planOlder: 8000, plan60: 11250, all: 72000, ira: 7500, iraOlder: 1100, simple: 17000, simpleOlder: 4000, hsaSelf: 4400, hsaFamily: 8750, hsaOlder: 1000, roth: { joint: [242000, 252000], other: [153000, 168000] }, iraCovered: { joint: [129000, 149000], other: [81000, 91000] }, iraSpouse: [242000, 252000] },
    estimated: ['2026-04-15', '2026-06-15', '2026-09-15', '2027-01-15'], due: '2027-04-15', extended: '2027-10-15', wagesBy: '2027-02-01', brokerBy: '2027-02-16',
  },
  2027: {
    source: 'tax2027', plans: 'plans2027', hsaSource: 'hsa2027',
    brackets: { joint: [25600, 104050, 218250, 416650, 529100, 793650], head: [18250, 69650, 109100, 208300, 264550, 661350], single: [12800, 52025, 109125, 208325, 264550, 661375], separate: [12800, 52025, 109125, 208325, 264550, 396825] },
    standard: { joint: 33200, head: 24925, single: 16600, separate: 16600 }, older: { joint: 1700, separate: 1700, head: 2100, single: 2100 }, dependentLeast: 1400, dependentPlus: 500,
    gains: { joint: [102100, 633600], separate: [51050, 316800], head: [68350, 598400], single: [51050, 563200] },
    child: { each: 2300, refundable: 1800, other: 500, under: 17, start: { joint: 400000, separate: 200000, head: 200000, single: 200000 } },
    earned: { max: [685, 4573, 7552, 8496], full: [8960, 13450, 18880, 18880], begins: { joint: [18730, 32170, 32170, 32170], other: [11210, 24660, 24660, 24660] }, ends: { joint: [27684, 60787, 68029, 72512], other: [20164, 53277, 60519, 65002] }, investing: 12600 },
    care: null, benefitCare: null, education: null,
    student: { most: 2500, start: { joint: 180000, other: 90000 }, end: { joint: 210000, other: 105000 } },
    saver: null, // from 2027 the Saver's Match takes its place
    qbi: { percent: 20, limit: { joint: 416600, separate: 208325, head: 208300, single: 208300 }, least: 415, leastProfit: 1030 },
    extra: null, itemize: null, writeOff: 2640000, gift: 20000, dependentIncome: 5500, educator: 350, healthFsa: 3500, bondCollege: { joint: [157600, 187600], other: [105100, 120100] },
    socialSecurity: { base: 192300, credit: 1970, early: 25560, fullYear: 67920 },
    limits: { plan: 25500, planOlder: 8500, plan60: 11750, all: 75000, ira: 7500, iraOlder: 1100, simple: 17500, simpleOlder: 4000, hsaSelf: 4500, hsaFamily: 9000, hsaOlder: 1000, roth: { joint: [250000, 260000], other: [158000, 173000] }, iraCovered: { joint: [133000, 153000], other: [83000, 93000] }, iraSpouse: [250000, 260000] },
    estimated: ['2027-04-15', '2027-06-15', '2027-09-15', null], due: null, extended: null, wagesBy: null, brokerBy: null,
  },
};
/** Cents a mile, by purpose, from a day on. Newest first. */
export const MILES = [
  { from: '2026-07-01', until: '2026-12-31', Business: 76, Medical: 23.5, Charity: 14 }, { from: '2026-01-01', until: '2026-06-30', Business: 72.5, Medical: 20.5, Charity: 14 },
  { from: '2025-01-01', until: '2025-12-31', Business: 70, Medical: 21, Charity: 14 }, { from: '2024-01-01', until: '2024-12-31', Business: 67, Medical: 21, Charity: 14 }, { from: '2023-01-01', until: '2023-12-31', Business: 65.5, Medical: 22, Charity: 14 },
];
export const OFFICE = { perFoot: 5, most: 300 }; // the simplified home office method
export const SELF = { share: 0.9235, social: 12.4, medicare: 2.9, least: 400 }; // self-employment tax
export const SAFE = { thisYear: 90, lastYear: 100, lastYearHigh: 110, high: 150000, small: 1000 }; // no penalty when you prepaid this much
export const LOSS = { most: 3000, separate: 1500 }; // capital losses against other income, a year
/** Uniform Lifetime Table: last year-end's balance divided by this is the least to take out. */
export const DIVISOR = { 72: 27.4, 73: 26.5, 74: 25.5, 75: 24.6, 76: 23.7, 77: 22.9, 78: 22, 79: 21.1, 80: 20.2, 81: 19.4, 82: 18.5, 83: 17.7, 84: 16.8, 85: 16, 86: 15.2, 87: 14.4, 88: 13.7, 89: 12.9, 90: 12.2, 91: 11.5, 92: 10.8, 93: 10.1, 94: 9.5, 95: 8.9, 96: 8.4, 97: 7.8, 98: 7.3, 99: 6.8, 100: 6.4 };
/** Social Security for people born in 1960 or later: percent of the full amount at each age. */
export const CLAIM = { own: { 62: 70, 63: 75, 64: 80, 65: 86.7, 66: 93.3, 67: 100 }, spouse: { 62: 32.5, 63: 35, 64: 37.5, 65: 41.7, 66: 45.8, 67: 50 } };

export const YEARS = Object.keys(FIGURES).map(Number);
/** The figures for a year. When that year isn't here, the nearest one, with exact false so the tool says which year it used. */
export function figures(year) { const y = Number(year); const use = YEARS.includes(y) ? y : y > Math.max(...YEARS) ? Math.max(...YEARS) : Math.min(...YEARS); return { ...FIGURES[use], year: use, exact: use === y }; }
export const link = (k) => ({ label: SOURCES[k].label, url: SOURCES[k].url });
/** Cents a mile for a purpose on a day, or null when no rate is published. */
export const mileRate = (purpose, day) => MILES.find((m) => day >= m.from && day <= m.until)?.[purpose] ?? null;
/** "2026 figures, IRS Rev. Proc. 2025-32" for the note under an answer. */
export const from = (f, k = f.source) => `${f.year} figures from ${SOURCES[k].label.split(':')[0]}`;
