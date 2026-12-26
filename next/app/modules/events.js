// Shared helpers for Events (K02) and Tasks (K03): days as they really are, words to dates, repeats, open hours and calendar files. Not a module.
import { addTo, asDay, clock, dayOf, daysBetween, fromDay, nice, niceTime, noonUTC, today } from '../core/dates.js';
import { eventsBetween, repeatDays } from '../core/repeat.js';
import { closedOn, holidayOn, openDay, weekday } from '../core/closed.js';
import { adults } from '../core/reminders.js';
import { readSay, groceries, assumed, PART } from '../core/words.js';
import { by, first, mins, pl, and } from './entertainment.js';

export { addTo, asDay, clock, daysBetween, dayOf, fromDay, nice, niceTime, noonUTC, today, eventsBetween, repeatDays, closedOn, openDay, weekday, by, first, mins, pl, and, groceries, assumed };
export const short = (d) => nice(d, { short: true }); export const dow = (d) => nice(d, { short: true, weekday: true });
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']; const TWO = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']; const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export const hm = (s) => { const m = /^(\d{1,2}):(\d\d)/.exec(String(s ?? '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
export const at = (day, minutes) => { const d = new Date(fromDay(day, 0)); d.setMinutes(minutes); return d.getTime(); };
export const minutesOf = (ms) => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes(); };
export const placeOf = (store, e) => e.LocationText ?? (e.EstablishmentID ? store.title('Establishments', store.get('Establishments', e.EstablishmentID)) : null) ?? (e.MeetingURL ? 'Online' : e.CallInText ? 'By phone' : null);

/** Whose time an event takes: a person's ID, or null for the whole family. */
export function whose(store, e) { if (e.CoveredByPersonID) return e.CoveredByPersonID; const c = store.get('Calendars', e.CalendarID); if (c?.PersonID) return c.PersonID; return e.ForPersonID && e.ForPersonID !== store.me()?.ID && adults(store).has(e.ForPersonID) && e.EventKind === 'Work' ? e.ForPersonID : null; }
export const isMine = (store, e) => { const w = whose(store, e); return w === null || w === store.me()?.ID; };
export const isBusy = (store, x) => x.e.ShowAs !== 'Free' && !x.missed && (x.whole ? ['Busy', 'Away'].includes(x.e.ShowAs) : store.get('Calendars', x.e.CalendarID)?.CountsAsBusy !== 0 && !(store.get('Calendars', x.e.CalendarID)?.CalendarKind === 'Subscribed'));
/** Every event from one day to another with one-time changes applied. */
export function occurrences(store, from, to) {
  const edits = new Map(); for (const c of store.all('CalendarEventChanges')) edits.set(`${c.CalendarEventID}|${asDay(c.OriginalStartAt)}`, c); const out = [];
  for (const o of eventsBetween(store, addTo(from, -21, 'day'), addTo(to, 21, 'day'))) {
    const len = o.e.EndAt ? o.e.EndAt - o.e.StartAt : null; let x = { ...o, end: o.whole || !len ? null : o.at + len, title: o.e.Title, place: placeOf(store, o.e), orig: o.day }; const c = o.e.RecurrenceRule ? edits.get(`${o.e.ID}|${o.day}`) : null;
    if (c) { if (c.ChangeType === 'Canceled') continue; const a = c.NewStartAt; x = { ...x, change: c, missed: c.ChangeType === 'You missed it', title: c.NewTitle ?? x.title, place: c.NewLocationText ?? (c.NewEstablishmentID ? store.title('Establishments', store.get('Establishments', c.NewEstablishmentID)) : x.place) }; if (c.CoveredByPersonID) x.e = { ...x.e, CoveredByPersonID: c.CoveredByPersonID }; if (a) { x.at = a; x.day = asDay(a); x.until = x.day; x.end = c.NewEndAt ?? (len ? a + len : null); } }
    if (x.until >= from && x.day <= to) out.push(x);
  }
  // A date moved off a day off, or an extra date, still counts.
  const have = new Set(out.map((x) => x.change?.ID).filter(Boolean)); for (const c of edits.values()) { const e = store.get('CalendarEvents', c.CalendarEventID); if (have.has(c.ID) || !c.NewStartAt || !['Moved', 'Extra date'].includes(c.ChangeType) || !e || e.Status === 'Canceled' || store.secret('CalendarEvents', e)) continue; const day = asDay(c.NewStartAt); if (day < from || day > to) continue; out.push({ e, day, until: day, whole: false, at: c.NewStartAt, end: c.NewEndAt ?? (e.EndAt ? c.NewStartAt + (e.EndAt - e.StartAt) : null), title: c.NewTitle ?? e.Title, place: c.NewLocationText ?? placeOf(store, e), orig: asDay(c.OriginalStartAt), change: c }); }
  return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : (a.at ?? 0) - (b.at ?? 0)));
}
/** Start and end with getting ready, the trip and rest counted. */
export const span = (x) => ({ from: x.at - ((x.e.TravelMinutes ?? 0) + (x.e.GetReadyMinutes ?? 0) + (x.e.ArriveEarlyMinutes ?? 0)) * 6e4, to: (x.end ?? x.at + 36e5) + ((x.e.TravelMinutes ?? 0) + (x.e.RecoverMinutes ?? 0)) * 6e4 });
export const when = (x) => (x.whole ? 'All day' : `${niceTime(x.at)}${x.end && x.end - x.at < 864e5 ? ` to ${niceTime(x.end)}` : ''}`);
export const eventChoices = (store, { from = today(), to = addTo(today(), 120, 'day'), keep = () => true } = {}) => { const seen = new Set(); return occurrences(store, from, to).filter((x) => !seen.has(x.e.ID) && seen.add(x.e.ID) && keep(x.e)).map((x) => ({ value: x.e.ID, label: `${x.title}, ${short(x.day)}` })); };
export const nextOf = (store, e) => occurrences(store, today(), addTo(today(), 400, 'day')).find((x) => x.e.ID === e.ID) ?? { e, day: dayOf('CalendarEvents', e, 'StartAt'), at: e.StartAt, end: e.EndAt, title: e.Title, place: placeOf(store, e), whole: !!e.IsAllDay };

/** The defaults that fit an event, the most exact one winning. */
export function defaultsFor(store, e) {
  const fits = store.where('EventDefaults', (d) => d.IsOn && d.EventKind === e.EventKind && (!d.ForPersonID || d.ForPersonID === e.ForPersonID) && (!d.EstablishmentID || d.EstablishmentID === e.EstablishmentID) && (!d.MatchWords || d.MatchWords.split(',').some((w) => String(e.Title ?? '').toLowerCase().includes(w.trim().toLowerCase()))));
  const rank = (d) => (d.MatchWords ? 4 : 0) + (d.ForPersonID ? 2 : 0) + (d.EstablishmentID ? 8 : 0); const out = { from: [] }; for (const d of fits.sort((a, b) => rank(a) - rank(b))) { out.from.push(d.Name); for (const k of ['DurationMinutes', 'GetReadyMinutes', 'ArriveEarlyMinutes', 'RecoverMinutes', 'ReminderMinutes', 'TravelMode', 'QuestionsText', 'AfterText', 'LifeArea', 'ShowAs', 'IsPrivate', 'CoverTitle']) if (d[k] !== null && d[k] !== undefined && d[k] !== '' && !(k === 'IsPrivate' && !d[k])) out[k] = d[k]; if (d.BringText) out.BringText = [...new Set([out.BringText, d.BringText].filter(Boolean).join(', ').split(', '))].join(', '); } return out;
}

/* ---- Words to dates ---- */
export const nextWeekday = (n, from = today()) => { let d = addTo(from, 1, 'day'); while (weekday(d) !== n) d = addTo(d, 1, 'day'); return d; };
/** Reads a sentence with the shared reader (core/words.js), then adds the person and the place when they are ones you have. */
export function readWords(store, text) {
  const r = readSay(text); let s = r.title; const o = { ...r, place: null, person: null }; if (o.at === null && PART[o.partOfDay] !== undefined) o.at = PART[o.partOfDay];
  const low = ` ${s.toLowerCase()} `; const est = store.all('Establishments').filter((x) => x.Name && x.Name.length > 3 && new RegExp(`\\b(at|in) (the )?${x.Name.toLowerCase().replace(/^the /, '').replace(/[^a-z0-9 ]/g, '.')}\\b`).test(low)).sort((a, b) => b.Name.length - a.Name.length)[0]; if (est) { o.place = est; s = s.replace(new RegExp(`\\b(at|in) (the )?${est.Name.replace(/^the /i, '').replace(/[^A-Za-z0-9 ]/g, '.')}\\b`, 'i'), ' '); }
  const m = /\b(?:with|for|call|text|visit|see|pick up|drop off) ([A-Z][\w'’]+(?: [A-Z][\w'’]+)?)/i.exec(s); if (m) { const w = m[1].toLowerCase(); const one = w.split(' ')[0]; const fits = (y) => store.all('People').find((p) => p.PersonKind !== 'Public figure' && !p.DeathDate && [p.KnownBy, p.FirstName, `${p.FirstName} ${p.LastName}`].some((x) => x && x.toLowerCase() === y)) ?? null; o.person = fits(w) ?? fits(one); }
  o.title = s.replace(/\s+/g, ' ').trim().replace(/^./, (c) => c.toUpperCase()); return o;
}
const KINDS = [['Appointment', /dentist|doctor|dr\.|checkup|exam|vet\b|therap|counsel|shots?|haircut|clinic|surgery|lab|appointment/], ['Interview', /interview|phone screen/], ['Game', /game|match|tournament/], ['Class', /class|lesson|practice|rehearsal|school/], ['Service visit', /plumber|furnace|repair|electrician|inspection|delivery|tune-up|oil change/], ['Birthday', /birthday/], ['Meeting', /meeting|conference|board/], ['Travel', /flight|train|airport|trip/], ['Show', /concert|show\b|movie|play\b|recital/], ['Volunteer', /volunteer/], ['Work', /shift|^work\b|\bon call\b/], ['Social', /dinner|lunch|coffee|drinks|party|brunch|visit|book club/]];
export const kindOf = (title) => KINDS.find(([, re]) => re.test(String(title ?? '').toLowerCase()))?.[0] ?? 'Other';

/* ---- Repeats ---- */
const ORD = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', '-1': 'last' };
export function saysRule(rule, start) {
  if (!rule) return 'One time'; const r = Object.fromEntries(String(rule).split(';').map((x) => x.split('='))); const n = Number(r.INTERVAL) || 1; const unit = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' }[r.FREQ]; const every = n === 1 ? `Every ${unit}` : n === 2 ? `Every other ${unit}` : `Every ${n} ${unit}s`; let on = '';
  if (r.BYDAY === 'MO,TU,WE,TH,FR') return 'Every weekday'; if (r.BYDAY) { const l = r.BYDAY.split(',').map((x) => /^(-?\d)?([A-Z]{2})$/.exec(x)).filter(Boolean); on = l.some((m) => m[1]) ? ` on the ${l.map((m) => `${ORD[m[1]] ?? m[1]} ${DAYS[TWO.indexOf(m[2])]}`).join(' and ')}` : ` on ${and(l.map((m) => DAYS[TWO.indexOf(m[2])]))}`; } else if (r.BYMONTHDAY) on = r.BYMONTHDAY === '-1' ? ' on the last day' : ` on day ${r.BYMONTHDAY}`; else if (unit === 'week' && start) on = ` on ${DAYS[weekday(asDay(start))]}`;
  return `${every}${on}${r.COUNT ? `, ${r.COUNT} times` : ''}`;
}
export const PATTERNS = { 'Every week': () => 'FREQ=WEEKLY', 'Every other week': () => 'FREQ=WEEKLY;INTERVAL=2', 'Every so many days': (d, n) => `FREQ=DAILY;INTERVAL=${Math.max(1, Math.round(n || 10))}`, 'Same date every month': () => 'FREQ=MONTHLY', 'Same weekday every month': (d) => { const w = Math.ceil(Number(d.slice(8)) / 7); return `FREQ=MONTHLY;BYDAY=${w > 4 ? -1 : w}${TWO[weekday(d)]}`; }, 'Last weekday of its kind': (d) => `FREQ=MONTHLY;BYDAY=-1${TWO[weekday(d)]}`, 'Every weekday': () => 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', 'Every year': () => 'FREQ=YEARLY' };
/** The days a rule really falls on, with days off skipped or moved. */
export function realDays(store, rule, start, skip, group, until, n = 6) { const out = []; for (const d of repeatDays(rule, start, start, until && until < addTo(start, 900, 'day') ? until : addTo(start, 900, 'day'))) { const why = skip && skip !== 'No' ? closedOn(store, d, group) : null; const off = why && !/^a S/.test(why) ? why : null; if (!off) out.push({ day: d }); else if (skip === 'Skip it') out.push({ day: d, off, gone: true }); else out.push({ day: openDay(store, d, /before/.test(skip) ? 'Day before' : 'Day after', group).day, off, was: d }); if (out.length >= n) break; } return out; }

/* ---- Open hours ---- */
const onDay = (rule, d) => { const w = weekday(d); const r = rule.DayOfWeek; return (r === 'Every day' || r === DAYS[w] || (r === 'Weekdays' && w > 0 && w < 6) || (r === 'Weekends' && (w === 0 || w === 6))) && (!rule.FromDate || rule.FromDate <= d) && (!rule.UntilDate || rule.UntilDate >= d); };
export const inZone = (ms, zone) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return { day: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) }; };
export const zoneTime = (ms, zone) => new Date(ms).toLocaleTimeString('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' });
export function busySpans(store, from, to, { me = true } = {}) { return occurrences(store, addTo(from, -1, 'day'), to).filter((x) => x.at && !x.whole && isBusy(store, x) && (!me || isMine(store, x.e))).map((x) => ({ ...span(x), x })); }
/** Times that are open for me (and for them, when their hours are known). */
export function openTimes(store, { from, to, minutes, call = false, person = null, step = 30, perDay = 2, most = 6, hours = null }) {
  const me = store.me()?.ID; const mine = store.where('AvailabilityRules', (r) => !r.PersonID || r.PersonID === me); const theirs = person ? store.where('AvailabilityRules', { PersonID: person.ID }) : []; const busy = busySpans(store, from, to); const out = []; const len = minutes * 6e4;
  for (let d = from, g = 0; d <= to && g < 90; d = addTo(d, 1, 'day'), g++) {
    let wins = hours ? [hours] : mine.filter((r) => (r.RuleType === 'Open for plans' || !r.RuleType || (call && r.RuleType === 'Calls only')) && onDay(r, d)).map((r) => [hm(r.StartTime), hm(r.EndTime)]).filter((w) => w[1] > w[0]).sort((a, b) => a[0] - b[0]); if (!hours && !mine.length) wins = [[540, 1200]]; let n = 0; let last = 0; const off = store.where('CalendarEvents', (e) => e.ShowAs === 'Away' && dayOf('CalendarEvents', e, 'StartAt') <= d && (dayOf('CalendarEvents', e, 'EndAt') ?? dayOf('CalendarEvents', e, 'StartAt')) >= d).length; if (off || (!hours && holidayOn(store, d))) continue;
    for (const [a, b] of wins) for (let m = a; m + minutes <= b && n < perDay; m += step) { const s = at(d, m); const e = s + len; if (s < clock.now() + 36e5 || s < last || busy.some((x) => x.from < e && x.to > s)) continue; if (theirs.length && !theirs.some((r) => { const z = inZone(s, r.TimeZone ?? 'America/New_York'); return onDay(r, z.day) && hm(r.StartTime) <= z.min && z.min + minutes <= hm(r.EndTime); })) continue; out.push({ day: d, at: s, end: e }); n++; last = hours ? 0 : e + 36e5; }
    if (out.length >= most) break;
  }
  return out.slice(0, most);
}

/* ---- Calendar files ---- */
const esc = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1'); const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, ''); const fold = (l) => (l.length <= 74 ? l : l.match(/.{1,72}/gu).join('\r\n ')); const flat = (d) => d.replace(/-/g, '');
/** items: [{ uid, title, day, until?, at?, end?, place?, note?, url?, alarm? }] */
export function makeIcs(items, name) { return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Seymour//Calendar//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(name)}`, ...items.flatMap((x) => ['BEGIN:VEVENT', `UID:${x.uid}@seymour`, `DTSTAMP:${stamp(clock.now())}`, ...(x.at ? [`DTSTART:${stamp(x.at)}`, `DTEND:${stamp(x.end ?? x.at + 36e5)}`] : [`DTSTART;VALUE=DATE:${flat(x.day)}`, `DTEND;VALUE=DATE:${flat(addTo(x.until ?? x.day, 1, 'day'))}`]), `SUMMARY:${esc(x.title)}`, ...(x.place ? [`LOCATION:${esc(x.place)}`] : []), ...(x.note ? [`DESCRIPTION:${esc(x.note)}`] : []), ...(x.url ? [`URL:${x.url}`] : []), ...(x.alarm ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(x.title)}`, `TRIGGER:-PT${x.alarm}M`, 'END:VALARM'] : []), 'END:VEVENT']), 'END:VCALENDAR'].map(fold).join('\r\n'); }
/** Reads the events out of a calendar file. */
export function readIcs(text) {
  const lines = String(text ?? '').replace(/\r?\n[ \t]/g, '').split(/\r?\n/); const out = []; let e = null; let depth = 0; let name = null; const un = (s) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1'); const time = (v, p) => { const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d\d(Z)?)?$/.exec(v); if (!m) return null; const day = `${m[1]}-${m[2]}-${m[3]}`; if (!m[4] || /VALUE=DATE(?!-)/.test(p)) return { day }; return { day, at: m[6] ? Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5]) : at(day, Number(m[4]) * 60 + Number(m[5])) }; };
  for (const l of lines) { const m = /^([A-Z-]+)((?:;[^:]*)?):(.*)$/i.exec(l.trim()); if (!m) continue; const [, k0, p, v] = m; const k = k0.toUpperCase(); if (k === 'X-WR-CALNAME') name = un(v); else if (k === 'BEGIN' && v === 'VEVENT') { e = {}; depth = 0; } else if (k === 'BEGIN' && e) depth++; else if (k === 'END' && v === 'VEVENT') { if (e?.start && e.title) out.push(e); e = null; } else if (k === 'END' && e) depth--; else if (e && !depth) { if (k === 'SUMMARY') e.title = un(v); if (k === 'DTSTART') e.start = time(v, p); if (k === 'DTEND') e.end = time(v, p); if (k === 'UID') e.uid = v; if (k === 'RRULE') e.rule = v; if (k === 'LOCATION') e.place = un(v); if (k === 'URL') e.url = v; if (k === 'DESCRIPTION') e.note = un(v); if (k === 'STATUS' && v === 'CANCELLED') e.canceled = true; } }
  return { name, events: out };
}

/* ---- Money for a day ---- */
export const usd = (n) => `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 })}`;
/** What a dish holds that a diet forbids. */
const AVOID = { vegetarian: /chicken|beef|pork|ham|bacon|meat|sausage|turkey|fish|shrimp|gelatin/i, vegan: /chicken|beef|pork|ham|bacon|meat|sausage|turkey|fish|shrimp|gelatin|milk|butter|cheese|egg|honey/i, gluten: /wheat|barley|rye|flour|bread/i, dairy: /milk|butter|cheese|cream/i, peanut: /peanut/i, nut: /\bnuts?\b|almond|walnut|pecan|cashew|peanut/i, egg: /\begg/i, shellfish: /shrimp|crab|lobster/i, soy: /\bsoy/i };
export const avoids = (words, dish) => { const w = String(words ?? '').toLowerCase(); return Object.entries(AVOID).some(([k, re]) => (k === 'nut' ? /\b(tree )?nuts?\b/.test(w.replace(/peanuts?/g, '')) : w.includes(k)) && re.test(`${dish.Name} ${dish.ContainsText ?? ''}`)); };
/** Days off by group: Map(group -> Map(day -> name)), weekends left out. */
export const OFF_GROUPS = ['Federal offices', 'State offices', 'City offices', 'Courts', 'Banks', 'Mail', 'Schools', 'Stock markets', 'Trash pickup', 'My job'];
export function daysOff(store, from, to, groups = OFF_GROUPS) { const out = new Map(); for (const g of groups) { const m = new Map(); for (let d = from; d <= to; d = addTo(d, 1, 'day')) { const why = closedOn(store, d, g); if (why && !/^a S(atur|un)day$/.test(why)) m.set(d, why); } if (m.size) out.set(g, m); } return out; }
