// "What next?" after something you rated 5 of 5: up to three things you already saved that are like it.
import { today, asDay, addTo } from './dates.js';
const KIND = 'what-next';
/** What the rating is about: a review speaks for the thing it reviews. */
const about = (s, table, row) => (table === 'Reviews' && row.EntityType && s.tables.has(row.EntityType) ? { table: row.EntityType, row: s.byKey(row.EntityType, row.EntityKey) } : { table, row });
const RATED = new Set(['Visits', 'CookLog', 'Dates', 'Reviews', 'Outings']);
const inSeason = (x) => { const a = x.SeasonFromMonth; const b = x.SeasonUntilMonth; const m = Number(today().slice(5, 7)); return !a || !b || (a <= b ? m >= a && m <= b : m >= a || m <= b); };
/** [{ table, row, why }], best first. Empty when it wasn't a 5, or nothing saved fits. */
export function nextFor(s, table, row) {
  if (!RATED.has(table) || row.TrashedAt || (row.Rating !== 5 && !(table === 'Outings' && row.HowIFelt === 'Great'))) return [];
  const it = about(s, table, row); if (!it.row) return []; const out = []; const add = (t, r, why, n) => { if (r && !(t === it.table && r.ID === it.row.ID) && !out.some((x) => x.table === t && x.row.ID === r.ID)) out.push({ table: t, row: r, why, n }); };
  if (it.table === 'CookLog' || it.table === 'Recipes') {
    const was = it.table === 'Recipes' ? it.row : s.get('Recipes', it.row.RecipeID); const cooked = new Set(s.all('CookLog').map((c) => c.RecipeID));
    if (was) for (const r of s.all('Recipes')) if (r.ID !== was.ID && !cooked.has(r.ID)) { if (was.CuisineID && r.CuisineID === was.CuisineID) add('Recipes', r, 'The same kind of food, and you have not made it yet.', 3); else if (was.MealType && r.MealType === was.MealType && r.RecipeKind === was.RecipeKind) add('Recipes', r, `Also for ${was.MealType.toLowerCase()}, and you have not made it yet.`, 1); }
  } else if (it.table === 'Events') {
    for (const e of s.all('Events')) { const d = asDay(e.EventDate ?? e.StartTime); if (!d || d < today() || /Cancel|Past|Over/.test(e.Status ?? '')) continue; if (it.row.EstablishmentID && e.EstablishmentID === it.row.EstablishmentID) add('Events', e, 'Coming up at the same place.', 3); else if (e.EventType === it.row.EventType) add('Events', e, `Another ${e.EventType.toLowerCase()} coming up.`, 2); }
  } else if (it.table === 'Courses') { for (const c of s.all('Courses')) if (it.row.SubjectID && c.SubjectID === it.row.SubjectID && !c.IsNoLongerOffered) add('Courses', c, 'More on the same subject.', 2);
  } else if (['Visits', 'Dates', 'Outings'].includes(it.table)) {
    if (/Medical|Work|School|Errand|Government/.test(it.row.Purpose ?? '')) return []; const place = it.row.EstablishmentID; const idea = s.get('ActivityIdeas', it.row.ActivityIdeaID); const outside = it.table === 'Outings' || it.row.Purpose === 'Nature' || !!it.row.TrailID;
    if (outside) { const walked = new Set([...s.all('Outings'), ...s.all('Visits')].map((x) => x.TrailID)); const from = s.get('Trails', it.row.TrailID); for (const r of s.all('Trails')) if (!walked.has(r.ID)) add('Trails', r, r.IsWanted ? 'A trail you want to try.' : from?.Difficulty && r.Difficulty === from.Difficulty ? 'About as hard as this one, and new to you.' : 'A trail you have not walked yet.', r.IsWanted ? 4 : from && r.Difficulty === from.Difficulty ? 3 : 1); }
    for (const e of place ? s.where('Events', { EstablishmentID: place }) : []) { const d = asDay(e.EventDate ?? e.StartTime); if (d && d >= today() && !/Cancel/.test(e.Status ?? '')) add('Events', e, 'Coming up at the same place.', 4); }
    for (const x of s.where('ActivityIdeas', (i) => ['Want to do', 'Do again'].includes(i.Status))) {
      if (x.ID === idea?.ID || (x.SnoozedUntilDate && x.SnoozedUntilDate > today()) || !inSeason(x) || (place && x.EstablishmentID === place) || (x.RepeatAfterDays && x.LastDoneDate?.length === 10 && addTo(x.LastDoneDate, x.RepeatAfterDays, 'day') > today())) continue;
      if (it.table === 'Dates') { if (x.IsGoodForDates) add('ActivityIdeas', x, 'On your list, and good for a date.', 3); } else if (it.row.Purpose === 'Family') { if (x.IsGoodForKids) add('ActivityIdeas', x, 'On your list, and good with kids.', 2); } else if (idea?.Mood && x.Mood === idea.Mood) add('ActivityIdeas', x, `On your list, and just as ${x.Mood.toLowerCase()}.`, 3); else if (outside ? x.IndoorOutdoor === 'Outdoor' : true) add('ActivityIdeas', x, 'On your list of things to do.', 1);
    }
  }
  if (!out.length) return []; const no = new Set(s.where('SuggestionMutes', (m) => m.SuggestionKind === KIND && (!m.MutedUntilDate || m.MutedUntilDate >= today())).map((m) => `${m.EntityKey ?? ''}|${m.OtherEntityKey ?? ''}`)); if (no.has('|') || no.has(`${row.Key}|`)) return [];
  const led = new Set(s.where('RecordLinks', (l) => l.FromEntityType === table && l.FromEntityKey === row.Key).map((l) => l.ToEntityKey)); return out.filter((x) => !led.has(x.row.Key) && !no.has(`${row.Key}|${x.row.Key}`)).sort((a, b) => b.n - a.n).slice(0, 3);
}
/** Yes: this one led to that one, and both pages show it. */
export const nextYes = (s, table, row, x) => s.group(`Next: ${s.title(x.table, x.row)}`, 'Edit', () => s.save('RecordLinks', { FromEntityType: table, FromEntityKey: row.Key, ToEntityType: x.table, ToEntityKey: x.row.Key, RelationType: 'Led to' }));
/** No: not this one after that one. With no x, nothing more for this record. */
export const nextNo = (s, table, row, x = null) => s.save('SuggestionMutes', { SuggestionKind: KIND, EntityType: table, EntityKey: row.Key, OtherEntityKey: x?.row.Key ?? null, Label: x ? `${s.title(x.table, x.row)}, after ${s.title(table, row)}` : `What next, after ${s.title(table, row)}` });

// ---- One of these already? ------------------------------------------------------------------------------------------------
const flat = (x) => String(x ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(inc|llc|co|corp|company|the|ltd)\b\.?/g, '').replace(/[^a-z0-9]+/g, '');
/** People or companies already in Seymour that look like the one being added. Same name, or the same last name and a first name that starts alike. */
export function lookAlikes(s, table, v) {
  if (table === 'Organizations') { const n = flat(v.Name); return n.length < 3 ? [] : s.where('Organizations', (o) => { const m = flat(o.Name); return m === n || (n.length > 4 && m.length > 4 && (m.startsWith(n) || n.startsWith(m))); }).slice(0, 3); }
  if (table !== 'People') return []; const f = flat(v.FirstName); const l = flat(v.LastName); if (f.length < 2) return [];
  return s.where('People', (p) => { const pf = [flat(p.FirstName), flat(p.KnownBy)].filter(Boolean); const same = pf.includes(f); if (!l) return same && (p.PersonKind ?? 'Private') === 'Private'; return flat(p.LastName) === l && (same || pf.some((x) => x.length > 2 && f.length > 2 && (x.startsWith(f) || f.startsWith(x)))) && !(v.Birthdate?.length === 10 && p.Birthdate?.length === 10 && v.Birthdate !== p.Birthdate); }).slice(0, 3);
}
/** "Different people": both are kept, and the pair isn't offered for merging again. */
export const notTheSame = (s, table, row, others) => { for (const o of others) if (!s.where('SuggestionMutes', (m) => m.EntityType === table && [m.EntityKey, m.OtherEntityKey].includes(row.Key) && [m.EntityKey, m.OtherEntityKey].includes(o.Key)).length) s.save('SuggestionMutes', { SuggestionKind: 'same-record', EntityType: table, EntityKey: row.Key, OtherEntityKey: o.Key, Label: `${s.title(table, row)} and ${s.title(table, o)} are different ${table === 'People' ? 'people' : 'companies'}` }); };
