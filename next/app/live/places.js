// The town or ZIP behind each saved place: its middle point, county, time zone, planting zone and district. Only the place's key is sent, never an address.
import { today } from '../core/dates.js';
import { num, str } from './keep.js';

const LOOKED = /^(postal|locality):/;
/** A place row for a key, kept once. */
export function placeRow(s, w, set) { const old = s.one('PlaceNames', { PlaceKey: set.PlaceKey }); const row = Object.fromEntries(Object.entries(set).filter(([, v]) => v !== null && v !== undefined)); return old ? w.put('PlaceNames', old.Key, row) : w.put('PlaceNames', `place:${set.PlaceKey}`, { ...row, SourceName: 'Seymour places data', FetchedDate: today() }); }
export function keepPlace(s, w, a) {
  const st = a.stateKey ?? (a.state && a.country === 'US' ? `state:US-${a.state.code}` : null); const base = { StateKey: st, CountyKey: a.countyKey, MetroKey: a.metroKey, CountryKey: a.country ? `country:${a.country}` : null, TimeZone: a.timeZone }; const where = a.state ? `, ${a.state.code}` : '';
  if (a.countyKey && a.county) placeRow(s, w, { PlaceKey: a.countyKey, Name: `${a.county}${a.state ? `, ${a.state.name}` : ''}`, ShortName: a.county, PlaceKind: 'County', StateKey: st, CountryKey: base.CountryKey });
  if (a.metroKey && a.metro) placeRow(s, w, { PlaceKey: a.metroKey, Name: a.metro, PlaceKind: 'Metro area', CountryKey: base.CountryKey });
  if (a.townKey && a.town) placeRow(s, w, { PlaceKey: a.townKey, Name: `${a.town}${where}`, ShortName: a.town, PlaceKind: 'City or town', ...base, ...(a.ref === a.townKey ? { Latitude: num(a.lat), Longitude: num(a.lon) } : {}) });
  if (/^postal:/.test(a.ref ?? '')) placeRow(s, w, { PlaceKey: a.ref, Name: a.town ? `${a.town}${where} ${a.zip}` : a.zip, ShortName: a.town ?? a.zip, PlaceKind: 'ZIP or postal code', LocalityKey: a.townKey, ...base, Latitude: num(a.lat), Longitude: num(a.lon) });
}
const DAY = 24 * 60;
export const about = {
  id: 'place-about', service: 'places', name: 'Your places', every: 30 * DAY, tools: ['E01/find', 'I05/add-place'],
  needs: (s) => s.where('SavedPlaces', (p) => LOOKED.test(p.PlaceKey ?? '')).map((p) => ({ key: `${p.Key}:${p.PlaceKey}`, row: p, label: p.Name })),
  get: (net, { row: p }) => net.relay('places', `About ${p.PlaceKey.replace(/^postal:US-/, 'ZIP ').replace(/^locality:/, 'town ')}`, `/api/svc/places/about?ref=${encodeURIComponent(p.PlaceKey)}`),
  keep(s, { row: p }, a, w) {
    keepPlace(s, w, a); w.fill('SavedPlaces', p, { Latitude: num(a.lat), Longitude: num(a.lon), TimeZone: str(a.timeZone, 60), CountyKey: a.countyKey ?? null, HardinessZone: a.hardiness?.zone ?? null });
    const put = (type, name, key, more = {}) => name && w.put('PlaceDistricts', `about:${p.Key}:${type}`, { SavedPlaceID: p.ID, DistrictType: type, DistrictName: name, DistrictKey: key ?? null, Coverage: 'Found', CheckedDate: today(), ...more });
    put('State', a.state?.name, a.stateKey); put('County', a.county, a.countyKey); put('City or town', a.town, a.townKey); const d = (a.districts ?? []).find((x) => x.isPrimary) ?? a.districts?.[0]; if (d) put('U.S. House', d.name ?? d.shortName, `US-${d.shortName}`, { SourceURL: 'https://www.house.gov/representatives/find-your-representative' }); return 1;
  },
};
/** Towns and ZIPs by name, for the boxes where a person picks one. */
export const find = (net, q) => net.relay('places', `Places called "${q}"`, `/api/svc/places/find?q=${encodeURIComponent(q)}`).then((a) => a.results ?? []);
