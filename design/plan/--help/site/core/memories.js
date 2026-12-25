// "On this day": what is worth remembering from earlier years, said as a sentence. Routine rows (weather, bills, checkups, fines) stay out.
import { today } from './dates.js';
import { plainText } from './registry.js';

const firstWords = (x, n = 90) => { const s = plainText(String(x ?? '')).replace(/^#+\s*/gm, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`>]/g, '').replace(/\s+/g, ' ').trim(); const one = /^(.{12,}?[.?!])\s/.exec(`${s} `)?.[1] ?? s; return one.length > n ? `${one.slice(0, n).replace(/\s+\S*$/, '')}...` : one; };
const name = (s, table, id) => s.title(table, s.get(table, id));
/** "You", or the person's first name. */
const who = (s, id) => { const p = id ? s.get('People', id) : null; return !p || p.IsMe ? 'You' : p.KnownBy || p.FirstName || s.title('People', p); };
const verb = (k) => (/^(Movie|Short film|TV |Online video|Play$)/.test(k) ? 'Watched' : 'Finished');
// How each table says it, best first. A null means that row has nothing to say.
const SAY = [
  ['ChildMilestones', 'ReachedDate', (s, r) => (r.IsNotYet ? null : `${who(s, r.PersonID)}: ${r.Milestone}`)],
  ['JournalEntries', 'EntryDate', (s, r) => (r.IsHiddenFromMemories || r.IsHiddenTitle || r.Status === 'Draft' ? null : r.Name || firstWords(r.Content) || null)],
  ['FamilyKeepsakes', 'SaidDate', (s, r) => r.Title],
  ['Teeth', 'CameOutDate', (s, r) => (r.ToothSet === 'Baby' && r.Status === 'Fell out' && !r.IsSensitive ? `${who(s, r.PersonID)} lost a baby tooth` : null)],
  ['Teeth', 'CameInDate', (s, r) => (r.IsSensitive || ['Implant', 'Missing', 'Taken out'].includes(r.Status) ? null : `${who(s, r.PersonID)} got a new ${r.ToothSet === 'Baby' ? 'baby' : 'grown-up'} tooth`)],
  ['Achievements', 'AchievedDate', (s, r) => r.Name],
  ['PersonEducation', 'EndDate', (s, r) => (r.EducationStatus === 'Graduated' ? `${who(s, r.PersonID)} graduated from ${name(s, 'Organizations', r.OrganizationID)}` : null)],
  ['PersonCourses', 'CompletedDate', (s, r) => { const c = s.get('Courses', r.CourseID); return c ? `${who(s, r.PersonID)} finished ${c.Name}` : null; }],
  ['StagePerformances', 'PerformedDate', (s, r) => `${who(s, r.PersonID)} performed${r.EstablishmentID ? ` at ${name(s, 'Establishments', r.EstablishmentID)}` : ''}`],
  ['FitnessBests', 'BestDate', (s, r) => `${who(s, r.PersonID)} set a best: ${r.Name}`],
  ['GameAchievements', 'EarnedDate', (s, r) => (r.IsSecret ? null : `Earned "${r.Name}" in ${name(s, 'Works', r.WorkID)}`)],
  ['SavingsGoals', 'ReachedDate', (s, r) => `Reached a savings goal: ${r.Name}`],
  ['Vehicles', 'PurchaseDate', (s, r) => `Got ${s.title('Vehicles', r)}`],
  ['HomeHistoryEvents', 'EventDate', (s, r) => s.title('HomeHistoryEvents', r)],
  ['Gifts', 'GiftDate', (s, r) => (!r.PersonID || !r.Description || !['Given', 'Received', 'Passed on'].includes(r.Status) ? null : r.Direction === 'Received' ? `A gift from ${who(s, r.PersonID)}: ${r.Description}` : `A gift to ${who(s, r.PersonID)}: ${r.Description}`)],
  ['KeepsakeWishes', 'GivenDate', (s, r) => (r.ToPersonID ? `${r.ItemText || name(s, 'Belongings', r.BelongingID)} went to ${who(s, r.ToPersonID).replace(/^You$/, 'you')}` : null)],
  ['WorkRuns', 'FinishedDate', (s, r) => { const w = s.get('Works', r.WorkID); return w && r.Status === 'Finished' && (!r.PersonID || s.get('People', r.PersonID)?.IsMe) ? `${verb(w.WorkType)} ${s.title('Works', w)}` : null; }],
  ['Dives', 'DiveDate', (s, r) => `Dived at ${name(s, 'WaterPlaces', r.WaterPlaceID)}`],
  ['ClimbAttempts', 'AttemptDate', (s, r) => `Climbed ${name(s, 'ClimbingRoutes', r.ClimbingRouteID)}`],
  ['Visits', 'VisitDate', (s, r) => { if (!['Leisure', 'Family', 'Nature'].includes(r.Purpose)) return null; const p = r.EstablishmentID ? name(s, 'Establishments', r.EstablishmentID) : r.SavedPlaceID ? name(s, 'SavedPlaces', r.SavedPlaceID) : r.PlaceName; return p ? `Went to ${p}` : null; }],
  ['Sightings', 'SightingDate', (s, r) => { const p = r.SpeciesID ? name(s, 'Species', r.SpeciesID) : r.WorkingName; return p ? `Saw ${p}${r.PlaceName ? ` at ${r.PlaceName}` : ''}` : null; }],
  ['OralHistories', 'InterviewDate', (s, r) => r.Title],
];

/** Up to `limit` memories for a day: { table, row, year, text, code }. One per record, newest years first among the best kinds. */
export function onThisDay(store, day = today(), limit = 5) {
  const md = day.slice(5); const out = []; const seen = new Set();
  for (const [i, [table, col, say]] of SAY.entries()) {
    if (!store.tables.get(table)?.byName.has(col)) continue;
    for (const r of store.all(table)) {
      const d = r[col]; if (typeof d !== 'string' || d.length !== 10 || d.slice(5) !== md || d >= day || seen.has(`${table}|${r.Key}`) || store.secret(table, r) || ['PersonID', 'ToPersonID'].some((c) => store.get('People', r[c])?.RemembranceMode === 'Quiet')) continue; const text = say(store, r); if (!text) continue;
      seen.add(`${table}|${r.Key}`); out.push({ table, row: r, year: d.slice(0, 4), text: text[0].toUpperCase() + text.slice(1), code: store.t(table).meta.home, rank: i });
    }
  }
  return out.sort((a, b) => a.rank - b.rank || (a.year < b.year ? 1 : -1)).slice(0, limit).sort((a, b) => (a.year < b.year ? 1 : a.year > b.year ? -1 : a.rank - b.rank));
}
