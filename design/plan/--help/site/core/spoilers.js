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
/** Would this whole record give a result away? A post about the game, or the scoreboard itself. */
export function hidesScore(store, table, row) {
  if (!row) return false; const by = shielded(store); if (!by.size) return false; if (table === 'MatchPeriodScores' || table === 'MatchStats') return by.has(eventOf(store, table, row));
  if (table !== 'Posts') return false; const at = row.PublishedAt ?? row.CreatedAt; const say = `${row.Title ?? ''} ${row.Name ?? ''} ${row.Summary ?? ''}`.toLowerCase();
  for (const [id] of by) { const e = store.get('Events', id); if (!e?.StartTime || (at && (at < e.StartTime || at > e.StartTime + 5 * 864e5))) continue; const names = store.where('MatchParticipants', { EventID: id }).map((p) => store.get('SportsTeams', p.TeamID)?.Name).filter(Boolean).map((n) => n.toLowerCase().split(' ').at(-1)); if (names.length && names.some((n) => say.includes(n))) return true; }
  return false;
}
/** Is this game's result hidden right now? */
export const scoreHeld = (store, eventID) => shielded(store).has(eventID);
