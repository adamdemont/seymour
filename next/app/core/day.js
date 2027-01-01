// "Your day on one page": a few calm sentences made from what the library already knows. Weather, plans, warnings, bills, birthdays and what you follow, each leading to its own record.
// Nothing is fetched or saved here, so it works with no connection. No drawing: ui/day.js draws it.
import { asDay, daysBetween, nice, niceTime, today } from './dates.js';
import { alerts, dayWord, doer, forHome, lines, sayWhen, titleFor } from './reminders.js';
import { plansBetween } from './repeat.js';
import { closedOn } from './closed.js';
import { usd } from './finance.js';
import { score, sourceName, unread } from '../modules/feeds.js';

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const many = (n, one, more = `${one}s`) => `${COUNT[n] ?? n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
const stop = (t) => (/[.!?]$/.test(t) ? t : `${t}.`);
const low = (t) => (/^(Today|Tomorrow|Yesterday)\b/.test(t) ? t.replace(/^./, (x) => x.toLowerCase()) : t);
const CLOSED = [['Banks', 'banks'], ['Mail', 'the mail'], ['Federal offices', 'federal offices'], ['Schools', 'school'], ['Trash pickup', 'trash pickup']];
const list = (l) => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

/** Bills due from today through a week from now. Each keeps the amount still owed on that date. */
export function billsSoon(store, days = 7) {
  const owed = (l) => { for (const x of [l, ...l.also]) { const r = x.table === 'ExpectedPayments' && store.byKey(x.table, x.key); if (r && Number(r.AmountDue) < 0) return { Amount: Number(r.AmountDue) - (Number(r.AmountPaid) || 0) }; } return [l, ...l.also].flatMap((x) => (store.money.get(`${x.table}|${x.key}`) ?? []).filter((m) => m.MoneyKind === 'Owed' && (!m.MoneyDate || m.MoneyDate === x.set)))[0]; };
  const all = lines(store).filter((l) => l.mine && !l.yearly && l.n >= 0 && l.n <= days && ['Due', 'Deadline'].includes(l.kind)).map((l) => ({ l, amount: Math.abs(Number(owed(l)?.Amount) || 0) })).filter((x) => x.amount > 0);
  // The same bill can be kept twice: as the payment to make and as the meter or statement it came from. Same day and same amount in two lists counts once.
  const seen = new Map(); return all.filter(({ l, amount }) => { const k = `${l.date}|${amount.toFixed(2)}`; const had = seen.get(k); if (had && had !== l.table) return false; seen.set(k, l.table); return true; });
}
/**
 * The day as sections: [{ name, lines: [[part, ...]] }]. A part is plain text, or { text, to: [table, row], shy } for words that open a record.
 * hide(code): that module is off, locked or kept off Home. What someone else is doing, surprises and quiet reminders never show their names.
 */
export function yourDay(store, { hide = () => false } = {}) {
  const now = today(); const out = []; const from = new Set(); const marks = new Map(store.all('RecordMarks').map((m) => [`${m.EntityType}|${m.EntityKey}`, m]));
  const gone = (t, r) => { const m = marks.get(`${t}|${r.Key}`); return !!(m?.IsLeftOut || m?.IsHiddenFromHome || m?.IsArchived); }; const off = (code) => hide(code); const quiet = (l) => !!(l.hush || marks.get(`${l.table}|${l.key}`)?.IsQuiet);
  const use = (code) => { if (code && code !== 'X') from.add(code); }; const to = (text, table, row, money = false) => ({ text, to: [table, row], money }); const put = (name, l) => { if (l.length) out.push({ name, lines: l }); };
  const call = (l) => (quiet(l) ? { text: 'A private reminder', to: [l.table, l.row] } : to(titleFor(store, l), l.table, l.row));
  /** A bill's record can be named by everything on it. Here its first two facts say which one it is. */
  const bill = (l) => { const x = call(l); return { ...x, text: x.text.split(/[.!?] /)[0].split(', ').slice(0, 2).join(', ').replace(/[.,]$/, '') }; };

  const day = [];
  const w = off('I05') ? null : store.all('WeatherForecasts').find((x) => x.HighF !== null && asDay(x.ForecastFor) === now && (x.PeriodType ?? 'Day') === 'Day');
  if (w) { use('I05'); const c = (w.Conditions ?? '').replace(/\.$/, ''); day.push([`${c ? `${c.replace(/^./, (x) => x.toUpperCase())}, with a` : 'A'} high of ${w.HighF}°${w.LowF === null || w.LowF === undefined ? '' : ` and a low of ${w.LowF}°`}.`]); }
  const shut = CLOSED.map(([g, n]) => [n, closedOn(store, now, g)]).filter(([, why]) => why && !/^a S/.test(why)); if (shut.length) day.push([`It is ${shut[0][1]}. ${list(shut.map(([n]) => n)).replace(/^./, (x) => x.toUpperCase())} ${shut.length === 1 && shut[0][0] !== 'banks' && shut[0][0] !== 'federal offices' ? 'is' : 'are'} closed.`]);
  if (!off('K02')) {
    const plans = plansBetween(store, now, now).filter((x) => !gone('CalendarEvents', x.e) && !doer(store, 'CalendarEvents', x.e)).sort((a, b) => (a.at ?? 0) - (b.at ?? 0)); if (plans.length) use('K02');
    for (const x of plans.slice(0, 5)) day.push([x.at ? `At ${niceTime(x.at)}: ` : 'All day: ', to(x.e.CoverTitle ?? x.e.Title, 'CalendarEvents', x.e), x.e.LocationText && !x.e.CoverTitle ? `, at ${x.e.LocationText}.` : '.']);
    if (plans.length > 5) day.push([`And ${plans.length - 5} more on your calendar.`]); if (!plans.length) day.push(['Nothing is on your calendar.']);
  }
  put('Today', day);

  const warn = alerts(store).filter((a) => !gone(a.table, a.row) && !off(a.table === 'WeatherAlerts' ? 'I05' : store.t(a.row.EntityType ?? a.table).meta.home)); for (const a of warn.slice(0, 3)) use(a.table === 'WeatherAlerts' ? 'I05' : store.t(a.row.EntityType ?? a.table).meta.home);
  put('Look at this first', [...warn.slice(0, 3).map((a) => [to(a.title, a.table, a.row), `. ${stop(a.text || 'Open it to see what to do')}`]), ...(warn.length > 3 ? [[`${many(warn.length - 3, 'more warning')} ${warn.length === 4 ? 'is' : 'are'} on Home.`]] : [])]);

  const bills = billsSoon(store).filter((x) => !off(x.l.code) && !gone(x.l.table, x.l.row)); const billed = new Set(bills.map((x) => x.l.id)); for (const x of bills.slice(0, 4)) use(x.l.code);
  const soon = forHome(store, { limit: 8 }).top.filter((l) => l.n <= 1 && l.kind !== 'Birthday' && !billed.has(l.id) && !off(l.code) && !gone(l.table, l.row)).slice(0, 3); for (const l of soon) use(l.code);
  put('Worth doing today', soon.map((l) => [call(l), `. ${stop(sayWhen(l))}`]));
  const sum = bills.reduce((n, x) => n + x.amount, 0);
  put('Money this week', bills.length ? [[`${many(bills.length, 'bill')} due in the next seven days`, ...(bills.length > 1 ? [', ', { text: usd(sum), money: true }, ' in all'] : []), '.'], ...bills.slice(0, 4).map(({ l, amount }) => [bill(l), ', ', { text: usd(amount), money: true }, `, ${low(dayWord(l.date))}.${l.quiet ? ' It pays itself.' : ''}`])] : []);

  const born = lines(store).filter((l) => l.yearly && l.kind === 'Birthday' && l.n >= 0 && l.n <= 14 && !off(l.code) && !gone(l.table, l.row)).slice(0, 3); for (const l of born) use(l.code);
  put('Birthdays', born.map((l) => { const y = Number(String(l.row.Birthdate ?? '').length === 10 ? l.row.Birthdate.slice(0, 4) : 0); const age = y ? Number(l.date.slice(0, 4)) - y : 0; return [call(l), `, ${low(dayWord(l.date))}${age > 0 && !quiet(l) ? `, turning ${age}` : ''}.`]; }));

  const fresh = off('K01') ? [] : unread(store).filter((p) => !p.IsSensitive && !gone('Posts', p) && daysBetween(asDay(p.PublishedAt ?? 0), now) <= 7); if (fresh.length) use('K01');
  const seen = new Set(); const best = fresh.slice(0, 60).map((p) => ({ p, n: score(store, p) })).sort((a, b) => b.n - a.n).filter(({ p }) => { const k = sourceName(store, p); return !seen.has(k) && seen.add(k); }).slice(0, 3);
  put('From what you follow', fresh.length ? [[`${many(fresh.length, 'new post')} this week.${best.length > 1 && fresh.length > best.length ? ` ${COUNT[best.length]} to start with:` : ''}`], ...best.map(({ p }) => [to(p.Name.replace(/(?<!\.)\.$/, ''), 'Posts', p), `, from ${stop(sourceName(store, p))}`])] : []);
  return { day: now, title: nice(now, { weekday: true }), sections: out, from: [...from] };
}
/** The same words with no links, for reading aloud and for copying. Amounts and names are left as they are. */
export const plainDay = (d) => [d.title, ...d.sections.flatMap((s) => [`${s.name}.`, ...s.lines.map((l) => l.map((x) => (typeof x === 'string' ? x : x.text)).join(''))])].join('\n');
