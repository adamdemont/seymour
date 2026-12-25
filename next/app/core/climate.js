// What a place is usually like in a month, for a packing list with no forecast yet. Wide, rounded figures for a whole region: a guess, and every page that uses it says so.
import { STATES } from './places.js';
import { addTo } from './dates.js';

/** Usual low and high, °F, in January, April, July and October. The months between are drawn on a line. */
const R = {
  tropics: [[65, 78], [70, 83], [77, 90], [74, 86]], gulf: [[49, 71], [60, 83], [74, 92], [66, 85]], south: [[36, 56], [53, 75], [72, 91], [55, 75]], middle: [[28, 46], [46, 68], [68, 88], [48, 69]], north: [[21, 36], [40, 60], [64, 84], [44, 63]], cold: [[8, 26], [34, 54], [60, 81], [38, 57]], rockies: [[18, 42], [34, 60], [59, 88], [37, 64]], highdesert: [[26, 48], [43, 71], [66, 92], [46, 70]], desert: [[43, 64], [58, 83], [83, 105], [62, 85]], socal: [[49, 67], [54, 72], [64, 82], [60, 78]], norcal: [[45, 58], [49, 65], [56, 73], [54, 71]], northwest: [[37, 47], [43, 60], [57, 79], [47, 61]], alaska: [[10, 23], [29, 44], [53, 66], [29, 41]],
  westeurope: [[36, 45], [42, 59], [56, 75], [48, 60]], eurocold: [[25, 34], [38, 55], [57, 76], [42, 54]], sunnyeurope: [[42, 57], [50, 66], [67, 87], [58, 73]], iceland: [[28, 36], [34, 43], [47, 57], [37, 45]], japan: [[36, 50], [50, 66], [73, 86], [58, 71]], southsummer: [[65, 80], [57, 72], [46, 61], [54, 71]], highmexico: [[44, 71], [53, 80], [56, 75], [52, 73]],
};
const BY_STATE = { FL: 'gulf', LA: 'gulf', HI: 'tropics', PR: 'tropics', TX: 'south', GA: 'south', AL: 'south', MS: 'south', SC: 'south', AR: 'south', NC: 'middle', TN: 'middle', VA: 'middle', KY: 'middle', MO: 'middle', KS: 'middle', OK: 'south', MD: 'middle', DC: 'middle', DE: 'middle', WV: 'middle', NJ: 'north', NY: 'north', PA: 'north', CT: 'north', RI: 'north', MA: 'north', OH: 'north', IN: 'north', IL: 'north', IA: 'north', MI: 'north', NE: 'north', ME: 'cold', NH: 'cold', VT: 'cold', MN: 'cold', WI: 'cold', ND: 'cold', SD: 'cold', MT: 'rockies', WY: 'rockies', ID: 'rockies', CO: 'rockies', UT: 'rockies', NM: 'highdesert', NV: 'highdesert', AZ: 'desert', CA: 'norcal', WA: 'northwest', OR: 'northwest', AK: 'alaska' };
const BY_COUNTRY = { US: null, CA: 'cold', GB: 'westeurope', IE: 'westeurope', FR: 'westeurope', NL: 'westeurope', BE: 'westeurope', DE: 'westeurope', CH: 'eurocold', AT: 'eurocold', CZ: 'eurocold', PL: 'eurocold', DK: 'eurocold', SE: 'eurocold', NO: 'eurocold', FI: 'eurocold', IS: 'iceland', ES: 'sunnyeurope', PT: 'sunnyeurope', IT: 'sunnyeurope', GR: 'sunnyeurope', JP: 'japan', AU: 'southsummer', NZ: 'southsummer', MX: 'tropics', BS: 'tropics', JM: 'tropics', DO: 'tropics', AW: 'tropics', BM: 'tropics', CR: 'tropics' };
/** Towns people travel to. region: town/state. A town whose own weather is far from its state's names its own region. */
const TOWNS = `gulf: orlando/FL, disney world/FL, tampa/FL, jacksonville/FL, st augustine/FL, saint augustine/FL, daytona beach/FL, clearwater/FL, sarasota/FL, new orleans/LA, houston/TX, galveston/TX, corpus christi/TX, south padre/TX, san antonio/TX
tropics: miami/FL, key west/FL, florida keys/FL, key largo/FL, fort lauderdale/FL, honolulu/HI, waikiki/HI, maui/HI, oahu/HI, kauai/HI, san juan/PR, cancun, playa del carmen, tulum, cabo, puerto vallarta, bahamas, nassau, jamaica, aruba, punta cana, dominican republic, costa rica, bermuda, caribbean
south: atlanta/GA, savannah/GA, charleston/SC, myrtle beach/SC, hilton head/SC, birmingham/AL, austin/TX, dallas/TX, fort worth/TX, memphis/TN, oklahoma city/OK
middle: nashville/TN, gatlinburg/TN, dollywood/TN, asheville/NC, outer banks/NC, raleigh/NC, charlotte/NC, richmond/VA, virginia beach/VA, williamsburg/VA, washington dc/DC, baltimore/MD, ocean city/MD, louisville/KY, st louis/MO, saint louis/MO, kansas city/MO, branson/MO, atlantic city/NJ, philadelphia/PA
north: new york city/NY, nyc/NY, manhattan/NY, brooklyn/NY, buffalo/NY, niagara falls/NY, boston/MA, cape cod/MA, salem/MA, newport/RI, pittsburgh/PA, poconos/PA, hershey/PA, cleveland/OH, columbus/OH, cincinnati/OH, cedar point/OH, chicago/IL, indianapolis/IN, detroit/MI, omaha/NE, des moines/IA
cold: minneapolis/MN, duluth/MN, milwaukee/WI, wisconsin dells/WI, bar harbor/ME, acadia/ME, burlington/VT, stowe/VT, lake placid/NY, adirondacks/NY, fargo/ND, rapid city/SD, mount rushmore/SD, mackinac/MI, toronto, montreal, quebec, ottawa, niagara on the lake, halifax
rockies: denver/CO, aspen/CO, vail/CO, breckenridge/CO, colorado springs/CO, boulder/CO, salt lake city/UT, park city/UT, yellowstone/WY, jackson hole/WY, grand teton/WY, glacier national park/MT, boise/ID, lake tahoe/CA, banff, calgary, flagstaff/AZ, grand canyon/AZ, yosemite/CA
highdesert: santa fe/NM, albuquerque/NM, taos/NM, reno/NV, moab/UT, zion/UT, bryce canyon/UT, el paso/TX
desert: phoenix/AZ, scottsdale/AZ, tucson/AZ, sedona/AZ, las vegas/NV, palm springs/CA, death valley/CA
socal: los angeles/CA, hollywood/CA, disneyland/CA, anaheim/CA, san diego/CA, santa barbara/CA, malibu/CA, santa monica/CA
norcal: san francisco/CA, napa/CA, sonoma/CA, monterey/CA, big sur/CA, san jose/CA, sacramento/CA, oakland/CA
northwest: seattle/WA, spokane/WA, vancouver, portland/OR
alaska: anchorage/AK, juneau/AK, fairbanks/AK, denali/AK
westeurope: london, edinburgh, scotland, england, ireland, dublin, paris, france, amsterdam, netherlands, brussels, germany
eurocold: berlin, munich, vienna, prague, zurich, switzerland, copenhagen, stockholm, oslo, norway, sweden, denmark, finland, poland, krakow, budapest
sunnyeurope: rome, venice, florence, italy, spain, barcelona, madrid, lisbon, portugal, athens, greece, santorini, sicily, amalfi
iceland: iceland, reykjavik
japan: japan, tokyo, kyoto, osaka, seoul
southsummer: sydney, melbourne, australia, new zealand, auckland, buenos aires, cape town
highmexico: mexico city`.split('\n').flatMap((l) => { const [r, x] = l.split(': '); return x.split(', ').map((t) => { const [name, st] = t.split('/'); return { name, st: st ?? null, r }; }); }).sort((a, b) => b.name.length - a.name.length);
const plain = (x) => ` ${String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, ' ')} `;
const title = (x) => x.replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\bNyc\b/, 'New York City').replace(/\bDc\b/, 'DC');
/** The region and its name for a trip's own words and place keys, or null when they don't say. */
export function regionOf({ text = '', stateKey = null, countryKey = null } = {}) {
  const w = plain(text); const named = STATES.filter((s) => w.includes(plain(s.name))).filter((s) => !(s.code === 'VA' && w.includes(' west virginia ')) && !(s.code === 'WA' && / washington (?:dc|d c) /.test(w)) && !(s.code === 'NY' && / new york (?:city|new york) /.test(w))); const code = /state:US-([A-Z]{2})$/.exec(stateKey ?? '')?.[1] ?? named[0]?.code ?? /,\s*([A-Z]{2})\b/.exec(text)?.[1] ?? null; const st = STATES.find((s) => s.code === code) ?? null;
  const land = /country:([A-Z]{2})$/.exec(countryKey ?? '')?.[1] ?? null; const t = TOWNS.find((x) => w.includes(` ${x.name} `) && (!st || x.st === st.code) && (st || !land || (land === 'US') === !!x.st));
  if (t) return { r: t.r, name: title(t.name) }; if (st && BY_STATE[st.code]) return { r: BY_STATE[st.code], name: st.name }; if (land && BY_COUNTRY[land]) return { r: BY_COUNTRY[land], name: null }; return null;
}
/** Usual low and high for a region on a day, or null. */
export function usual(r, day) {
  const f = R[r]; const m = Number(String(day ?? '').slice(5, 7)); if (!f || !m) return null; const i = Math.floor((m - 1) / 3); const k = ((m - 1) % 3) / 3; const a = f[i]; const b = f[(i + 1) % 4]; return { lo: Math.round(a[0] + (b[0] - a[0]) * k), hi: Math.round(a[1] + (b[1] - a[1]) * k) };
}
/** The coldest and warmest it usually gets there on a trip: its first and last month, and the ones between. */
export function guessFor(place, from, until) {
  const p = regionOf(place); if (!p || !(from?.length >= 7)) return null; const l = []; let d = `${from.slice(0, 7)}-01`; const end = (until ?? from).slice(0, 7); for (let i = 0; i < 12; i += 1) { l.push(usual(p.r, d)); if (d.slice(0, 7) >= end) break; d = addTo(d, 1, 'months'); }
  return { lo: Math.min(...l.map((x) => x.lo)), hi: Math.max(...l.map((x) => x.hi)), name: p.name };
}
