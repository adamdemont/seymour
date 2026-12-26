// The people who hold office: members of Congress and state lawmakers from open public lists, the president, governor and mayor from Wikidata, and the exact districts of one address from the Census.
// Only the districts of places on file are asked about. An address leaves only when someone presses the button, and it is never kept in the list of what was asked.
import { today } from '../core/dates.js';
import { mailing } from '../core/letters.js';
import { https, str } from './keep.js';
import { districtsOf, homePlace, stateName, stateOf } from '../modules/civic.js';

export const WEEK = 7 * 1440;
/** Rows of a comma-separated file, with quoted fields. */
export function csv(text) {
  const rows = []; let row = []; let f = ''; let q = false; const t = String(text ?? '').replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; if (row.length > 1) rows.push(row); row = []; } else f += c; }
  if (f || row.length) { row.push(f); rows.push(row); } const head = rows.shift() ?? []; return rows.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}
const day = (v) => (/^\d{4}-\d{2}-\d{2}/.test(v ?? '') ? v.slice(0, 10) : null);

// ---- Rows everyone shares ------------------------------------------------------------------------------------------
const CHAMBER = { house: ['gov:us-house', 'U.S. House of Representatives', 'house.gov', 'Writes and votes on federal bills. Every bill that raises taxes starts here.', 435], senate: ['gov:us-senate', 'U.S. Senate', 'senate.gov', 'Writes and votes on federal bills, and votes on treaties, judges and agency heads.', 100] };
/** A public body with its organization behind it, kept once. A body the person already has under the same name is used as it is. */
export function body(s, w, key, name, set) {
  const old = s.byKey('GovernmentBodies', key); const mine = !old && s.all('Organizations').find((o) => o.Name === name && s.where('GovernmentBodies', { OrganizationID: o.ID }).length); if (mine) return s.where('GovernmentBodies', { OrganizationID: mine.ID })[0];
  const o = w.put('Organizations', `org:${key}`, { Name: name, OrganizationType: set.BodyType === 'Court' ? 'Court' : 'Government agency', ...(set.OfficialDomain ? { WebsiteURL: `https://www.${set.OfficialDomain}` } : {}) }); return w.put('GovernmentBodies', key, { OrganizationID: o.ID, ...set });
}
export const usa = (s, w) => body(s, w, 'gov:usa', 'United States government', { BodyType: 'Country', JurisdictionLevel: 'National', CountryKey: 'country:US', HolidaySchedule: 'Federal', WhatItDoes: 'Congress writes federal law, the president carries it out and the courts decide what it means.', OfficialDomain: 'usa.gov', LawsURL: 'https://www.congress.gov' });
export const chamber = (s, w, which) => { const [k, name, dom, does, seats] = CHAMBER[which]; return body(s, w, k, name, { BodyType: 'Legislative chamber', Branch: 'Legislative', JurisdictionLevel: 'National', CountryKey: 'country:US', WhatItDoes: does, OfficialDomain: dom, SeatCount: seats, LawsURL: 'https://www.congress.gov' }); };
const PARTY = [[/^republican$/i, 'party:republican', 'Republican Party', 'R'], [/^democrat(ic)?$/i, 'party:democratic', 'Democratic Party', 'D'], [/^libertarian$/i, 'party:libertarian', 'Libertarian Party', 'L'], [/^green$/i, 'party:green', 'Green Party of the United States', 'G']];
/** The party as the public list writes it. Independent and nonpartisan members have none. */
export function partyRow(s, w, name) {
  const n = str(name, 80); if (!n || /^(independent|nonpartisan|unaffiliated|unenrolled|other|vacant)/i.test(n)) return null; const p = PARTY.find(([re]) => re.test(n)); const key = p?.[1] ?? `party:${n.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; const full = p?.[2] ?? (/party/i.test(n) ? n : `${n} Party`);
  const o = w.put('Organizations', `org:${key}`, { Name: full }, { first: { OrganizationType: 'Club or association' } }); return w.put('PoliticalParties', key, { OrganizationID: o.ID, CountryKey: 'country:US' }, { first: { Abbreviation: p?.[3] ?? null } });
}
const kind = (s, k) => s.byKey('OfficeKinds', k)?.ID ?? null;
/** One seat and who holds it. The one before leaves the seat the day the list stops naming them. */
function hold(s, w, seat, who, more = {}) {
  const o = w.put('Offices', seat.key, { GovernmentBodyID: seat.body.ID, Name: seat.name, Title: seat.title, IsElected: 1, ...seat.set, CheckedDate: today() });
  const p = w.put('People', who.key, { FirstName: who.first, LastName: who.last, PersonKind: 'Public figure', ...(who.suffix ? { Suffix: who.suffix } : {}), ...(who.wiki ? { WikipediaSlug: who.wiki } : {}), ...(who.site ? { WebsiteURL: who.site } : {}), ...(who.wikidata ? { WikidataID: who.wikidata } : {}), Description: `${seat.name}` }, { first: who.known ? { KnownBy: who.known } : {} });
  const h = w.put('OfficeHolders', `${who.key}@${seat.key}`, { OfficeID: o.ID, PersonID: p.ID, EndDate: null, CheckedDate: today(), ...more });
  for (const x of s.where('OfficeHolders', (y) => y.OfficeID === o.ID && y.ID !== h.ID && !y.EndDate && y.Key.endsWith(`@${seat.key}`))) w.put('OfficeHolders', x.Key, { EndDate: today() });
  return h;
}

// ---- Congress ----------------------------------------------------------------------------------------------------------
/** The places people keep, with the state and the U.S. House district of each. */
export const seatsFor = (s) => { const out = new Map(); for (const p of s.all('SavedPlaces')) { const ds = districtsOf(s, p.ID); const st = ds.find((d) => d.DistrictType === 'State')?.DistrictKey ?? stateOf(s, p.PlaceKey); const code = /^state:US-([A-Z]{2})$/.exec(st ?? '')?.[1]; if (!code) continue; const x = out.get(code) ?? { state: code, house: new Map() }; const d = ds.find((y) => y.DistrictType === 'U.S. House' && y.DistrictKey?.startsWith(`US-${code}-`)); if (d) x.house.set(houseNo(d.DistrictKey), d.DistrictKey); out.set(code, x); } return [...out.values()].sort((a, b) => (a.state < b.state ? -1 : 1)); };
/** "US-NY-19" is 19; the one seat of a small state is 0 however a list writes it. */
export const houseNo = (k) => { const n = /-(\w+)$/.exec(k)?.[1] ?? ''; return /^\d+$/.test(n) ? (Number(n) >= 98 ? 0 : Number(n)) : 0; };
const nextJan3 = (d, step, base) => { let y = Number(d.slice(0, 4)); if (d.slice(5) >= '01-03') y++; while ((((y - base) % step) + step) % step) y++; return `${y}-01-03`; };
const LIST = 'https://unitedstates.github.io/congress-legislators';
export const members = {
  id: 'civic-members', service: 'congress-members', name: 'Your members of Congress', every: WEEK, tools: ['E01/find'],
  needs: (s) => { const l = seatsFor(s); return l.length ? [{ key: l.map((x) => `${x.state}:${[...x.house.keys()].join('.')}`).join('|'), label: 'Your members of Congress', seats: l }] : []; }, missing: () => 'Add a place of yours with its ZIP or town first, and who holds each seat arrives by itself.',
  async get(net) { return { list: csv(await net.text('congress-members', 'The public list of members of Congress', `${LIST}/legislators-current.csv`)), offices: csv(await net.text('congress-members', 'The public list of their local offices', `${LIST}/legislators-district-offices.csv`)) }; },
  keep(s, { seats }, { list, offices }, w) {
    let n = 0; if (list.length < 400) return 0;
    for (const x of seats) for (const m of list.filter((y) => y.state === x.state && (y.type === 'sen' || (y.type === 'rep' && x.house.has(Number(y.district)))))) {
      if (!/^[A-Z]\d{6}$/.test(m.bioguide_id)) continue; const sen = m.type === 'sen'; const no = Number(m.district); const st = stateName(`state:US-${x.state}`); const small = ['DC', 'PR', 'GU', 'VI', 'AS', 'MP'].includes(x.state);
      const rank = sen ? list.filter((y) => y.state === x.state && y.type === 'sen').map((y) => y.senate_class).sort().indexOf(m.senate_class) + 1 : 0; const site = https(m.url);
      const seat = { key: sen ? `seat:us-senate:${x.state}:${rank}` : `seat:us-house:${x.state}:${no}`, body: chamber(s, w, sen ? 'senate' : 'house'), name: sen ? `U.S. senator for ${st}` : `U.S. ${small ? 'delegate' : 'representative'}, ${st}${no ? ` ${no}` : ''}`, title: sen ? 'U.S. senator' : 'U.S. representative', set: { DistrictKey: sen ? `state:US-${x.state}` : x.house.get(no), StateKey: `state:US-${x.state}`, HowFilled: 'Partisan election', TermLengthYears: sen ? 6 : x.state === 'PR' ? 4 : 2, OfficeKindID: kind(s, sen ? 'e1-kind-ussenate' : 'e1-kind-ushouse'), SourceURL: sen ? 'https://www.senate.gov/senators/' : 'https://www.house.gov/representatives' } };
      const h = hold(s, w, seat, { key: `bioguide:${m.bioguide_id}`, first: str(m.first_name, 60), last: str(m.last_name, 60), known: str(m.nickname, 40), suffix: str(m.suffix, 10), wiki: str(m.wikipedia_id, 120)?.replaceAll(' ', '_'), site }, { PoliticalPartyID: partyRow(s, w, m.party)?.ID ?? null, HowObtained: 'Elected', TermEndsDate: sen ? nextJan3(today(), 6, { 1: 2025, 2: 2027, 3: 2029 }[m.senate_class] ?? 2025) : x.state === 'PR' ? nextJan3(today(), 4, 2025) : nextJan3(today(), 2, 2025), ContactFormURL: https(m.contact_form) ?? site, CaseworkURL: site, DisclosuresURL: sen ? 'https://efdsearch.senate.gov' : 'https://disclosures-clerk.house.gov', SourceURL: `https://bioguide.congress.gov/search/bio/${m.bioguide_id}` });
      for (const [app, v] of [['Senate roll calls', m.lis_id], ['Federal Election Commission', m.fec_ids?.split(',').find((f) => f[0] === (sen ? 'S' : 'H'))], ['Congress', m.bioguide_id]]) if (/^[A-Z0-9]{3,12}$/.test(v ?? '')) w.put('ExternalIDs', `civic:${m.bioguide_id}:${app}`, { EntityType: 'People', EntityKey: `bioguide:${m.bioguide_id}`, Scheme: 'Other', AppName: app, Value: v });
      const mine = offices.filter((o) => o.bioguide === m.bioguide_id && o.phone).slice(0, 12); const keep = new Set(); const put = (id, set) => { const key = `civic:${id}`; keep.add(key); w.put('OfficeHolderOffices', key, { OfficeHolderID: h.ID, ...set }); }; if (m.phone) put(`${m.bioguide_id}:dc`, { OfficeType: 'Capitol', Phone: str(m.phone, 40), HoursText: str(m.address, 120), TakesCasework: 0, SortOrder: 9 });
      mine.forEach((o, i) => put(o.id, { OfficeType: 'Local', Phone: str(o.phone, 40), HoursText: [o.building, o.address, o.suite, o.city, o.state].filter(Boolean).join(', ').slice(0, 180) + (o.hours ? `. ${str(o.hours, 80)}` : ''), TakesCasework: 1, SortOrder: i + 1 })); w.sweep('OfficeHolderOffices', (o) => o.OfficeHolderID === h.ID && o.Key.startsWith('civic:'), keep);
      const feed = https(m.rss_url?.replaceAll('&amp;', '&')); if (feed) w.put('ExternalIDs', `civic:${m.bioguide_id}:feed`, { EntityType: 'People', EntityKey: `bioguide:${m.bioguide_id}`, Scheme: 'Feed reader', AppName: 'Their news feed', Value: feed.slice(0, 300), URL: feed }); n++;
    }
    return n;
  },
};

// ---- State lawmakers ----------------------------------------------------------------------------------------------------
const LOWER = 'State house'; const UPPER = 'State senate';
/** "State House District 63", "7th Hampden District" and "Rockingham 30" in one spelling. */
export const sameDistrict = (v) => String(v ?? '').toLowerCase().replace(/\b(state|senate|senatorial|house|assembly|legislative|representative|district|county|ward|no\.?)\b/g, ' ').replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/\band\b|[^a-z0-9]+/g, ' ').replace(/\b0+(\d)/g, '$1').trim().split(/\s+/).sort().join(' ');
/** What each state calls its lower house. */
const HOUSE = { CA: 'State Assembly', NV: 'Assembly', NY: 'State Assembly', WI: 'State Assembly', NJ: 'General Assembly', VA: 'House of Delegates', MD: 'House of Delegates', WV: 'House of Delegates' };
const stateSeats = (s) => { const out = new Map(); for (const p of s.all('SavedPlaces')) { const ds = districtsOf(s, p.ID); const st = /^state:US-([A-Z]{2})$/.exec(ds.find((d) => d.DistrictType === 'State')?.DistrictKey ?? stateOf(s, p.PlaceKey) ?? '')?.[1]; if (st) for (const d of ds.filter((x) => [LOWER, UPPER].includes(x.DistrictType) && x.DistrictKey)) { const l = out.get(st) ?? []; if (!l.some((x) => x.DistrictKey === d.DistrictKey)) l.push(d); out.set(st, l); } } return out; };
export const lawmakers = {
  id: 'civic-state', service: 'openstates-people', name: 'Your state lawmakers', every: WEEK, atMost: 4, tools: ['E01/find'],
  needs: (s) => [...stateSeats(s)].map(([st, l]) => ({ key: `${st}:${l.map((d) => d.DistrictKey).sort().join(',')}`, label: `${stateName(`state:US-${st}`)} lawmakers`, st, l })),
  async get(net, { st, label }) { return csv(await net.text('openstates-people', label, `https://data.openstates.org/people/current/${st.toLowerCase()}.csv`)); },
  keep(s, { st, l }, list, w) {
    let n = 0; const name = stateName(`state:US-${st}`); for (const d of l) {
      const up = d.DistrictType === UPPER; const want = sameDistrict(d.DistrictName); const got = list.filter((x) => /^ocd-person\/[\w-]{10,60}$/.test(x.id) && (x.current_chamber === 'legislature' || (x.current_chamber === 'upper') === up) && sameDistrict(x.current_district) === want).sort((a, b) => (a.family_name < b.family_name ? -1 : 1)).slice(0, 12); if (!got.length) continue;
      const one = got.some((x) => x.current_chamber === 'legislature'); const b = body(s, w, `gov:${st}:${one ? 'legislature' : up ? 'upper' : 'lower'}`, `${name} ${one ? 'Legislature' : up ? 'State Senate' : HOUSE[st] ?? 'House of Representatives'}`, { BodyType: 'Legislative chamber', Branch: 'Legislative', JurisdictionLevel: 'State', StateKey: `state:US-${st}`, WhatItDoes: `Writes and votes on ${name} state law and the state budget.` });
      for (const x of got) { const title = up || one ? 'State senator' : 'State representative'; const site = https(x.links?.split(';')[0]); const id = x.id.slice(11);
        const h = hold(s, w, { key: `seat:${d.DistrictKey}${got.length > 1 ? `:${id.slice(0, 8)}` : ''}`, body: b, name: `${title}, ${name} ${str(x.current_district, 80)}`, title, set: { DistrictKey: d.DistrictKey, StateKey: `state:US-${st}`, HowFilled: one ? 'Nonpartisan election' : 'Partisan election', OfficeKindID: kind(s, up ? 'e1-kind-stsenate' : 'e1-kind-sthouse'), SourceURL: 'https://openstates.org' } }, { key: `openstates:${id}`, first: str(x.given_name, 60) ?? str(x.name, 60), last: str(x.family_name, 60), site }, { PoliticalPartyID: partyRow(s, w, x.current_party)?.ID ?? null, HowObtained: 'Elected', ContactFormURL: site, SourceURL: site ?? 'https://openstates.org' });
        const keep = new Set(); for (const [i, [type, phone, at]] of [['Capitol', x.capitol_voice, x.capitol_address], ['Local', x.district_voice, x.district_address]].entries()) if (phone) { const key = `civic:${id}:${i}`; keep.add(key); w.put('OfficeHolderOffices', key, { OfficeHolderID: h.ID, OfficeType: type, Phone: str(phone, 40), HoursText: str(at, 180), TakesCasework: 1, SortOrder: 2 - i }); } w.sweep('OfficeHolderOffices', (o) => o.OfficeHolderID === h.ID && o.Key.startsWith('civic:'), keep); n++; }
    } return n;
  },
};

// ---- One address, on a button -----------------------------------------------------------------------------------------------
const TYPES = [[/congressional districts?$/i, 'U.S. House'], [/legislative districts? - upper/i, UPPER], [/legislative districts? - lower/i, LOWER], [/^counties$/i, 'County'], [/^incorporated places$/i, 'City or town'], [/^county subdivisions$/i, 'Township'], [/^unified school districts$/i, 'School district'], [/^secondary school districts$/i, 'School district'], [/^elementary school districts$/i, 'School district']];
/** The districts in a Census answer: [{ type, name, key }]. */
export function districtsIn(a) {
  const m = a?.result?.addressMatches?.[0]; if (!m) return null; const g = m.geographies ?? {}; const st = g.States?.[0]; const code = str(st?.STUSAB, 2) ?? str(m.addressComponents?.state, 2); const out = []; if (!/^[A-Z]{2}$/.test(code ?? '')) return null; out.push({ type: 'State', name: str(st?.NAME, 60) ?? stateName(`state:US-${code}`), key: `state:US-${code}` });
  for (const [title, l] of Object.entries(g)) { const t = TYPES.find(([re]) => re.test(title))?.[1]; const x = l?.[0]; const id = str(x?.GEOID, 20); const name = str(x?.NAME, 120); if (!t || !id || !name || /not defined|water/i.test(name) || out.some((o) => o.type === t && t !== 'School district')) continue; const no = str(x.BASENAME, 60); out.push({ type: t, name, key: t === 'U.S. House' ? `US-${code}-${/^\d+$/.test(no ?? '') ? Number(no) : 'AL'}` : t === 'County' ? `county:${id}` : t === UPPER ? `sldu:${id}` : t === LOWER ? `sldl:${id}` : `census:${id}` }); }
  return { code, out };
}
const placeIn = (v, s) => s.get('SavedPlaces', Number(v.place)) ?? homePlace(s);
const oneLine = (s, p) => (p?.AddressID ? (mailing(s, p.AddressID) || '').split('\n').filter((x) => /\d/.test(x)).join(', ') : '');
export const address = {
  id: 'civic-address', service: 'census-geocoder', label: 'Find the exact districts of this address', sends: 'the street address, once. Seymour keeps the districts, not the question.', tools: ['E01/find'],
  ask(v, s) { const p = placeIn(v, s); if (!p) return { say: 'Add a place first.' }; const a = str(v.street, 160) ?? str(oneLine(s, p), 160); return !a || !/\d/.test(a) || a.length < 10 ? { say: 'Type the street address, town and state. A ZIP alone can cross district lines.' } : { key: `${p.ID}:${a}`, a, p }; },
  async get(net, { a }) { return districtsIn(await net.json('census-geocoder', 'The districts of one address', `https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress?address=${encodeURIComponent(a)}&benchmark=Public_AR_Current&vintage=Current_Current&layers=all&format=json`)); },
  keep(s, { p }, a, w) { if (!a) return; const keep = new Set(); a.out.forEach((d, i) => { const key = `addr:${p.Key}:${d.type}${d.type === 'School district' ? `:${i}` : ''}`; keep.add(key); w.put('PlaceDistricts', key, { SavedPlaceID: p.ID, DistrictType: d.type, DistrictName: d.name, DistrictKey: d.key, Coverage: 'Found', CheckedDate: today(), SourceURL: 'https://geocoding.geo.census.gov' }); }); w.sweep('PlaceDistricts', (x) => x.SavedPlaceID === p.ID && x.Key.startsWith('addr:'), keep); },
  show: (a, s, { p }) => (a ? { headline: `${a.out.length} districts found for ${p.Name}`, lines: a.out.map((d) => ({ label: d.type, value: d.name })), credit: 'Districts from the U.S. Census Bureau. Who holds each seat fills in above within a minute or two.' } : { headline: 'The Census has no match for that address', lines: [{ label: 'Try', value: 'The number, street, town, state and ZIP, with no apartment number' }] }),
};

// ---- President, governor, mayor -----------------------------------------------------------------------------------------------
const execFor = (s) => { const st = new Set(); const towns = new Map(); for (const p of s.all('SavedPlaces')) { const ds = districtsOf(s, p.ID); const k = ds.find((d) => d.DistrictType === 'State')?.DistrictKey ?? stateOf(s, p.PlaceKey); if (!/^state:US-[A-Z]{2}$/.test(k ?? '')) continue; st.add(k); const t = s.where('PlaceDistricts', (d) => d.SavedPlaceID === p.ID && d.DistrictType === 'City or town' && /^locality:gn\d+$/.test(d.DistrictKey ?? ''))[0]; if (t) towns.set(t.DistrictKey, { name: t.DistrictName, st: k }); } return { st: [...st].sort(), towns }; };
// Each branch starts from the place itself: joined later, the same question takes the site over 20 seconds.
const OFFICE = 'p:P6 ?s'; const ask = (st, towns) => `SELECT ?k ?p ?pLabel ?start ?partyLabel WHERE { { VALUES ?k { "us" } wd:Q30 ${OFFICE} . } UNION { VALUES ?k { ${st.map((k) => `"${k.slice(6)}"`).join(' ')} } ?a wdt:P300 ?k ; ${OFFICE} . }${towns.length ? ` UNION { VALUES ?k { ${towns.map((k) => `"${k.slice(11)}"`).join(' ')} } ?a wdt:P1566 ?k ; ${OFFICE} . }` : ''} ?s ps:P6 ?p . MINUS { ?s pq:P582 ?e } OPTIONAL { ?s pq:P580 ?start } ?p rdfs:label ?pLabel . FILTER(LANG(?pLabel) = "en") OPTIONAL { ?p p:P102 ?m . ?m ps:P102 ?party . ?party rdfs:label ?partyLabel . FILTER(LANG(?partyLabel) = "en") FILTER NOT EXISTS { ?m pq:P582 ?pe } } } LIMIT 200`;
export const executives = {
  id: 'civic-executives', service: 'wikidata', name: 'President, governor and mayor', every: WEEK, tools: ['E01/find'],
  needs: (s) => { const x = execFor(s); return x.st.length ? [{ key: [...x.st, ...x.towns.keys()].join('|'), label: 'President, governor and mayor', ...x }] : []; },
  async get(net, { st, towns }) { return (await net.json('wikidata', 'Who is president, governor and mayor for your places', `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(ask(st, [...towns.keys()]))}`))?.results?.bindings ?? []; },
  keep(s, { towns }, rows, w) {
    const by = new Map(); for (const r of Array.isArray(rows) ? rows : []) { const k = str(r.k?.value, 20); const id = /Q\d+$/.exec(r.p?.value ?? '')?.[0]; const name = str(r.pLabel?.value, 120); if (!k || !id || !name || /^Q\d+$/.test(name)) continue; const l = by.get(k) ?? new Map(); const x = l.get(id) ?? { id, name, start: day(r.start?.value), parties: new Set() }; if (r.partyLabel?.value) x.parties.add(str(r.partyLabel.value, 80)); l.set(id, x); by.set(k, l); } let n = 0;
    for (const [k, l] of by) {
      const x = [...l.values()].sort((a, b) => ((a.start ?? '') < (b.start ?? '') ? 1 : -1))[0]; const town = towns.get(`locality:gn${k}`); const us = k === 'us'; const st = us ? null : town ? town.st : `state:${k}`; const place = town ? town.name : us ? '' : stateName(st); const dc = k === 'US-DC'; if (!us && !town && !/^US-[A-Z]{2}$/.test(k)) continue;
      const b = us ? usa(s, w) : town ? body(s, w, `gov:town:${k}`, `${place} city government`, { BodyType: 'City or town government', JurisdictionLevel: 'Local', StateKey: st, LocalityKey: `locality:gn${k}` }) : body(s, w, `gov:${k}`, `${place} state government`, { BodyType: 'State government', Branch: 'Executive', JurisdictionLevel: 'State', StateKey: st });
      const title = us ? 'President' : town || dc ? 'Mayor' : 'Governor'; const parts = x.name.replace(/\s+(Jr\.?|Sr\.?|II|III|IV)$/i, '').split(' '); const only = [...x.parties]; const y = Number(today().slice(0, 4)); const party = only.length === 1 && /^(Democratic|Republican|Libertarian|Green) Party$/.test(only[0]) ? only[0].replace(/ Party$/, '') : null;
      hold(s, w, { key: `seat:exec:${k}`, body: b, name: us ? 'President of the United States' : `${title} of ${place}`, title, set: { DistrictKey: us ? 'country:US' : town ? `locality:gn${k}` : st, ...(st ? { StateKey: st } : {}), OfficeKindID: kind(s, us ? 'e1-kind-president' : title === 'Mayor' ? 'e1-kind-mayor' : 'e1-kind-governor'), ...(us ? { TermLengthYears: 4 } : {}), SourceURL: us ? 'https://www.whitehouse.gov/administration/' : town ? 'https://www.usa.gov/local-governments' : 'https://www.usa.gov/state-governor' } }, { key: `wikidata:${x.id}`, first: parts.slice(0, -1).join(' ') || parts[0], last: parts.at(-1), wikidata: x.id }, { StartDate: x.start, PoliticalPartyID: partyRow(s, w, party)?.ID ?? null, HowObtained: null, ...(us ? { TermEndsDate: `${y + ((2029 - y) % 4 + 4) % 4 + (((2029 - y) % 4 + 4) % 4 === 0 && today().slice(5) >= '01-20' ? 4 : 0)}-01-20` } : {}), SourceURL: `https://www.wikidata.org/wiki/${x.id}` }); n++;
    } return n;
  },
};
export const jobs = [members, lawmakers, executives];
export const lookups = [address];
