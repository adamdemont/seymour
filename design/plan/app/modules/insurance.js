// The working parts of the Insurance tools: yearly cost, cards, limits, who is covered and what a life change touches. Not a module.
import { addTo, clock, daysBetween, nice, today } from '../core/dates.js';
import { day, numOr, PER_YEAR, plural, r2, sum, usd, usd0 } from '../core/finance.js';
import { figures } from '../core/taxfigures.js';
import { whose } from '../core/names.js';
import { list, meId, name, years } from './health.js';

const FREQ = { Monthly: 12, Quarterly: 4, 'Twice a year': 2, Yearly: 1, 'One-time': 0 };
export const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const pol = (s, id) => s.get('InsurancePolicies', id);
export const org = (s, id) => s.get('Organizations', id)?.Name ?? null;
export const live = (s) => s.where('InsurancePolicies', { Status: 'Active' });
export const HOMEP = ['Homeowners', 'Condo', 'Mobile home', 'Renters'];
export const CARP = ['Auto', 'Motorcycle'];
/** Me, a partner and the children. */
export const household = (s) => { const me = meId(s); return [me, ...['Spouse', 'Partner', 'Child'].flatMap((k) => s.where('PersonRelationships', { PersonID: me, RelationshipType: k }).map((r) => r.RelatedPersonID))]; };
/** Paychecks in a year for the job a plan comes through. */
const checks = (s, jobId) => PER_YEAR[s.where('IncomeSources', (i) => i.PersonOrganizationID === jobId && !i.EndDate)[0]?.Frequency] || 26;
export const timesAYear = (p) => FREQ[p.PremiumFrequency] ?? 12;
/** A premium as a yearly amount, for a policy or a quote. */
export const perYear = (s, x) => r2(numOr(x.Premium) * (x.PremiumFrequency === 'Per paycheck' ? checks(s, x.PersonOrganizationID) : timesAYear(x)) - numOr(x.TaxCreditAmount) * 12 + numOr(x.FeesAmount) + (x.InstallmentFee && x.PaidHow !== 'Paid in full' ? x.InstallmentFee * timesAYear(x) : 0));
export const peopleOn = (s, p, on = today()) => s.where('InsuredPeople', (i) => i.PolicyID === p.ID && (!i.CoverageStartDate || i.CoverageStartDate <= on) && (!i.CoverageEndDate || i.CoverageEndDate >= on));
export const isOurs = (s, p) => { const l = s.where('InsuredPeople', { PolicyID: p.ID }); const h = household(s); return !l.length || l.some((i) => h.includes(i.PersonID)); };
const termNow = (s, p, on = today()) => s.where('PolicyTerms', (t) => t.InsurancePolicyID === p.ID && t.StartDate <= on && (!t.EndDate || t.EndDate >= on))[0] ?? null;
/** The cover lines that count today: this policy period's, plus the ones tied to no period. */
export const linesNow = (s, p) => { const t = termNow(s, p); return s.where('PolicyCoverages', (c) => c.InsurancePolicyID === p.ID && (!c.PolicyTermID || !t || c.PolicyTermID === t.ID)); };
export const task = (Name, DueDate, p, more = {}) => ({ table: 'Tasks', set: { Name, ...(DueDate ? { DueDate } : {}), ModuleCode: 'D06', ...(p ? { EntityType: 'InsurancePolicies', EntityKey: p.Key } : {}), ...more } });

// ---------------------------------------------------------------- what we have
export function costs(v, { store: s, today: t }) {
  const all = live(s).map((p) => ({ p, y: perYear(s, p), ours: isOurs(s, p) })).sort((a, b) => b.y - a.y); if (!all.length) return { headline: 'Add your first policy to see what a year costs.' };
  const show = all.filter((x) => (v.who === 'Mom and others' ? !x.ours : v.who === 'Everyone' ? true : x.ours)); const tot = sum(show, (x) => x.y); const miss = show.filter((x) => !x.p.RenewalDate && !x.p.EndDate); const job = sum(show.filter((x) => x.p.EmployerPaysAmount), (x) => x.p.EmployerPaysAmount * checks(s, x.p.PersonOrganizationID));
  const next = show.filter((x) => x.p.RenewalDate && x.p.RenewalDate >= t).sort((a, b) => cmp(a.p.RenewalDate, b.p.RenewalDate));
  return { headline: `${usd0(tot)} a year`, lines: [{ label: 'A month', value: usd0(tot / 12), note: `${plural(show.length, 'policy', 'policies')}, each payment schedule turned into twelve months` }, ...(job ? [{ label: 'The job pays on top', value: `${usd0(job)} a year` }] : []), ...(next[0] ? [{ label: 'Next to renew', value: day(next[0].p.RenewalDate), note: next[0].p.Name }] : [])],
    table: { cols: ['Policy', 'Company', 'A year', 'Paid', 'Renews'], rows: show.map((x) => [x.p.Name, org(s, x.p.ProviderOrganizationID) ?? '', usd(x.y), x.p.PaidHow ?? 'Not set', x.p.RenewalDate ? day(x.p.RenewalDate) : x.p.EndDate ? `Ends ${day(x.p.EndDate)}` : 'Not known']) },
    chart: { kind: 'bar', money: true, items: show.slice(0, 8).map((x) => ({ label: x.p.Name, value: x.y })) }, warn: miss.length ? `No renewal date for ${list(miss.map((x) => x.p.Name))}. Look on the first page of the policy.` : null };
}
export function card(v, { store: s, today: t }) {
  const c = s.get('InsuranceCards', v.card); if (!c) return { headline: 'Pick a card.' };
  const p = pol(s, c.InsurancePolicyID); const old = c.ExpirationDate && c.ExpirationDate < t; const files = [c.FrontAttachmentID && 'front', c.BackAttachmentID && 'back'].filter(Boolean); const l4 = String(v.last4 ?? '').trim(); const bad = l4.length > 4; const from = v.from ?? t;
  const row = (label, value, note) => (value ? [{ label, value, note }] : []); const copy = Object.fromEntries(['InsurancePolicyID', 'PersonID', 'VehicleID', 'CardType', 'GroupLastFour', 'PharmacyBIN', 'PharmacyPCN', 'PharmacyGroup', 'ProviderPhone'].map((k) => [k, c[k]]));
  return { headline: `${p.Name}${c.PersonID ? `, ${name(s, c.PersonID)}` : c.VehicleID ? `, ${s.title('Vehicles', s.get('Vehicles', c.VehicleID))}` : ''}`, warn: bad ? 'Type only the last four characters, never the whole number.' : old ? `This card ran out on ${nice(c.ExpirationDate)}. Ask the company for the new one before you drive.` : null,
    lines: [...row('Company', org(s, p.ProviderOrganizationID)), ...row('Member number ends in', c.MemberLastFour), ...row('Group number ends in', c.GroupLastFour), ...row('Pharmacy BIN', c.PharmacyBIN, 'The pharmacy asks for this and the next two'), ...row('Pharmacy PCN', c.PharmacyPCN), ...row('Pharmacy group', c.PharmacyGroup), ...row('Call the plan', p.MemberPhone ?? c.ProviderPhone), ...row('Claims', p.ClaimsPhone), ...row('Roadside help', p.RoadsidePhone), ...row('Nurse line', p.NurseLinePhone), ...row('Good until', c.ExpirationDate ? nice(c.ExpirationDate) : null), { label: 'Pictures', value: files.length ? `${list(files)} saved` : 'None yet', note: files.length ? null : 'Open the card and add a photo of each side' }],
    ...(l4 && !bad ? { save: { label: 'Save the new card, keep the old one', rows: [{ table: 'InsuranceCards', id: c.ID, set: { ReplacedDate: from, IsOnPhone: false } }, { table: 'InsuranceCards', set: { ...copy, MemberLastFour: l4, EffectiveDate: from } }] } } : {}) };
}

// ---------------------------------------------------------------- limits
/** One limit with what has gone toward it: the insurer's own number, plus statements for care after that day. */
export function used(s, l) {
  const replaced = new Set(s.all('BenefitStatements').map((b) => b.ReplacesStatementID).filter(Boolean)); const visits = l.LimitVisits !== null;
  const field = l.LimitType === 'Out-of-pocket maximum' ? (b) => numOr(b.DeductibleAmount) + numOr(b.CopayAmount) + numOr(b.CoinsuranceAmount) : /maximum|Allowance/.test(l.LimitType) ? (b) => numOr(b.PlanPaid) : (b) => numOr(b.DeductibleAmount);
  const later = visits ? [] : s.where('BenefitStatements', (b) => {
    const c = s.get('InsuranceClaims', b.InsuranceClaimID); const who = b.PersonID ?? c?.PersonID ?? (c?.PetID ? null : meId(s));
    if (replaced.has(b.ID) || (b.InsurancePolicyID ?? c?.InsurancePolicyID) !== l.InsurancePolicyID || !b.ServiceDate) return false;
    if (b.ServiceDate < l.PlanYearStartDate || (l.PlanYearEndDate && b.ServiceDate > l.PlanYearEndDate) || (l.StatedAsOfDate && b.ServiceDate <= l.StatedAsOfDate)) return false;
    if (l.NetworkSide === 'In network' && b.NetworkSide === 'Out of network') return false;
    return l.AppliesTo === 'Family' || (l.AppliesTo === 'Pet' ? c?.PetID === l.PetID : who === (l.PersonID ?? meId(s)));
  });
  const limit = visits ? l.LimitVisits : numOr(l.LimitAmount); const u = visits ? numOr(l.StatedUsedVisits) : r2(numOr(l.StatedUsedAmount) + sum(later, field)); const cap = Math.min(u, limit);
  return { l, visits, limit, used: cap, left: r2(limit - cap), added: later.length, met: limit > 0 && cap >= limit, who: l.AppliesTo === 'Family' ? 'Family' : l.PetID ? s.title('Pets', s.get('Pets', l.PetID)) : name(s, l.PersonID) };
}
export const planYears = ({ store: s }) => { const l = [...new Set(s.where('PlanYearLimits', (x) => numOr(x.StatedUsedAmount) > 0 || x.StatedUsedVisits || used(s, x).added).map((x) => x.PlanYearStartDate.slice(0, 4)))].sort().reverse(); return l.length ? l : [today().slice(0, 4)]; };
export function meter(v, { store: s, today: t }) {
  const y = String(v.year ?? planYears({ store: s })[0]); const l = s.where('PlanYearLimits', (x) => x.PlanYearStartDate.startsWith(y) && (!v.policy || x.InsurancePolicyID === v.policy)).map((x) => used(s, x)); if (!l.length) return { headline: 'No limits typed in for this plan and year yet.' };
  const val = (x, n) => (x.visits ? plural(n, 'visit') : usd(n)); const met = l.filter((x) => x.met && x.l.LimitType === 'Deductible'); const after = met.flatMap((x) => s.where('PolicyCoverages', (c) => c.InsurancePolicyID === x.l.InsurancePolicyID && c.AppliesAfterDeductible).map((c) => ({ x, c })));
  const dental = l.filter((x) => x.l.LimitType === 'Yearly benefit maximum' && x.l.CareType === 'Dental' && x.left > 0); const end = l.map((x) => x.l.PlanYearEndDate).filter(Boolean).sort()[0]; const oop = l.find((x) => x.l.LimitType === 'Out-of-pocket maximum'); const kind = (x) => `${x.l.CareType === 'All' ? '' : `${x.l.CareType.toLowerCase()} `}${x.l.LimitType.toLowerCase()}`;
  return { headline: met.length ? `${list([...new Set(met.map((x) => x.who))])} met the deductible` : `${val(l[0], l[0].left)} left for ${l[0].who}`,
    lines: [...after.map(({ x, c }) => ({ label: `${c.Coverage}, for ${x.who}`, value: c.Copay !== null ? `${usd0(c.Copay)} each` : `You pay ${numOr(c.CoinsurancePercent)}%`, note: 'Costs less now that the deductible is met' })), ...(oop ? [{ label: 'Until the plan pays everything', value: usd(oop.left), note: 'What is left of the family out-of-pocket limit, in network. Premiums do not count toward it' }] : []), ...(dental.length ? [{ label: 'Dental money not used yet', value: usd0(sum(dental, (x) => x.left)), note: `${list(dental.map((x) => `${x.who} ${usd0(x.left)}`))}. It does not roll over` }] : [])],
    chart: { kind: 'bar', items: l.filter((x) => x.limit).map((x) => ({ label: `${x.who}, ${kind(x)}, % used`, value: Math.round((x.used / x.limit) * 100) })) },
    table: { cols: ['Who', 'Limit', 'Used', 'Left', 'Counted from'], rows: l.map((x) => [x.who, `${val(x, x.limit)} ${kind(x)}`, val(x, x.used), val(x, x.left), `${x.l.StatedAsOfDate ? `Insurer, ${day(x.l.StatedAsOfDate)}` : plural(x.added, 'statement')}${x.added && x.l.StatedAsOfDate ? `, plus ${plural(x.added, 'statement')}` : ''}`]) },
    warn: end && end >= t && daysBetween(t, end) <= 90 && dental.length ? `The dental money starts over in ${plural(daysBetween(t, end) + 1, 'day')}. Book the cleanings and fillings you were putting off.` : null };
}

// ---------------------------------------------------------------- who is covered
const KINDS = { Health: ['Health', 'Medicare Advantage', 'Medicare Supplement'], Drugs: ['Medicare Part D'], Dental: ['Dental'], Vision: ['Vision'], Car: CARP, Life: ['Life', 'Final expense'], 'Lost pay': ['Short-term disability', 'Long-term disability'] };
export const COVER = Object.keys(KINDS);
const family = (s) => { const me = meId(s); return [...new Set([...household(s), ...s.where('InsuredPeople', (i) => pol(s, i.PolicyID)?.Status === 'Active').map((i) => i.PersonID)])].filter(Boolean).sort((a, b) => (a === me ? -1 : b === me ? 1 : 0)); };
export const familyRows = ({ store: s }) => family(s).map((id) => ({ value: id, label: name(s, id) }));
/** The day cover ends for age, from the birthday and the plan's own rule. */
export function agesOff(s, i) {
  const b = s.get('People', i.PersonID)?.Birthdate; if (!b || b.length < 7 || !i.AgeOffAge) return i.CoverageEndDate ?? null;
  const d = `${Number(b.slice(0, 4)) + i.AgeOffAge}${b.slice(4)}`; const full = d.length === 7 ? `${d}-01` : d;
  return i.AgeOffRule === 'End of that year' ? `${full.slice(0, 4)}-12-31` : i.AgeOffRule === 'End of that month' ? addTo(addTo(`${full.slice(0, 7)}-01`, 1, 'month'), -1, 'day') : full;
}
export function grid(v, { store: s, today: t }) {
  const ids = family(s); const act = live(s); const holes = []; const no = (id, k) => s.one('GapChecks', { EntityType: 'People', EntityKey: s.get('People', id).Key, FieldName: `cover ${k}`, Status: 'Does not apply' });
  const cell = (id, k) => {
    const hit = act.filter((p) => KINDS[k].includes(p.PolicyType)).flatMap((p) => peopleOn(s, p, t).filter((i) => i.PersonID === id))[0]; if (hit) return hit.Role === 'Spouse or partner' ? 'Spouse' : hit.Role ?? 'Insured';
    if (no(id, k)) return 'Not needed'; const y = years(s, id); if ((k === 'Drugs' && y < 65) || (y >= 65 && k === 'Lost pay')) return k === 'Drugs' ? 'In health plan' : 'Not needed'; if (y < 15 && ['Car', 'Life', 'Lost pay'].includes(k) || (y < 18 && k === 'Lost pay')) return 'Not yet';
    holes.push([id, k]); return 'EMPTY';
  };
  const rows = COVER.map((k) => [k, ...ids.map((id) => cell(id, k))]); const off = s.where('InsuredPeople', (i) => i.AgeOffAge && pol(s, i.PolicyID)?.Status === 'Active').map((i) => ({ i, d: agesOff(s, i) })).filter((x) => x.d && x.d >= t).sort((a, b) => cmp(a.d, b.d));
  const pick = v.person && v.kind && holes.some(([a, b]) => a === v.person && b === v.kind); const next = off[0];
  return { headline: holes.length ? `${plural(holes.length, 'empty box', 'empty boxes')} to look at` : 'Every box has an answer', table: { cols: ['', ...ids.map((id) => name(s, id))], rows }, lines: off.map((x) => ({ label: `${name(s, x.i.PersonID)} ages off ${pol(s, x.i.PolicyID).Name}`, value: nice(x.d), note: `Turns ${x.i.AgeOffAge}. ${x.i.AgeOffRule === 'Not sure' ? 'Ask the plan: on the birthday, or at the end of that month?' : x.i.AgeOffRule ?? 'On the birthday'}` })),
    steps: next && daysBetween(t, next.d) <= 90 ? ['Ask the plan for the exact last day in writing.', 'Compare a job or school plan, the Marketplace and COBRA.', 'Losing cover opens a 60-day window at HealthCare.gov.'] : null, warn: v.person && v.kind && !pick ? `${name(s, v.person)} has no empty box for ${v.kind}.` : null,
    ...(pick ? { save: { label: `Mark ${v.kind} as not needed for ${name(s, v.person)}`, rows: [{ table: 'GapChecks', set: { EntityType: 'People', EntityKey: s.get('People', v.person).Key, FieldName: `cover ${v.kind}`, Question: `Does ${name(s, v.person)} need ${v.kind.toLowerCase()} cover?`, WhyText: 'Nobody is listed on a policy of this kind.', Status: 'Does not apply', FoundAt: clock.now(), AnsweredAt: clock.now() } }] } } : {}) };
}
export function tree(v, { store: s, today: t }) {
  const h = household(s); const rows = []; let two = 0; let n = 0; const rel = (id) => (id === meId(s) ? 'you' : (s.where('PersonRelationships', { PersonID: meId(s), RelatedPersonID: id })[0]?.RelationshipType ?? 'family').toLowerCase()); const order = { Primary: 'Pays first', Secondary: 'Pays second', 'Not sure': 'Ask which pays first' };
  for (const id of family(s)) {
    if ((v.show === 'Our home' && !h.includes(id)) || (v.show === 'Other relatives' && h.includes(id))) continue;
    const l = live(s).flatMap((p) => peopleOn(s, p, t).filter((i) => i.PersonID === id).map((i) => ({ p, i }))); const med = l.filter((x) => KINDS.Health.includes(x.p.PolicyType)); if (med.length > 1 || med.some((x) => x.i.OtherCoverageOrder === 'Secondary')) two++;
    rows.push([`${name(s, id)} (${rel(id)})`, l.length ? '' : 'No policy names this person', '', '']); for (const { p, i } of l) { n++; rows.push([`└ ${p.PolicyType}`, p.Name, i.Role ?? 'Insured', order[i.OtherCoverageOrder] ?? '']); }
  }
  if (v.show !== 'Other relatives') {
    const things = s.where('InsuredAssets', (a) => pol(s, a.PolicyID)?.Status === 'Active' && (!a.CoverageEndDate || a.CoverageEndDate >= t)); if (things.length) rows.push(['Pets, home and cars', '', '', '']);
    for (const a of things) { n++; const w = a.PetID ? s.title('Pets', s.get('Pets', a.PetID)) : a.VehicleID ? s.title('Vehicles', s.get('Vehicles', a.VehicleID)) : a.HomeID ? s.title('Homes', s.get('Homes', a.HomeID)) : a.Name ?? 'Item'; rows.push([`└ ${w}`, pol(s, a.PolicyID).Name, a.IsScheduled ? 'Listed by name' : 'Covered', a.InsuredValue ? usd0(a.InsuredValue) : '']); }
  }
  return { headline: `${plural(n, 'line')} of cover`, table: { cols: ['Who or what', 'Policy', 'Role', 'Note'], rows }, lines: two ? [{ label: 'With more than one health plan', value: String(two), note: 'Tell every office which one pays first, or both can refuse the bill' }] : [] };
}

// ---------------------------------------------------------------- when life changes
/** Life changes that have insurance steps, from the ready-made lists. */
const lifeLists = (s) => s.where('TaskTemplates', (x) => x.ModuleCode === 'D06' && x.TemplateKind === 'Life event' && x.IsActive !== 0).map((x) => ({ x, name: String(x.Name).replace(/: insurance$/i, '') }));
export const CHANGES = ({ store }) => lifeLists(store).map((l) => l.name);
/** The official window a change opens: its own rule, the one for family changes, or the one for losing job cover. */
const SAME = { 'New baby': 'Marriage', Divorce: 'Marriage', Retirement: 'Job loss' };
const ruleFor = (s, change) => s.where('EnrollmentRules', (r) => r.DaysAfter && r.ChangeType === change)[0] ?? s.where('EnrollmentRules', (r) => r.DaysAfter && r.ChangeType === SAME[change])[0] ?? null;
const says = (r) => `${r.SourceName}${r.CheckedDate ? `, checked ${day(r.CheckedDate)}` : '. Not checked yet'}`;
export function lifeChange(v, { store: s, today: t }) {
  const lists = lifeLists(s); const pick = lists.find((l) => l.name === v.change) ?? lists[0]; if (!pick) return { headline: 'No steps for life changes yet', steps: ['Tell every insurer what changed, and ask what they need.'] };
  const what = pick.name; const kind = pick.x.ForChangeType; const d = v.date && v.date.length === 10 ? v.date : t; const mine = live(s).filter((p) => isOurs(s, p)); const items = s.where('TaskTemplateItems', { TaskTemplateID: pick.x.ID }).sort((a, b) => numOr(a.SortOrder) - numOr(b.SortOrder)); const when = (i) => { try { return JSON.parse(i.AppliesWhen ?? '{}'); } catch { return {}; } }; const every = items.find((i) => when(i).hasPolicy);
  const l = mine.map((p) => ({ p, i: items.find((i) => when(i).policyType === p.PolicyType) ?? every })).filter((o) => o.i).map(({ p, i }) => ({ p, due: addTo(d, numOr(i.DueOffsetDays), 'days'), text: i.Name, more: i.Description })).sort((a, b) => cmp(a.due, b.due)); const rule = ruleFor(s, kind); const hire = kind === 'New job'; const days = rule?.DaysAfter ?? (hire ? 30 : null); const win = days ? addTo(d, days, 'days') : null; const ben = s.where('Beneficiaries', (b) => mine.some((p) => p.ID === b.InsurancePolicyID) && (!b.CheckedDate || daysBetween(b.CheckedDate, t) > 1095)); const soon = d > t; const type = kind === 'New driver' ? 'Other' : kind;
  return { headline: `${plural(l.length, 'policy', 'policies')} to update`, warn: win && win < t ? `The usual ${days} days have passed. Ask the plan anyway, today.` : null,
    lines: [...(win ? [{ label: 'The window may close', value: day(win), note: rule ? `${rule.WhatItAllows} ${says(rule)}. Confirm the date with the plan` : 'Many jobs give about 30 days. Ask yours for the exact day' }] : []), ...(ben.length ? [{ label: 'Beneficiaries not checked in years', value: String(ben.length), note: ben.map((b) => pol(s, b.InsurancePolicyID).Name).join(', ') }] : [])],
    table: { cols: ['Policy', 'What to do', 'By'], rows: l.map((x) => [x.p.Name, x.more ? `${x.text}. ${x.more}` : x.text, day(x.due)]) }, links: rule ? [{ label: rule.SourceName, url: rule.SourceURL }] : [],
    save: { label: `Make ${plural(l.length + (win ? 1 : 0), 'task')}`, rows: [{ table: 'LifeChanges', set: { ChangeType: type, Name: what, EventDate: d, StartedAt: clock.now(), Status: soon ? 'Planning' : 'Underway' } }, ...(win ? [{ table: 'EnrollmentPeriods', set: { EnrollmentType: rule?.EnrollmentType ?? 'New hire enrollment', EnrollmentRuleID: rule?.ID ?? null, StartDate: d, EndDate: win, DateSource: 'Worked out from an event', ReasonText: what, LifeChangeID: '@0', Status: soon ? 'Coming up' : 'Open' } }, task(`Choose cover before the window closes (${what.toLowerCase()})`, win, null)] : []), ...l.map((x) => task(l.some((q) => q !== x && q.text === x.text) ? `${x.p.Name}: ${x.text.charAt(0).toLowerCase()}${x.text.slice(1)}` : x.text, x.due, x.p, x.more ? { Description: x.more } : {}))] } };
}
export function windows(v, { store: s, today: t }) {
  const id = v.who ?? meId(s); const b = s.get('People', id)?.Birthdate; const y = Number(t.slice(0, 4)); if (!b || b.length < 7) return { headline: `Add ${whose(name(s, id))} birthday first. A month is enough.` };
  // Medicare treats a birthday on the 1st as the month before.
  const rule = (type, more = {}) => s.where('EnrollmentRules', { EnrollmentType: type, ...more })[0] ?? null; const R = { first: rule('Medicare first enrollment'), yearly: rule('Medicare yearly open enrollment'), late: rule('Medicare general enrollment'), swap: rule('Medicare Advantage open enrollment'), work: s.where('EnrollmentRules', (r) => r.OpenedBy === 'Losing job cover' && r.MonthsAfter)[0], gap: rule('Medigap open enrollment') }; const market = s.where('EnrollmentRules', (r) => r.EnrollmentType === 'Marketplace open enrollment' && r.ClosesDate).sort((p, q) => cmp(p.ClosesDate, q.ClosesDate)).filter((r) => r.ClosesDate >= t)[0] ?? null; const each = (r, yr) => (r?.OpensMonthDay ? `${day(`${yr}-${r.OpensMonthDay}`)} to ${day(`${yr}-${r.ClosesMonthDay}`)}` : 'Ask Medicare for the dates'); const wide = (r) => [r?.WhatItAllows, r && says(r)].filter(Boolean).join(' ');
  let m = `${Number(b.slice(0, 4)) + 65}-${b.slice(5, 7)}-01`; if (b.length === 10 && b.endsWith('-01')) m = addTo(m, -1, 'month');
  const from = addTo(m, -(R.first?.MonthsBefore ?? 3), 'month'); const until = addTo(addTo(m, (R.first?.MonthsAfter ?? 3) + 1, 'month'), -1, 'day'); const age = years(s, id); const past = until < t; const oe = t > `${y}-${R.yearly?.ClosesMonthDay ?? '12-07'}` ? y + 1 : y; const nextLate = t > `${y}-${R.late?.ClosesMonthDay ?? '03-31'}` ? y + 1 : y; const late = Math.floor(numOr(v.late) / 12); const partB = figures(s, y).medicare; const base = numOr(v.partb) || numOr(partB?.partB); const share = numOr(R.first?.PenaltyPercent, 10);
  return { headline: past ? `${name(s, id)} is past the first Medicare window` : `${name(s, id)}'s first Medicare window: ${nice(from.slice(0, 7))} to ${nice(until.slice(0, 7))}`,
    lines: [{ label: 'First Medicare window', value: `${day(from)} to ${day(until)}`, note: 'Three months before the month of turning 65, that month, and three after' }, { label: 'Medicare yearly choice', value: each(R.yearly, oe), note: wide(R.yearly) }, ...(age >= 65 ? [{ label: 'Late, or switching', value: each(R.late, nextLate), note: [R.late?.WhatItAllows, R.swap?.WhatItAllows].filter(Boolean).join(' ') }] : []), { label: 'Marketplace', value: market ? `${day(market.OpensDate)} to ${day(market.ClosesDate)}` : 'Dates not out yet', note: market ? `For ${market.ForCoverYear} cover. ${says(market)}. Some states have their own dates, so check yours` : 'See HealthCare.gov' }, { label: 'After job cover ends', value: plural(R.work?.MonthsAfter ?? 8, 'month'), note: [R.work?.WhatItAllows, R.work?.PenaltyText].filter(Boolean).join(' ') }, ...(numOr(v.late) > 0 ? [{ label: 'Part B penalty', value: late ? `${usd(r2((base * share * late) / 100))} a month` : 'None yet', note: late ? `${share}% for each full year late, ${plural(late, 'year')}, on ${usd(base)} a month. It usually lasts as long as you have Part B` : 'It starts at a full 12 months late' }] : [])],
    warn: v.job === 'Yes' ? 'With cover from a job you or a spouse work at now, Part B can often wait. Ask that plan if it pays first, and get the answer in writing.' : null, steps: [`Talk to a free state counselor, who sells nothing: ${s.where('HelpLines', (h) => /shiphelp/.test(h.WebsiteURL ?? ''))[0]?.Phone ?? '1-877-839-2675'}.`, 'Check that next year\'s plan covers the medicines you take now.', 'Keep every letter that calls drug cover "creditable". It proves there was no gap.'], links: [{ label: 'Find a free Medicare counselor (SHIP)', url: 'https://www.shiphelp.org' }, { label: 'Medicare.gov: get started', url: 'https://www.medicare.gov/basics/get-started-with-medicare' }, { label: 'HealthCare.gov: dates and deadlines', url: 'https://www.healthcare.gov/quick-guide/dates-and-deadlines/' }],
    ...(!past ? { save: { label: 'Put the window on my dates', rows: [{ table: 'EnrollmentPeriods', set: { EnrollmentType: 'Medicare first enrollment', PersonID: id === meId(s) ? null : id, StartDate: from, EndDate: until, DateSource: 'Worked out from a birthday', EnrollmentRuleID: R.first?.ID ?? null, PenaltyNote: R.first?.PenaltyText ?? 'A late Part B start can add a penalty that lasts.', OfficialURL: R.first?.SourceURL ?? 'https://www.medicare.gov' } }] } } : {}) };
}
