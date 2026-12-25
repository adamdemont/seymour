// Two Medical tools that look across the family: what a plan year takes with it, and old medicine still in the house. Not a module.
import { addTo, daysBetween, fromDay, nice } from '../core/dates.js';
import { used } from './insurance.js';
import { lower, medName } from './med.js';
import { family, list, meId, mine, name, num, plural, sh, usd, who } from './health.js';

const DONE = ['Done', 'Canceled', 'Declined', 'Completed'];
/** Limits that end soon for one person: their own ones, and the family's. */
const ending = (s, id, day) => s.where('PlanYearLimits', (l) => !l.PetID && l.AppliesTo !== 'Pet' && l.PlanYearEndDate && l.PlanYearStartDate <= day && l.PlanYearEndDate >= day && (l.AppliesTo === 'Family' || (l.PersonID ?? meId(s)) === id)).map((l) => used(s, l));

const RESET = {
  key: 'before-the-reset', resultFirst: true, icon: 'calendar-clock', name: 'Before the plan year resets', about: 'What each person has already paid toward, what they would lose, and which waiting care it could go to.', features: ['F05-21', 'F05-09', 'F05-11'],
  fields: [{ ...who('Look closer at'), default: ({ store: s, today: d }) => family(s).find((id) => ending(s, id, d).some((u) => u.met && u.l.LimitType === 'Deductible' && u.l.AppliesTo !== 'Family')) ?? meId(s) }],
  run(v, { store: s, today: day }) {
    const all = s.where('PlanYearLimits', (l) => !l.PetID && l.AppliesTo !== 'Pet' && l.PlanYearEndDate && l.PlanYearEndDate >= day && l.PlanYearStartDate <= day);
    if (!all.length) return { headline: 'Add your plan\'s yearly limits first', steps: ['Open Insurance, then the plan, and copy the deductible and yearly maximum from its website. Dental and vision count too.'] };
    const end = all.map((l) => l.PlanYearEndDate).sort()[0]; const days = daysBetween(day, end); const id = v.who ?? meId(s);
    const rows = family(s).map((p) => { const u = ending(s, p, day); const ded = u.find((x) => x.l.LimitType === 'Deductible' && x.l.AppliesTo !== 'Family') ?? u.find((x) => x.l.LimitType === 'Deductible'); const den = u.find((x) => /Yearly benefit/.test(x.l.LimitType) && x.l.CareType === 'Dental'); return [name(s, p), !ded ? 'Not on file' : ded.met ? 'Met' : `${usd(ded.left)} to go${ded.l.AppliesTo === 'Family' ? ' (family)' : ''}`, !den ? 'Not on file' : `${usd(den.left)} left`]; });
    const u = ending(s, id, day); const met = u.find((x) => x.met && x.l.LimitType === 'Deductible'); const den = u.find((x) => /Yearly benefit/.test(x.l.LimitType) && x.l.CareType === 'Dental'); const nm = name(s, id);
    const care = s.where('PreventiveCare', (p) => mine(s, id)(p) && p.Status === 'Due' && p.NextDueDate && p.NextDueDate <= addTo(day, 60, 'days')).map((p) => ({ label: p.Name, value: 'Due', note: `${p.NextDueDate <= day ? 'Since' : 'On'} ${sh(p.NextDueDate)}.${s.get('CareGuidelines', p.CareGuidelineID)?.UsuallyFree ? ' Usually free in network, before or after the reset.' : ''}` }));
    const teeth = s.where('DentalTreatments', (t) => mine(s, id)(t) && !DONE.includes(t.Status) && t.ServiceClass !== 'Cosmetic' && num(t.Cost)).map((t) => ({ label: `${t.Procedure === 'Other' ? t.Notes ?? 'Dental work' : t.Procedure}, ${lower(t.Status)}`, value: usd(t.Cost), note: den && num(t.InsurancePays) ? `The plan might pay ${usd(Math.min(num(t.InsurancePays), den.left))} this year.` : 'Ask the plan what it would pay.' }));
    const refill = met ? s.where('PersonMedications', (m) => mine(s, id)(m) && m.Status === 'Active' && num(m.QuantityOnHand)).map((m) => medName(s, m)) : []; const plan = s.get('InsurancePolicies', (met ?? den ?? u[0])?.l.InsurancePolicyID);
    const lines = [...(met ? [{ label: `${nm}'s deductible`, value: 'Met', note: `Covered care usually costs only the copay or your percent until ${nice(end)}. After that it starts again at ${usd(met.limit)}.` }] : []), ...(den ? [{ label: `${nm}'s dental money`, value: `${usd(den.left)} left`, note: 'What is left does not carry over unless the plan says so.' }] : []), ...teeth, ...care, ...(refill.length ? [{ label: 'Refill before it resets', value: plural(refill.length, 'medicine'), note: `${list(refill)}. Ask if it is too early.` }] : [])];
    const phone = plan?.MemberPhone;
    return { headline: `${days ? `${plural(days, 'day')} left` : 'Last day'} in the plan year${met ? `. ${nm}'s deductible is met` : den && den.left ? `. ${nm} has ${usd(den.left)} of dental left` : ''}`, lines: lines.length ? lines : [{ label: nm, value: 'Nothing waiting', note: 'No overdue care, open dental work or met limit on file.' }], table: { cols: ['Who', 'Health deductible', 'Dental money'], rows }, warn: null,
      steps: ['Can\'t be seen in time? Ask to be on the cancellation list. The day of the visit is what counts, not the day you book or pay.', 'Two choices for the same tooth? Only one of them will count.', 'Never rush care you aren\'t sure about to use up a benefit.', 'These numbers come from what you copied and the plan\'s own statements. Ask the plan before you count on them.'],
      save: { label: 'Remind me to call tomorrow', rows: [{ table: 'Tasks', set: { Name: `Call about ${nm}'s benefits before ${sh(end)}`, Description: lines.slice(0, 5).map((l) => `${l.label}: ${l.value}`).join('\n'), DueDate: fromDay(addTo(day, 1, 'days')), LifeArea: 'Health', ModuleCode: 'F05', ...(phone ? { PhoneNumber: phone } : {}) } }] } };
  },
};

const SOURCE = { label: 'How and when to get rid of unused medicines (MedlinePlus), checked December 24, 2026', url: 'https://medlineplus.gov/ency/patientinstructions/000943.htm' };
const OLD = {
  key: 'old-medicine', resultFirst: true, icon: 'archive-x', name: 'Old medicine in the house', about: 'Bottles that expired or belong to a medicine someone stopped, where they are, and the safe way out.', features: ['F05-02', 'F05-35'],
  fields: [{ key: 'fill', label: 'It is out of the house', type: 'row', table: 'MedicationFills', rows: ({ store: s, today: d }) => oldOnes(s, d).map((x) => x.f), optional: true, default: () => null }, { key: 'how', label: 'How', type: 'select', options: ['Take-back site', 'Mail-back', 'Trash as label says'] }],
  run(v, { store: s, today: day }) {
    const l = oldOnes(s, day); if (!l.length) return { headline: 'No old medicine on file', steps: ['Check the bathroom, the kitchen, bags and the car. Add an expiration date to a fill and it shows here in time.'], links: [SOURCE] };
    const now = l.filter((x) => x.now); const pick = s.get('MedicationFills', v.fill);
    return { headline: now.length ? `${plural(now.length, 'bottle')} to clear out${l.length > now.length ? `, ${l.length - now.length} soon` : ''}` : `Nothing yet. ${plural(l.length, 'bottle')} soon`, lines: l.map((x) => ({ label: `${medName(s, x.pm)}, ${name(s, x.pm.PersonID)}`, value: x.why, note: x.f.KeptAtText ?? 'Nobody wrote down where it is.' })),
      steps: ['Best: a take-back box. Many pharmacies have one, and some towns hold take-back days.', 'Don\'t flush it unless the label says to. A few strong pain medicines do.', 'No box near you? Mix the pills, whole, with used coffee grounds or cat litter. Seal them in a bag and put it in the trash.', 'Scratch out the name and prescription number on the bottle.', 'A pen or inhaler is different. Ask the pharmacy, and keep the old one until the new one is in your hand.'], links: [SOURCE],
      save: pick ? { label: `${medName(s, s.get('PersonMedications', pick.PersonMedicationID))} is gone`, rows: [{ table: 'MedicationFills', id: pick.ID, set: { IsFinished: true, DisposedHow: v.how ?? 'Take-back site' } }] } : { label: 'Remind me on Saturday', rows: [{ table: 'Tasks', set: { Name: `Take ${plural(now.length || l.length, 'old medicine bottle')} to a take-back box`, Description: l.map((x) => `${medName(s, x.pm)}: ${x.f.KeptAtText ?? 'place not written down'}`).join('\n'), DueDate: fromDay(addTo(day, (6 - new Date(`${day}T12:00:00`).getDay()) || 7, 'days')), LifeArea: 'Health', ModuleCode: 'F05' } }] } };
  },
};
/** Fills still in the house that are expired, past their use-by after opening, or for a medicine nobody takes now. Soon means 30 days. */
function oldOnes(s, day) {
  const soon = addTo(day, 30, 'days'); const out = [];
  for (const f of s.where('MedicationFills', (x) => !x.IsFinished && !x.DisposedHow && (!x.FillStatus || x.FillStatus === 'Picked up'))) { const pm = s.get('PersonMedications', f.PersonMedicationID); if (!pm || pm.PetID) continue; const ends = [f.ExpirationDate, f.DiscardByDate].filter(Boolean).sort()[0]; const stopped = ['Stopped', 'Finished'].includes(pm.Status); if (!stopped && !(ends && ends <= soon)) continue; const gone = ends && ends < day; out.push({ f, pm, now: stopped || gone, why: [stopped ? 'Not taken any more' : null, gone ? `expired ${sh(ends)}` : ends && ends <= soon ? `use by ${sh(ends)}` : null].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()) }); }
  return out.sort((a, b) => Number(b.now) - Number(a.now));
}
/** Adds a condition under the name on the papers and the name you use. The federal list fills both in when asked. */
const CONDITION = {
  key: 'add-a-condition', icon: 'clipboard-plus', name: 'Add a condition', about: 'Type it the way you say it. The usual name and its code can come from a federal list.', features: ['F05-01'],
  fields: [who('Whose'), { key: 'name', label: 'Condition', type: 'text', help: 'Such as asthma, high blood pressure or bad knee.' }, { key: 'since', label: 'Found on or about', type: 'date', optional: true, default: () => null }],
  run(v, { store: s }) {
    const n = String(v.name ?? '').trim(); if (n.length < 3) return { headline: 'Type a condition', steps: ['Your own words are fine. The button looks up the name doctors use.'] }; const id = v.who ?? meId(s); const known = v.plain && [v.name, v.plain].includes(n); const have = s.where('MedicalConditions', (c) => mine(s, id)(c) && [c.Name, c.PlainName].some((x) => x && x.toLowerCase() === n.toLowerCase()))[0];
    if (have) return { headline: `${name(s, id)} already has that one`, lines: [{ label: have.Name, value: have.Status }] };
    return { headline: known && v.plain !== n ? `${n}, or ${v.plain.toLowerCase()}` : n, lines: [{ label: 'For', value: name(s, id) }, ...(known && v.code ? [{ label: 'Code doctors use (ICD-10)', value: v.code, note: 'Check it against a visit summary. The list gives the usual one, not yours.' }] : [])], steps: ['It is saved as "Checking" until you say a clinician confirmed it.', 'This keeps a name. It doesn\'t diagnose anything.'], links: [{ label: 'MedlinePlus: health topics', url: 'https://medlineplus.gov/healthtopics.html' }],
      save: { label: `Add it for ${name(s, id)}`, rows: [{ table: 'MedicalConditions', set: { PersonID: id === meId(s) ? null : id, Name: n, PlainName: known && v.plain !== n ? v.plain : null, CodeText: known ? v.code ?? null : null, ConditionType: 'Chronic', Status: 'Checking', DiagnosedDate: v.since || null } }] } };
  },
};
export const MORE = [RESET, OLD, CONDITION];
