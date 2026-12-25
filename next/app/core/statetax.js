// State income tax. A state whose own numbers are in OfficialFigures is worked out here. Any other state uses the rate you type. No amounts live here.
import * as F from './finance.js';
import { blank } from './budget.js';
import { statusKey } from './taxfigures.js';
import * as T from './tax.js';
import { homePlace, homeState, stateName } from '../modules/civic.js';
import { nice } from './dates.js';

const { r2, sum, numOr, usd0 } = F;
const HELP = { label: 'Find your state tax office (USA.gov)', url: 'https://www.usa.gov/state-taxes' };
const back = (n) => (n >= 0 ? `refund of about ${usd0(n)}` : `about ${usd0(-n)} to pay`);
/** One state's rows for a year, or its newest year. Null when the state isn't on file. */
export function stateFigures(store, place, y) {
  const all = store.where('OfficialFigures', (r) => r.PlaceKey === place && /^state-income-/.test(r.FigureKey)); if (!all.length) return null;
  const years = [...new Set(all.map((r) => r.FigureYear))].sort((a, b) => b - a); const use = years.includes(y) ? y : years[0]; const l = all.filter((r) => r.FigureYear === use); const steps = (k) => l.filter((r) => r.FigureKey === k).sort((a, b) => a.StepNumber - b.StepNumber);
  return { year: use, exact: use === y, tax: steps('state-income-tax-bracket'), exempt: steps('state-income-exemption'), joint: steps('state-income-joint-credit'), jointMost: numOr(l.find((r) => r.FigureKey === 'state-income-joint-credit-most')?.Value), base: numOr(l.find((r) => r.FigureKey === 'state-income-tax-base')?.Value), small: l.find((r) => r.FigureKey === 'state-income-exemption-credit'), business: l.find((r) => r.FigureKey === 'state-income-business-deduction' && (r.FilingStatus === 'Any')), businessApart: l.find((r) => r.FigureKey === 'state-income-business-deduction' && r.FilingStatus === 'Married filing separately'), source: l[0], draft: l.some((r) => r.Status === 'Announced') };
}
const stepAt = (l, x) => l.find((r) => x >= numOr(r.RangeFrom) && (blank(r.RangeTo) || x <= r.RangeTo));
/** What was held back or paid ahead for the state this year. */
const paidIn = (store, h, y) => { const ids = [h.me?.ID, h.mate?.ID].filter(Boolean); const held = r2(sum(h.jobs, (j) => j.state) + h.out.state); const ahead = r2(sum(store.where('EstimatedTaxPayments', (e) => e.TaxYear === y && e.Jurisdiction === 'State' && e.PaidDate && ids.includes(e.PersonID ?? h.me?.ID)), (e) => e.Amount)); return { held, ahead, all: r2(held + ahead) }; };
/** The state return from the federal one: income, less the state's own deductions and exemptions, times its rates, less its credits. */
export function stateWork(store, place, y, h, r) {
  const f = stateFigures(store, place, y); if (!f) return null; const paid = paidIn(store, h, y); const both = h.status === 'Married filing jointly'; const cap = statusKey(h.status) === 'separate' && f.businessApart ? f.businessApart : f.business;
  const own = r2(Math.min(numOr(cap?.Value), Math.max(0, r.profit - r.half))); const people = (both ? 2 : 1) + h.kids.length; const each = numOr(stepAt(f.exempt, r.agi)?.Value); const exempt = each * people; const taxable = r2(Math.max(0, r.agi - own - exempt)); const step = stepAt(f.tax, taxable); const rate = numOr(step?.Value); const before = rate ? r2(f.base + ((taxable - numOr(step.RangeFrom)) * rate) / 100) : 0;
  const net = Math.max(0, r2(r.agi - exempt)); const twenty = f.small && net < numOr(f.small.RangeTo) ? Math.min(before, people * numOr(f.small.Value)) : 0; const left = r2(before - twenty); const bothEarn = both && [h.me, h.mate].every((p) => sum(h.jobs.filter((j) => j.p?.ID === p?.ID), (j) => j.wages) >= 500); const pct = bothEarn ? numOr(stepAt(f.joint, net)?.Value) : 0; const joint = r2(Math.min(f.jointMost, (left * pct) / 100)); const tax = r2(left - joint);
  return { f, own, people, each, exempt, taxable, rate, before, twenty, joint, pct, tax, paid, refund: r2(paid.all - tax) };
}
/** One line for the federal estimate, so the other half is never forgotten. */
export function stateLine(store, y, h, r) {
  const place = homePlace(store) ? homeState(store) : null; const name = place ? stateName(place) : ''; const w = place ? stateWork(store, place, y, h, r) : null; const city = 'City and school district taxes are not counted in either.';
  if (w) return { label: `${name} return`, value: back(w.refund).replace(/^r/, 'R').replace(/^a/, 'A'), note: `Not part of the federal number. State return shows the work. ${city}` };
  const last = Math.max(0, ...store.where('TaxReturns', (q) => q.Jurisdiction === 'State' && q.TaxYear < y && !blank(q.RefundOrAmountOwed)).map((q) => q.TaxYear)); const q = last ? T.returnOf(store, last, 'State') : null;
  return { label: 'Your state is not in this number', value: '', note: `State return works it out from the rate you type.${q ? ` For ${last}, it ${q.RefundOrAmountOwed < 0 ? 'cost you' : 'paid back'} ${usd0(Math.abs(q.RefundOrAmountOwed))}.` : ''} ${city}` };
}
/** The states to pick from: yours first. */
export const stateChoice = (names, codes) => ({ key: 'state', label: 'State', type: 'select', options: () => names.map((n) => ({ value: `state:US-${codes[n]}`, label: n })), default: ({ store }) => homeState(store) });
export function stateTool(v, { store, today: t }) {
  const y = Number(v.year) || T.openYear(store, t); const place = v.state ?? homeState(store); const name = stateName(place); const { h, r } = T.estimate(store, y, t); const paid = paidIn(store, h, y); const typed = !blank(v.rate);
  if (!h.jobs.length && !h.side.length) return { headline: 'No pay to work from yet', steps: ['Add a job and one pay stub first. Then this starts from the same income as the federal estimate.'], links: [HELP] };
  const have = store.where('TaxReturns', (q) => q.TaxYear === y && q.Jurisdiction === 'State' && q.StateKey === place && (q.PersonID ?? h.me?.ID) === h.me?.ID)[0]; const due = store.where('TaxDeadlines', (q) => q.JurisdictionPlaceKey === place && q.TaxYear === y && /return/.test(q.DeadlineKey ?? ''))[0]?.DueDate ?? null;
  const save = have ? {} : { save: { label: `Add the ${name} return to my list`, rows: [{ table: 'TaxReturns', set: { TaxYear: y, Jurisdiction: 'State', StateKey: place, PlaceName: name, FilingStatus: h.status, Status: 'Not started', PersonID: h.me?.ID, SpousePersonID: h.mate?.ID ?? null, ...(due ? { DueDate: due } : {}) } }] } };
  const lived = { label: 'City and school taxes', value: '', note: 'Not counted here. Many places in Ohio and some other states have their own return.' }; const w = typed ? null : stateWork(store, place, y, h, r);
  if (w) {
    const src = w.f.source; const some = [w.f.exact ? null : `${y} isn't on file for ${name} yet, so this uses ${w.f.year}.`, w.f.draft ? `These come from the state's draft instructions for ${w.f.year}. They can change until January.` : null].filter(Boolean).join(' ');
    return { headline: `${name}: ${back(w.refund)} for ${y}`, lines: [{ label: 'State tax for the year', value: usd0(w.tax), note: `${w.rate}% of the part over ${usd0(numOr(stepAt(w.f.tax, w.taxable)?.RangeFrom))}${w.joint || w.twenty ? ', after credits' : ''}` }, { label: 'Already paid in', value: usd0(paid.all), note: paid.ahead ? `${usd0(paid.held)} from paychecks, ${usd0(paid.ahead)} ahead of time` : 'State tax held from paychecks, carried to December 31' }, { ...lived, label: 'City and school district taxes', note: `Not counted here. They have their own returns.${paidLocal(h) ? ` About ${usd0(paidLocal(h))} was held from pay for them.` : ''}` }, { label: 'Figures used', value: String(w.f.year), note: `${src.SourceName}. Checked ${nice(src.CheckedDate, { short: true })}. ${some}`.trim() }],
      table: { cols: ['Line', 'Amount', 'Why'], rows: [['Federal adjusted gross income', usd0(r.agi), 'Where the state return starts'], ...(w.own ? [['Side work profit', `-${usd0(w.own)}`, `${name} does not tax the first ${usd0(numOr(w.f.business.Value))}`]] : []), ['Exemptions', `-${usd0(w.exempt)}`, `${w.people} people, ${usd0(w.each)} each`], ['Taxable by the state', usd0(w.taxable), ''], ['Tax', usd0(w.before), ''], ...(w.twenty ? [['Exemption credit', `-${usd0(w.twenty)}`, `${usd0(numOr(w.f.small.Value))} a person`]] : []), ...(w.joint ? [['Joint filing credit', `-${usd0(w.joint)}`, `${w.pct}%, because you both work`]] : []), ['Held from pay', `-${usd0(paid.all)}`, '']] },
      steps: ['A plan, not a return. Retirement pay, Social Security, college savings and smaller credits are not worked out here. They usually lower the tax.', 'The state\'s own site or software has the last word.'], links: [{ label: src.SourceName, url: src.SourceURL }, HELP], ...save };
  }
  const rate = numOr(v.rate); const off = numOr(v.off); const tax = r2((Math.max(0, r.agi - off) * rate) / 100); const refund = r2(paid.all - tax);
  if (!typed) return { headline: `Type ${name}'s rate to see your state tax`, lines: [{ label: 'Income it starts from', value: usd0(r.agi), note: 'Your federal adjusted gross income so far' }, { label: 'State tax held from pay', value: usd0(paid.all) }], steps: ['The easy rate: last year\'s state tax divided by last year\'s federal adjusted gross income, times 100. Both are on your returns, and it already counts your state\'s brackets and credits.', 'Or use the rate and the standard deduction on your state\'s own page.', 'If your state has no tax on pay, type 0.'], links: [HELP] };
  return { headline: `${name}: ${back(refund)} for ${y}`, lines: [{ label: 'State tax for the year', value: usd0(tax), note: `${rate}% of ${usd0(Math.max(0, r.agi - off))}, the rate you typed` }, { label: 'Already paid in', value: usd0(paid.all), note: 'State tax held from paychecks, carried to December 31' }, lived], steps: ['As good as the rate you typed. A state with brackets taxes the first dollars less, so its top rate gives an answer that is too high.', 'The state\'s own site or software has the last word.'], links: [HELP], ...save };
}
const paidLocal = (h) => r2(sum(h.jobs, (j) => j.local));
