// Straight answers for the search box, read from what the family already keeps: "mom phone", "when is the dentist", "how much did we spend on Jonesy".
// Every answer names the record it came from. Locked, covered and surprise records never answer.
import { today, nice, niceTime, addTo, daysBetween } from './dates.js';
import { yearlyCost } from './money.js';
import { eventsBetween } from './repeat.js';

const has = (r, re) => re.test(r);
const dollars = (n) => `$${Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
/** The words a name goes by, longest first, so "K-9" and "Ecto" both work. */
const called = (r) => [r.Nickname, r.KnownBy, r.FirstName, r.Name].filter((x) => x && x.length > 1);
const within = (q, name) => new RegExp(`(^|[^\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}('s|s')?($|[^\\p{L}\\p{N}])`, 'iu').test(q);

export function answers(store, q, { person = null, code = () => null, skip = new Set() } = {}) {
  const out = []; const now = today(); const w = q.toLowerCase(); if (w.trim().length < 3) return out; const { noSearch } = store.marks();
  const ok = (t, r) => r && !r.TrashedAt && !skip.has(code(t)) && !noSearch.has(`${t}|${r.Key}`) && !store.secret(t, r) && !store.isShut(t, r);
  const all = (t) => (store.tables.has(t) ? store.all(t).filter((r) => ok(t, r)) : []); const say = (label, value, note, t, r, to = null) => out.push({ label, value, note, table: t, row: r, to });
  const who = person ?? all('People').filter((p) => p.PersonKind !== 'Public figure' && called(p).some((n) => within(q, n))).sort((a, b) => (b.LastName && within(q, b.LastName) ? 1 : 0) - (a.LastName && within(q, a.LastName) ? 1 : 0))[0] ?? null;
  const thing = who ? ['People', who] : ['Pets', 'Vehicles', 'Homes'].flatMap((t) => all(t).filter((r) => called(r).some((n) => within(q, n))).map((r) => [t, r]))[0] ?? null; const name = thing && store.title(...thing);
  if (who && ok('People', who) && has(w, /\b(phone|number|call|cell|text)\b/)) for (const r of all('PersonPhones').filter((x) => x.PersonID === who.ID && !x.IsOld).sort((a, b) => (b.IsPrimary ?? 0) - (a.IsPrimary ?? 0)).slice(0, 2)) say(`${name}, ${(r.Label ?? r.PhoneType ?? 'phone').toLowerCase()}`, r.Phone, null, 'PersonPhones', r, `tel:${String(r.Phone).replace(/[^\d+]/g, '')}`);
  if (who && ok('People', who) && who.Birthdate && has(w, /\b(birthday|born|how old|age|turns?)\b/)) { const [y, m, d] = who.Birthdate.split('-').map(Number); if (m && d && !who.IsDeceased && !who.DeathDate) { let on = `${now.slice(0, 4)}-${who.Birthdate.slice(5)}`; if (on < now) on = `${Number(now.slice(0, 4)) + 1}-${who.Birthdate.slice(5)}`; const n = daysBetween(now, on); const age = y ? Number(on.slice(0, 4)) - y : null; say(`${name}'s birthday`, nice(on), `${n ? `In ${n} ${n === 1 ? 'day' : 'days'}` : 'Today'}${age && !who.IsBirthdateGuess ? `, turning ${age}` : ''}`, 'People', who); } else say(`${name} was born`, nice(who.Birthdate), null, 'People', who); }
  if (who && ok('People', who) && has(w, /\b(address|lives?|where)\b/)) { const r = all('PersonAddresses').filter((x) => x.PersonID === who.ID && !x.IsSecret && !(x.ValidUntilDate && x.ValidUntilDate < now)).sort((a, b) => (b.IsPrimary ?? 0) - (a.IsPrimary ?? 0))[0]; const a = r && store.get('Addresses', r.AddressID); if (a) say(`${name}'s address`, store.title('Addresses', a), null, 'PersonAddresses', r); }
  if (has(w, /\ballerg/)) { const p = who ?? store.me(); const l = all('Allergies').filter((r) => (thing?.[0] === 'Pets' ? r.PetID === thing[1].ID : r.PersonID === p?.ID || (!who && !r.PersonID && !r.PetID))); if (l.length) say(`${thing ? name : 'Your'} allergies`, l.slice(0, 6).map((r) => r.Name).join(', '), 'As written down here. A doctor has the last word.', 'Allergies', l[0]); }
  if (thing && has(w, /\b(cost|costs|spend|spent|spending|much)\b/)) { const y = yearlyCost(store, ...thing); if (y.lines.length) say(`${name}, last 12 months`, dollars(y.total), `${y.lines.length} payments and refunds`, ...thing, `x-money-${thing[0]}-${thing[1].ID}`); }
  const kinds = w.split(/[^\p{L}]+/u).filter((x) => x.length > 3 && !/^(when|what|where|does|expires?|expiring|card|mine|date|lost)$/.test(x));
  if (kinds.length) for (const r of all('PersonDocuments').filter((x) => x.ExpirationDate && kinds.some((k) => `${x.Name} ${x.DocumentType}`.toLowerCase().includes(k)) && (!who || x.PersonID === who.ID || (who.IsMe && !x.PersonID))).map((r) => ({ r, n: kinds.filter((k) => `${r.Name} ${r.DocumentType}`.toLowerCase().includes(k)).length })).filter((x, _, l) => x.n === Math.max(...l.map((y) => y.n))).map((x) => x.r).slice(0, 2)) { const n = daysBetween(now, r.ExpirationDate); say(r.Name, `${n < 0 ? 'Expired' : 'Expires'} ${nice(r.ExpirationDate)}`, n >= 0 && n < 400 ? `In ${n} ${n === 1 ? 'day' : 'days'}` : null, 'PersonDocuments', r); }
  if (has(w, /\b(wi-?fi|internet)\b/)) for (const r of all('Networks').filter((x) => /^(Home|Guest)$/.test(x.NetworkType ?? '') && x.SSID).slice(0, 2)) say(`${r.NetworkType} Wi-Fi name`, r.SSID, r.PasswordManagerEntry ? `The password is in your password manager, under "${r.PasswordManagerEntry}"` : 'Seymour never keeps the password', 'Networks', r);
  if (!out.length && has(w, /\b(when|next|dentist|doctor|vet|appointment|haircut|therapy|practice|game)\b/)) { const need = w.split(/[^\p{L}\p{N}-]+/u).filter((x) => x.length > 2 && !/^(when|what|the|next|our|for|does|are|and|appointment)$/.test(x) && x !== (person ? 'mom' : '')); const about = thing ? `${thing[0]}|${thing[1].Key}` : null;
    if (need.length || thing) { const hit = eventsBetween(store, now, addTo(now, 12, 'month')).filter((x) => (x.at ?? Infinity) > Date.now() && ok('CalendarEvents', x.e)).filter((x) => { const t = `${x.e.CoverTitle ?? x.e.Title}`.toLowerCase(); return need.some((k) => t.includes(k) && !(thing && called(thing[1]).some((n) => n.toLowerCase() === k))) || (about && need.length < 2 && `${x.e.EntityType}|${x.e.EntityKey}` === about); }).sort((a, b) => a.at - b.at)[0]; if (hit) say(`Next: ${hit.e.CoverTitle ?? hit.e.Title}`, `${nice(hit.day, { weekday: true })}${hit.at ? `, ${niceTime(hit.at)}` : ''}`, hit.e.LocationText ?? null, 'CalendarEvents', hit.e); } }
  return out.slice(0, 3);
}

/** How many letters apart two words are, stopping once it's more than the most allowed. Swapped neighbors count as one. */
function apart(a, b, most) {
  if (Math.abs(a.length - b.length) > most) return most + 1; let p2 = null; let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (p2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1); } p2 = p; p = c; }
  return p[b.length];
}
let words = null;
/** The word the family really uses that is closest to a misspelled one, or null. */
export function nearWord(store, x) {
  if (x.length < 4 || /\d/.test(x)) return null; if (words?.rev !== store.rev) { const m = new Map(); for (const r of store.records.values()) for (const k of new Set((r.Title ?? '').toLowerCase().split(/[^\p{L}]+/u))) if (k.length > 3) m.set(k, (m.get(k) ?? 0) + 1); words = { rev: store.rev, m }; }
  const most = x.length > 6 ? 2 : 1; let best = null; for (const [k, n] of words.m) { const d = apart(x, k, most); if (d <= most) { const s = d * 1000 + (k[0] === x[0] ? 0 : 500) - Math.min(n, 400); if (!best || s < best.s) best = { k, s }; } } return best?.k ?? null;
}
