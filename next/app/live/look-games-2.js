// Open facts from Wikidata (CC0) for films, games, albums and the people who make them. Nothing is saved for a name that fits two different works: the person adds the year first.
import { addTo, asDay, clock } from '../core/dates.js';
import { NoAnswer } from './net.js';
import { num, str } from './keep.js';

const DAY = 24 * 60; const CREDIT = 'Facts from Wikidata, free to use (CC0).'; const now = () => asDay(clock.now());
export const flat = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/^\s*(the|a|an) /, '').trim();
const quote = (t) => String(t ?? '').replace(/[\\"\u0000-\u001f]/g, ' ').slice(0, 120).trim(); const qid = (v) => /(Q\d+)$/.exec(v ?? '')?.[1] ?? null; const yearOf = (d) => Number(/^-?\d{4}/.exec(d ?? '')?.[0]) || null;
const LABEL = 'SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul,es,fr,de,it,ja". }';
/** One question to Wikidata's query service, as plain rows of text. */
export async function sparql(net, words, q) { const a = await net.json('wikidata', words, `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q.replace(/\s+/g, ' ').trim())}`); return (Array.isArray(a?.results?.bindings) ? a.results.bindings : []).map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, typeof v?.value === 'string' ? v.value : null]))); }

const KIND = { Movie: ['Q11424'], 'Short film': ['Q11424'], 'Video game': ['Q7889'], Album: ['Q482994', 'Q169930'], Song: ['Q7366', 'Q134556', 'Q105543609'], 'Classical work': ['Q105543609'] }; const BY = { Movie: 'wdt:P57', 'Short film': 'wdt:P57', Album: 'wdt:P175', Song: 'wdt:P175', 'Classical work': 'wdt:P86' };
/** Which of the things found is the one: the same name, then the same maker, then the year. Two that fit equally is no answer. */
export function choose(rows, { name, year = null, by = null }) {
  const m = new Map(); for (const r of rows) { const id = qid(r.item); if (!id) continue; const x = m.get(id) ?? { id, names: new Set(), by: new Set(), year: null }; for (const n of [r.itemLabel, r.said]) if (n) x.names.add(flat(n)); if (r.byLabel) x.by.add(flat(r.byLabel)); const y = yearOf(r.d); if (y && (!x.year || y < x.year)) x.year = y; m.set(id, x); }
  let l = [...m.values()].filter((x) => x.names.has(flat(name))); if (by) { const b = flat(by); const hit = l.filter((x) => [...x.by].some((y) => y && (y.includes(b) || b.includes(y)))); if (hit.length || l.some((x) => x.by.size)) l = hit; }
  if (year) l = l.filter((x) => !x.year || Math.abs(x.year - year) <= 1).sort((a, b) => Math.abs((a.year ?? 9999) - year) - Math.abs((b.year ?? 9999) - year)); if (l.length < 2) return l[0] ?? null;
  if (year && l[0].year === year && l[1].year !== year) return l[0]; return 'many';
}
/** The Wikidata number of a work: the one already saved, or found by name, maker and year. */
export async function findWork(net, w, { by = null } = {}) {
  if (/^Q\d+$/.test(w.WikidataID ?? '')) return w.WikidataID; const kinds = KIND[w.WorkType]; if (!kinds) throw new NoAnswer('none', 'There is nothing to look up for that kind.'); const imdb = /^tt\d{6,10}$/.test(w.imdb ?? '') ? w.imdb : null;
  if (imdb) { const id = qid((await sparql(net, `The film numbered ${imdb}`, `SELECT ?item WHERE { ?item wdt:P345 "${imdb}". } LIMIT 1`))[0]?.item); if (id) return id; }
  const rows = await sparql(net, `${w.WorkType === 'Album' ? 'An album' : w.WorkType === 'Song' ? 'A song' : /game/.test(w.WorkType) ? 'A game' : 'A film'} called ${w.Name}`, `SELECT ?item ?itemLabel ?said ?d ?byLabel WHERE { SERVICE wikibase:mwapi { bd:serviceParam wikibase:api "EntitySearch"; wikibase:endpoint "www.wikidata.org"; mwapi:search "${quote(w.Name)}"; mwapi:language "en"; mwapi:limit "30". ?item wikibase:apiOutputItem mwapi:item. ?said wikibase:apiOutput "@label". } VALUES ?kind { ${kinds.map((k) => `wd:${k}`).join(' ')} } ?item wdt:P31/wdt:P279* ?kind. OPTIONAL { ?item wdt:P577 ?d } ${BY[w.WorkType] ? `OPTIONAL { ?item ${BY[w.WorkType]} ?by }` : ''} ${LABEL} } LIMIT 200`);
  const x = choose(rows, { name: w.Name, year: yearOf(w.ReleaseDate), by }); if (x === 'many') throw new NoAnswer('none', `More than one is called ${w.Name}. Add ${by || yearOf(w.ReleaseDate) ? 'the right year' : 'its year'} to it, and try again.`); if (!x) throw new NoAnswer('none', `Wikidata has no match for ${w.Name}.`); return x.id;
}
/** Everything asked for about one thing: { P57: [{ id, label }], ... , dates: [{ day, exact, place, how, platform }], wiki, about }. */
export async function factsOf(net, words, id, props, { dates = false } = {}) {
  const rows = await sparql(net, words, `SELECT ?p ?v ?vLabel ?prec ?placeLabel ?howLabel ?platLabel WHERE { { VALUES (?p ?q) { ${props.map((p) => `("${p}" wdt:${p})`).join(' ')} } wd:${id} ?q ?v. } UNION { ?v schema:about wd:${id}; schema:isPartOf <https://en.wikipedia.org/>. BIND("wiki" AS ?p) } UNION { wd:${id} schema:description ?v. FILTER(LANG(?v) = "en") BIND("about" AS ?p) } ${dates ? `UNION { wd:${id} p:P577 ?s. ?s psv:P577 ?t. ?t wikibase:timeValue ?v; wikibase:timePrecision ?prec. OPTIONAL { ?s pq:P291 ?place } OPTIONAL { ?s pq:P437 ?how } OPTIONAL { ?s pq:P400 ?plat } BIND("date" AS ?p) }` : ''} ${LABEL} } LIMIT 400`);
  const out = { dates: [], wiki: null, about: null }; for (const p of props) out[p] = []; for (const r of rows) { if (r.p === 'date') out.dates.push({ ...dayOf(r.v, num(r.prec)), place: str(r.placeLabel, 60), how: str(r.howLabel, 60), platform: str(r.platLabel, 60) }); else if (r.p === 'wiki') out.wiki = str(decodeURIComponent(String(r.v).split('/wiki/')[1] ?? ''), 200); else if (r.p === 'about') out.about = str(r.v, 300); else if (out[r.p]) out[r.p].push({ id: qid(r.v), v: r.v, label: str(r.vLabel, 200) }); }
  out.dates = out.dates.filter((d) => d.day); return out;
}
/** Wikidata's date and how exact it is, as the day text used here. */
export function dayOf(v, prec = 11) { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(v ?? ''); if (!m) return { day: null, exact: false }; return prec >= 11 ? { day: m[0], exact: true } : prec === 10 ? { day: `${m[1]}-${m[2]}`, exact: false } : prec === 9 ? { day: m[1], exact: false } : { day: null, exact: false }; }
const HERE = /^(United States|worldwide|North America|Earth)/i; const early = (l) => l.map((d) => d.day).sort()[0] ?? null;
/** The date to keep on the work: here first, then anywhere. */
export const firstDate = (dates) => early(dates.filter((d) => HERE.test(d.place ?? '') && d.exact)) ?? early(dates.filter((d) => d.exact)) ?? early(dates);
const way = (type, how) => (/stream|on demand|online/i.test(how ?? '') ? 'Streaming' : /blu-?ray|dvd|physical|disc/i.test(how ?? '') ? 'Physical' : /download|digital/i.test(how ?? '') ? 'Digital' : type === 'Video game' ? 'Release' : 'Theatrical');
/** Coming dates as WorkReleases rows. A date that moves keeps the old one beside it. */
export function keepDates(s, w, work, id, dates) {
  const from = addTo(now(), -30, 'days'); const said = new Set(); let n = 0; const mine = s.where('WorkReleases', (r) => r.WorkID === work.ID && !r.Key.startsWith('wd:'));
  for (const d of dates.filter((x) => (!x.place || HERE.test(x.place)) && x.day >= from.slice(0, x.day.length)).sort((a, b) => (a.day < b.day ? -1 : 1)).slice(0, 12)) {
    const type = way(work.WorkType, d.how); const plat = work.WorkType === 'Video game' && d.platform ? platformOf(s, w, d.platform) : null; const key = `wd:${id}:${type}:${plat?.Key ?? ''}`; if (said.has(key) || mine.some((r) => r.ReleaseType === type && (r.GamingPlatformID ?? null) === (plat?.ID ?? null) && r.ReleaseDate === d.day)) continue; said.add(key); const old = s.byKey('WorkReleases', key); n++;
    w.put('WorkReleases', key, { WorkID: work.ID, ReleaseType: type, ReleaseDate: d.day, DateIsEstimate: d.exact ? 0 : 1, GamingPlatformID: plat?.ID ?? null, Source: 'Wikidata', SourceURL: `https://www.wikidata.org/wiki/${id}`, ...(old && old.ReleaseDate !== d.day && old.ReleaseDate?.length === 10 && d.exact ? { WasDate: old.ReleaseDate } : {}) });
  }
  return n;
}
const PLAT = { 'microsoft windows': 'pc', windows: 'pc', 'personal computer': 'pc' };
export function platformOf(s, w, label) { const t = PLAT[flat(label)] ?? flat(label); const hit = s.all('GamingPlatforms').find((p) => (PLAT[flat(p.Name)] ?? flat(p.Name)) === t); return hit ?? w.put('GamingPlatforms', `wd:platform:${t}`, { Name: t === 'pc' ? 'PC' : str(label, 60) }); }

/* ---- People and companies ---- */
const JOBS = { film: 'Q2526255 Q33999 Q10800557 Q28389 Q36834 Q3282637 Q222344 Q245068 Q10798782 Q7042855', book: 'Q36180 Q6625963 Q482980 Q49757 Q4853732 Q28389 Q11774202 Q18844224', music: 'Q639669 Q177220 Q753110 Q36834 Q183945 Q488205 Q855091 Q158852 Q2252262' };
/** A person or band by exact name, with the right line of work. */
export async function findMaker(net, name, line, saved = null) {
  if (/^Q\d+$/.test(saved ?? '')) return { id: saved, about: null }; const find = `SERVICE wikibase:mwapi { bd:serviceParam wikibase:api "EntitySearch"; wikibase:endpoint "www.wikidata.org"; mwapi:search "${quote(name)}"; mwapi:language "en"; mwapi:limit "20". ?item wikibase:apiOutputItem mwapi:item. ?said wikibase:apiOutput "@label". }`;
  const rows = await sparql(net, `Who ${name} is`, `SELECT DISTINCT ?item ?itemLabel ?itemDescription ?said ?n WHERE { ${find} { VALUES ?job { ${JOBS[line].split(' ').map((q) => `wd:${q}`).join(' ')} } ?item wdt:P106 ?job. } ${line === 'music' ? 'UNION { ?item wdt:P31/wdt:P279* wd:Q215380. } UNION { ?item wdt:P31/wdt:P279* wd:Q18127. }' : ''} ?item wikibase:sitelinks ?n. ${LABEL} } LIMIT 60`);
  const l = rows.filter((r) => qid(r.item) && [r.itemLabel, r.said].some((x) => flat(x) === flat(name))).sort((a, b) => num(b.n) - num(a.n)); if (!l.length) throw new NoAnswer('none', `Wikidata has nobody called ${name} in that line of work.`); return { id: qid(l[0].item), about: str(l[0].itemDescription, 200) };
}
const nameOf = (p) => (p ? p.KnownBy && !p.LastName ? p.KnownBy : [p.FirstName, p.MiddleName, p.LastName].filter(Boolean).join(' ') : ''); const short = (p) => [p?.FirstName, p?.LastName].filter(Boolean).join(' ');
/** The person's row for a name from outside: one already here, or a new public figure. */
export function personFor(s, w, id, label) {
  const here = s.where('People', (p) => p.WikidataID === id)[0] ?? s.where('People', (p) => p.PersonKind === 'Public figure' && (!p.WikidataID || p.WikidataID === id) && [nameOf(p), short(p), p.KnownBy].some((x) => x && flat(x) === flat(label)))[0]; if (here) return here; const t = String(label).trim().split(/\s+/); return w.put('People', `wd:${id}`, { FirstName: t.length > 1 ? t.slice(0, -1).join(' ') : t[0], LastName: t.length > 1 ? t.at(-1) : null, PersonKind: 'Public figure', WikidataID: id });
}
/** The work's row for a title from outside: one already here (same number, or same name and near year), or a new one. */
export function workFor(s, w, { id, name, type, day = null, types = [type] }) {
  const y = yearOf(day); const all = s.where('Works', (x) => types.includes(x.WorkType)); const here = all.find((x) => x.WikidataID === id) ?? all.find((x) => !x.WikidataID && flat(x.Name) === flat(name) && (!y || !x.ReleaseDate || Math.abs(yearOf(x.ReleaseDate) - y) <= 1)); if (here) { w.fill('Works', here, { WikidataID: id, ReleaseDate: day }); return s.get('Works', here.ID); } return w.put('Works', `wd:${id}`, { Name: str(name, 300), WorkType: type, WikidataID: id, ReleaseDate: day });
}
export function credit(s, w, workId, who, role, more = {}) { const f = { WorkID: workId, CreditRole: role, PersonID: who.person?.ID ?? null, OrganizationID: who.org?.ID ?? null }; if (s.where('WorkCredits', (c) => c.WorkID === workId && c.CreditRole === role && ((f.PersonID && c.PersonID === f.PersonID) || (f.OrganizationID && c.OrganizationID === f.OrganizationID) || (who.label && c.CreditedAs && flat(c.CreditedAs) === flat(who.label))))[0]) return; w.put('WorkCredits', `wd:${s.get('Works', workId).Key}:${role}:${who.id ?? flat(who.label)}`.slice(0, 190), { ...f, ...(!f.PersonID && !f.OrganizationID ? { CreditedAs: who.label } : {}), ...more }); }

/* ---- Films: facts for the ones on your list ---- */
const FILMS = ['Movie', 'Short film']; export const shelf = (s, types, ok) => { const seen = new Set(); return s.where('PersonWorks', (p) => ok.includes(p.Status)).map((p) => s.get('Works', p.WorkID)).filter((w) => w && !w.TrashedAt && types.includes(w.WorkType) && !w.IsMine && !seen.has(w.ID) && seen.add(w.ID)); };
const MPA = ['G', 'PG', 'PG-13', 'R', 'NC-17', 'NR', 'Approved', 'Passed', 'M', 'GP', 'X']; const imdbOf = (s, w) => s.one('ExternalIDs', { EntityType: 'Works', EntityKey: w.Key, Scheme: 'IMDb' })?.Value ?? null; export const makerOf = (s, w, role) => { const c = s.where('WorkCredits', { WorkID: w.ID, CreditRole: role })[0]; return c ? c.CreditedAs ?? (c.PersonID ? nameOf(s.get('People', c.PersonID)) : s.get('Organizations', c.OrganizationID)?.Name) ?? null : null; };
export function keepGenres(s, w, work, list, medium) { if (s.where('WorkGenres', { WorkID: work.ID }).length) return; for (const [i, g] of list.slice(0, 3).entries()) { const n = String(g.label ?? '').replace(/ (film|movie|video game|music|game)$/i, '').trim(); if (!n || /^Q\d+$/.test(n)) continue; const nice = n[0].toUpperCase() + n.slice(1); const row = s.all('Genres').find((x) => flat(x.Name) === flat(n)) ?? w.put('Genres', `wd:genre:${flat(n)}`, { Name: nice.slice(0, 60), Medium: medium }); w.put('WorkGenres', `wd:${work.Key}:${row.Key}`, { WorkID: work.ID, GenreID: row.ID, IsPrimary: i ? 0 : 1 }); } }
const filmFacts = {
  id: 'film-facts', service: 'wikidata', name: 'Facts for your films', every: 60 * DAY, atMost: 8, tools: ['C04/add-films', 'C04/import', 'C04/tonight'],
  needs: (s) => shelf(s, FILMS, ['Want to', 'In progress', 'On hold', 'Completed', 'Repeating']).filter((w) => !w.FactsCheckedAt || w.FactsCheckedAt < clock.now() - 200 * 864e5).map((w) => ({ key: w.Key, row: w, label: w.Name, imdb: imdbOf(s, w), by: makerOf(s, w, 'Director') })),
  async get(net, { row, imdb, by }) { const id = await findWork(net, { ...row, imdb }, { by }); return { id, f: await factsOf(net, `Facts for ${row.Name}`, id, ['P2047', 'P57', 'P136', 'P1657', 'P345', 'P364'], { dates: true }) }; },
  keep(s, { row }, { id, f }, w) {
    w.fill('Works', row, { WikidataID: id, ReleaseDate: firstDate(f.dates), Description: f.about, WikipediaSlug: f.wiki }); w.put('Works', row.Key, { FactsCheckedAt: clock.now() });
    const min = f.P2047.map((x) => num(x.v)).filter((x) => x >= 1 && x < 900)[0] ?? null; const mpa = f.P1657.map((x) => x.label).find((x) => MPA.includes(x)) ?? null; const old = s.one('MovieDetails', { WorkID: row.ID }); if (min || mpa) { const set = { RuntimeMinutes: min === null ? null : Math.round(min), ContentRating: mpa }; if (old) w.fill('MovieDetails', old, set); else w.put('MovieDetails', `wd:${row.Key}`, { WorkID: row.ID, ...set }); }
    if (!s.where('WorkCredits', { WorkID: row.ID, CreditRole: 'Director' }).length) for (const [i, p] of f.P57.slice(0, 4).entries()) if (p.id && p.label) credit(s, w, row.ID, { id: p.id, person: personFor(s, w, p.id, p.label), label: p.label }, 'Director', { BillingOrder: i + 1 });
    keepGenres(s, w, row, f.P136, 'Film & TV'); const imdb = f.P345[0]?.v; if (/^tt\d+$/.test(imdb ?? '') && !imdbOf(s, row)) w.put('ExternalIDs', `wd:imdb:${row.Key}`, { EntityType: 'Works', EntityKey: row.Key, Scheme: 'IMDb', Value: imdb, URL: `https://www.imdb.com/title/${imdb}/` }); keepDates(s, w, row, id, f.dates); return 1;
  },
};
/* ---- Dates for what you wait for ---- */
const soon = (w) => !w.ReleaseDate || w.ReleaseDate >= addTo(now(), -30, 'days').slice(0, w.ReleaseDate.length); const quiet = (s, w) => s.where('PersonWorks', { WorkID: w.ID }).every((p) => p.TellMeWhen === 'Never');
const dates = (id, name, types, tools) => ({
  id, service: 'wikidata', name, every: 7 * DAY, atMost: 10, tools, needs: (s) => shelf(s, types, ['Want to']).filter((w) => (soon(w) || s.where('WorkReleases', (r) => r.WorkID === w.ID && !r.IsCanceled && r.ReleaseDate >= now()).length) && !quiet(s, w)).map((w) => ({ key: w.Key, row: w, label: w.Name, by: makerOf(s, w, 'Director') })), missing: () => null,
  async get(net, { row, by }) { const q = await findWork(net, row, { by }); return { id: q, f: await factsOf(net, `When ${row.Name} comes out`, q, ['P178'], { dates: true }) }; },
  keep(s, { row }, { id: q, f }, w) { w.fill('Works', row, { WikidataID: q, ReleaseDate: firstDate(f.dates) }); return keepDates(s, w, row, q, f.dates); },
});
const filmDates = dates('film-dates', 'Dates for films you want', FILMS, ['C04/coming']); const gameDates = dates('game-dates', 'Dates for games you want', ['Video game'], ['C01/out']);
/** Expansions of the games you play or want. */
const expansions = {
  id: 'game-expansions', service: 'wikidata', name: 'Expansions for your games', every: 30 * DAY, atMost: 5, tools: ['C01/out'], needs: (s) => shelf(s, ['Video game'], ['Want to', 'In progress', 'On hold', 'Completed', 'Repeating']).filter((w) => /^Q\d+$/.test(w.WikidataID ?? '')).map((w) => ({ key: w.Key, row: w, label: w.Name })), missing: () => null,
  get: (net, { row }) => sparql(net, `Expansions of ${row.Name}`, `SELECT ?w ?wLabel (MIN(?d) AS ?day) WHERE { ?w wdt:P8646 wd:${row.WikidataID}. OPTIONAL { ?w wdt:P577 ?d } ${LABEL} } GROUP BY ?w ?wLabel LIMIT 20`),
  keep(s, { row }, rows, w) { for (const r of rows) { const id = qid(r.w); if (!id || !str(r.wLabel) || /^Q\d+$/.test(r.wLabel)) continue; const x = workFor(s, w, { id, name: r.wLabel, type: 'Video game', day: dayOf(r.day).day }); if (x.ID !== row.ID && !s.where('WorkRelations', (q) => (q.WorkID === x.ID && q.RelatedWorkID === row.ID) || (q.WorkID === row.ID && q.RelatedWorkID === x.ID))[0]) w.put('WorkRelations', `wd:${id}:${row.Key}`, { WorkID: x.ID, RelatedWorkID: row.ID, RelationType: 'Expansion', SourceURL: `https://www.wikidata.org/wiki/${id}` }); } return rows.length; },
};
/* ---- New work from people you follow ---- */
const FILM_ROLES = ['Actor', 'Director', 'Writer', 'Composer', 'Comedian']; const BOOK_ROLES = ['Author', 'Writer', 'Poet', 'Illustrator']; export const MUSIC_ROLES = ['Artist', 'Musician', 'Band', 'Composer', 'Songwriter', 'Music producer', 'Record label', 'Orchestra'];
const AS = { film: '(wdt:P57 "Director") (wdt:P161 "Actor") (wdt:P58 "Screenwriter") (wdt:P86 "Composer")', book: '(wdt:P50 "Author") (wdt:P110 "Illustrator")', music: '(wdt:P175 "Primary artist") (wdt:P162 "Music producer") (wdt:P264 "Label")' };
const OF = { film: 'wd:Q11424', book: 'wd:Q7725634 wd:Q571 wd:Q47461344', music: 'wd:Q482994 wd:Q169930 wd:Q134556' };
/** Only names meant to be public are ever sent: a follow is, a contact or relative is not. */
export const mayAsk = (s, p) => p.PersonKind === 'Public figure' || (!p.IsMe && !s.one('Contacts', { PersonID: p.ID }) && !s.one('FamilyMembers', { PersonID: p.ID }) && s.where('FollowedCreators', { CreatorPersonID: p.ID }).length > 0);
export const followed = (s, roles) => { const seen = new Set(); return s.where('FollowedCreators', (f) => f.IsFollowing && f.TellAboutNewWork !== 0 && roles.includes(f.Role)).map((f) => { const who = f.CreatorPersonID ? s.get('People', f.CreatorPersonID) : s.get('Organizations', f.CreatorOrganizationID); const table = f.CreatorPersonID ? 'People' : 'Organizations'; return who && (table === 'Organizations' || mayAsk(s, who)) ? { key: `${table}:${who.Key}`, f, who, table, label: table === 'People' ? nameOf(who) : who.Name } : null; }).filter((x) => x && x.label && !seen.has(x.key) && seen.add(x.key)); };
const albumKind = (t) => (/single|song/i.test(t) ? 'Single' : /extended play/i.test(t) ? 'EP' : /live/i.test(t) ? 'Live' : /compilation|greatest/i.test(t) ? 'Compilation' : /soundtrack/i.test(t) ? 'Soundtrack' : /remix/i.test(t) ? 'Remix' : /mixtape/i.test(t) ? 'Mixtape' : 'Studio');
const TYPE = { film: 'Movie', book: 'Book', music: 'Album' };
function news(id, name, line, roles, tools) {
  return {
    id, service: 'wikidata', name, every: 7 * DAY, atMost: 6, tools, needs: (s) => followed(s, roles), missing: () => 'Follow someone first, and their new work shows up here.',
    async get(net, { who, label }) { const m = await findMaker(net, label, line, who.WikidataID); const from = `${addTo(now(), -1, 'year')}T00:00:00Z`; const film = line === 'book' ? `UNION { ?b wdt:P50 wd:${m.id}. ?w wdt:P144 ?b. ?w wdt:P31/wdt:P279* wd:Q11424. BIND("Adaptation" AS ?as) }` : ''; return { m, rows: await sparql(net, `New work from ${label}`, `SELECT DISTINCT ?w ?wLabel ?as ?d ?prec ?kindLabel ?b ?bLabel WHERE { { VALUES (?p ?as) { ${AS[line]} } ?w ?p wd:${m.id}. VALUES ?type { ${OF[line]} } ?w wdt:P31/wdt:P279* ?type. } ${film} ?w p:P577/psv:P577 ?t. ?t wikibase:timeValue ?d; wikibase:timePrecision ?prec. FILTER(?d > "${from}"^^xsd:dateTime) OPTIONAL { ?w wdt:P31 ?kind } ${LABEL} } ORDER BY ?d LIMIT 80`) }; },
    keep(s, { f, who, table }, { m, rows }, w) {
      w.fill(table, who, { WikidataID: m.id, ...(table === 'People' ? { Description: m.about } : {}) }); const by = new Map(); for (const r of rows) { const q = qid(r.w); const day = dayOf(r.d, num(r.prec)).day; if (!q || !day || !str(r.wLabel) || /^Q\d+$/.test(r.wLabel)) continue; const x = by.get(q); if (!x) by.set(q, { ...r, q, day, as: new Set([r.as]) }); else { x.as.add(r.as); if (day < x.day) x.day = day; } }
      for (const r of [...by.values()].slice(0, 30)) {
        const film = r.as.has('Adaptation'); const x = workFor(s, w, { id: r.q, name: r.wLabel, type: film ? 'Movie' : TYPE[line], day: r.day }); if (line === 'music' && !s.one('AlbumDetails', { WorkID: x.ID })) w.put('AlbumDetails', `wd:${x.Key}`, { WorkID: x.ID, AlbumType: albumKind(r.kindLabel ?? '') });
        if (film) { const b = qid(r.b); if (b) { const book = workFor(s, w, { id: b, name: r.bLabel, type: 'Book' }); credit(s, w, book.ID, { id: m.id, [table === 'People' ? 'person' : 'org']: who }, 'Author'); if (!s.one('WorkRelations', { WorkID: x.ID, RelatedWorkID: book.ID, RelationType: 'Adaptation' })) w.put('WorkRelations', `wd:${r.q}:${b}`, { WorkID: x.ID, RelatedWorkID: book.ID, RelationType: 'Adaptation' }); } }
        else for (const as of r.as) credit(s, w, x.ID, { id: m.id, [table === 'People' ? 'person' : 'org']: who }, as === 'Label' ? 'Producer' : as);
        if (r.day.length === 10 && r.day >= now()) keepDates(s, w, x, r.q, [{ day: r.day, exact: true, place: null, how: null, platform: null }]);
      }
      w.put('FollowedCreators', f.Key, { CheckedAt: clock.now() }); return by.size;
    },
  };
}
const filmNews = news('people-films', 'New films from people you follow', 'film', FILM_ROLES, ['C04/people', 'C04/coming']); const bookNews = news('people-books', 'New books and films of them', 'book', BOOK_ROLES, ['C03/authors']); const musicNews = news('people-music', 'New music from artists you follow', 'music', MUSIC_ROLES, ['C05/friday']);
export const jobs = [filmFacts, filmDates, gameDates, expansions, filmNews, bookNews, musicNews];

/* ---- Asked for by hand ---- */
const work = (s, id) => s.get('Works', id);
const allFilms = {
  id: 'people-all-films', service: 'wikidata', label: 'Bring in all their films', tools: ['C04/people'], sends: 'the name of the person.', credit: CREDIT,
  ask: (v, s) => { const p = s.get('People', v.p); return !p ? { say: 'Pick a person first.' } : !mayAsk(s, p) ? null : { key: p.Key, p, label: nameOf(p) }; },
  async get(net, { p, label }) { const m = await findMaker(net, label, 'film', p.WikidataID); return { m, rows: await sparql(net, `Films ${label} worked on`, `SELECT ?w ?wLabel ?as ?n (MIN(?d) AS ?day) WHERE { VALUES (?p ?as) { ${AS.film} (wdt:P162 "Producer") } ?w ?p wd:${m.id}; wdt:P31/wdt:P279* wd:Q11424; wikibase:sitelinks ?n. OPTIONAL { ?w wdt:P577 ?d } ${LABEL} } GROUP BY ?w ?wLabel ?as ?n ORDER BY DESC(?n) LIMIT 150`) }; },
  keep(s, { p }, { m, rows }, w) { w.fill('People', p, { WikidataID: m.id, Description: m.about }); const ids = [...new Set(rows.map((r) => qid(r.w)))].slice(0, 80); for (const r of rows) { const id = qid(r.w); if (!ids.includes(id) || !str(r.wLabel) || /^Q\d+$/.test(r.wLabel)) continue; const x = workFor(s, w, { id, name: r.wLabel, type: 'Movie', types: FILMS, day: dayOf(r.day).day }); credit(s, w, x.ID, { id: m.id, person: s.get('People', p.ID) }, r.as); } },
  show: (a, s, { label }) => { const n = new Set(a.rows.map((r) => r.w)).size; return { headline: n ? `${n} films by or with ${label} are listed below` : `Wikidata lists no films for ${label}`, lines: a.m.about ? [{ label: 'Who this is', value: a.m.about }] : [], items: [] }; },
};
const point = (v) => { const m = /^Point\((-?[\d.]+) (-?[\d.]+)\)$/.exec(v ?? ''); return m ? { Longitude: Number(m[1]), Latitude: Number(m[2]) } : {}; };
const filmed = {
  id: 'film-places', service: 'wikidata', label: 'Find where it was filmed', tools: ['C04/places'], sends: 'the title and year of the film.', credit: CREDIT,
  ask: (v, s) => { const x = work(s, v.w); return x ? { key: x.Key, row: x, by: makerOf(s, x, 'Director') } : { say: 'Pick a film first.' }; },
  async get(net, { row, by }) { const id = await findWork(net, row, { by }); return { id, rows: await sparql(net, `Where ${row.Name} was filmed`, `SELECT DISTINCT ?k ?v ?vLabel ?at ?inLabel WHERE { VALUES (?p ?k) { (wdt:P915 "Filmed at") (wdt:P840 "Set in") } wd:${id} ?p ?v. OPTIONAL { ?v wdt:P625 ?at } OPTIONAL { ?v wdt:P131 ?in } ${LABEL} } LIMIT 60`) }; },
  keep(s, { row }, { id, rows }, w) { w.fill('Works', row, { WikidataID: id }); const seen = new Set(); for (const r of rows) { const q = qid(r.v); const n = str(r.vLabel, 150); if (!q || !n || /^Q\d+$/.test(n) || seen.has(r.k + q)) continue; seen.add(r.k + q); if (s.where('WorkLocations', (x) => x.WorkID === row.ID && x.LocationType === r.k && flat(x.PlaceName).startsWith(flat(n)))[0]?.Key.startsWith('wd:') === false) continue; const inn = str(r.inLabel, 80); w.put('WorkLocations', `wd:${id}:${r.k}:${q}`, { WorkID: row.ID, LocationType: r.k, PlaceName: inn && !/^Q\d+$/.test(inn) && !n.includes(inn) ? `${n}, ${inn}` : n, ...point(r.at), SourceURL: `https://www.wikidata.org/wiki/${id}` }, { first: { VisitAccess: 'Unknown' } }); } },
  show: (a, s, { row }) => { const n = new Set(a.rows.filter((r) => r.k === 'Filmed at').map((r) => r.v)).size; const set = [...new Set(a.rows.filter((r) => r.k === 'Set in').map((r) => str(r.vLabel, 80)))].filter(Boolean).slice(0, 5); return { headline: n ? `${n} ${n === 1 ? 'place' : 'places'} for ${row.Name}, listed below` : `Wikidata has no filming places for ${row.Name}`, lines: set.length ? [{ label: 'Set in', value: set.join(', ') }] : [], items: n || set.length ? undefined : [] }; },
};
/* ---- Music: who is on it, and where that leads ---- */
const ROLE = { P175: 'Primary artist', P162: 'Music producer', P86: 'Composer', P676: 'Lyricist', P658: null }; const MUSIC = ['Album', 'Song', 'Classical work']; const artist = (s, x) => makerOf(s, x, 'Primary artist') ?? makerOf(s, x, 'Composer');
/** Album, studio, live and compilation album. */
const ALBUMS = 'wd:Q482994, wd:Q208569, wd:Q209939, wd:Q222910'; const askWork = (key) => (v, s) => { const x = work(s, v[key]); return x && MUSIC.includes(x.WorkType) ? { key: x.Key, row: x, by: artist(s, x) } : { say: 'Pick an album or song first.' }; };
/** A band stays a company row, a person a person: the group's own row when it is here already. */
function partyFor(s, w, id, label, group) { const o = s.all('Organizations').find((x) => x.WikidataID === id || (flat(x.Name) === flat(label) && (group || ['Band', 'Record label'].includes(x.OrganizationType)))); if (o) return { id, org: o, label }; return group ? { id, org: w.put('Organizations', `wd:${id}`, { Name: str(label, 200), OrganizationType: group, WikidataID: id }), label } : { id, person: personFor(s, w, id, label), label }; }
const credits = {
  id: 'album-credits', service: 'wikidata', label: 'Look up the credits', tools: ['C05/connect'], sends: 'the title and artist.', credit: `${CREDIT} It names writers and producers, and sometimes the players.`,
  ask: (v, s) => (v.show === undefined || /credit|wrote|who/i.test(v.show) ? askWork(v['who-w'] ? 'who-w' : 'w')(v, s) : null),
  async get(net, { row, by }) { const id = await findWork(net, row, { by }); return { id, rows: await sparql(net, `Credits for ${row.Name}`, `SELECT DISTINCT ?k ?v ?vLabel ?group ?toolLabel WHERE { { VALUES (?p ?k) { (wdt:P175 "P175") (wdt:P162 "P162") (wdt:P86 "P86") (wdt:P676 "P676") } wd:${id} ?p ?v. } UNION { wd:${id} wdt:P175 ?band. ?band wdt:P31/wdt:P279* wd:Q215380. { ?band wdt:P527 ?v } UNION { ?v wdt:P463 ?band } ?v wdt:P31 wd:Q5. BIND("member" AS ?k) OPTIONAL { ?v wdt:P1303 ?tool } } OPTIONAL { ?v wdt:P31/wdt:P279* wd:Q215380. BIND("Band" AS ?group) } ${LABEL} } LIMIT 120`) }; },
  keep(s, { row }, { id, rows }, w) { w.fill('Works', row, { WikidataID: id }); for (const r of rows) { const q = qid(r.v); if (!q || !ROLE[r.k] || !str(r.vLabel) || /^Q\d+$/.test(r.vLabel)) continue; credit(s, w, row.ID, partyFor(s, w, q, r.vLabel, r.group === 'Band' ? 'Band' : null), ROLE[r.k]); } },
  show: (a, s, { row }) => { const named = new Set(a.rows.filter((r) => ROLE[r.k]).map((r) => r.v)).size; const band = new Map(); for (const r of a.rows) if (r.k === 'member' && r.vLabel) band.set(r.vLabel, [...(band.get(r.vLabel) ?? []), r.toolLabel].filter(Boolean)); return { headline: named ? `${named} ${named === 1 ? 'name' : 'names'} for ${row.Name}, listed below` : `Wikidata names nobody on ${row.Name}`, lines: [...band].slice(0, 12).map(([n, t]) => ({ label: n, value: 'In the band, now or before', note: [...new Set(t)].slice(0, 4).join(', ') || null })), items: named || band.size ? undefined : [] }; },
};
const links = {
  id: 'album-links', service: 'wikidata', label: 'Find what else they made', tools: ['C05/connect'], sends: 'the title and artist.', credit: CREDIT, ask: (v, s) => (v.show === undefined || !/credit|wrote|who/i.test(v.show) ? askWork('w')(v, s) : null),
  async get(net, { row, by }) {
    const id = await findWork(net, row, { by }); const l = await sparql(net, `Who made ${row.Name}, and their other groups`, `SELECT DISTINCT ?x ?who ?whoLabel ?how WHERE { { wd:${id} wdt:P162 ?who. BIND(?who AS ?x) BIND("Music producer" AS ?how) } UNION { wd:${id} wdt:P175 ?band. ?who wdt:P463 ?band; wdt:P463 ?x. FILTER(?x != ?band) BIND("member" AS ?how) } UNION { wd:${id} (wdt:P144|wdt:P941) ?x. BIND(?x AS ?who) BIND("source" AS ?how) } ${LABEL} } LIMIT 60`);
    const made = l.filter((r) => r.how !== 'source' && qid(r.x)); const ids = (k) => [...new Set(made.filter((r) => r.how === k).map((r) => qid(r.x)))].slice(0, 12).map((q) => `wd:${q}`).join(' '); const p = ids('Music producer'); const m = ids('member'); const rows = l.filter((r) => r.how === 'source').map((r) => ({ ...r, o: r.x, oLabel: r.whoLabel }));
    const part = (vals, prop) => (vals ? `{ VALUES ?x { ${vals} } ?o wdt:${prop} ?x. }` : ''); const parts = [part(p, 'P162'), part(m, 'P175')].filter(Boolean); if (parts.length) for (const r of await sparql(net, 'Albums they made', `SELECT DISTINCT ?o ?oLabel ?byLabel ?x ?n ?day WHERE { { SELECT DISTINCT ?o ?x ?n WHERE { ${parts.join(' UNION ')} ?o wdt:P31 ?t; wikibase:sitelinks ?n. FILTER(?t IN (${ALBUMS})) FILTER(?o != wd:${id}) } ORDER BY DESC(?n) LIMIT 40 } OPTIONAL { ?o wdt:P175 ?by } OPTIONAL { ?o wdt:P577 ?day } ${LABEL} } LIMIT 200`)) for (const q of made.filter((q) => q.x === r.x).slice(0, 2)) rows.push({ ...q, ...r }); rows.sort((a, b) => (num(b.n) ?? 0) - (num(a.n) ?? 0)); return { id, rows };
  },
  show(a, s, { row }) {
    const by = new Map(); for (const r of a.rows) { const id = qid(r.o); if (!id || !str(r.oLabel) || /^Q\d+$/.test(r.oLabel)) continue; const x = by.get(id) ?? { id, name: str(r.oLabel, 200), by: str(r.byLabel, 120), day: dayOf(r.day).day, how: new Set() }; x.how.add(r.how === 'source' ? `${row.Name} drew on it` : r.how === 'member' ? `${r.whoLabel} is in both groups` : `${r.whoLabel} produced both`); by.set(id, x); }
    const here = (x) => s.all('Works').find((w) => w.WikidataID === x.id || (w.WorkType === 'Album' && flat(w.Name) === flat(x.name))); const l = [...by.values()].filter((x) => !here(x)).slice(0, 15);
    return { headline: l.length ? `${row.Name} leads to ${l.length} more` : `No more links from ${row.Name}`, items: l.map((x) => ({ title: x.name, sub: [x.by, x.day?.slice(0, 4)].filter(Boolean).join(', '), note: [...x.how].join('. '), url: `https://www.wikidata.org/wiki/${x.id}`, label: 'Add to hear', rows: [{ table: 'Works', set: { Name: x.name, WorkType: 'Album', WikidataID: x.id, ReleaseDate: x.day } }, ...(x.by ? [{ table: 'WorkCredits', set: { WorkID: '@0', CreditRole: 'Primary artist', CreditedAs: x.by } }] : []), { table: 'PersonWorks', set: { WorkID: '@0', Status: 'Want to', AddedDate: now(), WhyAdded: `From ${row.Name}. ${[...x.how].join('. ')}.`, FoundInEntityType: 'Works', FoundInEntityKey: row.Key } }] })), none: 'Wikidata has no producers or band members for this one.' };
  },
};
export const lookups = [allFilms, filmed, credits, links];
