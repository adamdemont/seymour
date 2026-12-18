// One-time developer-pass edit: re-points tabs from proposed new tables to the commons tables the
// commons owner named (review of December 18). Renames columns in place (sample rows keep their
// order), and flags any column the commons table lacks as "new". Usage: node tools/repoint.mjs
import fs from 'node:fs'; import vm from 'node:vm';
const commons = JSON.parse(fs.readFileSync('tools/commons-tables.json', 'utf8'));
const has = (t, c) => commons[t] && commons[t].cols.some((x) => x.split(' ')[0] === c);
const P = [
  ['career', 'resume', 'titles', 'PersonOccupations', '', { OccupationCode: ['OccupationID', 'ref:Occupations'] }],
  ['career', 'resume', 'objectives', 'Resumes', '', { JobTitleID: ['TargetJobTitleID'], Text: ['Summary'] }],
  ['career', 'network', 'sites', 'ExternalLinks', 'Links about you (LinkType Social)', { Site: ['Label'] }],
  ['career', 'network', 'associations', 'PersonOrganizations', 'Memberships (EmploymentType Member)', { MemberSince: ['StartDate'], VolunteerRole: ['JobTitle'], Chapter: ['Description'] }],
  ['education', 'schools', 'schools', 'PersonEducation', 'Schools (one row per school; credentials are on Degrees)', { StudentPersonID: ['PersonID'], Notes: ['Description'] }],
  ['education', 'learning', 'training', 'PersonCourses', 'Training programs (apprenticeships, bootcamps, WIOA)', { Name: ['CourseID', 'ref:Courses'], EndDate: ['CompletedDate'] }],
  ['entertainment', 'games', 'consoles', 'HardwareItems', 'Game consoles and handhelds', { HardwareItemID: ['Name', 'text'] }],
  ['entertainment', 'literature', 'bookstores', 'Establishments', 'Where you get books', { VendorType: ['EstablishmentType'], URL: ['WebsiteURL'] }],
  ['entertainment', 'radio', 'shows', 'Works', 'WorkType Radio Show', {}],
  ['finances', 'freestuff', 'benefits', 'FreeOpportunities', 'OpportunityType Program', { ProgramID: ['Name', 'text'], MonthlyValue: ['EstimatedValue'], RenewBy: ['EndDate'] }],
  ['finances', 'income', 'side', 'Transactions', 'Income from a Gig income source (IncomeSources IncomeType Gig)', { WorkDate: ['TransactionDate'], Earned: ['Amount'], Expenses: ['Expenses', 'calc'] }],
  ['finances', 'investments', 'retirement', 'Accounts', 'AccountType Retirement', { AccountID: ['OrganizationID', 'ref:Organizations'] }],
  ['finances', 'liabilities', 'collections', 'LoanDetails', 'Debts in collections', { Creditor: ['AccountID', 'ref:Accounts'], Collector: ['ServicerOrganizationID', 'ref:Organizations'], Amount: ['StatementBalance'], Kind: ['LoanType'] }],
  ['finances', 'shopping', 'vendors', 'Establishments', 'Stores you shop at', { VendorType: ['EstablishmentType'], URL: ['WebsiteURL'] }],
  ['food', 'sides', 'pairings', 'RecordLinks', 'Recipe to recipe (RelationType Goes With)', { MainRecipeID: ['FromEntityKey', 'ref:Recipes'], SideRecipeID: ['ToEntityKey', 'ref:Recipes'], Why: ['Note'] }],
  ['government', 'politics', 'debates', 'Events', 'EventType Debate', { StartAt: ['StartTime'], WatchURL: ['InfoURL'] }],
  ['government', 'politics', 'policies', 'Interests', 'Policy topics you follow', { Following: ['IsFollowing'] }],
  ['local', 'weather', 'prepare', 'PantryItems', 'Emergency supplies', { Item: ['Name'], ExpiresOn: ['ExpirationDate'] }],
  ['local', 'history', 'papers', 'Citations', 'Old newspapers and documents you saved', { Source: ['URL'] }],
  ['nature', 'fauna', 'catches', 'Sightings', 'Fish you caught', { CaughtAt: ['SeenAt'] }],
];
const q = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
const endOf = (src, at) => { let depth = 0, inq = false; for (let i = at; i < src.length; i++) { const ch = src[i]; if (inq) { if (ch === '\\') i++; else if (ch === "'") inq = false; } else if (ch === "'") inq = true; else if (ch === '[') depth++; else if (ch === ']') { depth--; if (!depth) return i; } } };
for (const [g, m, t, table, filter, ren] of P) {
  const f = `specs/${g}.js`; let src = fs.readFileSync(f, 'utf8');
  const ms = src.indexOf(`{ id: '${m}', name:`); const ts = src.indexOf(`{ id: '${t}', name:`, ms); if (ms < 0 || ts < 0) throw new Error(g + m + t);
  const hdrEnd = src.indexOf('cols: [', ts);
  let hdr = src.slice(ts, hdrEnd).replace(/table: '[A-Za-z]+', from: '[a-z]+'/, `table: '${table}', from: 'commons'`);
  if (filter) hdr = /filter: '/.test(hdr) ? hdr.replace(/filter: '(?:[^'\\]|\\.)*'/, `filter: ${q(filter)}`) : hdr.replace(`from: 'commons'`, `from: 'commons', filter: ${q(filter)}`);
  src = src.slice(0, ts) + hdr + src.slice(hdrEnd);
  const cs = src.indexOf('cols: [', ts) + 6; const ce = endOf(src, cs);
  const cols = vm.runInNewContext(src.slice(cs, ce + 1));
  for (const c of cols) {
    if (ren[c[0]]) { const [n, ty] = ren[c[0]]; c[0] = n; if (ty) c[1] = ty; }
    while (c.length < 5) c.push('');
    const fl = c[4].split(' ').filter(Boolean).filter((x) => x !== 'new');
    if (c[1] !== 'calc' && !has(table, c[0])) fl.push('new');
    c[4] = fl.join(' ');
  }
  src = src.slice(0, cs) + '[' + cols.map((c) => '[' + c.map(q).join(', ') + ']').join(', ') + ']' + src.slice(ce + 1);
  fs.writeFileSync(f, src);
  console.log(`${g}.${m}.${t} -> ${table}: new cols ${cols.filter((c) => c[4].includes('new')).map((c) => c[0]).join(', ') || 'none'}`);
}
