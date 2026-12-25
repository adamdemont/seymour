// A tax form that came with a mistake: who to ask, what to write and what to do if they won't fix it. Not a module.
import { addTo, nice, today } from '../core/dates.js';
import { writeLetter } from '../core/letters.js';

export const TROUBLE = ['See what should come', 'A form is wrong'];
const IRS = 'https://www.irs.gov/taxtopics/tc154'; const PAY = /^(?:W-2|W-2c|1099-R)$/;
const issuer = (store, d) => store.title('Organizations', store.get('Organizations', d.IssuerOrganizationID)) ?? d.IssuerName ?? 'Someone';
const nameOf = (store, d) => `${d.DocumentType} from ${issuer(store, d)}, ${d.TaxYear}`;
export const formsHere = ({ store }) => [{ value: '', label: 'A W-2 that isn\'t listed here' }, { value: '1099', label: 'A 1099 that isn\'t listed here' }, ...store.where('TaxDocuments', (d) => ['Received', 'Wrong', 'Corrected', 'Asked for it'].includes(d.Status)).sort((a, b) => b.TaxYear - a.TaxYear).map((d) => ({ value: String(d.ID), label: nameOf(store, d) }))];
export function wrongForm(v, { store, today: t = today() }) {
  const d = /^\d+$/.test(v.doc ?? '') && v.doc !== '1099' ? store.get('TaxDocuments', Number(v.doc)) : null; const type = d?.DocumentType ?? (v.doc === '1099' ? '1099' : 'W-2'); const w2 = /^W-2/.test(type); const who = d ? issuer(store, d) : w2 ? 'your employer' : 'the company that sent it'; const year = d?.TaxYear ?? (Number(v.year) || Number(t.slice(0, 4)) - (t.slice(5) < '12' ? 1 : 0)); const call = `${Number(year) + 1}-02-28`; const again = addTo(t, 14, 'day'); const bad = String(v.bad ?? '').trim();
  const irs = PAY.test(type); const { text, letter } = writeLetter(store, 'd1-tpl-taxwrong', 'TaxDocuments', d, { FormName: type, TaxYear: String(year), WhatIsWrong: bad ? `${bad[0].toUpperCase()}${bad.slice(1).replace(/[.]?$/, '.')}` : null, ShouldSay: v.should, CorrectedForm: w2 ? 'Form W-2c' : null });
  return {
    headline: `Ask ${who} for a corrected ${type}${w2 ? ', called a W-2c' : ''}`, warn: v.filed ? 'You already filed. If the corrected form changes the numbers, you may need an amended return, Form 1040-X. Wait for the first return to finish.' : null,
    lines: [{ label: 'Ask again by', value: nice(again), note: 'Two weeks is a fair wait for a first answer.' }, irs ? { label: 'If it still isn\'t fixed', value: '800-829-1040', note: `Call the IRS after ${nice(call)}. It asks ${w2 ? 'the employer' : 'the payer'} for you and sends you Form 4852. Have your pay stub and their address ready. IRS Topic 154, checked December 25, 2026.` } : { label: 'If they won\'t fix it', value: 'Report what is true', note: 'Report the right amount, keep your proof, and be ready to explain the difference. A tax preparer or volunteer site can show you how. Not checked yet.' }],
    steps: [w2 ? 'Compare it with your last pay stub of the year. Box 1 can be lower than your full pay, because retirement and health plan money may come out first.' : 'Compare it with your statements for the year.', `Write to ${w2 ? 'payroll' : 'them'} with the words below. Say which box is wrong and what it should say.`, 'If only your address is wrong, tell them, but the form still works.', irs ? 'If the filing day is close and no fix came, Form 4852 stands in for it, with your best numbers.' : 'Don\'t leave the income off because the form is wrong.', 'Keep the wrong form, the fixed one and every message.'], text, letter,
    links: [{ label: 'IRS: a W-2 or 1099-R that is missing or wrong', url: IRS }, { label: 'IRS: amended returns', url: 'https://www.irs.gov/filing/file-an-amended-return' }],
    save: { label: d ? 'Mark it wrong and remind me' : 'Remind me to ask again', rows: [...(d ? [{ table: 'TaxDocuments', id: d.ID, set: { Status: 'Wrong' } }] : []), { table: 'Tasks', set: { Name: `Ask again for the corrected ${type}`, DueDate: again, ModuleCode: 'D09', ...(d ? { EntityType: 'TaxDocuments', EntityKey: d.Key } : {}) } }] },
  };
}
