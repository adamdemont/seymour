// Results you asked to keep hidden (SpoilerShields) stay hidden everywhere: on record pages, in lists and in search.
import { today } from './dates.js';
const memo = new WeakMap();
const NOTE = 'Hidden until you watch';
/** The games whose results are hidden right now: Map of event ID to the switch. */
function shielded(store) {
  const m = memo.get(store); if (m && m.rev === store.rev && m.day === today()) return m.by;
  const by = new Map(); const mine = (id) => !id || id === store.me()?.ID; const on = store.tables.has('SpoilerShields') ? store.where('SpoilerShields', (s) => s.IsOn && mine(s.PersonID) && s.HideWhat !== 'Posts only' && !(s.EndsWhen === 'A date' && s.HideUntilDate && s.HideUntilDate < today())) : [];
  if (on.length) for (const md of store.all('MatchDetails')) { const teams = store.where('MatchParticipants', { EventID: md.EventID }).map((p) => p.TeamID).filter(Boolean); const s = on.find((x) => x.EventID === md.EventID || (x.SportsTeamID && teams.includes(x.SportsTeamID)) || (x.LeagueID && x.LeagueID === md.LeagueID)); if (!s) continue; const p = store.where('PersonEvents', (x) => x.EventID === md.EventID && mine(x.PersonID))[0]; if (!(p && (['Went', 'Watched'].includes(p.Status) || p.ScoreShownAt))) by.set(md.EventID, s); }
  memo.set(store, { rev: store.rev, day: today(), by }); return by;
}
const COLS = { MatchParticipants: /^(Score|Result|Points|Rank|Place)/, MatchDetails: /^EndedHow$/, MatchPeriodScores: /^(Score|TimeSeconds|MarkText|Putts)$/, MatchStats: /^StatValue$/ };
const eventOf = (store, table, row) => (table === 'MatchPeriodScores' ? store.get('MatchParticipants', row.MatchParticipantID)?.EventID : row.EventID);
/** What to show in place of a value that would give a result away, or null. */
export function scoreCover(store, table, col, row) { if (!COLS[table]?.test(col) || row[col] === null || row[col] === undefined) return null; const by = shielded(store); return by.size && by.has(eventOf(store, table, row)) ? NOTE : null; }
/** Shows you are behind on and asked to shield: { names, show, at } with your place in each. A shield that ends when you catch up stops by itself. */
const tales = new WeakMap(); const said = (t, w) => new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'iu').test(t);
function stories(store) {
  const m = tales.get(store); if (m && m.rev === store.rev && m.day === today()) return m.l; const l = []; const mine = (id) => !id || id === store.me()?.ID;
  for (const s of store.tables.has('SpoilerShields') ? store.where('SpoilerShields', (x) => x.WorkID && x.IsOn && mine(x.PersonID) && x.HideWhat !== 'Scores only' && !(x.HideUntilDate && x.HideUntilDate < today())) : []) {
    const w = store.get('Works', s.WorkID); if (!w) continue; const spot = new Map(store.where('WorkParts', { ParentWorkID: w.ID }).map((p) => [p.ChildWorkID, p.Position ?? 0])); const pw = store.where('PersonWorks', (p) => p.WorkID === w.ID && mine(p.PersonID)); const runs = store.where('WorkRuns', (r) => spot.has(r.WorkID) && r.Status === 'Finished' && mine(r.PersonID)).map((r) => spot.get(r.WorkID));
    const at = pw.some((p) => p.Status === 'Completed') && !pw.some((p) => p.ProgressWorkID) ? Infinity : Math.max(0, ...runs, ...pw.map((p) => spot.get(p.ProgressWorkID) ?? 0)); const out = [...spot].filter(([id]) => { const d = store.one('TVEpisodeDetails', { WorkID: id })?.AirDate ?? store.get('Works', id)?.ReleaseDate; return d && d <= today(); }).map(([, n]) => n); if (s.EndsWhen === 'I catch up' && out.length && Math.max(...out) <= at) continue;
    l.push({ show: w.ID, spot, at, names: [w.Name, ...String(s.ExtraWords ?? '').split('\n').map((x) => x.trim())].filter((x) => x && x.length > 2) });
  }
  tales.set(store, { rev: store.rev, day: today(), l }); return l;
}
/** Would this record give a story away? A post about a show you are behind on, or an episode you have not reached. */
function hidesStory(store, table, row) {
  if (!['Posts', 'Works'].includes(table) || (table === 'Works' && row.WorkType !== 'TV Episode')) return false; const l = stories(store); if (!l.length) return false;
  if (table === 'Works') return l.some((x) => x.spot.has(row.ID) && x.spot.get(row.ID) > x.at); if (row.PostType === 'Episode') return false; const t = `${row.Name ?? ''} ${row.Summary ?? ''}`; return l.some((x) => row.WorkID !== x.show && x.names.some((n) => said(t, n)));
}
/** Would this whole record give a result away? A post about the game, or the scoreboard itself. */
export function hidesScore(store, table, row) {
  if (!row) return false; if (hidesStory(store, table, row)) return true; const by = shielded(store); if (!by.size) return false; if (table === 'MatchPeriodScores' || table === 'MatchStats') return by.has(eventOf(store, table, row));
  if (table !== 'Posts') return false; const at = row.PublishedAt ?? row.CreatedAt; const say = `${row.Title ?? ''} ${row.Name ?? ''} ${row.Summary ?? ''}`.toLowerCase();
  for (const [id] of by) { const e = store.get('Events', id); if (!e?.StartTime || (at && (at < e.StartTime || at > e.StartTime + 5 * 864e5))) continue; const names = store.where('MatchParticipants', { EventID: id }).map((p) => store.get('SportsTeams', p.TeamID)?.Name).filter(Boolean).map((n) => n.toLowerCase().split(' ').at(-1)); if (names.length && names.some((n) => say.includes(n))) return true; }
  return false;
}
/** Is this game's result hidden right now? */
export const scoreHeld = (store, eventID) => shielded(store).has(eventID);
