// Small helpers the games, hobbies, books, films and music modules share. Not a module itself.
import { addTo, asDay, daysBetween, nice, today } from '../core/dates.js';

export const usd = (n) => `${n < 0 ? '-' : ''}$${Math.abs(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const r1 = (n) => Math.round(Number(n) * 10) / 10;
export const pl = (n, one, many = `${one}s`) => `${Number(n).toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const and = (l) => (l.length < 2 ? l[0] ?? '' : l.length === 2 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
export const mins = (m) => { const n = Math.round(Number(m) || 0); const h = Math.floor(n / 60); return !h ? `${n} min` : n % 60 ? `${h} h ${n % 60} min` : `${h} h`; };
export const cap = (s) => String(s).replace(/^./, (c) => c.toUpperCase());
export const day = (v) => nice(v, { short: true, weekday: String(asDay(v) ?? '').length === 10 });
export const sum = (l, f = (x) => x) => l.reduce((a, x) => a + (Number(f(x)) || 0), 0);
export const by = (f, dir = 1) => (a, b) => { const x = f(a) ?? ''; const y = f(b) ?? ''; return x < y ? -dir : x > y ? dir : 0; };
export const tally = (l, f) => { const m = new Map(); for (const x of l) for (const k of [f(x)].flat()) if (k !== null && k !== undefined && k !== '') m.set(k, (m.get(k) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
export const month = (v) => String(asDay(v)).slice(0, 7);
export const first = (store, id) => { const p = id ? store.get('People', id) : store.me(); return p ? p.KnownBy ?? p.FirstName : 'Someone'; };
export const isMine = (store, r) => !r.PeopleGroupID && (!r.PersonID || r.PersonID === store.me()?.ID);
export const same = (store, a, b) => (a ?? store.me()?.ID) === (b ?? store.me()?.ID);
export const name = (store, t, id) => store.title(t, store.get(t, id));
export const age = (p) => { if (!p?.Birthdate) return null; const [y, m = 1, d = 1] = p.Birthdate.split('-').map(Number); const [Y, M, D] = today().split('-').map(Number); return Y - y - (M < m || (M === m && D < d) ? 1 : 0); };
export const plain = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '').replace(/^(the|a|an) /, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** Finds a person from a typed first name, whole name, or "Mom" and "me". */
export function findPerson(store, text) {
  const q = plain(text); if (!q) return null; if (['me', 'i', 'myself'].includes(q)) return store.me();
  if (['mom', 'mother', 'dad', 'father'].includes(q)) { const w = /mom|mother/.test(q) ? 'mother' : 'father'; return store.where('People', (p) => p.PersonKind !== 'Public figure' && (p.Description ?? '').startsWith(`${store.me()?.FirstName}'s ${w}`))[0] ?? null; }
  const l = store.where('People', (p) => p.PersonKind !== 'Public figure' && !p.DeathDate); const hit = l.filter((p) => plain(`${p.FirstName} ${p.LastName}`) === q || plain(p.KnownBy) === q); if (hit.length) return hit[0];
  const f = l.filter((p) => plain(p.FirstName) === q); return f.find((p) => p.LastName === store.me()?.LastName) ?? f[0] ?? null;
}
/** Reads a spreadsheet or tab-separated text, quotes and all, into objects by column heading. */
export function readCsv(text) {
  const s = String(text ?? '').replace(/^\uFEFF/, '').trim(); if (!s) return { cols: [], rows: [] };
  const line = s.split('\n')[0]; const sep = line.includes('\t') ? '\t' : line.includes(';') && !line.includes(',') ? ';' : ','; const out = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; } else if (c === '"') q = true; else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); out.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c; }
  row.push(cell); out.push(row); const cols = out.shift().map((c) => c.trim()); return { cols, rows: out.filter((r) => r.some((c) => c.trim())).map((r) => Object.fromEntries(cols.map((c, i) => [c, (r[i] ?? '').trim()]))) };
}
export const toCsv = (rows) => rows.map((r) => r.map((c) => (/[",\n]/.test(String(c ?? '')) ? `"${String(c).replace(/"/g, '""')}"` : c ?? '')).join(',')).join('\n');
/** Minutes to a clock time such as 9:05 PM, with "next day" after midnight. */
export const clockAt = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const atTime = (dayText, hhmm) => { const [y, m, d] = String(dayText).split('-').map(Number); const t = /^(\d{1,2})(?::(\d\d))?\s*(am|pm)?$/i.exec(String(hhmm ?? '').trim()); if (!t || !d) return null; let h = Number(t[1]); if (/pm/i.test(t[3] ?? '') && h < 12) h += 12; if (/am/i.test(t[3] ?? '') && h === 12) h = 0; if (h > 23) return null; return new Date(y, m - 1, d, h, Number(t[2] ?? 0)).getTime(); };
export const inYear = (v, y) => String(asDay(v) ?? '').startsWith(String(y));
export const agoText = (v) => { const n = daysBetween(v, today()); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 60 ? `${n} days ago` : n < 730 ? `${Math.round(n / 30.4)} months ago` : `${Math.round(n / 365)} years ago`; };
export const creditOf = (store, workId, roles) => { const l = store.where('WorkCredits', (c) => c.WorkID === workId && roles.includes(c.CreditRole)).sort(by((c) => c.BillingOrder ?? 99)); return and(l.slice(0, 3).map((c) => c.CreditedAs ?? (c.PersonID ? name(store, 'People', c.PersonID) : name(store, 'Organizations', c.OrganizationID)))); };
export const genresOf = (store, workId) => store.where('WorkGenres', { WorkID: workId }).map((g) => name(store, 'Genres', g.GenreID));
export const stars = (r) => (r ? `${r1(r / 2)} of 5` : '');
/** A "no" that is remembered: not now waits a month, never hides it for good. */
export const saidNo = (store, workId, pw) => !!pw?.IsHiddenFromPicks || store.where('WorkSuggestions', (s) => s.WorkID === workId && (!s.ForPersonID || s.ForPersonID === store.me()?.ID) && (s.Verdict === 'Never' || (s.Verdict === 'Not now' && daysBetween(asDay(s.AnsweredAt ?? s.SuggestedAt), today()) < 30))).length > 0;
export const notNow = (workId, why) => ({ table: 'WorkSuggestions', set: { WorkID: workId, Source: 'From my shelf', Explanation: why, Verdict: 'Not now', AnsweredAt: Date.now() } });
export const shelfOf = (store, types, personId = null) => store.where('PersonWorks', (p) => !p.PeopleGroupID && same(store, p.PersonID, personId) && types.includes(store.get('Works', p.WorkID)?.WorkType));
/** Copies you no longer have. Everything else is still yours, even one you mean to let go. */
export const GONE = ['Lost', 'Returned', 'Sold', 'Traded', 'Given away', 'Access ended'];
export const OWNED = ['Have it', 'Letting go'];
export const owned = (c) => OWNED.includes(c.Status);
/** What a rating means, and the youngest age for it here: your own age for it first, then the age the rating names. */
export function rating(store, system, code) {
  const r = code ? store.one('ContentRatings', { RatingSystem: system, Code: code }) : null;
  return { row: r, code: code ?? null, age: r ? r.OurAge ?? r.NamedAge ?? 0 : null, ours: !!r && r.OurAge !== null, order: r?.SortOrder ?? 99, says: r?.Meaning ?? null };
}
export const checked = (v) => (v ? `Checked ${nice(v, { short: true })}` : 'Not checked yet');
/** The children at your house, for a "which child" field. */
export const kidField = (extra = {}) => ({ type: 'row', table: 'People', where: ({ store }) => { const l = childIds(store); return [['PersonKind', 'is', 'Private'], ['ID', 'in', l.length ? l : [0]]]; }, ...extra });
export const childIds = (store) => {
  const fam = store.where('FamilyMembers', (f) => f.IsChild && f.IsActive !== 0).map((f) => f.PersonID); const mine = store.where('PersonRelationships', (r) => r.PersonID === store.me()?.ID && /^(Step-|Foster )?child$/i.test(r.RelationshipType)).map((r) => r.RelatedPersonID);
  return [...new Set([...fam, ...mine])].filter((id) => { const n = age(store.get('People', id)); return n !== null && n < 18 && !store.get('People', id).DeathDate; });
};
/** Everyone in the family who is still around: you first, then the rest in their own order. */
export const familyIds = (store) => [...new Set([store.me()?.ID, ...store.where('FamilyMembers', (f) => f.IsActive !== 0).sort(by((f) => f.SortOrder ?? 99)).map((f) => f.PersonID)])].filter((id) => id && !store.get('People', id)?.DeathDate);
/** The store's rule for a kind of thing: how long to send it back, and for downloads how little you may have used it. */
export function returnRule(store, orgId, kinds = []) {
  const l = store.where('StorePolicies', (p) => p.OrganizationID === orgId); return l.find((p) => kinds.includes(p.AppliesTo)) ?? l.find((p) => p.AppliesTo === 'Everything') ?? null;
}
export { addTo, asDay, daysBetween, nice, today };
/** A setting by its key, or what to use when nobody set one. */
export const setting = (store, key, usual = null) => store.one('Settings', { SettingKey: key })?.SettingValue ?? usual;

/** Lists a module's tools under the tab that shows them, in tab order, so a long list reads as short ones. Tools no tab shows go last. */
export function byTab(m) {
  const at = new Map(m.tabs.flatMap((t, i) => (t.blocks ?? []).filter((b) => b.tool).map((b, j) => [b.tool, { group: t.name, n: i * 100 + j }])).reverse()); const n = (t) => at.get(t.key)?.n ?? 9999;
  m.tools = m.tools.map((t) => ({ ...t, group: at.get(t.key)?.group ?? 'More' })).sort((a, b) => n(a) - n(b)); return m;
}
