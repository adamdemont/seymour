// Facts, guides and steps that live in the tables, with where each came from and when it was checked. Shared by Health and Home. Not a module.
import { addTo, asDay, daysBetween, nice } from '../core/dates.js';

const OWN = /seymour|draft|not yet compared|from memory/i;
/** "Checked Dec 24, 2026" or "Not checked yet". Never says checked without a day. */
export const checked = (r) => (r?.CheckedDate ? `Checked ${nice(r.CheckedDate, { short: true })}` : 'Not checked yet');
export const source = (r) => (!r ? 'No source yet' : !r.SourceName && !r.StatedBy ? checked(r) : OWN.test(r.SourceName ?? '') ? `Seymour's own wording. ${checked(r)}` : `${r.SourceName ?? r.StatedBy}. ${checked(r)}`);
/** One line saying where a list of rows came from, honest when only some of them were checked. */
export function sourceLine(rows, label = 'Where this comes from') {
  const l = [rows].flat().filter(Boolean); if (!l.length) return null; const names = [...new Set(l.map((r) => (OWN.test(r.SourceName ?? '') ? 'Seymour\'s own wording' : r.SourceName ?? r.StatedBy)).filter(Boolean))]; const no = l.filter((r) => !r.CheckedDate).length;
  const days = l.map((r) => r.CheckedDate).filter(Boolean).sort();
  return { label, value: no === l.length ? 'Not checked yet' : no ? `${no} of ${l.length} not checked yet` : `Checked ${nice(days[0], { short: true })}`, note: names.length ? names.slice(0, 3).join(', ') + (names.length > 3 ? ' and others' : '') : 'No source named' };
}
export function sourceLinks(rows, max = 3) { const seen = new Set(); const out = []; for (const r of [rows].flat()) if (r?.SourceURL && /^https:/.test(r.SourceURL) && !seen.has(r.SourceURL)) { seen.add(r.SourceURL); out.push({ label: OWN.test(r.SourceName ?? '') ? 'Official page to compare with' : r.SourceName ?? r.StatedBy ?? 'Official page', url: r.SourceURL }); } return out.slice(0, max); }

/** Rows of one parent in order. */
export const partsOf = (s, table, field, id) => s.where(table, { [field]: id }).sort((a, b) => (a.SortOrder ?? 999) - (b.SortOrder ?? 999));
export const linesIn = (t) => String(t ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
export const wordsIn = (t) => String(t ?? '').toLowerCase().split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
/** Does any of a row's own search words (MatchWords, SearchWords) appear in this text, as whole words? */
export const hits = (words, text) => { const q = ` ${String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `; return wordsIn(words).some((w) => { const x = w.replace(/[^a-z0-9]+/g, ' ').trim(); return x && (q.includes(` ${x} `) || q.includes(` ${x}s `)); }); };

// First aid
export const guides = (s, area) => s.where('FirstAidGuides', (g) => !area || g.BodyArea === area);
export const guideSteps = (s, g) => partsOf(s, 'FirstAidSteps', 'FirstAidGuideID', g.ID).map((x) => x.StepText);

// Official figures: one row a number. `figure` gives the newest one that holds today.
export const figure = (s, key, day = null) => s.where('OfficialFigures', (f) => f.FigureKey === key && (!day || ((!f.FromDate || f.FromDate <= day) && (!f.UntilDate || f.UntilDate >= day)))).sort((a, b) => ((b.FigureYear ?? 0) - (a.FigureYear ?? 0)) || (b.FromDate ?? '').localeCompare(a.FromDate ?? ''))[0] ?? null;
export const figureOr = (s, key, or) => figure(s, key)?.Value ?? or;

// Ready checks: tour checks, questions to ask, moving day and so on
export const checks = (s, kind, fits = () => true) => s.where('ReadyChecks', (c) => c.ListKind === kind && c.IsOn !== 0 && fits(c)).sort((a, b) => (a.SortOrder ?? 999) - (b.SortOrder ?? 999));

// Steps kept as task templates
export const stepsIn = (s, key) => { const t = typeof key === 'string' ? s.byKey('TaskTemplates', key) : key; return t ? partsOf(s, 'TaskTemplateItems', 'TaskTemplateID', t.ID) : []; };
export const templatesForChange = (s, change) => s.where('TaskTemplates', (t) => t.ForChangeType === change && t.IsActive !== 0);
/** Template steps as tasks to save, dated from a day. */
export const stepTasks = (items, day, code, more = {}) => items.map((i) => ({ table: 'Tasks', set: { Name: i.Name, ...(i.Description ? { Description: i.Description } : {}), DueDate: asDay(addTo(day, i.DueOffsetDays ?? 0, 'days')), Priority: i.Priority ?? 'Medium', ModuleCode: i.ModuleCode ?? code, ...(i.LinkURL ? { RelatedURL: i.LinkURL } : {}), ...more } }));
/** Does this step fit the household? Uses the step's own AppliesWhen words. */
export function applies(i, home = {}) { if (!i.AppliesWhen) return true; let w = i.AppliesWhen; try { w = typeof w === 'string' ? JSON.parse(w) : w; } catch { return true; } return Object.entries(w).every(([k, v]) => home[k] === undefined || home[k] === v); }

// Months are saved as names
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Does someone work that day? From their shift pattern, or Monday to Friday when there is none. */
export function worksOn(s, personId, day) {
  const p = s.where('ShiftPatterns', (x) => x.IsActive && x.PatternType === 'Work shifts' && (x.PersonID ?? s.me()?.ID ?? null) === (personId ?? s.me()?.ID ?? null) && x.StartDate <= day && (!x.EndDate || x.EndDate >= day))[0];
  const at = (d) => Date.UTC(...d.split('-').map((n, i) => (i === 1 ? n - 1 : Number(n)))) / 864e5;
  if (!p) return ![0, 6].includes(new Date(at(day) * 864e5).getUTCDay());
  const n = ((at(day) - at(p.StartDate)) % (p.CycleDays || 7)) + 1; return s.where('ShiftPatternDays', (r) => r.ShiftPatternID === p.ID && r.DayNumber === n && !r.IsOff).length > 0;
}
/** Does a row that says work days only, or days off only, fit that day? */
export const fitsWorkDay = (s, row, day) => !row.WorkDays || row.WorkDays === 'Any day' || worksOn(s, row.PersonID, day) === (row.WorkDays === 'Work days only');
const CLOSE = ['Mother', 'Father', 'Sister', 'Brother', 'Child'];
/** Weeks into a pregnancy, or null when there is none now. */
export const weeksAlong = (s, id, day) => { const me = s.me()?.ID ?? null; const p = s.where('Pregnancies', (x) => (x.PersonID ?? me) === (id ?? me) && x.Status === 'Expecting' && (x.DueDate || x.LastPeriodDate))[0]; return p ? Math.floor((p.DueDate ? 280 - daysBetween(day, p.DueDate) : daysBetween(p.LastPeriodDate, day)) / 7) : null; };
/** Does a published checkup or shot schedule fit someone? Age, sex, smoking, family history, conditions and pregnancy all count. */
export function guidelineFits(s, id, g, months, day) {
  const me = s.me()?.ID ?? null; const its = (r) => (r.PersonID ?? me) === (id ?? me); const hp = s.where('HealthProfiles', its)[0]; let from = g.FromAgeMonths ?? 0;
  if (g.ForFamilyCondition) { const l = s.where('FamilyHealthHistory', (f) => its(f) && f.ConditionGroup === g.ForFamilyCondition && CLOSE.includes(f.Relation)); if (!l.length) return false; const young = l.map((f) => f.AgeAtOnset).filter((n) => n > 0); if (g.FamilyEarlierYears && young.length) from = Math.min(from || 9999, (Math.min(...young) - g.FamilyEarlierYears) * 12); }
  if (g.ForConditionKind && !s.where('MedicalConditions', (c) => its(c) && !c.PetID && c.TrackerKind === g.ForConditionKind && !['Resolved', 'Ruled out'].includes(c.Status)).length) return false;
  if (g.FromPregnancyWeek || g.ToPregnancyWeek) { const w = weeksAlong(s, id, day); if (w === null || (g.FromPregnancyWeek && w < g.FromPregnancyWeek) || (g.ToPregnancyWeek && w > g.ToPregnancyWeek)) return false; }
  if (g.MinPackYears) { const packs = (Number(hp?.PacksPerDay) || 0) * (Number(hp?.TobaccoYears) || 0); if (!hp || hp.TobaccoUse === 'Never' || packs < g.MinPackYears) return false; if (g.QuitWithinYears && hp.TobaccoQuitDate && daysBetween(`${`${hp.TobaccoQuitDate}`.slice(0, 4)}-07-01`, day) / 365.25 > g.QuitWithinYears) return false; }
  if (g.AppliesToSex !== 'Everyone' && hp?.SexAtBirth && ['Female', 'Male'].includes(hp.SexAtBirth) && hp.SexAtBirth !== g.AppliesToSex) return false;
  return !(from && months < from) && !(g.ToAgeMonths && months > g.ToAgeMonths) && !(g.CatchUpToAgeMonths && months > g.CatchUpToAgeMonths);
}

// What to know about a kind of thing: usual life, where the label is, buying used, erasing first
/** The buying guide for a thing you own: by its appliance type, then the words in its name, then its category. */
export function guideFor(s, b) {
  if (!b) return null; const all = s.where('BuyingGuides', (g) => !g.IsTypedByMe).concat(s.where('BuyingGuides', (g) => g.IsTypedByMe)); const kind = s.where('Appliances', { BelongingID: b.ID })[0]?.ApplianceType; const text = `${b.Name ?? ''} ${b.CategoryText ?? ''}`;
  const near = { 'Heat pump': 'Furnace', Boiler: 'Furnace', HVAC: 'Furnace', Freezer: 'Refrigerator', Dryer: 'Washer', Dishwasher: 'Washer', 'CO alarm': 'Smoke alarm' };
  return (kind && all.find((g) => g.ApplianceType === kind)) || all.find((g) => hits(g.MatchWords, text) || hits(g.Name, text)) || (kind && all.find((g) => g.ApplianceType === near[kind])) || (b.Category && all.find((g) => g.BelongingCategory === b.Category && (!g.MatchWords || g.Name === b.Category))) || null;
}
/** Does the home have it? True when we don't know enough to say no. */
export function homeHas(s, h, what) {
  if (!what || !h) return true; const y = (v, l) => (v ? l.includes(v) : false);
  return { Yard: !!h.HasYard, Pool: !!h.HasPool, 'Gas service': h.HeatingFuel === 'Natural gas' || s.where('UtilityAccounts', (a) => a.HomeID === h.ID && a.UtilityType === 'Gas').length > 0, 'Septic tank': h.SewerType === 'Septic', 'Private well': h.WaterSource === 'Private well', Basement: h.FoundationType === 'Basement', 'Crawl space': h.FoundationType === 'Crawl space', 'Wood heat': h.HeatingFuel === 'Wood' || h.HeatingType === 'Wood or pellet', 'Central cooling': y(h.CoolingType, ['Central air', 'Heat pump']), 'Central heat': y(h.HeatingType, ['Furnace', 'Boiler', 'Heat pump']), 'Air ducts': h.HeatingType === 'Furnace' || h.CoolingType === 'Central air' }[what] ?? true;
}

const DAYS_FOR = { 'First two days': 1, 'First week': 5, 'First weeks': 14, 'First months': 45, Later: 120 };
/** Who to tell after a change, each with a day to do it by. Rows for another state are left out. */
export const whoToTell = (s, change, state = null) => s.where('WhoToTellGuides', (x) => x.ForChange === change && (!x.PlaceKey || x.PlaceKey === state)).map((x) => ({ x, days: x.DaysAfter ?? DAYS_FOR[x.Timing] ?? 30 })).sort((a, b) => a.days - b.days || (a.x.SortOrder ?? 999) - (b.x.SortOrder ?? 999));
/** What we know about the household, for steps that only fit some homes. */
export function household(s, home = null) {
  const h = home ?? s.where('Homes', { HomeUse: 'Main home' })[0] ?? null; const me = s.me()?.ID ?? null;
  return { hasChildren: s.where('FamilyMembers', (f) => f.IsChild && f.IsActive !== 0).length > 0, hasPets: s.where('Pets', (p) => !p.DeathDate && p.Status !== 'Rehomed').length > 0, hasPolicy: s.where('InsurancePolicies', (p) => p.Status === 'Active').length > 0, drives: s.where('PersonDocuments', (d) => (d.PersonID ?? me) === me && /driver/i.test(`${d.DocumentType ?? ''} ${d.Name ?? ''}`)).length > 0, ...(h?.Ownership ? { rentsHome: h.Ownership === 'Rent', ownsHome: h.Ownership !== 'Rent' } : {}) };
}
/** Steps a household needs: template items whose rule fits. A policy step needs that kind of policy. */
export const fitsHome = (s, i, house) => { if (!applies(i, house)) return false; let w = {}; try { w = typeof i.AppliesWhen === 'string' ? JSON.parse(i.AppliesWhen) : i.AppliesWhen ?? {}; } catch { w = {}; } return !w.policyType || s.where('InsurancePolicies', (p) => p.PolicyType === w.policyType && !['Canceled', 'Expired', 'Lapsed'].includes(p.Status)).length > 0; };
