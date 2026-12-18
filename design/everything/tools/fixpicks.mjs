// One-time developer-pass fixer: aligns pick lists (and sample rows) with commons enums.
// Case-only differences and listed synonyms become the commons spelling; values commons lacks
// get the "more" flag (a list-value gap for commons). Usage: node tools/fixpicks.mjs [--write]
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
const dir = 'specs'; const write = process.argv.includes('--write');
const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx);
const order = ['_lib.js', 'team.js', 'data.js', 'programs.js'];
const files = order.concat(fs.readdirSync(dir).filter((f) => f.endsWith('.js') && !order.includes(f)).sort());
const fileOf = {};
for (const f of files) { const before = ctx.SEY ? ctx.SEY.groups.length : 0; vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f }); if (ctx.SEY.groups.length > before) fileOf[ctx.SEY.groups.at(-1).id] = f; }
const commons = JSON.parse(fs.readFileSync('tools/commons-tables.json', 'utf8'));
const SYN = {
  'WorkReferences.Relationship': { 'Military leader': 'Manager' },
  'Contacts.Relationship': { 'Former coworker': 'Coworker' },
  'JobSearches.WorkArrangement': { Any: null },
  'JobApplications.Source': { 'Government site': 'Job Board' },
  'PersonEducation.Credential': { 'High school diploma': "High School Diploma" },
  'Accounts.AccountType': { 'Money market': 'Savings', CD: 'Savings' },
  'CreditFreezes.Status': {},
  'Investments.InvestmentType': { 'Target-date fund': 'Mutual Fund' },
  'Recalls.Status': { Fixed: 'Repaired', 'Not affected': 'Not Applicable', Remedied: 'Repaired' },
  'PersonEstablishments.Status': { 'Want to try': 'Want To Go', 'Want to go': 'Want To Go', Favorite: 'Been', 'Not again': 'Been' },
  'Pantry.Location': { Spices: 'Spice Rack' },
  'FoodLog.MealType': { Drink: 'Snack' },
  'PersonMedications.Status': { Taking: 'Active', 'As needed': 'Active' },
  'Recipes.MealType': { Main: 'Dinner', Drink: 'Beverage', Baking: 'Dessert', Sauce: 'Side', Soup: 'Side', Salad: 'Side' },
  'GovernmentBodies.JurisdictionLevel': { Federal: 'National', City: 'Local', 'Special district': 'Local' },
  'GovernmentBodies.BodyType': { Department: 'Executive Department', Council: 'Legislature', Board: 'Commission', Authority: 'Agency' },
  'CourtCases.Status': { Open: 'Pending', Closed: 'Decided', Argued: 'Pending' },
  'PersonDocuments.Status': { Current: 'Active', Expiring: 'Active' },
  'Permits.Status': { Active: 'Approved' },
  'Laws.Status': { 'Passed one chamber': 'Passed Chamber', 'Passed both': 'Passed Chamber', Signed: 'Enacted' },
  'Appointments.Status': { Done: 'Completed', Missed: 'No-show' },
  'Appointments.AppointmentType': { Cleaning: 'Dental Cleaning', 'X-rays': 'Checkup', Lab: 'Lab Work', 'Urgent care': 'Urgent Care', ER: 'Emergency', 'Physical therapy': 'Therapy', 'Sick visit': 'Specialist' },
  'DentalTreatments.Status': { Recommended: 'Planned' },
  'Workouts.WorkoutType': { Walk: 'Walking', Run: 'Running', Bike: 'Cycling', Swim: 'Swimming', Hike: 'Walking', Class: 'Other' },
  'FitnessExercises.ExerciseType': { Stretch: 'Flexibility', Plyometric: 'Cardio' },
  'FitnessExercises.Difficulty': { Expert: 'Advanced' },
  'CareProducts.ProductType': { Skincare: 'Skin Care', Fragrance: 'Other' },
  'GroomingVisits.VisitType': { Shave: 'Barber' },
  'MedicationDoses.Status': { Late: 'Taken' },
  'MedicalRecords.RecordType': { 'Visit summary': 'Visit Summary', 'Lab report': 'Lab Report' },
  'Trips.Status': { Idea: 'Planning', Traveling: 'In Progress', Done: 'Completed', Canceled: 'Cancelled' },
  'Trips.Purpose': { Vacation: 'Leisure', Work: 'Business' },
  'ItineraryItems.ItemType': { Drive: 'Transport', Flight: 'Transport', Transit: 'Transport', Lodging: 'Other' },
  'FlightSegments.Status': { 'Checked in': 'Scheduled', Canceled: 'Cancelled', Landed: 'Arrived' },
  'PackingItems.Category': { Clothes: 'Clothing', Medicines: 'Medication', Gear: 'Other', Pet: 'Other', Food: 'Other' },
  'Vehicles.FuelType': { Gas: 'Gasoline', None: 'Other' },
  'VolunteerShifts.Status': { Done: 'Attended', Missed: 'No-show', Canceled: 'Cancelled' },
  'HistoricPlaces.Status': {},
  'Species.ListStatus': {},
  'Feeds.Status': { Broken: 'Error' },
  'Feeds.FeedType': { Website: 'Blog', News: 'Blog', Newsletter: 'Blog', YouTube: 'Vlog', Jobs: 'Employment', Releases: 'Software' },
  'FeedRules.MatchField': { Any: 'Title or Content' },
  'FeedRules.Action': { Tag: 'Add Tag', Categorize: 'Add Category', Star: 'Save', Mute: 'Hide' },
  'Occasions.OccasionType': { Remembrance: 'Memorial' },
  'Goals.Status': { Active: 'In Progress', Paused: 'On Hold', Done: 'Completed', Dropped: 'Cancelled' },
  'Goals.MeasureType': { 'Done or not': 'Other', Count: 'Other', Streak: 'Other' },
  'Projects.Status': { Planned: 'Not Started', Active: 'In Progress', 'On hold': 'On Hold', Done: 'Completed' },
  'Tasks.Status': { 'To do': 'Not Started', Doing: 'In Progress', Done: 'Completed', Waiting: 'On Hold' },
  'JournalEntries.Status': { Done: 'Final' },
  'Notes.Format': { 'Plain text': 'Plain Text' },
};
const SYNCOL = {
  SiteType: { District: 'Historic District', Site: 'Historic Site', Marker: 'Historical Marker' },
  SourceType: { Birth: 'Vital Record', Marriage: 'Vital Record', Death: 'Vital Record', Military: 'Military Record', Immigration: 'Immigration Record', Church: 'Church Record' },
  Location: { Spices: 'Spice Rack', Leftovers: 'Fridge', Bar: 'Other' },
  NativeStatus: { Unknown: null },
  Ownership: { Family: 'Other', 'Military housing': 'Other' },
  OwnedFormat: { Vinyl: 'Physical', CD: 'Physical', Cassette: 'Physical', 'Digital download': 'Digital', 'Streaming only': null },
};
const SYN2 = {
  'PersonCourses.Status': { Considering: 'Planned', Applied: 'Planned', Enrolled: 'In Progress', Left: 'Dropped' },
  'HardwareItems.Status': { Using: 'In Use', Stored: 'In Storage', Broken: 'In Repair' },
  'FreeOpportunities.Status': { 'Might qualify': 'Found', Applying: 'Entering', Approved: 'Claimed', Receiving: 'Claimed', Denied: 'Ended' },
  'LoanDetails.LoanType': { 'Credit card': 'Credit Card', Loan: 'Personal', Utility: 'Other', Phone: 'Other', Rent: 'Other' },
  'Establishments.EstablishmentType': { Grocery: 'Store', 'Big box': 'Store', 'Local shop': 'Store', 'Thrift or used': 'Store', 'Warehouse club': 'Store', Pharmacy: 'Store', Bookstore: 'Store', 'Independent bookstore': 'Store', 'Used bookstore': 'Store', 'Chain bookstore': 'Store', 'Little Free Library': 'Library' }, 'PetOwners.Role': { 'Co-owner': 'Owner', Sitter: 'Caretaker', Walker: 'Caretaker', Groomer: 'Caretaker', Boarding: 'Caretaker' }, 'Feeds.FeedType': { Reddit: 'Forum' } };
const report = []; const edits = {}; // file -> [{mid, tid, col, map, more}]
for (const g of ctx.SEY.groups) for (const m of g.modules) for (const t of m.tabs) t.cols.forEach((c, ci) => {
  const [name, type, , , flags = ''] = c; if (!type.startsWith('pick:')) return;
  const fl = flags.split(' '); const via = (fl.find((f) => f.startsWith('via=')) || '').slice(4); const tn = via || t.table; const tt = commons[tn];
  if (!tt || !(t.from === 'commons' || via)) return;
  const cc = tt.cols.find((x) => x.split(' ')[0] === name); const mm = cc && cc.match(/\[(.*)\]/); if (!mm) return;
  const allowed = mm[1].split(', '); const syn = Object.assign({}, SYNCOL[name] || {}, SYN[tn + '.' + name] || {}, SYN2[tn + '.' + name] || {}); const map = {}; const more = [];
  for (const v of type.slice(5).split('|')) {
    if (allowed.includes(v)) continue;
    const ci2 = allowed.find((a) => a.toLowerCase() === v.toLowerCase());
    if (ci2) map[v] = ci2; else if (v in syn) map[v] = syn[v]; else more.push(v);
  }
  if (Object.keys(map).length || more.length) { (edits[fileOf[g.id]] ||= []).push({ mid: m.id, tid: t.id, ci, name, map, more }); report.push(`${g.id}.${m.id}.${t.id}.${name}: map ${JSON.stringify(map)} more [${more.join('|')}]`); }
});
console.log(report.join('\n'));
if (!write) process.exit(0);
const q = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
for (const [f, list] of Object.entries(edits)) {
  let src = fs.readFileSync(path.join(dir, f), 'utf8');
  for (const e of list) {
    const ms = src.indexOf(`{ id: '${e.mid}', name:`); if (ms < 0) throw new Error('module ' + e.mid);
    const ts = src.indexOf(`{ id: '${e.tid}', name:`, ms); if (ts < 0) throw new Error('tab ' + e.tid);
    const re = new RegExp(`\\['${e.name}', 'pick:([^']*)'`); const sub = src.slice(ts); const hit = sub.match(re); if (!hit) throw new Error('col ' + e.name);
    let vals = hit[1].split('|').map((v) => (v in e.map ? e.map[v] : v)).filter((v) => v !== null); vals = [...new Set(vals)];
    let colText = `['${e.name}', 'pick:${vals.join('|')}'`;
    let at = ts + hit.index; src = src.slice(0, at) + colText + src.slice(at + hit[0].length);
    if (e.more.length) { // add the "more" flag to this column's flags (5th element)
      const lineEnd = src.indexOf(']', src.indexOf("'", at + colText.length + 1) ); // rough: find end of column array
      const colEnd = (() => { let i = at + 1, depth = 1, inq = false; for (; i < src.length; i++) { const ch = src[i]; if (inq) { if (ch === '\\') i++; else if (ch === "'") inq = false; } else if (ch === "'") inq = true; else if (ch === '[') depth++; else if (ch === ']') { depth--; if (!depth) return i; } } })();
      const colSrc = src.slice(at, colEnd + 1); const arr = vm.runInNewContext(colSrc);
      while (arr.length < 5) arr.push(''); if (!arr[4].split(' ').includes('more')) arr[4] = (arr[4] ? arr[4] + ' ' : '') + 'more';
      src = src.slice(0, at) + '[' + arr.map(q).join(', ') + ']' + src.slice(colEnd + 1);
    }
    // sample rows
    const rs = src.indexOf('rows: [', ts); const nextTab = src.indexOf('{ id: ', ts + 5);
    if (rs > 0 && (nextTab < 0 || rs < nextTab) && Object.keys(e.map).length) {
      let i = rs + 6, depth = 0, inq = false, end = -1; for (; i < src.length; i++) { const ch = src[i]; if (inq) { if (ch === '\\') i++; else if (ch === "'") inq = false; } else if (ch === "'") inq = true; else if (ch === '[') depth++; else if (ch === ']') { depth--; if (!depth) { end = i; break; } } }
      const rowsSrc = src.slice(rs + 6, end + 1); const rows = vm.runInNewContext(rowsSrc);
      let changed = false; for (const r of rows) if (r[e.ci] in e.map) { r[e.ci] = e.map[r[e.ci]] ?? ''; changed = true; }
      if (changed) src = src.slice(0, rs + 6) + '[' + rows.map((r) => '[' + r.map(q).join(', ') + ']').join(', ') + ']' + src.slice(end + 1);
    }
  }
  fs.writeFileSync(path.join(dir, f), src);
}
console.log('written');
