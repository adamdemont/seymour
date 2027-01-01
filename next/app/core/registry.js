import { plainCase, recalled } from './official.js';
import { nice, isDayOnly, utcDay } from './dates.js';
import { isPlaceKey, placeName } from './places.js';
import { repeatWords } from './repeat.js';
// What a saved row adds to the shared registry: its name, its dates, its amounts and its search words.
// The app's one write function calls this for every row, in the same transaction, on every device. Pure: no database.
export function guessTitle(t) {
  for (const n of ['Name', 'Title', 'Text', 'Subject', 'Topic', 'Label', 'Description']) if (t.columns.some((c) => c.name === n)) return [n];
  const link = t.columns.find((c) => c.references && c.required);
  return link ? [link.name] : [];
}

const YEARLY = new Set(['Birthday', 'Anniversary']);
const TEXTY = /^(Name|Title|Description|Notes?|Content|Body|Summary|Text|Topic|Subject|Nickname|Brand|Reason|Outcome|Keywords|Symptoms|Ingredients|Instructions)$|(Name|Text|Notes)$/;
export const words = (s) => String(s).replace(/(Date|At|On)$/, '').replace(/([a-z])([A-Z])/g, '$1 $2');
const SMALL = new Set(['ID', 'URL', 'IMEI', 'VIN', 'GPA', 'HSA', 'FSA', 'PIN', 'IP', 'MRI', 'DNS', 'HOA', 'ISBN', 'APR', 'APY', 'AI', 'TV', 'PDF', 'GPS', 'RV', 'ZIP', 'EIN', 'NPI', 'UV']);
/** What a person sees above a field: the table's own @label, or the column name in plain words. */
export function fieldLabel(t, col) {
  if (t.meta?.labels?.[col]) return t.meta.labels[col];
  const c = t.columns.find((x) => x.name === col); let s = col;
  if (c?.references) s = s.replace(/ID$/, ''); else if (/EntityKey$/.test(s)) s = 'About';
  if (c?.type === 'BOOLEAN') s = s.replace(/^(Is|Has)(?=[A-Z])/, (m) => (m === 'Has' ? 'Has' : ''));
  s = s.replace(/(?<=[a-z])(Text|Key)$/, '');
  const w = s.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').split(' ');
  if (c?.type === 'DATETIME' && w.length > 1 && w.at(-1) === 'At') w.pop();
  if (c?.type === 'DATE' && w.length > 2 && w.at(-1) === 'Date') w.pop();
  return w.map((x, i) => (SMALL.has(x) ? x : i ? x.toLowerCase() : x)).join(' ').replace(/ url$/i, ' link').replace(/^URL$/, 'Web link');
}
const MONEYISH = /(Amount|Cost|Costs|Price|Total|Balance|Fee|Fees|Value|Paid|Pay|Limit|Deposit|Rent|Premium|Deductible|Budget|Salary|Wage|Wages|Income|Tax|Owed|Payment|Payments|Refund|Tip|Tips|Spent|Earned|Estimate|Received|Worth|Proceeds|Interest|Principal|Monthly|Yearly|YearToDate|Expenses|Earnings|Savings?|Spending|Bonus|Commission|HourlyRate|PayRate|NightlyRate|DefaultRate|CostBasis|Copay|OutOfPocketMax|Offer|Discount|Credits?|Withheld|TaxHeld|Fare|Deductions|Contribution|EmployerMatch|Hourly\d\d|HourlyMedian|AnnualMedian|Income\w*Replace)$|^(PriceAfter|NetPrice|PriceOnce|PriceWithout|PriceGuess|Amount(Min|Max|Due|Off|Awarded|FromWork|Claimed|Left|Given|Reported|Shown)$|CostToRun|Salary(Min|Max)$|Equity\w*PerYear$)/;
// Dollars whose names don't say so.
const DOLLARS = new Set(('BudgetManaged ExpectedCommissionPerYear ExpectedTipsPerHour PayAsked ExpectedTips EmployerHSAPerYear OtherPerksPerYear OwnCostsPerYear TypicalDebt LateFeePerDay RoundUpTo BoxOffice DinnerEach LowBalanceAlert LowBalanceAt MostYouOwe MinimumDue LateFeeCharged CarriedIn MatchLimitPerMonth MonthlyAdd BalanceAfter OldMonthlyEscrow PropertyTaxExpected InsuranceExpected OtherExpected InterestIfLate SpendNeeded DepositNeeded ExtraPerMonth CashForPart CostUsed DisallowedLoss ContributionPerPaycheck DollarCap LowestMonth Gross HealthInsurance Overtime ExtraPerPaycheck SelfEmploymentProfit InterestAndDividends CapitalGains Adjustments HomeWriteOff WrittenOffSoFar PremiumShare CostEach FullPriceEach FinalExpenses ChildrenEducation CareForOthers SavingsAvailable DeductibleApplied DeductibleRecovered UsualFoodPerWeek Subtotal MaximumOff DeductiblePart MaximumPerItem CashOutMinimum ValueReceivedBack TotalRevenue TotalPromised IncomeUsed MinimumGift MaximumPerYear VolunteerRatePerHour RaisedSoFar FeesKept AmountPerUnit MostTheyGive PayoutWithoutProof LowerPriceSeen RangeFrom RangeTo TotalRaised SmallDonors LargerDonors PoliticalCommittees PartyCommittees SelfFunded OtherReceipts CashOnHand Debts OutsideFor OutsideAgainst IncomeReported PaidBack GrossEarnings FineByRules YouOwe InsurancePays SpentPerDay ExpectedValueAdded MonthlyBaseCharge HelpPaysWeekly EmployerPaysUpTo CostPerDay CoversLowAppraisalUpTo KeepInSavings CostInTheirCurrency PointsFees LowestPriceSeen FeeAtAirport CostPerPerson TypicalCostPerPerson EmployerPays ValueBefore SavedPerDay MoneyIn MoneyOut Saved ReplacementCharge BuyAtOrBelow PriceAfterPromo LowestPay TargetPay').split(' '));
// Names that sound like dollars but count something else: a unit of its own, hours, packages, a score.
const COUNTED = new Set(('JobSeparations.LeaveHoursOwed Achievements.MetricValue SupportPlanGoals.StartingValue SupportPlanGoals.TargetValue SupportGoalProgress.Value StudySessions.ResultValue ChallengeEntries.Amount MatchStats.StatValue SportRatings.RatingValue LocalRuleNumbers.NumberValue MedicationFills.QuantityOwed DietRules.LimitAmount NutritionTargets.Amount NutrientGuidelines.Amount FitnessBests.Value HousingScenarios.UpkeepPercentYearly PropertyListings.IncomeTimesRent PetFoods.PackageAmount PetFoodBags.PackageAmount Goals.TargetValue Goals.CurrentValue Goals.StartValue GoalCheckIns.Value Habits.TapAmount HabitCheckIns.Amount HabitTaps.Amount DashboardCards.GoalValue StockVests.TaxHeld').split(' '));
// A few columns are dollars on one row and something else on the next; the row says which.
const BY_ROW = { 'Discounts.Value': (r) => /Fixed/.test(r.DiscountType ?? ''), 'FreelanceTerms.Rate': (r) => r.RateType !== 'Percent' };
// Amounts written in another country's money: the column that names the currency.
const ABROAD = { 'Reservations.CostInTheirCurrency': 'CurrencyCode', 'WorkExpenses.PaidAmount': 'PaidCurrencyCode', 'RecordCosts.PaidAmount': 'PaidCurrencyCode', 'Transactions.ForeignAmount': 'ForeignCurrencyCode', 'PassengerRights.Amount': 'AmountCurrencyCode', 'PassengerRights.MostAmount': 'AmountCurrencyCode' };
/** The currency of an amount that isn't in dollars, such as CAD; null when it is. */
export const abroad = (t, c, row) => { const v = row?.[ABROAD[`${t.name}.${c.name}`]]; return v && v !== 'USD' ? v : null; };
const NOTMONEY = /(^Points(?!Fees).*|Percent|Percentage|(?<!Hourly|Pay|Nightly|Default)Rate|Hours|Miles|Pounds|Gallons|Ounces|Score|Inches|Feet|Points|Quantity|Count|Days|Minutes|Number)$/;
/** Is this column dollars? Hours, weights and scores have two decimals too. With a row, a column whose meaning is on the row (20 percent or $20) is read from it. */
export const moneyColumn = (t, c, row = null) => {
  if (!/^DECIMAL\(\d+,2\)$/.test(c.type)) return false; const id = `${t.name}.${c.name}`; if (row && BY_ROW[id]) return BY_ROW[id](row); if (COUNTED.has(id)) return id.startsWith('Goals.') && /^(\$|dollars?\b|USD)/i.test(row?.Unit ?? '');
  return DOLLARS.has(c.name) || (!NOTMONEY.test(c.name) && (t.meta.money.some((m) => m.col === c.name) || MONEYISH.test(c.name)));
};
/** Words kept apart in a private passage never show: {{private:1}} reads as [private]. */
/** Nothing here is ever called safe. A list that has no warning says just that. */
const MILD = { SafetyLevel: { Safe: 'Not listed as harmful' }, TapWater: { 'Safe to drink': 'Most people drink it' }, BoilingDoes: { 'Makes it safe': 'Kills the germs' } };
export const neverSafe = (col, v) => MILD[col]?.[v] ?? v;
export const plainText = (x) => (typeof x === 'string' && /^(?:RRULE:)?FREQ=/.test(x) ? repeatWords(x) : typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x) ? `${Number(x.slice(0, 2)) % 12 || 12}${x.slice(2)} ${x < '12' ? 'AM' : 'PM'}` : typeof x === 'string' && x.includes('{{private:') ? x.replace(/\{\{private:[^}]*\}\}/g, '[private]') : typeof x === 'string' && /[^{]\{\{\p{Ll}[^{}:]*\}\}/u.test(x) ? x.replace(/\{\{\p{Ll}[^{}:]*\}\}/gu, '____') : x);
/** A day as stored text (1985, 1985-09, 1985-09-09) from a DATE or DATETIME value, in the person's own time zone. */
export function day(v, type, whole = false) {
  if (v === null || v === undefined || v === '') return null;
  if (type !== 'DATETIME') return String(v);
  if (whole) return utcDay(Number(v));
  const d = new Date(Number(v)); const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
/** A row's name. lookup(table, id) returns the linked row. */
/** A job named inside another record is known by the employer alone: "Serling Public Library", not the whole job title again. */
export const jobAt = (table, row, tables, lookup) => (table === 'PersonOrganizations' && row?.OrganizationID ? lookup('Organizations', row.OrganizationID)?.Name ?? null : null);
export function titleOf(t, row, tables, lookup, parts = null, depth = 0) {
  // Money with nobody named is called by what it was for, never by its date alone.
  if (t.name === 'Transactions' && !parts && !row.PayeeName && row.Notes) { const x = plainText(String(row.Notes)).split('\n')[0]; return `${x.length > 60 ? `${x.slice(0, 57).replace(/\s+\S*$/, '')}...` : x}${depth || !row.TransactionDate ? '' : `, ${nice(row.TransactionDate, { short: true })}`}`; }
  // A ride is where someone is going: "Elliott Castle to Home, Dec 25".
  if (t.name === 'Rides' && !parts) { const say = (...c) => { for (const n of c) { const x = row[n] ? titleOf(t, row, tables, lookup, [n], depth) : null; if (x) return x; } return null; }; const who = say('RiderPersonID'); const to = say('ToEstablishmentID', 'ToSavedPlaceID', 'ToText'); if (who && to) return `${who} to ${to}${row.PickupAt ? `, ${say('PickupAt')}` : ''}`; }
  // A recall names the part, then what is wrong with it when that is short: "Recall: steering. It may loosen."
  if (t.name === 'Recalls' && !parts && (row.Component || row.Summary)) { const say = (row.Component ? plainCase(String(row.Summary ?? '')) : String(row.Summary)).split(/(?<=[a-z)][.!?])\s/)[0].trim(); const part = row.Component ? recalled(row.Component) : ''; const why = say && !/\brecall(?:s|ed|ing)\b/i.test(say) && say.length <= 90 && !say.toLowerCase().includes(part.toLowerCase() || '\n') ? say.replace(/([^.!?])$/, '$1.') : ''; return part ? `Recall: ${part}${why ? `. ${why}` : ''}` : `Recall: ${say.length > 90 ? `${say.slice(0, 87).replace(/\s+\S*$/, '')}...` : say}`; }
  const got = (parts ?? t.meta.title ?? guessTitle(t)).map((n) => {
    if (/^['"]/.test(n)) return { x: n.slice(1, -1), said: true };
    const c = t.columns.find((x) => x.name === n); const v = row[n];
    if (!c || v === null || v === undefined || v === '') return null;
    if (n === 'Severity') return { x: v === 'Not sure' ? 'severity not known' : String(v).replace(/^./, (y) => y.toLowerCase()), apart: true }; // "Penicillin, life-threatening"
    if (!c.references) return c.type === 'DATETIME' || c.type === 'DATE' ? { x: nice(day(v, c.type, isDayOnly(t.name, n, row)), { short: true }), apart: true } : { x: isPlaceKey(v) ? placeName(v) : /^DECIMAL\(\d+,2\)$/.test(c.type) && /(Price|Amount|Cost|Rent|Balance|Fee|Total)$/.test(n) ? `${Number(v) < 0 ? '-' : ''}$${Math.abs(Number(v)).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(Number(v)) ? 0 : 2, maximumFractionDigits: 2 })}` : /^(INTEGER|DECIMAL|REAL)/.test(c.type) && /^(\w*Odometer|Mileage)$/.test(n) ? `${Number(v).toLocaleString('en-US')} miles` : plainText(String(v)) };
    const r = tables.get(c.references); const linked = depth < 3 && r ? lookup(c.references, v) : null; const x = linked && (jobAt(c.references, linked, tables, lookup) ?? titleOf(r, linked, tables, lookup, null, depth + 1));
    return x ? { x, apart: true } : null;
  }).filter((p) => p?.x).filter((p, i, l) => l.length === 1 || p.x !== 'Other');
  // Another record's name or a date stands apart with a comma: "The Obsolete Readers, Feb 3, 2027". A part already said is left out.
  let out = ''; let last = null;
  for (const p of got) { if (out && ` ${out.replaceAll(',', '')} `.toLowerCase().includes(` ${p.x} `.toLowerCase())) continue; out += out ? (!p.said && !last.said && (p.apart || last.apart) ? ', ' : ' ') + p.x : p.x; last = p; }
  out = out.trim();
  if (!out && !parts) for (const other of t.meta.titleElse ?? []) { const x = titleOf(t, row, tables, lookup, other, depth); if (x) return x; }
  return out || null;
}
/** A date stops needing you once the row says it's settled: paid, returned, canceled (the table's @done lines). */
const read = (t, row, path, tables, lookup) => {
  let v = row; let at = t;
  for (const p of path.split('.')) { if (typeof v !== 'object' || v === null) { v = at ? lookup(at.name, v) : null; if (!v) return null; } const c = at?.columns.find((x) => x.name === p); v = v[p]; at = c?.references ? tables.get(c.references) : null; }
  return v ?? null;
};
const meets = (d, t, row, tables, lookup) => { const v = read(t, row, d.col, tables, lookup); const yes = d.is ? d.is.includes(String(v)) : v !== null && v !== 0 && v !== ''; return d.not ? !yes : yes; };
export const isDone = (t, row, col, tables, lookup) => (t.meta.done ?? []).some((d) => (!d.dates || d.dates.includes(col)) && meets(d, t, row, tables, lookup));
const SETTLES = new Set(['Owed', 'OwedToYou', 'Planned']);
/** The bank payment behind one amount: the link its @paid line names (a deposit, a refund, the preparer), else the row's TransactionID. */
const payKey = (t, row, col, lookup) => { const id = t.meta.paid?.[col] ? row[t.meta.paid[col]] : row.TransactionID; return id ? lookup('Transactions', id)?.Key ?? null : null; };
export function registryRows(t, row, tables, lookup) {
  const record = {
    EntityType: t.name, EntityKey: row.Key, Title: titleOf(t, row, tables, lookup),
    Subtitle: t.meta.subtitle ? titleOf(t, row, tables, lookup, t.meta.subtitle) : null,
    ModuleCode: t.meta.home ?? null, IsPart: t.meta.partOf ? 1 : 0, IsMissing: 0,
    TrashedAt: row.TrashedAt ?? null, CreatedAt: row.CreatedAt ?? null, UpdatedAt: row.UpdatedAt ?? null,
  };
  const live = !row.TrashedAt; const type = (n) => t.columns.find((c) => c.name === n)?.type;
  const dates = !live ? [] : t.meta.dates.flatMap((d) => {
    const v = day(row[d.col], type(d.col), isDayOnly(t.name, d.col, row)); if (!v) return [];
    return [{ EntityType: t.name, EntityKey: row.Key, DateField: d.col, DateKind: d.kind, Label: d.label || fieldLabel(t, d.col), DateValue: v, MonthDay: YEARLY.has(d.kind) && v.length === 10 ? v.slice(5) : null, LeadDays: d.lead ?? null, IsDone: isDone(t, row, d.col, tables, lookup) ? 1 : 0, ModuleCode: t.meta.home ?? null }];
  });
  const money = !live ? [] : t.meta.money.flatMap((m) => (row[m.col] === null || row[m.col] === undefined || (m.if ?? []).some((c) => !meets(c, t, row, tables, lookup)) || (SETTLES.has(m.kind) && isDone(t, row, m.date, tables, lookup)) ? [] : [{ EntityType: t.name, EntityKey: row.Key, MoneyField: m.col, MoneyKind: m.kind, Amount: Number(row[m.col]), MoneyDate: m.date ? day(row[m.date], type(m.date)) : null, TransactionKey: payKey(t, row, m.col, lookup), ModuleCode: t.meta.home ?? null }]));
  const search = live && !t.meta.partOf ? { Title: record.Title, Body: t.columns.filter((c) => c.type === 'TEXT' && !c.options && TEXTY.test(c.name) && row[c.name]).map((c) => plainText(row[c.name])).join(' ') } : null;
  const part = live && t.meta.partOf ? `${record.Title ?? ''} ${t.columns.filter((c) => c.type === 'TEXT' && !c.options && (TEXTY.test(c.name) || c.name === 'Text') && row[c.name]).map((c) => plainText(row[c.name])).join(' ')}` : null;
  return { record, dates, money, search, part };
}
