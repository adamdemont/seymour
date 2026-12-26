// Shared logic for the five nature modules (J01, J03, J04, J05, J06). Not a module.
import { addTo, asDay, daysBetween, fromDay, nice, niceTime, today } from '../core/dates.js';
import { hazardsOf } from './pets.js';
export { hazardsOf };

export const num = (v, d = null) => { if (v === null || v === undefined || v === '') return d; const n = Number(v); return Number.isFinite(n) ? n : d; };
export const r1 = (n) => Math.round(Number(n) * 10) / 10;
export const r2 = (n) => Math.round(Number(n) * 100) / 100;
export const sum = (l, f = (x) => x) => l.reduce((a, x) => a + (num(f(x), 0)), 0);
export const plural = (n, w, ws) => `${n} ${n === 1 ? w : ws ?? `${w}s`}`;
export const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : '');
export const low = (t) => { const x = String(t ?? ''); return /^[A-Z][a-z']*( |,|\.|$)/.test(x) ? x[0].toLowerCase() + x.slice(1) : x; };
export const and = (l) => { const x = l.filter(Boolean); return x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x.at(-1)}`; };
export const d = (v) => (v ? nice(v, { short: true }) : 'no date');
export const by = (f, dir = 1) => (a, b) => { const x = f(a) ?? ''; const y = f(b) ?? ''; return x < y ? -dir : x > y ? dir : 0; };
export const T = (s, t, id) => (id ? s.title(t, s.get(t, id)) : '');
export const key = (table, k) => ({ store }) => store.byKey(table, k)?.ID ?? null;
export const who = (s, id) => { const p = id ? s.get('People', id) : s.me(); return p ? p.KnownBy ?? p.FirstName : 'Someone'; };
export const from = (l, note) => ({ label: 'Where this comes from', value: l ?? 'Not written down', note: note ?? '' });
export const say = (headline, more = {}) => ({ headline, ...more });
export const daysAgo = (v, now = today()) => { const n = daysBetween(v, now); return n === 0 ? 'today' : n === 1 ? 'yesterday' : n < 0 ? (n === -1 ? 'tomorrow' : `in ${-n} days`) : n < 60 ? `${n} days ago` : d(v); };
export const hours = (min) => { const h = Math.floor(min / 60); const m = Math.round(min % 60); return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`; };

// ---------------------------------------------------------------- sources: every fact says where it came from and when it was checked
export const DRAFT = /draft|from memory|sample/i;
export const checked = (r) => (r?.CheckedDate && !DRAFT.test(r.SourceName ?? '') ? `Checked ${d(r.CheckedDate)}` : 'Not checked yet');
export const src = (r) => (!r ? 'No source yet' : `${DRAFT.test(r.SourceName ?? '') && !/^sample|sample copy/i.test(r.SourceName ?? '') ? "Seymour's draft" : r.SourceName ?? 'No source named'}. ${checked(r)}.`);
export const srcLine = (r) => ({ label: 'Where this comes from', value: checked(r), note: DRAFT.test(r?.SourceName ?? '') ? "Seymour's own draft. Compare it with an official page before you count on it." : r?.SourceName ?? 'No source named' });
export const links = (...l) => { const seen = new Set(); return l.flat().filter((x) => x?.url && /^https:/.test(x.url) && !/example\.(com|org)/.test(x.url) && !seen.has(x.url) && seen.add(x.url)); };
export const linkOf = (r, label) => (r?.SourceURL ? { label: label ?? String(r.SourceName ?? 'Official page').replace(/ \(sample copy\)/, ''), url: r.SourceURL } : r?.InfoURL ? { label: label ?? 'Read more', url: r.InfoURL } : null);
export const NOT_SAFE = "This can't tell you it is safe.";

// ---------------------------------------------------------------- facts copied from public services (sample copies in the example library)
export function facts(s, prefix, place) {
  const keys = new Set([place?.PlaceKey, place?.CountyKey].filter(Boolean)); return s.where('Facts', (f) => String(f.FactKey).startsWith(prefix) && (!place || keys.has(f.PlaceKey) || (f.EntityType === 'SavedPlaces' && f.EntityKey === place.Key)));
}
export const factVal = (f) => `${f.ValueText ?? f.ValueNumber ?? 'Not known'}${f.ValueText || !f.Unit ? '' : ` ${f.Unit}`}`;
export const factLine = (f) => ({ label: f.Label, value: factVal(f), note: `${f.SourceName}${f.AsOfDate ? `, ${d(f.AsOfDate)}` : ''}` });

// ---------------------------------------------------------------- places, distance, sky
export { STATES, stateCode, stateOfPlace } from '../live/look-nature-near.js';
export const home = (s) => s.byKey('SavedPlaces', 'place-home') ?? s.where('SavedPlaces', { IsDefault: 1 })[0] ?? s.all('SavedPlaces')[0] ?? null;
export const homeId = ({ store }) => home(store)?.ID ?? null;
export const placeField = (more = {}) => ({ key: 'place', label: 'Which place', type: 'row', table: 'SavedPlaces', default: homeId, ...more });
export function pointOf(s, row) { if (row?.Latitude !== null && row?.Latitude !== undefined && row?.Longitude !== null) return { lat: row.Latitude, lng: row.Longitude, own: true }; const h = home(s); return h?.Latitude ? { lat: h.Latitude, lng: h.Longitude, own: false } : null; }
export function miles(a, b) { if (!a || !b) return null; const R = Math.PI / 180; const x = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lng - a.lng) * R / 2) ** 2; return 3958.8 * 2 * Math.asin(Math.sqrt(x)); }

const RAD = Math.PI / 180; const J2000 = 946728e6; const E = RAD * 23.4397;
const eq = (l, b) => ({ ra: Math.atan2(Math.sin(l) * Math.cos(E) - Math.tan(b) * Math.sin(E), Math.cos(l)), dec: Math.asin(Math.sin(b) * Math.cos(E) + Math.cos(b) * Math.sin(E) * Math.sin(l)) });
const sunEq = (n) => { const M = RAD * (357.5291 + 0.98560028 * n); return eq(M + RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + RAD * 102.9372 + Math.PI, 0); };
const moonEq = (n) => { const L = RAD * (218.316 + 13.176396 * n); const M = RAD * (134.963 + 13.064993 * n); const F = RAD * (93.272 + 13.22935 * n); return { ...eq(L + RAD * 6.289 * Math.sin(M), RAD * 5.128 * Math.sin(F)), dist: 385001 - 20905 * Math.cos(M) }; };
const alt = (c, n, p) => { const H = RAD * (280.16 + 360.9856235 * n + p.lng) - c.ra; const f = RAD * p.lat; return Math.asin(Math.sin(f) * Math.sin(c.dec) + Math.cos(f) * Math.cos(c.dec) * Math.cos(H)) / RAD; };
export const sunAlt = (ms, p) => { const n = (ms - J2000) / 864e5; return alt(sunEq(n), n, p); };
export const moonAlt = (ms, p) => { const n = (ms - J2000) / 864e5; return alt(moonEq(n), n, p); };
/** How much of the moon is lit (0 to 1) and whether it is growing. */
export function moon(ms) {
  const n = (ms - J2000) / 864e5; const S = sunEq(n); const m = moonEq(n); const phi = Math.acos(Math.sin(S.dec) * Math.sin(m.dec) + Math.cos(S.dec) * Math.cos(m.dec) * Math.cos(S.ra - m.ra)); const inc = Math.atan2(149598e3 * Math.sin(phi), m.dist - 149598e3 * Math.cos(phi)); const ang = Math.atan2(Math.cos(S.dec) * Math.sin(S.ra - m.ra), Math.sin(S.dec) * Math.cos(m.dec) - Math.cos(S.dec) * Math.sin(m.dec) * Math.cos(S.ra - m.ra));
  const lit = (1 + Math.cos(inc)) / 2; const grow = ang < 0; return { lit, grow, name: lit < 0.03 ? 'New moon' : lit > 0.97 ? 'Full moon' : Math.abs(lit - 0.5) < 0.07 ? (grow ? 'First quarter' : 'Last quarter') : lit < 0.5 ? (grow ? 'Growing crescent' : 'Shrinking crescent') : grow ? 'Growing, more than half' : 'Shrinking, more than half' };
}
/** One night, noon to noon: dark minutes, dark minutes with no moon up, and when the best part starts and ends. */
export function night(day, p) {
  const t0 = fromDay(day, 12); let dark = 0; let free = 0; let best = null; let run = null; let set = null; let rise = null; const step = 10;
  for (let i = 0; i < 144; i++) { const t = t0 + i * step * 6e4; const s = sunAlt(t, p); if (s < -0.8 && set === null) set = t; if (s > -0.8 && set !== null && rise === null) rise = t; if (s < -18) { dark += step; if (moonAlt(t, p) < 0) { free += step; run = run ? { ...run, to: t + step * 6e4 } : { from: t, to: t + step * 6e4 }; if (!best || run.to - run.from > best.to - best.from) best = run; continue; } } run = null; }
  return { day, dark, free, best, set, rise, moon: moon(t0 + 12 * 36e5) };
}
export function daylight(day, p) { const t0 = fromDay(day, 0); let up = null; let down = null; for (let i = 0; i < 288; i++) { const t = t0 + i * 3e5; const a = sunAlt(t, p) > -0.8; if (a && up === null) up = t; if (!a && up !== null && down === null) down = t; } return { up, down, minutes: up && down ? Math.round((down - up) / 6e4) : null }; }

// ---------------------------------------------------------------- health that matters outdoors
export const asthma = (s) => s.where('MedicalConditions', (c) => /asthma/i.test(`${c.Name} ${c.CommonName ?? ''}`) && !/resolved|past|gone/i.test(c.Status ?? '')).map((c) => who(s, c.PersonID));
export const pollen = (s, re = /pollen|ragweed|grass|tree/i) => s.where('Allergies', (a) => re.test(JSON.stringify(a))).map((a) => ({ who: who(s, a.PersonID), a }));
export const moldAllergy = (s) => s.where('Allergies', (a) => /mold|spore|mildew/i.test(JSON.stringify(a))).map((a) => who(s, a.PersonID));
export const poisonHelp = (s) => { const h = s.byKey('HelpLines', 'i-hl-poison') ?? s.where('HelpLines', (x) => x.NumberKind === 'Poison help')[0]; return h ? { label: h.Label, value: h.Phone, note: 'Free, day and night. Call now, even with no symptoms.' } : { label: 'Poison Help', value: '1-800-222-1222', note: 'Free, day and night' }; };
export const petPoison = (s) => s.where('HelpLines', (h) => h.NumberKind === 'Poison help' && h.Topic === 'Animals').map((h) => ({ label: h.Label, value: h.Phone, note: 'Day and night. A fee may apply.' }));
export const POISON_LINK = { label: 'Poison Control', url: 'https://www.poison.org' };

// ---------------------------------------------------------------- narrowing a living thing down from what you saw
const W = { Always: 3, Usually: 2, Sometimes: 1, Never: 0 };
export const up = (s, sp) => { const out = []; let x = sp; const seen = new Set(); while (x && !seen.has(x.ID)) { seen.add(x.ID); out.push(x); x = s.get('Species', x.ParentSpeciesID); } return out; };
export const traitsOf = (s, sp) => { const own = s.where('SpeciesTraits', { SpeciesID: sp.ID }); const have = new Set(own.map((t) => t.TraitKind)); return [...own, ...up(s, sp).slice(1).flatMap((p) => s.where('SpeciesTraits', { SpeciesID: p.ID })).filter((t) => !have.has(t.TraitKind))]; };
/** The choices the guide knows for one question, from the rows in SpeciesTraits. */
export const choices = (kind, group) => ({ store: s }) => { const ids = group ? new Set(s.where('Species', group).map((x) => x.ID)) : null; return ['', ...new Set(s.where('SpeciesTraits', (t) => t.TraitKind === kind && (!ids || ids.has(t.SpeciesID))).map((t) => t.TraitValue).sort())]; };
export function narrow(s, group, ans) {
  const asked = Object.entries(ans).filter(([, v]) => v !== null && v !== undefined && v !== ''); if (!asked.length) return [];
  return s.where('Species', group).map((sp) => { const tr = traitsOf(s, sp); let score = 0; const why = []; const against = []; const open = [];
    for (const [kind, v] of asked) { const l = tr.filter((t) => t.TraitKind === kind); const hit = l.find((t) => t.TraitValue === v); if (hit && hit.HowOften !== 'Never') { score += W[hit.HowOften]; why.push(`${kind.toLowerCase()}: ${low(v)}${hit.HowOften === 'Sometimes' ? ' (sometimes)' : ''}`); } else if (hit) { score -= 5; against.push(`never ${low(v)}`); } else if (l.length) { score -= l.some((t) => t.HowOften === 'Always') ? 4 : 2; against.push(`${kind.toLowerCase()} is ${low(l[0].TraitValue)}`); } else open.push(kind.toLowerCase()); }
    return { sp, score, why, against, open, tr }; }).filter((x) => x.why.length && x.score > 0).sort((a, b) => b.score - a.score || a.against.length - b.against.length);
}
/** What the answers allow us to say: never one name while others fit as well, or while an answer speaks against it. */
export function verdict(l, asked, name = (x) => x.sp.CommonName) {
  if (!l.length) return 'Not sure. Nothing in our guide fits that.';
  const or = (q) => (q.length < 3 ? q.join(' or ') : `${q.slice(0, -1).join(', ')} or ${q.at(-1)}`); const no = (x) => x.against?.length ?? 0; const top = l[0]; const close = l.filter((x) => x.score >= top.score - 1 && no(x) <= no(top)); const names = [...new Set(close.map(name))];
  if (no(top)) return `Not sure. Nothing fits all your answers. Nearest: ${or(names.slice(0, 3))}.`;
  if (names.length > 1) return `Not sure yet. It could be ${or(names.slice(0, 4))}${names.length > 4 ? `, and ${names.length - 4} more fit too` : ''}.`;
  return asked < 3 ? `Maybe ${names[0]}. Answer ${3 - asked === 1 ? 'one more question' : 'two more questions'} to be surer.` : `Best fit in our guide: ${names[0]}.`;
}
export const askedOf = (ans) => Object.values(ans).filter(Boolean).length;
/** Look-alikes, dangerous ones first, from both sides of the pair. */
export function lookAlikes(s, sp) {
  const ids = new Set(up(s, sp).map((x) => x.ID)); return s.where('SpeciesLookAlikes', (l) => ids.has(l.SpeciesID) || ids.has(l.LookAlikeSpeciesID)).map((l) => ({ l, other: s.get('Species', ids.has(l.SpeciesID) ? l.LookAlikeSpeciesID : l.SpeciesID) })).filter((x) => x.other).sort((a, b) => Number(b.l.IsDangerousMixUp ?? 0) - Number(a.l.IsDangerousMixUp ?? 0));
}
const SEV = { 'Can kill': 4, Severe: 3, Moderate: 2, Mild: 1, Unknown: 0 };
export const worst = (l) => [...l].sort((a, b) => (SEV[b.Severity] ?? 0) - (SEV[a.Severity] ?? 0));
export const harm = (s, sp, affects) => worst(hazardsOf(s, sp.ID).filter((h) => h.HazardType !== 'None listed by this source' && (!affects || affects.includes(h.Affects))));
export const nameOf = (sp) => (sp ? `${sp.CommonName}${sp.ScientificName ? ` (${sp.ScientificName})` : ''}` : 'Not named');

// ---------------------------------------------------------------- guides and steps
export const guide = (s, k) => s.where('NatureGuides', { GuideKey: k })[0] ?? s.byKey('NatureGuides', k);
export const guideSteps = (s, g) => (g ? s.where('NatureGuideSteps', { NatureGuideID: g.ID }).sort((a, b) => a.SortOrder - b.SortOrder) : []);
export const stepLine = (x) => `${x.StepKind === "Don't" ? "Don't: " : x.StepKind === 'Good to know' ? 'Good to know: ' : ''}${x.StepText}${x.WhyText ? `${/[.!?]$/.test(x.StepText) ? '' : '.'} ${x.WhyText}` : ''}`;
export const inMonth = (a, b, md) => (!a || !b ? null : a <= b ? md >= a && md <= b : md >= a || md <= b);
export const md = (day) => asDay(day).slice(5, 10);
export const mdNice = (m) => (m ? nice(`2000-${m}`).replace(/, 2000$/, '') : '');
export const yearsOf = (l, f) => { const o = {}; for (const x of l) { const y = String(asDay(f(x)) ?? '').slice(0, 4); if (y) o[y] = (o[y] ?? 0) + 1; } return Object.entries(o).sort().map(([label, value]) => ({ label, value })); };
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const csv = (rows) => rows.map((r) => r.map((c) => { const t = String(c ?? ''); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(',')).join('\n');
export { addTo, asDay, daysBetween, fromDay, nice, niceTime, today };
