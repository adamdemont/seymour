// "Best money moves now": asks the family's other money tools what they found, and puts the answers in one order. Not a module.
import { addTo, daysBetween, nice } from '../core/dates.js';
import { plural, r2, sum, usd } from '../core/finance.js';
import { runTool } from '../core/query.js';
import { hsaTrouble } from '../core/retire.js';
import D01 from './D01.js';
import D03 from './D03.js';
import D04 from './D04.js';
import D05 from './D05.js';
import D07 from './D07.js';
import D09 from './D09.js';

const MODS = { D01, D03, D04, D05, D07, D09 }; const PLACE = { D01: 'Banking', D02: 'Budgeting', D03: 'Credit', D04: 'Free stuff', D05: 'Giving', D07: 'Investments', D09: 'Taxes' };
const money = (s) => { const m = /\$([\d,]+(?:\.\d+)?)/.exec(String(s ?? '')); return m ? Number(m[1].replace(/,/g, '')) : null; };

export function moneyMoves(v, { store, today: t }) {
  // One tool that has nothing to say, or trips, never stops the others.
  const ask = (code, key) => { const tool = MODS[code].tools.find((x) => x.key === key); try { return { r: runTool(store, tool), where: `${tool.name}, in ${PLACE[code]}`, code }; } catch { return { r: {}, where: '', code }; } };
  const l = []; const add = (a, x) => l.push({ by: null, worth: null, kind: 'Gain', where: a.where, code: a.code, ...x });
  const live = (a, re) => re.test(a.r.headline ?? '');

  const match = ask('D07', 'match'); if (live(match, /left behind/)) add(match, { what: 'Get the rest of the employer match', worth: money(match.r.headline), kind: 'A year', why: 'It is part of your pay, and it is gone if you do not put in enough to get it' });
  const rate = ask('D01', 'better-rate'); if (live(rate, /more in a year/)) add(rate, { what: 'Move savings to a better rate', worth: money(rate.r.headline), kind: 'A year', why: 'An estimate at 4%. Check the rate and that the account is insured first' });
  const gift = ask('D05', 'match'); if (live(gift, /more to ask for/)) add(gift, { what: 'Ask work to match a gift you made', worth: money(gift.r.headline), kind: 'For the charity', why: 'It costs you nothing. The last day to ask is in the tool' });
  const must = ask('D07', 'must-take'); if (live(must, /must still take/)) add(must, { what: must.r.headline.replace(/ by .*/, ''), worth: money(must.r.headline), kind: 'Not a gain', by: `${t.slice(0, 4)}-12-31`, why: 'Missing it can bring a tax penalty of up to 25% of what was not taken' });
  const settle = ask('D04', 'settle'); if (live(settle, /may be owed/)) add(settle, { what: 'File a settlement claim', worth: money(settle.r.headline), kind: 'Once', why: `Claim by ${settle.r.lines?.find((x) => x.label === 'Claim by')?.value ?? 'the day in the tool'}. Only if what the form asks is true for you` });
  const promo = ask('D03', 'promo'); if (promo.r.warn && live(promo, /clears it/)) add(promo, { what: 'Clear the 0% balance before it ends', worth: money(promo.r.headline), kind: 'To pay', why: promo.r.warn });
  const co = ask('D03', 'cosigned'); if (live(co, /late/)) add(co, { what: 'Find out about the late payment you co-signed', kind: 'Protects you', why: co.r.headline });
  const note = ask('D09', 'notice'); if (/^Answer by/.test(note.r.warn ?? '')) add(note, { what: 'Answer the tax notice', kind: 'Protects you', why: `${note.r.headline}. ${note.r.warn}` });
  const hsa = hsaTrouble(store, Number(t.slice(0, 4)), t)[0]; if (hsa) add({ where: 'Room left this year, in Investments', code: 'D07' }, { what: `Ask about ${hsa.name}'s HSA money`, worth: hsa.you, kind: 'To fix', by: `${Number(t.slice(0, 4)) + 1}-04-15`, why: `${hsa.policy} is marked as not working with an HSA` });
  const held = ask('D09', 'withholding'); if (live(held, /more in each paycheck/)) add(held, { what: 'Stop lending the tax refund', worth: money(held.r.headline), kind: 'Each paycheck', why: 'The same money, but monthly instead of next spring' });
  const heirs = ask('D07', 'beneficiaries'); if (live(heirs, /need a look/)) add(heirs, { what: 'Name who gets each account', kind: 'Protects you', why: `${heirs.r.headline}. The name on file usually beats a will` });
  if (!l.length) return { headline: 'Nothing stands out today', steps: ['This looks across your banking, credit, giving, investing and tax tools. Add accounts and pay stubs and it has more to look at.'] };

  const soon = (x) => (x.by && daysBetween(t, x.by) <= 14 ? 0 : x.kind === 'Protects you' && /late|Answer by/.test(x.why) ? 0 : 1); l.sort((a, b) => soon(a) - soon(b) || (['A year', 'Once'].includes(b.kind) ? b.worth : 0) - (['A year', 'Once'].includes(a.kind) ? a.worth : 0));
  const year = r2(sum(l.filter((x) => x.kind === 'A year'), (x) => x.worth ?? 0)); const top = l.slice(0, 3);
  return {
    headline: year ? `${plural(l.length, 'thing')} to do, worth about ${usd(year)} a year` : `${plural(l.length, 'thing')} to do`,
    lines: l.map((x) => ({ label: x.what, value: x.worth === null ? (x.by ? nice(x.by, { short: true }) : 'No cost') : x.kind === 'A year' ? `${usd(x.worth)} a year` : x.kind === 'Each paycheck' ? `${usd(x.worth)} a paycheck` : usd(x.worth), note: `${x.why.replace(/\.$/, '')}.${x.by ? ` By ${nice(x.by, { short: true })}.` : ''} See ${x.where}.` })),
    steps: ['Things with a close date come first, then the most money.', 'Each line comes from one of your own tools, so the number matches what you see there.'],
    save: { label: `Make tasks for the first ${top.length}`, rows: top.map((x, i) => ({ table: 'Tasks', set: { Name: x.what, DueDate: x.by && x.by < addTo(t, i + 1, 'day') ? x.by : addTo(t, i + 1, 'day'), ModuleCode: x.code, Priority: soon(x) === 0 ? 'High' : 'Medium' } })) },
  };
}
