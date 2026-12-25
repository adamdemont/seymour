// Work rules, holidays, leave steps and dates shared by the Career modules. The numbers live in WorkRules, LegalTimeLimits, JobHolidays and TimeOffSteps.
import { addTo, daysBetween, nice, today as now } from '../core/dates.js';
import { STATES, placeChain, placeName } from '../core/places.js';

const n0 = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
/** What a mile of driving costs or pays, in dollars, by the IRS business rate for that day. After the last known date it uses the newest one. */
const mileRow = (store, day) => { const l = store.where('OfficialFigures', (r) => r.FigureKey === 'mileage-rate' && r.AppliesTo === 'Business').sort((a, b) => (a.FromDate < b.FromDate ? 1 : -1)); return l.find((r) => day >= r.FromDate && day <= r.UntilDate) ?? l[0] ?? null; };
export const mileCost = (store, day = now()) => n0(mileRow(store, day)?.Value) / 100;
export const mileNote = (store, day = now()) => { const m = mileRow(store, day); return m ? `IRS business rate from ${nice(m.FromDate, { short: true })}. ${checked(m)}` : null; };
/** Where a fact comes from and when it was checked, honest when nobody has. */
export const checked = (r) => (r?.CheckedDate ? `Checked ${nice(r.CheckedDate, { short: true })}` : 'Not checked yet');
export const ruleNote = (r, extra = null) => [extra, r.AppliesTo, r.ExceptText && `Exception: ${r.ExceptText.charAt(0).toLowerCase()}${r.ExceptText.slice(1)}`, r.LawCited, checked(r)].filter(Boolean).map((x) => x.replace(/\.$/, '')).join('. ') + '.';
export const sources = (l) => [...new Map(l.filter((r) => r?.SourceURL).map((r) => [r.SourceURL, { label: `${r.Name}: the source`, url: r.SourceURL }])).values()];
/** The town of an address, when its rules differ from the state's. */
const townKey = (store, city, state) => (city ? store.where('PlaceNames', (p) => p.PlaceKind === 'City or town' && p.StateKey === state && (p.ShortName ?? p.Name).toLowerCase() === String(city).trim().toLowerCase())[0]?.PlaceKey ?? null : null);
/** Every place whose rules can cover a job, nearest first. */
export const jobPlaces = (store, j) => {
  const a = store.get('Addresses', store.get('Establishments', j?.EstablishmentID)?.AddressID ?? j?.AddressID); const key = j?.PlaceKey ?? a?.PostalCodeKey ?? a?.CountyKey ?? a?.StateKey ?? null; const chain = placeChain(key); const state = chain.find((k) => k.startsWith('state:')) ?? a?.StateKey;
  return [...new Set([townKey(store, a?.CityText ?? String(j?.Location ?? '').split(',')[0], state), ...chain, state, 'country:US'].filter(Boolean))];
};
export const jobState = (store, j) => jobPlaces(store, j).find((k) => k.startsWith('state:')) ?? null;
/** The state to open on: the first job's, then where you live. */
export const homeState = (store, j = null) => jobState(store, j) ?? (() => { const h = store.where('Homes', (x) => !x.MoveOutDate)[0]; return store.get('Addresses', h?.AddressID)?.StateKey ?? null; })();
export const stateOptions = STATES.map((s) => ({ value: s.key, label: s.name }));
/** Rules of these kinds in force that day, nearest place first. */
export const rulesFor = (store, types, places, day = now()) => { const t = [types].flat(); return store.where('WorkRules', (r) => t.includes(r.RuleType) && places.includes(r.PlaceKey) && (!r.EffectiveDate || r.EffectiveDate <= day) && (!r.EndDate || r.EndDate >= day)).sort((a, b) => places.indexOf(a.PlaceKey) - places.indexOf(b.PlaceKey) || (a.AppliesTo ? 1 : 0) - (b.AppliesTo ? 1 : 0)); };
/** When overtime starts: by the week and by the day, each from the nearest place that has a rule. */
export const overtimeFor = (store, places, day = now()) => { const get = (type, unit) => { const r = rulesFor(store, type, places, day).find((x) => x.StartsAfterUnit === unit && x.RuleNumber); return r ? { after: n0(r.StartsAfter), times: n0(r.RuleNumber), rule: r } : null; }; return { week: get('Overtime', 'Hours a week'), day: get('Overtime', 'Hours a day'), double: get('Double time', 'Hours a day') }; };
/** The rule that sets the last paycheck date, with the date worked out. */
export function finalPay(store, places, last, quit) {
  const want = quit ? 'Last paycheck if you quit' : 'Last paycheck if let go'; const l = rulesFor(store, ['Last paycheck if you quit', 'Last paycheck if let go'], places, last); if (!l.length) return null; const near = l.filter((r) => r.PlaceKey === l[0].PlaceKey);
  // Some states go by which half of the month the work was done in, whoever ended the job.
  const half = near.map((r) => [r, /(first|second) half of a month: due by the (\d+)/i.exec(r.AppliesTo ?? '')]).filter(([, m]) => m).find(([, m]) => (m[1].toLowerCase() === 'first') === (Number(last.slice(8, 10)) <= 15));
  if (half) return { rule: half[0], date: addTo(addTo(`${last.slice(0, 7)}-01`, 1, 'month'), Number(half[1][2]) - 1, 'days') };
  const r = near.find((x) => x.RuleType === want); if (!r) return null; const n = r.RuleNumber === null || r.RuleNumber === undefined ? null : r.RuleUnit === 'Hours' ? Math.ceil(n0(r.RuleNumber) / 24) : r.RuleUnit === 'Days' ? n0(r.RuleNumber) : null; return { rule: r, date: n === null ? null : addTo(last, n, 'days') };
}
/** Health coverage after a job: days to sign up, then days to make the first payment. */
export function coverageDates(store, from, signedUp = null) {
  const l = rulesFor(store, 'Health coverage after a job', ['country:US'], from).filter((r) => r.RuleUnit === 'Days'); const pay = l.find((r) => /payment/i.test(r.Name)); const sign = l.find((r) => r !== pay);
  return { sign, pay, signBy: sign ? addTo(from, n0(sign.RuleNumber), 'days') : null, payBy: pay && signedUp ? addTo(signedUp, n0(pay.RuleNumber), 'days') : null };
}
export const limitsFor = (store, topic, places) => store.where('LegalTimeLimits', (r) => r.LimitTopic === topic && places.includes(r.PlaceKey));
export const limitText = (r) => { const n = n0(r.LimitNumber); return `${n} ${String(r.LimitUnit).toLowerCase().replace(/s$/, '')}${n === 1 ? '' : 's'}`; };
/** Is this moment inside a job's holiday? Night shifts often start the evening before. */
export const holidayAt = (list, day, minute) => { const hm = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); }; return list.find((h) => { const from = h.StartsDayBefore ? addTo(h.HolidayDate, -1, 'days') : h.HolidayDate; const to = h.EndsDayAfter ? addTo(h.HolidayDate, 1, 'days') : h.HolidayDate; if (day < from || day > to) return false; if (day === from && h.FromTime && minute < hm(h.FromTime)) return false; if (day === to && h.UntilTime && minute >= hm(h.UntilTime)) return false; return true; }) ?? null; };
/** The leave step you are on that day, and the one after it. */
export const leaveSteps = (store, t, day = now()) => { const l = store.where('TimeOffSteps', (s) => s.TimeOffTypeID === t.ID && s.StartDate).sort((a, b) => (a.StartDate < b.StartDate ? -1 : 1)); return { now: l.filter((s) => s.StartDate <= day).at(-1) ?? null, next: l.find((s) => s.StartDate > day) ?? null, all: l }; };
/** Hours earned between two days, moving up a step on the day it starts. */
export const earnedBetween = (store, t, from, to, flat) => { const { all } = leaveSteps(store, t, to); if (to <= from) return 0; let sum = 0; let at = from; const cuts = [...all.filter((s) => s.StartDate > from && s.StartDate < to).map((s) => s.StartDate), to]; for (const c of cuts) { const s = all.filter((x) => x.StartDate <= at).at(-1); sum += ((n0(s?.HoursPerYear) || flat) * daysBetween(at, c)) / 365; at = c; } return sum; };
export { placeName };
const ages = (me, day) => (me?.Birthdate ? daysBetween(String(me.Birthdate).padEnd(10, '-01').slice(0, 10), day) / 365.25 : null); const WORK = ['Job', 'Gig or side work', 'Self-employment', 'Internship'];
const atWork = (store) => store.where('PersonOrganizations', (j) => WORK.includes(j.RoleKind) && (!j.EndDate || j.EndDate >= now())).length > 0;
/** False only for someone 62 or older when nobody in the library has a job now. */
export const notRetired = (store, me) => atWork(store) || (ages(me, now()) ?? 0) < 62;
/** Work contacts, talks and cards: not for a teen, and not once you are retired. */
export const networks = (store, me) => { const a = ages(me, now()); return a === null || (a >= 18 && notRetired(store, me)); };
/** Credits toward one license: the only place they are added up. Hours brought from the last cycle count, planned and refused ones don't. */
export function creditTotals(store, c) {
  const got = store.where('ContinuingCredits', { PersonCertificationID: c.ID }); const n = (l) => l.reduce((a, x) => a + (Number(x.Hours) || 0), 0); const good = (x) => ['Earned', 'Accepted'].includes(x.Status) && (x.IsCarriedOver || !c.CreditPeriodStartDate || (x.CompletedDate ?? '9') >= c.CreditPeriodStartDate); const req = store.where('CreditRequirements', { PersonCertificationID: c.ID }); const counted = got.filter(good); const plannedRows = got.filter((x) => x.Status === 'Planned');
  const need = Number(c.CEHoursRequired) || n(req.map((x) => ({ Hours: x.HoursRequired }))); const have = n(counted); const brought = counted.filter((x) => x.IsCarriedOver); const loose = n(counted.filter((x) => !req.some((r) => r.ID === x.CreditRequirementID)));
  return { need, have, left: Math.max(0, need - have), planned: n(plannedRows), brought: n(brought), refused: got.filter((x) => x.Status === 'Rejected'), loose, kinds: req.map((r) => { const h = n(counted.filter((x) => x.CreditRequirementID === r.ID)); const p = n(plannedRows.filter((x) => x.CreditRequirementID === r.ID)); const cap = r.HoursMostAllowed ? Math.min(h, Number(r.HoursMostAllowed)) : h; return { r, need: Number(r.HoursRequired) || 0, have: cap, planned: p, left: Math.max(0, (Number(r.HoursRequired) || 0) - cap) }; }) };
}
