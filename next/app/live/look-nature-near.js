// What the nature lookups share: which saved place is meant, its state, a box around it, and how far away something is. Not a subject of its own.
import { NoAnswer } from './net.js';
import { num, round } from './keep.js';

const FIPS = '01AL 02AK 04AZ 05AR 06CA 08CO 09CT 10DE 11DC 12FL 13GA 15HI 16ID 17IL 18IN 19IA 20KS 21KY 22LA 23ME 24MD 25MA 26MI 27MN 28MS 29MO 30MT 31NE 32NV 33NH 34NJ 35NM 36NY 37NC 38ND 39OH 40OK 41OR 42PA 44RI 45SC 46SD 47TN 48TX 49UT 50VT 51VA 53WA 54WV 55WI 56WY 72PR 78VI 66GU'.split(' ');
const TWO = Object.fromEntries(FIPS.map((x) => [x.slice(0, 2), x.slice(2)]));
export const STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', PR: 'Puerto Rico', VI: 'U.S. Virgin Islands', GU: 'Guam' };
export const home = (s) => s.byKey('SavedPlaces', 'place-home') ?? s.where('SavedPlaces', { IsDefault: 1 })[0] ?? s.all('SavedPlaces')[0] ?? null;
/** OH, from a state, county, ZIP or town key. */
export function stateCode(s, key) { const k = String(key ?? ''); const a = /^(?:state|county):US-([A-Z]{2})\b/.exec(k)?.[1]; if (a) return a; const f = /^county:(?:US-)?(\d\d)/.exec(k)?.[1]; if (f) return TWO[f] ?? null; const p = k ? s.one('PlaceNames', { PlaceKey: k }) : null; return p?.StateKey && p.StateKey !== k ? stateCode(s, p.StateKey) : null; }
export const stateOfPlace = (s, p) => stateCode(s, p?.CountyKey) ?? stateCode(s, p?.PlaceKey);
export const countyFips = (p) => /^county:(?:US-)?(\d{5})$/.exec(p?.CountyKey ?? p?.PlaceKey ?? '')?.[1] ?? null;
export const spot = (row) => { const lat = num(row?.Latitude); const lon = num(row?.Longitude); return lat === null || lon === null ? null : { lat, lon }; };
export const NO_SPOT = 'Save the town you live in under Weather first, so Seymour knows where to look.';
/** The place picked in the tool, or home, with a point on the map: { p, at } or { say }. */
export function where(s, v = {}, field = 'place') { const p = s.get('SavedPlaces', v[field]) ?? home(s); const at = spot(p); return at ? { p, at } : { say: p ? `Seymour has no map point for ${p.Name} yet. Its town or ZIP fills that in.` : NO_SPOT }; }
const rad = (d) => (d * Math.PI) / 180;
export const away = (a, b) => round(2 * 3958.8 * Math.asin(Math.min(1, Math.sqrt(Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2))), 1);
export const at2 = (at, d = 2) => ({ lat: round(at.lat, d), lon: round(at.lon, d) });
export const box = (at, far) => { const up = far / 69; const side = up / Math.max(0.2, Math.cos(rad(at.lat))); return [at.lon - side, at.lat - up, at.lon + side, at.lat + up].map((x) => x.toFixed(3)).join(','); };
/** Rows from an ArcGIS map server, as plain attributes. */
export async function layer(net, service, words, url, q) { const a = await net.json(service, words, `${url}/query?${new URLSearchParams({ where: '1=1', outFields: '*', returnGeometry: 'false', f: 'json', ...q })}`); if (a?.error || !Array.isArray(a?.features)) throw new NoAnswer('failed', 'The map did not answer that. Try again later.'); return a.features; }
export const inBox = (at, far) => ({ geometry: box(at, far), geometryType: 'esriGeometryEnvelope', inSR: '4326', outSR: '4326', spatialRel: 'esriSpatialRelIntersects' });
/** The list in an answer. A missing list means the site is in trouble, which is not the same as an empty one. */
export function must(l, words = 'The site answered with something else. Try again later.') { if (!Array.isArray(l)) throw new NoAnswer('failed', words); return l; }
export const orNone = async (p, none = null) => { try { return await p; } catch (e) { if (e instanceof NoAnswer && e.kind === 'none') return none; throw e; } };
const SMALL = /^(?:at|near|on|in|of|the|above|below|and|abv|blw|nr|ab|bl)$/i; const FULL = { nr: 'near', abv: 'above', ab: 'above', blw: 'below', bl: 'below', r: 'River', c: 'Creek', cr: 'Creek', ck: 'Creek', lk: 'Lake', res: 'Reservoir', trib: 'Tributary', br: 'Branch', fk: 'Fork' };
/** "GRAND RIVER NEAR PAINESVILLE OH" as a name to read. */
export function gaugeName(t) { const w = String(t ?? '').replace(/\s+/g, ' ').trim().replace(/,\s*/g, ' ').split(' '); const shout = String(t) === String(t).toUpperCase(); return w.map((x, i) => { const l = x.toLowerCase().replace(/\.$/, ''); if (i === w.length - 1 && i > 1 && STATES[x.toUpperCase()]) return x.toUpperCase(); if (FULL[l]) return FULL[l]; if (SMALL.test(l)) return i ? l : l[0].toUpperCase() + l.slice(1); return shout ? x[0] + x.slice(1).toLowerCase() : x; }).join(' ').replace(/ ([A-Z]{2})$/, ', $1').slice(0, 120); }
export const plain1 = (t) => String(t ?? '').replace(/<[^>]*>/g, '').trim();
export const many = (n, w, p = `${w}s`) => `${Number(n).toLocaleString('en-US')} ${n === 1 ? w : p}`;
export const monthName = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
