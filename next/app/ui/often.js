// The two or three things people do most with a book, a vehicle, a warranty or a loan, as buttons on its page. Everything else stays under More.
import { app, go, toast } from './base.js';
import { canDo } from '../core/query.js';
import { today } from '../core/dates.js';
import { runAction } from './blocks.js';
import { openFile } from './addfile.js';

const SEEN = { Movie: 'Watched it', 'Short film': 'Watched it', 'TV Series': 'Watched it all', 'TV Episode': 'Watched it', 'Stand-up special': 'Watched it', Play: 'Saw it', Musical: 'Saw it', 'Podcast episode': 'Heard it', Album: 'Heard it', Song: 'Heard it' };
const LOANS = ['Loan', 'Mortgage', 'Line of credit']; const CARDS = ['Credit card', 'Store card'];
const mine = (s, workId) => s.where('PersonWorks', (p) => p.WorkID === workId && (!p.PersonID || p.PersonID === s.me()?.ID) && !p.PeopleGroupID)[0] ?? null;

function work(s, table, row, openForm) {
  const w = table === 'Works' ? row : s.get('Works', row.WorkID); const p = table === 'Works' ? mine(s, row.ID) : row; if (!w) return []; const own = !p?.PersonID || p.PersonID === s.me()?.ID; const word = SEEN[w.WorkType] ?? 'Finished it';
  const finish = () => { s.group(`${word}: ${w.Name}`, 'Edit', () => { s.save('PersonWorks', p ? { Status: 'Completed' } : { WorkID: w.ID, Status: 'Completed', AddedDate: today() }, { id: p?.ID ?? null }); s.save('WorkRuns', { WorkID: w.ID, PersonID: p?.PersonID ?? null, Status: 'Finished', FinishedDate: today() }); }); toast(`${word}: ${w.Name}`, { undo: true }); };
  if (!p) return [{ label: 'Put it on my list', icon: 'list-plus', run: () => { s.save('PersonWorks', { WorkID: w.ID, Status: 'Want to', AddedDate: today() }); toast(`On your list: ${w.Name}`, { undo: true }); } }, { label: word, icon: 'check', run: finish }];
  const l = (app.mods.C04?.actions?.PersonWorks ?? []).filter((a) => ['Start it', 'Finished it'].includes(a.label) && canDo(s, 'PersonWorks', p, a)).map((a) => ({ label: a.label, icon: a.icon, act: a, run: () => runAction('PersonWorks', p, a) }));
  if (!l.length && ['Want to', 'In progress', 'On hold'].includes(p.Status)) l.push({ label: word, icon: 'check', run: finish }); if (p.Status === 'Completed' && own && !p.Rating) l.push({ label: 'Rate it', icon: 'star', run: () => openForm('PersonWorks', p) });
  if (p.Status === 'In progress' && (app.mods.C03?.tools ?? []).some((t) => t.key === 'sit') && w.WorkType === 'Book') { const r = s.where('WorkRuns', (x) => x.WorkID === w.ID && x.Status === 'In progress' && (x.PersonID ?? null) === (p.PersonID ?? null))[0]; l.push({ label: 'I just read', icon: 'bookmark-plus', run: () => { app.ui.preTool = { key: 'C03/sit', set: r ? { run: r.ID } : { title: w.Name } }; go('t-C03--sit'); } }); }
  return l;
}
function vehicle(s, row, openForm) {
  if (['Sold', 'Given away', 'Donated', 'Totaled', 'Stolen', 'Returned'].includes(row.Status)) return []; const by = { VehicleID: row.ID }; const foot = ['Trailer', 'Bicycle', 'Kayak or canoe'].includes(row.VehicleType);
  return [...(foot ? [] : [{ label: 'Add mileage', icon: 'gauge', run: () => openForm('OdometerReadings', null, by, null, null, { as: 'mileage', whole: true }) }]), { label: 'Log a service', icon: 'wrench', run: () => openForm('MaintenanceLogs', null, by, null, null, { as: 'a service', whole: true }) }, { label: 'Next service', icon: 'calendar-clock', run: () => { app.ui.preTool = { key: 'G06/next', set: { car: row.ID } }; go('t-G06--next'); } }];
}
const receipt = (s, table, row) => ({ label: 'Add the receipt', icon: 'receipt', run: () => openFile({ EntityType: table, EntityKey: row.Key, DocumentType: 'Receipt' }) });
function warranty(s, row, openForm) { return row.StoppedDate ? [] : [receipt(s, 'Warranties', row), { label: 'Make a claim', icon: 'file-text', run: () => openForm('WarrantyClaims', null, { WarrantyID: row.ID }, null, null, { as: 'a claim', whole: true }) }]; }
function loan(s, table, row, openForm) {
  const a = table === 'Accounts' ? row : s.get('Accounts', row.AccountID); if (!a || a.IsClosed || ![...LOANS, ...CARDS].includes(a.AccountType)) return []; const d = table === 'LoanDetails' ? row : s.where('LoanDetails', { AccountID: a.ID })[0]; if (d?.PaidOffDate) return [];
  const say = { label: 'Update the balance', icon: 'pencil', run: () => openForm('AccountBalances', null, { AccountID: a.ID }, null, null, { as: 'the balance now', whole: true }) }; const pay = d ? { label: 'Log a payment', icon: 'circle-dollar-sign', run: () => openForm('LoanPayments', null, { LoanDetailID: d.ID }, null, null, { as: 'a payment', whole: true }) } : LOANS.includes(a.AccountType) ? { label: 'Set the payment', icon: 'circle-dollar-sign', run: () => openForm('LoanDetails', null, { AccountID: a.ID }, null, null, { as: 'the payment', whole: true }) } : null;
  return [pay, say, d && { label: 'When is it paid off?', icon: 'route', run: () => { app.ui.preTool = { key: 'D03/extra', set: { debt: a.ID } }; go('t-D03--extra'); } }].filter(Boolean);
}
/** At most three, or none. Each is { label, icon, run }, with act when it is one of the module's own steps. */
export function often(table, row, openForm) {
  const s = app.store; if (row.TrashedAt) return []; const has = (n) => s.tables.has(n);
  const l = ['Works', 'PersonWorks'].includes(table) ? work(s, table, row, openForm) : table === 'Vehicles' ? vehicle(s, row, openForm) : table === 'Warranties' && has('WarrantyClaims') ? warranty(s, row, openForm) : ['Accounts', 'LoanDetails'].includes(table) && has('LoanPayments') ? loan(s, table, row, openForm) : [];
  return l.slice(0, 3);
}
